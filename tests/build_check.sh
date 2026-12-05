#!/usr/bin/env bash
# Rebuild and fail if the committed docs shell (index.html, ui/, sw.js, CNAME) does not match.
cd "$(dirname "$0")/.."
npm run build
dirty=$(git status --porcelain -- docs/index.html docs/ui docs/sw.js docs/CNAME)
if [ -n "$dirty" ]; then
  echo "committed build is stale:"
  echo "$dirty"
  echo "Run npm run build and commit docs/index.html, docs/ui, docs/sw.js and docs/CNAME before pushing."
  exit 1
fi
echo "build matches docs/index.html, docs/ui, docs/sw.js and docs/CNAME"
