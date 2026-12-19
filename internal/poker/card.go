// Package poker implements the BackroomPoker game engine: cards, hand
// evaluation, the rule variants, the betting state machine with side pots
// and the computer players.
package poker

import (
	"crypto/rand"
	"encoding/binary"
	"encoding/json"
	"fmt"
	mrand "math/rand/v2"
	"strings"
)

// Card is a playing card: rank 2..14 (ace high) in the upper bits and the
// suit 0..3 (clubs, diamonds, hearts, spades) in the lower two bits.
type Card uint8

// Rank and suit characters, in order.
const (
	rankChars = "??23456789TJQKA"
	suitChars = "cdhs"
)

// NewCard builds a card from a rank (2..14) and a suit (0..3).
func NewCard(rank, suit int) Card { return Card(rank<<2 | suit) }

// Rank returns 2..14.
func (c Card) Rank() int { return int(c >> 2) }

// Suit returns 0..3 (c, d, h, s).
func (c Card) Suit() int { return int(c & 3) }

// String returns the two-character code, e.g. "As", "Td".
func (c Card) String() string {
	r := c.Rank()
	if r < 2 || r > 14 {
		return "??"
	}
	return string([]byte{rankChars[r], suitChars[c.Suit()]})
}

// MarshalJSON encodes the card as its two-character code.
func (c Card) MarshalJSON() ([]byte, error) { return json.Marshal(c.String()) }

// UnmarshalJSON decodes a two-character code.
func (c *Card) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err != nil {
		return err
	}
	p, err := ParseCard(s)
	if err != nil {
		return err
	}
	*c = p
	return nil
}

// ParseCard parses a code such as "As" or "td".
func ParseCard(s string) (Card, error) {
	if len(s) != 2 {
		return 0, fmt.Errorf("bad card %q", s)
	}
	r := strings.IndexByte(rankChars[2:], strings.ToUpper(s[:1])[0])
	u := strings.IndexByte(suitChars, strings.ToLower(s[1:])[0])
	if r < 0 || u < 0 {
		return 0, fmt.Errorf("bad card %q", s)
	}
	return NewCard(r+2, u), nil
}

// MustParse parses space separated card codes and panics on error (tests).
func MustParse(s string) []Card {
	var out []Card
	for _, f := range strings.Fields(s) {
		c, err := ParseCard(f)
		if err != nil {
			panic(err)
		}
		out = append(out, c)
	}
	return out
}

// CardsString formats cards separated by spaces.
func CardsString(cs []Card) string {
	parts := make([]string, len(cs))
	for i, c := range cs {
		parts[i] = c.String()
	}
	return strings.Join(parts, " ")
}

// Deck is an ordered set of cards dealt from the top.
type Deck struct {
	cards []Card
	pos   int
	muck  []Card
	rng   *mrand.Rand
}

// NewRNG returns a ChaCha8 generator seeded from the operating system.
func NewRNG() *mrand.Rand {
	var seed [32]byte
	if _, err := rand.Read(seed[:]); err != nil {
		// crypto/rand never fails on supported platforms; fall back anyway.
		binary.LittleEndian.PutUint64(seed[:], mrand.Uint64())
	}
	return mrand.New(mrand.NewChaCha8(seed))
}

// NewDeck returns a shuffled deck. A short deck has no 2s to 5s (36 cards).
func NewDeck(rng *mrand.Rand, short bool) *Deck {
	d := &Deck{rng: rng}
	low := 2
	if short {
		low = 6
	}
	for r := low; r <= 14; r++ {
		for s := 0; s < 4; s++ {
			d.cards = append(d.cards, NewCard(r, s))
		}
	}
	d.Shuffle()
	return d
}

// Shuffle shuffles the undealt cards.
func (d *Deck) Shuffle() {
	rest := d.cards[d.pos:]
	d.rng.Shuffle(len(rest), func(i, j int) { rest[i], rest[j] = rest[j], rest[i] })
}

// Deal returns the next card. When the deck runs out (possible in draw
// games), the muck is shuffled back in.
func (d *Deck) Deal() Card {
	if d.pos >= len(d.cards) {
		d.cards = append(d.cards[:0], d.muck...)
		d.muck = nil
		d.pos = 0
		d.Shuffle()
	}
	c := d.cards[d.pos]
	d.pos++
	return c
}

// Burn deals one card face down into the muck.
func (d *Deck) Burn() { d.muck = append(d.muck, d.Deal()) }

// Discard puts cards into the muck.
func (d *Deck) Discard(cs ...Card) { d.muck = append(d.muck, cs...) }

// Remaining returns the number of undealt cards.
func (d *Deck) Remaining() int { return len(d.cards) - d.pos }
