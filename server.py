#!/usr/bin/env python3
"""Local static server for ./docs (the app is a fully static site; the same files run on GitHub Pages).
Run:  python3 server.py   (PORT env var, default 8777)"""
import os, sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "8777"))

class H(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json", ".js": "text/javascript", ".gz": "application/gzip"}
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(HERE, "docs"), **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache"); super().end_headers()

if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    srv = ThreadingHTTPServer((host, PORT), H)
    print(f"Replay Trainer on http://localhost:{PORT}  (Ctrl+C to stop)", flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
