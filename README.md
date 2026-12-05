# Replay Trainer

Free, self-hosted **real-time market replay** for practising day trading on weekends. It plays a random past
session at real speed (1 real minute = 1 one-minute bar, with the forming candle moving every second),
so you sit through it like a live day. Paper trading, no peeking ahead, no paid services, no API keys.

## Run (macOS / Linux, needs only python3)
```
./start.sh            # starts http://localhost:8777 and opens the browser
PORT=9000 ./start.sh  # other port
```
Everything is a static site in `docs/` (app + cached market data in `docs/data/`, about 15 MB). There is no backend: `server.py` only serves `docs/`, and the same files run on GitHub Pages. To refresh or go deeper:
```
python3 fetch.py                        # last 60 days, all instruments (resumable); rebuilds docs/data/index.json
python3 fetch.py --days 150 --only EURUSD,BTCUSDT
```

## Develop
Page source is `web/` (Vite + React). `docs/` is the site GitHub Pages serves at https://steadwellsupply.com. Legacy scripts, `style.css`, and `docs/data/` stay as plain files; the build writes `docs/index.html`, `docs/ui/`, stamps `docs/sw.js`, and keeps `docs/CNAME`.

```
npm ci
npm run dev      # app at the Vite URL; legacy scripts and data come from docs/
npm run build    # refresh docs/index.html, docs/ui and the service-worker stamp; commit that output
npm run typecheck
tests/build_check.sh   # rebuilds and fails if the committed docs shell is stale
```

Every push to `main` redeploys Pages from the committed `docs/` tree. Run `npm run build` and commit those files or the live site will not change. The app shell uses a network-first service worker, so a new deploy shows on the next normal reload (cached files remain the offline fallback).

## Using it
- **Start screen:** pick Random / Crypto / Forex / Futures and an instrument, set the starting balance, press **Start session**. It picks a random weekday you haven't played (remembered in localStorage). Starts: futures/index 8:30 AM CT, forex London or New York open, crypto a random hour. ~3000 history bars are shown before the start. The top-bar instrument picker (search + market tabs) starts a new session too.
- **Playback bar (bottom of chart):** play/pause, 1x/2x/5x, next-bar, +5m/+15m, **Strict** (locks 1x, disables skip), session progress. Keys: `Space` play/pause, `B` buy, `S` sell, `F` flatten, `→` next bar, `1-4` timeframe (1m/5m/15m/1h), `?` help, `Esc` close.
- **Order ticket:** live bid/ask on big Buy/Sell buttons (simulated spread), Market / Limit / Stop orders, size presets or **risk-based sizing** (risk % or $ from the SL distance), SL/TP as price, pips/points or $, with live risk / reward / R:R.
- **On chart:** entry line with live P&L, **draggable SL / TP / pending-order tags**, entry/exit markers, right-click the chart for limit/stop orders, left toolbar for horizontal lines, trend lines and an eraser.
- **Dock:** Positions (edit SL/TP, Close, Close half), Orders, History, Stats / Journal (notes saved per session).
- **Summary:** equity curve, win rate, avg R, profit factor, max drawdown, best/worst, CSV export. Toasts for fills and SL/TP hits, optional sound.
- **Indicators** (chart toolbar, `I`): EMA/SMA x4 with editable lengths and colours, VWAP (daily reset), Bollinger, RSI and MACD in their own panes, volume, previous-day high/low/close and session high/low lines, Asia/London/NY shading.
- **Drawings** (`H` line, `T` trend, `R` rectangle, `G` fib, `P` long/short position tool with draggable TP/SL and live R:R, `E` eraser) are saved per instrument.
- **Practice modes:** random day, or **Pick a date** (any cached day, start at the usual open, London, New York, Tokyo or a time you type). **Prop-firm challenge:** profit target, daily loss limit and max drawdown in %; breaking a rule closes the position and fails the challenge; hitting the target passes it.
- **Journal + analytics** (`J` last trade, `A` dashboard): tag every trade with setup, emotion and mistakes plus a note; chart screenshots are taken automatically at entry and exit (kept on that device). The dashboard has equity curve, win rate, expectancy, profit factor, avg hold, streaks, drawdown, commission and breakdowns by setup, instrument, emotion, mistake and hour, with filters. History has filters too.
- **Layout and look** (Settings, `L`): one chart or two side by side (1m + a second timeframe), candle colours, grid.
- Dates and times are shown normally. Chart time zone is selectable (default America/Chicago; follows the session market unless you pick one).

P&L maths: `(exit-entry) x size x multiplier` (ES $50/pt, NQ $20, CL $1000, GC $100; forex 1 lot = 100k units, XAU 1 lot = 100 oz; JPY pairs converted to USD at exit; crypto size in coins; index CFDs $1/pt per unit). Buys fill at the ask and longs exit at the bid using a small simulated spread per instrument (`spread` in `instruments.json`). Commissions and spread are optional in Settings (`,`): crypto % per side, forex $ per lot per side, futures $ per contract per side, CFD $ per unit, spread 0.5x-4x.

## Data sources (all free, no keys)
| Market | Source | Depth in the repo |
|---|---|---|
| Crypto BTC ETH SOL XRP DOGE BNB | Binance public data (data.binance.vision daily 1m zips) | 2 years (730 days) |
| Forex EURUSD GBPUSD USDJPY AUDUSD USDCAD USDCHF NZDUSD EURJPY GBPJPY, metals XAU XAG | Dukascopy datafeed (BID 1m candles) | 1 year (~313 trading days) |
| Index/commodity CFDs US500 USTEC US30 GER40 UK100 JPN225, WTI Brent NatGas | Dukascopy datafeed | 1 year (~312 trading days; Brent ~258) |
| Futures ES NQ CL GC | Yahoo Finance chart API | ~22 days; Yahoo only serves ~30 days of 1m, the daily Action keeps every new day so it grows |

Files are `docs/data/<SYM>/<YYYY-MM-DD>.json.gz`, one gzip per UTC day in a compact delta format (v2, see `pack()` in fetch.py). The whole data folder is ~115 MB.
**Daily update:** `.github/workflows/fetch-data.yml` runs every day at 06:30 UTC (and on demand from the Actions tab), fetches missing days, checks the files and commits them, which redeploys Pages.
Deeper history: `python3 fetch.py --crypto-days 1095 --duka-days 730` then commit. Non-USD instruments (EURJPY, GBPJPY, GER40, UK100, JPN225) use a fixed conversion rate to USD, noted in instruments.json.

Dukascopy's host is slow to complete TLS; fetch.py reuses connections and retries. Times are stored in UTC; the chart shows the time zone you pick (default America/Chicago).
Intra-minute ticks are synthetic: a seeded path open -> low/high -> high/low -> close that touches the real high and low. The 1m bar itself is always exact.

## Tests
```
node --test tests/*.test.js                              # engine, indicators, analytics, sync merge rules
python3 tests/server_test.py                             # API vs every instrument (server running)
NODE_PATH=<playwright node_modules> node tests/e2e.js    # headless browser flow + screenshots into screenshots/
node tests/mobile.js | tests/v3.js | tests/v3_mobile.js   # phone flow, v3 features desktop + phone (URL=... for the live site)
```

Icons: Lucide (ISC). Font: Inter (SIL OFL), both vendored in docs/.

## Online / phone
The site is plain static files, hosted on GitHub Pages at https://steadwellsupply.com (the repo Pages URL redirects there). Open it on the phone, then browser menu > *Add to Home Screen* (installable PWA, works offline for days you've already loaded). On a phone the order ticket is a bottom sheet (landscape: right drawer), there is a quick SELL / BUY bar, long-press the chart for limit/stop orders, and SL/TP/order tags can be dragged by touch. Account, trades and settings live in each device's localStorage (the phone and the Mac do not share them; use Export CSV).
After `python3 fetch.py` pull more days, commit `docs/` and push; Pages redeploys.
Phone test: `NODE_PATH=<playwright> URL=https://.../ node tests/mobile.js`.


## Cloud sync (phone + MacBook linked)
The app keeps everything in localStorage and mirrors it to a free [Turso](https://turso.tech) database
(one table, `kv`). Open the site on any device and you get the same balance, open position, pending orders,
trade history, journal notes, played sessions, settings, drawings and the current session (pause on one device,
resume on the other at the same bar).

* `docs/sync.js` - merge rules (pure, unit-tested) + the Turso HTTP client + the sync loop.
* `docs/config.js` - database URL, token and profile name. Empty token = local-only mode (grey "Local only" chip).
* Sync runs on load, on focus/reconnect, every 20 s, and 2.5 s after a change (12 s while the clock is running).
  Last write wins for settings / account / session; trades are merged by union so nothing is lost; resetting the
  balance starts a new "epoch" that replaces the old history everywhere. The chip in the top bar shows Synced / Syncing / Offline.
* Tests: `node --test tests/` (merge rules) and `tests/sync_e2e.js` (two browser contexts, desktop + phone, against any
  Turso URL; `tests/mock_turso.py PORT TOKEN` is a local stand-in).

## Multi-year data, fees, prop presets (Stage 1)

See `PLAN-stage1.md`. Short version:
- `python3 fetch.py --estimate --years 5` prints the size; `tools/backfill.sh` fills a 5-year archive outside git (1-minute years, then crypto 1s/ticks via `tools/fetch_par.py`, which skips days already on disk); `tools/r2_sync.sh` publishes it; `docs/data-config.js` sets `DATA_BASE_URL` to the public bucket.
- `python3 import_futures.py ES=F es_1m.csv --tz America/Chicago --out ../rt-archive` imports a futures backfill.
- Start modal: history depth (year range), CFD proxy for short futures history, prop firm presets (Tradeify, Tradeify 247, HyroTrader, Breakout, Custom).
- Settings → Replay: commission as % or $/contract per side, crypto funding. Summary and journal show gross vs net.
- Beta feedback button (Discord/Telegram webhook or JSON download) and a 9:16 recap card after each session.
