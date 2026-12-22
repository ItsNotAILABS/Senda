// The outbound desk. Markets, prices, and the chain ask here.
// It does not sign. It does not hold a key. It only fetches.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
)

const listen = "127.0.0.1:8094"

var nodes = []string{
	"https://solana-rpc.publicnode.com",
	"https://api.mainnet-beta.solana.com",
	"https://rpc.ankr.com/solana",
	"https://solana.api.onfinality.io/public",
}

var methods = map[string]bool{
	"getBalance": true, "getTokenAccountsByOwner": true, "getAccountInfo": true,
	"getLatestBlockhash": true, "getSlot": true, "getBlockTime": true,
	"getRecentPrioritizationFees": true, "getMinimumBalanceForRentExemption": true,
	"getMultipleAccounts": true, "getSignaturesForAddress": true, "getTransaction": true,
	"getSignatureStatuses": true, "simulateTransaction": true, "sendTransaction": true,
	"getTokenSupply": true, "getTokenLargestAccounts": true, "getEpochInfo": true,
	"getSupply": true, "getBlock": true, "getProgramAccounts": true,
}

var passHeader = map[string]bool{
	"accept": true, "user-agent": true, "x-cg-pro-api-key": true, "x-api-key": true,
}

type cached struct {
	at     time.Time
	status int
	body   json.RawMessage
	raw    string
}

var (
	mu    sync.Mutex
	store = map[string]cached{}
	order []string
	down  = map[string]time.Time{}
	lag   = map[string]time.Duration{}
	sticky string
	spans  []map[string]any
)

func main() {
	client := &http.Client{Timeout: 8 * time.Second}
	mux := http.NewServeMux()
	gate := make(chan struct{}, 128)
	limit := func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			select {
			case gate <- struct{}{}:
				defer func() { <-gate }()
				next(w, r)
			default:
				http.Error(w, "busy", http.StatusTooManyRequests)
			}
		}
	}
	mux.HandleFunc("GET /health", limit(func(w http.ResponseWriter, _ *http.Request) {
		write(w, map[string]any{"ok": true, "service": "host"})
	}))
	mux.HandleFunc("GET /ready", limit(func(w http.ResponseWriter, _ *http.Request) {
		mu.Lock()
		n := len(store)
		via := sticky
		mu.Unlock()
		write(w, map[string]any{"ok": true, "cached": n, "via": via})
	}))
	mux.HandleFunc("POST /json", limit(func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Gets []struct {
				URL     string            `json:"url"`
				Headers map[string]string `json:"headers"`
				TTL     int               `json:"ttl"`
			} `json:"gets"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64_000)).Decode(&in); err != nil || len(in.Gets) == 0 || len(in.Gets) > 24 {
			http.Error(w, "bad get", http.StatusBadRequest)
			return
		}
		rows := make([]map[string]any, len(in.Gets))
		var wg sync.WaitGroup
		for i, g := range in.Gets {
			wg.Add(1)
			go func(i int, rawURL string, headers map[string]string, ttl int) {
				defer wg.Done()
				status, body := getJSON(client, rawURL, headers, time.Duration(ttl)*time.Millisecond)
				rows[i] = map[string]any{"url": rawURL, "status": status, "body": json.RawMessage(body)}
			}(i, g.URL, g.Headers, g.TTL)
		}
		wg.Wait()
		write(w, map[string]any{"ok": true, "rows": rows})
	}))
	mux.HandleFunc("POST /text", limit(func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Gets []struct {
				Name string `json:"name"`
				URL  string `json:"url"`
			} `json:"gets"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64_000)).Decode(&in); err != nil || len(in.Gets) == 0 || len(in.Gets) > 40 {
			http.Error(w, "bad get", http.StatusBadRequest)
			return
		}
		rows := make([]map[string]any, len(in.Gets))
		var wg sync.WaitGroup
		sem := make(chan struct{}, 8)
		for i, g := range in.Gets {
			wg.Add(1)
			sem <- struct{}{}
			go func(i int, name, rawURL string) {
				defer wg.Done()
				defer func() { <-sem }()
				status, body := getText(client, rawURL)
				rows[i] = map[string]any{"name": name, "url": rawURL, "status": status, "body": body}
			}(i, g.Name, g.URL)
		}
		wg.Wait()
		write(w, map[string]any{"ok": true, "rows": rows})
	}))
	mux.HandleFunc("POST /rpc", limit(func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Method string `json:"method"`
			Params []any  `json:"params"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 256_000)).Decode(&in); err != nil || !methods[in.Method] || len(in.Params) > 6 {
			http.Error(w, "bad rpc", http.StatusBadRequest)
			return
		}
		result, via, err := call(client, in.Method, in.Params)
		if err != nil {
			write(w, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		write(w, map[string]any{"ok": true, "result": result, "via": via})
	}))
	mux.HandleFunc("POST /span", limit(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Name   string `json:"name"`
			MS     int64  `json:"ms"`
			OK     bool   `json:"ok"`
			Symbol string `json:"symbol"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512)).Decode(&body); err != nil || body.Name == "" || body.MS < 0 || body.MS > 120_000 {
			http.Error(w, "bad span", http.StatusBadRequest)
			return
		}
		if len(body.Symbol) > 16 {
			body.Symbol = body.Symbol[:16]
		}
		mu.Lock()
		if len(spans) >= 400 {
			spans = spans[1:]
		}
		spans = append(spans, map[string]any{"name": body.Name, "ms": body.MS, "ok": body.OK, "symbol": body.Symbol})
		mu.Unlock()
		write(w, map[string]bool{"ok": true})
	}))
	srv := &http.Server{Addr: listen, Handler: mux, ReadHeaderTimeout: 4 * time.Second}
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		if strings.Contains(err.Error(), "address already in use") {
			os.Exit(0)
		}
		os.Exit(1)
	}
}

func publicHTTPS(raw string) (*url.URL, bool) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil {
		return nil, false
	}
	host := u.Hostname()
	if host == "localhost" || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".internal") {
		return nil, false
	}
	if ip := net.ParseIP(host); ip != nil && (ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsUnspecified()) {
		return nil, false
	}
	return u, true
}

func getJSON(client *http.Client, raw string, headers map[string]string, ttl time.Duration) (int, []byte) {
	if _, ok := publicHTTPS(raw); !ok {
		return 400, []byte("null")
	}
	if ttl <= 0 {
		ttl = 12 * time.Second
	}
	mu.Lock()
	hit, ok := store[raw]
	mu.Unlock()
	if ok && time.Since(hit.at) < ttl && hit.status < 400 && len(hit.body) > 0 {
		return hit.status, hit.body
	}
	req, err := http.NewRequest(http.MethodGet, raw, nil)
	if err != nil {
		return stale(raw)
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "Senda/1.0")
	for k, v := range headers {
		if !passHeader[strings.ToLower(k)] || len(v) > 512 {
			continue
		}
		req.Header.Set(k, v)
	}
	res, err := client.Do(req)
	if err != nil {
		return stale(raw)
	}
	defer res.Body.Close()
	buf, err := io.ReadAll(io.LimitReader(res.Body, 8_000_000))
	if err != nil || !json.Valid(buf) {
		return stale(raw)
	}
	if res.StatusCode == 429 {
		return stale(raw)
	}
	if res.StatusCode >= 200 && res.StatusCode < 300 {
		mu.Lock()
		if len(store) > 4000 && len(order) > 0 {
			drop := len(order) / 4
			if drop < 1 {
				drop = 1
			}
			for _, key := range order[:drop] {
				delete(store, key)
			}
			order = order[drop:]
		}
		order = append(order, raw)
		store[raw] = cached{at: time.Now(), status: res.StatusCode, body: buf}
		mu.Unlock()
	}
	return res.StatusCode, buf
}

func stale(raw string) (int, []byte) {
	mu.Lock()
	hit, ok := store[raw]
	mu.Unlock()
	if ok && len(hit.body) > 0 {
		return hit.status, hit.body
	}
	return 502, []byte("null")
}

func getText(client *http.Client, raw string) (int, string) {
	if _, ok := publicHTTPS(raw); !ok {
		return 400, ""
	}
	mu.Lock()
	hit, ok := store["text:"+raw]
	mu.Unlock()
	if ok && time.Since(hit.at) < 60*time.Second && hit.raw != "" {
		return hit.status, hit.raw
	}
	req, err := http.NewRequest(http.MethodGet, raw, nil)
	if err != nil {
		return 502, hit.raw
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; SendaDesk/1.0)")
	req.Header.Set("Accept", "application/rss+xml, application/xml, text/xml, */*")
	res, err := client.Do(req)
	if err != nil {
		if hit.raw != "" {
			return hit.status, hit.raw
		}
		return 502, ""
	}
	defer res.Body.Close()
	buf, err := io.ReadAll(io.LimitReader(res.Body, 700_000))
	if err != nil || res.StatusCode >= 400 {
		if hit.raw != "" {
			return hit.status, hit.raw
		}
		return res.StatusCode, ""
	}
	text := string(buf)
	mu.Lock()
	store["text:"+raw] = cached{at: time.Now(), status: res.StatusCode, raw: text}
	mu.Unlock()
	return res.StatusCode, text
}

func call(client *http.Client, method string, params []any) (any, string, error) {
	now := time.Now()
	order := append([]string(nil), nodes...)
	mu.Lock()
	if sticky != "" {
		for i, n := range order {
			if strings.Contains(n, sticky) {
				order = append([]string{n}, append(order[:i], order[i+1:]...)...)
				break
			}
		}
	}
	live := make([]string, 0, len(order))
	for _, n := range order {
		if down[n].After(now) {
			continue
		}
		live = append(live, n)
	}
	mu.Unlock()
	if len(live) == 0 {
		live = nodes
	}
	payload, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
	var last error
	for _, node := range live {
		started := time.Now()
		req, err := http.NewRequest(http.MethodPost, node, bytes.NewReader(payload))
		if err != nil {
			last = err
			continue
		}
		req.Header.Set("Content-Type", "application/json")
		res, err := client.Do(req)
		if err != nil {
			mu.Lock()
			down[node] = time.Now().Add(20 * time.Second)
			mu.Unlock()
			last = err
			continue
		}
		var body struct {
			Result any `json:"result"`
			Error  *struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		err = json.NewDecoder(io.LimitReader(res.Body, 8_000_000)).Decode(&body)
		res.Body.Close()
		if err != nil || body.Error != nil {
			mu.Lock()
			down[node] = time.Now().Add(15 * time.Second)
			mu.Unlock()
			if body.Error != nil {
				last = errString(body.Error.Message)
			} else {
				last = err
			}
			continue
		}
		host := node
		if u, e := url.Parse(node); e == nil {
			host = u.Host
		}
		mu.Lock()
		sticky = host
		lag[node] = time.Since(started)
		delete(down, node)
		mu.Unlock()
		return body.Result, host, nil
	}
	if last == nil {
		last = errString("The chain did not answer.")
	}
	return nil, "", last
}

type errString string

func (e errString) Error() string { return string(e) }

func write(w http.ResponseWriter, body any) {
	w.Header().Set("content-type", "application/json")
	_ = json.NewEncoder(w).Encode(body)
}
