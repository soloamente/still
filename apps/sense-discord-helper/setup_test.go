package main

import (
	"encoding/json"
	"strings"
	"testing"
)

const devID = "ljldekifiehafjaiaemipjechdibigmm"

func TestChromeLaunchIsHostMode(t *testing.T) {
	opts, err := parseArgs([]string{"chrome-extension://" + devID + "/", "--parent-window=0"})
	if err != nil || opts.mode != modeHost {
		t.Fatalf("opts = %+v err = %v", opts, err)
	}
}

func TestDoubleClickInstalls(t *testing.T) {
	opts, err := parseArgs(nil)
	if err != nil || opts.mode != modeInstall || opts.quiet {
		t.Fatalf("opts = %+v err = %v", opts, err)
	}
}

func TestUninstallAndExtraIDs(t *testing.T) {
	opts, err := parseArgs([]string{"--uninstall", "--quiet"})
	if err != nil || opts.mode != modeUninstall || !opts.quiet {
		t.Fatalf("opts = %+v err = %v", opts, err)
	}
	opts, err = parseArgs([]string{"--install", "--extension-id", devID, "--extension-id=" + strings.Repeat("a", 32)})
	if err != nil || len(opts.extensionIDs) != 2 {
		t.Fatalf("opts = %+v err = %v", opts, err)
	}
}

func TestBadArgsAreRejected(t *testing.T) {
	for _, args := range [][]string{
		{"--extension-id", "not-an-id"},
		{"--extension-id"},
		{"--wat"},
	} {
		if _, err := parseArgs(args); err == nil {
			t.Fatalf("expected an error for %v", args)
		}
	}
}

func TestEmbeddedIDsAreValid(t *testing.T) {
	if _, err := embeddedExtensionIDs(); err != nil {
		t.Fatal(err)
	}
}

func TestManifestListsEachOriginOnce(t *testing.T) {
	origins := allowedOrigins([]string{devID}, []string{devID, strings.Repeat("b", 32)})
	raw, err := buildManifest(`C:\Users\x\AppData\Local\Sense\DiscordHelper\sense-discord-helper.exe`, origins)
	if err != nil {
		t.Fatal(err)
	}
	var manifest hostManifest
	if err := json.Unmarshal(raw, &manifest); err != nil {
		t.Fatal(err)
	}
	if manifest.Name != "com.sense.companion" || manifest.Type != "stdio" {
		t.Fatalf("manifest = %+v", manifest)
	}
	if len(manifest.AllowedOrigins) != 2 || manifest.AllowedOrigins[0] != "chrome-extension://"+devID+"/" {
		t.Fatalf("origins = %v", manifest.AllowedOrigins)
	}
	if !strings.HasSuffix(manifest.Path, `sense-discord-helper.exe`) {
		t.Fatalf("path = %s", manifest.Path)
	}
}

func TestManifestNeedsAnID(t *testing.T) {
	if _, err := buildManifest("x.exe", nil); err == nil {
		t.Fatal("a manifest with no allowed origins can never be used")
	}
}
