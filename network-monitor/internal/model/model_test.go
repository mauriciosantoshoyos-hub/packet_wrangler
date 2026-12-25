package model

import "testing"

func TestParseMAC(t *testing.T) {
	m, err := ParseMAC("AA-BB-cc-dd-ee-0F")
	if err != nil || m != "aa:bb:cc:dd:ee:0f" || m.OUI() != "AABBCC" {
		t.Fatal(m, err)
	}
	for _, bad := range []string{"", "aa:bb", "zz:bb:cc:dd:ee:ff", "aaa:bb:cc:dd:ee:ff"} {
		if _, err := ParseMAC(bad); err == nil {
			t.Errorf("%q accepted", bad)
		}
	}
	if !MAC("02:00:00:00:00:00").IsLocallyAdministered() || MAC("00:11:22:33:44:55").IsLocallyAdministered() {
		t.Fatal("local bit")
	}
}
