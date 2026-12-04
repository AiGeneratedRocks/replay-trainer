# TradingView keyboard shortcuts

Sources used for this list (November 2026):

- TradingView Advanced Charts / Trading Platform docs: https://www.tradingview.com/support/shortcuts/
- TradingView help centre “Keyboard shortcuts” (the in-app list opened with Ctrl+/ or ⌘+/). The older help URL `…/43000740574-keyboard-shortcuts/` now 404s; the desktop-app window/tab keys live at https://www.tradingview.com/support/solutions/43000623399-hotkeys/
- TradingView blog: Bar Replay hotkeys (Shift+↓ play/pause, Shift+→ step).
- Cross-checks: ChartWatch cheat sheet (Oct 2026), KT Keyboards 2026 list, LN Markets “shortcuts follow TradingView”, and Trading Precision on trading keys (Shift+B/S, Shift+Alt+B/S, Shift+T).

On a Mac, ⌘ is Command, ⌥ is Option, ⇧ is Shift. This app treats Ctrl and Cmd the same, and Alt and Option the same.

Status: **implemented** (works like TradingView, for features this app has), **partial** (same key, thinner than TV), **n/a** (TradingView has it, this app has no matching feature), **app** (a Replay Trainer key that TradingView does not have).

## Counts

| Status | Count |
|---|---:|
| Implemented | 63 |
| Partial | 3 |
| Not applicable | 12 |
| Replay Trainer extras | 4 |
| **Total in this list** | **82** |

## General

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Open the keyboard shortcuts list | Ctrl + /  or  ? | ⌘ + /  or  ? | implemented |  |
| Quick search (symbols, tools, commands) | Ctrl + K | ⌘ + K | implemented |  |
| Find / change symbol | Ctrl + F  or  type a letter | ⌘ + F  or  type a letter | implemented |  |
| Open indicators | / | / | implemented |  |
| Load chart layout | . | . | implemented |  |
| Save chart layout | Ctrl + S | ⌘ + S | implemented |  |
| Chart / app settings | Ctrl + , | ⌘ + , | implemented |  |
| Create an alert | Alt + A | ⌥ + A | implemented |  |
| Take a snapshot of the chart | Alt + S | ⌥ + S | implemented |  |
| Download chart image | Ctrl + Alt + S | ⌘ + ⌥ + S | implemented |  |
| Copy chart image | Ctrl + Shift + S | ⌘ + ⇧ + S | implemented |  |
| Share chart image | Ctrl + Alt + ↑ | ⌘ + ⌥ + ↑ | n/a | No TradingView share-link service in this app; snapshot still downloads. |
| Add the symbol to the watchlist | Alt + W | ⌥ + W | implemented |  |
| Flag the selected watchlist symbol | Alt + Enter | ⌥ + Enter | n/a | Watchlist flags are not in this app. Alt+Enter maximises the chart instead (Trading Platform). |
| Go to a specific date | Alt + G | ⌥ + G | implemented |  |
| Fullscreen chart | Shift + F | ⇧ + F | implemented |  |
| Toggle maximize chart / pane | Alt + Enter | ⌥ + Enter | implemented |  |
| Start keyboard navigation | Alt + Z | ⌥ + Z | n/a | TradingView accessibility mode is not present here. |
## Interval and symbol

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Change interval (opens the Change interval box) | Digit  or  , | Digit  or  , | implemented |  |
| Apply the typed interval | Enter | Enter | implemented |  |
| Cancel the interval box or a menu | Esc | Esc | implemented |  |
| Change symbol (search prefilled with that letter) | Type a letter | Type a letter | implemented |  |
## Chart and scale

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Move chart 1 bar left / right | ←  /  → | ←  /  → | implemented |  |
| Move further left / right | Ctrl + ←  /  Ctrl + → | ⌘ + ←  /  ⌘ + → | implemented |  |
| Scroll a quarter of the screen | Alt + ←  /  Alt + → | ⌥ + ←  /  ⌥ + → | implemented |  |
| Zoom in / out | Ctrl + ↑  /  Ctrl + ↓  or  +  /  − | ⌘ + ↑  /  ⌘ + ↓  or  +  /  − | implemented |  |
| Move chart left / right with the wheel | Shift + mouse wheel | ⇧ + mouse wheel | implemented |  |
| Zoom in a focused area | Ctrl + mouse wheel | ⌘ + mouse wheel | implemented |  |
| Jump to the first / last bars | Home  /  End | Home  /  End | implemented |  |
| Reset chart view | Alt + R  or  Alt + 0 | ⌥ + R  or  ⌥ + 0 | implemented |  |
| Invert the price scale | Alt + I | ⌥ + I | implemented |  |
| Logarithmic scale on / off | Alt + L | ⌥ + L | implemented |  |
| Percent scale on / off | Alt + P | ⌥ + P | implemented |  |
| Toggle maximize pane | Double-click the pane | Double-click the pane | implemented | Also the maximize button on the pane, and Alt+Enter in a multi-chart layout. |
| Toggle collapse pane | Ctrl + double-click the pane | ⌘ + double-click the pane | n/a | Indicator-pane collapse is not a separate control here. |
## Drawings

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Trend line | Alt + T | ⌥ + T | implemented |  |
| Horizontal line (at the pointer) | Alt + H | ⌥ + H | implemented |  |
| Horizontal ray (at the pointer) | Alt + J | ⌥ + J | implemented |  |
| Vertical line (at the pointer) | Alt + V | ⌥ + V | implemented |  |
| Cross line (at the pointer) | Alt + C | ⌥ + C | implemented |  |
| Fib retracement | Alt + F | ⌥ + F | implemented |  |
| Rectangle | Alt + Shift + R | ⌥ + ⇧ + R | implemented |  |
| Draw a square / circle | Rectangle or ellipse + Shift | Rectangle or ellipse + Shift | implemented |  |
| Lock a trend line or channel to 0° / 45° / 90° | Trend or channel + Shift | Trend or channel + Shift | implemented |  |
| Enable the measure tool | Shift + click | ⇧ + click | implemented |  |
| Copy the selected drawing | Ctrl + C | ⌘ + C | implemented |  |
| Paste a drawing | Ctrl + V | ⌘ + V | implemented |  |
| Clone a drawing | Ctrl + drag | ⌘ + drag | implemented |  |
| Select multiple drawings | Ctrl + click | ⌘ + click | implemented | Ctrl-click toggles; Ctrl-drag draws a selection box. |
| Move a drawing horizontally or vertically | Drag + Shift | Drag + Shift | implemented |  |
| Move the selected drawing | Arrow keys (Shift = 10×) | Arrow keys (⇧ = 10×) | implemented |  |
| Delete the selected drawing | Delete  or  Backspace | Delete  or  Backspace | implemented |  |
| Hide or show all drawings | Ctrl + Alt + H | ⌘ + ⌥ + H | implemented |  |
| Undo | Ctrl + Z | ⌘ + Z | implemented |  |
| Redo | Ctrl + Y  or  Ctrl + Shift + Z | ⌘ + Y  or  ⌘ + ⇧ + Z | implemented |  |
| Temporary magnet on / off | Ctrl + move a point | ⌘ + move a point | implemented |  |
| Delete a drawing or indicator under the cursor | Middle-click | Middle-click | implemented |  |
| Delete one Fibonacci level | Ctrl + middle-click | ⌘ + middle-click | implemented | Or click the × on a level when the Fib is selected. |
| Gann box fixed increments | Hold Shift | Hold ⇧ | implemented |  |
| Finish a path or polyline | Enter | Enter | implemented | Double-click also finishes. Ghost Feed is still not in this app. |
| Partially erase a drawing | Eraser + Ctrl | Eraser + ⌘ | n/a | The eraser removes the whole object. |
## Watchlist and layouts

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Next / previous chart in a multi-chart layout | Tab  /  Shift + Tab | Tab  /  ⇧ + Tab | implemented |  |
| Next / previous watchlist symbol (single chart) | Tab  /  Shift + Tab | Tab  /  ⇧ + Tab | implemented |  |
| Next / previous watchlist symbol when the list is focused | ↓  or  Space  /  ↑  or  Shift + Space | ↓  or  Space  /  ↑  or  ⇧ + Space | implemented |  |
| Select all watchlist symbols | Ctrl + A | ⌘ + A | n/a | No multi-select on the watchlist yet. |
## Trading

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Buy at market | Shift + B | ⇧ + B | implemented |  |
| Sell at market | Shift + S | ⇧ + S | implemented |  |
| Buy limit at the price under the pointer | Shift + Alt + B | ⇧ + ⌥ + B | implemented |  |
| Sell limit at the price under the pointer | Shift + Alt + S | ⇧ + ⌥ + S | implemented |  |
| Open or close the order ticket | Shift + T | ⇧ + T | implemented |  |
| Open or close the DOM (price ladder) | Shift + D | ⇧ + D | n/a | This app has no Depth of Market ladder. |
| Place a limit from a DOM cell | Click a DOM cell | Click a DOM cell | n/a |  |
| Place a stop from a DOM cell | Ctrl + click a DOM cell | ⌘ + click a DOM cell | n/a |  |
| Center DOM data | Shift + Alt + C | ⇧ + ⌥ + C | n/a |  |
## Bar Replay

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Start or stop replay playback | Shift + ↓ | ⇧ + ↓ | implemented | Disabled during a live session. |
| Step forward one tick (one second) in replay | Shift + → | ⇧ + → | implemented | Disabled during a live session. |
## Desktop app only

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Open Settings in the TradingView desktop app | Ctrl + , | ⌘ + , | implemented | In this web app the same keys open chart settings. Browser tab shortcuts (Ctrl+T/N/W, Ctrl+1–9, F5, …) stay with the browser. |
| New tab, duplicate tab, new window, close, reload, tab switcher | Ctrl + T / U / N / W / R, Ctrl + Tab, Ctrl + 1–9 | ⌘ + T / U / N / W / R, Ctrl + Tab, ⌘ + 1–9 | n/a | Those keys belong to the browser, not this page. |
## Replay Trainer

| Action | Windows / Linux | Mac | Status | Notes |
|---|---|---|---|---|
| Flatten the open position | Shift + X | ⇧ + X | app | TradingView has no flatten shortcut. Was F. |
| Open the analytics dashboard | Shift + A | ⇧ + A | app | Was A, which now types into symbol search. |
| Journal the last trade | Shift + J | ⇧ + J | app | Was J. |
| Toggle 1-chart / 2-chart layout | Shift + L | ⇧ + L | app | Was L. Alt+L is log scale. |

## What changed from our old keys

These Replay Trainer-only keys used letters that TradingView uses to type a symbol or open a tool, so they moved to modifier combos TradingView does not use (except where TradingView already had the same action):

| Old key | Used to | Now |
|---|---|---|
| `B` / `S` | Buy / sell at market | `Shift+B` / `Shift+S` (this is also TradingView’s trading shortcut) |
| `F` | Flatten the position | `Shift+X` (TradingView has no flatten key; `Shift+F` is fullscreen) |
| `Space` | Pause / resume replay | `Shift+↓` play/pause, `Shift+→` step one tick (one second); both disabled in a live session. Space now steps the watchlist when that panel is focused. |
| `1` `2` `3` `4` jumped to 1m / 5m / 15m / 1h | Those digits now open the **Change interval** box (type `3` then `h` then Enter for 3 hours). A bare number is minutes. `,` opens the box with the current interval. `s` / `t` / `R` show a disabled hint. |
| `/` | Symbol search | `/` opens **Indicators**, like TradingView. Type a letter, or press `Ctrl+F` / `Ctrl+K`, to search. |
| `I` | Indicators | Type `I` starts a symbol search. Indicators are `/`. |
| `H` `T` `R` `G` `P` `E` | Tools | Use the Alt shortcuts (`Alt+H/T/F/…`) or the left toolbar. A letter now prefills symbol search. |
| `A` | Analytics | `Shift+A`. `Alt+A` creates an alert. |
| `J` | Journal the last trade | `Shift+J` |
| `L` | Toggle 1 / 2 charts | `Shift+L`. `Alt+L` is log scale. |
| `,` | Settings | `,` opens Change interval. Settings are `Ctrl+,` / `⌘+,`. |
| `?` | Shortcuts popover | Still opens the list, plus `Ctrl+/` / `⌘+/`, in a full Keyboard shortcuts dialog. |

`Alt+R` is reset chart (it used to be bound to the rectangle tool). Rectangle is `Alt+Shift+R`. `Alt+C` is a cross line, not the cursor.

