#!/usr/bin/env python3
"""Tiny stdlib-only server: serves ./static and a JSON API over the cached data/ folder.
  GET /api/instruments            -> instruments + list of available UTC days per symbol
  GET /api/bars?sym=&from=&to=    -> 1m rows with from <= t < to           (unix seconds)
  GET /api/bars?sym=&before=&limit=N -> the last N rows with t < before
Rows are [t, o, h, l, c, v]."""
import gzip, json, os, sys, bisect, datetime as dt
from functools import lru_cache
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
STATIC = os.path.join(HERE, "static")
PORT = int(os.environ.get("PORT", "8777"))
INSTS = json.load(open(os.path.join(HERE, "instruments.json")))
BY_SYM = {i["sym"]: i for i in INSTS}

def days_for(sym):
    d = os.path.join(DATA, sym)
    if not os.path.isdir(d): return []
    # an empty day is stored as "[]" gzip (~25 bytes); real days are KBs
    return sorted(f[:-8] for f in os.listdir(d) if f.endswith(".json.gz") and os.path.getsize(os.path.join(d, f)) > 100)

@lru_cache(maxsize=256)
def load_day(sym, day):
    p = os.path.join(DATA, sym, day + ".json.gz")
    if not os.path.exists(p): return []
    with gzip.open(p, "rt") as f: return json.load(f)

def day_str(ts): return dt.datetime.fromtimestamp(ts, dt.timezone.utc).date().isoformat()

def rows_between(sym, t0, t1):
    out = []
    d = dt.datetime.fromtimestamp(t0, dt.timezone.utc).date()
    last = dt.datetime.fromtimestamp(t1, dt.timezone.utc).date()
    while d <= last:
        out.extend(r for r in load_day(sym, d.isoformat()) if t0 <= r[0] < t1)
        d += dt.timedelta(days=1)
    return out

def rows_before(sym, before, limit):
    out = []
    d = dt.datetime.fromtimestamp(before, dt.timezone.utc).date()
    for _ in range(14):  # look back up to 14 days
        rows = [r for r in load_day(sym, d.isoformat()) if r[0] < before]
        out = rows + out
        if len(out) >= limit: break
        d -= dt.timedelta(days=1)
    return out[-limit:]

class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=STATIC, **k)
    def log_message(self, fmt, *a):
        if "/api/" not in (a[0] if a else ""): return
        sys.stderr.write("%s\n" % (fmt % a))
    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()
    def j(self, obj, code=200):
        b = json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urlparse(self.path)
        if not u.path.startswith("/api/"): return super().do_GET()
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            if u.path == "/api/instruments":
                return self.j([dict(i, days=days_for(i["sym"])) for i in INSTS])
            if u.path == "/api/bars":
                sym = q.get("sym")
                if sym not in BY_SYM: return self.j({"error": "unknown sym"}, 400)
                if "before" in q:
                    return self.j(rows_before(sym, int(q["before"]), min(int(q.get("limit", 3000)), 10000)))
                return self.j(rows_between(sym, int(q["from"]), int(q["to"])))
            return self.j({"error": "not found"}, 404)
        except (KeyError, ValueError) as e:
            return self.j({"error": str(e)}, 400)

if __name__ == "__main__":
    srv = ThreadingHTTPServer(("127.0.0.1" if not os.environ.get("HOST") else os.environ["HOST"], PORT), H)
    print(f"Replay Trainer on http://localhost:{PORT}  (Ctrl+C to stop)", flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
