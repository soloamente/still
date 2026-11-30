//go:build windows

package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const (
	displayName  = "Sense Discord Helper"
	exeName      = "sense-discord-helper.exe"
	manifestName = hostName + ".json"
	uninstallKey = `Software\Microsoft\Windows\CurrentVersion\Uninstall\SenseDiscordHelper`
)

// Per-user registration, so no administrator prompt. Brave reads its own key.
var browserHostKeys = []string{
	`Software\Google\Chrome\NativeMessagingHosts\` + hostName,
	`Software\Microsoft\Edge\NativeMessagingHosts\` + hostName,
	`Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\` + hostName,
}

func installDir() (string, error) {
	local, err := os.UserCacheDir() // %LOCALAPPDATA% on Windows
	if err != nil {
		return "", err
	}
	return filepath.Join(local, "Sense", "DiscordHelper"), nil
}

func runInstall(opts options) int {
	if !opts.quiet && !confirm("Install Sense Discord Helper?\n\n"+
		"It lets Sense Companion show what you're watching in your Discord status. "+
		"It installs for this Windows user only.") {
		return 1
	}
	if err := install(opts.extensionIDs); err != nil {
		report(opts, "Sense Discord Helper could not be installed.\n\n"+err.Error())
		return 1
	}
	if !opts.quiet {
		inform("Sense Discord Helper is installed.\n\n" +
			"Keep the Discord desktop app open, then press Check again in Sense Companion " +
			"or restart your browser.")
	}
	return 0
}

func install(extraIDs []string) error {
	releaseIDs, err := embeddedExtensionIDs()
	if err != nil {
		return err
	}
	origins := allowedOrigins(releaseIDs, extraIDs)
	if len(origins) == 0 {
		return errors.New("this build has no Sense Companion extension ids, so no browser could start it")
	}
	dir, err := installDir()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	removeOldCopies(dir)

	self, err := os.Executable()
	if err != nil {
		return err
	}
	target := filepath.Join(dir, exeName)
	if !samePath(self, target) {
		if err := copyExecutable(self, target); err != nil {
			return fmt.Errorf("copy the helper: %w", err)
		}
	}

	manifest, err := buildManifest(target, origins)
	if err != nil {
		return err
	}
	manifestPath := filepath.Join(dir, manifestName)
	if err := writeFileAtomic(manifestPath, manifest); err != nil {
		return fmt.Errorf("write the browser manifest: %w", err)
	}
	for _, key := range browserHostKeys {
		if err := setDefaultValue(key, manifestPath); err != nil {
			return fmt.Errorf("register with the browser: %w", err)
		}
	}
	return registerUninstall(dir, target)
}

// copyExecutable replaces the installed exe even while a browser runs it:
// Windows will not delete a running program but will rename it.
func copyExecutable(src, dst string) error {
	data, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	fresh := dst + ".new"
	if err := os.WriteFile(fresh, data, 0o755); err != nil {
		return err
	}
	if err := os.Remove(dst); err != nil && !errors.Is(err, fs.ErrNotExist) {
		aside := fmt.Sprintf("%s.old-%d", dst, time.Now().UnixNano())
		if err := os.Rename(dst, aside); err != nil {
			_ = os.Remove(fresh)
			return err
		}
	}
	return os.Rename(fresh, dst)
}

// removeOldCopies clears exes set aside by an earlier update once nothing runs them.
func removeOldCopies(dir string) {
	matches, _ := filepath.Glob(filepath.Join(dir, exeName+".old-*"))
	for _, match := range matches {
		_ = os.Remove(match)
	}
}

func writeFileAtomic(path string, data []byte) error {
	fresh := path + ".new"
	if err := os.WriteFile(fresh, data, 0o644); err != nil {
		return err
	}
	return os.Rename(fresh, path)
}

func samePath(a, b string) bool {
	cleanA, errA := filepath.Abs(a)
	cleanB, errB := filepath.Abs(b)
	return errA == nil && errB == nil && strings.EqualFold(cleanA, cleanB)
}

func setDefaultValue(path, value string) error {
	key, _, err := registry.CreateKey(registry.CURRENT_USER, path, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer key.Close()
	return key.SetStringValue("", value)
}

// registerUninstall lists the helper in Settings > Apps > Installed apps.
func registerUninstall(dir, exe string) error {
	key, _, err := registry.CreateKey(registry.CURRENT_USER, uninstallKey, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer key.Close()
	quoted := `"` + exe + `"`
	values := map[string]string{
		"DisplayName":          displayName,
		"DisplayVersion":       version,
		"Publisher":            "Sense",
		"InstallLocation":      dir,
		"DisplayIcon":          exe,
		"UninstallString":      quoted + " --uninstall",
		"QuietUninstallString": quoted + " --uninstall --quiet",
		"URLInfoAbout":         "https://sense.fans/companion",
	}
	for name, value := range values {
		if err := key.SetStringValue(name, value); err != nil {
			return err
		}
	}
	sizeKB := uint32(0)
	if info, err := os.Stat(exe); err == nil {
		sizeKB = uint32(info.Size() / 1024)
	}
	for name, value := range map[string]uint32{"NoModify": 1, "NoRepair": 1, "EstimatedSize": sizeKB} {
		if err := key.SetDWordValue(name, value); err != nil {
			return err
		}
	}
	return nil
}

func runUninstall(opts options) int {
	if !opts.quiet && !confirm("Remove Sense Discord Helper?\n\n"+
		"Sense Companion will stop showing what you watch on Discord.") {
		return 1
	}
	if err := uninstall(); err != nil {
		report(opts, "Sense Discord Helper could not be removed completely.\n\n"+err.Error())
		return 1
	}
	if !opts.quiet {
		inform("Sense Discord Helper is removed.")
	}
	return 0
}

func uninstall() error {
	var failures []string
	for _, key := range append(browserHostKeys, uninstallKey) {
		if err := registry.DeleteKey(registry.CURRENT_USER, key); err != nil && !errors.Is(err, registry.ErrNotExist) {
			failures = append(failures, key+": "+err.Error())
		}
	}
	dir, err := installDir()
	if err != nil {
		return err
	}
	self, _ := os.Executable()
	if samePath(filepath.Dir(self), dir) {
		// A program cannot delete itself while running: remove the folder
		// a moment after this process exits.
		if err := removeFolderAfterExit(dir); err != nil {
			failures = append(failures, err.Error())
		}
	} else if err := os.RemoveAll(dir); err != nil {
		failures = append(failures, err.Error())
	}
	if len(failures) > 0 {
		return errors.New(strings.Join(failures, "\n"))
	}
	return nil
}

func removeFolderAfterExit(dir string) error {
	cmd := exec.Command("cmd.exe")
	// Raw command line: cmd's quoting is not Go's argv quoting.
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CmdLine:       `cmd.exe /d /s /c "ping -n 3 127.0.0.1 >nul & rmdir /s /q "` + dir + `""`,
		HideWindow:    true,
		CreationFlags: windows.CREATE_NO_WINDOW,
	}
	return cmd.Start()
}

func confirm(text string) bool {
	return messageBox(text, windows.MB_YESNO|windows.MB_ICONQUESTION) == idYes
}

func inform(text string) {
	messageBox(text, windows.MB_OK|windows.MB_ICONINFORMATION)
}

func report(opts options, text string) {
	fmt.Fprintln(os.Stderr, text)
	if !opts.quiet {
		messageBox(text, windows.MB_OK|windows.MB_ICONERROR)
	}
}

func messageBox(text string, flags uint32) int32 {
	body, _ := windows.UTF16PtrFromString(text)
	caption, _ := windows.UTF16PtrFromString(displayName)
	result, _ := windows.MessageBox(0, body, caption, flags|windows.MB_SETFOREGROUND)
	return result
}

// Win32 values this x/sys version does not name.
const (
	idYes  = 6
	swHide = 0
)

var (
	user32                    = windows.NewLazySystemDLL("user32.dll")
	procShowWindow            = user32.NewProc("ShowWindow")
	kernel32                  = windows.NewLazySystemDLL("kernel32.dll")
	procGetConsoleWindow      = kernel32.NewProc("GetConsoleWindow")
	procGetConsoleProcessList = kernel32.NewProc("GetConsoleProcessList")
)

// hideOwnConsole hides the console window a double-click opens, but never a
// terminal the patron (or a developer) started the helper from.
func hideOwnConsole() {
	var pids [2]uint32
	count, _, _ := procGetConsoleProcessList.Call(uintptr(unsafe.Pointer(&pids[0])), uintptr(len(pids)))
	if count != 1 {
		return
	}
	hwnd, _, _ := procGetConsoleWindow.Call()
	if hwnd != 0 {
		_, _, _ = procShowWindow.Call(hwnd, swHide)
	}
}
