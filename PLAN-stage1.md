# Stage 1: multi-year data, fees and prop presets, feedback, recap card

Checked 2026-12-03. Plain JS, no build step. `ONLINE_MODE` stays `false`, and the static GitHub Pages app works as before.

## 1. Multi-year data pipeline and static chunks

- **Same chunk format as before.** One gzipped JSON file per UTC day: `<SYM>/<YYYY-MM-DD>.json.gz` (compact v2 rows). `index.json` is still the app's day list. The new `manifest.json` adds, per symbol: first/last day, day ranges (weekends merged), years and bytes. Per market it adds years and bytes. The pipeline writes it on every run.
- **Where the data lives.** `docs/data-config.js` sets `DATA_BASE_URL`. Empty means the bundled `docs/data/`. Set it to an R2 (or any static bucket) URL ending in `/` to read the bigger archive from there. `?data=<url>` overrides it for one visit. If the bucket can't be reached, the app falls back to the bundled data. The service worker also caches bucket day files, so they work offline.
- **Binance 5 years.** `fetch.py --years 5`. Whole past months come from one monthly kline zip each on data.binance.vision (about 30x fewer requests). The current month uses daily zips. Runs are resumable because finished day files are skipped.
- **Dukascopy 5 years.** Same flag, using daily 1m `.bi5` files (Saturdays skipped).
- **Batches.** `--since YYYY-MM-DD --until YYYY-MM-DD` sets a window. `--out DIR` (or `RT_DATA_DIR`) writes outside git. `tools/backfill.sh` runs 5 years in yearly batches into `../rt-archive`, newest first, and can be re-run any time.
- **Futures.** `import_futures.py SYM file.csv|.parquet [--tz America/Chicago] [--out DIR] [--overwrite]` imports any 1m continuous backfill. It finds columns by name, accepts unix, ISO or date+time text, converts the time zone, splits into UTC days and keeps existing days unless `--overwrite`. Parquet needs pandas and pyarrow; CSV needs nothing. The Yahoo daily Action still adds the last ~30 days.
- **Proxy (optional, off by default).** `instruments.json` maps ES→US500 CFD, NQ→US Tech 100, CL→WTI and GC→gold. The start modal checkbox "Fill older futures days from the CFD" lets ES/NQ/CL/GC sessions play older days from the CFD prices. Those sessions keep the futures contract size, and the session label and a toast say "CFD proxy".
- **History depth in the session setup.** You pick a From/To year, and the modal lists years available per instrument and per market. Random sessions only draw days in that range. Only years are shown; the exact date stays hidden until the session ends.
- **Daily Action unchanged.** It still runs `fetch.py --days 10` into `docs/data`. I could not edit the workflow file because the token has no `workflow` scope.

### Size estimate (measured from the files on disk; `python3 fetch.py --estimate --years 5`)

| What, 5 years | Size | Files |
| --- | --- | --- |
| 1-minute, 30 symbols (crypto 106 MB, FX/metals 120 MB, index/commodity/futures 142 MB) | **~370 MB** | ~48,500 |
| Seconds + tick/range bars (1s, 10/100/1000T, 10/100/1000R): crypto ~0.15-2.6 MB/day/symbol, FX ticks 0.2-1.6 MB/day | **~15 GB** | ~200k |
| Raw trades for 1T/1R (ETH ~1.7 MB/day, BTC over the 2.2 MB cap) | **+20-25 GB** | |

The repo's `docs/data` is 158 MB today (2y crypto, 1y FX/CFD, 5 days of hi-res).

### Storage options

1. **Keep the repo as is** (2y/1y in git, ~160 MB) and put the 5-year 1m archive in **Cloudflare R2**. At ~0.4 GB it fits the free tier (10 GB-month storage, 1M writes, 10M reads a month, free egress). That costs $0. Steps: `tools/backfill.sh`, then `tools/r2_sync.sh` (needs your R2 keys in env), make the bucket public with a CORS GET rule, then set `DATA_BASE_URL`.
2. **Hi-res for 5 years** (~15 GB) also on R2. That is ~5 GB over the free tier, about $0.08/month at $0.015/GB-month. With raw trades (~40 GB) it is about $0.45/month. **This costs money, so it needs Caleb's OK.**
3. **Not recommended:** 5y 1m in git. It would fit the 1 GB Pages limit today, but it bloats every clone and the repo grows forever. Hi-res can't go in git at all. Cloudflare Pages caps a site at 20k files, so it can't hold the archive either.
4. **Time.** Dukascopy is the slow part (~6 s per day-file per worker from here). A full 5-year FX/CFD backfill is about 30k requests, roughly 1-2 days with 4 workers. Binance 5y takes minutes using the monthly zips.

## 2. Commission, funding and prop presets

- **Commission** per market (crypto, forex, futures, CFD). Each is either **% of notional per side** or **fixed $ per contract/lot per side** (Chart settings → Replay tab).
- **Overnight funding (crypto).** A toggle, a rate, an interval in hours, and a mode: perp (longs pay, shorts receive) or swap fee (both sides pay). It accrues at each boundary crossed while a position is open, is split pro rata on partial closes, and counts in unrealized P&L.
- **Spread cost.** The half-spread at entry and the half-spread at exit are stored per trade.
- **Gross vs net.** Every closed trade stores `grossMid` (before spread), `spread`, `comm`, `funding` and `pnl` (net). The session summary, journal trade view and analytics show Gross → Spread → Commission → Funding/swap → Net.
- **Prop presets** (`docs/prop.js`). Each preset defines the drawdown type (static, end-of-day trailing or intraday trailing), the daily loss rule ($ or % of the day start, measured on balance or equity, at the firm's reset hour), the profit target, an optional consistency rule ("best day ≤ x% of profit" or "a day counts at most x% of the target"), minimum days, and the firm's own fees.

| Preset | Target | Max drawdown | Daily loss | Consistency / min days | Fees | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Tradeify Select 50K (futures) | $3,000 | $2,000 end-of-day trailing (never locks in eval, enforced in real time) | none | best day ≤ 40% of profit, 3 days | your futures $/contract setting | [help.tradeify.co Select Evaluation](https://help.tradeify.co/en/articles/12853921-select-evaluation-accounts) (25K $1.5k/$1k, 100K $6k/$3k, 150K $9k/$4.5k) |
| Tradeify 247 1-Step 50K (crypto) | 12% ($6,000) | 6% static ($3,000) | 3% of size from the 22:00 UTC balance | none | 0.033%/day swap at 22:00 UTC | [help.tradeify247.co 1-Step guide](https://help.tradeify247.co/en/articles/13744939-1-step-evaluations-guide). **New purchases are closed.** |
| HyroTrader One-Step 50K | 10% ($5,000) | 8% static ($4,000) | 4% of initial below 00:00 UTC equity | a day counts ≤ 40% of target, 3 days | your crypto setting | [hyrotrader.com/trading-rules](https://www.hyrotrader.com/trading-rules/) (bought from Nov 5, 2026) |
| Breakout 1-Step Classic 50K | $5,000 | $3,000 static | 3% of balance at 00:30 UTC | none | 0.04%/side crypto, 0.033%/day swap | [breakoutprop.com/program-rules](https://www.breakoutprop.com/program-rules/) (rules updated Oct 29, 2026). Fee and swap from [proptested.com](https://proptested.com/firms/breakout/rules), checked Dec 2, 2026 |
| Custom | target %, daily %, max DD %, DD type, consistency % | | | | | |

Sizes: Tradeify uses its per-size table. Tradeify 247, HyroTrader and Breakout scale by %.

Not modelled: Tradeify's funded-stage lock at start + $100, payouts, contract limits, Hyro's low-cap exposure rule and per-trade loss caps (Hyro Instant only).

## 3. Beta feedback / bug reporter

A small "Report bug / feedback" button sits bottom-left (top-right on phones). It opens a modal with a category (Bug, Data Issue, Feature Request, UX Friction), a message and an optional 1-5 star rating.

Each report automatically includes:
- the app version and UI state
- the symbol and timeframe
- a **hashed** session id (the real id contains the start time, so it would reveal the date)
- viewport, DPR, mobile flag and user agent
- the last 20 console errors (caught from `error`, `unhandledrejection` and `console.error`)

Where it goes is set by `RT_FEEDBACK.FEEDBACK_WEBHOOK_URL` in `docs/data-config.js`:
- a Discord webhook gets an embed;
- `https://api.telegram.org/bot<TOKEN>/sendMessage` plus `TELEGRAM_CHAT_ID` gets a sendMessage call;
- any other URL gets the raw JSON;
- an empty URL, or a failed post, downloads the JSON instead.

No real webhook or bot is set up. Anything in that file is public, so use a throwaway webhook.

## 4. Recap card (9:16)

After a session ends (when the date is revealed), the summary gets an **Export Recap Card (9:16)** button. It downloads a 1080×1920 dark PNG drawn on a canvas. The card shows the symbol, name, revealed date, net P&L, total R, an equity sparkline, win rate, profit factor, max drawdown, trades, gross vs costs, and small replaytrainer.app branding.

## Tests

- `node --test tests/*.test.js`: unit tests, including `fees_prop.test.js` (fees, funding, spread, gross/net, the four firms' rules) and `feedback.test.js`.
- `python3 tests/import_futures_test.py`: importer.
- `python3 tests/server_test.py --files-only`: data files.
- `NODE_PATH=… URL=http://localhost:8777 [BUCKET=http://host/archive/] node tests/stage1_e2e.js`: the UI end to end on desktop 1440x900 and phone 412x915, with cloud sync forced off. Screenshots are `screenshots/stage1-*.png`.
