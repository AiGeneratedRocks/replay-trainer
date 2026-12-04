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
DATA = os.environ.get("RT_DATA_DIR") or os.path.join(HERE, "docs", "data")   # --out / RT_DATA_DIR: write a big archive outside git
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

def binance_month(inst, ym):
    """One monthly 1m archive (data.binance.vision) -> {day: rows}. ~30x fewer requests than daily files for a backfill."""
    b = http(f"https://data.binance.vision/data/spot/monthly/klines/{inst['sym']}/1m/{inst['sym']}-1m-{ym}.zip", timeout=90)
    if b is None: return None
    z = zipfile.ZipFile(io.BytesIO(b)); out = {}
    for line in z.read(z.namelist()[0]).decode().splitlines():
        p = line.split(",")
        if not p[0].isdigit(): continue
        t = int(p[0])
        while t > 1e11: t //= 1000
        out.setdefault(dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat(), []).append([t, float(p[1]), float(p[2]), float(p[3]), float(p[4]), float(p[5])])
    return out

def days_back(n):
    today = dt.datetime.now(dt.timezone.utc).date()
    return [(today - dt.timedelta(days=i)).isoformat() for i in range(1, n + 1)][::-1]

def build_index():
    """docs/data/index.json: instruments + the list of cached UTC days (what the static site reads)."""
    insts = json.load(open(os.path.join(HERE, "instruments.json")))
    for i in insts:
        d = os.path.join(DATA, safe(i["sym"]))
        i["file"] = safe(i["sym"])
        def _days(folder):
            if not os.path.isdir(folder): return []
            return sorted(f[:-8] for f in os.listdir(folder) if f.endswith(".json.gz") and os.path.getsize(os.path.join(folder, f)) > 100)
        i["days"] = _days(d)
        i["secDays"] = _days(os.path.join(d, "1s"))
        i["trdDays"] = _days(os.path.join(d, "trd"))
        kinds = {}
        if os.path.isdir(d):
            for name in os.listdir(d):
                pth = os.path.join(d, name)
                if os.path.isdir(pth) and name not in ("1s", "trd"):
                    kinds[name] = _days(pth)
        i["tfDays"] = kinds
        i["events"] = os.path.exists(os.path.join(DATA, "events", i["file"] + ".json"))
        real_ticks = set((kinds.get("10T") or []))
        if i["source"] == "binance":
            i["secApproxDays"] = []
            i["secApprox"] = False
        elif i["sym"] in DUKA_TICK_SYMS:
            i["secApproxDays"] = [d for d in i["secDays"] if d not in real_ticks]
            i["secApprox"] = bool(i["secApproxDays"])
        else:
            i["secApproxDays"] = list(i["secDays"])
            i["secApprox"] = True
    with open(os.path.join(DATA, "index.json"), "w") as f: json.dump(insts, f, separators=(",", ":"))
    write_manifest(insts)
    return insts

def day_ranges(days):
    """['2024-01-01','2024-01-02','2024-01-04'] -> [['2024-01-01','2024-01-02'],['2024-01-04','2024-01-04']]"""
    out = []
    for d in days:
        if out and (dt.date.fromisoformat(d) - dt.date.fromisoformat(out[-1][1])).days <= 3: out[-1][1] = d   # weekends are not gaps
        else: out.append([d, d])
    return out

def write_manifest(insts):
    """docs/data/manifest.json: compact catalogue of what the archive holds (years per market, day ranges, bytes).
    index.json stays the app's day list; the manifest is for the session picker, the R2 sync and size checks."""
    m = {"v": 1, "generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "layout": "{file}/{YYYY-MM-DD}.json.gz", "symbols": {}, "markets": {}}
    for i in insts:
        folder = os.path.join(DATA, i["file"]); size = 0
        if os.path.isdir(folder):
            for root, _, files in os.walk(folder):
                size += sum(os.path.getsize(os.path.join(root, f)) for f in files)
        days = i["days"]
        yrs = round((dt.date.fromisoformat(days[-1]) - dt.date.fromisoformat(days[0])).days / 365.25, 2) if days else 0
        m["symbols"][i["sym"]] = {"file": i["file"], "market": i["market"], "source": i["source"], "first": days[0] if days else None, "last": days[-1] if days else None,
                                 "days": len(days), "years": yrs, "ranges": day_ranges(days), "bytes": size, "proxy": i.get("proxy")}
        mk = m["markets"].setdefault(i["market"], {"symbols": 0, "years": 0, "bytes": 0})
        mk["symbols"] += 1; mk["years"] = max(mk["years"], yrs); mk["bytes"] += size
    with open(os.path.join(DATA, "manifest.json"), "w") as f: json.dump(m, f, separators=(",", ":"))
    return m

def estimate(years):
    """Size of a full archive from the average bytes/day already on disk (1-minute files only)."""
    insts = json.load(open(os.path.join(HERE, "instruments.json")))
    tot = 0; rows = []
    for i in insts:
        folder = os.path.join(DATA, safe(i["sym"]))
        fs = [os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".json.gz")] if os.path.isdir(folder) else []
        avg = sum(os.path.getsize(f) for f in fs) / len(fs) if fs else 8000
        per_year = 365 if i["source"] == "binance" else 313   # FX/CFD: no Saturdays
        b = avg * per_year * years; tot += b
        rows.append((i["sym"], i["market"], avg, b))
    for sym, mk, avg, b in rows: print(f"{sym:14s} {mk:8s} {avg/1024:6.1f} KB/day  {b/2**20:7.1f} MB for {years:g}y")
    by = {}
    for _, mk, _, b in rows: by[mk] = by.get(mk, 0) + b
    for mk, b in by.items(): print(f"{mk:8s} total {b/2**20:8.1f} MB")
    print(f"ALL 1-minute data, {years:g} years: {tot/2**20:.0f} MB  ({len(rows)} symbols, ~{int(sum(365 if i['source']=='binance' else 313 for i in insts)*years):,} files)")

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
    ap.add_argument("--sec-days", type=int, default=5, help="days of 1-second and tick/range bars to keep")
    ap.add_argument("--trd-days", type=int, default=2, help="days of compact trades (for 1T / 1R) to keep")
    ap.add_argument("--ticks-only", action="store_true", help="skip 1-minute fetch; only seconds/ticks/ranges")
    ap.add_argument("--skip-ticks", action="store_true", help="skip seconds/ticks/ranges")
    ap.add_argument("--years", type=float, default=0, help="history depth in years for Binance + Dukascopy (e.g. 5)")
    ap.add_argument("--out", default="", help="write to this data folder instead of docs/data (keep multi-GB archives out of git)")
    ap.add_argument("--no-monthly", action="store_true", help="Binance: daily files only (no monthly zips)")
    ap.add_argument("--since", default="", help="only days >= YYYY-MM-DD (run a backfill in batches)")
    ap.add_argument("--until", default="", help="only days <= YYYY-MM-DD")
    ap.add_argument("--estimate", action="store_true", help="print a size estimate for --years and exit (downloads nothing)")
    a = ap.parse_args()
    if a.out:
        global DATA
        DATA = os.path.abspath(a.out); os.makedirs(DATA, exist_ok=True)
    if a.estimate:
        estimate(a.years or 5); return
    if a.ticks_only:
        fetch_intraday(a)
        print(f"index.json: {sum(len(i['days']) for i in build_index())} instrument-days", flush=True)
        return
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
    if a.years:
        a.crypto_days = a.duka_days = int(a.years * 365.25)
    jobs = []
    this_month = dt.datetime.now(dt.timezone.utc).date().isoformat()[:7]
    for inst in insts:
        if inst["source"] == "yahoo":
            continue
        n = a.days or (a.crypto_days if inst["source"] == "binance" else a.duka_days)
        missing = []
        for day in days_back(n):
            if (a.since and day < a.since) or (a.until and day > a.until): continue   # batch window
            wd = dt.date.fromisoformat(day).weekday()
            if inst["source"] == "dukascopy" and wd == 5: continue  # Saturday: closed
            if not os.path.exists(path_for(inst["sym"], day)): missing.append(day)
        if inst["source"] == "binance" and not a.no_monthly:
            # whole past months come from one monthly zip; the current month stays on daily files
            by_m = {}
            for day in missing: by_m.setdefault(day[:7], []).append(day)
            for ym, ds in by_m.items():
                if ym < this_month and len(ds) >= 5: jobs.append((inst, "M" + ym, ds))
                else: jobs.extend((inst, d) for d in ds)
        else:
            jobs.extend((inst, d) for d in missing)
    jobs.sort(key=lambda j: j[1].lstrip("M"), reverse=True)   # newest first, so a partial run still leaves contiguous recent history
    def run(job):
        inst, day = job[0], job[1]
        if day.startswith("M"):
            try:
                got = binance_month(inst, day[1:])
                if got is None: return f"miss {inst['sym']} {day[1:]} (no monthly zip; daily files next run)"
                n = 0
                for d in job[2]:
                    rows = got.get(d, [])
                    save(inst["sym"], d, rows); n += 1
                return f"ok   {inst['sym']} {day[1:]} {n} days (monthly)"
            except Exception as e:
                return f"FAIL {inst['sym']} {day[1:]} {e}"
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
    if not a.skip_ticks and not (a.since or a.until):
        fetch_intraday(a)

# --- appended helpers are inserted into fetch.py before __main__ ---

def path_kind(sym, day, kind):
    return os.path.join(DATA, safe(sym), kind, f"{day}.json.gz")

def save_kind(sym, day, kind, rows):
    if not rows: return
    os.makedirs(os.path.join(DATA, safe(sym), kind), exist_ok=True)
    with gzip.open(path_kind(sym, day, kind), "wt", compresslevel=9) as f:
        json.dump(pack(rows), f, separators=(",", ":"))

def pack_trades(trades):
    """Compact (time_ms, price, qty) rows. v=3."""
    if not trades: return {"v": 3, "kind": "trd", "p": 0, "vp": 0, "t0": 0, "p0": 0, "r": []}
    sample = trades[::max(1, len(trades)//4000)]
    p = 0
    prices = [t[1] for t in sample]
    while p < 8 and any(abs(x * 10**p - round(x * 10**p)) > 1e-6 for x in prices): p += 1
    vs = sorted(t[2] for t in sample) or [0]
    med = vs[len(vs)//2]
    vp = max(0, min(4, 3 - int(math.floor(math.log10(med))))) if med > 0 else 2
    S, V = 10**p, 10**vp
    t0, p0 = trades[0][0], round(trades[0][1] * S)
    out, pt, pc = [], t0, p0
    for t, price, qty in trades:
        P = round(price * S)
        out.append([t - pt, P - pc, round(qty * V)])
        pt, pc = t, P
    return {"v": 3, "kind": "trd", "p": p, "vp": vp, "t0": t0, "p0": p0, "r": out}

def save_trades(sym, day, trades):
    os.makedirs(os.path.join(DATA, safe(sym), "trd"), exist_ok=True)
    blob = json.dumps(pack_trades(trades), separators=(",", ":")).encode()
    gz = gzip.compress(blob, compresslevel=9)
    if len(gz) > 2_200_000:
        return False, len(gz)
    with open(path_kind(sym, day, "trd"), "wb") as f:
        f.write(gz)
    return True, len(gz)

def binance_1s_day(inst, day):
    b = http(f"https://data.binance.vision/data/spot/daily/klines/{inst['sym']}/1s/{inst['sym']}-1s-{day}.zip")
    if b is None: return []
    z = zipfile.ZipFile(io.BytesIO(b))
    rows = []
    for line in z.read(z.namelist()[0]).decode().splitlines():
        p = line.split(",")
        if not p[0].isdigit(): continue
        t = int(p[0])
        while t > 1e11: t //= 1000
        rows.append([t, float(p[1]), float(p[2]), float(p[3]), float(p[4]), float(p[5])])
    return rows

def binance_aggtrades(inst, day):
    b = http(f"https://data.binance.vision/data/spot/daily/aggTrades/{inst['sym']}/{inst['sym']}-aggTrades-{day}.zip")
    if b is None: return []
    z = zipfile.ZipFile(io.BytesIO(b))
    trades = []
    for line in z.read(z.namelist()[0]).decode().splitlines():
        p = line.split(",")
        if not p or not p[0].lstrip("-").isdigit(): continue
        ts = int(p[5])
        if ts < 1e11: ts *= 1000
        while ts > 1e14: ts //= 1000
        trades.append((ts, float(p[1]), float(p[2])))
    return trades

def duka_ticks_day(inst, day):
    y, m, d = map(int, day.split("-"))
    div = inst["div"]
    trades = []
    for h in range(24):
        body = duka_get(f"/datafeed/{inst['sym']}/{y}/{m-1:02d}/{d:02d}/{h:02d}h_ticks.bi5")
        if not body: continue
        try:
            raw = lzma.decompress(body)
        except Exception:
            continue
        if len(raw) % 20: continue
        base_ms = int(dt.datetime(y, m, d, h, tzinfo=dt.timezone.utc).timestamp() * 1000)
        for i in range(len(raw) // 20):
            ms, ask, bid, av, bv = struct.unpack(">IIIff", raw[i*20:(i+1)*20])
            mid = ((ask + bid) / 2) / div
            vol = (av or 0) + (bv or 0)
            trades.append((base_ms + ms, mid, vol))
    return trades

def trades_to_1s(trades):
    if not trades: return []
    bars, cur = [], None
    for ts, price, qty in trades:
        t = ts // 1000
        if cur is None or cur[0] != t:
            cur = [t, price, price, price, price, qty]; bars.append(cur)
        else:
            cur[2] = max(cur[2], price); cur[3] = min(cur[3], price); cur[4] = price; cur[5] += qty
    return bars

def trades_to_tick_bars(trades, n):
    if not trades or n < 1: return []
    bars, cur, cnt = [], None, 0
    for ts, price, qty in trades:
        t = ts // 1000
        if cur is None or cnt >= n:
            cur = [t, price, price, price, price, qty]; bars.append(cur); cnt = 1
        else:
            cur[2] = max(cur[2], price); cur[3] = min(cur[3], price); cur[4] = price; cur[5] += qty; cnt += 1
    return bars

def trades_to_range_bars(trades, rng):
    if not trades or not rng: return []
    bars, cur = [], None
    for ts, price, qty in trades:
        t = ts // 1000
        if cur is None:
            cur = [t, price, price, price, price, qty]; bars.append(cur); continue
        cur[2] = max(cur[2], price); cur[3] = min(cur[3], price); cur[4] = price; cur[5] += qty
        if cur[2] - cur[3] >= rng:
            cur = None
    return bars

def mulberry32(a):
    def rnd():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = (a ^ (a >> 15)) & 0xFFFFFFFF
        t = (t * (1 | a)) & 0xFFFFFFFF
        # match JS Math.imul / uint32 as closely as we need for approximate paths
        t = ((t + (((t ^ (t >> 7)) * 61) & 0xFFFFFFFF)) ^ t) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return rnd

def simulate_1s_from_1m(rows):
    """Approximate 1-second bars from 1-minute OHLC (same idea as Engine.tickPath). Labelled approximate."""
    out = []
    for bar in rows:
        t0, o, h, l, c, v = bar
        n = 60
        # simple deterministic path: O -> extreme -> other extreme -> C
        bull = c >= o
        first, second = (l, h) if bull else (h, l)
        a = 18; b = 42
        def at(i):
            if i <= 0: return o
            if i >= n-1: return c
            if i <= a:
                f = i / max(1, a); return o + (first - o) * f
            if i <= b:
                f = (i-a) / max(1, b-a); return first + (second - first) * f
            f = (i-b) / max(1, n-1-b); return second + (c - second) * f
        vol = (v or 0) / n
        for i in range(n):
            p = at(i)
            p = min(h, max(l, p)) if h != l else o
            if i == 0: p = o
            if i == n-1: p = c
            if i == a: p = first
            if i == b: p = second
            out.append([t0 + i, p, p, p, p, vol])
        # ensure high/low were touched
        if out:
            mid_hi = t0 + a if not bull else t0 + b
            mid_lo = t0 + b if not bull else t0 + a
            # already set at a/b
    return out

def increment(inst):
    dec = inst.get("dec")
    if dec is not None: return 10 ** (-int(dec))
    pip = inst.get("pip") or 0.0001
    return pip

def prune_kind(sym, kind, keep_days):
    folder = os.path.join(DATA, safe(sym), kind)
    if not os.path.isdir(folder): return 0
    keep = set(days_back(keep_days))
    n = 0
    for f in os.listdir(folder):
        if not f.endswith(".json.gz"): continue
        day = f[:-8]
        if day not in keep:
            try:
                os.remove(os.path.join(folder, f)); n += 1
            except Exception:
                pass
    return n

DUKA_TICK_SYMS = {"EURUSD", "GBPUSD", "USDJPY", "XAUUSD"}
TICK_PRESETS = (("10T", 10), ("100T", 100), ("1000T", 1000))
RANGE_PRESETS = (("10R", 10), ("100R", 100), ("1000R", 1000))

def process_trades(inst, day, trades, want_trd, want_1s_from_trades=False):
    notes = []
    if not trades: return "no trades"
    if want_1s_from_trades:
        rows = trades_to_1s(trades)
        save_kind(inst["sym"], day, "1s", rows)
        notes.append(f"1s:{len(rows)}")
    inc = increment(inst)
    for label, n in TICK_PRESETS:
        save_kind(inst["sym"], day, label, trades_to_tick_bars(trades, n))
        notes.append(label)
    for label, n in RANGE_PRESETS:
        save_kind(inst["sym"], day, label, trades_to_range_bars(trades, n * inc))
        notes.append(label)
    if want_trd:
        ok, sz = save_trades(inst["sym"], day, trades)
        notes.append(f"trd:{'yes' if ok else 'skip'} {sz}")
    return " ".join(notes)

def fetch_intraday(a):
    insts = json.load(open(os.path.join(HERE, "instruments.json")))
    only = set(filter(None, getattr(a, "only", "").split(",")))
    if only:
        insts = [i for i in insts if i["sym"] in only]
    sec_days = days_back(getattr(a, "sec_days", 5) or 5)
    trd_days = set(days_back(getattr(a, "trd_days", 2) or 2))
    workers = max(1, getattr(a, "workers", 3) or 3)

    def run_crypto(job):
        inst, day = job
        try:
            rows = binance_1s_day(inst, day)
            if rows: save_kind(inst["sym"], day, "1s", rows)
            trades = binance_aggtrades(inst, day)
            extra = process_trades(inst, day, trades, want_trd=(day in trd_days), want_1s_from_trades=not rows)
            return f"ok   {inst['sym']} {day} 1s:{len(rows)} {extra}"
        except Exception as e:
            return f"FAIL {inst['sym']} {day} {e}"

    def run_duka(job):
        inst, day = job
        try:
            trades = duka_ticks_day(inst, day)
            if not trades:
                # fall back to approximate 1s from 1m if we have it
                p = path_for(inst["sym"], day)
                if os.path.exists(p):
                    rows = load(inst["sym"], day)
                    save_kind(inst["sym"], day, "1s", simulate_1s_from_1m(rows))
                    # mark approx by writing a sidecar? index secApprox covers symbols without real ticks
                    return f"ok   {inst['sym']} {day} 1s-approx:{len(rows)*60} (no ticks)"
                return f"ok   {inst['sym']} {day} no ticks"
            extra = process_trades(inst, day, trades, want_trd=(day in trd_days), want_1s_from_trades=True)
            return f"ok   {inst['sym']} {day} ticks:{len(trades)} {extra}"
        except Exception as e:
            return f"FAIL {inst['sym']} {day} {e}"

    crypto_jobs = [(i, day) for i in insts if i["source"] == "binance" for day in sec_days]
    duka_days = days_back(min(3, getattr(a, "sec_days", 5) or 5))
    duka_jobs = [(i, day) for i in insts if i["source"] == "dukascopy" and i["sym"] in DUKA_TICK_SYMS
                 for day in duka_days if dt.date.fromisoformat(day).weekday() != 5]

    print(f"{len(crypto_jobs)} crypto 1s/tick days, {len(duka_jobs)} dukascopy tick days", flush=True)
    with cf.ThreadPoolExecutor(workers) as ex:
        for r in ex.map(run_crypto, crypto_jobs):
            print(r, flush=True)
    with cf.ThreadPoolExecutor(max(1, min(workers, 2))) as ex:
        for r in ex.map(run_duka, duka_jobs):
            print(r, flush=True)

    # Yahoo + remaining dukascopy: approximate 1s from 1-minute bars only
    approx_insts = [i for i in insts if i["source"] == "yahoo" or (i["source"] == "dukascopy" and i["sym"] not in DUKA_TICK_SYMS)]
    for inst in approx_insts:
        n = 0
        for day in days_back(min(5, getattr(a, "sec_days", 5) or 5)):
            if not os.path.exists(path_for(inst["sym"], day)): continue
            if os.path.exists(path_kind(inst["sym"], day, "1s")): continue
            rows = load(inst["sym"], day)
            if not rows: continue
            save_kind(inst["sym"], day, "1s", simulate_1s_from_1m(rows))
            n += 1
        if n: print(f"ok   {inst['sym']} 1s-approx {n} days", flush=True)

    # prune stale high-res files
    kinds = ["1s", "trd"] + [k for k,_ in TICK_PRESETS] + [k for k,_ in RANGE_PRESETS]
    pruned = 0
    for inst in insts:
        for kind in kinds:
            keep = getattr(a, "trd_days", 2) if kind == "trd" else getattr(a, "sec_days", 5)
            pruned += prune_kind(inst["sym"], kind, keep or 5)
    if pruned: print(f"pruned {pruned} old high-res files", flush=True)


if __name__ == '__main__':
    main()
    print(f"index.json: {sum(len(i['days']) for i in build_index())} instrument-days", flush=True)
