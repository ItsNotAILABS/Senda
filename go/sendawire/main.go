// Concurrent RSS pull. One feed dying does not drop the rest.
package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
)

type feed struct {
	Desk   string `json:"desk"`
	Source string `json:"source"`
	URL    string `json:"url"`
}

type row struct {
	Title  string `json:"title"`
	Source string `json:"source"`
	URL    string `json:"url"`
	Desk   string `json:"desk"`
	At     int64  `json:"at"`
	Blurb  string `json:"blurb"`
	Image  string `json:"image"`
	Copy   string `json:"copy"`
}

var (
	itemRe  = regexp.MustCompile(`(?is)<(?:item|entry)\b[\s\S]*?</(?:item|entry)>`)
	titleRe = regexp.MustCompile(`(?is)<title[^>]*>([\s\S]*?)</title>`)
	linkRe  = regexp.MustCompile(`(?is)<link>([\s\S]*?)</link>|<link[^>]+href=["']([^"']+)["']`)
	dateRe  = regexp.MustCompile(`(?is)<(?:pubDate|updated|published)[^>]*>([\s\S]*?)</(?:pubDate|updated|published)>`)
	descRe  = regexp.MustCompile(`(?is)<description[^>]*>([\s\S]*?)</description>|<summary[^>]*>([\s\S]*?)</summary>`)
	imgRe   = regexp.MustCompile(`(?i)(?:url|src)=["'](https://[^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']`)
	tagRe   = regexp.MustCompile(`(?s)<[^>]+>`)
)

func main() {
	var in struct {
		Feeds []feed `json:"feeds"`
	}
	raw, _ := io.ReadAll(os.Stdin)
	if err := json.Unmarshal(raw, &in); err != nil || len(in.Feeds) == 0 {
		_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": false, "error": "no feeds"})
		os.Exit(1)
	}
	client := &http.Client{Timeout: 4 * time.Second}
	var mu sync.Mutex
	rows := make([]row, 0, 64)
	sem := make(chan struct{}, 12)
	var wg sync.WaitGroup
	for _, f := range in.Feeds {
		if !strings.HasPrefix(f.URL, "https://") {
			continue
		}
		wg.Add(1)
		sem <- struct{}{}
		go func(f feed) {
			defer wg.Done()
			defer func() { <-sem }()
			got := pull(client, f)
			if len(got) == 0 {
				return
			}
			mu.Lock()
			rows = append(rows, got...)
			mu.Unlock()
		}(f)
	}
	wg.Wait()
	_ = json.NewEncoder(os.Stdout).Encode(map[string]any{"ok": true, "rows": rows})
}

func pull(client *http.Client, f feed) []row {
	req, err := http.NewRequest(http.MethodGet, f.URL, nil)
	if err != nil {
		return nil
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; SendaDesk/1.0)")
	req.Header.Set("Accept", "application/rss+xml, application/xml, text/xml, */*")
	res, err := client.Do(req)
	if err != nil {
		return nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 700_000))
	if err != nil {
		return nil
	}
	return parse(string(body), f)
}

func parse(xml string, f feed) []row {
	blocks := itemRe.FindAllString(xml, 8)
	out := make([]row, 0, len(blocks))
	for _, block := range blocks {
		title := text(titleRe, block)
		if title == "" {
			continue
		}
		link := text(linkRe, block)
		if !strings.HasPrefix(link, "https://") {
			continue
		}
		at := int64(0)
		if stamp := text(dateRe, block); stamp != "" {
			if t, err := time.Parse(time.RFC1123Z, stamp); err == nil {
				at = t.UnixMilli()
			} else if t, err := time.Parse(time.RFC1123, stamp); err == nil {
				at = t.UnixMilli()
			} else if t, err := time.Parse(time.RFC3339, stamp); err == nil {
				at = t.UnixMilli()
			}
		}
		blurb := text(descRe, block)
		if len(blurb) > 180 {
			blurb = blurb[:180]
		}
		image := ""
		if m := imgRe.FindStringSubmatch(block); len(m) > 1 {
			image = m[1]
		}
		out = append(out, row{
			Title: title, Source: f.Source, URL: link, Desk: f.Desk,
			At: at, Blurb: blurb, Image: image, Copy: blurb,
		})
	}
	return out
}

func text(re *regexp.Regexp, block string) string {
	m := re.FindStringSubmatch(block)
	if len(m) < 2 {
		return ""
	}
	raw := m[1]
	if raw == "" && len(m) > 2 {
		raw = m[2]
	}
	raw = strings.TrimSpace(raw)
	raw = strings.TrimPrefix(raw, "<![CDATA[")
	raw = strings.TrimSuffix(raw, "]]>")
	raw = tagRe.ReplaceAllString(raw, " ")
	amp := "&" + "amp;"
	lt := "&" + "lt;"
	gt := "&" + "gt;"
	quot := "&" + "quot;"
	apos := "&" + "apos;"
	raw = strings.NewReplacer(amp, "&", lt, "<", gt, ">", quot, `"`, "&#39;", "'", apos, "'").Replace(raw)
	return strings.Join(strings.Fields(raw), " ")
}
