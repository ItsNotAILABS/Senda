// Asks Solana which signatures it has actually seen.
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"time"
)

func main() {
	var in struct {
		Signatures []string `json:"signatures"`
	}
	raw, _ := io.ReadAll(os.Stdin)
	if err := json.Unmarshal(raw, &in); err != nil || len(in.Signatures) == 0 || len(in.Signatures) > 32 {
		_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": false, "error": "no signatures"})
		os.Exit(1)
	}
	payload, _ := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      1,
		"method":  "getSignatureStatuses",
		"params":  []any{in.Signatures, map[string]bool{"searchTransactionHistory": true}},
	})
	req, err := http.NewRequest(http.MethodPost, "https://api.mainnet-beta.solana.com", bytes.NewReader(payload))
	if err != nil {
		os.Exit(1)
	}
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 8 * time.Second}
	res, err := client.Do(req)
	if err != nil || res.StatusCode != 200 {
		_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": false, "error": "the chain did not answer"})
		os.Exit(1)
	}
	defer res.Body.Close()
	var body struct {
		Result struct {
			Value []struct {
				Err                any    `json:"err"`
				ConfirmationStatus string `json:"confirmationStatus"`
			} `json:"value"`
		} `json:"result"`
	}
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		os.Exit(1)
	}
	rows := make([]map[string]string, 0, len(in.Signatures))
	for i, sig := range in.Signatures {
		sight := "miss"
		if i < len(body.Result.Value) {
			row := body.Result.Value[i]
			if row.Err != nil {
				sight = "err"
			} else if row.ConfirmationStatus == "processed" || row.ConfirmationStatus == "confirmed" || row.ConfirmationStatus == "finalized" {
				sight = "ok"
			}
		}
		rows = append(rows, map[string]string{"signature": sig, "sight": sight})
	}
	_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": true, "rows": rows})
}
