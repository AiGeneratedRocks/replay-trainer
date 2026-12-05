# Replay Trainer on Cloudflare Workers

Worker: `replay-trainer` (account d8d6bdcd0f32c2e4dbc7494100a2e640), URL https://replay-trainer.steadwellsupply.workers.dev
Code: `worker/index.js`, `wrangler.jsonc`, static files from `docs/` (see `docs/.assetsignore`).
`/data/*` is proxied to R2 (data.steadwellsupply.com); `/config.js` is generated from Worker vars `TURSO_URL` (set) and secret `TURSO_TOKEN` (NOT set yet).

## Deploy (with wrangler, once logged in)
    npm run build && npx wrangler deploy
    npx wrangler secret put TURSO_TOKEN     # needed for Caleb's device sync; without it every device is local-only
(Deploys so far were done through the Cloudflare API with the same assets and script.)

## Cut over steadwellsupply.com (NOT done)
Do first: `wrangler secret put TURSO_TOKEN` (ideally a ROTATED token, the old one is public in git history).
1. DNS: delete the four apex `A` records (185.199.108-111.153) and `www CNAME aigeneratedrocks.github.io`. Leave MX, TXT, Shopify mailer CNAMEs and `data` alone.
2. Workers & Pages > replay-trainer > Settings > Domains & Routes > add custom domains `steadwellsupply.com` and `www.steadwellsupply.com` (Cloudflare creates the proxied DNS records). The Worker 301s www to the apex.
3. Verify: `curl -s https://steadwellsupply.com/api/health` shows the build, and `curl -sI https://steadwellsupply.com/` has `content-security-policy` and no `x-github-request-id`.

## Rollback to GitHub Pages (Pages stays enabled, docs/CNAME untouched)
1. Remove the custom domains `steadwellsupply.com` and `www` from the Worker.
2. DNS-only records: `A @` 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153; `AAAA @` 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153; `CNAME www` aigeneratedrocks.github.io.
3. GitHub repo > Settings > Pages: custom domain steadwellsupply.com, Enforce HTTPS.
4. Check: `curl -sI https://steadwellsupply.com/` shows `x-github-request-id`. (The cert may take a few minutes.)
