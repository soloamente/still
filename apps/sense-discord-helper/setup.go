package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
)

// hostName is the native messaging host Sense Companion connects to.
const hostName = "com.sense.companion"

// Chrome only starts a native host for the extension ids its manifest lists.
// Store builds have fixed ids; fill them in extension-ids.json before a release.
//
//go:embed extension-ids.json
var extensionIDsJSON []byte

var extensionIDPattern = regexp.MustCompile(`^[a-p]{32}$`)

type runMode int

const (
	modeInstall runMode = iota
	modeUninstall
	modeHost
	modeVersion
)

type options struct {
	mode         runMode
	quiet        bool
	extensionIDs []string
}

// parseArgs decides why the exe was started. Chrome and Edge pass the
// caller's origin (chrome-extension://<id>/) first; a double-click passes nothing.
func parseArgs(args []string) (options, error) {
	opts := options{mode: modeInstall}
	if len(args) > 0 && strings.HasPrefix(args[0], "chrome-extension://") {
		opts.mode = modeHost
		return opts, nil
	}
	for i := 0; i < len(args); i++ {
		arg := args[i]
		switch {
		case arg == "--install":
			opts.mode = modeInstall
		case arg == "--uninstall":
			opts.mode = modeUninstall
		case arg == "--version":
			opts.mode = modeVersion
		case arg == "--quiet":
			opts.quiet = true
		case arg == "--extension-id":
			if i+1 >= len(args) {
				return opts, fmt.Errorf("--extension-id needs a value")
			}
			i++
			opts.extensionIDs = append(opts.extensionIDs, args[i])
		case strings.HasPrefix(arg, "--extension-id="):
			opts.extensionIDs = append(opts.extensionIDs, strings.TrimPrefix(arg, "--extension-id="))
		default:
			return opts, fmt.Errorf("unknown option %q", arg)
		}
	}
	for _, id := range opts.extensionIDs {
		if !extensionIDPattern.MatchString(id) {
			return opts, fmt.Errorf("not an extension id: %q", id)
		}
	}
	return opts, nil
}

type extensionIDsFile struct {
	ExtensionIDs []string `json:"extensionIds"`
}

func embeddedExtensionIDs() ([]string, error) {
	var file extensionIDsFile
	if err := json.Unmarshal(extensionIDsJSON, &file); err != nil {
		return nil, fmt.Errorf("extension-ids.json: %w", err)
	}
	for _, id := range file.ExtensionIDs {
		if !extensionIDPattern.MatchString(id) {
			return nil, fmt.Errorf("extension-ids.json: not an extension id: %q", id)
		}
	}
	return file.ExtensionIDs, nil
}

// allowedOrigins merges the release ids with any extra ids, without repeats.
func allowedOrigins(ids ...[]string) []string {
	seen := map[string]bool{}
	origins := []string{}
	for _, group := range ids {
		for _, id := range group {
			if seen[id] {
				continue
			}
			seen[id] = true
			origins = append(origins, "chrome-extension://"+id+"/")
		}
	}
	return origins
}

type hostManifest struct {
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	Path           string   `json:"path"`
	Type           string   `json:"type"`
	AllowedOrigins []string `json:"allowed_origins"`
}

func buildManifest(exePath string, origins []string) ([]byte, error) {
	if len(origins) == 0 {
		return nil, fmt.Errorf("no extension ids to allow")
	}
	return json.MarshalIndent(hostManifest{
		Name:           hostName,
		Description:    "Sense Discord Helper: shows what you watch in Sense Companion on Discord",
		Path:           exePath,
		Type:           "stdio",
		AllowedOrigins: origins,
	}, "", "  ")
}
