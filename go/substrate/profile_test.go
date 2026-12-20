package main

import "testing"

func TestSummarizeSend(t *testing.T) {
	stats := Summarize("Wallet111111111111111111111111111111", []Span{
		{Wallet: "Wallet111111111111111111111111111111", Name: "send", MS: 400, OK: true, Symbol: "USDC"},
		{Wallet: "Wallet111111111111111111111111111111", Name: "send", MS: 800, OK: true, Symbol: "SOL"},
		{Wallet: "Wallet111111111111111111111111111111", Name: "send", MS: 1200, OK: false, Symbol: "BONK"},
		{Wallet: "Other2222222222222222222222222222222", Name: "send", MS: 10, OK: true, Symbol: "USDC"},
		{Name: "", MS: 10, OK: true},
		{Wallet: "Wallet111111111111111111111111111111", Name: "send", MS: -1, OK: true},
	})
	if len(stats) != 1 {
		t.Fatalf("stats %d", len(stats))
	}
	row := stats[0]
	if row.N != 3 || row.OK != 2 || row.P50 != 800 || row.P95 != 1200 {
		t.Fatalf("%+v", row)
	}
}
