// Package web embeds the built Svelte UI (web/dist) into the dashboard.
// Run "npm run build" in web/ (start.scm does) before "go build".
package web

import (
	"embed"
	"io/fs"
)

//go:embed all:dist
var dist embed.FS

// Dist returns the built UI files.
func Dist() fs.FS {
	sub, err := fs.Sub(dist, "dist")
	if err != nil {
		// Impossible: "dist" is the embed root above.
		panic(err)
	}
	return sub
}
