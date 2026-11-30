package main

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
)

// Chrome native messaging: a 4-byte little-endian length, then UTF-8 JSON.
// Chrome caps replies to Chrome at 1 MB; a Discord activity is a few KB, so
// anything near these limits is a bug.
const (
	maxInboundMessage  = 4 << 20
	maxOutboundMessage = 1 << 20
)

var errMessageTooLarge = errors.New("native message too large")

func readNativeMessage(r io.Reader) ([]byte, error) {
	var header [4]byte
	if _, err := io.ReadFull(r, header[:]); err != nil {
		return nil, err
	}
	length := binary.LittleEndian.Uint32(header[:])
	if length > maxInboundMessage {
		return nil, fmt.Errorf("%w: %d bytes", errMessageTooLarge, length)
	}
	body := make([]byte, length)
	if _, err := io.ReadFull(r, body); err != nil {
		return nil, err
	}
	return body, nil
}

func writeNativeMessage(w io.Writer, value any) error {
	body, err := json.Marshal(value)
	if err != nil {
		return err
	}
	if len(body) > maxOutboundMessage {
		return fmt.Errorf("%w: %d bytes", errMessageTooLarge, len(body))
	}
	frame := make([]byte, 4+len(body))
	binary.LittleEndian.PutUint32(frame, uint32(len(body)))
	copy(frame[4:], body)
	_, err = w.Write(frame)
	return err
}
