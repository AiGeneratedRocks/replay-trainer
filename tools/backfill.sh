#!/usr/bin/env bash
# Resumable multi-year backfill into an archive folder OUTSIDE git (default ../rt-archive), one year per batch, newest first.
#   tools/backfill.sh                 # 5 years, all Binance + Dukascopy symbols
#   YEARS=3 ONLY=BTCUSDT,EURUSD tools/backfill.sh
#   OUT=/mnt/big/rt tools/backfill.sh
# Re-run it any time: finished day files are skipped. Then: tools/r2_sync.sh to publish, and set DATA_BASE_URL in docs/data-config.js.
set -euo pipefail
cd "$(dirname "$0")/.."
YEARS="${YEARS:-5}"; OUT="${OUT:-../rt-archive}"; ONLY="${ONLY:-}"; WORKERS="${WORKERS:-4}"
mkdir -p "$OUT"
# seed the archive with what the repo already has (cheap, local copy)
[ -f "$OUT/index.json" ] || cp -r docs/data/. "$OUT/"
python3 fetch.py --estimate --years "$YEARS" --out "$OUT" | tail -4
this=$(date -u +%Y)
for ((y = this; y >= this - YEARS; y--)); do
  echo "== $y =="
  python3 fetch.py --out "$OUT" --years "$YEARS" --since "$y-01-01" --until "$y-12-31" --skip-ticks --workers "$WORKERS" ${ONLY:+--only "$ONLY"} | grep -v '^ok ' || true
done
du -sh "$OUT"
