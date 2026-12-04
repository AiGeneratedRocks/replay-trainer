#!/usr/bin/env python3
"""Local static server for ./docs (the app is a fully static site; the same files run on GitHub Pages).
Run:  python3 server.py   (PORT env var, default 8777)
RT_NO_SYNC=1 serves a config.js with an empty token, so tests never touch the real Turso profile."""
import os, sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "8777"))

class H(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json", ".js": "text/javascript", ".gz": "application/gzip"}
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(HERE, "docs"), **k)
    def log_message(self, *a): pass
    def do_GET(self):
        if os.environ.get("RT_NO_SYNC") and self.path.split("?")[0].endswith("/config.js"):
            body = b"window.RT_CLOUD = window.RT_CLOUD_OVERRIDE || { url: '', token: '', profile: 'local-test' };\n"
            self.send_response(200); self.send_header("Content-Type", "text/javascript"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        return super().do_GET()
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache"); super().end_headers()

if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    srv = ThreadingHTTPServer((host, PORT), H)
    print(f"Replay Trainer on http://localhost:{PORT}  (Ctrl+C to stop)", flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
