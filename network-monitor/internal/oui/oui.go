// Package oui looks up a device's maker from the first three bytes of its
// MAC address (the OUI). A small built-in table covers common makers; the
// full IEEE list, once downloaded, replaces it. See spec.md, Device maker.
package oui

import (
	"encoding/csv"
	"io"
	"maps"
	"strings"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// IEEEURL is where the full public list is published.
const IEEEURL = "https://standards-oui.ieee.org/oui/oui.csv"

// FileName is the list's name in the daemon's data folder.
const FileName = "oui.csv"

// Table maps an OUI ("AABBCC") to a maker name.
type Table map[string]string

// Lookup returns the maker of mac, or "" when unknown. Randomized
// (locally administered) addresses have no maker and always return "".
func Lookup(t Table, mac model.MAC) string {
	if mac.IsLocallyAdministered() {
		return ""
	}
	return t[mac.OUI()]
}

// ParseIEEECSV parses the IEEE oui.csv format (Registry, Assignment,
// Organization Name, Organization Address). It returns an error of kind
// "invalid" when the text has no usable rows, so a half-downloaded file is
// never swapped in.
func ParseIEEECSV(r io.Reader) (Table, error) {
	cr := csv.NewReader(r)
	cr.FieldsPerRecord = -1
	cr.LazyQuotes = true
	t := Table{}
	for {
		rec, err := cr.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			continue
		}
		if len(rec) < 3 || len(rec[1]) != 6 {
			continue
		}
		t[strings.ToUpper(rec[1])] = strings.TrimSpace(rec[2])
	}
	if len(t) < 1000 {
		return nil, model.Errorf(model.KindInvalid, "vendor list has only %d entries", len(t))
	}
	return t, nil
}

// Builtin returns the small table used until the full list is downloaded.
func Builtin() Table {
	return maps.Clone(builtin)
}

// builtin is read-only after package init; Builtin hands out copies.
var builtin = Table{
	"B827EB": "Raspberry Pi Foundation",
	"DCA632": "Raspberry Pi Trading Ltd",
	"E45F01": "Raspberry Pi Trading Ltd",
	"000C29": "VMware, Inc.",
	"005056": "VMware, Inc.",
	"080027": "PCS Systemtechnik GmbH (VirtualBox)",
	"001A11": "Google, Inc.",
	"F4F5D8": "Google, Inc.",
	"3C5AB4": "Google, Inc.",
	"001788": "Philips Lighting BV",
	"18B430": "Nest Labs Inc.",
	"240AC4": "Espressif Inc.",
	"30AEA4": "Espressif Inc.",
	"84F3EB": "Espressif Inc.",
	"A4CF12": "Espressif Inc.",
	"001B63": "Apple, Inc.",
	"002500": "Apple, Inc.",
	"ACBC32": "Apple, Inc.",
	"F01898": "Apple, Inc.",
	"00E04C": "Realtek Semiconductor Corp.",
	"001422": "Dell Inc.",
	"0023AE": "Dell Inc.",
	"001B21": "Intel Corporate",
	"001F3B": "Intel Corporate",
	"3CA9F4": "Intel Corporate",
	"0050F2": "Microsoft Corp.",
	"000D3A": "Microsoft Corp.",
	"00044B": "NVIDIA",
	"001BA9": "Brother Industries, Ltd.",
	"008077": "Brother Industries, Ltd.",
	"000048": "Seiko Epson Corporation",
	"0026AB": "Seiko Epson Corporation",
	"001B78": "Hewlett Packard",
	"50C7BF": "TP-Link Technologies Co., Ltd.",
	"B0BE76": "TP-Link Technologies Co., Ltd.",
	"00095B": "Netgear",
	"000E58": "Sonos, Inc.",
	"B8E937": "Sonos, Inc.",
	"F0272D": "Amazon Technologies Inc.",
	"74C246": "Amazon Technologies Inc.",
	"00248C": "ASUSTek Computer Inc.",
	"001D60": "ASUSTek Computer Inc.",
	"00166C": "Samsung Electronics Co.,Ltd",
	"0021D1": "Samsung Electronics Co.,Ltd",
}
