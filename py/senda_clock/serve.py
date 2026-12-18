"""HTTP door on localhost. Read-only. The sampler keeps walking after the phone closes."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from senda_clock.clock import PORT, Book

BOOK = Book()


class Door(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:
        return

    def _json(self, code: int, body: dict | list) -> None:
        raw = json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path in ("/", "/health", "/favicon.ico"):
            self._json(200, BOOK.health())
            return
        if parsed.path == "/candles":
            symbol = (parse_qs(parsed.query).get("symbol") or ["SOL"])[0]
            self._json(200, {"symbol": symbol.upper(), "bars": BOOK.bars(symbol), "volume": None})
            return
        if parsed.path == "/arb":
            health = BOOK.health()
            self._json(200, {"signs": False, "candidates": health["candidates"]})
            return
        self._json(404, {"error": "Not a clock door."})

    def do_POST(self) -> None:
        self._json(405, {"error": "The clock does not take a write.", "signs": False})


def loop(book: Book, stop: threading.Event) -> None:
    while not stop.is_set():
        try:
            book.sample_once()
        except Exception as err:
            book.last_error = str(err)[:180]
        stop.wait(25)


def main() -> None:
    stop = threading.Event()
    threading.Thread(target=loop, args=(BOOK, stop), daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Door)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        stop.set()
        server.shutdown()
