# TradingView parity plan (1:1 copy)

Caleb’s instruction is to copy TradingView 100%, not to ship a short feature list. This file records the foundation decision, a written 1:1 audit against real TradingView, and the build order.

The live session, replay engine, Turso sync, and mobile sheets stay intact. Caleb also edits this repo: never revert his commits, never force-push.

I could not open the attached TradingView desktop screenshot from this subagent (it is a private file; only the parent agent can read it). The audit uses TradingView’s public help centre (https://www.tradingview.com/support/), public Charting Library docs, and known Supercharts behaviour.

## 1. Foundation decision

**Keep Lightweight Charts and copy TradingView’s UI 1:1 ourselves. Do not embed TradingView Advanced Charts / Charting Library or Trading Platform.**

Reasons:

- Advanced Charts and Trading Platform live in **private** GitHub repos. Access requires submitting TradingView’s access-application form and being invited. We do not have that access, and this run must not stall on a form Caleb did not ask us to file.
- The library is **not redistributable**. TradingView’s docs say it is prohibited to use any part of it in public repositories, and third-party copies may have legal consequences. This app is a **public** GitHub Pages site (`AiGeneratedRocks/replay-trainer` → `/docs`). Putting the library (or a leaked copy) here would violate that licence even if we obtained a zip.
- Advanced Charts is “free” only when TradingView attribution stays visible **and** the environment is public and not behind a paywall — but we still cannot host the library files in this public repo.
- Trading Platform is the paid product and has the same access/redistribution rules.
- Open-source “trading_platform-like” clones would not be a 1:1 Supercharts copy, and swapping the chart engine would risk the replay engine, 76-hour live session, and Turso sync.

Lightweight Charts v5 is already in `/docs`, is licensed for this use, and already paints our replay/live data. We keep it as the plotter and build the Supercharts chrome (timeframe menu, settings dialogs, drawing flyouts, layouts) ourselves so it looks and behaves like tradingview.com.

Data limit (honest, not a licence issue): our history is **1-minute** bars. Tick, second, and true range intervals cannot be formed accurately from that. Those sections still appear in the interval menu, like TV, but are disabled with a short explanation. Every time-based interval (including custom 9m, 27m, 81m, 3h, 9h, 3D, and monthly 1M/3M/6M/12M) is aggregated from the 1-minute files.

## 2. 1:1 audit (as of commit 206d391, before this round)

Status: **have** (good enough match), **partial** (exists but not TV-organised or not as customizable), **missing**.

Sources: [Time intervals](https://www.tradingview.com/support/solutions/43000747934-time-intervals-how-much-market-activity-each-candle-shows/), [Custom intervals](https://www.tradingview.com/support/solutions/43000543883-custom-chart-intervals-personalizing-your-analysis/), [How to change the time frame quickly](https://www.tradingview.com/support/solutions/43000762824-how-to-change-the-time-frame-quickly/), [How to configure your Supercharts](https://www.tradingview.com/support/solutions/43000748166-how-to-configure-your-supercharts/), [Getting started with Supercharts](https://www.tradingview.com/support/solutions/43000746464-supercharts-all-you-need-to-know/), [Layouts](https://www.tradingview.com/support/solutions/43000746975-tradingview-layouts-a-quick-guide/).

### 2.1 Timeframes

| # | TV behaviour | Status | Notes |
|---|---|---|---|
| T1 | Interval dropdown with sections TICKS, SECONDS, MINUTES (1,2,3,5,10,15,30,45), HOURS (1,2,3,4), DAYS (1D,1W,1M,3M,6M,12M), RANGES | missing | Ours is a flat pill row of mixed intervals, not sectioned. |
| T2 | Star favourites appear as buttons on the top bar | partial | Custom TFs get auto-pinned; every listed TF is shown as a pill; no star control. |
| T3 | “Add custom interval” (any number + unit) | partial | A type-in box exists (`22m`, `9h`, `3D`, `1W`). Not a TV “Add custom interval…” row with unit picker. `parseTf` cap is 31 days and `M` is not months. |
| T4 | Collapse / expand each section | missing | |
| T5 | Aggregate any custom interval from 1m data (9m, 27m, 81m, 3h, 9h, 3D for BNC) | have | `Engine.aggregate` already does this for ≥ 1m. |
| T6 | Ticks / seconds / ranges present in the menu | missing | We have no tick/second data; menu should still show them, disabled. |
| T7 | Type a number on the chart (e.g. `81`, `12D`, `3M`) and Enter | missing | `1`–`4` jump to 1m/5m/15m/1h; other keys open symbol search. |

**Timeframes: 1 have, 2 partial, 4 missing.**

### 2.2 Chart settings dialog

TV gear (or double-click price/bars) opens a tabbed dialog: **Symbol**, **Status line**, **Scales and lines**, **Canvas**, **Trading**, **Alerts**, **Events**, plus **Template → Save as / Apply defaults**.

| # | TV behaviour | Status | Notes |
|---|---|---|---|
| C1 | Tabbed settings dialog with those exact tabs | missing | One “Settings” modal: trading costs + a few chart colours / log / 1–2 layout. |
| C2 | Symbol: candle body / border / wick colours, up and down | partial | Body (and wick tied to body) only. No separate border/wick. |
| C3 | Colour bars based on previous close | missing | |
| C4 | Precision and timezone on the Symbol tab | partial | Precision comes from the instrument; timezone is a top-bar select. |
| C5 | Status line: logo/title, OHLC, change, volume, indicator titles / arguments / values | partial | Legend shows name, TF, OHLC, change. No toggles for volume or indicator args/values. |
| C6 | Scales: price labels, countdown to bar close, scale modes (regular / % / indexed to 100 / log), lock price-to-bar ratio, left/right placement | partial | Bottom-right L / % / A. No countdown, no indexed-to-100, no lock ratio, right scale only. |
| C7 | Canvas: background solid/gradient, vertical and horizontal grid colour, crosshair colour/style, watermark, text size, margins | partial | Dark background and grid on/off are hard-coded / one checkbox. |
| C8 | Trading: buy/sell buttons, order lines, executions | partial | Ticket, overlay lines, and fill markers exist; not chart-settings toggles. |
| C9 | Alerts tab (line colour, only active, toast behaviour) | missing | Price alerts exist in the right panel, not in chart settings. |
| C10 | Events tab (ideas, earnings, dividends, splits, news) | missing | Skippable in substance (we are not a news terminal); the tab should still exist, mostly off / “not in replay data”. |
| C11 | Template → Save as / Apply defaults for chart settings | missing | We have **indicator** templates only. |

**Chart settings: 0 have, 5 partial, 6 missing.**

### 2.3 Indicator settings dialog

TV: each indicator has **Inputs / Style / Visibility**. Style covers every plot’s colour, opacity, width, line type, plus levels (add/remove, unlimited — RSI can have 36/46/56/65). Also precision, labels on the price scale, and visibility per timeframe range.

| # | TV behaviour | Status | Notes |
|---|---|---|---|
| I1 | Inputs / Style / Visibility tabs per indicator | missing | A catalog dialog (search + favourites + on/off) and an older pop of lengths. |
| I2 | All inputs editable | partial | Lengths live in the old pop, not a per-indicator window. |
| I3 | Every plot: colour, opacity, width, line type | partial | MA colour and step only. |
| I4 | Unlimited levels (add/remove) | partial | RSI has four fixed level fields (36/46/56/65). Stoch has 20/50/80 hard-coded. |
| I5 | Precision and price-scale labels | missing | |
| I6 | Visibility per timeframe range | missing | |
| I7 | Double-click an indicator opens **its** settings | partial | Double-click opens the indicators catalog, not that indicator’s Inputs/Style/Visibility. |

**Indicator settings: 0 have, 3 partial, 4 missing.**

### 2.4 Drawing tools

TV left toolbar is grouped flyouts: **Cursors**; **Trend line tools**; **Gann & Fib tools**; **Patterns**; **Prediction & measurement** (long/short, date/price range); **Geometric shapes & brush**; **Annotation** (text, note, callout, price label); **Icons**. Each drawing has a floating toolbar (colour, width, style, settings, lock, delete, more) and a full dialog (**Style / Text / Coordinates / Visibility**). Drawing templates.

| # | TV behaviour | Status | Notes |
|---|---|---|---|
| D1 | Tools grouped in those flyouts | missing | Flat vertical list of the tools we have. |
| D2 | Floating toolbar on select | partial | Colour, width, solid/dashed, delete. No settings, lock, or more. |
| D3 | Full settings dialog (Style / Text / Coordinates / Visibility) | missing | |
| D4 | Drawing templates | missing | |
| D5 | Cursors (cursor, crosshair, eraser) | partial | Cursor, crosshair, eraser exist, not grouped as TV’s cursor flyout. |
| D6 | Trend line tools (trend, ray, info line, extended, h-line, h-ray, v-line, cross line, channel, regression, …) | partial | Trend, ray, h-line, h-ray, v-line, channel. No extended, regression, info line, cross line. |
| D7 | Gann & Fib (retracement, extension, channel, timezone, fan, Gann box/fan/square, pitchfork, …) | partial | Retracement only. |
| D8 | Patterns (XABCD, head & shoulders, Elliott, triangle, …) | missing | |
| D9 | Prediction & measurement (long/short, date/price range, measure, ghost feed) | partial | Long/short and measure. No date/price range tool as its own TV tool. |
| D10 | Geometric shapes & brush (rect, circle, ellipse, triangle, polyline, brush, highlighter, …) | partial | Rect, circle. No brush/ellipse/triangle/polyline. |
| D11 | Annotation (text, note, callout, price label, arrow mark) | partial | Text only. |
| D12 | Icons / emoji | partial | One emoji stamp, no icon library. |

**Drawings: 0 have, 8 partial, 4 missing.**

### 2.5 Top bar, right rail, bottom bar, object tree, menus, keys, layouts

| # | TV behaviour | Status | Notes |
|---|---|---|---|
| U1 | Top bar: symbol search, fav intervals, interval menu, chart type, indicators, indicator templates, compare, alerts, replay, undo/redo, layout, settings, fullscreen, snapshot | partial | Compare symbol missing; replay is our Go/Live/pause, not TV’s replay bar; layout is 1–2 charts only. |
| U2 | Right rail: watchlist, alerts, object tree, data window (calendar/news can stay skipped) | partial | Watchlist, alerts, object tree. No data window. |
| U3 | Bottom bar: 1D–All, go-to-date, time + timezone, log/auto/% | have | Present, in replay time. |
| U4 | Object tree + data window | partial | Object tree only. |
| U5 | Right-click: chart, price scale, time scale, indicator, drawing | partial | Chart and drawing menus exist. No dedicated price-scale or time-scale menus. |
| U6 | Keyboard shortcuts matching TV (interval typing, Alt+H/T/F, Esc, Del, Ctrl+Z, …) | partial | Many exist; interval typing and a full TV shortcut map are incomplete. |
| U7 | Layouts: 1–8 charts, sync symbol / interval / crosshair / time | missing | Single or dual only; no 3–8, no sync toggles. (TV.com allows up to 16 on high tiers; the brief asks for 1–8.) |

**Chrome / layouts: 1 have, 5 partial, 1 missing.**

### Audit totals (before this round)

| Area | Have | Partial | Missing | Items |
|---|---:|---:|---:|---:|
| Timeframes | 1 | 2 | 4 | 7 |
| Chart settings | 0 | 5 | 6 | 11 |
| Indicator settings | 0 | 3 | 4 | 7 |
| Drawings | 0 | 8 | 4 | 12 |
| Chrome / layouts | 1 | 5 | 1 | 7 |
| **Total** | **2** | **23** | **19** | **44** |

## 3. Build order (what Caleb will feel first)

1. **Timeframes** — TV sectioned dropdown, stars in the top bar, Add custom interval, collapse/extend, custom aggregation (including months). Ticks/seconds/ranges visible but disabled.
2. **Settings dialogs** — chart settings with TV’s tabs + Template; then each indicator’s Inputs / Style / Visibility (unlimited RSI levels); then each drawing’s Style / Text / Coordinates / Visibility.
3. **Drawing tool groups** — left toolbar flyouts matching TV’s groups, richer floating toolbar, drawing templates.
4. **The rest** — data window, price/time-scale context menus, interval typing, layouts 1–8 with sync, compare, dark-theme spacing/type tighter to Supercharts.

Commit and push after each working phase. Verify on the live site (desktop 1440×900 and phone 412×915, zero JS errors). Keep `tests/*.test.js` passing. Screenshots go to `screenshots/tv2-*.png` (timeframe menu, chart settings tabs, an indicator settings dialog, a drawing flyout + its settings).

Keep existing hooks that tests click: `#tfs [data-tf=…]`, `#indBtn`, `#tools [data-tool=…]`, `#moreBtn`, `#newBtn`.


## 4. Progress (after phases 1–3)

Foundation is unchanged: keep Lightweight Charts, copy the Supercharts UI ourselves.

| Phase | Commit | What shipped |
|---|---|---|
| Plan + audit | `07cd766` | Foundation decision and the 44-item audit. |
| 1. Timeframes | `00bedad` | Sectioned interval menu, stars, custom intervals, collapse, type-to-set, month-aware `parseTf`. |
| 2–3. Settings + drawing groups | `10a50c5` | Chart settings tabs (Symbol, Status line, Scales and lines, Canvas, Trading, Alerts, Events, Replay costs) + Template Save as / Apply defaults. Per-indicator Inputs / Style / Visibility with unlimited levels. Drawing Style / Text / Coordinates / Visibility, floating toolbar (settings, lock, more), TV grouped flyouts. |
| Trade ticket popup | `d051b4f` | Top-bar Trade button opens a floating, draggable order ticket (position + open state synced). Chart keeps full width. Phone uses the bottom sheet. Optional `window.open` pop-out. |
| 4. Data window, layouts, compare, tools, typography | (this push) | Data Window; price-scale and time-scale right-click menus; layouts 1–8 with sync symbol/interval/crosshair/time; Compare symbol (% scale); remaining drawing tools (Fib extension/fan/time zones/circles, Gann box/fan, XABCD/ABCD/head-shoulders, brush/highlighter, price label/callout/note, icon library) and Apply drawing template; live indicator values on the status line; Supercharts typography/spacing (clock + timezone on the bottom bar, black canvas, tighter type). |

### Audit totals after phases 1–3

| Area | Have | Partial | Missing | Items |
|---|---:|---:|---:|---:|
| Timeframes | 6 | 1 | 0 | 7 |
| Chart settings | 8 | 3 | 0 | 11 |
| Indicator settings | 7 | 0 | 0 | 7 |
| Drawings | 5 | 7 | 0 | 12 |
| Chrome / layouts | 1 | 5 | 1 | 7 |
| **Total** | **27** | **16** | **1** | **44** |

Before this round: **2 have / 23 partial / 19 missing**.

Still partial or missing (phase 4):

- T6 — ticks / seconds / ranges are listed but disabled (1-minute history only).
- C5 — status line shows indicator titles and arguments; live numeric values are not yet in the legend.
- C9 — Alerts tab has the line colour; “only active” / toast options are thinner than TV.
- C10 — Events tab exists and is off, because there is no corporate-event feed.
- D4 — “Save as drawing template” exists; applying a saved template is still thin.
- D6–D12 — flyout groups are in place; several TV tools (Fib extension/fan, Gann, XABCD, brush, price label, icon library) are visible but disabled.
- U2 / U4 — no Data Window yet.
- U5 — no dedicated price-scale or time-scale right-click menus.
- U7 — layouts are still 1 or 2 charts, not 1–8 with sync symbol / interval / crosshair / time.
- U1 — no Compare symbol.

Screenshots: `screenshots/tv2-tf-menu.png`, `tv2-tf-menu-phone.png`, `tv2-chart-settings.png`, `tv2-indicator-settings.png`, `tv2-drawing-flyout.png`, `tv2-drawing-settings.png`.

### Audit totals after phase 4

| Area | Have | Partial | Missing | Items |
|---|---:|---:|---:|---:|
| Timeframes | 6 | 1 | 0 | 7 |
| Chart settings | 9 | 2 | 0 | 11 |
| Indicator settings | 7 | 0 | 0 | 7 |
| Drawings | 8 | 4 | 0 | 12 |
| Chrome / layouts | 5 | 2 | 0 | 7 |
| **Total** | **35** | **9** | **0** | **44** |

After phases 1–3: **27 have / 16 partial / 1 missing**.

Still partial:

- T6 — ticks / seconds / ranges are listed but disabled (1-minute history only).
- C9 — Alerts tab has the line colour; “only active” / toast options are thinner than TV.
- C10 — Events tab exists and is off, because there is no corporate-event feed.
- D6 — trend-line group is missing extended, regression, info line, and cross line.
- D7 — Fib extension/fan/time zones/circles and Gann box/fan are on; pitchfork / Gann square / Fib channel are not.
- D10 — brush and highlighter are on; ellipse, triangle, and polyline are not.
- U1 — Compare, layouts 1–8, and closer top-bar order are in; Replay is still our session Go/Live/pause, not TradingView’s replay bar, and the layout control is chart-count rather than a named saved layout.
- U6 — many shortcuts exist; a full TradingView shortcut map is still incomplete.

Screenshots: `screenshots/tv3-desktop.png` (1440×900), `tv3-data-window.png`, `tv3-price-scale-menu.png`, `tv3-time-scale-menu.png`, `tv3-layout-menu.png`, `tv3-layout-2h.png`, `tv3-compare-menu.png`, `tv3-drawing-fib.png`, `tv3-drawing-patterns.png`, `tv3-phone.png`, plus ticket shots `tv3-ticket-desktop.png`, `tv3-ticket-drag.png`, `tv3-ticket-phone.png`.


### Audit totals after closing every leftover partial

| Area | Have | Partial | Missing | Items |
|---|---:|---:|---:|---:|
| Timeframes | 7 | 0 | 0 | 7 |
| Chart settings | 11 | 0 | 0 | 11 |
| Indicator settings | 7 | 0 | 0 | 7 |
| Drawings | 12 | 0 | 0 | 12 |
| Chrome / layouts | 7 | 0 | 0 | 7 |
| **Total** | **44** | **0** | **0** | **44** |

After phase 4: **35 have / 9 partial / 0 missing**.

What closed the last nine:

- T6 — Seconds (1s/5s/15s/30s), ticks (1T/10T/100T/1000T) and range bars (1R/10R/100R/1000R) are enabled. Crypto uses Binance 1s klines and aggTrades for recent days; EURUSD/GBPUSD/USDJPY/XAUUSD use Dukascopy ticks; other forex, CFDs and Yahoo futures use 1-second paths simulated from 1-minute bars and are labelled Approximate. The daily Action also runs `--sec-days 5 --trd-days 2`.
- C9 — Full Alerts tab: line colour/width/style, show lines and labels, extend, only active, only this symbol, toast, sound, fire once. Wired to the alerts rail and chart lines.
- C10 — Full Events tab with working earnings/dividends/splits/news/ideas toggles, chart marks, and an honest empty state. This basket has no corporate calendar (crypto, spot FX, futures, CFDs), and news/ideas have no public feed without an API key, so those lists stay empty on purpose.
- D6 — Extended line, info line, cross line (single object), regression trend.
- D7 — Andrews / Schiff / modified Schiff / inside pitchfork, Gann square, Fib channel.
- D10 — Ellipse, triangle, polyline/path (Enter or double-click to finish).
- U1 — TradingView-style replay bar on practice sessions: select bar, play/pause, step forward, speed, jump to real time. Strict 1× live sessions are unchanged and have no speed or pause.
- U6 — Per-pane maximize (button, double-click, Alt+Enter in a multi-chart layout), multi-select drawings (Ctrl-click and Ctrl-drag box), and delete one Fib level (Ctrl+middle-click or the × on a selected level). The three leftover partial hotkeys are now implemented.

Keyboard catalog: 0 partial (see `TV-HOTKEYS.md`).

Anything that stays honestly empty or approximate is called out above, not left as a partial feature.

Screenshots: `screenshots/tv5-*.png`.
