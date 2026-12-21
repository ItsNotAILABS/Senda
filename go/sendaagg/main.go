// Reads two Solana nodes and reports what each one actually returned.
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"time"
)

var nodes = []string{
	"https://api.mainnet-beta.solana.com",
	"https://solana-rpc.publicnode.com",
}

func rpc(url, method string, params any) (json.RawMessage, bool) {
	body, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return nil, false
	}
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 6 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		return nil, false
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode != 200 {
		return nil, false
	}
	var parsed struct {
		Result json.RawMessage `json:"result"`
		Error  any             `json:"error"`
	}
	if json.Unmarshal(raw, &parsed) != nil || parsed.Error != nil || len(parsed.Result) == 0 {
		return nil, false
	}
	return parsed.Result, true
}

type obs struct {
	Status string `json:"status"`
	Err    bool   `json:"err"`
	Landed bool   `json:"landed"`
}

func statusOf(url, signature string) (obs, bool) {
	result, ok := rpc(url, "getSignatureStatuses", []any{[]string{signature}, map[string]bool{"searchTransactionHistory": true}})
	if !ok {
		return obs{}, false
	}
	var body struct {
		Value []struct {
			Err                any    `json:"err"`
			ConfirmationStatus string `json:"confirmationStatus"`
		} `json:"value"`
	}
	if json.Unmarshal(result, &body) != nil || len(body.Value) != 1 || body.Value[0].ConfirmationStatus == "" && body.Value[0].Err == nil {
		return obs{}, false
	}
	row := body.Value[0]
	return obs{Status: row.ConfirmationStatus, Err: row.Err != nil}, true
}

func landed(url, signature string) bool {
	result, ok := rpc(url, "getTransaction", []any{signature, map[string]any{"commitment": "confirmed", "maxSupportedTransactionVersion": 0}})
	if !ok || string(result) == "null" {
		return false
	}
	var tx struct {
		Meta struct {
			Err any `json:"err"`
		} `json:"meta"`
	}
	if json.Unmarshal(result, &tx) != nil {
		return false
	}
	return tx.Meta.Err == nil
}

func main() {
	in, _ := io.ReadAll(os.Stdin)
	var body struct {
		Signatures []string `json:"signatures"`
	}
	if json.Unmarshal(in, &body) != nil || len(body.Signatures) == 0 || len(body.Signatures) > 12 {
		_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": false, "reason": "no signatures"})
		return
	}
	groups := make([]map[string]any, 0, len(body.Signatures))
	for _, signature := range body.Signatures {
		if len(signature) < 80 || len(signature) > 90 {
			_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": false, "reason": "no signatures"})
			return
		}
		rows := make([]obs, 0, 2)
		seenLanded := false
		for _, url := range nodes {
			row, ok := statusOf(url, signature)
			if !ok {
				continue
			}
			if !seenLanded && (row.Status == "processed" || row.Status == "") {
				row.Landed = landed(url, signature)
				seenLanded = row.Landed
			}
			if row.Status == "confirmed" || row.Status == "finalized" {
				row.Landed = true
			}
			rows = append(rows, row)
		}
		if !seenLanded {
			if landed(nodes[0], signature) {
				rows = append(rows, obs{Status: "confirmed", Landed: true})
			}
		}
		groups = append(groups, map[string]any{"signature": signature, "rows": rows})
	}
	_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": true, "groups": groups})
}
