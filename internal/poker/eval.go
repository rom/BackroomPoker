package poker

import (
	"fmt"
	"math/bits"
)

// Hand categories, from weakest to strongest (standard ranking).
const (
	HighCard = iota
	OnePair
	TwoPair
	Trips
	Straight
	Flush
	FullHouse
	Quads
	StraightFlush
)

// HandValue orders hands: a larger value is a better hand. The category
// sits in bits 20..23, followed by up to five 4-bit kicker ranks. In
// short-deck games the category slots of flush and full house are swapped,
// so the plain integer comparison stays correct.
type HandValue uint32

// Category returns the hand category (HighCard..StraightFlush) regardless
// of the short-deck slot swap.
func (v HandValue) Category(short bool) int {
	c := int(v >> 20)
	if short {
		switch c {
		case Flush:
			return FullHouse
		case FullHouse:
			return Flush
		}
	}
	return c
}

func pack(cat int, ks ...int) HandValue {
	v := uint32(cat) << 20
	shift := 16
	for _, k := range ks {
		if shift < 0 {
			break
		}
		v |= uint32(k) << shift
		shift -= 4
	}
	return HandValue(v)
}

// straightHigh returns the high rank of the best straight in a rank mask,
// or 0. The wheel (A-2-3-4-5, or A-6-7-8-9 in short deck) returns 5 so that
// it orders below every other straight.
func straightHigh(mask uint16, short bool) int {
	low := 5
	if short {
		low = 10
	}
	for hi := 14; hi >= low; hi-- {
		need := uint16(0x1F) << (hi - 4)
		if mask&need == need {
			return hi
		}
	}
	if mask&(1<<14) != 0 {
		wheel := uint16(1<<2 | 1<<3 | 1<<4 | 1<<5)
		if short {
			wheel = 1<<6 | 1<<7 | 1<<8 | 1<<9
		}
		if mask&wheel == wheel {
			return 5
		}
	}
	return 0
}

// topRanks returns up to n highest ranks set in mask.
func topRanks(mask uint16, n int) []int {
	out := make([]int, 0, n)
	for mask != 0 && len(out) < n {
		r := 15 - bits.LeadingZeros16(mask) // highest set bit index
		out = append(out, r)
		mask &^= 1 << r
	}
	return out
}

// Eval returns the value of the best five-card hand that can be formed from
// cards (any number; fewer than five cards rank pairs, trips and kickers
// only, which is what stud uses for the visible cards).
func Eval(cards []Card, short bool) HandValue {
	var cnt [15]uint8
	var suitMask [4]uint16
	var suitCnt [4]uint8
	var rankMask uint16
	for _, c := range cards {
		r, s := c.Rank(), c.Suit()
		cnt[r]++
		suitMask[s] |= 1 << r
		suitCnt[s]++
		rankMask |= 1 << r
	}
	flushCat, fhCat := Flush, FullHouse
	if short {
		flushCat, fhCat = FullHouse, Flush
	}

	flushSuit := -1
	for s := 0; s < 4; s++ {
		if suitCnt[s] >= 5 {
			flushSuit = s
			if hi := straightHigh(suitMask[s], short); hi > 0 {
				return pack(StraightFlush, hi)
			}
		}
	}

	var quad, trip1, trip2, pair1, pair2 int
	for r := 14; r >= 2; r-- {
		switch {
		case cnt[r] == 4:
			if quad == 0 {
				quad = r
			}
		case cnt[r] == 3:
			if trip1 == 0 {
				trip1 = r
			} else if trip2 == 0 {
				trip2 = r
			}
		case cnt[r] == 2:
			if pair1 == 0 {
				pair1 = r
			} else if pair2 == 0 {
				pair2 = r
			}
		}
	}
	if quad > 0 {
		k := topRanks(rankMask&^(1<<quad), 1)
		return pack(Quads, append([]int{quad}, k...)...)
	}
	fhPair := 0
	if trip1 > 0 {
		fhPair = trip2
		if pair1 > fhPair {
			fhPair = pair1
		}
	}
	fullHouse := trip1 > 0 && fhPair > 0
	if fullHouse && !short {
		return pack(fhCat, trip1, fhPair)
	}
	if flushSuit >= 0 {
		return pack(flushCat, topRanks(suitMask[flushSuit], 5)...)
	}
	if fullHouse { // short deck: full house is below flush
		return pack(fhCat, trip1, fhPair)
	}
	if hi := straightHigh(rankMask, short); hi > 0 {
		return pack(Straight, hi)
	}
	if trip1 > 0 {
		k := topRanks(rankMask&^(1<<trip1), 2)
		return pack(Trips, append([]int{trip1}, k...)...)
	}
	if pair1 > 0 && pair2 > 0 {
		k := topRanks(rankMask&^(1<<pair1|1<<pair2), 1)
		return pack(TwoPair, append([]int{pair1, pair2}, k...)...)
	}
	if pair1 > 0 {
		k := topRanks(rankMask&^(1<<pair1), 3)
		return pack(OnePair, append([]int{pair1}, k...)...)
	}
	return pack(HighCard, topRanks(rankMask, 5)...)
}

// EvalOmaha returns the best hand using exactly two hole cards and exactly
// three board cards. With fewer than three board cards it falls back to the
// best combination available (used by the AI before the flop).
func EvalOmaha(hole, board []Card, short bool) HandValue {
	if len(board) < 3 {
		return Eval(append(append([]Card{}, hole...), board...), short)
	}
	var best HandValue
	var five [5]Card
	for i := 0; i < len(hole); i++ {
		for j := i + 1; j < len(hole); j++ {
			five[0], five[1] = hole[i], hole[j]
			for a := 0; a < len(board); a++ {
				for b := a + 1; b < len(board); b++ {
					for c := b + 1; c < len(board); c++ {
						five[2], five[3], five[4] = board[a], board[b], board[c]
						if v := Eval(five[:], short); v > best {
							best = v
						}
					}
				}
			}
		}
	}
	return best
}

// BestFive returns the value and the five cards (or fewer) forming the
// best hand. For Omaha pass omaha=true with the hole cards and the board.
func BestFive(hole, board []Card, omaha, short bool) (HandValue, []Card) {
	var best HandValue
	var bestCards []Card
	try := func(cs []Card) {
		v := Eval(cs, short)
		if bestCards == nil || v > best {
			best = v
			bestCards = append(bestCards[:0], cs...)
		}
	}
	if omaha && len(board) >= 3 {
		for i := 0; i < len(hole); i++ {
			for j := i + 1; j < len(hole); j++ {
				for a := 0; a < len(board); a++ {
					for b := a + 1; b < len(board); b++ {
						for c := b + 1; c < len(board); c++ {
							try([]Card{hole[i], hole[j], board[a], board[b], board[c]})
						}
					}
				}
			}
		}
		return best, orderForDisplay(bestCards, best, short)
	}
	all := append(append([]Card{}, hole...), board...)
	if len(all) <= 5 {
		v := Eval(all, short)
		return v, orderForDisplay(all, v, short)
	}
	n := len(all)
	idx := []int{0, 1, 2, 3, 4}
	five := make([]Card, 5)
	for {
		for k, i := range idx {
			five[k] = all[i]
		}
		try(five)
		// next combination
		i := 4
		for i >= 0 && idx[i] == n-5+i {
			i--
		}
		if i < 0 {
			break
		}
		idx[i]++
		for j := i + 1; j < 5; j++ {
			idx[j] = idx[j-1] + 1
		}
	}
	return best, orderForDisplay(bestCards, best, short)
}

// orderForDisplay sorts the cards of a hand by group size then rank, so a
// full house reads K K K 4 4 and a wheel 5 4 3 2 A.
func orderForDisplay(cs []Card, v HandValue, short bool) []Card {
	out := append([]Card{}, cs...)
	var cnt [15]int
	for _, c := range out {
		cnt[c.Rank()]++
	}
	cat := v.Category(short)
	wheel := (cat == Straight || cat == StraightFlush) && int(v>>16&0xF) == 5
	key := func(c Card) int {
		r := c.Rank()
		if wheel && r == 14 {
			r = 1
		}
		return cnt[c.Rank()]*100 + r
	}
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && key(out[j]) > key(out[j-1]); j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out
}

var rankNames = [...]string{"", "", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"}
var rankPlurals = [...]string{"", "", "Twos", "Threes", "Fours", "Fives", "Sixes", "Sevens", "Eights", "Nines", "Tens", "Jacks", "Queens", "Kings", "Aces"}

// CategoryName is the short English name of a category.
func CategoryName(cat int) string {
	return [...]string{"High Card", "Pair", "Two Pair", "Three of a Kind", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush"}[cat]
}

// Describe returns an English description such as "Full House, Kings over Fours".
func (v HandValue) Describe(short bool) string {
	k := func(i int) int { return int(v>>(16-4*i)) & 0xF }
	cat := v.Category(short)
	switch cat {
	case StraightFlush:
		if k(0) == 14 {
			return "Royal Flush"
		}
		return fmt.Sprintf("Straight Flush, %s high", straightName(k(0), short))
	case Quads:
		return "Four of a Kind, " + rankPlurals[k(0)]
	case FullHouse:
		return fmt.Sprintf("Full House, %s over %s", rankPlurals[k(0)], rankPlurals[k(1)])
	case Flush:
		return fmt.Sprintf("Flush, %s high", rankNames[k(0)])
	case Straight:
		return fmt.Sprintf("Straight, %s high", straightName(k(0), short))
	case Trips:
		return "Three of a Kind, " + rankPlurals[k(0)]
	case TwoPair:
		return fmt.Sprintf("Two Pair, %s and %s", rankPlurals[k(0)], rankPlurals[k(1)])
	case OnePair:
		return "Pair of " + rankPlurals[k(0)]
	default:
		if k(0) == 0 {
			return "Nothing"
		}
		return "High Card, " + rankNames[k(0)]
	}
}

func straightName(hi int, short bool) string {
	if hi == 5 && short {
		return "Nine"
	}
	return rankNames[hi]
}

// Code is the language-neutral form of a hand for the client, which words
// it in the player's language: [category, rank1, rank2]. The category is the
// true one (HighCard..StraightFlush, after the short-deck slot swap). rank1
// is the main rank (the high card of a straight, flush or high card, the
// pair, the trips of a full house); rank2 is the second pair of two pair
// and the pair of a full house, else 0. Ranks run 2..14 (ace); the short-
// deck wheel A-6-7-8-9 reports 9. [0, 0, 0] means no hand yet.
func (v HandValue) Code(short bool) []int {
	k := func(i int) int { return int(v>>(16-4*i)) & 0xF }
	cat := v.Category(short)
	r1, r2 := k(0), 0
	switch cat {
	case TwoPair, FullHouse:
		r2 = k(1)
	case Straight, StraightFlush:
		if r1 == 5 && short {
			r1 = 9
		}
	}
	return []int{cat, r1, r2}
}
