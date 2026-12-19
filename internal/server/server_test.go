package server

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/rom/backroompoker/internal/config"
	"github.com/rom/backroompoker/internal/store"
)

func newTestServer(t *testing.T) *httptest.Server {
	t.Helper()
	cfg := config.Default()
	cfg.DataDir = t.TempDir()
	cfg.RateLimit = 10000
	st, err := store.Open(cfg.DataDir, cfg.MaxScores, cfg.MaxProfiles)
	if err != nil {
		t.Fatal(err)
	}
	static := fstest.MapFS{"index.html": {Data: []byte("<!DOCTYPE html><title>t</title>")}}
	s, err := New(cfg, static, st, slog.New(slog.NewTextHandler(io.Discard, nil)))
	if err != nil {
		t.Fatal(err)
	}
	ts := httptest.NewServer(s.Handler())
	t.Cleanup(ts.Close)
	return ts
}

func post(t *testing.T, ts *httptest.Server, path string, body any) (int, map[string]any) {
	t.Helper()
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", ts.URL+path, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", ts.URL)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func TestHealthAndHeaders(t *testing.T) {
	ts := newTestServer(t)
	res, err := http.Get(ts.URL + "/healthz")
	if err != nil || res.StatusCode != 200 {
		t.Fatalf("healthz: %v %v", err, res)
	}
	res, _ = http.Get(ts.URL + "/")
	for _, h := range []string{"Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "Cross-Origin-Opener-Policy"} {
		if res.Header.Get(h) == "" {
			t.Errorf("missing %s", h)
		}
	}
	if !strings.Contains(res.Header.Get("Content-Security-Policy"), "frame-ancestors 'self'") {
		t.Errorf("CSP: %s", res.Header.Get("Content-Security-Policy"))
	}
	res, _ = http.Get(ts.URL + "/api/nope")
	if res.StatusCode != 404 {
		t.Errorf("unknown API path: %d", res.StatusCode)
	}
}

func TestCrossOriginAndContentType(t *testing.T) {
	ts := newTestServer(t)
	req, _ := http.NewRequest("POST", ts.URL+"/api/games", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", "https://evil.example")
	res, _ := http.DefaultClient.Do(req)
	if res.StatusCode != http.StatusForbidden {
		t.Errorf("cross-origin POST: %d", res.StatusCode)
	}
	req, _ = http.NewRequest("POST", ts.URL+"/api/games", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "text/plain")
	res, _ = http.DefaultClient.Do(req)
	if res.StatusCode != http.StatusUnsupportedMediaType {
		t.Errorf("text/plain POST: %d", res.StatusCode)
	}
}

// TestFullGame plays a whole heads-up tournament by going all in every hand,
// then submits the score and checks the top list.
func TestFullGame(t *testing.T) {
	ts := newTestServer(t)
	code, r := post(t, ts, "/api/games", map[string]any{
		"variant": "holdem", "mode": "tournament", "difficulty": "superEasy", "venue": "vegas",
		"opponents": 1, "name": "Tester", "startingStack": 200, "smallBlind": 10, "bigBlind": 20, "handsPerLevel": 4,
	})
	if code != 200 {
		t.Fatalf("create: %d %v", code, r)
	}
	id := r["state"].(map[string]any)["id"].(string)

	// a bet that is not allowed must be refused
	if code, _ := post(t, ts, "/api/games/"+id+"/act", map[string]any{"action": "raise", "amount": 1}); code == 200 {
		t.Error("acting before the hand is dealt was accepted")
	}

	var state map[string]any
	seen := map[string]bool{}
	for i := 0; i < 400; i++ {
		state = r["state"].(map[string]any)
		// the language-neutral fields the client words in the player's language
		for _, e := range r["events"].([]any) {
			ev := e.(map[string]any)
			switch ev["t"] {
			case "xp":
				if ev["key"] == nil || ev["key"] == "" {
					t.Errorf("xp event without key: %v", ev)
				}
				seen["xp"] = true
			case "win":
				if ev["potIndex"] == nil || ev["potCount"] == nil {
					t.Errorf("win event without pot index: %v", ev)
				}
				if ev["desc"] != nil && ev["hand"] == nil {
					t.Errorf("win event without hand code: %v", ev)
				}
			case "showdown":
				for _, h := range ev["hands"].([]any) {
					if h.(map[string]any)["hand"] == nil {
						t.Errorf("showdown hand without code: %v", h)
					}
				}
				seen["showdown"] = true
			case "street", "board":
				if ev["index"] == nil {
					t.Errorf("%s event without index: %v", ev["t"], ev)
				}
			case "say":
				if ev["quip"] == nil || ev["n"] == nil {
					t.Errorf("say event without quip: %v", ev)
				}
			}
		}
		if state["handDesc"] != nil && state["handCode"] == nil {
			t.Errorf("state has handDesc but no handCode")
		}
		phase, _ := state["phase"].(string)
		if phase == "gameOver" {
			break
		}
		switch {
		case state["prompt"] != nil:
			code, r = post(t, ts, "/api/games/"+id+"/act", map[string]any{"action": "allin"})
		case state["draw"] != nil:
			code, r = post(t, ts, "/api/games/"+id+"/draw", map[string]any{"discard": []int{}})
		default:
			code, r = post(t, ts, "/api/games/"+id+"/next", map[string]any{})
		}
		if code != 200 {
			t.Fatalf("step %d (%s): %d %v", i, phase, code, r)
		}
	}
	if state["phase"] != "gameOver" {
		t.Fatal("game did not finish")
	}

	code, sub := post(t, ts, "/api/scores", map[string]any{"game": id, "name": "Tester"})
	if code != 200 {
		t.Fatalf("submit: %d %v", code, sub)
	}
	if code, _ := post(t, ts, "/api/scores", map[string]any{"game": id, "name": "Tester"}); code != http.StatusConflict {
		t.Errorf("second submit: %d", code)
	}

	res, _ := http.Get(ts.URL + "/api/scores?difficulty=all")
	var list struct {
		Entries []struct {
			Name       string `json:"name"`
			Score      int64  `json:"score"`
			Difficulty string `json:"difficulty"`
			Outcome    string `json:"outcome"`
			Place      int    `json:"place"`
		} `json:"entries"`
	}
	json.NewDecoder(res.Body).Decode(&list)
	if !seen["xp"] || !seen["showdown"] {
		t.Errorf("the game produced no xp or showdown events: %v", seen)
	}
	if len(list.Entries) != 1 || list.Entries[0].Name != "Tester" || list.Entries[0].Difficulty != "superEasy" ||
		list.Entries[0].Outcome == "" || list.Entries[0].Place == 0 {
		t.Fatalf("scores: %+v", list)
	}
}
