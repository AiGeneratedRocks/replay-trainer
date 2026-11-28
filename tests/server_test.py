"""API sanity test against a running server:  python3 tests/server_test.py [http://localhost:8777]"""
import json, sys, urllib.request
base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8777"
get = lambda p: json.load(urllib.request.urlopen(base + p, timeout=30))
insts = get("/api/instruments"); bad = 0
for i in insts:
    days = i["days"]
    if not days: print("NO DATA", i["sym"]); bad += 1; continue
    import datetime as dt
    wk = [x for x in days if dt.date.fromisoformat(x).weekday() in (1, 2, 3)]
    d = wk[len(wk)//2]
    t0 = int(dt.datetime.fromisoformat(d).replace(tzinfo=dt.timezone.utc).timestamp())
    rows = get(f"/api/bars?sym={i['sym']}&from={t0}&to={t0+86400}")
    ok = len(rows) > 100 and all(r[2] >= max(r[1], r[4]) - 1e-9 and r[3] <= min(r[1], r[4]) + 1e-9 for r in rows) and rows == sorted(rows)
    prior = get(f"/api/bars?sym={i['sym']}&before={t0}&limit=500")
    ok = ok and all(r[0] < t0 for r in prior)
    print(f"{'ok ' if ok else 'BAD'} {i['sym']:15} {i['market']:8} {i['source']:10} days={len(days):3} sample={d} bars={len(rows)} first={rows[0][1:5] if rows else None}")
    bad += not ok
sys.exit(1 if bad else 0)
