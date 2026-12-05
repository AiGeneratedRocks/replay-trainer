#!/usr/bin/env bash
# Run every browser e2e suite against a local server with cloud sync OFF (Caleb's Turso profile is never touched).
#   tests/run_e2e.sh                 # all suites
#   tests/run_e2e.sh tv5_e2e e2e     # some
# Needs playwright (NODE_PATH or a local node_modules). Logs: /tmp/rt-e2e/<suite>.log, shots: $SHOTS (default /tmp/rt-e2e/shots).
cd "$(dirname "$0")/.."
PORT="${PORT:-18820}"; OUT=/tmp/rt-e2e; mkdir -p "$OUT"
export NODE_PATH="${NODE_PATH:-/workspace/pwtest/node_modules}" SHOTS="${SHOTS:-$OUT/shots}" URL="http://localhost:$PORT" START_SESSION=1
RT_NO_SYNC=1 PORT=$PORT python3 server.py > "$OUT/server.log" 2>&1 & SRV=$!
MOCK_PORT=$((PORT + 1)); python3 tests/mock_turso.py $MOCK_PORT e2e-mock-token > "$OUT/mock_turso.log" 2>&1 & MOCK=$!   # local stand-in for Turso, sync_e2e only
REAL_PORT=$((PORT + 2)); PORT=$REAL_PORT python3 server.py > "$OUT/server_real.log" 2>&1 & REAL=$!   # real config.js, cloud_optin_e2e only (it aborts every cloud request)
trap 'kill $SRV $MOCK $REAL 2>/dev/null' EXIT
for i in $(seq 50); do curl -s "$URL/config.js" | grep -q "token: ''" && break; sleep 0.2; done
curl -s "$URL/config.js" | grep -q "token: ''" || { echo "server did not start in no-sync mode"; exit 2; }
SUITES=("$@"); [ ${#SUITES[@]} -eq 0 ] && SUITES=(e2e mobile v3 v3_mobile tv_e2e tv2_e2e tv3_e2e tv3_ticket_e2e tv4_e2e tv5_e2e live_e2e stage1_e2e blind_e2e offline_e2e sync_e2e ticket_early_e2e game_e2e panel_e2e indicators_e2e cloud_optin_e2e xss_e2e margin_e2e)
fail=0
for t in "${SUITES[@]}"; do
  extra=(); [ "$t" = sync_e2e ] && extra=(env CLOUD_URL="http://localhost:$MOCK_PORT" CLOUD_TOKEN=e2e-mock-token)
  [ "$t" = cloud_optin_e2e ] && extra=(env URL="http://localhost:$REAL_PORT/")
  start=$(date +%s); timeout 600 "${extra[@]}" node "tests/$t.js" > "$OUT/$t.log" 2>&1; rc=$?
  printf '%-16s %s  %3ss  %s\n' "$t" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "$(( $(date +%s) - start ))" "$( [ $rc = 0 ] || grep -m1 -E 'Error|FAIL' "$OUT/$t.log" | cut -c1-140)"
  [ $rc = 0 ] || fail=1
done
exit $fail
