// Concurrent market pull. One book dying does not drop the others.
package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

type get struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

type book struct {
	Name string          `json:"name"`
	Body json.RawMessage `json:"body"`
}

func main() {
	var in struct {
		Gets []get `json:"gets"`
	}
	raw, _ := io.ReadAll(os.Stdin)
	if err := json.Unmarshal(raw, &in); err != nil || len(in.Gets) == 0 {
		_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": false, "error": "no books"})
		os.Exit(1)
	}
	client := &http.Client{Timeout: 6 * time.Second}
	var mu sync.Mutex
	books := make([]book, 0, len(in.Gets))
	var wg sync.WaitGroup
	for _, g := range in.Gets {
		if !strings.HasPrefix(g.URL, "https://") || g.Name == "" {
			continue
		}
		wg.Add(1)
		go func(g get) {
			defer wg.Done()
			body := pull(client, g.URL)
			if len(body) == 0 {
				return
			}
			mu.Lock()
			books = append(books, book{Name: g.Name, Body: body})
			mu.Unlock()
		}(g)
	}
	wg.Wait()
	_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": true, "books": books})
}

func pull(client *http.Client, url string) json.RawMessage {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "Senda/1.0")
	res, err := client.Do(req)
	if err != nil {
		return nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 1_500_000))
	if err != nil || !json.Valid(body) {
		return nil
	}
	return body
}
