#!/usr/bin/env bash
# Rebuild and fail if the committed docs shell (index.html + ui/) does not match.
cd "$(dirname "$0")/.."
npm run build
dirty=$(git status --porcelain -- docs/index.html docs/ui)
if [ -n "$dirty" ]; then
  echo "committed build is stale:"
  echo "$dirty"
  exit 1
fi
echo "build matches docs/index.html and docs/ui"
