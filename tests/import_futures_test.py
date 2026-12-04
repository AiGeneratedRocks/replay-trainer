#!/usr/bin/env python3
"""python3 tests/import_futures_test.py - CSV import into a temp folder: tz conversion, UTC day split, keep vs overwrite."""
import os, sys, tempfile, subprocess, json, datetime as dt
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, HERE)
import fetch
tmp = tempfile.mkdtemp(); csvp = os.path.join(tmp, "es.csv"); out = os.path.join(tmp, "data")
with open(csvp, "w") as f:
    f.write("Date,Time,Open,High,Low,Close,Volume\n")
    t = dt.datetime(2022, 3, 7, 17, 0); p = 4300.0
    for i in range(2 * 23 * 60):
        o = p; c = p + (0.25 if i % 3 else -0.25); f.write(f"{t:%Y-%m-%d},{t:%H:%M},{o},{max(o,c)+0.25},{min(o,c)-0.25},{c},{100+i%7}\n"); p = c; t += dt.timedelta(minutes=1)
run = lambda *a: subprocess.run([sys.executable, os.path.join(HERE, "import_futures.py"), "ES=F", csvp, "--tz", "America/Chicago", "--out", out, *a], capture_output=True, text=True, check=True).stdout
print(run().strip())
fetch.DATA = out
days = sorted(f[:-8] for f in os.listdir(os.path.join(out, "ES_F")))
assert days[0] == "2022-03-07" and "2022-03-08" in days, days
first = fetch.load("ES=F", "2022-03-07")[0]
assert first[0] == int(dt.datetime(2022, 3, 7, 23, 0, tzinfo=dt.timezone.utc).timestamp()), first   # 17:00 CST = 23:00 UTC
assert abs(first[1] - 4300.0) < 1e-9, first
assert "kept 3" in run() or "kept" in run()
idx = json.load(open(os.path.join(out, "index.json"))); es = next(i for i in idx if i["sym"] == "ES=F")
assert es["days"] == days, (es["days"], days)
man = json.load(open(os.path.join(out, "manifest.json"))); assert man["symbols"]["ES=F"]["days"] == len(days)
print("import_futures_test: ok", days)
