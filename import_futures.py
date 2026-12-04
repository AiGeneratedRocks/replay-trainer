#!/usr/bin/env python3
"""Import a 1-minute continuous-futures backfill (CSV or Parquet) into the same day files fetch.py writes.

  python3 import_futures.py ES=F es_1m.csv                      # into docs/data (small files only!)
  python3 import_futures.py ES=F es_1m.parquet --out /data/rt  # into an archive folder for R2
  python3 import_futures.py NQ=F nq.csv --tz America/Chicago --overwrite

Columns are found by name (case-insensitive): time|timestamp|datetime|date(+time), open, high, low, close, volume.
Times may be unix seconds/ms, ISO text, or "YYYY-MM-DD HH:MM[:SS]" in --tz (default UTC).
Existing day files are kept unless --overwrite; Yahoo's last ~30 days keep coming from the daily Action.
Parquet needs pandas + pyarrow (pip install pandas pyarrow); CSV needs nothing extra.
"""
import argparse, csv, datetime as dt, gzip, io, json, os, sys
import fetch

def parse_time(v, tz):
    v = str(v).strip()
    if v.replace(".", "", 1).isdigit():
        t = float(v)
        while t > 1e11: t /= 1000
        return int(t)
    v = v.replace("T", " ").replace("Z", "+00:00")
    for f in ("%Y-%m-%d %H:%M:%S%z", "%Y-%m-%d %H:%M%z", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y%m%d %H%M%S", "%m/%d/%Y %H:%M", "%d.%m.%Y %H:%M:%S.%f", "%Y-%m-%d %H:%M:%S.%f"):
        try:
            d = dt.datetime.strptime(v, f)
            if d.tzinfo is None:
                from zoneinfo import ZoneInfo
                d = d.replace(tzinfo=ZoneInfo(tz))
            return int(d.timestamp())
        except ValueError:
            continue
    raise ValueError(f"unrecognised time: {v!r}")

def rows_from_table(header, records, tz):
    h = [c.strip().lower() for c in header]
    def col(*names):
        for n in names:
            if n in h: return h.index(n)
        return None
    idate = col("date", "day")
    it = col("timestamp", "datetime", "ts", "date_time", "gmt time", "local time") or (col("time") if idate is None else None)
    itime = col("time", "time_of_day", "hour") if it is None and idate is not None else None
    io_, ih, il, ic, iv = col("open", "o"), col("high", "h"), col("low", "l"), col("close", "c", "last"), col("volume", "vol", "v")
    if None in (io_, ih, il, ic) or (it is None and idate is None):
        raise SystemExit(f"need time/open/high/low/close columns, got {header}")
    out = []
    for r in records:
        if not r: continue
        tv = r[it] if it is not None else (f"{r[idate]} {r[itime]}" if itime is not None else r[idate])
        try:
            t = parse_time(tv, tz)
            o, hi, lo, c = (float(r[i]) for i in (io_, ih, il, ic))
        except (ValueError, IndexError):
            continue
        v = float(r[iv]) if iv is not None and r[iv] not in ("", None) else 0.0
        out.append([t - t % 60, o, hi, lo, c, v])
    return out

def load_file(path, tz):
    if path.lower().endswith((".parquet", ".pq")):
        try:
            import pandas as pd
        except ImportError:
            raise SystemExit("Parquet needs pandas + pyarrow: pip install pandas pyarrow (or export to CSV)")
        df = pd.read_parquet(path)
        if df.index.name and df.index.name.lower() in ("time", "timestamp", "datetime", "ts"): df = df.reset_index()
        for c in df.columns:
            if str(df[c].dtype).startswith("datetime64"):
                s = df[c]
                if s.dt.tz is None: s = s.dt.tz_localize(tz)
                df[c] = s.dt.tz_convert("UTC").astype("int64") // 10**9
        return rows_from_table([str(c) for c in df.columns], df.astype(object).values.tolist(), tz)
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", newline="") as f:
        sample = f.read(4096); f.seek(0)
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t") if sample else csv.excel
        rd = csv.reader(f, dialect); header = next(rd)
        return rows_from_table(header, rd, tz)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("sym", help="instrument symbol from instruments.json, e.g. ES=F")
    ap.add_argument("file")
    ap.add_argument("--tz", default="UTC", help="time zone of naive timestamps (e.g. America/Chicago)")
    ap.add_argument("--out", default="", help="data folder (default docs/data)")
    ap.add_argument("--overwrite", action="store_true")
    a = ap.parse_args()
    if a.out: fetch.DATA = os.path.abspath(a.out); os.makedirs(fetch.DATA, exist_ok=True)
    insts = {i["sym"]: i for i in json.load(open(os.path.join(fetch.HERE, "instruments.json")))}
    if a.sym not in insts: raise SystemExit(f"{a.sym} is not in instruments.json")
    rows = load_file(a.file, a.tz)
    by = {}
    for r in rows: by.setdefault(dt.datetime.fromtimestamp(r[0], dt.timezone.utc).date().isoformat(), {})[r[0]] = r
    wrote = kept = 0
    for day in sorted(by):
        if os.path.exists(fetch.path_for(a.sym, day)) and not a.overwrite: kept += 1; continue
        m = by[day]; fetch.save(a.sym, day, [m[t] for t in sorted(m)]); wrote += 1
    fetch.build_index()
    span = f"{min(by)} .. {max(by)}" if by else "nothing"
    print(f"{a.sym}: {len(rows)} bars, {len(by)} days ({span}); wrote {wrote}, kept {kept} existing")

if __name__ == "__main__":
    main()
