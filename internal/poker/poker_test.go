package poker

import (
	mrand "math/rand/v2"
	"testing"
)

func TestEvalOrdering(t *testing.T) {
	hands := []string{ // weakest to strongest
		"2c 3d 4h 5s 7c 9d Jh",
		"2c 2d 4h 5s 7c 9d Jh",
		"2c 2d 4h 4s 7c 9d Jh",
		"2c 2d 2h 5s 7c 9d Jh",
		"Ac 2d 3h 4s 5c 9d Jh", // wheel
		"6c 7d 8h 9s Tc 2d 3h",
		"Ac Kd Qh Js Tc 2d 3h",
		"2c 4c 6c 8c Tc 2d 3h",
		"2c 2d 2h 5s 5c 9d Jh",
		"2c 2d 2h 2s 5c 9d Jh",
		"Ac 2c 3c 4c 5c 9d Jh",
		"Tc Jc Qc Kc Ac 9d Jh",
	}
	var prev HandValue
	for i, h := range hands {
		v := Eval(MustParse(h), false)
		if i > 0 && v <= prev {
			t.Fatalf("%q (%s) should beat the previous hand", h, v.Describe(false))
		}
		prev = v
	}
	if d := Eval(MustParse("Tc Jc Qc Kc Ac"), false).Describe(false); d != "Royal Flush" {
		t.Fatalf("got %q", d)
	}
	if d := Eval(MustParse("Kc Kd Ks 4c 4d 9h 9s"), false).Describe(false); d != "Full House, Kings over Nines" {
		t.Fatalf("got %q", d)
	}
}

func TestShortDeck(t *testing.T) {
	flush := Eval(MustParse("6c 8c Tc Qc Kc"), true)
	full := Eval(MustParse("Ks Kd Kh 6d 6h"), true)
	if flush <= full {
		t.Fatal("in short deck a flush must beat a full house")
	}
	if flush.Category(true) != Flush || full.Category(true) != FullHouse {
		t.Fatal("categories")
	}
	wheel := Eval(MustParse("Ac 6d 7h 8s 9c"), true)
	if wheel.Category(true) != Straight {
		t.Fatalf("A6789 must be a straight in short deck, got %s", wheel.Describe(true))
	}
	six := Eval(MustParse("6c 7d 8h 9s Tc"), true)
	if six <= wheel {
		t.Fatal("A6789 is the lowest straight")
	}
}

func TestOmahaUsesTwoHoleCards(t *testing.T) {
	// four hearts on the board, one heart in hand: no flush in Omaha
	hole := MustParse("Ah Kc Qd 2s")
	board := MustParse("3h 5h 7h 9h Jc")
	v := EvalOmaha(hole, board, false)
	if v.Category(false) == Flush {
		t.Fatal("Omaha flush needs two hearts in hand")
	}
	best, cards := BestFive(hole, board, true, false)
	if best != v || len(cards) != 5 {
		t.Fatal("BestFive disagrees with EvalOmaha")
	}
}

func TestBestFive(t *testing.T) {
	v, cs := BestFive(MustParse("Ah Kh"), MustParse("Qh Jh Th 2c 3d"), false, false)
	if v.Describe(false) != "Royal Flush" || len(cs) != 5 {
		t.Fatal(v.Describe(false), cs)
	}
	_, cs = BestFive(MustParse("Ah 2d"), MustParse("3c 4s 5h Kc Kd"), false, false)
	if CardsString(cs) != "5h 4s 3c 2d Ah" {
		t.Fatalf("wheel order %s", CardsString(cs))
	}
}

func total(g *Game) int64 {
	t := g.Pot
	for _, s := range g.Seats {
		t += s.Stack + s.Bet
	}
	return t
}

// TestRandomGames plays many games with a random human and checks that
// chips are conserved and every game ends.
func TestRandomGames(t *testing.T) {
	rng := mrand.New(mrand.NewPCG(1, 2))
	n := 0
	for _, v := range Variants {
		for _, st := range Structures {
			for _, mode := range []string{"tournament", "cash"} {
				for opp := 1; opp <= 5; opp += 2 {
					diff := Difficulties[n%len(Difficulties)].ID
					n++
					cfg := Config{Variant: v.ID, Structure: st.ID, Mode: mode, Difficulty: diff, Venue: "vegas",
						Opponents: opp, PlayerName: "Tester", StartingStack: 400, BigBlind: 20, HandsPerLevel: 3}
					if n%3 == 0 {
						cfg.Ante = 5
					}
					g, err := NewGame("t", cfg, mrand.New(mrand.NewPCG(uint64(n), 7)))
					if err != nil {
						t.Fatal(err)
					}
					playRandom(t, g, rng, int64(opp+1)*400)
				}
			}
		}
	}
}

func playRandom(t *testing.T, g *Game, rng *mrand.Rand, chips int64) {
	t.Helper()
	for hand := 0; hand < 60 && g.Phase != "gameOver"; hand++ {
		if err := g.Next(); err != nil {
			t.Fatal(err)
		}
		for steps := 0; g.Phase == "betting" || g.Phase == "draw"; steps++ {
			if steps > 500 {
				t.Fatalf("%s/%s: hand does not end (phase %s, toAct %d)", g.V.ID, g.Cfg.Structure, g.Phase, g.ToAct)
			}
			v := g.View()
			switch {
			case v.Draw != nil:
				var d []int
				for i := 0; i < rng.IntN(4); i++ {
					d = append(d, i)
				}
				if err := g.Draw(d); err != nil {
					t.Fatal(err)
				}
			case v.Prompt != nil:
				p := v.Prompt
				var a Action
				switch r := rng.IntN(10); {
				case r < 2:
					a = Action{Kind: "fold"}
				case r < 6:
					a = Action{Kind: "call"}
				case r < 9 && p.CanRaise:
					a = Action{Kind: "raise", Amount: p.MinTo + rng.Int64N(p.MaxTo-p.MinTo+1)}
				case p.CanRaise:
					a = Action{Kind: "allin"}
				default:
					a = Action{Kind: "call"}
				}
				if err := g.Act(a); err != nil {
					t.Fatalf("%s: %v (%+v, prompt %+v)", g.V.ID, err, a, *p)
				}
			default:
				t.Fatalf("%s: stuck in %s with toAct %d", g.V.ID, g.Phase, g.ToAct)
			}
			g.TakeEvents()
		}
		g.TakeEvents()
		if g.Cfg.Mode == "tournament" {
			if got := total(g); got != chips {
				t.Fatalf("%s/%s: chips not conserved: %d != %d", g.V.ID, g.Cfg.Structure, got, chips)
			}
		}
		for _, s := range g.Seats {
			if s.Stack < 0 {
				t.Fatalf("negative stack")
			}
		}
	}
	if g.Phase != "gameOver" {
		g.Quit()
	}
	if g.Result == nil {
		t.Fatal("no result")
	}
}

func TestSidePots(t *testing.T) {
	g, _ := NewGame("x", Config{Variant: "holdem", Structure: "nolimit", Mode: "tournament", Difficulty: "normal", Venue: "vegas",
		Opponents: 2, PlayerName: "T", StartingStack: 1000, BigBlind: 20}, mrand.New(mrand.NewPCG(3, 3)))
	// craft a showdown: seat 0 all in for 100, seats 1 and 2 for 500, seat 1 best
	g.Hand = 1
	g.Phase = "betting"
	g.Board = MustParse("2c 7d 9h Js Kd")
	cards := []string{"3c 4d", "Kc Kh", "Ac Qd"}
	commit := []int64{100, 500, 500}
	for i, s := range g.Seats {
		s.Cards = MustParse(cards[i])
		s.Up = []bool{false, false}
		s.Committed = commit[i]
		s.Stack = 1000 - commit[i]
		g.Pot += commit[i]
	}
	g.showdown()
	if g.Seats[1].Stack != 500+1100 {
		t.Fatalf("seat 1 should win everything: %d", g.Seats[1].Stack)
	}
	if total(g) != 3000 {
		t.Fatal("chips")
	}
}

func TestEquitySanity(t *testing.T) {
	g, _ := NewGame("x", Config{Variant: "holdem", Structure: "nolimit", Mode: "tournament", Difficulty: "insane", Venue: "vegas",
		Opponents: 1, PlayerName: "T"}, mrand.New(mrand.NewPCG(5, 5)))
	g.Seats[1].Cards = MustParse("As Ad")
	aa := g.equity(g.Seats[1], 2000)
	g.Seats[1].Cards = MustParse("7c 2d")
	trash := g.equity(g.Seats[1], 2000)
	if aa < 0.75 || trash > 0.4 {
		t.Fatalf("equity AA=%.2f 72o=%.2f", aa, trash)
	}
}

func BenchmarkEval7(b *testing.B) {
	cs := MustParse("As Kd 7h 7c 2d 9s Td")
	for i := 0; i < b.N; i++ {
		Eval(cs, false)
	}
}

func TestHandCode(t *testing.T) {
	cases := []struct {
		cards string
		short bool
		want  [3]int
	}{
		{"Tc Jc Qc Kc Ac", false, [3]int{StraightFlush, 14, 0}},
		{"Kc Kd Ks 4c 4d 9h 9s", false, [3]int{FullHouse, 13, 9}},
		{"Ah Ad 7c 7d 2s", false, [3]int{TwoPair, 14, 7}},
		{"9c 9d 2s 5h Kc", false, [3]int{OnePair, 9, 0}},
		{"Ac 2d 3s 4h 5c", false, [3]int{Straight, 5, 0}},
		{"Ac 6d 7s 8h 9c", true, [3]int{Straight, 9, 0}},
		{"Ah 9h 7h 6h Kh", true, [3]int{Flush, 14, 0}},
		{"Kc Kd Ks 6c 6d", true, [3]int{FullHouse, 13, 6}},
		{"2c 7d 9s Jh Kc", false, [3]int{HighCard, 13, 0}},
	}
	for _, c := range cases {
		got := Eval(MustParse(c.cards), c.short).Code(c.short)
		if len(got) != 3 || got[0] != c.want[0] || got[1] != c.want[1] || got[2] != c.want[2] {
			t.Errorf("%s (short %v): Code = %v, want %v", c.cards, c.short, got, c.want)
		}
	}
	if got := HandValue(0).Code(false); got[0] != 0 || got[1] != 0 {
		t.Errorf("empty hand: %v", got)
	}
}
