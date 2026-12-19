package poker

import (
	"errors"
	"fmt"
	mrand "math/rand/v2"
	"sort"
	"time"
)

// Config holds the choices made when a game is created.
type Config struct {
	Variant       string `json:"variant"`
	Structure     string `json:"structure"`
	Mode          string `json:"mode"`
	Difficulty    string `json:"difficulty"`
	Venue         string `json:"venue"`
	Opponents     int    `json:"opponents"`
	PlayerName    string `json:"name"`
	StartingStack int64  `json:"startingStack"`
	SmallBlind    int64  `json:"smallBlind"`
	BigBlind      int64  `json:"bigBlind"`
	Ante          int64  `json:"ante"`
	HandsPerLevel int    `json:"handsPerLevel"`
}

// Validate fills defaults and checks the configuration.
func (c *Config) Validate() error {
	v, err := FindVariant(c.Variant)
	if err != nil {
		return err
	}
	if c.Structure == "" {
		c.Structure = v.DefaultStructure
	}
	if !ValidStructure(c.Structure) {
		return fmt.Errorf("unknown betting structure %q", c.Structure)
	}
	if c.Mode == "" {
		c.Mode = "tournament"
	}
	if !ValidMode(c.Mode) {
		return fmt.Errorf("unknown mode %q", c.Mode)
	}
	if _, err := FindDifficulty(c.Difficulty); err != nil {
		return err
	}
	if !ValidVenue(c.Venue) {
		return fmt.Errorf("unknown venue %q", c.Venue)
	}
	if c.Opponents < 1 || c.Opponents > 5 {
		return errors.New("opponents must be between 1 and 5")
	}
	if c.BigBlind <= 0 {
		c.BigBlind = 20
	}
	if c.SmallBlind <= 0 || c.SmallBlind > c.BigBlind {
		c.SmallBlind = c.BigBlind / 2
	}
	if c.SmallBlind <= 0 {
		c.SmallBlind = 1
	}
	if c.StartingStack <= 0 {
		c.StartingStack = c.BigBlind * 75
	}
	if c.StartingStack < c.BigBlind*5 || c.StartingStack > c.BigBlind*100000 {
		return errors.New("starting stack must be between 5 and 100000 big blinds")
	}
	if c.Ante < 0 || c.Ante > c.BigBlind {
		return errors.New("ante must be between 0 and the big blind")
	}
	if c.HandsPerLevel <= 0 {
		c.HandsPerLevel = 8
	}
	if c.HandsPerLevel > 1000 {
		c.HandsPerLevel = 1000
	}
	return nil
}

// Seat is one player at the table.
type Seat struct {
	Index     int
	Char      Character
	Human     bool
	Name      string
	Stack     int64
	Bet       int64 // in front of the player this betting round
	Committed int64 // total put in this hand
	Cards     []Card
	Up        []bool // stud: card is face up
	Folded    bool
	AllIn     bool
	Out       bool // busted (tournament) / left
	Acted     bool
	CanRaise  bool
	Shown     bool // cards revealed this hand
	Last      string
	handStart int64
	place     int
}

func (s *Seat) inHand() bool { return !s.Out && !s.Folded }
func (s *Seat) canAct() bool { return !s.Out && !s.Folded && !s.AllIn }
func (s *Seat) visible() []Card {
	var out []Card
	for i, c := range s.Cards {
		if i < len(s.Up) && s.Up[i] {
			out = append(out, c)
		}
	}
	return out
}

// Event is one step of the game, replayed and animated by the client.
type Event map[string]any

// Result is the outcome of a finished game.
type Result struct {
	Outcome    string `json:"outcome"` // won, busted, cashout, quit
	Title      string `json:"title"`
	Place      int    `json:"place"`
	Players    int    `json:"players"`
	FinalStack int64  `json:"finalStack"`
	Profit     int64  `json:"profit"`
	Hands      int    `json:"hands"`
	HandsWon   int    `json:"handsWon"`
	BiggestPot int64  `json:"biggestPot"`
	BestHand   string `json:"bestHand"`
	// BestHandCode is BestHand in language-neutral form (see HandValue.Code).
	BestHandCode []int `json:"bestHandCode,omitempty"`
	XP           int64 `json:"xp"`
	Score        int64 `json:"score"`
}

// Game is one table: the human (seat 0) against computer players.
type Game struct {
	ID      string
	Cfg     Config
	V       Variant
	Diff    Difficulty
	Created time.Time

	Seats  []*Seat
	Dealer int
	Hand   int
	Level  int
	SB, BB int64
	Ante   int64

	Board    []Card
	Pot      int64 // collected from finished betting rounds
	Street   int
	Phase    string // idle, betting, draw, handOver, gameOver
	ToAct    int
	CurBet   int64
	MinRaise int64
	Raises   int
	drawLeft []int
	revealed bool

	SessionXP  int64
	HandsWon   int
	BiggestPot int64
	BestHand   HandValue
	bestDesc   string
	Result     *Result
	Submitted  bool

	// tendencies of the human, read by strong computer players
	humanActs, humanRaises, humanVPIP, humanHands int
	humanAggrThisHand                             bool
	lastAggressor                                 int

	rng    *mrand.Rand
	deck   *Deck
	events []Event
}

// NewGame creates a game. Call Next to deal the first hand.
func NewGame(id string, cfg Config, rng *mrand.Rand) (*Game, error) {
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	v, _ := FindVariant(cfg.Variant)
	d, _ := FindDifficulty(cfg.Difficulty)
	if rng == nil {
		rng = NewRNG()
	}
	g := &Game{ID: id, Cfg: cfg, V: v, Diff: d, Created: time.Now(), rng: rng, Phase: "idle", Level: 1, lastAggressor: -1}
	g.SB, g.BB, g.Ante = cfg.SmallBlind, cfg.BigBlind, cfg.Ante
	g.Seats = append(g.Seats, &Seat{Index: 0, Human: true, Name: cfg.PlayerName, Char: Character{ID: "player", Name: cfg.PlayerName}, Stack: cfg.StartingStack})
	used := map[string]bool{}
	for i := 1; i <= cfg.Opponents; i++ {
		ch := g.pickCharacter(used)
		g.Seats = append(g.Seats, &Seat{Index: i, Char: ch, Name: ch.Name, Stack: cfg.StartingStack})
	}
	g.Dealer = rng.IntN(len(g.Seats))
	return g, nil
}

func (g *Game) pickCharacter(used map[string]bool) Character {
	for _, s := range g.Seats {
		used[s.Char.ID] = true
	}
	var free []Character
	for _, c := range Characters {
		if !used[c.ID] {
			free = append(free, c)
		}
	}
	if len(free) == 0 {
		free = Characters
	}
	c := free[g.rng.IntN(len(free))]
	used[c.ID] = true
	return c
}

func (g *Game) emit(t string, kv ...any) {
	e := Event{"t": t}
	for i := 0; i+1 < len(kv); i += 2 {
		e[kv[i].(string)] = kv[i+1]
	}
	g.events = append(g.events, e)
}

// TakeEvents returns and clears the pending events.
func (g *Game) TakeEvents() []Event {
	ev := g.events
	g.events = nil
	if ev == nil {
		ev = []Event{}
	}
	return ev
}

func (g *Game) n() int { return len(g.Seats) }

// next returns the next seat index after from (clockwise) matching pred, or -1.
func (g *Game) next(from int, pred func(*Seat) bool) int {
	for k := 1; k <= g.n(); k++ {
		i := (from + k) % g.n()
		if pred(g.Seats[i]) {
			return i
		}
	}
	return -1
}

func (g *Game) count(pred func(*Seat) bool) int {
	c := 0
	for _, s := range g.Seats {
		if pred(s) {
			c++
		}
	}
	return c
}

func alive(s *Seat) bool     { return !s.Out }
func inHand(s *Seat) bool    { return s.inHand() }
func canAct(s *Seat) bool    { return s.canAct() }
func (g *Game) human() *Seat { return g.Seats[0] }

// ---------------------------------------------------------------------------
// public actions

// ErrNotYourTurn is returned for actions out of turn.
var ErrNotYourTurn = errors.New("it is not your turn")

// Next starts the next hand (between hands only).
func (g *Game) Next() error {
	switch g.Phase {
	case "idle", "handOver":
	case "gameOver":
		return errors.New("the game is over")
	default:
		return errors.New("the hand is still running")
	}
	g.startHand()
	g.run()
	return nil
}

// Action is a decision of the human.
type Action struct {
	Kind   string `json:"action"` // fold, check, call, bet, raise, allin
	Amount int64  `json:"amount"` // bet/raise: the total to bet this round
}

// Act applies the human's betting decision.
func (g *Game) Act(a Action) error {
	if g.Phase != "betting" || g.ToAct != 0 {
		return ErrNotYourTurn
	}
	if err := g.apply(0, a); err != nil {
		return err
	}
	g.run()
	return nil
}

// Draw exchanges the human's cards at the given positions (draw games).
func (g *Game) Draw(discard []int) error {
	if g.Phase != "draw" || len(g.drawLeft) == 0 || g.drawLeft[0] != 0 {
		return ErrNotYourTurn
	}
	if err := g.doDraw(0, discard); err != nil {
		return err
	}
	g.drawLeft = g.drawLeft[1:]
	g.run()
	return nil
}

// Quit ends the game: a cash out in cash games, a forfeit in tournaments.
func (g *Game) Quit() {
	if g.Phase == "gameOver" {
		return
	}
	h := g.human()
	stack := h.Stack
	if g.Phase == "betting" || g.Phase == "draw" {
		// leaving in the middle of a hand forfeits what is already in the pot
		h.Folded = true
	}
	if g.Cfg.Mode == "cash" {
		g.finish("cashout", 0, stack)
	} else {
		place := g.count(alive)
		g.finish("quit", place, stack)
	}
}

// ---------------------------------------------------------------------------
// hand flow

func (g *Game) startHand() {
	g.Hand++
	g.Board = nil
	g.Pot = 0
	g.Street = 0
	g.revealed = false
	g.lastAggressor = -1
	g.humanAggrThisHand = false

	// cash game: replace busted opponents
	if g.Cfg.Mode == "cash" {
		for _, s := range g.Seats[1:] {
			if s.Stack <= 0 {
				used := map[string]bool{}
				ch := g.pickCharacter(used)
				s.Char, s.Name, s.Stack, s.Out = ch, ch.Name, g.Cfg.StartingStack, false
				g.emit("seatChange", "seat", s.Index, "name", s.Name, "char", ch.ID, "bio", ch.Bio, "style", ch.Style, "stack", s.Stack)
				g.say(s, "join")
			}
		}
	}

	// tournament: blinds go up
	if g.Cfg.Mode == "tournament" && g.Hand > 1 && (g.Hand-1)%g.Cfg.HandsPerLevel == 0 {
		g.Level++
		g.SB, g.BB, g.Ante = blindsFor(g.Cfg, g.Level)
		g.emit("levelUp", "level", g.Level, "sb", g.SB, "bb", g.BB, "ante", g.Ante)
		g.addXP(int64(20*(g.Level-1)), "levelSurvived", fmt.Sprintf("Survived to blind level %d", g.Level), "level", g.Level)
	}

	for _, s := range g.Seats {
		s.Bet, s.Committed = 0, 0
		s.Cards, s.Up = nil, nil
		s.Folded, s.AllIn, s.Acted, s.Shown = false, false, false, false
		s.Last = ""
		s.handStart = s.Stack
		if s.Stack <= 0 {
			s.Out = true
		}
	}
	g.deck = NewDeck(g.rng, g.V.ShortDeck)
	g.Dealer = g.next(g.Dealer, alive)

	seats := make([]Event, 0, g.n())
	for _, s := range g.Seats {
		seats = append(seats, Event{"seat": s.Index, "stack": s.Stack, "out": s.Out})
	}
	g.emit("handStart", "hand", g.Hand, "level", g.Level, "sb", g.SB, "bb", g.BB, "ante", g.Ante, "dealer", g.Dealer, "seats", seats,
		"nextLevelIn", g.handsToNextLevel())
	g.humanHands++

	ante := g.Ante
	if g.V.Kind == "stud" && ante < g.BB/5 {
		ante = max(1, g.BB/5)
	}
	if ante > 0 {
		for _, s := range g.Seats {
			if !s.Out {
				g.post(s, ante, "ante", false)
			}
		}
		// antes go straight into the pot
		g.collect(false)
	}

	if g.V.Kind == "stud" {
		g.dealStud(0)
		g.startBetting()
		return
	}

	// blinds
	var sbSeat, bbSeat int
	if g.count(alive) == 2 {
		sbSeat = g.Dealer
	} else {
		sbSeat = g.next(g.Dealer, alive)
	}
	bbSeat = g.next(sbSeat, alive)
	g.post(g.Seats[sbSeat], g.SB, "sb", true)
	g.post(g.Seats[bbSeat], g.BB, "bb", true)

	// hole cards, one at a time round the table starting left of the dealer
	var deal []Event
	for k := 0; k < g.V.HoleCards; k++ {
		for j := 1; j <= g.n(); j++ {
			s := g.Seats[(g.Dealer+j)%g.n()]
			if s.Out {
				continue
			}
			c := g.deck.Deal()
			s.Cards = append(s.Cards, c)
			s.Up = append(s.Up, false)
			deal = append(deal, Event{"seat": s.Index, "card": g.cardFor(s, len(s.Cards)-1), "up": false})
		}
	}
	g.emit("deal", "cards", deal)

	g.Phase = "betting"
	g.CurBet = g.BB
	g.MinRaise = g.BB
	g.Raises = 1
	for _, s := range g.Seats {
		s.Acted = false
		s.CanRaise = true
	}
	g.ToAct = g.next(bbSeat, canAct)
	g.emit("street", "street", g.streetName(), "index", g.Street)
}

func blindsFor(c Config, level int) (sb, bb, ante int64) {
	mult := []float64{1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256}
	m := mult[len(mult)-1] * float64(int(1)<<max(0, level-len(mult)))
	if level-1 < len(mult) {
		m = mult[level-1]
	}
	bb = niceRound(int64(float64(c.BigBlind) * m))
	sb = niceRound(int64(float64(c.SmallBlind) * m))
	if sb >= bb {
		sb = bb / 2
	}
	ante = c.Ante
	if ante > 0 {
		ante = niceRound(int64(float64(c.Ante) * m))
	} else if level >= 5 {
		ante = niceRound(bb / 10)
	}
	return max(1, sb), max(2, bb), ante
}

// niceRound rounds to 1-2-5 style amounts.
func niceRound(v int64) int64 {
	if v < 10 {
		return max(1, v)
	}
	p := int64(1)
	for v/p >= 100 {
		p *= 10
	}
	return (v + p/2) / p * p
}

func (g *Game) handsToNextLevel() int {
	if g.Cfg.Mode != "tournament" {
		return 0
	}
	return g.Cfg.HandsPerLevel - (g.Hand-1)%g.Cfg.HandsPerLevel
}

// cardFor returns what the human may see of a seat's card.
func (g *Game) cardFor(s *Seat, i int) string {
	if s.Human || s.Shown || (i < len(s.Up) && s.Up[i]) {
		return s.Cards[i].String()
	}
	return "XX"
}

func (g *Game) post(s *Seat, amt int64, kind string, asBet bool) {
	amt = min(amt, s.Stack)
	s.Stack -= amt
	s.Committed += amt
	if asBet {
		s.Bet += amt
	} else {
		g.Pot += amt
	}
	if s.Stack == 0 {
		s.AllIn = true
	}
	g.emit("post", "seat", s.Index, "kind", kind, "amount", amt, "bet", s.Bet, "stack", s.Stack, "allIn", s.AllIn)
}

func (g *Game) dealStud(street int) {
	var deal []Event
	order := []int{}
	for j := 1; j <= g.n(); j++ {
		s := g.Seats[(g.Dealer+j)%g.n()]
		if s.inHand() {
			order = append(order, s.Index)
		}
	}
	var pattern []bool // up?
	switch street {
	case 0:
		pattern = []bool{false, false, true}
	case 4:
		pattern = []bool{false}
	default:
		pattern = []bool{true}
	}
	for _, up := range pattern {
		for _, i := range order {
			s := g.Seats[i]
			s.Cards = append(s.Cards, g.deck.Deal())
			s.Up = append(s.Up, up)
			deal = append(deal, Event{"seat": i, "card": g.cardFor(s, len(s.Cards)-1), "up": up})
		}
	}
	g.emit("deal", "cards", deal)
}

func (g *Game) streetName() string {
	switch g.V.Kind {
	case "board":
		return []string{"Pre-flop", "Flop", "Turn", "River"}[g.Street]
	case "draw":
		return []string{"Before the draw", "After the draw"}[g.Street]
	default:
		return []string{"Third street", "Fourth street", "Fifth street", "Sixth street", "Seventh street"}[g.Street]
	}
}

func (g *Game) lastStreet() int {
	switch g.V.Kind {
	case "board":
		return 3
	case "draw":
		return 1
	default:
		return 4
	}
}

// betUnit is the fixed-limit bet size for the current street.
func (g *Game) betUnit() int64 {
	big := false
	switch g.V.Kind {
	case "board", "stud":
		big = g.Street >= 2
	case "draw":
		big = g.Street >= 1
	}
	if big {
		return 2 * g.BB
	}
	return g.BB
}

// startBetting opens a betting round after the cards of a street are dealt
// (for stud third street, the bring-in is posted here).
func (g *Game) startBetting() {
	g.Phase = "betting"
	g.CurBet = 0
	g.MinRaise = g.BB
	g.Raises = 0
	for _, s := range g.Seats {
		s.Acted = false
		s.CanRaise = true
		s.Last = ""
	}
	first := g.next(g.Dealer, canAct)
	if g.V.Kind == "stud" {
		if g.Street == 0 {
			// lowest up card brings it in
			low := -1
			var lowCard Card
			for _, s := range g.Seats {
				if !s.inHand() {
					continue
				}
				c := s.visible()[0]
				if low < 0 || c.Rank() < lowCard.Rank() || (c.Rank() == lowCard.Rank() && c.Suit() < lowCard.Suit()) {
					low, lowCard = s.Index, c
				}
			}
			bs := g.Seats[low]
			if !bs.AllIn {
				g.post(bs, max(1, g.SB/2), "bringin", true)
				bs.Acted = true
			}
			g.CurBet = max(bs.Bet, 1)
			g.MinRaise = g.BB - g.CurBet
			if g.MinRaise <= 0 {
				g.MinRaise = g.BB
			}
			first = g.next(low, canAct)
		} else {
			// best visible hand acts first
			best := -1
			var bv HandValue
			for k := 1; k <= g.n(); k++ {
				s := g.Seats[(g.Dealer+k)%g.n()]
				if !s.inHand() {
					continue
				}
				v := Eval(s.visible(), false)
				if best < 0 || v > bv {
					best, bv = s.Index, v
				}
			}
			if best >= 0 && g.Seats[best].canAct() {
				first = best
			} else if best >= 0 {
				first = g.next(best, canAct)
			}
		}
	}
	g.ToAct = first
	g.emit("street", "street", g.streetName(), "index", g.Street)
}

// run advances computer players until the human must act or the hand ends.
func (g *Game) run() {
	for guard := 0; guard < 10000; guard++ {
		switch g.Phase {
		case "betting":
			if g.count(inHand) == 1 {
				g.endRound()
				continue
			}
			if g.roundComplete() {
				g.endRound()
				continue
			}
			if g.ToAct < 0 || !g.needsAct(g.Seats[g.ToAct]) {
				from := g.ToAct
				if from < 0 {
					from = g.Dealer
				}
				g.ToAct = g.nextToAct(from)
				if g.ToAct < 0 {
					g.endRound()
					continue
				}
			}
			if g.ToAct == 0 {
				return
			}
			s := g.Seats[g.ToAct]
			a := g.decide(s)
			if err := g.apply(s.Index, a); err != nil {
				// should not happen; fold defensively
				_ = g.apply(s.Index, Action{Kind: "fold"})
			}
		case "draw":
			if len(g.drawLeft) == 0 {
				g.Street++
				g.startBettingOrRunout()
				continue
			}
			i := g.drawLeft[0]
			if i == 0 {
				return
			}
			_ = g.doDraw(i, g.aiDiscards(g.Seats[i]))
			g.drawLeft = g.drawLeft[1:]
		default:
			return
		}
	}
}

func (g *Game) roundComplete() bool {
	for _, s := range g.Seats {
		if s.canAct() && (!s.Acted || s.Bet < g.CurBet) {
			// a lone player who is not behind has nothing left to decide
			if g.count(canAct) == 1 && s.Bet >= g.CurBet {
				continue
			}
			return false
		}
	}
	return true
}

// legal describes what the player to act may do.
type legal struct {
	toCall       int64
	canCheck     bool
	canRaise     bool
	minTo, maxTo int64
	potTo        int64
	fixed        bool
	fixedTo      int64
	isBet        bool
}

func (g *Game) legalFor(s *Seat) legal {
	var l legal
	l.toCall = min(g.CurBet-s.Bet, s.Stack)
	l.canCheck = s.Bet >= g.CurBet
	l.isBet = g.CurBet == 0 || (g.V.Kind == "stud" && g.Street == 0 && g.Raises == 0)
	all := s.Bet + s.Stack
	potAfterCall := g.Pot + g.betsTotal() + (g.CurBet - s.Bet)
	l.potTo = g.CurBet + potAfterCall
	switch g.Cfg.Structure {
	case "fixed":
		l.fixed = true
		unit := g.betUnit()
		to := g.CurBet + unit
		if g.CurBet < unit {
			to = unit
		}
		l.minTo, l.maxTo, l.fixedTo = to, to, to
		l.canRaise = s.CanRaise && g.Raises < 4
	case "potlimit":
		l.minTo = g.CurBet + g.MinRaise
		l.maxTo = l.potTo
		l.canRaise = s.CanRaise
	default:
		l.minTo = g.CurBet + g.MinRaise
		l.maxTo = all
		l.canRaise = s.CanRaise
	}
	if g.CurBet == 0 && l.minTo < g.BB {
		l.minTo = g.BB
	}
	if l.maxTo < l.minTo {
		l.maxTo = l.minTo
	}
	// short stacks can only go all in
	if all <= g.CurBet {
		l.canRaise = false
	}
	if l.minTo > all {
		l.minTo = all
	}
	if l.maxTo > all {
		l.maxTo = all
	}
	l.potTo = min(max(l.potTo, l.minTo), l.maxTo)
	return l
}

func (g *Game) betsTotal() int64 {
	var t int64
	for _, s := range g.Seats {
		t += s.Bet
	}
	return t
}

func (g *Game) apply(i int, a Action) error {
	s := g.Seats[i]
	l := g.legalFor(s)
	kind := a.Kind
	switch kind {
	case "fold":
		s.Folded = true
		s.Last = "Fold"
		s.Acted = true
		g.emit("action", "seat", i, "action", "fold", "bet", s.Bet, "stack", s.Stack, "added", 0)
	case "check":
		if !l.canCheck {
			return errors.New("you cannot check, there is a bet to call")
		}
		s.Acted = true
		s.Last = "Check"
		g.emit("action", "seat", i, "action", "check", "bet", s.Bet, "stack", s.Stack, "added", 0)
	case "call":
		if l.canCheck {
			return g.apply(i, Action{Kind: "check"})
		}
		amt := l.toCall
		g.move(s, amt)
		s.Acted = true
		s.Last = "Call"
		if s.AllIn {
			s.Last = "All in"
		}
		g.emit("action", "seat", i, "action", "call", "bet", s.Bet, "stack", s.Stack, "added", amt, "allIn", s.AllIn)
	case "bet", "raise", "allin":
		to := a.Amount
		if kind == "allin" {
			to = s.Bet + s.Stack
			if to <= g.CurBet {
				return g.apply(i, Action{Kind: "call"})
			}
			if l.fixed && to > l.maxTo {
				to = l.maxTo
			}
			if g.Cfg.Structure == "potlimit" && to > l.maxTo {
				to = l.maxTo
			}
		}
		if !l.canRaise {
			if kind == "allin" || s.Bet+s.Stack <= g.CurBet {
				return g.apply(i, Action{Kind: "call"})
			}
			return errors.New("you cannot raise now")
		}
		if to < l.minTo {
			to = l.minTo
		}
		if to > l.maxTo {
			to = l.maxTo
		}
		if to <= g.CurBet {
			return g.apply(i, Action{Kind: "call"})
		}
		added := to - s.Bet
		g.move(s, added)
		inc := to - g.CurBet
		wasBet := l.isBet
		if (l.fixed && to >= l.fixedTo) || (!l.fixed && inc >= g.MinRaise) {
			if !l.fixed {
				g.MinRaise = max(inc, g.BB)
				if g.V.Kind == "stud" && g.Street == 0 && wasBet {
					g.MinRaise = g.betUnit()
				}
			}
			g.Raises++
			for _, o := range g.Seats {
				if o != s && o.canAct() {
					o.Acted = false
					o.CanRaise = true
				}
			}
		} else {
			// short all-in raise: players who already acted may only call or fold
			for _, o := range g.Seats {
				if o != s && o.canAct() && o.Bet < to {
					if o.Acted {
						o.CanRaise = false
					}
					o.Acted = false
				}
			}
		}
		g.CurBet = to
		s.Acted = true
		g.lastAggressor = i
		act := "raise"
		if wasBet {
			act = "bet"
		}
		if s.AllIn {
			s.Last = "All in"
			act = "allin"
		} else if wasBet {
			s.Last = "Bet"
		} else {
			s.Last = "Raise"
		}
		g.emit("action", "seat", i, "action", act, "bet", s.Bet, "stack", s.Stack, "added", added, "allIn", s.AllIn)
	default:
		return fmt.Errorf("unknown action %q", kind)
	}
	if s.Human {
		g.humanActs++
		if kind == "bet" || kind == "raise" || kind == "allin" {
			g.humanRaises++
		}
		if (kind == "call" || kind == "bet" || kind == "raise" || kind == "allin") && !g.humanAggrThisHand {
			g.humanAggrThisHand = true
			g.humanVPIP++
		}
	}
	if !s.Human && kind != "fold" && kind != "check" && g.rng.Float64() < 0.06 {
		g.say(s, a.Kind)
	}
	if !g.roundComplete() && g.count(inHand) > 1 {
		g.ToAct = g.nextToAct(i)
	}
	return nil
}

func (g *Game) needsAct(o *Seat) bool { return o.canAct() && (!o.Acted || o.Bet < g.CurBet) }

func (g *Game) nextToAct(from int) int { return g.next(from, g.needsAct) }

func (g *Game) move(s *Seat, amt int64) {
	amt = min(amt, s.Stack)
	s.Stack -= amt
	s.Bet += amt
	s.Committed += amt
	if s.Stack == 0 {
		s.AllIn = true
	}
}

// collect moves the bets into the pot and returns an uncalled excess.
func (g *Game) collect(returnUncalled bool) {
	if returnUncalled {
		// the highest commitment beyond what anybody else put in is uncalled
		top, second := -1, int64(0)
		for _, s := range g.Seats {
			if top < 0 || s.Committed > g.Seats[top].Committed {
				if top >= 0 {
					second = max(second, g.Seats[top].Committed)
				}
				top = s.Index
			} else {
				second = max(second, s.Committed)
			}
		}
		if top >= 0 {
			t := g.Seats[top]
			if ex := t.Committed - second; ex > 0 && t.Bet >= ex {
				t.Bet -= ex
				t.Committed -= ex
				t.Stack += ex
				if t.Stack > 0 {
					t.AllIn = false
				}
				g.emit("return", "seat", top, "amount", ex, "stack", t.Stack)
			}
		}
	}
	tot := g.betsTotal()
	for _, s := range g.Seats {
		s.Bet = 0
	}
	g.Pot += tot
	if tot > 0 || !returnUncalled {
		g.emit("collect", "pot", g.Pot)
	}
}

func (g *Game) endRound() {
	g.collect(true)
	if g.count(inHand) == 1 {
		g.awardUncontested()
		return
	}
	if g.Street >= g.lastStreet() {
		g.showdown()
		return
	}
	g.Street++
	switch g.V.Kind {
	case "board":
		g.deck.Burn()
		n := 1
		if g.Street == 1 {
			n = 3
		}
		var cs []string
		for k := 0; k < n; k++ {
			c := g.deck.Deal()
			g.Board = append(g.Board, c)
			cs = append(cs, c.String())
		}
		g.emit("board", "cards", cs, "street", g.streetName(), "index", g.Street)
		g.startBettingOrRunout()
	case "stud":
		g.dealStud(g.Street)
		g.startBettingOrRunout()
	case "draw":
		g.Street-- // the draw happens between the betting rounds
		g.Phase = "draw"
		g.drawLeft = nil
		for k := 1; k <= g.n(); k++ {
			s := g.Seats[(g.Dealer+k)%g.n()]
			if s.inHand() {
				g.drawLeft = append(g.drawLeft, s.Index)
			}
		}
		g.emit("drawStart", "order", g.drawLeft)
	}
}

// startBettingOrRunout starts the next betting round, or, when at most one
// player can still bet, reveals the hands and deals the rest without betting.
func (g *Game) startBettingOrRunout() {
	if g.count(canAct) <= 1 {
		if !g.revealed {
			g.revealed = true
			var hs []Event
			for _, s := range g.Seats {
				if s.inHand() {
					s.Shown = true
					hs = append(hs, Event{"seat": s.Index, "cards": g.seatCards(s)})
				}
			}
			g.emit("reveal", "hands", hs)
		}
		g.Phase = "betting"
		g.CurBet = 0
		for _, s := range g.Seats {
			s.Acted = true
		}
		g.ToAct = -1
		g.emit("street", "street", g.streetName(), "index", g.Street)
		return // run() sees a complete round and moves on
	}
	g.startBetting()
}

func (g *Game) seatCards(s *Seat) []string {
	out := make([]string, len(s.Cards))
	for i := range s.Cards {
		out[i] = g.cardFor(s, i)
	}
	return out
}

func (g *Game) doDraw(i int, discard []int) error {
	s := g.Seats[i]
	seen := map[int]bool{}
	for _, d := range discard {
		if d < 0 || d >= len(s.Cards) || seen[d] {
			return errors.New("invalid card to exchange")
		}
		seen[d] = true
	}
	maxD := g.V.MaxDraw
	if len(discard) == maxD+1 {
		// four may be exchanged when the card kept is an ace
		for k, c := range s.Cards {
			if !seen[k] && c.Rank() == 14 {
				maxD++
				break
			}
		}
	}
	if len(discard) > maxD {
		return fmt.Errorf("you may exchange at most %d cards (%d when you keep an ace)", g.V.MaxDraw, g.V.MaxDraw+1)
	}
	sort.Ints(discard)
	var cards []string
	for _, d := range discard {
		g.deck.Discard(s.Cards[d])
		s.Cards[d] = g.deck.Deal()
		cards = append(cards, g.cardFor(s, d))
	}
	if discard == nil {
		discard = []int{}
	}
	s.Last = fmt.Sprintf("Draws %d", len(discard))
	if len(discard) == 0 {
		s.Last = "Stands pat"
	}
	g.emit("draw", "seat", i, "discard", discard, "cards", cards)
	return nil
}

// ---------------------------------------------------------------------------
// showdown and payouts

func (g *Game) value(s *Seat) (HandValue, []Card) {
	return BestFive(s.Cards, g.Board, g.V.Omaha, g.V.ShortDeck)
}

func (g *Game) awardUncontested() {
	w := g.Seats[g.next(-1, inHand)]
	amt := g.Pot
	w.Stack += amt
	g.Pot = 0
	g.emit("win", "pot", 0, "potName", "Pot", "potIndex", 0, "potCount", 1, "amount", amt,
		"winners", []Event{{"seat": w.Index, "amount": amt}}, "showdown", false)
	if w.Human {
		g.humanWon(amt, false, 0)
	} else if g.rng.Float64() < 0.25 {
		g.say(w, "steal")
	}
	g.endHand()
}

type pot struct {
	amount   int64
	eligible []int
}

func (g *Game) buildPots() []pot {
	var levels []int64
	seen := map[int64]bool{}
	for _, s := range g.Seats {
		if s.inHand() && s.Committed > 0 && !seen[s.Committed] {
			seen[s.Committed] = true
			levels = append(levels, s.Committed)
		}
	}
	sort.Slice(levels, func(a, b int) bool { return levels[a] < levels[b] })
	var pots []pot
	prev := int64(0)
	for li, L := range levels {
		var p pot
		for _, s := range g.Seats {
			c := s.Committed
			if li == len(levels)-1 {
				p.amount += max(0, c-prev) // dead money above the last level
			} else {
				p.amount += max(0, min(c, L)-prev)
			}
			if s.inHand() && s.Committed >= L {
				p.eligible = append(p.eligible, s.Index)
			}
		}
		prev = L
		if p.amount > 0 {
			pots = append(pots, p)
		}
	}
	// antes collected before commitments of folded players may leave chips
	// unaccounted (antes are committed too, so the sum matches g.Pot); any
	// rounding difference goes to the main pot.
	var sum int64
	for _, p := range pots {
		sum += p.amount
	}
	if len(pots) > 0 && sum != g.Pot {
		pots[0].amount += g.Pot - sum
	}
	return pots
}

func (g *Game) showdown() {
	g.Phase = "showdown"
	vals := map[int]HandValue{}
	var hs []Event
	start := g.lastAggressor
	if start < 0 {
		start = g.Dealer
	}
	order := []int{}
	if g.lastAggressor >= 0 && g.Seats[g.lastAggressor].inHand() {
		order = append(order, g.lastAggressor)
	}
	for k := 1; k <= g.n(); k++ {
		i := (start + k) % g.n()
		if g.Seats[i].inHand() && i != g.lastAggressor {
			order = append(order, i)
		}
	}
	for _, i := range order {
		s := g.Seats[i]
		v, best := g.value(s)
		vals[i] = v
		s.Shown = true
		hs = append(hs, Event{"seat": i, "cards": g.seatCards(s), "desc": v.Describe(g.V.ShortDeck), "hand": v.Code(g.V.ShortDeck), "best": cardStrings(best)})
	}
	g.emit("showdown", "hands", hs)

	pots := g.buildPots()
	humanWon := int64(0)
	var humanDesc HandValue
	for pi, p := range pots {
		var best HandValue
		var winners []int
		for _, i := range p.eligible {
			v := vals[i]
			if len(winners) == 0 || v > best {
				best, winners = v, []int{i}
			} else if v == best {
				winners = append(winners, i)
			}
		}
		// odd chips go to the first winners left of the dealer
		sort.Slice(winners, func(a, b int) bool {
			return (winners[a]-g.Dealer-1+g.n())%g.n() < (winners[b]-g.Dealer-1+g.n())%g.n()
		})
		share := p.amount / int64(len(winners))
		odd := p.amount - share*int64(len(winners))
		var ws []Event
		for k, i := range winners {
			amt := share
			if int64(k) < odd {
				amt++
			}
			g.Seats[i].Stack += amt
			ws = append(ws, Event{"seat": i, "amount": amt})
			if i == 0 {
				humanWon += amt
				humanDesc = best
			}
		}
		name := "Main pot"
		if pi > 0 {
			name = fmt.Sprintf("Side pot %d", pi)
		}
		if len(pots) == 1 {
			name = "Pot"
		}
		_, bc := g.value(g.Seats[winners[0]])
		g.emit("win", "pot", pi, "potName", name, "amount", p.amount, "winners", ws, "showdown", len(p.eligible) > 1,
			"desc", best.Describe(g.V.ShortDeck), "hand", best.Code(g.V.ShortDeck), "best", cardStrings(bc), "split", len(winners) > 1,
			"potIndex", pi, "potCount", len(pots))
	}
	g.Pot = 0
	if humanWon > 0 {
		g.humanWon(humanWon, true, humanDesc)
	} else if g.Seats[0].inHand() {
		// the human lost at showdown: maybe a gloat
		for _, s := range g.Seats[1:] {
			if s.inHand() && g.rng.Float64() < 0.35 {
				g.say(s, "win")
				break
			}
		}
	}
	g.endHand()
}

func cardStrings(cs []Card) []string {
	out := make([]string, len(cs))
	for i, c := range cs {
		out[i] = c.String()
	}
	return out
}

func (g *Game) humanWon(amt int64, showdown bool, v HandValue) {
	g.HandsWon++
	if amt > g.BiggestPot {
		g.BiggestPot = amt
	}
	if showdown && v > g.BestHand {
		g.BestHand = v
		g.bestDesc = v.Describe(g.V.ShortDeck)
	}
	xp := 10 + min(50, amt/max(1, g.BB))
	key, reason := "handWon", "Won the hand"
	if showdown {
		xp += 5
		key, reason = "showdownWon", "Won at showdown"
	}
	g.addXP(xp, key, reason)
}

// addXP credits the human with XP. key and params let the client word the
// reason in the player's language; reason is the English fallback.
func (g *Game) addXP(base int64, key, reason string, params ...any) {
	xp := int64(float64(base)*g.Diff.Mult + 0.5)
	if xp <= 0 {
		return
	}
	g.SessionXP += xp
	g.emit("xp", append([]any{"amount", xp, "total", g.SessionXP, "reason", reason, "key", key}, params...)...)
}

func (g *Game) endHand() {
	g.Phase = "handOver"
	g.ToAct = -1
	// eliminations
	var busted []*Seat
	for _, s := range g.Seats {
		if !s.Out && s.Stack <= 0 {
			busted = append(busted, s)
		}
	}
	remaining := g.count(func(s *Seat) bool { return !s.Out && s.Stack > 0 })
	sort.Slice(busted, func(a, b int) bool { return busted[a].handStart > busted[b].handStart })
	for k, s := range busted {
		place := remaining + k + 1
		s.place = place
		if g.Cfg.Mode == "tournament" || s.Human {
			s.Out = true
		}
		g.emit("bust", "seat", s.Index, "place", place)
		if !s.Human && g.human().Stack > 0 && g.human().Committed > 0 && !g.human().Folded {
			g.addXP(30, "knockout", "Knocked out "+s.Name, "name", s.Name)
		}
	}
	stacks := make([]int64, g.n())
	for i, s := range g.Seats {
		stacks[i] = s.Stack
	}
	g.emit("handEnd", "stacks", stacks)

	h := g.human()
	switch {
	case h.Stack <= 0:
		if g.Cfg.Mode == "cash" {
			g.finish("busted", 0, 0)
		} else {
			g.finish("busted", h.place, 0)
		}
	case g.Cfg.Mode == "tournament" && remaining == 1:
		g.finish("won", 1, h.Stack)
	}
}

func (g *Game) finish(outcome string, place int, stack int64) {
	opp := int64(g.Cfg.Opponents)
	r := &Result{Outcome: outcome, Place: place, Players: g.n(), FinalStack: stack, Hands: g.Hand, HandsWon: g.HandsWon,
		BiggestPot: g.BiggestPot, BestHand: g.bestDesc}
	if g.bestDesc != "" {
		r.BestHandCode = g.BestHand.Code(g.V.ShortDeck)
	}
	r.Profit = stack - g.Cfg.StartingStack
	switch outcome {
	case "won":
		r.Title = "Tournament champion!"
		g.addXP(300+50*opp, "tournamentWon", "Won the tournament")
	case "busted":
		if g.Cfg.Mode == "tournament" {
			r.Title = fmt.Sprintf("Busted out in %s place", ordinal(place))
			switch {
			case place == 2 && opp >= 2:
				g.addXP(100+25*opp, "finished2", "Finished 2nd")
			case place == 3 && opp >= 3:
				g.addXP(50, "finished3", "Finished 3rd")
			}
		} else {
			r.Title = "Busted"
		}
	case "cashout":
		if r.Profit > 0 {
			r.Title = fmt.Sprintf("Cashed out %d chips ahead", r.Profit)
			g.addXP(2*r.Profit/max(1, g.Cfg.BigBlind), "cashProfit", "Cash-out profit")
		} else {
			r.Title = "Cashed out"
		}
	case "quit":
		r.Title = "Left the tournament"
	}
	r.XP = g.SessionXP
	r.Score = g.SessionXP
	g.Result = r
	g.Phase = "gameOver"
	g.ToAct = -1
	g.emit("gameOver", "result", r)
}

func ordinal(n int) string {
	switch {
	case n%100 >= 11 && n%100 <= 13:
		return fmt.Sprintf("%dth", n)
	case n%10 == 1:
		return fmt.Sprintf("%dst", n)
	case n%10 == 2:
		return fmt.Sprintf("%dnd", n)
	case n%10 == 3:
		return fmt.Sprintf("%drd", n)
	}
	return fmt.Sprintf("%dth", n)
}
