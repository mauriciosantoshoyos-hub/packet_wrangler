package tunnel

import (
	"slices"
	"testing"
	"time"
)

func TestArgs(t *testing.T) {
	a := Args(Spec{User: "m", Host: "thinkpad", Port: 2222, DaemonPort: 47820, KeyPath: "/k"}, 40001)
	for _, want := range []string{"-N", "IdentityFile=/k", "IdentitiesOnly=yes", "BatchMode=yes", "ExitOnForwardFailure=yes", "127.0.0.1:40001:127.0.0.1:47820", "2222"} {
		if !slices.Contains(a, want) {
			t.Fatalf("missing %s in %v", want, a)
		}
	}
	if a[len(a)-2] != "--" || a[len(a)-1] != "m@thinkpad" {
		t.Fatal("destination must follow --")
	}
}

func TestBackoff(t *testing.T) {
	if Backoff(0) != time.Second || Backoff(3) != 8*time.Second || Backoff(20) != 60*time.Second {
		t.Fatal(Backoff(0), Backoff(3), Backoff(20))
	}
}
