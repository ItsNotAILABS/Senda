// Checks a Solana message before the phone key signs it. It does not hold a key.
package main

import (
	"encoding/hex"
	"encoding/json"
	"io"
	"os"
)

func admit(message string) map[string]any {
	raw, err := hex.DecodeString(message)
	if err != nil || len(raw) < 64 || len(raw) > 1232 {
		return map[string]any{"ok": false, "reason": "message size"}
	}
	if raw[0]&0x80 != 0 {
		if len(raw) < 66 || raw[1] != 1 {
			return map[string]any{"ok": false, "reason": "not one signer"}
		}
		return map[string]any{"ok": true, "kind": "v0", "bytes": len(raw)}
	}
	if raw[0] != 1 {
		return map[string]any{"ok": false, "reason": "not one signer"}
	}
	return map[string]any{"ok": true, "kind": "legacy", "bytes": len(raw)}
}

func main() {
	in, _ := io.ReadAll(os.Stdin)
	var body struct {
		Op      string `json:"op"`
		Message string `json:"message"`
	}
	_ = json.Unmarshal(in, &body)
	out := map[string]any{"ok": false, "reason": "unknown"}
	if body.Op == "admit" {
		out = admit(body.Message)
	}
	enc := json.NewEncoder(os.Stdout)
	_ = enc.Encode(out)
}
