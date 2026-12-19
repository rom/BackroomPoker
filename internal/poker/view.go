package poker

// SeatView is what the human may see of a seat.
type SeatView struct {
	Seat   int      `json:"seat"`
	Name   string   `json:"name"`
	Char   string   `json:"char"`
	Bio    string   `json:"bio,omitempty"`
	Style  string   `json:"style,omitempty"`
	Human  bool     `json:"human"`
	Stack  int64    `json:"stack"`
	Bet    int64    `json:"bet"`
	Folded bool     `json:"folded"`
	AllIn  bool     `json:"allIn"`
	Out    bool     `json:"out"`
	Cards  []string `json:"cards"`
	Up     []bool   `json:"up"`
	Last   string   `json:"last"`
	Dealer bool     `json:"dealer"`
}

// Prompt tells the human what they may do.
type Prompt struct {
	ToCall   int64 `json:"toCall"`
	CanCheck bool  `json:"canCheck"`
	CanRaise bool  `json:"canRaise"`
	IsBet    bool  `json:"isBet"`
	MinTo    int64 `json:"minTo"`
	MaxTo    int64 `json:"maxTo"`
	PotTo    int64 `json:"potTo"`
	Fixed    bool  `json:"fixed"`
	Stack    int64 `json:"stack"`
	Bet      int64 `json:"bet"`
	Pot      int64 `json:"pot"`
	Step     int64 `json:"step"`
}

// DrawPrompt asks the human which cards to exchange.
type DrawPrompt struct {
	Max    int `json:"max"`
	MaxAce int `json:"maxAce"`
}

// View is the state of the game as the human sees it.
type View struct {
	ID         string     `json:"id"`
	Config     Config     `json:"config"`
	Variant    Variant    `json:"variant"`
	Difficulty Difficulty `json:"difficulty"`
	Hand       int        `json:"hand"`
	Level      int        `json:"level"`
	SB         int64      `json:"sb"`
	BB         int64      `json:"bb"`
	Ante       int64      `json:"ante"`
	Dealer     int        `json:"dealer"`
	Phase      string     `json:"phase"`
	Street     string     `json:"street"`
	// StreetIndex numbers the streets of the variant from 0, for the client
	// to name them in the player's language (Street is the English name).
	StreetIndex int         `json:"streetIndex"`
	Board       []string    `json:"board"`
	Pot         int64       `json:"pot"`
	Seats       []SeatView  `json:"seats"`
	ToAct       int         `json:"toAct"`
	Prompt      *Prompt     `json:"prompt,omitempty"`
	Draw        *DrawPrompt `json:"draw,omitempty"`
	HandDesc    string      `json:"handDesc,omitempty"`
	HandCode    []int       `json:"handCode,omitempty"` // HandDesc as a HandValue.Code
	XP          int64       `json:"xp"`
	HandsWon    int         `json:"handsWon"`
	NextLevel   int         `json:"nextLevelIn"`
	Result      *Result     `json:"result,omitempty"`
	Submitted   bool        `json:"submitted"`
}

// View returns the human's view of the game.
func (g *Game) View() View {
	v := View{ID: g.ID, Config: g.Cfg, Variant: g.V, Difficulty: g.Diff, Hand: g.Hand, Level: g.Level,
		SB: g.SB, BB: g.BB, Ante: g.Ante, Dealer: g.Dealer, Phase: g.Phase, Pot: g.Pot, ToAct: g.ToAct,
		XP: g.SessionXP, HandsWon: g.HandsWon, NextLevel: g.handsToNextLevel(), Result: g.Result, Submitted: g.Submitted}
	if g.Phase != "idle" {
		v.Street = g.streetName()
		v.StreetIndex = g.Street
	}
	v.Board = cardStrings(g.Board)
	for _, s := range g.Seats {
		sv := SeatView{Seat: s.Index, Name: s.Name, Char: s.Char.ID, Bio: s.Char.Bio, Style: s.Char.Style, Human: s.Human,
			Stack: s.Stack, Bet: s.Bet, Folded: s.Folded, AllIn: s.AllIn, Out: s.Out, Last: s.Last, Dealer: s.Index == g.Dealer,
			Cards: g.seatCards(s), Up: append([]bool{}, s.Up...)}
		if sv.Up == nil {
			sv.Up = []bool{}
		}
		v.Seats = append(v.Seats, sv)
	}
	h := g.human()
	if g.Phase == "betting" && g.ToAct == 0 {
		l := g.legalFor(h)
		v.Prompt = &Prompt{ToCall: l.toCall, CanCheck: l.canCheck, CanRaise: l.canRaise, IsBet: l.isBet, MinTo: l.minTo,
			MaxTo: l.maxTo, PotTo: l.potTo, Fixed: l.fixed, Stack: h.Stack, Bet: h.Bet, Pot: g.Pot + g.betsTotal(), Step: max(1, g.SB)}
	}
	if g.Phase == "draw" && len(g.drawLeft) > 0 && g.drawLeft[0] == 0 {
		v.Draw = &DrawPrompt{Max: g.V.MaxDraw, MaxAce: g.V.MaxDraw + 1}
	}
	if len(h.Cards) > 0 && !h.Out {
		var val HandValue
		if g.V.Kind == "board" && len(g.Board) == 0 {
			val = Eval(h.Cards, g.V.ShortDeck)
			if g.V.Omaha {
				val = 0
			}
		} else {
			val, _ = g.value(h)
		}
		if val > 0 {
			v.HandDesc = val.Describe(g.V.ShortDeck)
			v.HandCode = val.Code(g.V.ShortDeck)
		}
	}
	return v
}
