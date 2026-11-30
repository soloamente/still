package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
)

// Messages from Sense Companion. The extension builds the finished Discord
// activity (layout, pause timestamps, buttons) so this helper only relays it.
const (
	msgDiscordStatus   = "sense-companion:discord-status"
	msgDiscordActivity = "sense-companion:discord-activity"
)

type inboundMessage struct {
	Type     string          `json:"type"`
	ClientID string          `json:"clientId"`
	Activity json.RawMessage `json:"activity"`
}

type statusReply struct {
	Type      string `json:"type"`
	Connected bool   `json:"connected"`
	Reason    string `json:"reason"`
}

var clientIDPattern = regexp.MustCompile(`^\d{17,20}$`)

func validClientID(id string) bool {
	return clientIDPattern.MatchString(id)
}

// discordDialer opens Discord's IPC pipe. It returns an error when Discord is closed.
type discordDialer func() (io.ReadWriteCloser, error)

type relay struct {
	dial     discordDialer
	pid      int
	conn     *discordConn
	clientID string
	logf     func(format string, args ...any)
}

func newRelay(dial discordDialer, pid int, logf func(string, ...any)) *relay {
	if logf == nil {
		logf = func(string, ...any) {}
	}
	return &relay{dial: dial, pid: pid, logf: logf}
}

// handle runs one message and returns the reply for Chrome, or nil for none.
func (r *relay) handle(raw []byte) any {
	var message inboundMessage
	if err := json.Unmarshal(raw, &message); err != nil {
		r.logf("ignoring a message that is not JSON: %v", err)
		return nil
	}
	switch message.Type {
	case msgDiscordStatus:
		return r.status(message.ClientID)
	case msgDiscordActivity:
		r.setActivity(message)
		return nil
	default:
		return nil
	}
}

func (r *relay) status(clientID string) statusReply {
	reply := statusReply{Type: msgDiscordStatus}
	if !validClientID(clientID) {
		reply.Reason = "missing-client"
		return reply
	}
	if err := r.ensure(clientID); err != nil {
		reply.Reason = "closed"
		return reply
	}
	reply.Connected = true
	reply.Reason = "connected"
	return reply
}

func (r *relay) setActivity(message inboundMessage) {
	if !validClientID(message.ClientID) {
		r.logf("ignoring activity without a valid Discord client id")
		return
	}
	args, err := activityArgs(r.pid, message.Activity)
	if err != nil {
		r.logf("ignoring activity: %v", err)
		return
	}
	// One retry: a pipe from an earlier Discord session may have gone stale.
	for attempt := 0; attempt < 2; attempt++ {
		if err := r.ensure(message.ClientID); err != nil {
			r.logf("Discord desktop is not reachable: %v", err)
			return
		}
		reply, err := r.conn.command("SET_ACTIVITY", args)
		if err != nil {
			r.drop()
			continue
		}
		if reply.Evt == "ERROR" {
			r.logf("Discord rejected the activity: %s", reply.Data)
		}
		return
	}
}

// activityArgs builds SET_ACTIVITY args. A null or missing activity clears the status.
func activityArgs(pid int, activity json.RawMessage) (map[string]any, error) {
	args := map[string]any{"pid": pid}
	trimmed := bytes.TrimSpace(activity)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return args, nil
	}
	if trimmed[0] != '{' {
		return nil, errors.New("activity must be an object or null")
	}
	args["activity"] = json.RawMessage(trimmed)
	return args, nil
}

func (r *relay) ensure(clientID string) error {
	if r.conn != nil && r.clientID == clientID {
		return nil
	}
	r.drop()
	pipe, err := r.dial()
	if err != nil {
		return err
	}
	conn, err := discordHandshake(pipe, clientID)
	if err != nil {
		_ = pipe.Close()
		return fmt.Errorf("handshake: %w", err)
	}
	r.conn = conn
	r.clientID = clientID
	return nil
}

func (r *relay) drop() {
	if r.conn != nil {
		r.conn.close()
	}
	r.conn = nil
	r.clientID = ""
}

// runHost serves Chrome until stdin closes. Closing the pipe then clears the
// status in Discord, so a closed browser never leaves a stale Watching line.
func runHost(stdin io.Reader, stdout io.Writer, r *relay) error {
	defer r.drop()
	for {
		raw, err := readNativeMessage(stdin)
		if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
			return nil
		}
		if err != nil {
			return err
		}
		if reply := r.handle(raw); reply != nil {
			if err := writeNativeMessage(stdout, reply); err != nil {
				return err
			}
		}
	}
}
