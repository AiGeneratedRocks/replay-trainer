"""Static-site data sanity test against a running server or the live site, or straight from docs/ on disk:
   python3 tests/server_test.py [http://localhost:8777/]
   python3 tests/server_test.py --files-only        (used by the daily GitHub Action)"""
import gzip, json, os, sys, urllib.request, datetime as dt
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = "--files-only" in sys.argv
base = (sys.argv[1] if len(sys.argv) > 1 and not FILES else "http://localhost:8777/").rstrip("/") + "/"
def get(p):
    if FILES: b = open(os.path.join(HERE, "docs", p), "rb").read()
    else: b = urllib.request.urlopen(urllib.request.Request(base + p, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read()
    return gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b
def unpack(o):
    if isinstance(o, list): return o
    S, V, t, pc, out = 10 ** o["p"], 10 ** o["vp"], o["t0"], o["c0"], []
    for k, (d, do, dh, dl, dc, v) in enumerate(o["r"]):
        if k: t += d
        O = pc + do; C = O + dc; H = max(O, C) + dh; L = min(O, C) - dl; pc = C
        out.append([t, O / S, H / S, L / S, C / S, v / V])
    return out
insts = json.loads(get("data/index.json")); bad = 0
for i in insts:
    days = i["days"]
    if not days: print("NO DATA", i["sym"]); bad += 1; continue
    wk = [x for x in days if dt.date.fromisoformat(x).weekday() in (1, 2, 3)]; d = wk[len(wk)//2]
    rows = unpack(json.loads(get(f"data/{i['file']}/{d}.json.gz")))
    ok = len(rows) > 100 and all(r[2] >= max(r[1], r[4]) - 1e-9 and r[3] <= min(r[1], r[4]) + 1e-9 for r in rows) and rows == sorted(rows)
    print(f"{'ok ' if ok else 'BAD'} {i['sym']:15} {i['market']:8} {i['source']:10} days={len(days):3} {days[0]}..{days[-1]} sample={d} bars={len(rows)} first={rows[0][1:5]}")
    bad += not ok
sys.exit(1 if bad else 0)
