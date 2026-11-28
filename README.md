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

## Using it
- **Start screen:** pick Random / Crypto / Forex / Futures and an instrument, set the starting balance, press **Start session**. It picks a random weekday you haven't played (remembered in localStorage). Starts: futures/index 8:30 AM CT, forex London or New York open, crypto a random hour. ~3000 history bars are shown before the start. The top-bar instrument picker (search + market tabs) starts a new session too.
- **Playback bar (bottom of chart):** play/pause, 1x/2x/5x, next-bar, +5m/+15m, **Strict** (locks 1x, disables skip), session progress. Keys: `Space` play/pause, `B` buy, `S` sell, `F` flatten, `→` next bar, `1-4` timeframe (1m/5m/15m/1h), `?` help, `Esc` close.
- **Order ticket:** live bid/ask on big Buy/Sell buttons (simulated spread), Market / Limit / Stop orders, size presets or **risk-based sizing** (risk % or $ from the SL distance), SL/TP as price, pips/points or $, with live risk / reward / R:R.
- **On chart:** entry line with live P&L, **draggable SL / TP / pending-order tags**, entry/exit markers, right-click the chart for limit/stop orders, left toolbar for horizontal lines, trend lines and an eraser.
- **Dock:** Positions (edit SL/TP, Close, Close half), Orders, History, Stats / Journal (notes saved per session).
- **Summary:** equity curve, win rate, avg R, profit factor, max drawdown, best/worst, CSV export. Toasts for fills and SL/TP hits, optional sound.
- Dates and times are shown normally. Chart time zone is selectable (default America/Chicago; follows the session market unless you pick one).

P&L maths: `(exit-entry) x size x multiplier` (ES $50/pt, NQ $20, CL $1000, GC $100; forex 1 lot = 100k units, XAU 1 lot = 100 oz; JPY pairs converted to USD at exit; crypto size in coins; index CFDs $1/pt per unit). Buys fill at the ask and longs exit at the bid using a small simulated spread per instrument (`spread` in `instruments.json`). No commissions.

## Data sources (all free, no keys)
| Market | Source | Depth cached |
|---|---|---|
| Crypto BTC/ETH/SOL | Binance public data (data.binance.vision daily 1m zips) | 75 days (can fetch years) |
| Forex EURUSD GBPUSD USDJPY AUDUSD XAUUSD | Dukascopy datafeed (BID 1m candles) | 60 days (years available) |
| Index/commodity CFDs US500 USTEC US30 WTI | Dukascopy datafeed | 60 days (years available) |
| Futures ES NQ CL GC | Yahoo Finance chart API | ~21 days: Yahoo only serves ~30 days of 1m |

Dukascopy's host is slow to complete TLS; fetch.py reuses connections and retries. Times are stored in UTC; the chart shows the time zone you pick (default America/Chicago).
Intra-minute ticks are synthetic: a seeded path open -> low/high -> high/low -> close that touches the real high and low. The 1m bar itself is always exact.

## Tests
```
node --test tests/engine.test.js                         # tick path, aggregation, P&L, SL/TP, pending orders, spread, risk sizing, drawdown
python3 tests/server_test.py                             # API vs every instrument (server running)
NODE_PATH=<playwright node_modules> node tests/e2e.js    # headless browser flow + screenshots into screenshots/
```

Icons: Lucide (ISC). Font: Inter (SIL OFL), both vendored in static/.

## Online / phone
The site is plain static files, so it is hosted for free on GitHub Pages (see the repo's Pages URL). Open it on the phone, then browser menu > *Add to Home Screen* (installable PWA, works offline for days you've already loaded). On a phone the order ticket is a bottom sheet (landscape: right drawer), there is a quick SELL / BUY bar, long-press the chart for limit/stop orders, and SL/TP/order tags can be dragged by touch. Account, trades and settings live in each device's localStorage (the phone and the Mac do not share them; use Export CSV).
After `python3 fetch.py` pull more days, commit `docs/` and push; Pages redeploys.
Phone test: `NODE_PATH=<playwright> URL=https://.../ node tests/mobile.js`.
