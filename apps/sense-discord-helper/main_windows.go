//go:build windows

package main

import (
	"fmt"
	"io"
	"os"
	"strconv"
)

// version is set at build time: -ldflags "-X main.version=1.2.3".
var version = "0.1.0"

func main() {
	opts, err := parseArgs(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, "sense-discord-helper:", err)
		os.Exit(2)
	}
	switch opts.mode {
	case modeHost:
		os.Exit(serveBrowser())
	case modeVersion:
		fmt.Println(version)
	case modeInstall:
		hideOwnConsole()
		os.Exit(runInstall(opts))
	case modeUninstall:
		hideOwnConsole()
		os.Exit(runUninstall(opts))
	}
}

// serveBrowser runs while Chrome or Edge keeps the port open. stdout is the
// native messaging channel, so logs only ever go to stderr.
func serveBrowser() int {
	logf := func(format string, args ...any) {
		fmt.Fprintf(os.Stderr, "sense-discord-helper: "+format+"\n", args...)
	}
	r := newRelay(dialDiscordPipe, os.Getpid(), logf)
	if err := runHost(os.Stdin, os.Stdout, r); err != nil {
		logf("%v", err)
		return 1
	}
	return 0
}

// dialDiscordPipe opens the first Discord desktop IPC pipe. Discord, PTB and
// Canary take discord-ipc-0 upward in the order they start.
func dialDiscordPipe() (io.ReadWriteCloser, error) {
	var lastErr error
	for index := 0; index < 10; index++ {
		pipe, err := os.OpenFile(`\\.\pipe\discord-ipc-`+strconv.Itoa(index), os.O_RDWR, 0)
		if err == nil {
			return pipe, nil
		}
		lastErr = err
	}
	return nil, fmt.Errorf("Discord desktop is not running: %w", lastErr)
}
