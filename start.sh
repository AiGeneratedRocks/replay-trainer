#!/usr/bin/env bash
# One command: ./start.sh   (needs python3; no pip installs)
cd "$(dirname "$0")"
PORT="${PORT:-8777}"
if [ -z "$(ls docs/data 2>/dev/null)" ]; then echo "No cached data yet - downloading (takes a while)..."; python3 fetch.py --days 60; fi
export PORT
( sleep 1; (command -v open >/dev/null && open "http://localhost:$PORT") || (command -v xdg-open >/dev/null && xdg-open "http://localhost:$PORT") ) >/dev/null 2>&1 &
exec python3 server.py
