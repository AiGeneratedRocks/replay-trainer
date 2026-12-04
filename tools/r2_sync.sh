#!/usr/bin/env bash
# Publish an archive folder to a Cloudflare R2 bucket (S3 API). Nothing here runs by itself; it needs your own keys in the env:
#   R2_ACCOUNT_ID, R2_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY  (an R2 API token with Object Read & Write on that bucket)
#   tools/r2_sync.sh ../rt-archive
# Then make the bucket public (r2.dev or a custom domain), add a CORS rule allowing GET from your site, and put the URL in
# docs/data-config.js -> DATA_BASE_URL. Free tier: 10 GB-month storage, 1M writes, 10M reads, free egress.
set -euo pipefail
SRC="${1:-../rt-archive}"
: "${R2_ACCOUNT_ID:?set R2_ACCOUNT_ID}" "${R2_BUCKET:?set R2_BUCKET}"
command -v aws >/dev/null || { echo "needs the aws CLI (pip install awscli)"; exit 1; }
aws s3 sync "$SRC" "s3://$R2_BUCKET/" --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" \
  --exclude "*" --include "*.json.gz" --include "index.json" --include "manifest.json" --include "events/*" \
  --content-type application/gzip --size-only
# index/manifest must not be served as gzip
for f in index.json manifest.json; do
  aws s3 cp "$SRC/$f" "s3://$R2_BUCKET/$f" --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" --content-type application/json --cache-control "max-age=300"
done
