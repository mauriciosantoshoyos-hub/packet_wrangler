package detect

import (
	"slices"
	"strings"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// GuessKind returns the map icon for d from what is known about it: being
// the gateway, its open ports, then its maker. The user's name for a device
// never changes the guess. Unknown is the honest default.
func GuessKind(d model.Device) model.DeviceKind {
	if d.IsGateway {
		return model.KindRouter
	}
	if k, ok := kindFromPorts(d.OpenPorts); ok {
		return k
	}
	v := strings.ToLower(d.Vendor)
	for _, rule := range vendorRules() {
		for _, word := range rule.words {
			if strings.Contains(v, word) {
				return rule.kind
			}
		}
	}
	if d.MAC.IsLocallyAdministered() {
		return model.KindPhone
	}
	return model.KindUnknown
}

func kindFromPorts(ports []uint16) (model.DeviceKind, bool) {
	has := func(ps ...uint16) bool {
		for _, p := range ps {
			if slices.Contains(ports, p) {
				return true
			}
		}
		return false
	}
	switch {
	case has(631, 9100, 515):
		return model.KindPrinter, true
	case has(8008, 8009, 7000):
		return model.KindTV, true
	case has(62078):
		return model.KindPhone, true
	case has(22, 445, 3389, 5900, 139):
		return model.KindComputer, true
	}
	return "", false
}

type vendorRule struct {
	kind  model.DeviceKind
	words []string
}

func vendorRules() []vendorRule {
	return []vendorRule{
		{model.KindPrinter, []string{"brother", "canon", "epson", "lexmark", "xerox", "hewlett", "kyocera"}},
		{model.KindTV, []string{"roku", "vizio", "tcl", "lg electronics", "sony", "hisense", "sonos"}},
		{model.KindIoT, []string{"espressif", "tuya", "shelly", "philips lighting", "signify", "nest", "ecobee", "ring", "amazon", "wyze", "itead"}},
		{model.KindRouter, []string{"tp-link", "netgear", "ubiquiti", "mikrotik", "arris", "eero", "linksys", "zyxel"}},
		{model.KindPhone, []string{"oneplus", "xiaomi", "huawei", "motorola", "oppo", "vivo"}},
		{model.KindComputer, []string{"intel", "dell", "lenovo", "asustek", "micro-star", "gigabyte", "raspberry", "apple", "realtek", "framework", "vmware", "pcs systemtechnik"}},
	}
}
