# TradingView parity plan

Caleb wants the replay trainer to feel like TradingView desktop: the same buttons, click/right-click behaviour, a right-side watchlist that can search every asset, and switchable indicator templates (including BareNakedCrypto presets from `/workspace/tv-templates/spec.md`).

The live session and replay engine stay as they are. New state (templates, watchlist, alerts, richer drawings) syncs through the existing Turso key/value path. On a phone, extra panels collapse into sheets.

I could not open the attached TradingView screenshot from this subagent (it is a private file). The gap list below is taken from that brief, from the current `/docs` UI, and from a typical TV desktop chart chrome.

## Gap list

Status: **have** (good enough), **partial** (exists but not TV-like), **missing**.

### Left drawing toolbar
| TV feature | Status | Notes |
|---|---|---|
| Cursor / selection | partial | We have a cursor tool. No crosshair-vs-cursor modes (TV has cursor, crosshair, and a measuring cursor). |
| Trend line | partial | Two-click trend line. No ray (extends one way) or extended line (both ways). |
| Horizontal line | partial | Click-to-place. No horizontal ray. |
| Vertical line | missing | |
| Parallel / regression channel | missing | |
| Fib retracement | partial | Two-click fib. No fib extension / fib channel / fib timezone. |
| Shapes (rect, circle, ellipse, triangle) | partial | Rectangle only. |
| Text / notes / callouts | missing | |
| Emoji / icon stamps | missing | |
| Long / short position + R:R | have | Entry then stop; draggable TP/SL. |
| Measure / ruler | missing | |
| Zoom tool (box zoom) | missing | Chart pinch/scroll zoom exists via Lightweight Charts. |
| Magnet mode (snap to OHLC) | missing | |
| Stay in drawing mode | missing | We drop back to the cursor after one shape. |
| Lock all drawings | missing | |
| Hide all drawings | missing | |
| Delete all | have | Trash button. |
| Select / drag / edit a drawing | partial | Position tool handles drag; lines are not selectable or moveable. No style toolbar (colour, width, style) on select. |
| Delete selected (Del / Backspace) | missing | Eraser only. |
| Undo / redo drawings | missing | |

### Top bar
| TV feature | Status | Notes |
|---|---|---|
| Symbol search | partial | Instrument button + market chips. Not a type-to-search over every asset. |
| Timeframe dropdown + favourites | partial | Pill row of TFs, custom type-in, `tfFav` already stored. Not a TV-style dropdown with a favourites star. |
| Chart type (candles / bars / line / area / Heikin Ashi) | missing | Always candlesticks. |
| Indicators dialog (search + favourites) | partial | Popover of on/off toggles and lengths. No search, no favourites, no per-indicator settings window. |
| Indicator templates (save / load / switch / rename / delete) | missing | One hard-coded Naked pack (`NAKED_IND`). No user templates, no dropdown. |
| BareNakedCrypto presets | partial | EMA 9/30/50/100/200 colours, RSI levels, Keltner, both Stochs, Ichimoku, Watson math already exist in `indicators.js`. They are jammed into one pack, not five switchable templates. |
| Alerts | missing | No price alerts during replay. |
| Replay controls in the top bar | partial | Go / Go Live / pause live in the top bar; no TV-style replay bar (because Caleb hid the fast-forward bar). |
| Undo / redo | missing | |
| Layout picker | partial | Single vs two-chart in Settings. No saved multi-chart layouts. |
| Settings gear | have | Costs, colours, layout, log. |
| Fullscreen | missing | |
| Snapshot / screenshot | partial | Journal auto-snaps at entry/exit. No toolbar camera that copies/downloads the chart. |

### Right side
| TV feature | Status | Notes |
|---|---|---|
| Icon rail (watchlist, alerts, object tree / data window) | missing | Right side is only the order ticket. |
| Watchlist with sections | missing | Need Crypto / Forex / Futures / Indices / Metals, add/remove, last / change / % at *replay* time. |
| Symbol search over every cached asset | missing | 30 instruments already in `instruments.json`; search must cover all of them. |
| Symbol details under the watchlist | missing | |
| Calendar / news | skipped | Per the brief. |

### Chart interaction
| TV feature | Status | Notes |
|---|---|---|
| Right-click chart menu | partial | Limit/stop at price only. Missing: reset view, add alert, add horizontal line, lock vertical cursor, remove drawings/indicators, settings. |
| Right-click a drawing or indicator | missing | Settings, clone, hide, delete, visual order. |
| Left-click select, drag to move, scroll to zoom | partial | LWC handles pan/zoom. Drawings mostly don't select. |
| Double-click an indicator → settings | missing | |
| Drag price scale to zoom, auto-fit | partial | LWC scale drag exists. No obvious auto-fit / reset button. |
| Log / % toggles, bottom-right | partial | Log is in Settings (`look.log`, default on). No % scale, no always-visible bottom-right toggles. |

### Bottom bar
| TV feature | Status | Notes |
|---|---|---|
| Date-range buttons (1D 5D 1M 3M 6M YTD 1Y 5Y All) in *replay* time | missing | |
| Go to date | partial | Start-modal date picker only, not a mid-session jump. |
| Time + timezone | partial | Clock and `#tz` live in the top bar. |
| Log / auto toggle | partial | Log in Settings; no auto-fit toggle on a bottom bar. |

### Keyboard
| TV feature | Status | Notes |
|---|---|---|
| Alt+H / Alt+T / Alt+F, Esc, Del, Ctrl+Z | missing | We have H T R G P E, I A J L, comma, Space, B S F, 1–4. Not TV's Alt- combos, Del, or undo. |
| Typing a ticker opens symbol search | missing | |

### Sync, replay, mobile
| TV feature | Status | Notes |
|---|---|---|
| Sync drawings | partial | Per-instrument drawings already sync. New fields (style, extra tools) must stay in that object. |
| Sync templates, watchlist, alerts | missing | Need new LWW keys in `sync.js`. |
| Live session + engine | have | Do not break. |
| Mobile | partial | Tools strip, bottom sheet for the ticket, dock tabs. New panels must become sheets. Watchlist / templates / indicator dialog must still be usable at 412×915. |

## Phased order

Build in verified increments. After each phase: unit tests, a headless desktop + phone check, commit, push, confirm Pages, then run against the live URL (0 JS errors). Screenshots go to `screenshots/tv-*.png`. Never revert Caleb's work, never force-push.

### Phase 1 — Chrome (the buttons he can see)
TV-like shell around the existing chart:

- Left toolbar grouped like TV (cursor, lines, fibs, shapes, text, position, measure, then magnet / stay-in-mode / lock / hide / delete).
- Top bar: type-to-search symbols, timeframe dropdown with favourites (keep `#tfs` so current tests still work), chart-type switcher, Indicators button, **Indicator templates** dropdown, alerts, undo/redo, snapshot, fullscreen. Keep Go Live, sync, settings, analytics.
- Right icon rail + watchlist panel (sectioned, last/change/%, add/remove, search all 30 assets) and a symbol-details strip. Skip news.
- Bottom bar: 1D–All in replay time, go-to-date, time zone, log / auto / % .
- Phone: rail panels and the new dialogs open as sheets.

### Phase 2 — Drawings that behave like TV
Selectable, draggable, editable (colour/width/style bar on select), deletable. Add trend ray, horizontal ray, vertical line, channel, circle, text, measure, magnet, stay-in-drawing mode, lock all, hide all. Undo/redo stack. Keep existing `rt.draw` v2 and migrate new kinds under `by[SYM]`.

### Phase 3 — Indicators dialog + BareNakedCrypto templates
A searchable Indicators dialog with favourites and per-indicator settings (double-click a plot to open it). Template dropdown: switch, save current, rename, delete. Ship presets from the spec (unknown inputs flagged as defaults):

1. **BNC 1 – Regime** — Ichimoku baseline (Kijun 26, purple) + Leading Span A/B cloud only. Hide Tenkan and Chikou. Intended for BTC/ETH daily/weekly.
2. **BNC 2 – EMA stack** — 9 white step line, 30 purple, 50 orange, 100 baby blue, 200 red. No 21.
3. **BNC 3 – RSI** — RSI 14 close *(default, not stated)*, levels 36/46/56/65, with an MA *(length default 14)*.
4. **BNC 4 – Stoch RSI** — slow at TV default 3-3-14-14 *(not stated)* plus fast 3-3-6-9, lines at 20/50/80.
5. **BNC 5 – Extension** — Keltner multiplier 1 (length 20 / ATR 10 *defaults*) + Nadaraya–Watson-style envelope, green and red (causal kernel; LuxAlgo's published script repaints, ours will not).
6. Optional **BNC Intraday core** — 3+4+5 together, no EMAs.

The existing all-on Naked pack stays as **Naked (all)** so current charts do not lose their stack.

Chart types: candles, bars, line, area, Heikin Ashi.

### Phase 4 — Clicks, menus, alerts, keys
- Right-click chart: reset view, alert at price, buy/sell limit or stop, horizontal line, lock vertical cursor, remove drawings, remove indicators, settings.
- Right-click a drawing or indicator: settings, clone, hide, delete, visual order.
- Drag the price scale (already LWC); visible auto-fit; log and % in the bottom-right.
- Alerts: a price line that toasts (and optional sound) when replay/live trades through it. Stored per symbol, synced.
- Keys: Alt+H, Alt+T, Alt+F, Esc, Del, Ctrl+Z / Ctrl+Y, typing a letter with no input focused opens symbol search.

### Phase 5 — Sync + polish
`templates`, `watchlist`, and `alerts` are last-write-wins keys next to `draw` / `settings`. Confirm two devices (or the mock) keep them. One desktop screenshot that matches the layout of Caleb's TradingView image. Mobile sheets stay clean. Live session and existing unit/e2e tests still pass.

## What we will not pretend to have
- TradingView's full drawing toolbox (pitchforks, gann, 20 fib variants, brush, etc.).
- TradingView news, calendar, ideas, or social.
- Multi-layout workspaces with more than two charts.
- A pixel-perfect LuxAlgo Nadaraya–Watson (the public script repaints; we ship a causal envelope and label it).
- Settings that only live in BNC's Discord Chart FAQ — those stay marked as defaults until Caleb sends them.
