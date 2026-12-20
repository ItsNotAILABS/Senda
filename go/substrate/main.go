package main

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"
)

// The substrate profiler. A span belongs to the wallet that did it. One wallet does not get another's stats.

const capSpans = 400

var (
	mu    sync.Mutex
	spans = make([]Span, 0, capSpans)
)

func add(span Span) {
	if span.Name == "" || span.Wallet == "" || span.MS < 0 || span.MS > 120_000 {
		return
	}
	if len(span.Symbol) > 16 {
		span.Symbol = span.Symbol[:16]
	}
	mu.Lock()
	defer mu.Unlock()
	if len(spans) >= capSpans {
		spans = spans[1:]
	}
	spans = append(spans, span)
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		write(w, map[string]any{"ok": true, "service": "substrate"})
	})
	mux.HandleFunc("GET /profile", func(w http.ResponseWriter, r *http.Request) {
		wallet := r.URL.Query().Get("wallet")
		mu.Lock()
		copy := append([]Span(nil), spans...)
		mu.Unlock()
		stats := Summarize(wallet, copy)
		write(w, map[string]any{"wallet": wallet, "spans": len(stats), "stats": stats})
	})
	mux.HandleFunc("POST /span", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Wallet string `json:"wallet"`
			Name   string `json:"name"`
			MS     int64  `json:"ms"`
			OK     bool   `json:"ok"`
			Symbol string `json:"symbol"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512)).Decode(&body); err != nil {
			http.Error(w, "bad span", http.StatusBadRequest)
			return
		}
		add(Span{Wallet: body.Wallet, Name: body.Name, MS: body.MS, OK: body.OK, Symbol: body.Symbol})
		write(w, map[string]bool{"ok": true})
	})
	log.Fatal(http.ListenAndServe("127.0.0.1:8091", mux))
}

func write(w http.ResponseWriter, body any) {
	w.Header().Set("content-type", "application/json")
	_ = json.NewEncoder(w).Encode(body)
}
