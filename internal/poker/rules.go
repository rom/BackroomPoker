package poker

import "fmt"

// Variant describes a poker game.
type Variant struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Short       string `json:"short"`
	Description string `json:"description"`
	// Kind selects the dealing procedure.
	Kind      string `json:"kind"` // "board", "draw" or "stud"
	HoleCards int    `json:"holeCards"`
	Omaha     bool   `json:"omaha"`     // exactly two hole + three board cards
	ShortDeck bool   `json:"shortDeck"` // 36 cards, flush beats full house
	MaxDraw   int    `json:"maxDraw"`   // draw games: cards that may be exchanged
	// DefaultStructure is the usual betting structure.
	DefaultStructure string `json:"defaultStructure"`
}

// Variants lists the supported games.
var Variants = []Variant{
	{ID: "holdem", Name: "Texas Hold'em", Short: "Hold'em", Kind: "board", HoleCards: 2, DefaultStructure: "nolimit",
		Description: "Two hole cards each and five shared cards on the board. Make the best five-card hand from any seven."},
	{ID: "omaha", Name: "Omaha", Short: "Omaha", Kind: "board", HoleCards: 4, Omaha: true, DefaultStructure: "potlimit",
		Description: "Four hole cards each. You must use exactly two of them with exactly three of the board."},
	{ID: "shortdeck", Name: "Short Deck Hold'em", Short: "Short Deck", Kind: "board", HoleCards: 2, ShortDeck: true, DefaultStructure: "nolimit",
		Description: "Hold'em with the 2s to 5s removed. A flush beats a full house, and A-6-7-8-9 is a straight."},
	{ID: "draw", Name: "Five Card Draw", Short: "Draw", Kind: "draw", HoleCards: 5, MaxDraw: 3, DefaultStructure: "fixed",
		Description: "Five secret cards, a round of betting, then exchange up to three cards (four if you keep an ace) and bet again."},
	{ID: "stud", Name: "Seven Card Stud", Short: "Stud", Kind: "stud", HoleCards: 7, DefaultStructure: "fixed",
		Description: "No board: each player gets three down and four up cards over five rounds. The lowest up card brings it in."},
}

// Choice is a named option.
type Choice struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

// Structures are the betting structures.
var Structures = []Choice{
	{"nolimit", "No Limit", "Bet any amount up to your whole stack."},
	{"potlimit", "Pot Limit", "Bet or raise at most the size of the pot."},
	{"fixed", "Fixed Limit", "Bets and raises are a fixed size (small bet early, big bet late), at most four per round."},
}

// Modes are the game modes.
var Modes = []Choice{
	{"tournament", "Sit & Go Tournament", "Everyone starts with the same stack, the blinds rise every few hands, the last player standing wins."},
	{"cash", "Cash Game", "Fixed blinds. Busted opponents are replaced. Cash out whenever you like to bank your winnings."},
}

// Difficulty settings of the computer players.
type Difficulty struct {
	ID      string  `json:"id"`
	Name    string  `json:"name"`
	Mult    float64 `json:"mult"`  // score and XP multiplier
	Sims    int     `json:"-"`     // Monte Carlo iterations
	Noise   float64 `json:"-"`     // random error added to equity
	Skill   float64 `json:"skill"` // 0..1 use of pot odds, position, sizing
	Read    float64 `json:"-"`     // 0..1 opponent modelling (ranges, human tendencies)
	Bluff   float64 `json:"-"`     // bluff skill: 0 never, 1 balanced
	Blunder float64 `json:"-"`     // chance of a random silly action
}

// Difficulties lists the six levels from super easy to insane.
var Difficulties = []Difficulty{
	{ID: "superEasy", Name: "Super Easy", Mult: 0.5, Sims: 40, Noise: 0.30, Skill: 0.0, Read: 0, Bluff: 0.0, Blunder: 0.22},
	{ID: "easy", Name: "Easy", Mult: 0.75, Sims: 80, Noise: 0.20, Skill: 0.25, Read: 0, Bluff: 0.15, Blunder: 0.10},
	{ID: "normal", Name: "Normal", Mult: 1.0, Sims: 160, Noise: 0.12, Skill: 0.5, Read: 0.2, Bluff: 0.4, Blunder: 0.04},
	{ID: "hard", Name: "Hard", Mult: 1.5, Sims: 300, Noise: 0.07, Skill: 0.75, Read: 0.5, Bluff: 0.6, Blunder: 0.015},
	{ID: "superHard", Name: "Super Hard", Mult: 2.0, Sims: 500, Noise: 0.04, Skill: 0.9, Read: 0.75, Bluff: 0.8, Blunder: 0.005},
	{ID: "insane", Name: "Insane", Mult: 3.0, Sims: 800, Noise: 0.015, Skill: 1.0, Read: 1.0, Bluff: 1.0, Blunder: 0},
}

// VenueIDs are the known venues (the client draws them).
var VenueIDs = []string{"vegas", "kitchen", "cellar", "saloon", "riverboat", "montecarlo", "speakeasy", "penthouse"}

// FindVariant returns the variant with the id.
func FindVariant(id string) (Variant, error) {
	for _, v := range Variants {
		if v.ID == id {
			return v, nil
		}
	}
	return Variant{}, fmt.Errorf("unknown variant %q", id)
}

// FindDifficulty returns the difficulty with the id.
func FindDifficulty(id string) (Difficulty, error) {
	for _, d := range Difficulties {
		if d.ID == id {
			return d, nil
		}
	}
	return Difficulty{}, fmt.Errorf("unknown difficulty %q", id)
}

// ValidStructure reports whether id is a betting structure.
func ValidStructure(id string) bool {
	for _, s := range Structures {
		if s.ID == id {
			return true
		}
	}
	return false
}

// ValidMode reports whether id is a game mode.
func ValidMode(id string) bool {
	for _, m := range Modes {
		if m.ID == id {
			return true
		}
	}
	return false
}

// ValidVenue reports whether id is a venue.
func ValidVenue(id string) bool {
	for _, v := range VenueIDs {
		if v == id {
			return true
		}
	}
	return false
}

// Character is a computer opponent.
type Character struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Bio        string  `json:"bio"`
	Tight      float64 `json:"-"` // 0 loose .. 1 tight
	Aggression float64 `json:"-"` // 0 passive .. 1 aggressive
	Bluffy     float64 `json:"-"` // 0 honest .. 1 bluffs a lot
	Style      string  `json:"style"`
}

// Characters is the roster of computer players.
var Characters = []Character{
	{ID: "lou", Name: "Lucky Lou", Bio: "Swears by his rabbit's foot. Plays any two cards.", Tight: 0.2, Aggression: 0.55, Bluffy: 0.6},
	{ID: "rouge", Name: "Madame Rouge", Bio: "Patient, elegant and merciless when she strikes.", Tight: 0.75, Aggression: 0.7, Bluffy: 0.35},
	{ID: "doc", Name: "Doc Holloway", Bio: "Quick on the draw, slow to fold.", Tight: 0.45, Aggression: 0.6, Bluffy: 0.45},
	{ID: "prof", Name: "The Professor", Bio: "Calculates the odds to three decimals.", Tight: 0.7, Aggression: 0.45, Bluffy: 0.2},
	{ID: "tony", Name: "Big Tony", Bio: "Owns the restaurant. Never folds to a small bet.", Tight: 0.3, Aggression: 0.75, Bluffy: 0.5},
	{ID: "ice", Name: "Ice Queen", Bio: "No tells. No mercy. No small talk.", Tight: 0.8, Aggression: 0.65, Bluffy: 0.3},
	{ID: "jake", Name: "Cowboy Jake", Bio: "Loves to shove all in and ask questions later.", Tight: 0.35, Aggression: 0.9, Bluffy: 0.7},
	{ID: "rose", Name: "Grandma Rose", Bio: "Knits between hands. Has taken everyone's money since 1962.", Tight: 0.85, Aggression: 0.3, Bluffy: 0.1},
	{ID: "vik", Name: "Viktor \"The Bear\"", Bio: "Big hands, big bets, big laugh.", Tight: 0.4, Aggression: 0.85, Bluffy: 0.55},
	{ID: "mei", Name: "Mei Lin", Bio: "Online grinder, first time at a live table.", Tight: 0.6, Aggression: 0.7, Bluffy: 0.4},
	{ID: "sal", Name: "Sal the Chef", Bio: "Still wearing his apron. Calls to see what you've got.", Tight: 0.25, Aggression: 0.25, Bluffy: 0.2},
	{ID: "duke", Name: "The Duke", Bio: "Old money. Plays for honour, bets like it's pocket change.", Tight: 0.55, Aggression: 0.6, Bluffy: 0.5},
	{ID: "zara", Name: "Zara Quick", Bio: "Acts fast, thinks faster.", Tight: 0.5, Aggression: 0.8, Bluffy: 0.6},
	{ID: "hank", Name: "Hank the Tank", Bio: "Calls everything. Everything.", Tight: 0.15, Aggression: 0.2, Bluffy: 0.1},
	{ID: "nina", Name: "Nina Nines", Bio: "Superstitious about nines. Deadly with everything else.", Tight: 0.65, Aggression: 0.55, Bluffy: 0.4},
	{ID: "ollie", Name: "Ollie Ace", Bio: "Young, fearless and a little too fond of the river.", Tight: 0.4, Aggression: 0.65, Bluffy: 0.65},
}

func init() {
	for i := range Characters {
		c := &Characters[i]
		switch {
		case c.Tight >= 0.6 && c.Aggression >= 0.55:
			c.Style = "Tight-aggressive"
		case c.Tight >= 0.6:
			c.Style = "Rock"
		case c.Aggression >= 0.6:
			c.Style = "Loose-aggressive"
		default:
			c.Style = "Calling station"
		}
	}
}
