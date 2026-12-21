package main

import "testing"

func TestAdmitLegacy(t *testing.T) {
	msg := make([]byte, 83)
	msg[0] = 1
	got := admit(hexOf(msg))
	if got["ok"] != true || got["kind"] != "legacy" {
		t.Fatalf("%v", got)
	}
}

func TestAdmitTwoSigners(t *testing.T) {
	msg := make([]byte, 83)
	msg[0] = 2
	got := admit(hexOf(msg))
	if got["ok"] != false {
		t.Fatalf("%v", got)
	}
}

func TestAgentPrice(t *testing.T) {
	got := agentPrice(100)
	if got["ok"] != true || got["bps"] != 2 {
		t.Fatalf("%v", got)
	}
}

func hexOf(raw []byte) string {
	const hexd = "0123456789abcdef"
	out := make([]byte, len(raw)*2)
	for i, b := range raw {
		out[i*2] = hexd[b>>4]
		out[i*2+1] = hexd[b&0x0f]
	}
	return string(out)
}
