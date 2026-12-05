#!/usr/bin/env bash
# Resumable multi-year backfill into an archive folder OUTSIDE git (default ../rt-archive), one year per batch, newest first.
#   tools/backfill.sh                 # 5 years, all Binance + Dukascopy symbols
#   YEARS=3 ONLY=BTCUSDT,EURUSD tools/backfill.sh
#   OUT=/mnt/big/rt tools/backfill.sh
# Re-run it any time: finished 1-minute day files are skipped; crypto 1s/tick/range/trade days are skipped
# when 1s + 1000R already exist (tools/fetch_par.py). Then: tools/r2_sync.sh to publish (index.json last).
# The live site reads https://data.steadwellsupply.com/ via DATA_BASE_URL in docs/data-config.js.
set -euo pipefail
cd "$(dirname "$0")/.."
YEARS="${YEARS:-5}"; OUT="${OUT:-../rt-archive}"; ONLY="${ONLY:-}"; WORKERS="${WORKERS:-4}"; PROCS="${PROCS:-8}"
mkdir -p "$OUT"
# seed the archive with what the repo already has (cheap, local copy)
[ -f "$OUT/index.json" ] || cp -r docs/data/. "$OUT/"
python3 fetch.py --estimate --years "$YEARS" --out "$OUT" | tail -4
this=$(date -u +%Y)
for ((y = this; y >= this - YEARS; y--)); do
  echo "== $y =="
  python3 fetch.py --out "$OUT" --years "$YEARS" --since "$y-01-01" --until "$y-12-31" --skip-ticks --workers "$WORKERS" ${ONLY:+--only "$ONLY"} | grep -v '^ok ' || true
done
# fetch.py --ticks-only ignores --since/--until and re-downloads days already on disk, so a year loop
# would redo the whole high-res history. fetch_par.py is multiprocess and skips complete days.
CRYPTO="BTCUSDT,ETHUSDT,SOLUSDT,XRPUSDT,DOGEUSDT,BNBUSDT"
if [ -n "$ONLY" ]; then
  SYMS=$(python3 -c "want=set('${ONLY}'.split(',')); print(','.join(s for s in '${CRYPTO}'.split(',') if s in want))")
else
  SYMS="$CRYPTO"
fi
if [ -n "$SYMS" ]; then
  echo "== high-res crypto (1s/ticks/ranges/trades) =="
  python3 tools/fetch_par.py --out "$OUT" --syms "$SYMS" --days "$((YEARS * 365))" --procs "$PROCS"
fi
du -sh "$OUT"
