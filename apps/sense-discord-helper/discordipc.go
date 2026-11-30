package main

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strconv"
)

// Discord desktop's IPC pipe: an 8-byte header (opcode, length, both
// little-endian uint32), then JSON. Handshake first; ping must be ponged.
const (
	opHandshake uint32 = 0
	opFrame     uint32 = 1
	opClose     uint32 = 2
	opPing      uint32 = 3
	opPong      uint32 = 4
)

const maxDiscordFrame = 1 << 20

func writeDiscordFrame(w io.Writer, opcode uint32, payload []byte) error {
	frame := make([]byte, 8+len(payload))
	binary.LittleEndian.PutUint32(frame[0:4], opcode)
	binary.LittleEndian.PutUint32(frame[4:8], uint32(len(payload)))
	copy(frame[8:], payload)
	_, err := w.Write(frame)
	return err
}

func readDiscordFrame(r io.Reader) (uint32, []byte, error) {
	var header [8]byte
	if _, err := io.ReadFull(r, header[:]); err != nil {
		return 0, nil, err
	}
	opcode := binary.LittleEndian.Uint32(header[0:4])
	length := binary.LittleEndian.Uint32(header[4:8])
	if length > maxDiscordFrame {
		return 0, nil, fmt.Errorf("discord frame too large: %d bytes", length)
	}
	payload := make([]byte, length)
	if _, err := io.ReadFull(r, payload); err != nil {
		return 0, nil, err
	}
	return opcode, payload, nil
}

// discordReply is the part of a Discord RPC message the helper reads.
type discordReply struct {
	Cmd   string          `json:"cmd"`
	Evt   string          `json:"evt"`
	Nonce string          `json:"nonce"`
	Data  json.RawMessage `json:"data"`
}

// errDiscordClosed means Discord ended the session (bad client id, Discord
// quitting). The relay drops the connection and dials again next time.
var errDiscordClosed = errors.New("discord closed the connection")

// discordConn is one handshaken session. Commands are strictly request then
// response: Discord answers every command, so the pipe handle is never read
// and written at the same time.
type discordConn struct {
	rw    io.ReadWriteCloser
	nonce int
}

func discordHandshake(rw io.ReadWriteCloser, clientID string) (*discordConn, error) {
	hello, err := json.Marshal(map[string]any{"v": 1, "client_id": clientID})
	if err != nil {
		return nil, err
	}
	if err := writeDiscordFrame(rw, opHandshake, hello); err != nil {
		return nil, err
	}
	conn := &discordConn{rw: rw}
	for {
		reply, err := conn.next()
		if err != nil {
			return nil, err
		}
		if reply.Cmd == "DISPATCH" && reply.Evt == "READY" {
			return conn, nil
		}
	}
}

// next reads the next JSON reply, answering pings on the way.
func (c *discordConn) next() (discordReply, error) {
	for {
		opcode, payload, err := readDiscordFrame(c.rw)
		if err != nil {
			return discordReply{}, err
		}
		switch opcode {
		case opPing:
			if err := writeDiscordFrame(c.rw, opPong, payload); err != nil {
				return discordReply{}, err
			}
		case opClose:
			return discordReply{}, fmt.Errorf("%w: %s", errDiscordClosed, payload)
		case opFrame:
			var reply discordReply
			if err := json.Unmarshal(payload, &reply); err != nil {
				return discordReply{}, err
			}
			return reply, nil
		}
	}
}

// command sends one RPC command and waits for the reply with its nonce.
func (c *discordConn) command(cmd string, args map[string]any) (discordReply, error) {
	c.nonce++
	nonce := strconv.Itoa(c.nonce)
	body, err := json.Marshal(map[string]any{"cmd": cmd, "args": args, "nonce": nonce})
	if err != nil {
		return discordReply{}, err
	}
	if err := writeDiscordFrame(c.rw, opFrame, body); err != nil {
		return discordReply{}, err
	}
	for {
		reply, err := c.next()
		if err != nil {
			return discordReply{}, err
		}
		if reply.Nonce == nonce {
			return reply, nil
		}
	}
}

func (c *discordConn) close() {
	_ = c.rw.Close()
}
