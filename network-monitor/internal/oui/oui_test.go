package oui

import (
	"fmt"
	"strings"
	"testing"
)

func TestLookup(t *testing.T) {
	tb := Builtin()
	if Lookup(tb, "b8:27:eb:12:34:56") != "Raspberry Pi Foundation" {
		t.Fatal("pi")
	}
	if Lookup(tb, "02:27:eb:12:34:56") != "" {
		t.Fatal("random MAC got a maker")
	}
	tb["B827EB"] = "changed"
	if Lookup(Builtin(), "b8:27:eb:12:34:56") == "changed" {
		t.Fatal("Builtin returned shared table")
	}
}

func TestParseIEEECSV(t *testing.T) {
	var b strings.Builder
	b.WriteString("Registry,Assignment,Organization Name,Organization Address\n")
	for i := 0; i < 1200; i++ {
		fmt.Fprintf(&b, "MA-L,%06X,\"Maker %d, Inc.\",Somewhere\n", i, i)
	}
	tb, err := ParseIEEECSV(strings.NewReader(b.String()))
	if err != nil || tb["00000A"] != "Maker 10, Inc." {
		t.Fatalf("%v %q", err, tb["00000A"])
	}
	if _, err := ParseIEEECSV(strings.NewReader("Registry,Assignment\nMA-L,AABBCC,X,Y\n")); err == nil {
		t.Fatal("tiny list accepted")
	}
}
