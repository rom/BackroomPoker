package web

import (
	"os"
	"regexp"
	"slices"
	"testing"
)

var (
	entryRE = regexp.MustCompile(`(?m)^\s*'([^']+)':\s*(.*)$`)
	paramRE = regexp.MustCompile(`\{\w+\}`)
)

// Every English text needs a Swedish one with the same placeholders, and the
// other way round.
func TestSwedishComplete(t *testing.T) {
	read := func(name string) map[string][]string {
		b, err := os.ReadFile("js/i18n/" + name + ".js")
		if err != nil {
			t.Fatal(err)
		}
		m := map[string][]string{}
		for _, e := range entryRE.FindAllStringSubmatch(string(b), -1) {
			p := paramRE.FindAllString(e[2], -1)
			slices.Sort(p)
			m[e[1]] = p
		}
		return m
	}
	en, sv := read("en"), read("sv")
	if len(en) < 400 {
		t.Fatalf("only %d English texts found", len(en))
	}
	for k, p := range en {
		if q, ok := sv[k]; !ok {
			t.Errorf("no Swedish text for %q", k)
		} else if !slices.Equal(p, q) {
			t.Errorf("%q: placeholders %v in English, %v in Swedish", k, p, q)
		}
	}
	for k := range sv {
		if _, ok := en[k]; !ok {
			t.Errorf("Swedish text %q has no English one", k)
		}
	}
}
