# Replay Trainer

Free, self-hosted **real-time market replay** for practising day trading on weekends. It plays a random past
session at real speed (1 real minute = 1 one-minute bar, with the forming candle moving every second),
so you sit through it like a live day. Paper trading, no peeking ahead, no paid services, no API keys.

## Run (macOS / Linux, needs only python3)
```
./start.sh            # starts http://localhost:8777 and opens the browser
PORT=9000 ./start.sh  # other port
```
Cached data is included in `data/` (about 15 MB). To refresh or go deeper:
```
python3 fetch.py                        # last 60 days, all instruments (resumable)
python3 fetch.py --days 150 --only EURUSD,BTCUSDT
```

## Using it
1. Pick a market (or "Surprise me") and an instrument, press **Start random session**. It picks a random weekday you haven't played (played sessions are remembered in localStorage).
   Starts: futures/index 8:30 AM CT, forex London or New York open 08:00, crypto a random hour. History bars before the start are shown for context.
2. **Play** runs at 1x real time. 2x / 5x and **+1m/+5m/+15m skip** exist; tick **Strict** to lock to 1x and disable skip. Pause is always allowed.
3. 1m / 5m / 15m are built only from bars already played. **H-line** then click the chart to draw a horizontal line.
4. BUY / SELL at market, size, optional SL / TP prices, Update SL/TP, Flatten. Same-side orders add, opposite orders reduce or flip. SL/TP fire on the live tick path (gaps fill at the tick price).
5. Balance, equity, open P&L, trade log (with R multiples), **Export CSV**, **Summary** (win rate, P&L, R, profit factor). Everything is saved in localStorage; reload restores your account and the session (paused).

P&L maths: `(exit-entry) x size x multiplier` (ES $50/pt, NQ $20, CL $1000, GC $100; forex 1 lot = 100k units, XAU 1 lot = 100 oz; JPY pairs converted to USD at exit; crypto size in coins; index CFDs $1/pt per unit). No commissions or spread.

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
node --test tests/engine.test.js                         # tick path, aggregation, P&L, SL/TP, R, JPY
python3 tests/server_test.py                             # API vs every instrument (server running)
NODE_PATH=<playwright node_modules> node tests/e2e.js    # headless browser (+ e2e2.js)
```
