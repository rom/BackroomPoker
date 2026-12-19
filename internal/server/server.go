// Package server serves the BackroomPoker web client and its JSON API.
package server

import (
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"mime"
	"net"
	"net/http"
	"net/netip"
	"os"
	"path"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/rom/backroompoker/internal/config"
	"github.com/rom/backroompoker/internal/poker"
	"github.com/rom/backroompoker/internal/store"
)

// Version is set at build time.
var Version = "dev"

// Server is the HTTP application.
type Server struct {
	cfg     config.Config
	log     *slog.Logger
	static  fs.FS
	store   *store.Store
	games   *games
	limiter *limiter
	proxies []netip.Prefix
	csp     string
	mux     *http.ServeMux
}

// New builds the server.
func New(cfg config.Config, static fs.FS, st *store.Store, log *slog.Logger) (*Server, error) {
	proxies, err := cfg.ProxyPrefixes()
	if err != nil {
		return nil, err
	}
	s := &Server{cfg: cfg, log: log, static: static, store: st, proxies: proxies,
		games:   newGames(cfg.MaxGames, cfg.MaxGamesIP, cfg.GameTTL.Duration, st),
		limiter: newLimiter(cfg.RateLimit, cfg.RateLimit*4)}
	fa := strings.TrimSpace(cfg.FrameAncestors)
	if fa == "" {
		fa = "'none'"
	}
	s.csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; " +
		"font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; " +
		"form-action 'self'; frame-ancestors " + fa
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		io.WriteString(w, "ok\n")
	})
	mux.HandleFunc("GET /api/info", s.api(s.handleInfo))
	mux.HandleFunc("GET /api/scores", s.api(s.handleScores))
	mux.HandleFunc("POST /api/scores", s.api(s.handleSubmit))
	mux.HandleFunc("GET /api/profile", s.api(s.handleProfile))
	mux.HandleFunc("POST /api/games", s.api(s.handleCreate))
	mux.HandleFunc("GET /api/games/{id}", s.api(s.handleGame))
	mux.HandleFunc("POST /api/games/{id}/{op}", s.api(s.handleOp))
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeErr(w, http.StatusNotFound, "no such API")
	})
	mux.HandleFunc("/", s.handleStatic)
	s.mux = mux
	return s, nil
}

// Handler returns the root handler with the security middleware.
func (s *Server) Handler() http.Handler {
	return s.securityHeaders(s.mux)
}

// Janitor drops idle games until stop is closed.
func (s *Server) Janitor(stop <-chan struct{}) {
	t := time.NewTicker(time.Minute)
	defer t.Stop()
	for {
		select {
		case <-stop:
			return
		case <-t.C:
			s.games.sweep()
			s.limiter.sweep()
		}
	}
}

// Shutdown credits the XP of all running games.
func (s *Server) Shutdown() {
	s.games.mu.Lock()
	defer s.games.mu.Unlock()
	for id, lg := range s.games.m {
		s.games.finishLocked(lg)
		delete(s.games.m, id)
	}
}

func (s *Server) securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", s.csp)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self), gamepad=(self), autoplay=(self)")
		if s.cfg.TLS() {
			h.Set("Strict-Transport-Security", "max-age=31536000")
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodPost {
			writeErr(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// clientIP returns the address of the client, honouring X-Forwarded-For
// only from trusted proxies.
func (s *Server) clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	addr, err := netip.ParseAddr(host)
	if err != nil {
		return host
	}
	addr = addr.Unmap()
	trusted := func(a netip.Addr) bool {
		for _, p := range s.proxies {
			if p.Contains(a) {
				return true
			}
		}
		return false
	}
	if !trusted(addr) {
		return addr.String()
	}
	// walk X-Forwarded-For from the right, skipping trusted proxies
	parts := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(parts) - 1; i >= 0; i-- {
		a, err := netip.ParseAddr(strings.TrimSpace(parts[i]))
		if err != nil {
			break
		}
		a = a.Unmap()
		if !trusted(a) {
			return a.String()
		}
		addr = a
	}
	return addr.String()
}

type apiFunc func(w http.ResponseWriter, r *http.Request) (any, error)

type httpError struct {
	code int
	msg  string
}

func (e *httpError) Error() string { return e.msg }

func badRequest(format string, a ...any) error {
	return &httpError{http.StatusBadRequest, fmt.Sprintf(format, a...)}
}

// api wraps a JSON handler with rate limiting, CSRF checks and errors.
func (s *Server) api(fn apiFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ip := s.clientIP(r)
		if !s.limiter.allow(ip) {
			w.Header().Set("Retry-After", "1")
			writeErr(w, http.StatusTooManyRequests, "slow down")
			return
		}
		if r.Method == http.MethodPost {
			ct, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
			if ct != "application/json" {
				writeErr(w, http.StatusUnsupportedMediaType, "JSON expected")
				return
			}
			if !sameOrigin(r) {
				writeErr(w, http.StatusForbidden, "cross-origin request refused")
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
		}
		v, err := fn(w, r)
		if err != nil {
			var he *httpError
			switch {
			case errors.As(err, &he):
				writeErr(w, he.code, he.msg)
			case errors.Is(err, errTooMany):
				writeErr(w, http.StatusServiceUnavailable, err.Error())
			default:
				s.log.Error("api", "path", r.URL.Path, "err", err)
				writeErr(w, http.StatusInternalServerError, "internal error")
			}
			return
		}
		writeJSON(w, http.StatusOK, v)
	}
}

// sameOrigin rejects browser requests sent from other sites.
func sameOrigin(r *http.Request) bool {
	if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" && site != "none" {
		return false
	}
	o := r.Header.Get("Origin")
	if o == "" || o == "null" {
		return o == ""
	}
	i := strings.Index(o, "://")
	return i >= 0 && strings.EqualFold(o[i+3:], r.Host)
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	enc := json.NewEncoder(w)
	_ = enc.Encode(v)
}

func writeErr(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, code, map[string]string{"error": msg})
}

func decode(r *http.Request, v any) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return badRequest("bad request: %v", err)
	}
	return nil
}

// ---------------------------------------------------------------------------
// static files

func (s *Server) handleStatic(w http.ResponseWriter, r *http.Request) {
	p := path.Clean("/" + r.URL.Path)
	if p == "/" {
		p = "/index.html"
	}
	name := strings.TrimPrefix(p, "/")
	f, err := s.static.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	st, err := f.Stat()
	if err != nil || st.IsDir() {
		f.Close()
		http.NotFound(w, r)
		return
	}
	f.Close()
	b, err := fs.ReadFile(s.static, name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	ext := path.Ext(name)
	ct := mime.TypeByExtension(ext)
	switch ext {
	case ".js":
		ct = "text/javascript; charset=utf-8"
	case ".webmanifest":
		ct = "application/manifest+json"
	case ".woff2":
		ct = "font/woff2"
	case ".svg":
		ct = "image/svg+xml"
	}
	if ct == "" {
		ct = "application/octet-stream"
	}
	w.Header().Set("Content-Type", ct)
	if strings.HasPrefix(name, "fonts/") {
		w.Header().Set("Cache-Control", "public, max-age=604800")
	} else {
		w.Header().Set("Cache-Control", "no-cache")
	}
	etag := fmt.Sprintf("\"%x-%x\"", len(b), fnv(b))
	w.Header().Set("ETag", etag)
	if r.Header.Get("If-None-Match") == etag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Length", strconv.Itoa(len(b)))
	if r.Method == http.MethodHead {
		return
	}
	_, _ = w.Write(b)
}

func fnv(b []byte) uint64 {
	h := uint64(14695981039346656037)
	for _, c := range b {
		h ^= uint64(c)
		h *= 1099511628211
	}
	return h
}

// ---------------------------------------------------------------------------
// API

func (s *Server) handleInfo(w http.ResponseWriter, r *http.Request) (any, error) {
	c := s.cfg
	return map[string]any{
		"title": c.Title, "version": Version, "exitUrl": c.ExitURL, "topN": c.TopN, "language": c.Language,
		"defaults": map[string]any{
			"venue": c.DefaultVenue, "variant": c.DefaultVariant, "structure": c.DefaultStructure, "mode": c.DefaultMode,
			"difficulty": c.DefaultDifficulty, "opponents": c.DefaultOpponents, "startingStack": c.StartingStack,
			"smallBlind": c.SmallBlind, "bigBlind": c.BigBlind, "ante": c.Ante, "handsPerLevel": c.HandsPerLevel,
		},
		"variants": poker.Variants, "structures": poker.Structures, "modes": poker.Modes,
		"difficulties": poker.Difficulties, "characters": poker.Characters, "venues": poker.VenueIDs,
	}, nil
}

func (s *Server) handleScores(w http.ResponseWriter, r *http.Request) (any, error) {
	d := r.URL.Query().Get("difficulty")
	if d == "" {
		d = "all"
	}
	if _, err := poker.FindDifficulty(d); err != nil && d != "all" {
		return nil, badRequest("unknown difficulty")
	}
	n := s.cfg.TopN
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v <= s.cfg.MaxScores {
		n = v
	}
	return map[string]any{"difficulty": d, "entries": s.store.Top(d, n)}, nil
}

func playerInfo(p store.Profile) map[string]any {
	l := store.Level(p.XP)
	return map[string]any{"name": p.Name, "xp": p.XP, "level": l, "title": store.Title(l),
		"levelXp": store.LevelXP(l), "nextXp": store.LevelXP(l + 1), "games": p.Games, "wins": p.Wins,
		"handsWon": p.HandsWon, "bestScore": p.BestScore}
}

func (s *Server) handleProfile(w http.ResponseWriter, r *http.Request) (any, error) {
	name, err := store.CleanName(r.URL.Query().Get("name"))
	if err != nil {
		return nil, badRequest("%s", err.Error())
	}
	return playerInfo(s.store.Profile(name)), nil
}

func (s *Server) handleCreate(w http.ResponseWriter, r *http.Request) (any, error) {
	var cfg poker.Config
	if err := decode(r, &cfg); err != nil {
		return nil, err
	}
	name, err := store.CleanName(cfg.PlayerName)
	if err != nil {
		return nil, badRequest("%s", err.Error())
	}
	cfg.PlayerName = name
	if err := cfg.Validate(); err != nil {
		return nil, badRequest("%s", err.Error())
	}
	lg, err := s.games.create(cfg, s.clientIP(r))
	if err != nil {
		return nil, err
	}
	lg.mu.Lock()
	defer lg.mu.Unlock()
	s.log.Info("game created", "variant", cfg.Variant, "difficulty", cfg.Difficulty, "venue", cfg.Venue, "opponents", cfg.Opponents)
	return s.reply(lg), nil
}

func (s *Server) lookup(r *http.Request) (*liveGame, error) {
	id := r.PathValue("id")
	if len(id) != 32 {
		return nil, &httpError{http.StatusNotFound, "no such game"}
	}
	lg := s.games.get(id)
	if lg == nil {
		return nil, &httpError{http.StatusNotFound, "this game has ended or expired"}
	}
	return lg, nil
}

func (s *Server) handleGame(w http.ResponseWriter, r *http.Request) (any, error) {
	lg, err := s.lookup(r)
	if err != nil {
		return nil, err
	}
	lg.mu.Lock()
	defer lg.mu.Unlock()
	out := s.reply(lg)
	out["events"] = []poker.Event{}
	return out, nil
}

func (s *Server) handleOp(w http.ResponseWriter, r *http.Request) (any, error) {
	lg, err := s.lookup(r)
	if err != nil {
		return nil, err
	}
	lg.mu.Lock()
	defer lg.mu.Unlock()
	g := lg.g
	switch r.PathValue("op") {
	case "next":
		err = g.Next()
	case "act":
		var a poker.Action
		if err := decode(r, &a); err != nil {
			return nil, err
		}
		err = g.Act(a)
	case "draw":
		var d struct {
			Discard []int `json:"discard"`
		}
		if err := decode(r, &d); err != nil {
			return nil, err
		}
		err = g.Draw(d.Discard)
	case "quit":
		g.Quit()
	default:
		return nil, &httpError{http.StatusNotFound, "no such operation"}
	}
	if err != nil {
		return nil, &httpError{http.StatusConflict, err.Error()}
	}
	return s.reply(lg), nil
}

// reply builds the standard game response. lg.mu must be held.
func (s *Server) reply(lg *liveGame) map[string]any {
	g := lg.g
	ev := g.TakeEvents()
	s.games.credit(lg)
	p := s.store.Profile(g.Cfg.PlayerName)
	if !lg.credited {
		p.XP += g.SessionXP
	}
	return map[string]any{"state": g.View(), "events": ev, "player": playerInfo(p)}
}

func (s *Server) handleSubmit(w http.ResponseWriter, r *http.Request) (any, error) {
	var req struct {
		Game  string `json:"game"`
		Name  string `json:"name"`
		Score int64  `json:"score"` // informational; the server's own score is used
	}
	if err := decode(r, &req); err != nil {
		return nil, err
	}
	r.SetPathValue("id", req.Game)
	lg, err := s.lookup(r)
	if err != nil {
		return nil, err
	}
	lg.mu.Lock()
	defer lg.mu.Unlock()
	g := lg.g
	if g.Result == nil {
		return nil, &httpError{http.StatusConflict, "the game is not over"}
	}
	if g.Submitted {
		return nil, &httpError{http.StatusConflict, "this score was already submitted"}
	}
	g.Submitted = true
	s.games.credit(lg)
	prof := s.store.Profile(g.Cfg.PlayerName)
	e := store.Entry{Name: g.Cfg.PlayerName, Score: g.Result.Score, Date: time.Now().UTC(), Difficulty: g.Cfg.Difficulty,
		Variant: g.Cfg.Variant, Structure: g.Cfg.Structure, Mode: g.Cfg.Mode, Venue: g.Cfg.Venue, Result: g.Result.Title,
		Outcome: g.Result.Outcome, Place: g.Result.Place, Profit: g.Result.Profit,
		Hands: g.Result.Hands, Level: store.Level(prof.XP)}
	rank, err := s.store.Add(e)
	if err != nil {
		return nil, err
	}
	overall := 0
	for i, x := range s.store.Top("all", s.cfg.TopN) {
		if x.Date.Equal(e.Date) && x.Name == e.Name {
			overall = i + 1
		}
	}
	return map[string]any{"rank": rank, "overallRank": overall, "entry": e, "player": playerInfo(prof)}, nil
}

// ---------------------------------------------------------------------------
// TLS

// CertReloader serves a certificate that can be reloaded at run time.
type CertReloader struct {
	certFile, keyFile string
	mu                sync.RWMutex
	cert              *tls.Certificate
	mod               time.Time
	log               *slog.Logger
}

// NewCertReloader loads the key pair.
func NewCertReloader(certFile, keyFile string, log *slog.Logger) (*CertReloader, error) {
	c := &CertReloader{certFile: certFile, keyFile: keyFile, log: log}
	return c, c.Reload()
}

// Reload reads the files again.
func (c *CertReloader) Reload() error {
	cert, err := tls.LoadX509KeyPair(c.certFile, c.keyFile)
	if err != nil {
		return err
	}
	c.mu.Lock()
	c.cert = &cert
	c.mod = c.modTime()
	c.mu.Unlock()
	return nil
}

func (c *CertReloader) modTime() time.Time {
	var t time.Time
	for _, f := range []string{c.certFile, c.keyFile} {
		if st, err := os.Stat(f); err == nil && st.ModTime().After(t) {
			t = st.ModTime()
		}
	}
	return t
}

// Watch reloads when the files change, until stop is closed.
func (c *CertReloader) Watch(stop <-chan struct{}) {
	t := time.NewTicker(30 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-stop:
			return
		case <-t.C:
			c.mu.RLock()
			old := c.mod
			c.mu.RUnlock()
			if m := c.modTime(); m.After(old) {
				if err := c.Reload(); err != nil {
					c.log.Warn("tls: reload failed", "err", err)
				} else {
					c.log.Info("tls: certificate reloaded")
				}
			}
		}
	}
}

// GetCertificate implements tls.Config.GetCertificate.
func (c *CertReloader) GetCertificate(*tls.ClientHelloInfo) (*tls.Certificate, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.cert, nil
}

// TLSConfig returns a modern TLS configuration.
func (c *CertReloader) TLSConfig() *tls.Config {
	return &tls.Config{MinVersion: tls.VersionTLS12, GetCertificate: c.GetCertificate,
		CurvePreferences: []tls.CurveID{tls.X25519, tls.CurveP256},
		CipherSuites: []uint16{tls.TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256, tls.TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256,
			tls.TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384, tls.TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384,
			tls.TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305, tls.TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305},
		NextProtos: []string{"h2", "http/1.1"}}
}

var acmeToken = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)

// RedirectHandler redirects plain HTTP to HTTPS and serves ACME http-01
// challenges from webroot.
func RedirectHandler(httpsPort int, webroot string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		const acme = "/.well-known/acme-challenge/"
		if webroot != "" && strings.HasPrefix(r.URL.Path, acme) {
			tok := strings.TrimPrefix(r.URL.Path, acme)
			if !acmeToken.MatchString(tok) {
				http.NotFound(w, r)
				return
			}
			b, err := os.ReadFile(path.Join(webroot, ".well-known/acme-challenge", tok))
			if err != nil {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "text/plain")
			_, _ = w.Write(b)
			return
		}
		host := r.Host
		if h, _, err := net.SplitHostPort(host); err == nil {
			host = h
		}
		if strings.Contains(host, ":") {
			host = "[" + host + "]"
		}
		if httpsPort != 443 {
			host = fmt.Sprintf("%s:%d", host, httpsPort)
		}
		http.Redirect(w, r, "https://"+host+r.URL.RequestURI(), http.StatusMovedPermanently)
	})
}
