# React + Vite + Astryx migration plan

Goal: move the UI onto React 19 + Vite, using Astryx for new and migrated screens, **gradually**, without rewriting the trading core.

## What stays framework-free (React wraps these, never rewrites them)
`docs/engine.js` (replay, orders, fees, funding), `prop.js`, `indicators.js`, `intervals.js`, `live.js`, `analytics.js`,
`sync.js` (Turso), `hotkeys.js`, `layouts.js`, `templates.js`, `lightweight-charts.js`, the chart/drawing code in `app.js`,
`feedback.js` and `recap.js` (pure logic + canvas). They keep their plain `<script>` form and their paths.

## Layout
- `web/` is the Vite root (source). `web/index.html` is the page (was `docs/index.html`). `web/src/` is React (TSX).
- `docs/` stays the deploy folder. The build writes `docs/index.html` and `docs/ui/*` (React bundle + Astryx CSS).
  Legacy scripts, `style.css`, icons, fonts, `sw.js` and **`docs/data/` are untouched**, so the daily Action and `fetch.py`
  keep reading and writing `docs/data`. No workflow edit is needed.
- The build output is committed, so GitHub Pages (serves `docs/`) and Cloudflare Pages (output dir `docs`, build command
  optional `npm ci && npm run build`) both work with no server.
- `npm run dev` runs Vite with `docs/` as its public folder (legacy scripts + data served as-is).
- `tests/build_check.sh`: rebuild and fail if the committed `docs/index.html` / `docs/ui` are stale.

## How React and the legacy app talk
- Legacy code exposes `window.__rt` (already there). React screens read state and call actions through it.
- React registers `window.RTUI` (e.g. `RTUI.openFeedback()`). Legacy code calls `RTUI.x` when present, so each screen
  is switched over in one place, and the old DOM for that screen is deleted in the same commit.
- Legacy fires `rt:*` DOM events (`rt:ready`, `rt:session`, `rt:ended`) that React subscribes to.

## CSS
Astryx CSS is all in cascade layers (`reset, astryx-base, astryx-theme`). Unlayered legacy CSS would win over every
Astryx rule, so legacy `style.css` is loaded into a `legacy` layer placed before Astryx:
`@layer reset, legacy, astryx-base, astryx-theme;`. Legacy elements look the same (Astryx rules only hit Astryx classes).
The Astryx global reset is not applied to legacy markup. Theme: `neutral`, dark mode, with the app's TV palette as accent.

## Speed (mobile + Mac)
React + Astryx measured at about 190 KB gzip JS + 53 KB gzip CSS in a prototype. The chart and engine load first as
today. The React bundle is a deferred module, so it never blocks the first chart paint. Screens that are rarely opened
are split into lazy chunks. Deps: react, react-dom, @astryxdesign/core, @astryxdesign/theme-neutral, @stylexjs/stylex
(peer), and dev-only vite, @vitejs/plugin-react, @astryxdesign/cli, typescript.

## Stages
- **Stage 0**: update the stale e2e suites so all pass on current main. Add `tests/run_e2e.sh` (sync off).
  Also fix the blind-replay date leak (the axis, crosshair, and phone clock showed the date) and add `tests/blind_e2e.js`.
- **Stage A**: Vite + React 19 scaffold, `web/index.html`, an empty React root + bridge, and CSS layers. The app must look
  and behave exactly as before (screenshot parity), with all tests green.
- **Stage B**: one screen per commit, each with its e2e suites updated and green:
  1. Feedback modal + floating button
  2. Post-session summary + Export Recap Card button
  3. Journal / stats (analytics)
  4. Session setup (start) modal: markets, date/range, prop presets
  5. Settings modal
  6. Order ticket (last: drag SL/TP and hotkeys stay in the legacy chart code; only the ticket form moves)
- Merge to main (fast-forward) only when every suite passes and old-vs-new screenshots match.

## Not in scope
Accounts, billing, Supabase or Stripe. Paid services. Rewriting the chart, engine, drawings, or hotkeys.

## Status (Dec 4, 2026)
Moved to React + Astryx (web/src/screens): Feedback, Summary + recap, Analytics, Trade journal, Start dialog, Chart settings, Indicator + drawing settings (shared SchemaForm). Legacy #setModal removed.
Still legacy on purpose: the order ticket (#side). A React ticket is parked on branch `react-ticket-wip`: it makes Buy clickable ~600 ms later at startup (React host chunk must load before the ticket shows). Retry only with a much lighter ticket mount.
Service worker: the build writes docs/ui/precache.js (`self.RT_UI={hash,files}`); sw.js imports it, precaches every UI file and names its cache `rt-v28-<hash>`, so lazy screens work offline.
Sync fix: a fresh device keeps settings.ts = 0, so cloud settings win on first sync (sync_e2e covers it).
Phone: legend names are not tappable (body.mobile), so long-press/drag on the chart top is never stolen; settings open from the object tree.
