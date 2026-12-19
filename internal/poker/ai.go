package poker

import (
	"math"
)

// unknownDeck returns the cards a seat cannot see.
func (g *Game) unknownDeck(me *Seat) []Card {
	known := map[Card]bool{}
	for _, c := range me.Cards {
		known[c] = true
	}
	for _, c := range g.Board {
		known[c] = true
	}
	for _, s := range g.Seats {
		if s == me {
			continue
		}
		for _, c := range s.visible() {
			known[c] = true
		}
	}
	low := 2
	if g.V.ShortDeck {
		low = 6
	}
	var out []Card
	for r := low; r <= 14; r++ {
		for su := 0; su < 4; su++ {
			c := NewCard(r, su)
			if !known[c] {
				out = append(out, c)
			}
		}
	}
	return out
}

// startStrength rates two or more hole cards from 0 (trash) to 1 (aces),
// used to give opponents who raised a stronger range in the simulation.
func startStrength(cs []Card) float64 {
	if len(cs) < 2 {
		return 0.5
	}
	a, b := cs[0], cs[1]
	if len(cs) > 2 {
		// Omaha-ish: best pair of cards plus connectedness of the rest
		best := 0.0
		for i := 0; i < len(cs); i++ {
			for j := i + 1; j < len(cs); j++ {
				best = math.Max(best, startStrength([]Card{cs[i], cs[j]}))
			}
		}
		return best
	}
	hi, lo := a.Rank(), b.Rank()
	if lo > hi {
		hi, lo = lo, hi
	}
	score := float64(hi) / 2 // Chen-like
	if hi == 14 {
		score = 10
	} else if hi == 13 {
		score = 8
	} else if hi == 12 {
		score = 7
	} else if hi == 11 {
		score = 6
	}
	if hi == lo {
		score = math.Max(5, score*2)
	}
	if a.Suit() == b.Suit() {
		score += 2
	}
	gap := hi - lo - 1
	switch {
	case hi == lo:
	case gap == 0:
		score += 1
	case gap == 1:
	case gap == 2:
		score -= 1
	case gap == 3:
		score -= 2
	default:
		score -= 4
	}
	return math.Max(0, math.Min(1, (score+1)/21))
}

// equity estimates the chance that s wins at showdown against the players
// still in the hand, by Monte Carlo simulation of the unseen cards.
func (g *Game) equity(s *Seat, sims int) float64 {
	var opps []*Seat
	for _, o := range g.Seats {
		if o != s && o.inHand() {
			opps = append(opps, o)
		}
	}
	if len(opps) == 0 {
		return 1
	}
	unknown := g.unknownDeck(s)
	finalCards := g.V.HoleCards
	boardN := 0
	if g.V.Kind == "board" {
		boardN = 5
	}
	readOn := g.Diff.Read > 0 && g.V.Kind == "board"
	wins := 0.0
	deck := make([]Card, len(unknown))
	board := make([]Card, 0, 5)
	mine := make([]Card, 0, 7)
	hands := make([][]Card, len(opps))
	for i := range hands {
		hands[i] = make([]Card, 0, 7)
	}
	for it := 0; it < sims; it++ {
		copy(deck, unknown)
		pos := 0
		draw := func() Card {
			j := pos + g.rng.IntN(len(deck)-pos)
			deck[pos], deck[j] = deck[j], deck[pos]
			pos++
			return deck[pos-1]
		}
		// opponents first, so range rejection can redraw their cards
		for k, o := range opps {
			h := hands[k][:0]
			h = append(h, o.visible()...)
			hidden := finalCards - len(o.visible())
			if g.V.Kind == "board" {
				hidden = g.V.HoleCards
			}
			start := len(h)
			for tries := 0; ; tries++ {
				h = h[:start]
				mark := pos
				for n := 0; n < hidden; n++ {
					h = append(h, draw())
				}
				if !readOn || tries >= 3 || o.Last == "" || o.Last == "Check" || o.Last == "Call" {
					break
				}
				// they bet or raised: hands weaker than their range are less likely
				need := 0.25 + 0.35*g.Diff.Read*o.aggressionGuess(g)
				if startStrength(h[start:]) >= need || g.rng.Float64() < 0.25 {
					break
				}
				pos = mark // put the cards back (they stay in the deck region)
			}
			hands[k] = h
		}
		mine = append(mine[:0], s.Cards...)
		if g.V.Kind == "stud" {
			for len(mine) < 7 {
				mine = append(mine, draw())
			}
			for k := range hands {
				for len(hands[k]) < 7 {
					hands[k] = append(hands[k], draw())
				}
			}
		}
		board = append(board[:0], g.Board...)
		for len(board) < boardN {
			board = append(board, draw())
		}
		var my HandValue
		if g.V.Omaha {
			my = EvalOmaha(mine, board, false)
		} else {
			my = Eval(append(mine, board...), g.V.ShortDeck)
		}
		best := true
		ties := 0
		for k := range hands {
			var v HandValue
			if g.V.Omaha {
				v = EvalOmaha(hands[k], board, false)
			} else {
				v = Eval(append(hands[k], board...), g.V.ShortDeck)
			}
			if v > my {
				best = false
				break
			}
			if v == my {
				ties++
			}
		}
		if best {
			wins += 1 / float64(ties+1)
		}
	}
	return wins / float64(sims)
}

// aggressionGuess is how aggressive a player is believed to be (0..1).
func (s *Seat) aggressionGuess(g *Game) float64 {
	if s.Human {
		if g.humanActs < 6 {
			return 0.5
		}
		return math.Min(1, float64(g.humanRaises)/float64(g.humanActs)*2)
	}
	return s.Char.Aggression
}

func (g *Game) gauss() float64 { return g.rng.NormFloat64() }

// decide chooses the action of a computer player.
func (g *Game) decide(s *Seat) Action {
	l := g.legalFor(s)
	d := g.Diff
	ch := s.Char

	// blunders: weak players sometimes do something silly
	if g.rng.Float64() < d.Blunder {
		switch r := g.rng.Float64(); {
		case r < 0.55:
			return Action{Kind: "call"}
		case r < 0.8 && l.canCheck:
			return Action{Kind: "check"}
		case r < 0.9 && l.canRaise:
			return Action{Kind: "raise", Amount: l.minTo}
		default:
			if l.canCheck {
				return Action{Kind: "check"}
			}
			return Action{Kind: "fold"}
		}
	}

	opps := g.count(inHand) - 1
	sims := d.Sims
	if g.V.Omaha {
		sims = sims * 2 / 3
	}
	eq := g.equity(s, max(20, sims))
	eq += g.gauss() * d.Noise
	eq = math.Max(0, math.Min(1, eq))
	fair := 1 / float64(opps+1)
	rel := eq / fair // >1: better than an average hand here

	pot := g.Pot + g.betsTotal()
	toCall := l.toCall
	potOdds := 0.0
	if toCall > 0 {
		potOdds = float64(toCall) / float64(pot+toCall)
	}
	bb := float64(g.BB)
	stackBB := float64(s.Stack) / bb

	// strong players read the human: against a maniac, call lighter
	humanIn := g.Seats[0].inHand() && g.lastAggressor == 0
	loosen := 0.0
	if humanIn && d.Read > 0 {
		ag := g.Seats[0].aggressionGuess(g)
		loosen = d.Read * (ag - 0.35) * 0.25
	}
	// position: acting last is worth a little
	late := 0.0
	if d.Skill > 0 {
		if g.nextToAct(s.Index) < 0 || g.next(s.Index, canAct) == g.next(g.Dealer, canAct) {
			late = 0.04 * d.Skill
		}
	}

	// short stack: push or fold (skilled players)
	if d.Skill >= 0.5 && stackBB <= 10 && g.Cfg.Structure == "nolimit" && l.canRaise {
		need := 1.15 - 0.25*ch.Aggression - 0.1*d.Skill
		if g.V.Kind == "board" && g.Street == 0 {
			need -= 0.1
		}
		if rel >= need {
			return Action{Kind: "allin"}
		}
		if l.canCheck {
			return Action{Kind: "check"}
		}
		if eq >= potOdds+0.02 {
			return Action{Kind: "call"}
		}
		return Action{Kind: "fold"}
	}

	valueLine := 1.25 + 0.35*ch.Tight - 0.3*ch.Aggression - late*3
	bluffP := (0.04 + 0.16*ch.Bluffy) * (0.3 + 0.7*d.Bluff)
	if opps > 1 {
		bluffP /= float64(opps)
	}

	if toCall == 0 || l.canCheck {
		if l.canRaise && rel >= valueLine && g.rng.Float64() < 0.55+0.45*ch.Aggression {
			return g.sized(s, l, eq, false)
		}
		if l.canRaise && rel < 0.9 && g.rng.Float64() < bluffP+late {
			return g.sized(s, l, 0.55, true)
		}
		return Action{Kind: "check"}
	}

	margin := 0.06*ch.Tight - 0.05*(1-ch.Tight)*(1-d.Skill) - loosen
	if d.Skill < 0.3 {
		margin -= 0.08 // weak players call too much
	}
	raiseLine := valueLine + 0.35
	if l.canRaise && rel >= raiseLine && g.rng.Float64() < 0.4+0.6*ch.Aggression {
		return g.sized(s, l, eq, false)
	}
	if eq >= potOdds+margin {
		return Action{Kind: "call"}
	}
	// semi-bluff / bluff raise
	if l.canRaise && g.rng.Float64() < bluffP*0.6 && rel > 0.5 && g.Street < g.lastStreet() {
		return g.sized(s, l, 0.6, true)
	}
	// tiny calls are cheap
	if potOdds < 0.12 && g.rng.Float64() < 0.5*(1-ch.Tight) {
		return Action{Kind: "call"}
	}
	return Action{Kind: "fold"}
}

// sized returns a bet or raise of a size that fits the strength.
func (g *Game) sized(s *Seat, l legal, eq float64, bluff bool) Action {
	if l.fixed {
		return Action{Kind: "raise", Amount: l.minTo}
	}
	pot := float64(g.Pot + g.betsTotal() + (g.CurBet - s.Bet))
	frac := 0.5 + 0.6*eq + 0.2*g.gauss()*(1-g.Diff.Skill)
	if bluff {
		frac = 0.55 + 0.25*g.rng.Float64()
	}
	frac = math.Max(0.33, math.Min(1.3, frac))
	to := g.CurBet + int64(pot*frac)
	if to < l.minTo {
		to = l.minTo
	}
	// commit fully when the bet would be most of the stack anyway
	if float64(to-s.Bet) > 0.65*float64(s.Stack) && !bluff && eq > 0.6 {
		return Action{Kind: "allin"}
	}
	to = roundTo(to, max(1, g.SB))
	to = min(max(to, l.minTo), l.maxTo)
	return Action{Kind: "raise", Amount: to}
}

func roundTo(v, unit int64) int64 {
	if unit <= 1 {
		return v
	}
	return (v + unit/2) / unit * unit
}

// aiDiscards decides which cards a computer player exchanges in draw poker.
func (g *Game) aiDiscards(s *Seat) []int {
	cs := s.Cards
	v := Eval(cs, false)
	cat := v.Category(false)
	var cnt [15]int
	var suits [4]int
	for _, c := range cs {
		cnt[c.Rank()]++
		suits[c.Suit()]++
	}
	keepIf := func(pred func(Card) bool) []int {
		var d []int
		for i, c := range cs {
			if !pred(c) {
				d = append(d, i)
			}
		}
		return d
	}
	// weak players draw badly sometimes
	if g.rng.Float64() < g.Diff.Blunder*2 {
		n := g.rng.IntN(4)
		var d []int
		for i := 0; i < n; i++ {
			d = append(d, i)
		}
		return d
	}
	switch cat {
	case Straight, Flush, FullHouse, StraightFlush:
		return nil
	case Quads:
		return keepIf(func(c Card) bool { return cnt[c.Rank()] == 4 })
	case Trips:
		return keepIf(func(c Card) bool { return cnt[c.Rank()] == 3 })
	case TwoPair:
		return keepIf(func(c Card) bool { return cnt[c.Rank()] == 2 })
	}
	// four to a flush
	for su := 0; su < 4; su++ {
		if suits[su] == 4 {
			return keepIf(func(c Card) bool { return c.Suit() == su })
		}
	}
	// open-ended four to a straight
	var mask uint16
	for _, c := range cs {
		mask |= 1 << c.Rank()
		if c.Rank() == 14 {
			mask |= 1 << 1
		}
	}
	for lo := 2; lo <= 10; lo++ {
		need := uint16(0xF) << lo
		if mask&need == need && cat == HighCard {
			return keepIf(func(c Card) bool { r := c.Rank(); return r >= lo && r < lo+4 })
		}
	}
	if cat == OnePair {
		// keep an ace kicker sometimes
		keepAce := g.rng.Float64() < 0.3
		return keepIf(func(c Card) bool { return cnt[c.Rank()] == 2 || (keepAce && c.Rank() == 14) })
	}
	// nothing: keep the two highest (or an ace alone, drawing four)
	hi1, hi2 := -1, -1
	for i, c := range cs {
		if hi1 < 0 || c.Rank() > cs[hi1].Rank() {
			hi2, hi1 = hi1, i
		} else if hi2 < 0 || c.Rank() > cs[hi2].Rank() {
			hi2 = i
		}
	}
	if cs[hi1].Rank() == 14 && g.rng.Float64() < 0.4 {
		return keepIf(func(c Card) bool { return c == cs[hi1] })
	}
	return keepIf(func(c Card) bool { return c == cs[hi1] || c == cs[hi2] })
}

var quips = map[string][]string{
	"join":  {"Deal me in.", "Room for one more?", "Evening, everyone.", "Let's see what you've got."},
	"raise": {"Let's make it interesting.", "Too rich for you?", "I like my cards.", "Raise."},
	"bet":   {"A little something.", "Let's build a pot.", "Your move."},
	"allin": {"All of it.", "I'm all in, friend.", "Let's dance.", "Everything."},
	"call":  {"I'll see that.", "Call.", "Can't let you have it that cheap."},
	"win":   {"Read you like a book.", "Thank you kindly.", "That's poker.", "Better luck next time."},
	"steal": {"Nobody wanted it?", "I'll take that.", "Too easy."},
}

// say lets a computer player comment. The event carries the English line
// and, for the client to pick a line in the player's language, the kind of
// remark (quip) and a random number n (the client uses n modulo the length
// of its own list).
func (g *Game) say(s *Seat, kind string) {
	q := quips[kind]
	if len(q) == 0 {
		return
	}
	n := g.rng.IntN(1 << 16)
	g.emit("say", "seat", s.Index, "text", q[n%len(q)], "quip", kind, "n", n)
}
