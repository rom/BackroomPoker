// Package store keeps the high score table and the player profiles (XP)
// in JSON files written atomically.
package store

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"
)

// Entry is one row of the high score table.
type Entry struct {
	Name       string    `json:"name"`
	Score      int64     `json:"score"`
	Date       time.Time `json:"date"`
	Difficulty string    `json:"difficulty"`
	Variant    string    `json:"variant"`
	Structure  string    `json:"structure"`
	Mode       string    `json:"mode"`
	Venue      string    `json:"venue"`
	Result     string    `json:"result"` // English; clients word it from outcome, place and profit
	Outcome    string    `json:"outcome,omitempty"`
	Place      int       `json:"place,omitempty"`
	Profit     int64     `json:"profit,omitempty"`
	Hands      int       `json:"hands"`
	Level      int       `json:"level"` // player level at the time
}

// Profile is what is remembered about a player name.
type Profile struct {
	Name      string    `json:"name"`
	XP        int64     `json:"xp"`
	Games     int       `json:"games"`
	HandsWon  int       `json:"handsWon"`
	Wins      int       `json:"wins"`
	BestScore int64     `json:"bestScore"`
	Seen      time.Time `json:"seen"`
}

// Level returns the player level for an XP total: level L needs
// 50*L*(L-1) XP (100, 300, 600, 1000, ...).
func Level(xp int64) int {
	l := 1
	for 50*int64(l+1)*int64(l) <= xp && l < 999 {
		l++
	}
	return l
}

// LevelXP returns the XP at which level l starts.
func LevelXP(l int) int64 { return 50 * int64(l) * int64(l-1) }

// Title is the rank name of a level.
func Title(l int) string {
	titles := []string{"Fish", "Rookie", "Regular", "Grinder", "Card Sharp", "Shark", "High Roller", "Pro", "Champion", "Legend", "Poker God"}
	i := (l - 1) / 3
	if i >= len(titles) {
		i = len(titles) - 1
	}
	return titles[i]
}

// Store holds scores and profiles.
type Store struct {
	mu          sync.Mutex
	dir         string
	maxScores   int
	maxProfiles int
	scores      map[string][]Entry // by difficulty
	profiles    map[string]*Profile
}

// Open loads the store from dir (creating it if needed).
func Open(dir string, maxScores, maxProfiles int) (*Store, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	s := &Store{dir: dir, maxScores: maxScores, maxProfiles: maxProfiles, scores: map[string][]Entry{}, profiles: map[string]*Profile{}}
	var list []Entry
	if err := readJSON(filepath.Join(dir, "scores.json"), &list); err != nil {
		return nil, err
	}
	for _, e := range list {
		s.scores[e.Difficulty] = append(s.scores[e.Difficulty], e)
	}
	for d := range s.scores {
		s.sortTrim(d)
	}
	var profs []*Profile
	if err := readJSON(filepath.Join(dir, "profiles.json"), &profs); err != nil {
		return nil, err
	}
	for _, p := range profs {
		s.profiles[Key(p.Name)] = p
	}
	return s, nil
}

func readJSON(path string, v any) error {
	if st, err := os.Stat(path); err == nil && st.Size() > 64<<20 {
		return errors.New(path + ": file too large")
	}
	b, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	return json.Unmarshal(b, v)
}

// writeJSON writes atomically: temp file, fsync, rename.
func writeJSON(path string, v any) error {
	b, err := json.MarshalIndent(v, "", " ")
	if err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
	if err != nil {
		return err
	}
	tmp := f.Name()
	defer os.Remove(tmp)
	if _, err := f.Write(b); err != nil {
		f.Close()
		return err
	}
	if err := f.Sync(); err != nil {
		f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func (s *Store) sortTrim(d string) {
	l := s.scores[d]
	sort.SliceStable(l, func(i, j int) bool {
		if l[i].Score != l[j].Score {
			return l[i].Score > l[j].Score
		}
		return l[i].Date.Before(l[j].Date)
	})
	if len(l) > s.maxScores {
		l = l[:s.maxScores]
	}
	s.scores[d] = l
}

// Key normalises a player name for lookups.
func Key(name string) string { return strings.ToLower(strings.TrimSpace(name)) }

// CleanName validates a player name: 1-16 letters, digits, spaces, '-',
// '_', '.' or '\”.
func CleanName(name string) (string, error) {
	name = strings.Join(strings.Fields(name), " ")
	if name == "" {
		return "", errors.New("please enter a name")
	}
	if len([]rune(name)) > 16 {
		return "", errors.New("the name may have at most 16 characters")
	}
	for _, r := range name {
		if !(unicode.IsLetter(r) || unicode.IsDigit(r) || r == ' ' || r == '-' || r == '_' || r == '.' || r == '\'') {
			return "", errors.New("the name may only contain letters, digits, spaces and - _ . '")
		}
	}
	return name, nil
}

// Add records a score and returns its rank (1-based) in its difficulty,
// or 0 when it did not make the list.
func (s *Store) Add(e Entry) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.scores[e.Difficulty] = append(s.scores[e.Difficulty], e)
	s.sortTrim(e.Difficulty)
	rank := 0
	for i, x := range s.scores[e.Difficulty] {
		if x.Date.Equal(e.Date) && x.Name == e.Name && x.Score == e.Score {
			rank = i + 1
			break
		}
	}
	return rank, s.saveScores()
}

func (s *Store) saveScores() error {
	var all []Entry
	for _, l := range s.scores {
		all = append(all, l...)
	}
	sort.Slice(all, func(i, j int) bool { return all[i].Score > all[j].Score })
	return writeJSON(filepath.Join(s.dir, "scores.json"), all)
}

// Top returns the best n entries of a difficulty ("all" merges them).
func (s *Store) Top(difficulty string, n int) []Entry {
	s.mu.Lock()
	defer s.mu.Unlock()
	var l []Entry
	if difficulty == "all" || difficulty == "" {
		for _, x := range s.scores {
			l = append(l, x...)
		}
	} else {
		l = append(l, s.scores[difficulty]...)
	}
	sort.SliceStable(l, func(i, j int) bool {
		if l[i].Score != l[j].Score {
			return l[i].Score > l[j].Score
		}
		return l[i].Date.Before(l[j].Date)
	})
	if len(l) > n {
		l = l[:n]
	}
	if l == nil {
		l = []Entry{}
	}
	return l
}

// Profile returns a copy of the profile of name (zero if unknown).
func (s *Store) Profile(name string) Profile {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p, ok := s.profiles[Key(name)]; ok {
		return *p
	}
	return Profile{Name: name}
}

// Update changes a profile and saves.
func (s *Store) Update(name string, fn func(p *Profile)) (Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p, ok := s.profiles[Key(name)]
	if !ok {
		p = &Profile{Name: name}
		s.profiles[Key(name)] = p
	}
	fn(p)
	p.Seen = time.Now().UTC()
	if len(s.profiles) > s.maxProfiles {
		// forget the players not seen for the longest time
		var ps []*Profile
		for _, x := range s.profiles {
			ps = append(ps, x)
		}
		sort.Slice(ps, func(i, j int) bool { return ps[i].Seen.After(ps[j].Seen) })
		for _, x := range ps[s.maxProfiles:] {
			delete(s.profiles, Key(x.Name))
		}
	}
	var all []*Profile
	for _, x := range s.profiles {
		all = append(all, x)
	}
	sort.Slice(all, func(i, j int) bool { return all[i].XP > all[j].XP })
	return *p, writeJSON(filepath.Join(s.dir, "profiles.json"), all)
}
