#!/usr/bin/env python3
"""Parallel + resumable crypto 1s/tick/range/trade backfill (multiprocess; fetch.py's --ticks-only is thread-bound and re-downloads existing days).
  python3 tools/fetch_par.py --out ~/rt-archive --syms DOGEUSDT,BNBUSDT --days 1830 --procs 8
A day counts as done when its 1000R file exists (process_trades writes it last before the optional trd file). Re-run to resume."""
import argparse, os, sys, time, multiprocessing as mp, json
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import fetch

_I = {}
def _inst():
    if not _I: _I.update({i["sym"]: i for i in json.load(open(os.path.join(fetch.HERE, "instruments.json")))})
    return _I

def init(data):
    import urllib.parse; fetch.urllib.parse = urllib.parse
    fetch.DATA = data

def work(job):
    sym, day, want_trd = job
    if os.path.exists(fetch.path_kind(sym, day, "1000R")) and os.path.exists(fetch.path_kind(sym, day, "1s")): return f"skip {sym} {day}"
    inst = _inst()[sym]
    t = time.time()
    try:
        rows = fetch.binance_1s_day(inst, day)
        if rows: fetch.save_kind(sym, day, "1s", rows)
        trades = fetch.binance_aggtrades(inst, day)
        extra = fetch.process_trades(inst, day, trades, want_trd=want_trd, want_1s_from_trades=not rows)
        return f"ok   {sym} {day} 1s:{len(rows)} {extra} {time.time()-t:.1f}s"
    except Exception as e:
        return f"FAIL {sym} {day} {e}"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True); ap.add_argument("--syms", required=True)
    ap.add_argument("--days", type=int, default=1830); ap.add_argument("--procs", type=int, default=8)
    ap.add_argument("--limit", type=int, default=0, help="stop after N jobs (benchmark)")
    a = ap.parse_args()
    import urllib.parse; fetch.urllib.parse = urllib.parse
    fetch.DATA = os.path.abspath(a.out); os.makedirs(fetch.DATA, exist_ok=True)
    days = fetch.days_back(a.days)[::-1]   # newest first
    jobs = []
    for spec in a.syms.split(","):            # SYM or SYM:since:until  (inclusive YYYY-MM-DD, either may be empty)
        s, since, until = (spec.split(":") + ["", ""])[:3]
        for d in days:
            if (since and d < since) or (until and d > until): continue
            if os.path.exists(fetch.path_kind(s, d, "1000R")) and os.path.exists(fetch.path_kind(s, d, "1s")): continue
            jobs.append((s, d, True))
    if a.limit: jobs = jobs[:a.limit]
    print(f"{len(jobs)} day-jobs, {a.procs} procs", flush=True)
    t0 = time.time(); n = 0; fails = 0
    with mp.Pool(a.procs, initializer=init, initargs=(fetch.DATA,)) as p:
        for r in p.imap_unordered(work, jobs):
            n += 1
            if r.startswith("FAIL"): fails += 1; print(r, flush=True)
            if n % 25 == 0 or n == len(jobs):
                el = time.time() - t0
                print(f"progress {n}/{len(jobs)} fails={fails} {n/el*60:.1f} days/min eta {(len(jobs)-n)/(n/el)/60:.0f} min | {r}", flush=True)
    print("DONE", flush=True)
if __name__ == "__main__": main()
