package server

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"sync"
	"time"

	"github.com/rom/backroompoker/internal/poker"
	"github.com/rom/backroompoker/internal/store"
)

// liveGame is a game with its lock and bookkeeping.
type liveGame struct {
	mu       sync.Mutex
	g        *poker.Game
	owner    string // client address
	lastUsed time.Time
	credited bool // XP added to the profile
	baseXP   int64
}

// games keeps the running games in memory.
type games struct {
	mu    sync.Mutex
	m     map[string]*liveGame
	max   int
	maxIP int
	ttl   time.Duration
	store *store.Store
	nowFn func() time.Time
}

func newGames(max, maxIP int, ttl time.Duration, st *store.Store) *games {
	return &games{m: map[string]*liveGame{}, max: max, maxIP: maxIP, ttl: ttl, store: st, nowFn: time.Now}
}

var errTooMany = errors.New("too many games are running, please try again later")

func newID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

func (gs *games) create(cfg poker.Config, owner string) (*liveGame, error) {
	gs.mu.Lock()
	defer gs.mu.Unlock()
	gs.sweepLocked()
	per := 0
	var oldest *liveGame
	var oldestID string
	for id, lg := range gs.m {
		if lg.owner == owner {
			per++
			if oldest == nil || lg.lastUsed.Before(oldest.lastUsed) {
				oldest, oldestID = lg, id
			}
		}
	}
	if per >= gs.maxIP && oldest != nil {
		// a player starting a new game abandons their oldest one
		gs.finishLocked(oldest)
		delete(gs.m, oldestID)
	}
	if len(gs.m) >= gs.max {
		return nil, errTooMany
	}
	id := newID()
	g, err := poker.NewGame(id, cfg, nil)
	if err != nil {
		return nil, err
	}
	lg := &liveGame{g: g, owner: owner, lastUsed: gs.nowFn(), baseXP: gs.store.Profile(cfg.PlayerName).XP}
	gs.m[id] = lg
	return lg, nil
}

func (gs *games) get(id string) *liveGame {
	gs.mu.Lock()
	defer gs.mu.Unlock()
	lg := gs.m[id]
	if lg != nil {
		lg.lastUsed = gs.nowFn()
	}
	return lg
}

// sweep drops idle games; call periodically.
func (gs *games) sweep() {
	gs.mu.Lock()
	defer gs.mu.Unlock()
	gs.sweepLocked()
}

func (gs *games) sweepLocked() {
	now := gs.nowFn()
	for id, lg := range gs.m {
		if now.Sub(lg.lastUsed) > gs.ttl {
			gs.finishLocked(lg)
			delete(gs.m, id)
		}
	}
}

// finishLocked credits the XP of an abandoned game.
func (gs *games) finishLocked(lg *liveGame) {
	lg.mu.Lock()
	defer lg.mu.Unlock()
	if lg.g.Phase != "gameOver" {
		lg.g.Quit()
		lg.g.TakeEvents()
	}
	gs.credit(lg)
}

// credit adds the game's XP to the player's profile once the game is over.
// lg.mu must be held.
func (gs *games) credit(lg *liveGame) {
	if lg.credited || lg.g.Result == nil {
		return
	}
	lg.credited = true
	r := lg.g.Result
	_, _ = gs.store.Update(lg.g.Cfg.PlayerName, func(p *store.Profile) {
		p.XP += r.XP
		p.Games++
		p.HandsWon += r.HandsWon
		if r.Outcome == "won" {
			p.Wins++
		}
		if r.Score > p.BestScore {
			p.BestScore = r.Score
		}
	})
}

func (gs *games) count() int {
	gs.mu.Lock()
	defer gs.mu.Unlock()
	return len(gs.m)
}
