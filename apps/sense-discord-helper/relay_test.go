package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net"
	"sync"
	"testing"
)

const testClientID = "1554654904608620575"

// fakeDiscord answers like Discord desktop on the IPC pipe.
type fakeDiscord struct {
	mu        sync.Mutex
	commands  []map[string]any
	handshake map[string]any
	pingFirst bool
	refuse    bool
}

func (f *fakeDiscord) dialer(t *testing.T, dials *int) discordDialer {
	return func() (io.ReadWriteCloser, error) {
		*dials++
		client, server := net.Pipe()
		go f.serve(t, server)
		return client, nil
	}
}

func (f *fakeDiscord) serve(t *testing.T, conn net.Conn) {
	defer conn.Close()
	for {
		opcode, payload, err := readDiscordFrame(conn)
		if err != nil {
			return
		}
		var body map[string]any
		_ = json.Unmarshal(payload, &body)
		switch opcode {
		case opHandshake:
			f.mu.Lock()
			f.handshake = body
			f.mu.Unlock()
			if f.refuse {
				_ = writeDiscordFrame(conn, opClose, []byte(`{"code":4000,"message":"Invalid Client ID"}`))
				return
			}
			if f.pingFirst {
				_ = writeDiscordFrame(conn, opPing, []byte(`{"n":1}`))
				if op, _, err := readDiscordFrame(conn); err != nil || op != opPong {
					t.Errorf("expected a pong, got op %d err %v", op, err)
					return
				}
			}
			_ = writeDiscordFrame(conn, opFrame, []byte(`{"cmd":"DISPATCH","evt":"READY","data":{"v":1}}`))
		case opFrame:
			f.mu.Lock()
			f.commands = append(f.commands, body)
			f.mu.Unlock()
			reply, _ := json.Marshal(map[string]any{"cmd": body["cmd"], "nonce": body["nonce"], "evt": nil, "data": nil})
			_ = writeDiscordFrame(conn, opFrame, reply)
		}
	}
}

func (f *fakeDiscord) lastCommand() map[string]any {
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.commands) == 0 {
		return nil
	}
	return f.commands[len(f.commands)-1]
}

func message(t *testing.T, value any) []byte {
	t.Helper()
	raw, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func TestStatusConnectsWithTheClientID(t *testing.T) {
	discord := &fakeDiscord{pingFirst: true}
	dials := 0
	r := newRelay(discord.dialer(t, &dials), 4242, nil)

	reply := r.handle(message(t, map[string]any{"type": msgDiscordStatus, "clientId": testClientID}))

	if got := reply.(statusReply); !got.Connected || got.Reason != "connected" {
		t.Fatalf("status = %+v", got)
	}
	if discord.handshake["client_id"] != testClientID || discord.handshake["v"] != float64(1) {
		t.Fatalf("handshake = %v", discord.handshake)
	}
}

func TestStatusWithoutClientIDDoesNotDial(t *testing.T) {
	dials := 0
	r := newRelay((&fakeDiscord{}).dialer(t, &dials), 1, nil)
	reply := r.handle(message(t, map[string]any{"type": msgDiscordStatus}))
	if got := reply.(statusReply); got.Connected || got.Reason != "missing-client" {
		t.Fatalf("status = %+v", got)
	}
	if dials != 0 {
		t.Fatalf("dialled %d times", dials)
	}
}

func TestStatusIsClosedWhenDiscordIsNotRunning(t *testing.T) {
	r := newRelay(func() (io.ReadWriteCloser, error) { return nil, errors.New("no pipe") }, 1, nil)
	reply := r.handle(message(t, map[string]any{"type": msgDiscordStatus, "clientId": testClientID}))
	if got := reply.(statusReply); got.Connected || got.Reason != "closed" {
		t.Fatalf("status = %+v", got)
	}
}

func TestStatusIsClosedWhenDiscordRefusesTheClient(t *testing.T) {
	dials := 0
	r := newRelay((&fakeDiscord{refuse: true}).dialer(t, &dials), 1, nil)
	reply := r.handle(message(t, map[string]any{"type": msgDiscordStatus, "clientId": testClientID}))
	if got := reply.(statusReply); got.Connected {
		t.Fatalf("status = %+v", got)
	}
}

func TestActivityIsRelayedWithTheHelperPid(t *testing.T) {
	discord := &fakeDiscord{}
	dials := 0
	r := newRelay(discord.dialer(t, &dials), 4242, nil)
	activity := map[string]any{"type": 3, "name": "with Sense", "details": "Stranger Things"}

	if reply := r.handle(message(t, map[string]any{"type": msgDiscordActivity, "clientId": testClientID, "activity": activity})); reply != nil {
		t.Fatalf("activity got a reply: %v", reply)
	}
	r.handle(message(t, map[string]any{"type": msgDiscordActivity, "clientId": testClientID, "activity": activity}))

	command := discord.lastCommand()
	if command["cmd"] != "SET_ACTIVITY" {
		t.Fatalf("command = %v", command)
	}
	args := command["args"].(map[string]any)
	if args["pid"] != float64(4242) {
		t.Fatalf("pid = %v", args["pid"])
	}
	if got := args["activity"].(map[string]any)["details"]; got != "Stranger Things" {
		t.Fatalf("activity = %v", args["activity"])
	}
	if dials != 1 {
		t.Fatalf("one session should be reused, dialled %d times", dials)
	}
}

func TestNullActivityClearsTheStatus(t *testing.T) {
	discord := &fakeDiscord{}
	dials := 0
	r := newRelay(discord.dialer(t, &dials), 7, nil)
	r.handle([]byte(`{"type":"sense-companion:discord-activity","clientId":"` + testClientID + `","activity":null}`))
	args := discord.lastCommand()["args"].(map[string]any)
	if _, has := args["activity"]; has {
		t.Fatalf("a clear must not carry an activity: %v", args)
	}
	if args["pid"] != float64(7) {
		t.Fatalf("pid = %v", args["pid"])
	}
}

func TestNonObjectActivityIsIgnored(t *testing.T) {
	discord := &fakeDiscord{}
	dials := 0
	r := newRelay(discord.dialer(t, &dials), 1, nil)
	r.handle([]byte(`{"type":"sense-companion:discord-activity","clientId":"` + testClientID + `","activity":"oops"}`))
	if dials != 0 || discord.lastCommand() != nil {
		t.Fatalf("bad activity reached Discord")
	}
}

func TestAStalePipeIsRedialledOnce(t *testing.T) {
	discord := &fakeDiscord{}
	dials := 0
	dial := discord.dialer(t, &dials)
	r := newRelay(dial, 1, nil)
	r.handle(message(t, map[string]any{"type": msgDiscordStatus, "clientId": testClientID}))
	// Discord restarts: the old pipe is gone.
	r.conn.close()

	r.handle(message(t, map[string]any{"type": msgDiscordActivity, "clientId": testClientID, "activity": map[string]any{"name": "x"}}))

	if dials != 2 || discord.lastCommand() == nil {
		t.Fatalf("dials = %d, last = %v", dials, discord.lastCommand())
	}
}

func TestRunHostRepliesAndStopsAtEOF(t *testing.T) {
	discord := &fakeDiscord{}
	dials := 0
	var stdin, stdout bytes.Buffer
	_ = writeNativeMessage(&stdin, map[string]any{"type": msgDiscordStatus, "clientId": testClientID})
	_ = writeNativeMessage(&stdin, map[string]any{"type": "sense-companion:activity", "service": "netflix"})

	if err := runHost(&stdin, &stdout, newRelay(discord.dialer(t, &dials), 1, nil)); err != nil {
		t.Fatal(err)
	}
	raw, err := readNativeMessage(&stdout)
	if err != nil {
		t.Fatal(err)
	}
	var reply statusReply
	_ = json.Unmarshal(raw, &reply)
	if !reply.Connected {
		t.Fatalf("reply = %s", raw)
	}
	// The legacy message type gets no reply and does not end the session.
	if stdout.Len() != 0 {
		t.Fatalf("unexpected extra output: %q", stdout.Bytes())
	}
}

func TestNativeMessageRoundTrip(t *testing.T) {
	var buffer bytes.Buffer
	if err := writeNativeMessage(&buffer, map[string]string{"a": "b"}); err != nil {
		t.Fatal(err)
	}
	header := buffer.Bytes()[:4]
	if !bytes.Equal(header, []byte{9, 0, 0, 0}) {
		t.Fatalf("header = %v", header)
	}
	raw, err := readNativeMessage(&buffer)
	if err != nil || string(raw) != `{"a":"b"}` {
		t.Fatalf("raw = %s err = %v", raw, err)
	}
}

func TestOversizedNativeMessageIsRejected(t *testing.T) {
	header := []byte{0xff, 0xff, 0xff, 0x7f}
	if _, err := readNativeMessage(bytes.NewReader(header)); !errors.Is(err, errMessageTooLarge) {
		t.Fatalf("err = %v", err)
	}
}
