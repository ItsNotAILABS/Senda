package main

import (
	"math"
	"sort"
)

// A span is one thing one wallet's desk did.
type Span struct {
	Wallet string
	Name   string
	MS     int64
	OK     bool
	Symbol string
}

type Stat struct {
	Name string `json:"name"`
	N    int    `json:"n"`
	OK   int    `json:"ok"`
	P50  int64  `json:"p50"`
	P95  int64  `json:"p95"`
}

func Summarize(caller string, spans []Span) []Stat {
	if caller == "" {
		return nil
	}
	by := map[string][]Span{}
	order := []string{}
	for _, span := range spans {
		if span.Wallet != caller || span.Name == "" || span.MS < 0 {
			continue
		}
		if _, seen := by[span.Name]; !seen {
			order = append(order, span.Name)
		}
		by[span.Name] = append(by[span.Name], span)
	}
	out := make([]Stat, 0, len(order))
	for _, name := range order {
		rows := by[name]
		times := make([]int64, len(rows))
		ok := 0
		for i, row := range rows {
			times[i] = row.MS
			if row.OK {
				ok++
			}
		}
		sort.Slice(times, func(i, j int) bool { return times[i] < times[j] })
		out = append(out, Stat{Name: name, N: len(times), OK: ok, P50: pick(times, 0.50), P95: pick(times, 0.95)})
	}
	return out
}

func pick(sorted []int64, p float64) int64 {
	if len(sorted) == 0 {
		return 0
	}
	i := int(math.Round(float64(len(sorted)-1) * p))
	if i < 0 {
		i = 0
	}
	if i >= len(sorted) {
		i = len(sorted) - 1
	}
	return sorted[i]
}
