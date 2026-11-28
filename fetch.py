#!/usr/bin/env python3
"""Download + cache free 1-minute OHLCV into docs/data/<SYM>/<YYYY-MM-DD>.json.gz (UTC days).
File format v2 (compact, ~2x smaller than plain rows): {"v":2,"p":price_decimals,"vp":volume_decimals,"t0":first_time,"c0":first_open_int,
"r":[[dt, open-prevClose, high-max(o,c), min(o,c)-low, close-open, volume_int], ...]} with prices as integers * 10^p.
(v1 files - a plain list of [t,o,h,l,c,v] rows - are still readable.)
Sources (no keys):  Binance public data (crypto), Dukascopy datafeed (forex + index/commodity CFDs),
Yahoo Finance chart API (real futures ES/NQ/CL/GC, ~30 days of 1m only).
Resumable: existing day files are skipped.   Usage:
  python3 fetch.py                  # everything: crypto 730 days, Dukascopy 365 days, Yahoo ~30 days
  python3 fetch.py --days 10        # only the last 10 days (what the daily GitHub Action runs)
  python3 fetch.py --days 120 --only EURUSD,BTCUSDT
  python3 fetch.py --repack         # convert any v1 files to v2
  python3 fetch.py --source yahoo
"""
import argparse, concurrent.futures as cf, datetime as dt, gzip, io, json, lzma, os, struct, sys, time, urllib.request, zipfile
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "docs", "data")
safe = lambda sym: "".join(c if c.isalnum() else "_" for c in sym)
UA = {"User-Agent": "Mozilla/5.0"}

def http(url, tries=6, timeout=25):
    err = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (404, 403): return None
            err = e
        except Exception as e:
            err = e
        time.sleep(1.5 * (i + 1))
    raise RuntimeError(f"{url}: {err}")

def path_for(sym, day):
    return os.path.join(DATA, safe(sym), f"{day}.json.gz")

import math
def pack(rows):
    if not rows: return {"v": 2, "p": 0, "vp": 0, "t0": 0, "c0": 0, "r": []}
    vals = [x for r in rows for x in r[1:5]]
    p = 0
    while p < 8 and any(abs(x * 10**p - round(x * 10**p)) > 1e-6 for x in vals): p += 1
    vs = sorted(r[5] for r in rows); med = vs[len(vs) // 2]
    vp = max(0, min(4, 3 - int(math.floor(math.log10(med))))) if med > 0 else 2
    S = 10**p; out = []; pt = rows[0][0]; pc = round(rows[0][1] * S)
    for t, o, h, l, c, v in rows:
        O, H, L, C = (round(x * S) for x in (o, h, l, c))
        out.append([t - pt, O - pc, H - max(O, C), min(O, C) - L, C - O, round(v * 10**vp)]); pt = t; pc = C
    return {"v": 2, "p": p, "vp": vp, "t0": rows[0][0], "c0": round(rows[0][1] * S), "r": out}

def unpack(obj):
    if isinstance(obj, list): return obj
    S = 10 ** obj["p"]; V = 10 ** obj["vp"]; t = obj["t0"]; pc = obj["c0"]; rows = []; first = True
    for dt_, do, dh, dl, dc, v in obj["r"]:
        t = t + dt_ if not first else obj["t0"]; first = False
        O = pc + do; C = O + dc; H = max(O, C) + dh; L = min(O, C) - dl; pc = C
        rows.append([t, O / S, H / S, L / S, C / S, v / V])
    return rows

def load(sym, day):
    with gzip.open(path_for(sym, day), "rt") as f: return unpack(json.load(f))

def save(sym, day, rows):
    os.makedirs(os.path.join(DATA, safe(sym)), exist_ok=True)
    with gzip.open(path_for(sym, day), "wt", compresslevel=9) as f:
        json.dump(pack(rows), f, separators=(",", ":"))

import http.client as httpc, threading, ssl
_tl = threading.local()
def duka_get(path, tries=12):
    """Keep-alive connection per thread: Dukascopy's TLS handshake is slow/flaky, so reuse it."""
    err = None
    for i in range(tries):
        try:
            c = getattr(_tl, "c", None)
            if c is None:
                c = httpc.HTTPSConnection("datafeed.dukascopy.com", timeout=40); _tl.c = c
            c.request("GET", path, headers=UA)
            r = c.getresponse(); body = r.read()
            if r.status == 200: return body
            if r.status in (404, 403): return None
            err = f"HTTP {r.status}"
        except Exception as e:
            err = e
        try: _tl.c.close()
        except Exception: pass
        _tl.c = None
        time.sleep(min(2 * (i + 1), 15))
    raise RuntimeError(f"{path}: {err}")

def binance_day(inst, day):
    b = http(f"https://data.binance.vision/data/spot/daily/klines/{inst['sym']}/1m/{inst['sym']}-1m-{day}.zip")
    if b is None: return []
    z = zipfile.ZipFile(io.BytesIO(b))
    rows = []
    for line in z.read(z.namelist()[0]).decode().splitlines():
        p = line.split(",")
        if not p[0].isdigit(): continue
        t = int(p[0])
        while t > 1e11: t //= 1000   # ms or us -> s
        rows.append([t, float(p[1]), float(p[2]), float(p[3]), float(p[4]), float(p[5])])
    return rows

def dukascopy_day(inst, day):
    y, m, d = map(int, day.split("-"))
    b = duka_get(f"/datafeed/{inst['sym']}/{y}/{m-1:02d}/{d:02d}/BID_candles_min_1.bi5")
    if not b: return []
    raw = lzma.decompress(b)
    base = int(dt.datetime(y, m, d, tzinfo=dt.timezone.utc).timestamp())
    div = inst["div"]; rows = []
    for i in range(len(raw) // 24):
        s, o, c, l, h, v = struct.unpack(">IIIIIf", raw[i*24:i*24+24])
        rows.append([base + s, o/div, h/div, l/div, c/div, round(v, 3)])
    # drop dead minutes (flat, no volume) = market closed padding
    return [r for r in rows if not (r[5] == 0 and r[1] == r[2] == r[3] == r[4])]

def yahoo_range(inst, p1, p2):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(inst['sym'])}?interval=1m&period1={p1}&period2={p2}"
    b = http(url)
    if b is None: return []
    j = json.loads(b)["chart"]["result"]
    if not j: return []
    j = j[0]; ts = j.get("timestamp") or []
    q = j["indicators"]["quote"][0]; rows = []
    for i, t in enumerate(ts):
        o, h, l, c, v = q["open"][i], q["high"][i], q["low"][i], q["close"][i], q["volume"][i]
        if None in (o, h, l, c): continue
        rows.append([t, round(o, 4), round(h, 4), round(l, 4), round(c, 4), v or 0])
    return rows

def days_back(n):
    today = dt.datetime.now(dt.timezone.utc).date()
    return [(today - dt.timedelta(days=i)).isoformat() for i in range(1, n + 1)][::-1]

def build_index():
    """docs/data/index.json: instruments + the list of cached UTC days (what the static site reads)."""
    insts = json.load(open(os.path.join(HERE, "instruments.json")))
    for i in insts:
        d = os.path.join(DATA, safe(i["sym"]))
        i["file"] = safe(i["sym"])
        i["days"] = sorted(f[:-8] for f in os.listdir(d) if f.endswith(".json.gz") and os.path.getsize(os.path.join(d, f)) > 100) if os.path.isdir(d) else []
    with open(os.path.join(DATA, "index.json"), "w") as f: json.dump(insts, f, separators=(",", ":"))
    return insts

def main():
    import urllib.parse
    globals()["urllib"].parse = urllib.parse
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=0, help="override history depth for every source")
    ap.add_argument("--crypto-days", type=int, default=730)
    ap.add_argument("--duka-days", type=int, default=365)
    ap.add_argument("--repack", action="store_true")
    ap.add_argument("--only", default="")
    ap.add_argument("--source", default="")
    ap.add_argument("--workers", type=int, default=3)
    a = ap.parse_args()
    if a.repack:
        n = 0
        for root, _, files in os.walk(DATA):
            for f in files:
                if not f.endswith(".json.gz"): continue
                p = os.path.join(root, f)
                with gzip.open(p, "rt") as fh: obj = json.load(fh)
                if isinstance(obj, list):
                    with gzip.open(p, "wt", compresslevel=9) as fh: json.dump(pack(obj), fh, separators=(",", ":"))
                    n += 1
        print(f"repacked {n} files"); return
    insts = json.load(open(os.path.join(HERE, "instruments.json")))
    only = set(filter(None, a.only.split(",")))
    insts = [i for i in insts if (not only or i["sym"] in only) and (not a.source or i["source"] == a.source)]
    jobs = []
    for inst in insts:
        if inst["source"] == "yahoo":
            continue
        n = a.days or (a.crypto_days if inst["source"] == "binance" else a.duka_days)
        for day in days_back(n):
            wd = dt.date.fromisoformat(day).weekday()
            if inst["source"] == "dukascopy" and wd == 5: continue  # Saturday: closed
            if not os.path.exists(path_for(inst["sym"], day)): jobs.append((inst, day))
    jobs.sort(key=lambda j: j[1], reverse=True)   # newest first, so a partial run still leaves contiguous recent history
    def run(job):
        inst, day = job
        try:
            rows = (binance_day if inst["source"] == "binance" else dukascopy_day)(inst, day)
            if rows or day < days_back(3)[0]: save(inst["sym"], day, rows)  # don't cache 'empty' for very recent days
            return f"ok   {inst['sym']} {day} {len(rows)} bars"
        except Exception as e:
            return f"FAIL {inst['sym']} {day} {e}"
    if os.environ.get("BINANCE_FIRST"):
        jobs.sort(key=lambda j: (j[0]["source"] != "binance", [-ord(c) for c in j[1]]))
    print(f"{len(jobs)} day-files to fetch", flush=True)
    with cf.ThreadPoolExecutor(a.workers) as ex:
        for r in ex.map(run, jobs): print(r, flush=True)
    # Yahoo futures: 1m only available for the last ~30 days, max 7-day windows
    for inst in [i for i in insts if i["source"] == "yahoo"]:
        now = int(time.time()); by_day = {}
        for k in range(5):
            p2 = now - k * 6 * 86400; p1 = p2 - 7 * 86400 + 3600
            if now - p1 > 29.5 * 86400: continue
            try:
                for r in yahoo_range(inst, p1, p2):
                    by_day.setdefault(dt.datetime.fromtimestamp(r[0], dt.timezone.utc).date().isoformat(), {})[r[0]] = r
            except Exception as e:
                print("FAIL yahoo", inst["sym"], e, flush=True)
        today = dt.datetime.now(dt.timezone.utc).date().isoformat()
        for day, m in by_day.items():
            if day >= today: continue
            save(inst["sym"], day, [m[t] for t in sorted(m)])
        print(f"ok   {inst['sym']} yahoo {len(by_day)} days", flush=True)
main()
print(f"index.json: {sum(len(i['days']) for i in build_index())} instrument-days", flush=True)
