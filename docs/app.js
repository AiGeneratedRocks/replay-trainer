(() => {
'use strict';
try { if (window.Sync && Sync.sanitizeStorage) Sync.sanitizeStorage(localStorage); } catch (e) {}   // drop markup/bad shapes that arrived from the old shared cloud profile
const E = Engine, $ = id => document.getElementById(id);
const LS = { get(k, d) { try { const v = localStorage.getItem('rt.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('rt.' + k, JSON.stringify(v)); } catch (e) {} } };
const TZS = ['America/Chicago', 'America/New_York', 'America/Regina', 'Europe/London', 'Europe/Berlin', 'Asia/Tokyo', 'UTC'];
window.TZS = TZS;
const CHUNK = 7200, PREFETCH = 1800, HIST = 70 * 1440;
const MARKETS = { crypto: 'Crypto', forex: 'Forex', futures: 'Futures / Index' };
const TF_BASE = [60, 180, 300, 540, 900, 1320, 1620, 3600, 4860, 10800, 32400, 86400, 259200, 604800];
function tfName(tf) { return (window.Intervals ? Intervals.name(tf) : ((tf / 60) + 'm')); }
function parseFavTok(s) {
  if (s == null || s === '') return s;
  if (typeof s === 'number') return s;
  if (/^\d+$/.test(String(s))) return Number(s); // already stored as seconds (1m = 60)
  const spec = E.parseSpec(s);
  if (!spec) return s;
  return canonTf(spec);
}
function canonTf(spec) {
  if (!spec) return 60;
  if (typeof spec !== 'object') return parseFavTok(spec);
  if (spec.kind === 'tick') return spec.n + 'T';
  if (spec.kind === 'range') return spec.n + 'R';
  return spec.sec < 60 ? spec.sec + 's' : spec.sec;
}
function curSpec() { return E.parseSpec(settings.tf) || { kind: 'time', sec: 60 }; }
function tfStep() { return E.tfStep(settings.tf); }
function tfEq(a, b) {
  if (a === b) return true;
  const sa = E.parseSpec(a), sb = E.parseSpec(b);
  if (!sa || !sb || sa.kind !== sb.kind) return String(a) === String(b);
  if (sa.kind === 'time') return sa.sec === sb.sec;
  return sa.n === sb.n;
}
function needsHiRes() {
  const s = curSpec();
  return s.kind !== 'time' || s.sec < 60;
}
const CLEAN_IND = { pack: 'clean1', vol: false, vwap: false, levels: false, sessions: false,
  ma: [
    { type: 'ema', len: 9, color: '#8b93a7', on: false },
    { type: 'ema', len: 21, color: '#8b93a7', on: false },
    { type: 'ema', len: 50, color: '#8b93a7', on: false },
    { type: 'ema', len: 100, color: '#8b93a7', on: false },
    { type: 'ema', len: 200, color: '#8b93a7', on: false },
  ],
  bb: false, bbLen: 20, bbMult: 2, rsi: false, rsiLen: 14, rsiLevels: [30, 70], macd: false,
  keltner: false, kcLen: 20, kcMult: 1, kcAtr: 10,
  stoch: false, stochK: 3, stochD: 3, stochRsi: 14, stochLen: 14,
  fstoch: false, fK: 3, fD: 3, fRsi: 6, fLen: 9,
  ichi: false, ichiTenkan: 9, ichiKijun: 26, ichiSenkou: 52, ichiDisp: 26, ichiTenkanOn: false,
  watson: false, wH: 8, wMult: 3, wWin: 128 };
const SESS_SPEC = {
  asia: { h: 9, min: 0, tz: 'Asia/Tokyo', len: 6 * 3600, label: 'Tokyo open' },
  london: { h: 8, min: 0, tz: 'Europe/London', len: 7 * 3600, label: 'London open' },
  ny: { h: 9, min: 30, tz: 'America/New_York', len: 6.5 * 3600, label: 'New York open' },
};
const C = { up: '#089981', dn: '#f23645', acc: '#2962ff', warn: '#f0b44c' };

let insts = [], inst = null, S = null;
window.__rtHasSession = () => !!S;
const savedSettings = LS.get('settings', {});
const settings = Object.assign({ ts: 0, tz: 'America/Chicago', speed: 1, strict: false, tf: 60, sound: false, side: false, dock: false, tab: 'positions',
  ord: { type: 'market', sizeMode: 'size', size: 1, riskMode: 'pct', riskVal: 1, stopMode: 'price', sl: '', tp: '' } }, savedSettings);
settings.ord = Object.assign({ type: 'market', sizeMode: 'size', size: 1, riskMode: 'pct', riskVal: 1, stopMode: 'price', sl: '', tp: '' }, settings.ord);
settings.ind = Object.assign(JSON.parse(JSON.stringify(CLEAN_IND)), settings.ind || {});
settings.costs = Object.assign({ on: false, crypto: 0.1, forex: 3.5, futures: 2.25, cfd: 0, spread: 1, modes: {}, funding: { on: false, rate: 0.01, every: 8, mode: 'perp' } }, settings.costs || {});
settings.costs.modes = Object.assign({ crypto: 'pct', forex: 'unit', futures: 'unit', cfd: 'unit' }, settings.costs.modes || {});
settings.costs.funding = Object.assign({ on: false, rate: 0.01, every: 8, mode: 'perp' }, settings.costs.funding || {});
settings.look = Object.assign({}, (window.TVSET && TVSET.LOOK) || { up: '#2ebd85', dn: '#f6465d', grid: true, layout: 'single', tf2: 900, log: true }, settings.look || {});
settings.tfFav = settings.tfFav || [];
if (settings.tfFavV !== 2) {
  settings.tfFav = [...new Set([60, 180, 300, 900, 3600].concat(settings.tfFav))];
  settings.tfFavV = 2;
}
// A brand-new device keeps ts 0 for its defaults, so the cloud copy (the user's real settings) wins the first sync.
const freshDevice = !Object.keys(savedSettings).length;
if (!savedSettings.ind || savedSettings.ind.pack !== 'clean1') { settings.ind = JSON.parse(JSON.stringify(CLEAN_IND)); settings.ts = freshDevice ? 0 : Date.now(); }
if (settings.tab === 'naked') settings.tab = 'positions';
if (!settings.look.logTouched) settings.look.log = true;
if (settings.theme !== 'light' && settings.theme !== 'dark') settings.theme = 'dark';
settings.ticketPos = settings.ticketPos || null;
LS.set('settings', settings);
const account = new E.Account(LS.get('account', null));
let chart, series, markersApi, loop = null, tool = 'cursor', draw = emptyDraw(), trendStart = null, mouse = null, drag = null, aggTimes = [];
let pick = { market: 'any', sym: '' };

// ---------------- cloud sync glue (see sync.js) ----------------
// Each shared object carries a .ts (ms). We only bump it when its shared content really changed, so programmatic saves
// (e.g. after adopting the other device's data) never look like new edits.
const lastJ = {};
function stamp(name, obj, shared) {
  const j = JSON.stringify(shared(obj));
  if (lastJ[name] !== undefined && lastJ[name] !== j) obj.ts = Date.now();
  lastJ[name] = j;
}
const sharedSettings = o => ({ tz: o.tz, speed: o.speed, strict: o.strict, tf: o.tf, tfFav: o.tfFav, tfFavV: o.tfFavV, tfMenu: o.tfMenu, side: o.side, ticketPos: o.ticketPos, layoutMode: o.layoutMode, sync: o.sync, compare: o.compare, panes: o.panes, ord: o.ord, ind: o.ind, look: o.look, costs: o.costs, chal: o.chal, theme: o.theme, tzPinned: LS.get('tzPinned', false) });
const sharedAccount = a => ({ epoch: a.epoch, startBalance: a.startBalance, pos: a.pos, pending: a.pending, nextOrderId: a.nextOrderId, n: a.trades.length });
const sharedPlain = r => { const c = Object.assign({}, r); delete c.ts; return c; };
let cloud = { touch() {}, syncNow: async () => false, flush() {}, enabled: false };
const touchSync = () => cloud.touch();
const saveSettings = () => { stamp('settings', settings, sharedSettings); LS.set('settings', settings); touchSync(); };

const THEME_PAL = {
  dark:  { bg: '#131722', bg2: '#131722', grid: '#2a2e39', text: '#d1d4dc', cross: '#758696', border: '#2a2e39', meta: '#131722' },
  light: { bg: '#ffffff', bg2: '#ffffff', grid: '#e0e3eb', text: '#131722', cross: '#9598a1', border: '#e0e3eb', meta: '#ffffff' }
};
function themeName() { return settings.theme === 'light' ? 'light' : 'dark'; }
function themeColor(c) {
  if (!c || settings.theme !== 'light') return c;
  const m = String(c).match(/#([0-9a-fA-F]{6})/);
  if (!m) return c;
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.82) return c;
  const k = 0.45;
  const hex = x => ('0' + Math.round(x * k).toString(16)).slice(-2);
  return '#' + hex(r) + hex(g) + hex(b) + (String(c).length > 7 ? String(c).slice(7) : '');
}
function stockThemeColor(v, a, b) {
  if (v == null || v === '') return true;
  const x = String(v).toLowerCase();
  return x === String(a).toLowerCase() || x === String(b).toLowerCase();
}
function applyTheme(persist) {
  const t = themeName(), pal = THEME_PAL[t], other = THEME_PAL[t === 'light' ? 'dark' : 'light'];
  document.documentElement.classList.toggle('light', t === 'light');
  document.documentElement.style.colorScheme = t;
  document.body.classList.toggle('theme-light', t === 'light');
  document.body.classList.toggle('theme-dark', t !== 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = pal.meta;
  document.querySelectorAll('[data-theme]').forEach(el => el.setAttribute('data-theme', t));
  const L = settings.look || (settings.look = {});
  if (stockThemeColor(L.bg, other.bg, pal.bg) || stockThemeColor(L.bg, '#080b12', '#0b0e14') || stockThemeColor(L.bg, '#000000', '#f5f7fb')) { L.bg = pal.bg; L.bg2 = pal.bg2; }
  if (stockThemeColor(L.gridVColor, other.grid, pal.grid) || stockThemeColor(L.gridVColor, '#111826', '#f0f3fa')) L.gridVColor = pal.grid;
  if (stockThemeColor(L.gridHColor, other.grid, pal.grid) || stockThemeColor(L.gridHColor, '#111826', '#f0f3fa')) L.gridHColor = pal.grid;
  if (stockThemeColor(L.crossColor, other.cross, pal.cross) || stockThemeColor(L.crossColor, '#4c5a7a', pal.cross)) L.crossColor = pal.cross;
  L.themeText = pal.text;
  const light = t === 'light';
  const tb = document.getElementById('themeBtn');
  if (tb) { tb.setAttribute('aria-pressed', String(light)); tb.title = light ? 'Switch to dark mode' : 'Switch to light mode'; tb.classList.toggle('on', light); }
  document.querySelectorAll('#gmTheme [data-gm-theme]').forEach(el => el.classList.toggle('on', el.getAttribute('data-gm-theme') === t));
  try { window.dispatchEvent(new CustomEvent('rt-theme', { detail: t })); } catch (e) {}
  if (typeof applyLook === 'function' && chart) applyLook();
  if (typeof buildIndicatorSeries === 'function' && chart) { buildIndicatorSeries(); if (typeof updateIndicators === 'function') updateIndicators(true); }
  if (persist !== false) saveSettings();
}
function setTheme(name) { settings.theme = name === 'light' ? 'light' : 'dark'; applyTheme(true); }

const saveAccount = () => { journalWatch(); stamp('account', account, sharedAccount); LS.set('account', account.toJSON()); touchSync(); };

// drawings are kept per instrument: LS 'draw' = { v:2, by: { SYM: { h, tl, rect, fib, pos } }, ts }
function emptyDraw() { return { h: [], tl: [], ray: [], eline: [], info: [], xline: [], regr: [], hray: [], vl: [], ch: [], rect: [], circle: [], ellipse: [], tri: [], path: [], fib: [], fx: [], ffan: [], ftz: [], fcirc: [], fchan: [], gbox: [], gfan: [], gsq: [], pitch: [], pitchschiff: [], pitchmod: [], pitchin: [], xabcd: [], abcd: [], hs: [], brush: [], hi: [], plab: [], call: [], pos: [], txt: [], emo: [] }; }
function normDraw(d) { return Object.assign(emptyDraw(), d || {}); }
function drawStore() {
  const d = LS.get('draw', null);
  if (d && d.v === 2) return d;
  const by = {}; if (d && d.sym) by[String(d.sym).replace(/-\d+$/, '')] = { h: d.h || [], tl: d.tl || [] };
  return { v: 2, by, ts: (d && d.ts) || 0 };
}
function drawFor(sym) { return normDraw(drawStore().by[sym]); }

// ---------------- helpers ----------------
// Static data layer: docs/data/index.json + docs/data/<SYM>/<YYYY-MM-DD>.json.gz (UTC days, rows [t,o,h,l,c,v])
const dayCache = new Map();
// ?data=<url> is only honoured for a relative path on this site or https://data.steadwellsupply.com (a link must not point the app at someone else's index)
function dataOverrideOk(b) {
  try { const u = new URL(b, location.href); return u.origin === location.origin || (u.protocol === 'https:' && u.hostname === 'data.steadwellsupply.com'); } catch (e) { return false; }
}
// data root: docs/data/ by default, or RT_DATA.DATA_BASE_URL (an R2 / static bucket), or ?data=<url> for one visit
let DATA_BASE = (() => {
  let b = ''; try { b = new URLSearchParams(location.search).get('data') || ''; } catch (e) {}
  if (b && !dataOverrideOk(b)) { console.warn('ignoring ?data= override (only this site or data.steadwellsupply.com)'); b = ''; }
  b = b || (window.RT_DATA && window.RT_DATA.DATA_BASE_URL) || 'data/';
  return b.endsWith('/') ? b : b + '/';
})();
const dataUrl = path => DATA_BASE + path;
async function gunzipJSON(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0x1f && u8[1] === 0x8b) return JSON.parse(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  return JSON.parse(new TextDecoder().decode(buf));   // server already un-gzipped it
}
// optional proxy: futures with short history (Yahoo ~30 days) can fill older days from a CFD on the same index/commodity
// (ES <- US500 CFD, NQ <- US Tech 100, CL <- WTI, GC <- gold spot). Off by default; labelled when used.
function applyProxy() {
  for (const i of insts) {
    if (!i.proxy) continue;
    if (!i._own) i._own = i.days.slice();
    const px = insts.find(x => x.sym === i.proxy), own = new Set(i._own);
    i._proxyDays = px && settings.proxyFill ? new Set(px.days.filter(d => !own.has(d))) : new Set();
    i._proxyFile = px ? px.file : null;
    i.days = i._proxyDays.size ? [...own, ...i._proxyDays].sort() : i._own.slice();
  }
}
const isProxyDay = (i, day) => !!(i && i._proxyDays && i._proxyDays.has(day));
async function loadDay(i, day) {
  if (!i.days.includes(day)) return [];
  const key = i.sym + '|' + day;
  if (!dayCache.has(key)) {
    dayCache.set(key, (async () => {
      let lastErr;
      for (let k = 0; k < 3; k++) { try { const r = await fetch(dataUrl(`${isProxyDay(i, day) ? i._proxyFile : i.file}/${day}.json.gz`)); if (!r.ok) throw new Error('HTTP ' + r.status); return E.unpack(await gunzipJSON(await r.arrayBuffer())); } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 400 * (k + 1))); } }
      dayCache.delete(key); throw lastErr;
    })());
    if (dayCache.size > 120) dayCache.delete(dayCache.keys().next().value);
  }
  return dayCache.get(key);
}
function kindDays(i, kind) {
  if (!i) return [];
  if (kind === '1s') return i.secDays || [];
  if (kind === 'trd') return i.trdDays || [];
  return (i.tfDays && i.tfDays[kind]) || [];
}
async function loadKindDay(i, day, kind) {
  const key = i.sym + '|' + kind + '|' + day;
  if (!dayCache.has(key)) {
    dayCache.set(key, (async () => {
      let lastErr;
      for (let k = 0; k < 3; k++) {
        try {
          const r = await fetch(dataUrl(`${i.file}/${kind}/${day}.json.gz`));
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return E.unpack(await gunzipJSON(await r.arrayBuffer()));
        } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 400 * (k + 1))); }
      }
      dayCache.delete(key); throw lastErr;
    })());
    if (dayCache.size > 200) dayCache.delete(dayCache.keys().next().value);
  }
  return dayCache.get(key);
}
const dayStr = t => new Date(t * 1000).toISOString().slice(0, 10);
async function rowsFrom(sym, t0, t1) {
  const i = insts.find(x => x.sym === sym), out = [];
  for (let d = Math.floor(t0 / 86400) * 86400; d <= t1; d += 86400) for (const r of await loadDay(i, dayStr(d))) if (r[0] >= t0 && r[0] < t1) out.push(r);
  return out;
}
async function rowsBefore(sym, before, limit) {
  const i = insts.find(x => x.sym === sym), days = [];
  for (let d = Math.floor(before / 86400) * 86400, n = 0; n < 90 && days.length * 1200 < limit; d -= 86400, n++) { const day = dayStr(d); if (i.days.includes(day)) days.push(day); }
  days.reverse(); const out = [];
  for (let k = 0; k < days.length; k += 8) {
    const part = await Promise.all(days.slice(k, k + 8).map(day => loadDay(i, day)));
    for (const rows of part) for (const r of rows) if (r[0] < before) out.push(r);
  }
  return out.slice(-limit);
}
// Older than the 1-minute window, kept as 1-hour candles so the daily and weekly read has enough history
// without holding every minute. Dropped from the cache after it is rolled up.
async function loadHourly(Sess) {
  const i = insts.find(x => x.sym === Sess.sym); if (!i) return;
  const cut = Sess.hist.length ? Sess.hist[0].t : Sess.start;
  const days = i.days.filter(d => d < dayStr(cut)), hourly = [];
  for (let k = 0; k < days.length; k += 8) {
    if (S !== Sess) return;
    const part = await Promise.all(days.slice(k, k + 8).map(async day => {
      const rows = await loadDay(i, day); dayCache.delete(i.sym + '|' + day); return E.aggregate(toBars(rows), 3600);
    }));
    for (const bars of part) for (const b of bars) if (b.t < cut) hourly.push(b);
  }
  if (S !== Sess) return;
  Sess.hourly = hourly;
  if (typeof settings.tf === 'number' && settings.tf >= 3600 && settings.tf % 3600 === 0) setChartData();
  updateChart2(true);
}
const toBars = rows => rows.map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
// Practice replay hides the calendar date until the session ends. Live sessions are "today" and may show it.
const blind = () => !!(S && !S.ended && !S.live);
function fmtTime(t, o) {
  const opt = Object.assign({ timeZone: settings.tz, hourCycle: 'h23' }, o || {});
  if (blind()) {
    delete opt.year; delete opt.month; delete opt.day; delete opt.era; delete opt.dateStyle;
    if (!Object.keys(opt).some(k => k !== 'timeZone' && k !== 'hourCycle')) opt.weekday = 'short';
  }
  return new Intl.DateTimeFormat('en-US', opt).format(new Date(t * 1000));
}
const hhmm = t => fmtTime(t, { hour: '2-digit', minute: '2-digit' });
const full = t => fmtTime(t, { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
function tickLabel(time, type) {
  if (type >= 3) return hhmm(time);
  if (blind()) return fmtTime(time, { weekday: 'short' });
  return fmtTime(time, { month: 'short', day: '2-digit' });
}
const timeLabel = t => full(t);
function pokeTimeFormat() {
  const b = blind();
  if (pokeTimeFormat.last === b) return;
  pokeTimeFormat.last = b;
  const patch = {
    localization: { timeFormatter: t => timeLabel(t) },
    timeScale: { tickMarkFormatter: (time, type) => tickLabel(time, type) },
  };
  try { if (chart) chart.applyOptions(patch); } catch (e) {}
  try { if (chart2) chart2.applyOptions(patch); } catch (e) {}
  try { if (inst && window.TVUI && TVUI.showDetail) TVUI.showDetail(inst.sym); } catch (e) {}
  try { if (settings.tab === 'history') renderDock(); } catch (e) {}
  try { if ($('rpData') && !$('rpData').hidden) renderDataWindow(); } catch (e) {}
}
const dec = () => { const p = settings.look && settings.look.precision; if (p != null && p !== '' && p !== 'default') return Number(p); return inst ? inst.dec : 2; };
const money = (v, sign) => (v < 0 ? '-$' : (sign && v > 0 ? '+$' : '$')) + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const px = v => v == null || !isFinite(v) ? '-' : v.toFixed(dec());
const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const num = id => { const el = $(id); if (!el) return null; const v = el.value.trim(); return v === '' ? null : Number(v); };
const fieldNum = s => { const v = String(s ?? '').trim(); return v === '' ? null : Number(v); };
const rnd = v => Number(v.toFixed(dec()));   // display/drawing precision (a chart setting)
const xrnd = v => Number(Number(v).toFixed(inst && inst.dec != null ? inst.dec : 2));   // execution prices: always the instrument's own decimals, never the display setting
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dur = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`; };
const icon = (n, s) => Icons.svg(n, s || 16);
const lastPrice = () => S ? (S.forming ? S.forming.c : (S.idx > 0 ? S.bars[S.idx - 1].c : S.last)) : null;
const nowT = () => { if (!S) return 0; const b = S.bars[S.idx], bt = b ? b.t + S.tick : null; if (S.live) { const lt = S.liveT || S.start; return bt != null && bt < lt ? bt : lt; } return bt != null ? bt : S.start; };
const started = () => !!S && (S.idx > 0 || !!S.forming);
function tfMenuState() {
  return Intervals.loadMenu(Object.assign({}, settings.tfMenu || {}, { fav: (settings.tfFav && settings.tfFav.length) ? settings.tfFav : undefined }));
}
function saveTfMenu(st) {
  settings.tfFav = st.fav.slice();
  settings.tfMenu = { hidden: st.hidden, custom: st.custom, collapsed: st.collapsed, ts: st.ts || Date.now() };
  saveSettings(); renderTfs();
}
function tfList() {
  const st = tfMenuState();
  const nums = Intervals.allTime().map(i => i.sec).concat((st.custom || []).filter(v => typeof v === 'number'), (st.fav || []).filter(v => typeof v === 'number'), typeof settings.tf === 'number' ? settings.tf : 0, settings.look.tf2 || 0);
  return [...new Set(nums)].filter(v => v >= 60).sort((a, b) => a - b);
}
function renderTfs() {
  const box = $('tfs'); if (!box) return;
  const st = tfMenuState(), fav = (st.fav || []).slice();
  if (settings.tf != null && !fav.some(f => tfEq(f, settings.tf) || tfName(f) === tfName(settings.tf))) fav.push(settings.tf);
  box.innerHTML = fav.map(tf => `<button type="button" data-tf="${esc(String(tf))}">${tfName(tf)}</button>`).join('') +
    '<input id="tfCustom" hidden placeholder="81m" title="Custom timeframe" autocomplete="off">';
  const lbl = $('tfMenuLbl'); if (lbl) lbl.textContent = tfName(settings.tf);
  if (window.TVLAY) TVLAY.onMainInterval(settings.tf);
  document.querySelectorAll('#tfs button').forEach(b => b.classList.toggle('on', tfEq(b.dataset.tf, settings.tf)));
  applySecondsVisible();
}
function rememberInterval(sec) {
  const spec = typeof sec === 'number'
    ? (sec < 60 ? { kind: 'time', sec, id: sec + 's' } : { kind: 'time', sec })
    : E.parseSpec(sec);
  const tok = spec ? canonTf(spec) : sec;
  if (tok == null || tok === '') return;
  const st = tfMenuState();
  const inCat = Intervals.SECTIONS.some(s => s.items.some(i => tfEq(i.id || i.sec, tok)));
  if (!inCat && !(st.custom || []).some(c => tfEq(c, tok))) { saveTfMenu(Intervals.addCustom(st, tok)); return; }
  if (!(tfMenuState().fav || []).some(f => tfEq(f, tok))) saveTfMenu(Intervals.toggleFav(tfMenuState(), tok));
}
function setTf(sec) {
  if (typeof sec === 'number' && isFinite(sec) && sec >= 1) {
    settings.tf = sec < 60 ? sec + 's' : sec;
    renderTfs(); saveSettings(); if (S) setChartData(); refresh();
    if ($('tfMenu') && !$('tfMenu').hidden) renderTfMenu();
    return;
  }
  const spec = E.parseSpec(sec);
  if (!spec) { toast('warn', 'Interval', 'Unknown interval.'); return; }
  settings.tf = canonTf(spec);
  renderTfs(); saveSettings(); if (S) setChartData(); refresh();
  if ($('tfMenu') && !$('tfMenu').hidden) renderTfMenu();
}
function renderTfMenu() {
  const menu = $('tfMenu'); if (!menu) return;
  const st = tfMenuState(), cur = settings.tf;
  let h = '';
  for (const sec of Intervals.SECTIONS) {
    const open = !st.collapsed[sec.id];
    h += `<div class="sec-h" data-sec="${sec.id}"><span>${sec.name}</span><span class="ch">${open ? '▾' : '▸'}</span></div>`;
    if (!open) continue;
    if (sec.reason && (sec.id === 'ticks' || sec.id === 'seconds' || sec.id === 'ranges')) h += `<div class="why">${esc(sec.reason)}</div>`;
    for (const it of Intervals.visibleItems(sec, st)) {
      const key = Intervals.itemKey(it), tok = it.id || it.sec, on = tfEq(tok, cur), star = (st.fav || []).some(f => tfEq(f, tok));
      h += `<button class="row ${on ? 'on' : ''} ${it.avail ? '' : 'dis'}" data-tf="${esc(String(tok))}" data-key="${esc(String(key))}" ${it.avail ? '' : 'disabled'}>
        <span class="grow">${esc(it.label)}</span>
        <span class="star ${star ? 'on' : ''}" data-star="${esc(String(tok))}" title="Favourite">★</span>
        <span class="hide" data-hide="${esc(String(key))}" title="Hide">×</span>
      </button>`;
    }
  }
  const customs = (st.custom || []).filter(sec => !Intervals.allTime().some(i => i.sec === sec));
  if (customs.length) {
    h += `<div class="sec-h" data-sec="custom"><span>CUSTOM</span><span class="ch">▾</span></div>`;
    for (const sec of customs) {
      h += `<button class="row ${tfEq(sec, cur) ? 'on' : ''}" data-tf="${esc(String(sec))}" data-key="${esc(String(sec))}"><span class="grow">${esc(tfName(sec))}</span>
        <span class="star ${(st.fav || []).some(f => tfEq(f, sec)) ? 'on' : ''}" data-star="${esc(String(sec))}">★</span></button>`;
    }
  }
  h = `<div class="add"><b>Type your own</b>
    <div class="addrow"><input id="tfAddN" type="text" placeholder="22, 81m, 9h, 5s, 10T" autocomplete="off" spellcheck="false">
      <button type="button" id="tfAddGo">Add</button></div>
    <div class="why">A bare number is minutes, same as TradingView. 22 is 22 minutes. Add s, h, D, W, M, T or R when you need them.</div>
  </div>` + h;
  menu.innerHTML = h;
  const add = $('tfAddN');
  if (add) add.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); document.getElementById('tfAddGo').click(); } });
}
function openTfMenu() {
  const menu = $('tfMenu'), btn = $('tfMenuBtn'); if (!menu || !btn) return;
  if (!menu.hidden) { menu.hidden = true; btn.classList.remove('open'); return; }
  renderTfMenu();
  const r = btn.getBoundingClientRect();
  menu.style.left = Math.min(r.left, innerWidth - 300) + 'px';
  menu.style.top = (r.bottom + 6) + 'px';
  menu.hidden = false; btn.classList.add('open');
  const add = $('tfAddN'); if (add) add.focus();
}
function closeTfMenu() { const m = $('tfMenu'); if (m) m.hidden = true; $('tfMenuBtn') && $('tfMenuBtn').classList.remove('open'); }


// ---------------- toasts + sound ----------------
let actx = null;
function beep(seq) {
  if (!settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    for (const [f, d] of seq) { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.type = 'sine'; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.start(t); o.stop(t + d + 0.02); t += d * 0.9; }
  } catch (e) {}
}
const SND = { fill: [[620, 0.09]], win: [[660, 0.1], [880, 0.16]], loss: [[420, 0.12], [300, 0.2]], info: [[540, 0.08]] };
function toast(kind, title, msg) {
  const col = { win: C.up, loss: C.dn, info: C.acc, warn: C.warn, error: C.dn }[kind] || C.acc;
  const ic = { win: 'check', loss: 'circle-alert', info: 'info', warn: 'info', error: 'circle-alert' }[kind] || 'info';
  const el = document.createElement('div'); el.className = 'toast'; el.style.setProperty('--c', col);
  el.innerHTML = `<span class="ti">${icon(ic, 18)}</span><div><b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ''}</div>`;
  $('toasts').appendChild(el);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, kind === 'error' ? 4000 : 2200);
  if (SND[kind] || kind === 'error') beep(SND[kind] || SND.loss);
}

// ---------------- chart ----------------
function initChart() {
  chart = LightweightCharts.createChart($('chart'), {
    autoSize: true,
    layout: { background: { color: '#131722' }, textColor: '#d1d4dc', fontFamily: 'Trebuchet MS, sans-serif', fontSize: 11, attributionLogo: false },
    grid: { vertLines: { color: '#2a2e39' }, horzLines: { color: '#2a2e39' } },
    rightPriceScale: { borderColor: '#2a2e39', scaleMargins: { top: 0.1, bottom: 0.16 } },
    timeScale: { borderColor: '#2a2e39', timeVisible: true, secondsVisible: true, rightOffset: 12, barSpacing: 9,
      tickMarkFormatter: (time, type) => tickLabel(time, type) },
    localization: { timeFormatter: t => timeLabel(t) },
    crosshair: { mode: 0, vertLine: { color: '#9598a1', labelBackgroundColor: '#131722' }, horzLine: { color: '#9598a1', labelBackgroundColor: '#131722' } },
  });
  const ctype = (settings.look && settings.look.ctype) || 'candles';
  series = chart.addSeries(seriesCtor(ctype), { upColor: C.up, downColor: C.dn, borderVisible: false, wickUpColor: C.up, wickDownColor: C.dn });
  markersApi = LightweightCharts.createSeriesMarkers(series, []);
  attachAutoscale(series); applySeriesLook();
  chart.subscribeClick(onChartClick);
  chart.subscribeCrosshairMove(p => { mouse = p.point || null; renderDataWindow(p && p.time); });
  $('chart').addEventListener('contextmenu', onContext);
  let lp = null;   // long-press (touch) opens the same menu as right-click
  $('chart').addEventListener('touchstart', e => { if (e.touches.length !== 1) return clearTimeout(lp); const t = e.touches[0], x0 = t.clientX, y0 = t.clientY;
    lp = setTimeout(() => { onContext({ clientX: x0, clientY: y0, preventDefault() {} }); if (navigator.vibrate) navigator.vibrate(12); }, 550);
    $('chart')._lp = { x0, y0 }; }, { passive: true });
  $('chart').addEventListener('touchmove', e => { const t = e.touches[0], p = $('chart')._lp; if (p && Math.hypot(t.clientX - p.x0, t.clientY - p.y0) > 9) clearTimeout(lp); }, { passive: true });
  ['touchend', 'touchcancel'].forEach(n => $('chart').addEventListener(n, () => clearTimeout(lp), { passive: true }));
  requestAnimationFrame(frame);
}
let hiRes = { key: '', src: null, approx: false, kind: '', ready: false };
function incForInst() { return Math.pow(10, -(inst && inst.dec != null ? inst.dec : 2)); }
function setApproxBanner(on) {
  let el = $('approxNote');
  if (!el) {
    el = document.createElement('div'); el.id = 'approxNote';
    const area = $('chartarea'); if (area) area.appendChild(el); else return;
  }
  if (!on) { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = 'Approximate — this interval is simulated from 1-minute bars (no tick or 1-second file for this day / market).';
}
function applySecondsVisible() {
  if (!chart) return;
  try { chart.applyOptions({ timeScale: { secondsVisible: true, timeVisible: true } }); } catch (e) {}
}
async function loadHiResForSession() {
  if (!S || !inst) return;
  const spec = curSpec();
  if (spec.kind === 'time' && spec.sec >= 60) {
    hiRes = { key: '1m', src: null, approx: false, kind: '1m', ready: true };
    setApproxBanner(false);
    return;
  }
  let kind = '1s';
  if (spec.kind === 'tick') kind = spec.n === 1 ? 'trd' : (spec.n + 'T');
  if (spec.kind === 'range') kind = spec.n === 1 ? 'trd' : (spec.n + 'R');
  const daysNeeded = new Set();
  const t0 = (S.hist && S.hist.length) ? S.hist[0].t : S.start;
  const lastBar = S.bars && S.bars.length ? S.bars[S.bars.length - 1].t : (nowT() || S.start);
  for (let d = Math.floor(t0 / 86400) * 86400; d <= lastBar; d += 86400) daysNeeded.add(dayStr(d));
  const key = inst.sym + '|' + kind + '|' + [...daysNeeded].sort().join(',');
  if (hiRes.key === key && hiRes.ready) { setApproxBanner(hiRes.approx); return; }
  const parts = [];
  let approx = false;
  for (const day of [...daysNeeded].sort()) {
    const has = kindDays(inst, kind).includes(day);
    const has1s = kindDays(inst, '1s').includes(day);
    const hasTrd = kindDays(inst, 'trd').includes(day);
    try {
      if (has) {
        parts.push(...(await loadKindDay(inst, day, kind)));
        if (kind === '1s' && (inst.secApproxDays || []).includes(day)) approx = true;
      }
      else if ((spec.kind === 'tick' || spec.kind === 'range') && spec.n === 1 && hasTrd) { parts.push(...(await loadKindDay(inst, day, 'trd'))); }
      else if (has1s && spec.kind === 'time') { parts.push(...(await loadKindDay(inst, day, '1s'))); }
      else if (inst.days.includes(day)) {
        parts.push(...E.secondsFromMinuteBars(toBars(await loadDay(inst, day))));
        approx = true;
      }
    } catch (e) {
      if (inst.days.includes(day)) {
        try { parts.push(...E.secondsFromMinuteBars(toBars(await loadDay(inst, day)))); approx = true; } catch (e2) {}
      }
    }
  }
  const src = parts.map(b => {
    if (b && b.t != null && (b.p != null || b.c != null || b.o != null)) return b;
    if (Array.isArray(b)) return { t: b[0], o: b[1], h: b[2], l: b[3], c: b[4], v: b[5] };
    return b;
  });
  hiRes = { key, src, approx, kind, ready: true };
  setApproxBanner(approx);
}
function barsFromHiRes(spec, until) {
  if (!hiRes.src) return [];
  const untilT = until != null ? until : nowT();
  const isTrades = hiRes.kind === 'trd' || (hiRes.src[0] && hiRes.src[0].p != null && hiRes.src[0].c == null);
  const src = [];
  for (const b of hiRes.src) { if ((b.t || 0) <= untilT) src.push(b); else break; }
  if (isTrades) return E.barsFromTrades(src, Object.assign({}, spec, { inc: incForInst() }));
  if (spec.kind === 'time') return E.aggregate(src, spec.sec);
  return src;
}
function barsForChart(tf) {
  const step = (typeof tf === 'number') ? tf : tfStep();
  const recent = S.hist.concat(S.bars.slice(0, S.idx));
  if (typeof step === 'number' && step >= 3600 && step % 3600 === 0 && S.hourly && S.hourly.length && recent.length) {
    const cut = E.bucket(recent[0].t, step);
    return S.hourly.filter(b => E.bucket(b.t, step) < cut).concat(recent);
  }
  const need = Math.min(recent.length, Math.max(4000, Math.ceil((step || 60) / 60) * 320));
  return recent.slice(-need);
}
function haConvert(bars) {
  const out = []; let ho, hc;
  for (const b of bars) {
    const close = (b.o + b.h + b.l + b.c) / 4, open = ho == null ? (b.o + b.c) / 2 : (ho + hc) / 2;
    out.push({ t: b.t, o: open, h: Math.max(b.h, open, close), l: Math.min(b.l, open, close), c: close });
    ho = open; hc = close;
  }
  return out;
}
function toPoint(b, prev) {
  const ctype = (settings.look.ctype || 'candles');
  if (ctype === 'line' || ctype === 'area') return { time: b.t, value: b.c };
  const pt = { time: b.t, open: b.o, high: b.h, low: b.l, close: b.c };
  if (window.TVSET) TVSET.colorPoint(pt, b, prev, settings.look, ctype);
  return pt;
}
function chartPoints(agg) {
  const src = (settings.look.ctype || 'candles') === 'ha' ? haConvert(agg) : agg;
  return src.map((b, i) => toPoint(b, src[i - 1]));
}
function seriesCtor(ctype) {
  const L = LightweightCharts;
  if (ctype === 'bars') return L.BarSeries;
  if (ctype === 'line') return L.LineSeries;
  if (ctype === 'area') return L.AreaSeries;
  return L.CandlestickSeries;
}
function attachAutoscale(s) {
  s.applyOptions({ autoscaleInfoProvider: orig => {
    const r = orig(); if (!r || !S) return r;
    const ps = descriptors().map(d => d.price).filter(v => v != null && isFinite(v));
    if (!ps.length) return r;
    return { priceRange: { minValue: Math.min(r.priceRange.minValue, ...ps), maxValue: Math.max(r.priceRange.maxValue, ...ps) }, margins: r.margins };
  } });
}
function applySeriesLook() {
  if (!series) return;
  const L = settings.look, ctype = L.ctype || 'candles';
  if (window.TVSET) series.applyOptions(TVSET.seriesLook({ lastValueVisible: true, priceLineVisible: true }, L, ctype));
  else if (ctype === 'line') series.applyOptions({ color: L.up, lineWidth: 2, lastValueVisible: true, priceLineVisible: true });
  else if (ctype === 'area') series.applyOptions({ lineColor: L.up, topColor: L.up + '66', bottomColor: L.up + '10', lineWidth: 2 });
  else series.applyOptions({ upColor: L.up, downColor: L.dn, wickUpColor: L.up, wickDownColor: L.dn, borderUpColor: L.up, borderDownColor: L.dn, borderVisible: ctype === 'bars' });
  series.applyOptions({ priceFormat: { type: 'price', precision: dec(), minMove: Math.pow(10, -dec()) } });
}
function remakeSeries() {
  if (!chart) return;
  for (const l of dayLines) { try { series.removePriceLine(l); } catch (e) {} } dayLines = []; updateDayLines._s = '';
  try { if (markersApi) markersApi.setMarkers([]); } catch (e) {}
  try { chart.removeSeries(series); } catch (e) {}
  const ctype = settings.look.ctype || 'candles';
  series = chart.addSeries(seriesCtor(ctype), {});
  markersApi = LightweightCharts.createSeriesMarkers(series, []);
  attachAutoscale(series); applySeriesLook();
  if (S) setChartData(); else { try { series.setData([]); } catch (e) {} }
}
function applyAgg(agg, snap) {
  aggTimes = agg.map(b => b.t); chartBars = agg.slice();
  series.setData(chartPoints(agg));
  S.lastCandle = agg[agg.length - 1] || null;
  applySeriesLook(); applySecondsVisible();
  if (snap !== false) {
    const n = aggTimes.length;
    chart.timeScale().setVisibleLogicalRange({ from: n - 110, to: n + 14 });
  }
  updateMarkers(); updateIndicators(true); updateChart2(true); if (typeof updateCompare === 'function') updateCompare(); if (window.TVLAY) TVLAY.refreshPanes();
}
function setChartData() {
  if (!S) { try { series.setData([]); } catch (e) {} chartBars = []; updateIndicators(true); setApproxBanner(false); return; }
  if (needsHiRes()) {
    const gen = (setChartData._g = (setChartData._g || 0) + 1);
    loadHiResForSession().then(() => {
      if (setChartData._g !== gen || !S) return;
      applyAgg(barsFromHiRes(curSpec(), nowT()));
    }).catch(e => toast('error', 'Interval', e.message || String(e)));
    return;
  }
  setApproxBanner(false);
  applyAgg(E.aggregate(barsForChart(tfStep()), tfStep()));
  if (S.forming) pushForming();
}
function barsForForming(tf) { const step = (typeof tf === 'number') ? tf : tfStep(); const n = Math.min(S.idx, Math.ceil(step / 60) + 2); return S.bars.slice(S.idx - n, S.idx); }
function pushForming() {
  if (needsHiRes()) {
    if (!hiRes.ready) return;
    const agg = barsFromHiRes(curSpec(), nowT());
    if (!agg.length) return;
    const c = agg[agg.length - 1];
    S.lastCandle = c;
    if (!aggTimes.length || c.t > aggTimes[aggTimes.length - 1] || agg.length !== chartBars.length) {
      aggTimes = agg.map(b => b.t); chartBars = agg.slice();
      try { series.setData(chartPoints(agg)); } catch (e) {}
    } else {
      chartBars[chartBars.length - 1] = c;
      const pts = chartPoints(chartBars);
      try { series.update(pts[pts.length - 1]); } catch (e) { try { series.setData(pts); } catch (e2) {} }
    }
    updateIndicators(false); updateChart2(false);
    return;
  }
  const c = E.formingCandle(barsForForming(tfStep()), S.forming, tfStep());
  S.lastCandle = c;
  if (!aggTimes.length || c.t > aggTimes[aggTimes.length - 1]) aggTimes.push(c.t);
  const lb = chartBars[chartBars.length - 1]; if (lb && lb.t === c.t) chartBars[chartBars.length - 1] = c; else if (!lb || c.t > lb.t) chartBars.push(c);
  const pts = chartPoints(chartBars);
  try { series.update(pts[pts.length - 1]); } catch (e) { try { series.setData(pts); } catch (e2) {} }
  updateIndicators(false); updateChart2(false);
}
function updateMarkers() {
  if (!S) { markersApi.setMarkers([]); return; }
  const tf = tfStep(), m = [], b = t => E.bucket(t, tf);
  for (const t of account.trades.filter(t => t.sessionId === S.id)) {
    const long = t.side === 'long';
    m.push({ time: b(t.entryTime), position: long ? 'belowBar' : 'aboveBar', shape: long ? 'arrowUp' : 'arrowDown', color: long ? C.up : C.dn, text: '' });
    m.push({ time: b(t.exitTime), position: long ? 'aboveBar' : 'belowBar', shape: 'circle', color: t.pnl >= 0 ? C.up : C.dn, text: money(t.pnl, true) });
  }
  const p = account.pos;
  if (p && p.sessionId === S.id) m.push({ time: b(p.entryTime), position: p.side === 'long' ? 'belowBar' : 'aboveBar', shape: p.side === 'long' ? 'arrowUp' : 'arrowDown', color: p.side === 'long' ? C.up : C.dn, text: '' });
  m.sort((a, c) => a.time - c.time);
  markersApi.setMarkers(m);
}

// ---------------- indicators, levels, session shading ----------------
let chartBars = [], indS = {}, dayLines = [], indSig = '', indLast = 0;
const offCache = new Map();
function tzMinutes(t, tz) {
  const k = tz + Math.floor(t / 3600); let off = offCache.get(k);
  if (off == null) { off = E.tzOffsetMs(t * 1000, tz) / 1000; if (offCache.size > 20000) offCache.clear(); offCache.set(k, off); }
  return Math.floor(((t + off) % 86400 + 86400) % 86400 / 60);
}
// trading-day key: crypto = UTC day; everything else rolls at 17:00 New York (the FX/futures convention)
function dayKey(t) {
  if (!inst || inst.market === 'crypto') return Math.floor(t / 86400);
  const m = tzMinutes(t, 'America/New_York'); return Math.floor((t - m * 60 + 7 * 3600 + 12 * 3600) / 86400);
}
function indPanes() { const p = []; const I = settings.ind; if (I.rsi) p.push('rsi'); if (I.stoch || I.fstoch) p.push('stoch'); if (I.macd) p.push('macd'); return p; }
function buildIndicatorSeries() {
  for (const k of Object.keys(indS)) { try { chart.removeSeries(indS[k]); } catch (e) {} }
  indS = {};
  while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1);
  const I = settings.ind, L = LightweightCharts, base = { lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false };
  const vis = key => !window.TVSET || TVSET.visibleOnTf(I.vis && I.vis[key], settings.tf);
  const sty = (id, opt) => {
    if (!window.TVSET) return opt;
    const st = TVSET.plotStyle(I, id, opt);
    let color = st.color || opt.color;
    if (st.op != null && st.op < 100 && color && color[0] === '#' && color.length === 7) color = color + Math.round(st.op * 2.55).toString(16).padStart(2, '0');
    return Object.assign({}, opt, { color, lineWidth: st.width || opt.lineWidth, lineStyle: st.style != null ? st.style : opt.lineStyle, lastValueVisible: !!(st.label !== false && opt.lastValueVisible), title: opt.title });
  };
  const line = (id, opt, pane) => { const o = Object.assign({}, base, sty(id, opt)); if (!pane) o.autoscaleInfoProvider = () => null; indS[id] = chart.addSeries(L.LineSeries, o, pane); };
  if (I.sessions) { indS.sess = chart.addSeries(L.AreaSeries, Object.assign({}, base, { priceScaleId: 'sess', lineWidth: 1, lineColor: 'rgba(0,0,0,0)', topColor: 'rgba(0,0,0,0)', bottomColor: 'rgba(0,0,0,0)', autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 1 } }) })); chart.priceScale('sess').applyOptions({ scaleMargins: { top: 0, bottom: 0 }, visible: false }); }
  if (I.vol && vis('vol')) { indS.vol = chart.addSeries(L.HistogramSeries, Object.assign({}, base, { priceScaleId: 'vol', priceFormat: { type: 'volume' } })); chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 }, visible: false }); }
  I.ma.forEach((m, i) => { if (m.on && vis('ma' + i)) line('ma' + i, { color: m.color, lineWidth: m.step ? 2 : 1.5, lineType: m.step ? 1 : 0, title: (m.type === 'ema' ? 'EMA ' : 'SMA ') + m.len }); });
  if (I.vwap && vis('vwap')) line('vwap', { color: '#36c5f0', lineWidth: 1.5 });
  if (I.bb && vis('bb')) for (const k of ['bbU', 'bbM', 'bbL']) line(k, { color: k === 'bbM' ? '#8a7dff88' : '#8a7dffcc', lineWidth: 1, lineStyle: k === 'bbM' ? 2 : 0 });
  if (I.keltner && vis('keltner')) { line('kcU', { color: '#3dd68c', lineWidth: 1 }); line('kcM', { color: '#3dd68c88', lineWidth: 1, lineStyle: 2 }); line('kcL', { color: '#3dd68c', lineWidth: 1 }); }
  if (I.watson && vis('watson')) { line('wU', { color: '#3dd68c', lineWidth: 1, lineStyle: 2 }); line('wM', { color: '#7c88a066', lineWidth: 1 }); line('wL', { color: '#f6465d', lineWidth: 1, lineStyle: 2 }); }
  if (I.ichi && vis('ichi')) { if (I.ichiTenkanOn !== false) line('conv', { color: '#e8eef8', lineWidth: 1, title: 'Tenkan' }); line('base', { color: I.ichiTenkanOn === false ? '#c77dff' : '#f0a04c', lineWidth: 1, title: 'Kijun' }); line('spanA', { color: '#2ebd85aa', lineWidth: 1 }); line('spanB', { color: '#f6465daa', lineWidth: 1 }); }
  const panes = indPanes(), osc = { color: '#c77dff', lineWidth: 1.5, priceFormat: { type: 'price', precision: 1, minMove: 0.1 } };
  if (I.rsi && vis('rsi')) { const p = panes.indexOf('rsi') + 1; line('rsi', Object.assign({}, osc, { lastValueVisible: true }), p);
    if (I.rsiMa) line('rsiMa', Object.assign({}, osc, { color: '#f0b44c', lineWidth: 1, lineStyle: 2 }), p);
    const lv = window.TVSET ? TVSET.rsiLevels(I) : (I.rsiLevels || [30, 70]).map(v => ({ v, color: v <= 30 ? '#2ebd8588' : v >= 70 ? '#f6465d88' : '#f0b44c66', style: 2, width: 1, label: true }));
    lv.forEach(item => indS.rsi.createPriceLine({ price: item.v, color: item.color || (item.v <= 36 ? '#2ebd8588' : item.v >= 65 ? '#f6465d88' : '#f0b44c66'), lineStyle: item.style != null ? item.style : 2, lineWidth: item.width || 1, axisLabelVisible: item.label !== false, title: String(item.v) })); }
  if ((I.stoch && vis('stoch')) || (I.fstoch && vis('fstoch'))) { const p = panes.indexOf('stoch') + 1;
    if (I.stoch && vis('stoch')) { line('sK', Object.assign({}, osc, { color: '#e8eef8', title: 'Stoch' }), p); line('sD', Object.assign({}, osc, { color: '#7c88a0', lineWidth: 1 }), p); }
    if (I.fstoch && vis('fstoch')) { line('fK', Object.assign({}, osc, { color: '#f0b44c', title: 'Fast' }), p); line('fD', Object.assign({}, osc, { color: '#f0a04c88', lineWidth: 1 }), p); }
    const host = indS.sK || indS.fK; [20, 50, 80].forEach(v => host.createPriceLine({ price: v, color: v === 50 ? '#8591a866' : '#55607888', lineStyle: 2, lineWidth: 1, axisLabelVisible: v === 50 })); }
  if (I.macd && vis('macd')) { const p = panes.indexOf('macd') + 1;
    indS.macdH = chart.addSeries(L.HistogramSeries, Object.assign({}, base, { priceFormat: { type: 'price', precision: dec() + 1, minMove: Math.pow(10, -dec() - 1) } }), p);
    line('macdL', { color: '#4c8dff', lineWidth: 1.5 }, p); line('macdS', { color: '#f0b44c', lineWidth: 1.2 }, p); }
  // indicator library studies (settings.ind.studies): overlays on the price pane, oscillators each in their own pane
  if (window.IndLib) { let pane = panes.length + 1;
    for (const st of studies()) { const m = IndLib.BY[st.id]; if (!m || st.hidden) continue; const p = m.pane ? pane++ : 0;
      m.plots.forEach((pl, j) => { const id = 'st_' + st.uid + '_' + pl.key, color = (st.colors && st.colors[pl.key]) || pl.color, title = j === 0 && m.pane ? IndLib.label(st) : '';
        const opt = Object.assign({}, base, { color: themeColor(color), title: j === 0 ? IndLib.label(st) : title, lastValueVisible: !!m.pane, lineWidth: 1.5, lineVisible: pl.style !== 'dots', pointMarkersVisible: pl.style === 'dots', pointMarkersRadius: 1.5 });
        if (p === 0) opt.autoscaleInfoProvider = () => null;   // overlays must not stretch the candle scale
        if (pl.style === 'hist' || pl.style === 'volhist') indS[id] = chart.addSeries(L.HistogramSeries, opt, p);
        else indS[id] = chart.addSeries(L.LineSeries, opt, p);
        if (p > 0) try { indS[id].priceScale().applyOptions({ mode: 0 }); } catch (e) {}   // oscillator panes stay linear even when the price scale is log/%
        if (j === 0 && m.levels) m.levels.forEach(v => indS[id].createPriceLine({ price: v, color: '#55607888', lineStyle: 2, lineWidth: 1, axisLabelVisible: false })); }); } }
  const ps = chart.panes(); if (ps.length > 1) { ps[0].setStretchFactor(3); for (let i = 1; i < ps.length; i++) ps[i].setStretchFactor(1); }
  indSig = JSON.stringify(I) + '|' + (inst && inst.sym);
}
const SESS_COL = { asia: 'rgba(76,141,255,0.075)', london: 'rgba(240,180,76,0.065)', ny: 'rgba(46,189,133,0.06)', 'london+ny': 'rgba(240,180,76,0.10)' };
function indicatorData(bars) {
  const I = settings.ind, out = {}, T = i => bars[i].t, line = arr => { const r = []; for (let i = 0; i < arr.length; i++) if (arr[i] != null) r.push({ time: T(i), value: arr[i] }); return r; };
  if (I.sessions && tfStep() < 3600 * 4) out.sess = bars.map(b => { const on = Ind.sessionAt(b.t, tzMinutes); const k = on.includes('london') && on.includes('ny') ? 'london+ny' : on[on.length - 1];
    const col = k ? SESS_COL[k] : 'rgba(0,0,0,0)'; return { time: b.t, value: 1, topColor: col, bottomColor: col, lineColor: 'rgba(0,0,0,0)' }; });
  if (I.vol) out.vol = bars.map(b => ({ time: b.t, value: b.v || 0, color: b.c >= b.o ? '#2ebd8540' : '#f6465d40' }));
  I.ma.forEach((m, i) => { if (m.on) out['ma' + i] = line((m.type === 'ema' ? Ind.ema : Ind.sma)(bars, Math.max(1, m.len | 0))); });
  if (I.vwap) { const v = Ind.vwap(bars, dayKey); out.vwap = v.map((x, i) => i && dayKey(bars[i].t) !== dayKey(bars[i - 1].t) ? { time: T(i) } : { time: T(i), value: x }); }
  if (I.bb) { const b = Ind.bollinger(bars, I.bbLen, I.bbMult); out.bbU = line(b.up); out.bbM = line(b.mid); out.bbL = line(b.lo); }
  if (I.keltner) { const k = Ind.keltner(bars, I.kcLen, I.kcMult, I.kcAtr); out.kcU = line(k.up); out.kcM = line(k.mid); out.kcL = line(k.lo); }
  if (I.watson) { const w = Ind.watson(bars, I.wH, I.wMult, I.wWin); out.wU = line(w.up); out.wM = line(w.mid); out.wL = line(w.lo); }
  if (I.ichi) { const ic = Ind.ichimoku(bars, I.ichiTenkan, I.ichiKijun, I.ichiSenkou, I.ichiDisp), tf = settings.tf, t0 = bars[bars.length - 1].t;
    const lead = (arr, extra) => { const r = line(arr); extra.forEach((v, k) => { if (v != null) r.push({ time: t0 + (k + 1) * tf, value: v }); }); return r; };
    if (I.ichiTenkanOn !== false) out.conv = line(ic.conv); out.base = line(ic.base); out.spanA = lead(ic.spanA, ic.leadA); out.spanB = lead(ic.spanB, ic.leadB); }
  if (I.rsi) { const rv = Ind.rsi(bars, I.rsiLen); out.rsi = line(rv); if (I.rsiMa) out.rsiMa = line(Ind.smaVals(rv, I.rsiMaLen || 14)); }
  if (I.stoch) { const s = Ind.stochRsi(bars, I.stochRsi, I.stochLen, I.stochK, I.stochD); out.sK = line(s.k); out.sD = line(s.d); }
  if (I.fstoch) { const s = Ind.stochRsi(bars, I.fRsi, I.fLen, I.fK, I.fD); out.fK = line(s.k); out.fD = line(s.d); }
  if (I.macd) { const m = Ind.macd(bars); out.macdL = line(m.line); out.macdS = line(m.signal);
    out.macdH = []; m.hist.forEach((v, i) => { if (v != null) out.macdH.push({ time: T(i), value: v, color: v >= 0 ? '#2ebd8599' : '#f6465d99' }); }); }
  if (window.IndLib) for (const st of studies()) { const m = IndLib.BY[st.id]; if (!m || st.hidden) continue; let r = {}; try { r = IndLib.calc(st.id, bars, st.inputs, { sessionStart: S && S.start, dayKey }); } catch (e) { r = {}; }
    m.plots.forEach(pl => { const id = 'st_' + st.uid + '_' + pl.key, arr = r[pl.key] || [];
      if (st.id === 'zigzag') { out[id] = (r.points || []).map(([k, v]) => ({ time: T(k), value: v })); return; }
      if (pl.style === 'hist') out[id] = arr.map((v, i) => v == null ? { time: T(i) } : { time: T(i), value: v, color: v >= 0 ? '#26a69a99' : '#f6465d99' });
      else if (pl.style === 'volhist') out[id] = arr.map((v, i) => ({ time: T(i), value: v || 0, color: bars[i].c >= bars[i].o ? '#2ebd8566' : '#f6465d66' }));
      else out[id] = arr.map((v, i) => v == null ? { time: T(i) } : { time: T(i), value: v }); }); }
  return out;
}
function studies() { const I = settings.ind; if (!Array.isArray(I.studies)) I.studies = []; return I.studies; }
function addStudy(id, inputs) { const m = window.IndLib && IndLib.BY[id]; if (!m) return null; const st = { uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), id, inputs: Object.assign(IndLib.defaults(id), inputs || {}), colors: {} }; const n = studies().filter(x => x.id === id).length; if (n) { const pal = ['#f0b44c', '#4c8dff', '#2ebd85', '#f6465d', '#e8eef8', '#26c6da']; st.colors[m.plots[0].key] = pal[(n - 1) % pal.length]; } studies().push(st); studiesChanged(); return st.uid; }
function removeStudy(uid) { settings.ind.studies = studies().filter(x => x.uid !== uid); studiesChanged(); }
function setStudy(uid, patch) { const st = studies().find(x => x.uid === uid); if (!st) return; if (patch.inputs) Object.assign(st.inputs, patch.inputs); if (patch.colors) st.colors = Object.assign({}, st.colors, patch.colors); if (patch.hidden != null) st.hidden = !!patch.hidden; studiesChanged(); }
function studiesChanged() { saveSettings(); buildIndicatorSeries(); updateIndicators(true); updateLegend(); }
function updateIndicators(full) {
  if (!chart) return;
  if (indSig !== JSON.stringify(settings.ind) + '|' + (inst && inst.sym)) { buildIndicatorSeries(); full = true; }
  if (!S || !chartBars.length) { for (const k of Object.keys(indS)) indS[k].setData([]); updateDayLines(); return; }
  const now = performance.now(); if (!full && now - indLast < 250) return; indLast = now;
  const d = indicatorData(chartBars);
  captureIndValues(d); if (typeof updateLegend === 'function') updateLegend(); renderDataWindow();
  for (const k of Object.keys(indS)) {
    const arr = d[k] || [];
    if (full || k === 'spanA' || k === 'spanB') indS[k].setData(arr);
    else if (arr.length) { try { indS[k].update(arr[arr.length - 1]); } catch (e) { indS[k].setData(arr); } }
  }
  updateDayLines();
}
function updateDayLines() {
  const want = [];
  if (S && settings.ind.levels && chartBars.length) {
    const lv = Ind.dayLevels(chartBars, dayKey), sess = chartBars.filter(b => b.t >= S.start);
    if (lv.prev) want.push(['PDH', lv.prev.h, '#f6465d'], ['PDL', lv.prev.l, '#2ebd85'], ['PDC', lv.prev.c, '#8591a8']);
    if (sess.length) want.push(['Sess H', Math.max(...sess.map(b => b.h)), '#f0b44c'], ['Sess L', Math.min(...sess.map(b => b.l)), '#f0b44c']);
  }
  const sig = JSON.stringify(want); if (sig === updateDayLines._s) return; updateDayLines._s = sig;
  for (const l of dayLines) series.removePriceLine(l); dayLines = [];
  for (const [title, price, color] of want) dayLines.push(series.createPriceLine({ price, color: color + 'aa', lineWidth: 1, lineStyle: 3, axisLabelVisible: true, title }));
}
function openIndPop() {
  const I = settings.ind, chk = (k, label) => `<label class="ck"><input type="checkbox" data-k="${k}" ${I[k] ? 'checked' : ''}> ${label}</label>`;
  const num = (k, v, w) => `<input class="n" type="number" step="any" data-n="${k}" value="${v}" style="width:${w || 46}px">`;
  const lv = I.rsiLevels || [30, 70];
  showPop($('indBtn'), `<div class="pophd">Indicators</div><div class="indlist">
    <div class="indrow"><button class="chipbtn" id="indClear">All off</button></div>
    ${I.ma.map((m, i) => `<div class="indrow"><label class="ck"><input type="checkbox" data-ma="${i}" ${m.on ? 'checked' : ''}> <select data-mt="${i}"><option ${m.type === 'ema' ? 'selected' : ''} value="ema">EMA</option><option ${m.type === 'sma' ? 'selected' : ''} value="sma">SMA</option></select></label>${num('ma' + i, m.len, 44)}<label class="ck" title="Step line"><input type="checkbox" data-ms="${i}" ${m.step ? 'checked' : ''}> step</label><input type="color" data-mc="${i}" value="${m.color}"><button class="icon-btn" data-md="${i}" title="Remove">${icon('x', 14)}</button></div>`).join('')}
    <div class="indrow"><button class="chipbtn" id="maAdd">Add moving average</button></div>
    <div class="indrow">${chk('keltner', 'Keltner ×' + I.kcMult)}${num('kcLen', I.kcLen, 44)}${num('kcMult', I.kcMult, 40)}${num('kcAtr', I.kcAtr, 40)}</div>
    <div class="indrow">${chk('watson', 'Watson envelope')}${num('wH', I.wH, 40)}${num('wMult', I.wMult, 40)}${num('wWin', I.wWin, 52)}</div>
    <div class="indrow">${chk('ichi', 'Ichimoku')}${num('ichiTenkan', I.ichiTenkan, 40)}${num('ichiKijun', I.ichiKijun, 40)}${num('ichiSenkou', I.ichiSenkou, 44)}${num('ichiDisp', I.ichiDisp, 40)}</div>
    <div class="indrow">${chk('rsi', 'RSI')}${num('rsiLen', I.rsiLen, 44)}${lv.map((v, i) => num('rsiL' + i, v, 40)).join('')}</div>
    <div class="indrow">${chk('stoch', 'Stoch RSI')}${num('stochK', I.stochK, 36)}${num('stochD', I.stochD, 36)}${num('stochRsi', I.stochRsi, 40)}${num('stochLen', I.stochLen, 40)}</div>
    <div class="indrow">${chk('fstoch', 'Fast stoch')}${num('fK', I.fK, 36)}${num('fD', I.fD, 36)}${num('fRsi', I.fRsi, 36)}${num('fLen', I.fLen, 36)}</div>
    <div class="indrow">${chk('bb', 'Bollinger')}${num('bbLen', I.bbLen)}${num('bbMult', I.bbMult, 40)}</div>
    <div class="indrow">${chk('vwap', 'VWAP, daily')}</div>
    <div class="indrow">${chk('macd', 'MACD 12 26 9')}</div>
    <div class="indrow">${chk('vol', 'Volume')}</div>
    <div class="indrow">${chk('levels', 'Prev day H/L/C + session H/L')}</div>
    <div class="indrow">${chk('sessions', 'Asia / London / NY shading')}</div>
    <p class="muted small">Stoch inputs are K, D, RSI length, stochastic length. Fast defaults are 3, 3, 6, 9. Watson uses only bars already printed.</p></div>`);
  const p = $('pop'), apply = rebuild => { saveSettings(); updateIndicators(true); if (rebuild) openIndPop(); };
  const FLOATS = { kcMult: 1, wH: 1, wMult: 1, bbMult: 1 };
  p.querySelectorAll('[data-k]').forEach(x => x.onchange = () => { I[x.dataset.k] = x.checked; apply(false); });
  p.querySelectorAll('[data-ma]').forEach(x => x.onchange = () => { I.ma[+x.dataset.ma].on = x.checked; apply(false); });
  p.querySelectorAll('[data-mt]').forEach(x => x.onchange = () => { I.ma[+x.dataset.mt].type = x.value; apply(false); });
  p.querySelectorAll('[data-ms]').forEach(x => x.onchange = () => { I.ma[+x.dataset.ms].step = x.checked; apply(false); });
  p.querySelectorAll('[data-mc]').forEach(x => x.oninput = () => { I.ma[+x.dataset.mc].color = x.value; apply(false); });
  p.querySelectorAll('[data-md]').forEach(x => x.onclick = () => { I.ma.splice(+x.dataset.md, 1); apply(true); });
  p.querySelectorAll('[data-n]').forEach(x => x.onchange = () => { const v = Number(x.value); if (!(v > 0)) return; const k = x.dataset.n;
    if (k.startsWith('ma')) I.ma[+k.slice(2)].len = Math.round(v);
    else if (k.startsWith('rsiL')) I.rsiLevels[+k.slice(4)] = v;
    else I[k] = FLOATS[k] ? v : Math.round(v);
    apply(k === 'kcMult'); });
  $('indClear').onclick = () => { const pack = JSON.parse(JSON.stringify(CLEAN_IND)); Object.keys(I).forEach(k => delete I[k]); Object.assign(I, pack); apply(true); };
  $('maAdd').onclick = () => { if (I.ma.length >= 8) return; I.ma.push({ type: 'ema', len: 21, color: '#f0b44c', on: true }); apply(true); };
}

// ---------------- trading costs, chart look, dual-chart layout ----------------
const COSTS_DEF = { on: false, crypto: 0.1, forex: 3.5, futures: 2.25, cfd: 0, spread: 1 };
const costCat = i => !i ? 'cfd' : i.market === 'crypto' ? 'crypto' : i.market === 'forex' ? 'forex' : i.source === 'yahoo' ? 'futures' : 'cfd';
const COST_LBL = { crypto: ['Crypto', '% of notional / side'], forex: ['Forex & metals', '$ per lot / side'], futures: ['Futures (ES, NQ, CL, GC)', '$ per contract / side'], cfd: ['Index & commodity CFDs', '$ per unit / side'] };
window.COST_LBL = COST_LBL;
// commission: per side, either % of notional ('pct') or a fixed $ per contract / lot / unit ('unit').
// funding: crypto overnight funding (perp-style every N hours). An active prop challenge uses its firm's own fee and swap.
function applyCosts() {
  const c = settings.costs; account.spreadMult = c.spread;
  const cat = costCat(inst), mode = (c.modes && c.modes[cat]) || (cat === 'crypto' ? 'pct' : 'unit');
  account.commission = c.on && c[cat] > 0 ? { type: mode, value: c[cat] } : null;
  const f = c.funding || {};
  account.funding = cat === 'crypto' && f.on && f.rate ? { rate: Number(f.rate), every: Math.max(1, Number(f.every) || 8) * 3600, anchor: 0, mode: f.mode || 'perp' } : null;
  const ch = settings.chal;
  if (ch && ch.status === 'active' && ch.preset && window.Prop) {
    const pr = Prop.PRESETS[ch.preset];
    if (ch.commission && (!pr || !pr.market || pr.market === inst?.market)) account.commission = ch.commission;
    if (ch.funding && (!pr || !pr.market || pr.market === inst?.market)) account.funding = ch.funding;
  }
}
function scaleMode() { const L = settings.look; if (L.scale === 'pct') return 2; if (L.scale === 'index') return 3; if (L.scale === 'regular') return 0; return (L.scale === 'log' || L.log) ? 1 : 0; }
function applyLook() {
  migrateLookBg();
  const L = settings.look; if (!chart) return;
  applySeriesLook();
  chart.applyOptions({ grid: { vertLines: { visible: L.grid }, horzLines: { visible: L.grid } } });
  try { chart.priceScale('right').applyOptions({ mode: scaleMode() }); } catch (e) {}
  document.body.classList.toggle('dual', L.layout === 'dual');
  if (L.layout === 'dual') ensureChart2(); else if (chart2) { chart2.remove(); chart2 = null; series2 = null; }
  if (chart2) { series2.applyOptions({ upColor: L.up, downColor: L.dn, wickUpColor: L.up, wickDownColor: L.dn }); chart2.applyOptions({ grid: { vertLines: { visible: L.grid }, horzLines: { visible: L.grid } } }); try { chart2.priceScale('right').applyOptions({ mode: scaleMode() }); } catch (e) {} }
  updateChart2(true);
  if (window.TVUI && TVUI.toggleLog) try { /* sync bottom toggles */ const ev = document.getElementById('bbLog'); if (ev) ev.classList.toggle('on', !!L.log); const pct = document.getElementById('bbPct'); if (pct) pct.classList.toggle('on', L.scale === 'pct'); } catch (e) {}
  if (window.TVSET) { TVSET.applyChartOptions(chart, L); if (chart2) TVSET.applyChartOptions(chart2, L); }
}
let chart2 = null, series2 = null, c2Lines = [], c2Last = 0;
function ensureChart2() {
  if (chart2) return;
  chart2 = LightweightCharts.createChart($('chart2'), { autoSize: true,
    layout: { background: { color: '#131722' }, textColor: '#d1d4dc', fontFamily: 'Trebuchet MS, sans-serif', fontSize: 11, attributionLogo: false },
    grid: { vertLines: { color: '#2a2e39' }, horzLines: { color: '#2a2e39' } }, rightPriceScale: { borderColor: '#2a2e39' },
    timeScale: { borderColor: '#1f2839', timeVisible: true, secondsVisible: false, rightOffset: 6, barSpacing: 7, tickMarkFormatter: (time, type) => tickLabel(time, type) },
    localization: { timeFormatter: t => timeLabel(t) }, crosshair: { mode: 0 } });
  series2 = chart2.addSeries(LightweightCharts.CandlestickSeries, { upColor: C.up, downColor: C.dn, borderVisible: false, wickUpColor: C.up, wickDownColor: C.dn });
}
function updateChart2(full) {
  if (!chart2) return;
  $('c2Lbl').textContent = (inst ? (inst.short || inst.sym) + ' · ' : '') + tfName(settings.look.tf2);
  if (!S) { series2.setData([]); return; }
  const now = performance.now(); if (!full && now - c2Last < 300) return; c2Last = now;
  const tf = settings.look.tf2, agg = E.aggregate(barsForChart(tf), tf);
  const data = agg.map(b => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c }));
  if (S.forming) { const c = E.formingCandle(barsForForming(tf), S.forming, tf); const d = { time: c.t, open: c.o, high: c.h, low: c.l, close: c.c };
    if (data.length && data[data.length - 1].time === d.time) data[data.length - 1] = d; else data.push(d); }
  if (full || !series2._n || Math.abs(series2._n - data.length) > 1) { series2.setData(data); series2._n = data.length; series2.applyOptions({ priceFormat: { type: 'price', precision: dec(), minMove: Math.pow(10, -dec()) } }); if (full) chart2.timeScale().scrollToRealTime(); }
  else { series2.update(data[data.length - 1]); series2._n = data.length; }
  const want = descriptors().filter(d => d.id === 'entry' || d.id === 'sl' || d.id === 'tp' || d.id[0] === 'o').map(d => [d.id, d.price, d.c]);
  const sig = JSON.stringify(want); if (sig !== series2._sig) { series2._sig = sig; c2Lines.forEach(l => series2.removePriceLine(l)); c2Lines = want.map(([id, p, c]) => series2.createPriceLine({ price: p, color: c, lineWidth: 1, lineStyle: id === 'entry' ? 0 : 2, title: id === 'entry' ? '' : id.toUpperCase() })); }
}
function openChartSettings(tab) {
  const name = tab || 'symbol';
  if (window.RTUI && RTUI.open) RTUI.open('chartSettings', name);
  else if (window.TVSET && TVSET.openChart) TVSET.openChart(name);
}
function openSettings() { openChartSettings('symbol'); }

// ---------------- prop firm challenge ----------------
// settings.chal = a Prop.create() object (preset rules + running state). Days roll on the market clock at the firm's reset hour.
function chalMigrate(c) {
  if (!c || c.preset || !window.Prop) return c;   // old {size, target %, daily %, maxdd %} challenges become Custom
  const n = Prop.create('custom', { size: c.size, targetPct: c.target, dailyPct: c.daily, maxLossPct: c.maxdd, ddType: 'static' });
  Object.assign(n, { status: c.status || 'active', reason: c.reason || '', startedAt: c.startedAt || Date.now(), tradeN: account.trades.length });
  settings.chal = n; saveSettings(); return n;
}
function chalTick(price) {
  let c = settings.chal; if (!c || c.status !== 'active' || !S || !window.Prop) return null;
  c = chalMigrate(c);
  if (c.tradeN == null) c.tradeN = account.trades.length;
  for (const t of account.trades.slice(c.tradeN)) Prop.onTrade(c, t.exitTime, t.pnl);
  c.tradeN = account.trades.length;
  return Prop.update(c, { t: nowT(), balance: account.balance, equity: price != null ? account.equity(price) : account.balance, flat: !account.pos });
}
function chalApply(r, price) {
  if (!r) return;
  const c = settings.chal;
  if (r.kind === 'fail' || r.kind === 'soft') {
    if (account.pos) { const ev = account.flatten(xrnd(account.exitPrice(price)), nowT(), 'challenge'); if (c && ev.length) { Prop.onTrade(c, ev[0].trade.exitTime, ev[0].trade.pnl); c.tradeN = account.trades.length; } }
    account.pending = []; saveAccount(); if (S && S.playing) setPlaying(false); updateMarkers(); renderDock();
    toast('loss', r.kind === 'fail' ? 'Challenge failed' : 'Daily limit hit', r.reason);
  } else if (r.kind === 'pass') toast('win', 'Challenge passed!', r.reason);
  if (c && r.kind !== 'soft') c.endedAt = Date.now();
  saveSettings(); applyCosts();
}
function chalBreached(price) {
  const c = settings.chal; if (!c || c.status !== 'active' || !account.pos) return false;
  const r = chalTick(price); if (!r) return false;
  chalApply(r, price); return r.kind === 'fail' || r.kind === 'soft';
}
function evalChallenge() {
  let c = settings.chal;
  if (c && c.size && window.Prop) {
    c = chalMigrate(c);
    const price = S ? lastPrice() : null;
    if (c.status === 'active' && S) chalApply(chalTick(price), price);
  }
  emitTicket();
}
function chalView() {
  let c = settings.chal;
  if (!c || !c.size || !window.Prop) return null;
  const price = S ? lastPrice() : null, eq = price != null ? account.equity(price) : account.balance;
  const pnl = account.balance - c.size, fl = Prop.floor(c), lim = Prop.dailyLimit(c), cs = Prop.consistency(c);
  const dayUsed = Math.max(0, (c.dayStart ?? c.size) - eq), room = eq - fl;
  const ddLbl = { static: 'static', eod: 'end-of-day trailing', intraday: 'intraday trailing' }[c.ddType] || c.ddType;
  const block = c.status === 'active' ? Prop.blockers(c, account.balance) : [];
  const targetMax = c.target || 1, ddMax = c.maxLoss || 1;
  return {
    name: (c.name || 'Challenge') + ' · ' + money(c.size).replace('.00', ''),
    status: String(c.status || '').toUpperCase(),
    pnlText: money(pnl, true) + ' / ' + money(c.target),
    pnlUp: pnl > 0, pnlDown: pnl < 0,
    targetPct: Math.max(0, Math.min(100, pnl / targetMax * 100)),
    daily: lim == null ? null : { label: 'Daily loss' + (c.dailySoft ? ' (soft)' : ''), text: money(dayUsed) + ' / ' + money(lim), pct: Math.max(0, Math.min(100, dayUsed / (lim || 1) * 100)), hot: dayUsed > lim * 0.7 },
    ddLabel: ddLbl,
    floorText: 'floor ' + money(fl),
    ddPct: Math.max(0, Math.min(100, (c.maxLoss - room) / ddMax * 100)),
    ddHot: room < c.maxLoss * 0.3,
    consistency: c.consistency ? ('Consistency ' + c.consistency + '%' + (c.consBasis === 'target' ? ' of target' : '') + ' · ' + (cs.ok || pnl < c.target ? 'best day ' + money(cs.best) : 'over')) : '',
    days: String(Prop.tradedDays(c)) + (c.minDays ? ' / ' + c.minDays : ''),
    block: block.length && pnl >= c.target ? ('Not passed yet: ' + block.join(' · ')) : '',
    reason: c.reason || '',
    canClose: c.status !== 'active',
  };
}

// time <-> logical index (for drawings that extend beyond the data)
function t2l(t) {
  const a = aggTimes, n = a.length; if (!n) return 0;
  if (t >= a[n - 1]) return n - 1 + (t - a[n - 1]) / tfStep();
  if (t <= a[0]) return (t - a[0]) / tfStep();
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (a[mid] <= t) lo = mid; else hi = mid; }
  return lo + (t - a[lo]) / (a[lo + 1] - a[lo]);
}
function l2t(l) {
  const a = aggTimes, n = a.length; if (!n) return 0;
  if (l >= n - 1) return a[n - 1] + (l - (n - 1)) * tfStep();
  if (l <= 0) return a[0] + l * tfStep();
  const i = Math.floor(l); return a[i] + (l - i) * (a[i + 1] - a[i]);
}
const yToPrice = y => series.coordinateToPrice(y);
const priceToY = p => series.priceToCoordinate(p);

// ---------------- overlay (position lines, orders, h-lines) ----------------
const ovEls = {};
function descriptors() {
  const out = []; if (!S) return out;
  const mid = lastPrice(), p = account.pos;
  if (p && started()) {
    const u = account.unrealized(mid);
    out.push({ id: 'entry', price: p.entry, c: u >= 0 ? C.up : C.dn, html: `<span class="t">${p.side === 'long' ? 'LONG' : 'SHORT'} ${p.size}</span><span>${money(u, true)}</span>`, close: true });
    const stopTxt = (label, price) => { const d = account.pnl(p.side, p.entry, price, p.size); const r = p.risk ? ` · ${(d / p.risk).toFixed(1)}R` : ''; return `<span class="t">${label}</span><span>${money(d, true)}${r}</span>`; };
    if (p.sl != null) out.push({ id: 'sl', price: p.sl, c: C.dn, dashed: true, drag: true, html: stopTxt('SL', p.sl) });
    if (p.tp != null) out.push({ id: 'tp', price: p.tp, c: C.up, dashed: true, drag: true, html: stopTxt('TP', p.tp) });
  }
  for (const o of account.pending) out.push({ id: 'o' + o.id, price: o.price, c: C.acc, dashed: true, drag: true, close: true,
    html: `<span class="t">${o.side === 'long' ? 'BUY' : 'SELL'} ${o.type.toUpperCase()}</span><span>${o.size}</span>` });
  const hPrice = v => v && typeof v === 'object' ? v.p : v, hCol = v => (v && typeof v === 'object' && v.color) || C.warn;
  draw.h.forEach((p, i) => out.push({ id: 'h' + i, price: hPrice(p), c: hCol(p), dashed: !!(p && p.style), drag: !drawFlags.lock, close: !drawFlags.lock, html: `<span class="t">${px(hPrice(p))}</span>` }));
  const L = settings.look || {};
  if (L.alertLines !== false && window.TVUI && TVUI.loadAL) {
    const onlySym = L.alertOnlySymbol !== false, onlyAct = !!L.alertOnlyActive, col = L.alertColor || '#f0b44c';
    const list = (TVUI.loadAL().list || []);
    list.forEach((a, i) => {
      if (onlySym && inst && a.sym !== inst.sym) return;
      if (onlyAct && a.fired) return;
      const lab = L.alertLabels === false ? '' : `<span class="t">ALERT</span><span>${a.note ? esc(a.note) : px(a.price)}</span>`;
      out.push({ id: 'al' + a.id, price: +a.price, c: col, dashed: (L.alertStyle || 1) !== 0, drag: false, close: true, html: lab || `<span class="t">${px(a.price)}</span>` });
    });
  }
  return out;
}
function layoutOverlay() {
  const ov = $('overlay'), rw = chart.priceScale('right').width();
  ov.style.right = ($('chartarea').clientWidth - $('chart').clientWidth + rw) + 'px'; $('drawsvg').style.right = ov.style.right; const sv = $('drawsvg'), sw = Math.max(0, $('chart').clientWidth - rw) + 'px', sh = $('chart').clientHeight + 'px'; if (sv.style.width !== sw) sv.style.width = sw; if (sv.style.height !== sh) sv.style.height = sh;
  const h = $('chart').clientHeight - 28, want = new Set();
  for (const d of descriptors()) {
    want.add(d.id);
    const price = drag && drag.id === d.id ? drag.price : d.price;
    let el = ovEls[d.id];
    if (!el) {
      el = ovEls[d.id] = document.createElement('div'); el.className = 'ov'; el.dataset.id = d.id;
      el.innerHTML = `<div class="ln"></div><div class="tg"><span class="txt"></span>${d.close ? '<span class="x" data-icon="x" data-size="12"></span>' : ''}</div>`;
      if (d.close) Icons.hydrate(el);
      const tg = el.querySelector('.tg');
      if (d.drag) { tg.classList.add('drag'); tg.addEventListener('pointerdown', e => { if (e.target.closest('.x')) return; startDrag(d.id, e); }); }
      const x = el.querySelector('.x'); if (x) x.addEventListener('click', e => { e.stopPropagation(); closeOverlay(d.id); });
      ov.appendChild(el);
    }
    el.classList.toggle('dashed', !!d.dashed); el.classList.toggle('dragging', !!(drag && drag.id === d.id));
    el.style.setProperty('--c', d.c);
    const y = priceToY(price);
    if (y == null || y < -10 || y > h + 40) { el.style.display = 'none'; continue; }
    el.style.display = ''; el.style.top = y + 'px';
    const txt = el.querySelector('.txt'), html = d.html + (drag && drag.id === d.id ? ` <span>${px(price)}</span>` : '');
    if (txt._h !== html) { txt.innerHTML = html; txt._h = html; txt.style.display = 'flex'; txt.style.gap = '6px'; }
  }
  for (const id of Object.keys(ovEls)) if (!want.has(id)) { ovEls[id].remove(); delete ovEls[id]; }
}
function closeOverlay(id) {
  if (id === 'entry') flatten('flatten');
  else if (id[0] === 'o') { account.cancelPending(+id.slice(1)); saveAccount(); renderDock(); toast('info', 'Order cancelled'); }
  else if (id[0] === 'h') { pushUndo(); draw.h.splice(+id.slice(1), 1); saveDraw(); if (window.TVUI) TVUI.renderObjects(); }
  else if (id.slice(0, 2) === 'al' && window.TVUI && TVUI.removeAlert) TVUI.removeAlert(id.slice(2));
}
function startDrag(id, e) {
  e.preventDefault();
  const rect = $('chart').getBoundingClientRect();
  const d = descriptors().find(x => x.id === id); if (!d) return;
  drag = { id, price: d.price };
  const move = ev => { const p = yToPrice(ev.clientY - rect.top); if (p != null) drag.price = rnd(p); };
  const cancel = () => { drag = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); };
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
    const g = drag; drag = null; if (!g) return;
    try {
      const mid = lastPrice();
      if (g.id === 'sl') { account.setStops(g.price, account.pos.tp, mid); writeStopsFromPosition(); }
      else if (g.id === 'tp') { account.setStops(account.pos.sl, g.price, mid); writeStopsFromPosition(); }
      else if (g.id[0] === 'o') account.movePending(+g.id.slice(1), g.price, mid);
      else if (g.id[0] === 'h') { const i = +g.id.slice(1), cur = draw.h[i]; pushUndo(); draw.h[i] = cur && typeof cur === 'object' ? Object.assign({}, cur, { p: g.price }) : g.price; saveDraw(); }
      saveAccount(); renderDock();
    } catch (err) { toast('error', 'Cannot move that line', err.message); }
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
}

// drawings (trend lines in SVG)
function saveDraw() {
  if (!inst) return;
  const d = drawStore(); d.by = Object.assign({}, d.by, { [inst.sym]: draw });
  stamp('draw', d, sharedPlain); LS.set('draw', d); touchSync();
}
const FIBS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

const TWO_CLICK = { trend: 'tl', ray: 'ray', eline: 'eline', infoline: 'info', regr: 'regr', hray: 'hray', vline: 'vl', rect: 'rect', circle: 'circle', ellipse: 'ellipse', fib: 'fib', pos: 'pos', measure: 'meas', zoom: 'zoom', text: 'txt', emoji: 'emo', note: 'txt', fibfan: 'ffan', fibtz: 'ftz', fibcirc: 'fcirc', gannbox: 'gbox', gannfan: 'gfan', gannsq: 'gsq', callout: 'call' };
const THREE_CLICK = { channel: 'ch' };
const N_CLICK = { channel: 3, fibext: 3, xabcd: 5, abcd: 4, hs: 5, pitch: 3, pitchschiff: 3, pitchmod: 3, pitchin: 3, fibchan: 3, triangle: 3 };
const N_KIND = { channel: 'ch', fibext: 'fx', xabcd: 'xabcd', abcd: 'abcd', hs: 'hs', pitch: 'pitch', pitchschiff: 'pitchschiff', pitchmod: 'pitchmod', pitchin: 'pitchin', fibchan: 'fchan', triangle: 'tri' };
const STY_DEF = { color: '#4c8dff', width: 1.2, style: 0 };
let sel = null, measureTmp = null, channelPts = [], drawFlags = { magnet: false, stay: false, lock: false, hide: false }, undoStack = [], redoStack = [], skipUndo = false;
function hPrice(v) { return v && typeof v === 'object' ? v.p : v; }
function pushUndo() {
  if (skipUndo) return;
  const snap = JSON.stringify(draw);
  if (undoStack[undoStack.length - 1] === snap) return;
  undoStack.push(snap); if (undoStack.length > 80) undoStack.shift(); redoStack = [];
}
function undoDraw() { if (!undoStack.length) return; redoStack.push(JSON.stringify(draw)); draw = Object.assign(emptyDraw(), JSON.parse(undoStack.pop())); skipUndo = true; saveDraw(); skipUndo = false; sel = null; renderStyleBar(); layoutSvg(); }
function redoDraw() { if (!redoStack.length) return; undoStack.push(JSON.stringify(draw)); draw = Object.assign(emptyDraw(), JSON.parse(redoStack.pop())); skipUndo = true; saveDraw(); skipUndo = false; sel = null; renderStyleBar(); layoutSvg(); }
function finishTool() { if (!drawFlags.stay && tool !== 'cursor' && tool !== 'crosshair') setTool('cursor'); else trendStart = null, channelPts = []; }
function magnetSnap(t, price) {
  if (!(drawFlags.magnet || drawFlags.magnetTemp) || !chartBars.length) return { t, price };
  let best = chartBars[0], bd = Infinity;
  for (const b of chartBars) { const d = Math.abs(b.t - t); if (d < bd) { bd = d; best = b; } }
  const cands = [best.o, best.h, best.l, best.c]; let p = cands[0], pd = Infinity;
  for (const x of cands) { const d = Math.abs(x - price); if (d < pd) { pd = d; p = x; } }
  return { t: best.t, price: rnd(p) };
}
function extRay(x1, y1, x2, y2, w, h) {
  const dx = x2 - x1, dy = y2 - y1; if (!dx && !dy) return [x1, y1, x2, y2];
  let t = 1e5;
  if (dx > 0) t = Math.min(t, (w - x2) / dx); else if (dx < 0) t = Math.min(t, (0 - x2) / dx);
  if (dy > 0) t = Math.min(t, (h - y2) / dy); else if (dy < 0) t = Math.min(t, (0 - y2) / dy);
  if (!isFinite(t) || t < 0) t = 0;
  return [x1, y1, x2 + dx * t, y2 + dy * t];
}
function sty(o) { return { color: (o && o.color) || STY_DEF.color, width: (o && o.width) || STY_DEF.width, style: (o && o.style) || 0 }; }
function dash(o) { return sty(o).style ? ' stroke-dasharray="6 4"' : ''; }
function stroke(o) { const s = sty(o); return `stroke="${s.color}" stroke-width="${s.width}"${dash(o)}`; }
function shapeSvg(kind, o, i, preview) {
  const ts = chart.timeScale(), X = t => ts.logicalToCoordinate(t2l(t)), svg = $('drawsvg'), W = svg.clientWidth || 800, H = svg.clientHeight || 400;
  const g = (inner) => preview ? `<g class="pv">${inner}</g>` : `<g data-k="${kind}" data-i="${i}" class="${isSel(kind, i) ? 'sel' : ''}">${inner}</g>`;
  if (kind === 'tl' || kind === 'ray') {
    const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2); if ([x1, x2, y1, y2].some(v => v == null)) return '';
    const pts = kind === 'ray' ? extRay(x1, y1, x2, y2, W, H) : [x1, y1, x2, y2];
    return g(`<line class="hit" x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/><line class="vis" ${stroke(o)} x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/>`);
  }
  if (kind === 'hray') {
    const x1 = X(o.t1), y = priceToY(o.p1); if (x1 == null || y == null) return '';
    return g(`<line class="hit" x1="${x1}" y1="${y}" x2="${W}" y2="${y}"/><line class="vis" ${stroke(o)} x1="${x1}" y1="${y}" x2="${W}" y2="${y}"/>`);
  }
  if (kind === 'vl') {
    const x = X(o.t1); if (x == null) return '';
    return g(`<line class="hit" x1="${x}" y1="0" x2="${x}" y2="${H}"/><line class="vis vl" ${stroke(o)} x1="${x}" y1="0" x2="${x}" y2="${H}"/>`);
  }
  if (kind === 'ch') {
    const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2), y3 = priceToY(o.p3); if ([x1, x2, y1, y2, y3].some(v => v == null)) return '';
    const dy = y3 - y1;
    return g(`<line class="hit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line class="vis chan" ${stroke(o)} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
      <line class="hit" x1="${x1}" y1="${y1 + dy}" x2="${x2}" y2="${y2 + dy}"/><line class="vis chan" ${stroke(o)} x1="${x1}" y1="${y1 + dy}" x2="${x2}" y2="${y2 + dy}"/>
      <line class="vis chan" ${stroke(o)} stroke-dasharray="4 4" x1="${x1}" y1="${(y1 + y1 + dy) / 2}" x2="${x2}" y2="${(y2 + y2 + dy) / 2}"/>`);
  }
  if (kind === 'rect') { const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2); if ([x1, x2, y1, y2].some(v => v == null)) return '';
    const x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
    return g(`<rect class="hitf" x="${x}" y="${y}" width="${w}" height="${h}"/><rect class="box" x="${x}" y="${y}" width="${w}" height="${h}" ${stroke(o)} fill="${sty(o).color}22"/>`); }
  if (kind === 'circle') {
    const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2); if ([x1, x2, y1, y2].some(v => v == null)) return '';
    const r = Math.hypot(x2 - x1, y2 - y1);
    return g(`<circle class="hitf" cx="${x1}" cy="${y1}" r="${r}" fill="transparent"/><circle class="circ" cx="${x1}" cy="${y1}" r="${r}" ${stroke(o)} fill="${sty(o).color}14"/>`);
  }
  if (kind === 'fib') { const x1 = X(o.t1), x2 = X(o.t2); if (x1 == null || x2 == null) return ''; const xa = Math.min(x1, x2), xb = Math.max(x1, x2) + 60; let h = '';
    const hide = o.hide || [];
    for (const f of FIBS) { if (hide.includes(f) || hide.includes(String(f))) continue; const p = o.p2 + (o.p1 - o.p2) * f, y = priceToY(p); if (y == null) continue;
      h += `<line class="hit" data-lv="${f}" x1="${xa}" y1="${y}" x2="${xb}" y2="${y}"/><line class="fibl${f === 0.5 || f === 0.618 ? ' key' : ''}" data-lv="${f}" ${stroke(o)} x1="${xa}" y1="${y}" x2="${xb}" y2="${y}"/><text class="fibt" data-lv="${f}" x="${xa + 3}" y="${y - 3}">${f} (${px(p)})</text>`;
      if (!preview && isSel('fib', i)) h += `<text class="fiblx" data-lv="${f}" x="${xb - 8}" y="${y - 3}" title="Delete this level">×</text>`; }
    const y1 = priceToY(o.p1), y2 = priceToY(o.p2); if (y1 != null && y2 != null) h += `<line class="fibd" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    return g(h); }
  if (kind === 'pos') { const x1 = X(o.t1), x2 = X(o.t2), ye = priceToY(o.e), ys = priceToY(o.sl), yt = priceToY(o.tp); if ([x1, x2, ye, ys, yt].some(v => v == null)) return '';
    const x = Math.min(x1, x2), w = Math.max(24, Math.abs(x2 - x1)), rr = Math.abs(o.tp - o.e) / Math.max(1e-12, Math.abs(o.e - o.sl));
    const pts = v => (Math.abs(v) / (inst ? inst.pip : 1)).toFixed(1).replace(/\.0$/, '');
    const lab = `${o.side === 'long' ? 'Long' : 'Short'} · R:R ${rr.toFixed(2)}`;
    return g(`<rect class="hitf" x="${x}" y="${Math.min(ye, yt, ys)}" width="${w}" height="${Math.abs(Math.max(ye, yt, ys) - Math.min(ye, yt, ys))}"/>
      <rect class="pt" x="${x}" y="${Math.min(ye, yt)}" width="${w}" height="${Math.abs(yt - ye)}"/><rect class="ps" x="${x}" y="${Math.min(ye, ys)}" width="${w}" height="${Math.abs(ys - ye)}"/>
      <line class="pe" x1="${x}" y1="${ye}" x2="${x + w}" y2="${ye}"/>
      <text class="pl" x="${x + 4}" y="${yt + (yt < ye ? 13 : -5)}">Target ${px(o.tp)} (${pts(o.tp - o.e)})</text>
      <text class="pl" x="${x + 4}" y="${ys + (ys < ye ? 13 : -5)}">Stop ${px(o.sl)} (${pts(o.sl - o.e)})</text>
      <text class="pl b" x="${x + 4}" y="${ye - 5}">${lab}</text>
      ${preview ? '' : `<circle class="hd" data-h="tp" cx="${x + w / 2}" cy="${yt}" r="5"/><circle class="hd" data-h="sl" cx="${x + w / 2}" cy="${ys}" r="5"/>`}`); }
  if (kind === 'txt' || kind === 'emo') {
    const x = X(o.t1), y = priceToY(o.p1); if (x == null || y == null) return '';
    const label = kind === 'emo' ? (o.ch || '★') : (o.text || 'Note');
    return g(`<rect class="hitf" x="${x - 4}" y="${y - 16}" width="${Math.max(24, label.length * 8)}" height="20"/><text class="${kind === 'emo' ? 'emo' : 'note'}" x="${x}" y="${y}" fill="${sty(o).color}">${esc(label)}</text>`);
  }
  if (kind === 'meas') {
    const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2); if ([x1, x2, y1, y2].some(v => v == null)) return '';
    const x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.max(1, Math.abs(x2 - x1)), h = Math.max(1, Math.abs(y2 - y1));
    const dp = o.p2 - o.p1, pct = o.p1 ? (dp / o.p1 * 100) : 0, dt = Math.abs(o.t2 - o.t1);
    const lab = `${dp >= 0 ? '+' : ''}${px(dp)}  (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)  ${dur(dt)}`;
    return g(`<rect class="meas" x="${x}" y="${y}" width="${w}" height="${h}"/><line class="vis" stroke="#f0b44c" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><text class="measl" x="${x + 4}" y="${y - 4}">${lab}</text>`);
  }

  const ptsOf = o => o.pts || [o.t1 != null && { t: o.t1, p: o.p1 }, o.t2 != null && { t: o.t2, p: o.p2 }, o.t3 != null && { t: o.t3, p: o.p3 }].filter(Boolean);
  const xy = pt => { const x = X(pt.t), y = priceToY(pt.p); return (x == null || y == null) ? null : { x, y, t: pt.t, p: pt.p }; };
  if (kind === 'fx') {
    const A = xy({ t: o.t1, p: o.p1 }), B = xy({ t: o.t2, p: o.p2 }), C = xy({ t: o.t3, p: o.p3 }); if (!A || !B || !C) return '';
    const rng = (o.p2 - o.p1), xa = Math.min(C.x, B.x), xb = Math.max(C.x, B.x) + 80; let h = '';
    for (const f of [0, 0.618, 1, 1.272, 1.618, 2, 2.618]) {
      const p = o.p3 + rng * f, y = priceToY(p); if (y == null) continue;
      h += `<line class="hit" x1="${xa}" y1="${y}" x2="${xb}" y2="${y}"/><line class="fibl" ${stroke(o)} x1="${xa}" y1="${y}" x2="${xb}" y2="${y}"/><text class="fibt" x="${xa + 3}" y="${y - 3}">${f} (${px(p)})</text>`;
    }
    h += `<line class="fibd" x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/><line class="fibd" x1="${B.x}" y1="${B.y}" x2="${C.x}" y2="${C.y}"/>`;
    return g(h);
  }
  if (kind === 'ffan') {
    const a = xy({ t: o.t1, p: o.p1 }), b = xy({ t: o.t2, p: o.p2 }); if (!a || !b) return '';
    let h = '';
    for (const f of [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]) {
      const p = o.p1 + (o.p2 - o.p1) * f, y2 = priceToY(p); if (y2 == null) continue;
      const pts = extRay(a.x, a.y, b.x, y2, W, H);
      h += `<line class="hit" x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/><line class="vis" ${stroke(o)} x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/><text class="fibt" x="${b.x + 4}" y="${y2 - 2}">${f}</text>`;
    }
    return g(h);
  }
  if (kind === 'ftz') {
    const dt = Math.max(60, Math.abs((o.t2 || o.t1) - o.t1) || settings.tf * 8); let h = '';
    [0, 1, 2, 3, 5, 8, 13, 21].forEach((n, i) => {
      const x = X(o.t1 + n * dt); if (x == null) return;
      h += `<line class="hit" x1="${x}" y1="0" x2="${x}" y2="${H}"/><line class="vis" ${stroke(o)} x1="${x}" y1="0" x2="${x}" y2="${H}"/><text class="fibt" x="${x + 3}" y="14">${n}</text>`;
    });
    return g(h);
  }
  if (kind === 'fcirc') {
    const a = xy({ t: o.t1, p: o.p1 }), b = xy({ t: o.t2, p: o.p2 }); if (!a || !b) return '';
    const r0 = Math.hypot(b.x - a.x, b.y - a.y); let h = '';
    for (const f of [0.236, 0.382, 0.5, 0.618, 1, 1.618, 2.618]) {
      const r = r0 * f;
      h += `<circle class="hitf" cx="${a.x}" cy="${a.y}" r="${r}" fill="transparent"/><circle class="circ" cx="${a.x}" cy="${a.y}" r="${r}" ${stroke(o)} fill="none"/>`;
    }
    return g(h);
  }
  if (kind === 'gbox') {
    const a = xy({ t: o.t1, p: o.p1 }), b = xy({ t: o.t2, p: o.p2 }); if (!a || !b) return '';
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), hgt = Math.abs(b.y - a.y);
    let h = `<rect class="hitf" x="${x}" y="${y}" width="${w}" height="${hgt}"/><rect class="box" x="${x}" y="${y}" width="${w}" height="${hgt}" ${stroke(o)} fill="${sty(o).color}10"/>`;
    h += `<line class="vis" ${stroke(o)} x1="${x}" y1="${y}" x2="${x + w}" y2="${y + hgt}"/><line class="vis" ${stroke(o)} x1="${x}" y1="${y + hgt}" x2="${x + w}" y2="${y}"/>`;
    [1 / 3, 0.5, 2 / 3].forEach(f => {
      h += `<line class="vis" ${stroke(o)} stroke-dasharray="3 3" x1="${x + w * f}" y1="${y}" x2="${x + w * f}" y2="${y + hgt}"/>`;
      h += `<line class="vis" ${stroke(o)} stroke-dasharray="3 3" x1="${x}" y1="${y + hgt * f}" x2="${x + w}" y2="${y + hgt * f}"/>`;
    });
    return g(h);
  }
  if (kind === 'gfan') {
    const a = xy({ t: o.t1, p: o.p1 }), b = xy({ t: o.t2, p: o.p2 }); if (!a || !b) return '';
    const dx = b.x - a.x, dy = b.y - a.y; let h = '';
    [8, 4, 3, 2, 1, 0.5, 1 / 3, 0.25, 0.125].forEach(m => {
      const pts = extRay(a.x, a.y, a.x + dx, a.y + dy * m, W, H);
      h += `<line class="hit" x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/><line class="vis" ${stroke(o)} x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/>`;
    });
    return g(h);
  }
  if (kind === 'xabcd' || kind === 'abcd' || kind === 'hs') {
    const raw = ptsOf(o).map(xy).filter(Boolean); if (raw.length < 2) return '';
    const labs = kind === 'xabcd' ? 'XABCD' : kind === 'abcd' ? 'ABCD' : 'LHNRS';
    let d = raw.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ');
    let h = `<path class="hit" d="${d}" fill="none"/><path class="vis" ${stroke(o)} d="${d}" fill="none"/>`;
    if (kind === 'hs' && raw.length >= 4) {
      const n1 = raw[1], n2 = raw[3], pts = extRay(n1.x, n1.y, n2.x, n2.y, W, H);
      h += `<line class="vis" ${stroke(o)} stroke-dasharray="5 3" x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/>`;
    }
    raw.forEach((p, i) => { h += `<circle cx="${p.x}" cy="${p.y}" r="3" fill="${sty(o).color}"/><text class="fibt" x="${p.x + 5}" y="${p.y - 5}">${labs[i] || i}</text>`; });
    return g(h);
  }
  if (kind === 'brush' || kind === 'hi') {
    const raw = (o.pts || []).map(xy).filter(Boolean); if (raw.length < 2) return '';
    const d = raw.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ');
    const w = kind === 'hi' ? (o.width || 14) : (o.width || 2);
    const op = kind === 'hi' ? (o.fill != null ? o.fill / 100 : 0.28) : 1;
    return g(`<path class="hit" d="${d}" fill="none" stroke-width="${Math.max(8, w)}"/><path class="vis" d="${d}" fill="none" stroke="${sty(o).color}" stroke-width="${w}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  if (kind === 'plab') {
    const a = xy({ t: o.t1, p: o.p1 }); if (!a) return '';
    const lab = o.text || px(o.p1);
    return g(`<rect class="hitf" x="${a.x}" y="${a.y - 16}" width="${Math.max(48, lab.length * 7)}" height="18" rx="3"/><rect x="${a.x}" y="${a.y - 16}" width="${Math.max(48, lab.length * 7)}" height="18" rx="3" fill="${sty(o).color}" /><text class="pl b" x="${a.x + 4}" y="${a.y - 3}" fill="#0b0e14">${esc(lab)}</text>`);
  }
  if (kind === 'call') {
    const a = xy({ t: o.t1, p: o.p1 }), b = xy({ t: o.t2, p: o.p2 }); if (!a || !b) return '';
    const lab = o.text || 'Note';
    return g(`<line class="hit" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/><line class="vis" ${stroke(o)} x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>
      <rect class="hitf" x="${b.x}" y="${b.y - 18}" width="${Math.max(40, lab.length * 7)}" height="20" rx="3"/><rect x="${b.x}" y="${b.y - 18}" width="${Math.max(40, lab.length * 7)}" height="20" rx="3" fill="#1e222d" stroke="${sty(o).color}"/>
      <text class="note" x="${b.x + 4}" y="${b.y - 4}" fill="${o.textColor || '#e8eef8'}">${esc(lab)}</text>`);
  }
  if (kind === 'eline' || kind === 'info') {
    const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2); if ([x1, x2, y1, y2].some(v => v == null)) return '';
    const fwd = extRay(x1, y1, x2, y2, W, H), back = extRay(x2, y2, x1, y1, W, H);
    const pts = [back[2], back[3], fwd[2], fwd[3]];
    let h = `<line class="hit" x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/><line class="vis" ${stroke(o)} x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/>`;
    if (kind === 'info') {
      const dp = o.p2 - o.p1, pct = o.p1 ? dp / o.p1 * 100 : 0, bars = Math.round(Math.abs(o.t2 - o.t1) / Math.max(1, tfStep()));
      const lab = `${dp >= 0 ? '+' : ''}${px(dp)}  (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)  ${bars} bars  ${dur(Math.abs(o.t2 - o.t1))}`;
      h += `<text class="fibt" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 6}">${lab}</text>`;
    }
    return g(h);
  }
  if (kind === 'xline') {
    const x = X(o.t1), y = priceToY(o.p1); if (x == null || y == null) return '';
    return g(`<line class="hit" x1="0" y1="${y}" x2="${W}" y2="${y}"/><line class="vis" ${stroke(o)} x1="0" y1="${y}" x2="${W}" y2="${y}"/><line class="hit" x1="${x}" y1="0" x2="${x}" y2="${H}"/><line class="vis" ${stroke(o)} x1="${x}" y1="0" x2="${x}" y2="${H}"/>`);
  }
  if (kind === 'regr') {
    const t0 = Math.min(o.t1, o.t2), t1 = Math.max(o.t1, o.t2);
    const pts = (chartBars || []).filter(b => b.t >= t0 && b.t <= t1);
    if (pts.length < 2) {
      const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2); if ([x1,x2,y1,y2].some(v => v == null)) return '';
      return g(`<line class="vis" ${stroke(o)} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    }
    let sx=0,sy=0,sxx=0,sxy=0,n=pts.length;
    pts.forEach((b,i) => { sx+=i; sy+=b.c; sxx+=i*i; sxy+=i*b.c; });
    const den = n*sxx - sx*sx || 1, slope = (n*sxy - sx*sy)/den, intercept = (sy - slope*sx)/n;
    const yAt = i => intercept + slope * i;
    const mid = pts.map((b,i) => b.c - yAt(i));
    const std = Math.sqrt(mid.reduce((s,v)=>s+v*v,0) / n) || 0;
    const xA = X(pts[0].t), xB = X(pts[n-1].t), yA = priceToY(yAt(0)), yB = priceToY(yAt(n-1));
    const yA1 = priceToY(yAt(0)+std), yB1 = priceToY(yAt(n-1)+std), yA2 = priceToY(yAt(0)-std), yB2 = priceToY(yAt(n-1)-std);
    if ([xA,xB,yA,yB,yA1,yB1,yA2,yB2].some(v => v == null)) return '';
    const eA = extRay(xB, yB, xA, yA, W, H), eB = extRay(xA, yA, xB, yB, W, H);
    return g(`<line class="hit" x1="${eA[2]}" y1="${eA[3]}" x2="${eB[2]}" y2="${eB[3]}"/><line class="vis" ${stroke(o)} x1="${eA[2]}" y1="${eA[3]}" x2="${eB[2]}" y2="${eB[3]}"/>
      <line class="vis" ${stroke(o)} stroke-dasharray="4 4" x1="${xA}" y1="${yA1}" x2="${xB}" y2="${yB1}"/><line class="vis" ${stroke(o)} stroke-dasharray="4 4" x1="${xA}" y1="${yA2}" x2="${xB}" y2="${yB2}"/>`);
  }
  if (kind === 'ellipse') {
    const x1 = X(o.t1), x2 = X(o.t2), y1 = priceToY(o.p1), y2 = priceToY(o.p2); if ([x1,x2,y1,y2].some(v => v == null)) return '';
    const cx=(x1+x2)/2, cy=(y1+y2)/2, rx=Math.abs(x2-x1)/2, ry=Math.abs(y2-y1)/2;
    return g(`<ellipse class="hitf" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="transparent"/><ellipse class="circ" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${stroke(o)} fill="${sty(o).color}14"/>`);
  }
  if (kind === 'tri' || kind === 'path') {
    const raw = (o.pts || ptsOf(o)).map(xy).filter(Boolean); if (raw.length < 2) return '';
    const d = raw.map((p,i) => (i?'L':'M')+p.x+' '+p.y).join(' ') + (kind==='tri' ? ' Z' : '');
    const fill = kind==='tri' ? `${sty(o).color}22` : 'none';
    return g(`<path class="hitf" d="${d}" fill="transparent"/><path class="vis" ${stroke(o)} d="${d}" fill="${fill}"/>` + raw.map(p => `<circle cx="${p.x}" cy="${p.y}" r="3" fill="${sty(o).color}"/>`).join(''));
  }
  if (kind === 'pitch' || kind === 'pitchschiff' || kind === 'pitchmod' || kind === 'pitchin') {
    const A = xy({ t: o.t1, p: o.p1 }), B = xy({ t: o.t2, p: o.p2 }), C = xy({ t: o.t3, p: o.p3 }); if (!A||!B||!C) return '';
    let O = A;
    if (kind === 'pitchschiff') O = { x: (A.x+B.x)/2, y: (A.y+B.y)/2 };
    if (kind === 'pitchmod') O = { x: (A.x+B.x)/2, y: A.y };
    if (kind === 'pitchin') O = { x: (A.x+B.x)/2, y: (A.y+B.y)/2 };
    const mid = { x: (B.x+C.x)/2, y: (B.y+C.y)/2 };
    const ray = (x1,y1,x2,y2) => extRay(x1,y1,x2,y2,W,H);
    const m = ray(O.x, O.y, mid.x, mid.y);
    const dx = mid.x - O.x, dy = mid.y - O.y;
    const through = (P) => {
      const p2 = { x: P.x + dx, y: P.y + dy };
      return ray(P.x, P.y, p2.x, p2.y);
    };
    const b = through(B), c = through(C);
    let h = `<line class="hit" x1="${m[0]}" y1="${m[1]}" x2="${m[2]}" y2="${m[3]}"/><line class="vis" ${stroke(o)} x1="${m[0]}" y1="${m[1]}" x2="${m[2]}" y2="${m[3]}"/>
      <line class="vis" ${stroke(o)} x1="${b[0]}" y1="${b[1]}" x2="${b[2]}" y2="${b[3]}"/><line class="vis" ${stroke(o)} x1="${c[0]}" y1="${c[1]}" x2="${c[2]}" y2="${c[3]}"/>
      <line class="vis" ${stroke(o)} stroke-dasharray="4 4" x1="${B.x}" y1="${B.y}" x2="${C.x}" y2="${C.y}"/>`;
    ['P0','P1','P2'].forEach((lab,i) => { const P=[A,B,C][i]; h += `<circle cx="${P.x}" cy="${P.y}" r="3" fill="${sty(o).color}"/><text class="fibt" x="${P.x+4}" y="${P.y-4}">${lab}</text>`; });
    return g(h);
  }
  if (kind === 'fchan') {
    const A = xy({ t: o.t1, p: o.p1 }), B = xy({ t: o.t2, p: o.p2 }), C = xy({ t: o.t3, p: o.p3 }); if (!A||!B||!C) return '';
    const dy = C.y - A.y, hide = o.hide || [];
    let h = '';
    for (const f of [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]) {
      if (hide.includes(f) || hide.includes(String(f))) continue;
      const y1 = A.y + dy * f, y2 = B.y + dy * f;
      const pts = extRay(A.x, y1, B.x, y2, W, H);
      h += `<line class="hit" data-lv="${f}" x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/><line class="vis fibl" data-lv="${f}" ${stroke(o)} x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/><text class="fibt" data-lv="${f}" x="${B.x+4}" y="${y2-2}">${f}</text>`;
    }
    return g(h);
  }
  if (kind === 'gsq') {
    const a = xy({ t: o.t1, p: o.p1 }), b = xy({ t: o.t2, p: o.p2 }); if (!a||!b) return '';
    const side = Math.max(Math.abs(b.x-a.x), Math.abs(b.y-a.y));
    const sx = b.x >= a.x ? 1 : -1, sy = b.y >= a.y ? 1 : -1;
    const x2 = a.x + side*sx, y2 = a.y + side*sy;
    const x = Math.min(a.x, x2), y = Math.min(a.y, y2);
    let h = `<rect class="hitf" x="${x}" y="${y}" width="${side}" height="${side}"/><rect class="box" x="${x}" y="${y}" width="${side}" height="${side}" ${stroke(o)} fill="${sty(o).color}10"/>`;
    [1/8,1/4,1/3,0.5,2/3,0.75,7/8].forEach(f => {
      h += `<line class="vis" ${stroke(o)} stroke-dasharray="3 3" x1="${a.x+side*sx*f}" y1="${a.y}" x2="${a.x+side*sx*f}" y2="${y2}"/>`;
      h += `<line class="vis" ${stroke(o)} stroke-dasharray="3 3" x1="${a.x}" y1="${a.y+side*sy*f}" x2="${x2}" y2="${a.y+side*sy*f}"/>`;
    });
    h += `<line class="vis" ${stroke(o)} x1="${a.x}" y1="${a.y}" x2="${x2}" y2="${y2}"/><line class="vis" ${stroke(o)} x1="${a.x}" y1="${y2}" x2="${x2}" y2="${a.y}"/>`;
    // 1x2 / 2x1 Gann rays
    [[1,2],[2,1],[1,3],[3,1],[1,4],[4,1]].forEach(([px,py]) => {
      const pts = extRay(a.x, a.y, a.x + side*sx*px, a.y + side*sy*py, W, H);
      h += `<line class="vis" ${stroke(o)} stroke-dasharray="2 3" x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}"/>`;
    });
    return g(h);
  }
  return '';
}
function posFromClicks(a, b) {
  const side = b.price < a.price ? 'long' : 'short', e = a.price, sl = b.price, tp = rnd(e + 2 * (e - sl));
  return { side, t1: a.t, t2: b.t > a.t ? b.t : a.t + settings.tf * 20, e, sl, tp };
}
function layoutSvg() {
  const svg = $('drawsvg'); let h = '';
  for (const kind of ['rect', 'circle', 'ellipse', 'tri', 'path', 'fib', 'fx', 'ffan', 'ftz', 'fcirc', 'fchan', 'gbox', 'gfan', 'gsq', 'pitch', 'pitchschiff', 'pitchmod', 'pitchin', 'xabcd', 'abcd', 'hs', 'brush', 'hi', 'plab', 'call', 'pos', 'ch', 'tl', 'ray', 'eline', 'info', 'xline', 'regr', 'hray', 'vl', 'txt', 'emo']) (draw[kind] || []).forEach((o, i) => { h += shapeSvg(kind, o, i); });
  if (measureTmp) h += shapeSvg('meas', measureTmp, -1, true);
  if (measureTmp && measureTmp._brush) h += shapeSvg(measureTmp.kind === 'highlighter' ? 'hi' : 'brush', measureTmp, -1, true);
  if (trendStart && mouse && (TWO_CLICK[tool] || THREE_CLICK[tool] || N_CLICK[tool])) {
    const rawP = yToPrice(mouse.y), rawT = l2t(chart.timeScale().coordinateToLogical(mouse.x));
    if (rawP != null && rawT != null) {
      const sn = magnetSnap(Math.round(rawT), rawP), b = { t: sn.t, price: sn.price }, a = trendStart;
      if (tool === 'channel' && channelPts.length === 2) h += shapeSvg('ch', { t1: channelPts[0].t, p1: channelPts[0].price, t2: channelPts[1].t, p2: channelPts[1].price, p3: b.price }, -1, true);
      else if (N_CLICK[tool] && channelPts.length) { const pts = channelPts.concat([b]).map(p => ({ t: p.t, p: p.price })); h += shapeSvg(N_KIND[tool], { pts, t1: pts[0].t, p1: pts[0].p, t2: pts[1] && pts[1].t, p2: pts[1] && pts[1].p, t3: pts[2] && pts[2].t, p3: pts[2] && pts[2].p }, -1, true); }
      else if (tool === 'measure') h += shapeSvg('meas', { t1: a.t, p1: a.price, t2: b.t, p2: b.price }, -1, true);
      else if (TWO_CLICK[tool] && TWO_CLICK[tool] !== 'meas' && TWO_CLICK[tool] !== 'zoom') {
        const k = TWO_CLICK[tool]; h += shapeSvg(k, k === 'pos' ? posFromClicks(a, b) : { t1: a.t, p1: a.price, t2: b.t, p2: b.price }, -1, true);
      }
    }
  }
  if (svg._h !== h) {
    svg.innerHTML = h; svg._h = h;
    svg.querySelectorAll('g[data-k]').forEach(g => {
      g.addEventListener('click', ev => {
        ev.stopPropagation();
        const k = g.dataset.k, i = +g.dataset.i;
        if (tool === 'eraser') { if (!drawFlags.lock) { pushUndo(); draw[k].splice(i, 1); saveDraw(); sel = null; sels = []; renderStyleBar(); if (window.TVUI) TVUI.renderObjects(); } return; }
        const lv = ev.target.closest && ev.target.closest('[data-lv]');
        if (lv && ev.target.classList && ev.target.classList.contains('fiblx')) { ev.preventDefault(); hideFibLevel(k, i, lv.dataset.lv); return; }
        selectDraw(k, i, ev.ctrlKey || ev.metaKey);
      });
      g.addEventListener('pointerdown', ev => {
        if (tool !== 'cursor' && tool !== 'crosshair') return;
        if (drawFlags.lock) return;
        ev.stopPropagation(); ev.preventDefault();
        selectDraw(g.dataset.k, +g.dataset.i, ev.ctrlKey || ev.metaKey);
        if (!(ev.ctrlKey || ev.metaKey) || selectedAll().length <= 1) startDrawMove(ev, g.dataset.k, +g.dataset.i);
      });
      g.addEventListener('contextmenu', ev => { ev.preventDefault(); ev.stopPropagation(); selectDraw(g.dataset.k, +g.dataset.i); drawingMenu(ev, g.dataset.k, +g.dataset.i); });
    });
    svg.querySelectorAll('circle.hd').forEach(c => c.addEventListener('pointerdown', e => startShapeDrag(e, +c.parentNode.dataset.i, c.dataset.h)));
  }
}
let sels = [];
function isSel(k, i) { return (sel && sel.k === k && sel.i === i) || sels.some(s => s.k === k && s.i === i); }
function selectDraw(k, i, add) {
  if (add) {
    if (isSel(k, i)) sels = sels.filter(s => !(s.k === k && s.i === i));
    else sels.push({ k, i });
    sel = sels[sels.length - 1] || null;
  } else { sel = { k, i }; sels = [{ k, i }]; }
  renderStyleBar(); layoutSvg();
}
function deselectDraw() { sel = null; sels = []; measureTmp = null; renderStyleBar(); if ($('drawsvg')) $('drawsvg')._h = ''; layoutSvg(); }
function selectedObj() { return sel && draw[sel.k] && draw[sel.k][sel.i]; }
function selectedAll() {
  const raw = (sels.length ? sels : (sel ? [sel] : [])).filter(s => draw[s.k] && draw[s.k][s.i]);
  const seen = new Set(); const out = [];
  raw.forEach(s => { const k = s.k + ':' + s.i; if (!seen.has(k)) { seen.add(k); out.push(s); } });
  return out;
}
function deleteSelected() {
  if (drawFlags.lock) return;
  const list = selectedAll(); if (!list.length) return;
  pushUndo();
  const by = {};
  list.forEach(s => { (by[s.k] || (by[s.k] = [])).push(s.i); });
  Object.keys(by).forEach(k => { by[k].sort((a,b)=>b-a).forEach(i => draw[k].splice(i, 1)); });
  sel = null; sels = []; saveDraw(); renderStyleBar(); if (window.TVUI) TVUI.renderObjects();
}
function hideFibLevel(k, i, lv) {
  const o = draw[k] && draw[k][i]; if (!o) return;
  const f = Number(lv);
  pushUndo();
  o.hide = o.hide || [];
  if (!o.hide.includes(f)) o.hide.push(f);
  saveDraw(); layoutSvg(); renderStyleBar();
}
function renderStyleBar() {
  const bar = $('styleBar'); if (!bar) return;
  const o = selectedObj();
  if (!o || drawFlags.hide) { bar.classList.remove('on'); bar.innerHTML = ''; return; }
  const s = sty(o);
  bar.innerHTML = `<input type="color" id="stCol" value="${s.color}"><select id="stW">${[1, 1.5, 2, 3, 4].map(v => `<option ${s.width == v ? 'selected' : ''} value="${v}">${v}px</option>`).join('')}</select>
    <select id="stSt"><option value="0" ${!s.style ? 'selected' : ''} value="0">Solid</option><option value="1" ${s.style == 1 ? 'selected' : ''} value="1">Dashed</option><option value="2" ${s.style == 2 ? 'selected' : ''} value="2">Dotted</option></select>
    <button class="icon-btn" id="stGear" title="Settings"><i data-icon="settings"></i></button>
    <button class="icon-btn" id="stLock" title="Lock">${icon('lock', 14)}</button>
    <button class="icon-btn" id="stMore" title="More">⋯</button>
    <button class="icon-btn" id="stDel" title="Delete"><i data-icon="trash-2"></i></button>`;
  Icons.hydrate(bar); bar.classList.add('on');
  $('stCol').oninput = e => { o.color = e.target.value; saveDraw(); layoutSvg(); };
  $('stW').onchange = e => { o.width = +e.target.value; saveDraw(); layoutSvg(); };
  $('stSt').onchange = e => { o.style = +e.target.value; saveDraw(); layoutSvg(); };
  $('stGear').onclick = () => { if (window.TVSET && sel) TVSET.openDrawing(sel.k, sel.i, 'style'); };
  $('stLock').onclick = () => { o.lock = !o.lock; saveDraw(); renderStyleBar(); };
  $('stMore').onclick = ev => {
    ev.stopPropagation();
    const m = document.createElement('div'); m.className = 'tv-fly'; m.style.position = 'absolute'; m.style.left = '0'; m.style.top = '32px'; m.style.bottom = 'auto';
    let tpls = []; try { tpls = JSON.parse(localStorage.getItem('rt-drawTpl') || '[]'); } catch (e) {}
    m.innerHTML = `<button type="button" data-m="tpl">Save as drawing template…</button>` + (tpls.map((t, i) => `<button type="button" data-m="apply" data-i="${i}">Apply “${esc(t.name)}”</button>`).join('') || '') + `<button type="button" data-m="unlock">${o.lock ? 'Unlock' : 'Lock'}</button><button type="button" data-m="del">Delete</button>`;
    bar.querySelectorAll('.tv-fly').forEach(x => x.remove()); bar.style.position = 'relative'; bar.appendChild(m);
    m.onclick = e2 => {
      const b = e2.target.closest('button'); if (!b) return; m.remove();
      if (b.dataset.m === 'del') deleteSelected();
      if (b.dataset.m === 'unlock') { o.lock = !o.lock; saveDraw(); renderStyleBar(); }
      if (b.dataset.m === 'tpl') { const name = prompt('Template name', 'My drawing'); if (!name) return; try { const arr = JSON.parse(localStorage.getItem('rt-drawTpl') || '[]'); arr.push({ name, kind: sel.k, style: { color: o.color, width: o.width, style: o.style, fill: o.fill, textColor: o.textColor, fontSize: o.fontSize } }); localStorage.setItem('rt-drawTpl', JSON.stringify(arr)); } catch (e) {} }
      if (b.dataset.m === 'apply') { try { const arr = JSON.parse(localStorage.getItem('rt-drawTpl') || '[]'); const t = arr[+b.dataset.i]; if (t && t.style) { Object.assign(o, t.style); saveDraw(); layoutSvg(); renderStyleBar(); } } catch (e) {} }
    };
  };
  $('stDel').onclick = deleteSelected;
}
function startDrawMove(e, k, i) {
  if ((e.ctrlKey || e.metaKey) && !drawFlags.lock) {
    pushUndo();
    const c = JSON.parse(JSON.stringify(draw[k][i]));
    draw[k].push(c); i = draw[k].length - 1; sel = { k, i }; saveDraw();
  }
  const o = draw[k][i]; if (!o || o.lock || drawFlags.lock) return;
  const rect = $('chart').getBoundingClientRect(), t0 = o.t1, p0 = o.p1 != null ? o.p1 : o.e, x0 = e.clientX, y0 = e.clientY;
  const orig = JSON.stringify(o);
  const axis = !!e.shiftKey;
  const move = ev => {
    let dt = l2t(chart.timeScale().coordinateToLogical(ev.clientX - rect.left)) - l2t(chart.timeScale().coordinateToLogical(x0 - rect.left));
    const dp0 = yToPrice(y0 - rect.top), dp1 = yToPrice(ev.clientY - rect.top); if (dp0 == null || dp1 == null) return;
    let dp = dp1 - dp0;
    if (axis || ev.shiftKey) { if (Math.abs(ev.clientX - x0) >= Math.abs(ev.clientY - y0)) dp = 0; else dt = 0; }
    if (o.t1 != null) o.t1 = Math.round(JSON.parse(orig).t1 + dt);
    if (o.t2 != null) o.t2 = Math.round((JSON.parse(orig).t2 || 0) + dt);
    if (o.p1 != null) o.p1 = rnd(JSON.parse(orig).p1 + dp);
    if (o.p2 != null) o.p2 = rnd(JSON.parse(orig).p2 + dp);
    if (o.p3 != null) o.p3 = rnd(JSON.parse(orig).p3 + dp);
    if (o.p != null) o.p = rnd((JSON.parse(orig).p || 0) + dp);
    if (o.t != null) o.t = Math.round((JSON.parse(orig).t || 0) + dt);
    if (o.e != null) { o.e = rnd(JSON.parse(orig).e + dp); o.sl = rnd(JSON.parse(orig).sl + dp); o.tp = rnd(JSON.parse(orig).tp + dp); }
    if (o.pts) { const src = JSON.parse(orig).pts || []; o.pts = src.map(pt => ({ t: Math.round((pt.t || 0) + dt), p: rnd((pt.p || 0) + dp) })); }
    layoutSvg();
  };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (JSON.stringify(o) !== orig) { pushUndo(); /* already mutated */ saveDraw(); } };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
function startShapeDrag(e, i, which) {
  e.preventDefault(); e.stopPropagation();
  const rect = $('chart').getBoundingClientRect(), o = draw.pos[i]; if (!o || drawFlags.lock) return;
  pushUndo();
  const move = ev => { const p = yToPrice(ev.clientY - rect.top); if (p == null) return; const v = rnd(p);
    if (which === 'tp' && (o.side === 'long' ? v > o.e : v < o.e)) o.tp = v; if (which === 'sl' && (o.side === 'long' ? v < o.e : v > o.e)) o.sl = v; };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); saveDraw(); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
function drawingMenu(e, k, i) {
  const m = $('ctxmenu'), names = { tl: 'Trend line', ray: 'Ray', hray: 'Horizontal ray', vl: 'Vertical line', ch: 'Channel', rect: 'Rectangle', circle: 'Circle', fib: 'Fib retracement', pos: 'Position', txt: 'Text', emo: 'Icon' };
  m.innerHTML = `<div class="mi hd">${names[k] || k}</div>
    <button class="mi" data-a="set">Settings…</button>
    <button class="mi" data-a="clone">Clone</button>
    <button class="mi" data-a="hide">Hide all drawings</button>
    <button class="mi" data-a="front">Bring to front</button>
    <button class="mi" data-a="back">Send to back</button>
    <button class="mi" data-a="del">Delete</button>`;
  m.hidden = false; m.style.left = Math.min(e.clientX, innerWidth - 230) + 'px'; m.style.top = Math.min(e.clientY, innerHeight - 220) + 'px';
  m.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return; m.hidden = true;
    if (b.dataset.a === 'set') { selectDraw(k, i); renderStyleBar(); }
    if (b.dataset.a === 'clone') { pushUndo(); const c = JSON.parse(JSON.stringify(draw[k][i])); if (c.t1) c.t1 += settings.tf * 4; if (c.t2) c.t2 += settings.tf * 4; draw[k].push(c); saveDraw(); }
    if (b.dataset.a === 'hide') { drawFlags.hide = true; document.body.classList.add('draw-hide'); $('hideDrawBtn') && $('hideDrawBtn').classList.add('on'); }
    if (b.dataset.a === 'front') { pushUndo(); const o = draw[k].splice(i, 1)[0]; draw[k].push(o); sel = { k, i: draw[k].length - 1 }; saveDraw(); }
    if (b.dataset.a === 'back') { pushUndo(); const o = draw[k].splice(i, 1)[0]; draw[k].unshift(o); sel = { k, i: 0 }; saveDraw(); }
    if (b.dataset.a === 'del') { sel = { k, i }; deleteSelected(); }
    if (window.TVUI) TVUI.renderObjects();
  };
}
function frame() { try { if (chart) { layoutOverlay(); layoutSvg(); renderEvents(); } } catch (e) { console.error(e); } requestAnimationFrame(frame); }

function setTool(t) {
  tool = t; trendStart = null; channelPts = []; measureTmp = null;
  document.querySelectorAll('#tools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  $('chartarea').className = 'tool-' + t;
  try { if (chart) chart.applyOptions({ crosshair: { mode: t === 'cursor' ? 2 : 0 } }); } catch (e) {}
}
function clickPoint(p) {
  const price0 = yToPrice(p.point.y); if (price0 == null) return null;
  const t0 = Math.round(l2t(p.logical != null ? p.logical : t2l(p.time)));
  const sn = magnetSnap(t0, price0);
  return { t: sn.t, price: rnd(sn.price) };
}
function onChartClick(p) {
  if (!S || !p.point) return;
  const pt0 = clickPoint(p);
  if (tool === 'cursor' || tool === 'crosshair') {
    if (replayPick && pt0) { pickReplayBar(pt0); return; }
    if (!(lastMod && lastMod.ctrl)) deselectDraw();
    return;
  }
  if (drawFlags.lock && tool !== 'zoom' && tool !== 'measure') return;
  const pt = pt0; if (!pt) return;
  if (tool === 'hline') { pushUndo(); draw.h.push({ p: pt.price, color: STY_DEF.color, width: 1, style: 1 }); saveDraw(); finishTool(); }
  else if (tool === 'xline') { pushUndo(); draw.xline.push({ t1: pt.t, p1: pt.price, color: STY_DEF.color, width: STY_DEF.width, style: 0 }); saveDraw(); finishTool(); }
  else if (tool === 'text' || tool === 'emoji' || tool === 'note') {
    if (tool === 'emoji') { openIconPal(pt); return; }
    const text = prompt(tool === 'note' ? 'Note' : 'Text', 'Note') || '';
    if (!text) { finishTool(); return; }
    pushUndo(); draw.txt.push({ t1: pt.t, p1: pt.price, text, color: STY_DEF.color }); saveDraw(); finishTool();
  }
  else if (tool === 'pricelabel') {
    pushUndo(); draw.plab.push({ t1: pt.t, p1: pt.price, text: px(pt.price), color: STY_DEF.color }); saveDraw(); finishTool();
  }
  else if (tool === 'path') {
    channelPts.push(pt); trendStart = channelPts[0];
  }
  else if (N_CLICK[tool]) {
    channelPts.push(pt);
    trendStart = channelPts[0];
    if (channelPts.length < N_CLICK[tool]) return;
    pushUndo();
    const pts = channelPts.map(p => ({ t: p.t, p: p.price }));
    const k = N_KIND[tool];
    const o = { pts, t1: pts[0].t, p1: pts[0].p, t2: pts[1] && pts[1].t, p2: pts[1] && pts[1].p, t3: pts[2] && pts[2].t, p3: pts[2] && pts[2].p, color: STY_DEF.color, width: STY_DEF.width, style: 0 };
    if (tool === 'callout') { const t = prompt('Callout', 'Note') || 'Note'; o.text = t; }
    (draw[k] || (draw[k] = [])).push(o);
    channelPts = []; saveDraw(); finishTool(); if (window.TVUI) TVUI.renderObjects();
  }
  else if (tool === 'zoom') {
    if (!trendStart) { trendStart = pt; return; }
    const a = trendStart, t0 = Math.min(a.t, pt.t), t1 = Math.max(a.t, pt.t);
    try { chart.timeScale().setVisibleRange({ from: t0, to: t1 || t0 + settings.tf * 20 }); } catch (e) {}
    finishTool();
  }
  else if (tool === 'measure') {
    if (!trendStart) { trendStart = pt; return; }
    measureTmp = { t1: trendStart.t, p1: trendStart.price, t2: pt.t, p2: pt.price }; trendStart = null; setTool('cursor');
  }
  else if (TWO_CLICK[tool]) {
    const k = TWO_CLICK[tool];
    if (!trendStart) { trendStart = pt; return; }
    const a = trendStart;
    if (lastMod.shift) pt = snapLocked(a, pt, tool);
    pushUndo();
    if (k === 'pos') { if (Math.abs(pt.price - a.price) < 1e-12) return; draw.pos.push(posFromClicks(a, pt)); }
    else if (k === 'vl') draw.vl.push({ t1: a.t, p1: a.price, color: STY_DEF.color, width: STY_DEF.width, style: 0 });
    else if (k === 'hray') draw.hray.push({ t1: a.t, p1: a.price, color: STY_DEF.color, width: STY_DEF.width, style: 0 });
    else {
      const o = { t1: a.t, p1: a.price, t2: pt.t, p2: pt.price, color: STY_DEF.color, width: STY_DEF.width, style: 0 };
      if (tool === 'callout') o.text = prompt('Callout', 'Note') || 'Note';
      draw[k].push(o);
    }
    saveDraw(); finishTool(); if (window.TVUI) TVUI.renderObjects();
  }
}

// context menu: right click chart => limit / stop orders at that price
let vertLock = false, vertLockT = null;


let cmpS = {};
async function updateCompare() {
  const list = (window.TVLAY ? TVLAY.compares() : (settings.compare || [])).filter(c => c && c.on !== false);
  if ($('cmpBtn')) $('cmpBtn').classList.toggle('on', list.length > 0);
  if (!chart) return;
  for (const k of Object.keys(cmpS)) { try { chart.removeSeries(cmpS[k]); } catch (e) {} }
  cmpS = {};
  if (!list.length) return;
  const L = settings.look || {};
  if (L.scale !== 'pct') { L.scale = 'pct'; L.log = false; try { applyLook(); } catch (e) {} }
  const now = nowT() || Math.floor(Date.now() / 1000);
  for (const c of list) {
    try {
      if (!insts.find(x => x.sym === c.sym)) continue;
      const rows = toBars(await rowsBefore(c.sym, now, 4000));
      const agg = E.aggregate(rows, settings.tf || 60).filter(b => b.t <= now);
      const ser = chart.addSeries(LightweightCharts.LineSeries, { color: c.color || '#f0b44c', lineWidth: 2, title: c.sym, lastValueVisible: true, priceLineVisible: false });
      ser.setData(agg.map(b => ({ time: b.t, value: b.c })));
      cmpS[c.sym] = ser;
    } catch (e) {}
  }
}
const ICONS = ['★','▲','▼','●','■','◆','✓','✕','⚠','🔥','🚀','💎','⚡','📌','🎯','↗','↘','😀'];
function openIconPal(pt) {
  const old = document.getElementById('iconPal'); if (old) old.remove();
  const wrap = document.createElement('div'); wrap.id = 'iconPal'; wrap.className = 'tv-fly';
  wrap.style.cssText = 'position:fixed;z-index:90;display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:8px;min-width:180px';
  wrap.innerHTML = ICONS.map(ch => '<button type="button" data-ch="'+ch+'" style="font-size:18px;height:32px;width:32px">'+ch+'</button>').join('');
  const r = $('tools') ? $('tools').getBoundingClientRect() : { right: 60, top: 80 };
  wrap.style.left = (r.right + 8) + 'px'; wrap.style.top = (r.top + 80) + 'px';
  document.body.appendChild(wrap);
  const done = ch => { wrap.remove(); if (!ch) { finishTool(); return; } pushUndo(); draw.emo.push({ t1: pt.t, p1: pt.price, ch, text: ch, color: STY_DEF.color }); saveDraw(); finishTool(); if (window.TVUI) TVUI.renderObjects(); };
  wrap.onclick = ev => { const b = ev.target.closest('[data-ch]'); if (b) done(b.dataset.ch); };
  const off = ev => { if (!ev.target.closest('#iconPal')) { document.removeEventListener('pointerdown', off, true); wrap.remove(); finishTool(); } };
  setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
}
function bindBrush() {
  const el = $('drawsvg') || $('chart'); if (!el || el._brush) return; el._brush = 1;
  el.addEventListener('pointerdown', e => {
    if (tool !== 'brush' && tool !== 'highlighter') return;
    if (drawFlags.lock || !chart) return;
    e.preventDefault();
    const rect = $('chart').getBoundingClientRect(), pts = [];
    const add = ev => {
      const t = Math.round(l2t(chart.timeScale().coordinateToLogical(ev.clientX - rect.left)));
      const pr = yToPrice(ev.clientY - rect.top); if (pr == null) return;
      pts.push({ t, p: pr });
      measureTmp = { _brush: 1, kind: tool, pts: pts.slice(), color: STY_DEF.color, width: tool === 'highlighter' ? 14 : 2, fill: 28 };
      layoutSvg();
    };
    add(e);
    const move = ev => add(ev);
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      measureTmp = null;
      if (pts.length > 1) { pushUndo(); const k = tool === 'highlighter' ? 'hi' : 'brush'; (draw[k] || (draw[k] = [])).push({ pts, color: STY_DEF.color, width: tool === 'highlighter' ? 14 : 2, fill: 28 }); saveDraw(); if (window.TVUI) TVUI.renderObjects(); }
      finishTool();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
}

function openScaleMenu(e, region) {
  const m = $('ctxmenu'), L = settings.look || {};
  if (region === 'price') {
    const mode = L.scale || (L.log ? 'log' : 'regular');
    m.innerHTML = `<div class="mi hd">Price scale</div>
      <button class="mi" data-a="auto">Auto scale</button>
      <button class="mi" data-a="resetP">Reset price scale</button>
      <button class="mi ${mode === 'regular' ? 'on' : ''}" data-mode="regular">Regular</button>
      <button class="mi ${mode === 'log' ? 'on' : ''}" data-mode="log">Logarithmic</button>
      <button class="mi ${mode === 'pct' ? 'on' : ''}" data-mode="pct">Percent</button>
      <button class="mi ${mode === 'index' ? 'on' : ''}" data-mode="index">Indexed to 100</button>
      <button class="mi" data-a="invert">${L.invert ? 'Uninvert scale' : 'Invert scale'}</button>
      <button class="mi" data-a="left">Move scale to the left</button>
      <button class="mi" data-a="right">Move scale to the right</button>
      <button class="mi" data-a="set">Scales and lines…</button>`;
  } else {
    m.innerHTML = `<div class="mi hd">Time scale</div>
      <button class="mi" data-a="goto">Go to date…</button>
      <button class="mi" data-a="resetT">Reset time scale</button>
      <button class="mi" data-a="setC">Chart settings…</button>`;
  }
  m.hidden = false; m.style.left = Math.min(e.clientX, innerWidth - 250) + 'px'; m.style.top = Math.min(e.clientY, innerHeight - 280) + 'px';
  m.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return; m.hidden = true;
    if (b.dataset.mode) { L.scale = b.dataset.mode; L.log = b.dataset.mode === 'log'; L.logTouched = true; saveSettings(); applyLook(); return; }
    if (b.dataset.a === 'auto') { try { chart.priceScale('right').applyOptions({ autoScale: true }); } catch (err) {} return; }
    if (b.dataset.a === 'resetP') { try { chart.priceScale('right').applyOptions({ autoScale: true, invertScale: false }); L.invert = false; saveSettings(); applyLook(); } catch (err) {} return; }
    if (b.dataset.a === 'invert') { L.invert = !L.invert; saveSettings(); applyLook(); return; }
    if (b.dataset.a === 'left') { L.scaleSide = 'left'; saveSettings(); applyLook(); return; }
    if (b.dataset.a === 'right') { L.scaleSide = 'right'; saveSettings(); applyLook(); return; }
    if (b.dataset.a === 'set') { openChartSettings('scales'); return; }
    if (b.dataset.a === 'goto') { const el = $('gotoDate'); if (el) { el.focus(); el.showPicker && el.showPicker(); } return; }
    if (b.dataset.a === 'resetT') { try { chart.timeScale().fitContent(); } catch (err) {} return; }
    if (b.dataset.a === 'setC') { openChartSettings('canvas'); }
  };
}
function onContext(e) {
  e.preventDefault();
  const rect = $('chart').getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
  const region = y > rect.height - 30 ? 'time' : (x > rect.width - 72 ? 'price' : 'chart');
  if (region === 'price' || region === 'time') { openScaleMenu(e, region); return; }
  const price = yToPrice(y);
  const pr = price != null ? xrnd(price) : null, mid = lastPrice(), above = pr != null && mid != null && pr > mid;
  const items = (S && started() && pr != null) ? (above
    ? [['Sell limit', 'limit', 'short', C.dn], ['Buy stop', 'stop', 'long', C.up]]
    : [['Buy limit', 'limit', 'long', C.up], ['Sell stop', 'stop', 'short', C.dn]]) : [];
  const m = $('ctxmenu');
  m.innerHTML = (pr != null ? `<div class="mi hd">${px(pr)}</div>` : '<div class="mi hd">Chart</div>') +
    items.map((it, i) => `<button class="mi" data-i="${i}"><span class="d" style="background:${it[3]}"></span>${it[0]} @ ${px(pr)}</button>`).join('') +
    (pr != null ? `<button class="mi" data-a="hline"><span class="d" style="background:${C.warn}"></span>Horizontal line @ ${px(pr)}</button>
    <button class="mi" data-a="alert">Add alert at ${px(pr)}</button>` : '') +
    `<button class="mi" data-a="reset">Reset chart view</button>
    <button class="mi" data-a="vert">${vertLock ? 'Unlock' : 'Lock'} vertical cursor</button>
    <button class="mi" data-a="rmdraw">Remove drawings</button>
    <button class="mi" data-a="rmind">Remove indicators</button>
    <button class="mi" data-a="set">Settings…</button>`;
  m.hidden = false; m.style.left = Math.min(e.clientX, innerWidth - 250) + 'px'; m.style.top = Math.min(e.clientY, innerHeight - 320) + 'px';
  m.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return; m.hidden = true;
    if (b.dataset.a === 'hline' && pr != null) { pushUndo(); draw.h.push({ p: pr, color: C.warn, width: 1, style: 1 }); saveDraw(); return; }
    if (b.dataset.a === 'alert' && pr != null) { if (window.TVUI) TVUI.addAlert(pr, '', inst && inst.sym); return; }
    if (b.dataset.a === 'reset') { try { chart.timeScale().fitContent(); chart.priceScale('right').applyOptions({ autoScale: true }); } catch (e) {} return; }
    if (b.dataset.a === 'vert') {
      vertLock = !vertLock;
      if (vertLock) {
        const t = mouse && mouse.x != null ? l2t(chart.timeScale().coordinateToLogical(mouse.x)) : nowT();
        vertLockT = t; pushUndo(); draw.vl.push({ t1: Math.round(t), p1: pr || lastPrice() || 0, color: '#8591a8', width: 1, style: 1, lockCursor: true }); saveDraw();
      } else {
        const i = (draw.vl || []).findIndex(o => o.lockCursor); if (i >= 0) { pushUndo(); draw.vl.splice(i, 1); saveDraw(); }
      }
      return;
    }
    if (b.dataset.a === 'rmdraw') { if (!confirm('Remove all drawings on this symbol?')) return; pushUndo(); draw = emptyDraw(); saveDraw(); sel = null; renderStyleBar(); if (window.TVUI) TVUI.renderObjects(); return; }
    if (b.dataset.a === 'rmind') {
      const I = settings.ind; I.ma.forEach(m => m.on = false); ['rsi','stoch','fstoch','macd','keltner','watson','ichi','bb','vwap','vol','levels','sessions'].forEach(k => I[k] = false);
      saveSettings(); if (window.TVUI) { TVUI.renderObjects(); } buildIndicatorSeries(); updateIndicators(true); return;
    }
    if (b.dataset.a === 'set') { openChartSettings('symbol'); return; }
    if (b.dataset.i != null && items[+b.dataset.i]) { openTicket(); const it = items[+b.dataset.i]; placePendingFromTicket(it[2], it[1], pr); }
  };
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('#ctxmenu')) $('ctxmenu').hidden = true; if (!e.target.closest('#pop') && !e.target.closest('#instBtn') && !e.target.closest('#helpBtn') && !e.target.closest('[data-pop]')) closePop(); });

// ---------------- session ----------------
const getPlayed = () => LS.get('played', []);
const getNotes = () => { const n = LS.get('notes', {}); for (const k of Object.keys(n)) if (typeof n[k] === 'string') n[k] = { text: n[k], ts: 1 }; return n; };
function markPlayed(key) { const p = getPlayed(); if (!p.includes(key)) { p.push(key); LS.set('played', p); touchSync(); } }
const dayOf = t => new Date(t * 1000).toISOString().slice(0, 10);
function instClass(i) {
  const s = ((i.sym || '') + ' ' + (i.name || '')).toUpperCase();
  if (/XAU|XAG|GOLD|SILVER/.test(s)) return 'commodities';
  if (i.market === 'crypto') return 'crypto';
  if (i.market === 'forex') return 'forex';
  if (/CL=F|GC=F|LIGHTCMD|GASCMD|BRENT|CRUDE|NATGAS|WTI|OIL/.test(s)) return 'commodities';
  return 'indices';
}
function inMarket(i, market) {
  if (!market || market === 'any') return true;
  if (market === 'futures') return i.market === 'futures';
  return instClass(i) === market;
}
function sessionRule(dayStr, sess) {
  const spec = SESS_SPEC[sess];
  if (!spec) return null;
  const [y, m, d] = dayStr.split('-').map(Number);
  return { start: E.zonedToUnix(y, m, d, spec.h, spec.min, spec.tz), len: spec.len, tz: spec.tz, label: spec.label };
}
function startRule(i, dayStr) {
  const [y, m, d] = dayStr.split('-').map(Number), o = i.open.type;
  if (o === 'us') return { start: E.zonedToUnix(y, m, d, 8, 30, 'America/Chicago'), len: 6.5 * 3600, tz: 'America/Chicago', label: 'US open 8:30 CT' };
  if (o === 'fx') return Math.random() < 0.5
    ? { start: E.zonedToUnix(y, m, d, 8, 0, 'Europe/London'), len: 7 * 3600, tz: 'Europe/London', label: 'London open' }
    : { start: E.zonedToUnix(y, m, d, 8, 0, 'America/New_York'), len: 6 * 3600, tz: 'America/New_York', label: 'New York open' };
  if (o === 'eu') return { start: E.zonedToUnix(y, m, d, 8, 0, 'Europe/London'), len: 7 * 3600, tz: 'Europe/London', label: 'London open' };
  if (o === 'jp') return { start: E.zonedToUnix(y, m, d, 9, 0, 'Asia/Tokyo'), len: 6 * 3600, tz: 'Asia/Tokyo', label: 'Tokyo open' };
  return { start: E.zonedToUnix(y, m, d, Math.floor(Math.random() * 24), 0, 'UTC'), len: 6 * 3600, tz: 'UTC', label: 'Random hour' };
}
// history depth: pick.range = { from: 'YYYY', to: 'YYYY' } (either may be empty). Only whole years are shown, never the day.
function inRange(day, rg) { if (!rg) return true; const y = day.slice(0, 4); return (!rg.from || y >= rg.from) && (!rg.to || y <= rg.to); }
function rangeDays(i, rg) { return rg && (rg.from || rg.to) ? i.days.filter(d => inRange(d, rg)) : i.days; }
function yearsOf(i) { return i.days.length ? (new Date(i.days[i.days.length - 1]) - new Date(i.days[0])) / (365.25 * 86400e3) : 0; }
async function pickSession(market, sym, depth, rg, sess) {
  const pool = insts.map(i => ({ i, days: rangeDays(i, rg) })).filter(x => x.days.length > 3 && inMarket(x.i, market) && (!sym || x.i.sym === sym));
  if (!pool.length) throw new Error(rg && (rg.from || rg.to) ? 'No data in that year range for that choice. Widen the range.' : 'No cached data for that choice. Run: python3 fetch.py');
  const played = getPlayed();
  for (let attempt = 0; attempt < 80; attempt++) {
    const pk = pool[Math.floor(Math.random() * pool.length)], i = pk.i, day = pk.days[Math.floor(Math.random() * pk.days.length)];
    const use = !sess ? '' : sess === 'random' ? ['asia', 'london', 'ny'][Math.floor(Math.random() * 3)] : sess;
    const r = (use && sessionRule(day, use)) || startRule(i, day);
    const wd = E.localWeekday(r.start, r.tz); if (wd === 0 || wd === 6) continue;
    if (!i.days.includes(dayOf(r.start)) || !i.days.includes(dayOf(r.start + r.len))) continue;
    const key = i.sym + '|' + (i.open.type === 'random' ? r.start : day); if (played.includes(key)) continue;
    const hist = toBars(await rowsBefore(i.sym, r.start, HIST));
    const bars = toBars(await rowsFrom(i.sym, r.start, r.start + CHUNK));
    if (hist.length < 300 || bars.length < CHUNK / 60 * 0.8) continue;
    return { inst: i, rule: r, key, hist, bars };
  }
  if (played.length && !depth) { LS.set('played', []); return pickSession(market, sym, 1, rg, sess); }
  throw new Error('Could not find a usable session.');
}
// a specific date: time = 'rule' (instrument's usual open) | 'london' | 'ny' | 'tokyo' | 'HH:MM' in the chart time zone
async function pickExact(sym, day, time) {
  const i = insts.find(x => x.sym === sym); if (!i) throw new Error('Pick a market first.');
  if (!i.days.includes(day)) throw new Error(`No data for ${i.short || i.sym} on ${day}. Available: ${i.days[0]} to ${i.days[i.days.length - 1]}.`);
  const [y, m, d] = day.split('-').map(Number);
  let r;
  if (!time || time === 'rule') { r = startRule(i, day); if (i.open.type === 'random') r = { start: E.zonedToUnix(y, m, d, 13, 30, 'UTC'), len: 6 * 3600, tz: 'UTC', label: 'Chosen date' }; }
  else if (time === 'london') r = { start: E.zonedToUnix(y, m, d, 8, 0, 'Europe/London'), len: 7 * 3600, tz: 'Europe/London', label: 'London open' };
  else if (time === 'ny') r = { start: E.zonedToUnix(y, m, d, 9, 30, 'America/New_York'), len: 6.5 * 3600, tz: 'America/New_York', label: 'New York open' };
  else if (time === 'tokyo') r = { start: E.zonedToUnix(y, m, d, 9, 0, 'Asia/Tokyo'), len: 6 * 3600, tz: 'Asia/Tokyo', label: 'Tokyo open' };
  else { const [hh, mm] = time.split(':').map(Number); r = { start: E.zonedToUnix(y, m, d, hh, mm, settings.tz), len: 6 * 3600, tz: settings.tz, label: 'Chosen time' }; }
  const hist = toBars(await rowsBefore(i.sym, r.start, HIST)), bars = toBars(await rowsFrom(i.sym, r.start, r.start + CHUNK));
  if (bars.length < 30) throw new Error('The market was closed (or data is missing) at that time. Try another time or day.');
  return { inst: i, rule: r, key: i.sym + '|' + (i.open.type === 'random' ? r.start : day), hist, bars };
}
async function startSession(market, sym, balance, opt) {
  opt = opt || {};
  try {
    if (S) endSessionFlatten(); else if (account.pos) { account.flatten(account.pos.entry, account.pos.entryTime, 'session end'); }
    const p = opt.live ? await pickLive(sym, opt.live) : opt.day ? await pickExact(sym, opt.day, opt.time) : await pickSession(market, sym, 0, opt.range, opt.session);
    if (opt.chal) balance = opt.chal.size;
    if (balance != null && (opt.chal || Math.abs(balance - account.balance) > 0.005)) { const ctx = [account.inst, account.sessionId]; Object.assign(account, new E.Account({ startBalance: balance, epoch: Date.now(), ts: Date.now() }), { inst: ctx[0], sessionId: ctx[1] }); }
    account.pending = []; saveAccount();
    if (opt.chal) { settings.chal = opt.chal; settings.chal.tradeN = account.trades.length; }
    markPlayed(p.key); inst = p.inst;
    if (isProxyDay(inst, dayOf(p.rule.start))) { p.rule.label += ' · CFD proxy'; toast('info', 'Proxy history', `This day uses ${(insts.find(x => x.sym === inst.proxy) || {}).name || inst.proxy} prices (no ${inst.short || inst.sym} 1m on file). Contract size stays ${inst.short || inst.sym}.`); }
    S = { sym: inst.sym, id: inst.sym + '-' + p.rule.start, key: p.key, start: p.rule.start, planEnd: p.rule.start + p.rule.len, label: p.rule.label, hist: p.hist, bars: p.bars,
      loadedTo: p.rule.start + CHUNK, idx: 0, tick: 0, forming: null, path: null, last: p.hist.length ? p.hist[p.hist.length - 1].c : null, ended: false,
      startBalance: account.balance, eq: [[p.rule.start, account.balance]], playing: false, acc: 0 };
    if (opt.live) { S.live = Live.create(p.rule.start, Date.now()); S.liveT = p.rule.start; S.id = inst.sym + '-live-' + S.live.wall0; }
    if (!LS.get('tzPinned', false) && TZS.includes(p.rule.tz)) { settings.tz = p.rule.tz; $('tz').value = p.rule.tz; }
    account.setContext(inst, S.id); applyCosts(); loadEvents();
    draw = drawFor(inst.sym);
    closeStartModal(); const sumClose = $('sumClose'); if (sumClose) sumClose.click();
    if (!isMobileTicket() && !(ticketWin && !ticketWin.closed)) { settings.side = true; applyTicketChrome(); }
    resetTicketForInst(); saveSession(); saveSettings(); setChartData(); setPlaying(false); refresh(); renderDock();
    loadHourly(S);
    if (S.live) await liveEnsure(S.start);
    const mkt = S.live ? Live.marketState(S.bars, S.idx, S.liveT || S.start) : { open: true };
    toast('info', inst.name, mkt.open ? 'Market open' : (mkt.until ? 'Market closed · opens ' + fmtTime(mkt.until, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'Market closed'));
  } catch (e) {
    if (opt.fromModal) throw e;
    toast('error', 'Could not start session', e.message);
  }
}
// ---------------- live session (76 h, anchored to the wall clock) ----------------
async function pickLive(sym, start) {
  const i = insts.find(x => x.sym === sym); if (!i) throw new Error('Pick a market first.');
  const hist = toBars(await rowsBefore(i.sym, start, HIST)), bars = toBars(await rowsFrom(i.sym, start, start + CHUNK));
  if (hist.length < 100) throw new Error('Not enough history before that time. Pick a later date.');
  return { inst: i, rule: { start, len: Live.LEN, tz: settings.tz, label: 'Live session' }, key: i.sym + '|live|' + start, hist, bars };
}
async function liveEnsure(target) {   // load 1m files (one UTC day at a time) up to the target data time
  const end = S.live.data0 + S.live.len + 60;
  while (S.loadedTo < end && (S.loadedTo < target + 1800 || !S.bars[S.idx])) {   // keep looking ahead through a closed market so the banner can say when it reopens
    const to = Math.min(end, S.loadedTo + 86400), more = toBars(await rowsFrom(S.sym, S.loadedTo, to));
    if (!S || !S.live) return; S.loadedTo = to; if (more.length) S.bars = S.bars.concat(more);
  }
}
let liveBusy = false;
async function liveTick() {
  if (!S || !S.live || S.ended || liveBusy) return;
  liveBusy = true;
  try {
    const Sess = S, target = Live.dataNow(S.live, Date.now()); S.liveT = target;
    await liveEnsure(target); if (S !== Sess) return;
    const b = S.bars[S.idx];
    if (b && b.t + S.tick < target - 120) {   // came back after a while: run every missed bar through the engine, in order
      const g = Math.pow(10, dec() + 2), r = v => Math.round(v * g) / g, active = settings.chal && settings.chal.status === 'active';
      const st = Live.catchUp(account, S.bars, { idx: S.idx, tick: S.tick }, target - 60, { tickPath: x => E.tickPath(x, 60), round: r,
        stop: active ? price => chalBreached(price) : null, onBar: x => { S.last = x.c; S.eq.push([x.t + 60, Math.round(account.equity(x.c) * 100) / 100]); } });
      S.idx = st.idx; S.tick = st.tick; S.forming = null; S.path = null;
      if (st.events.length) { onEvents(st.events); toast('info', 'Caught up', `${dur(target - b.t)} of market ran while you were away. ${st.events.length} order event(s) filled in order.`); }
      if (active) evalChallenge();
      setChartData(); updateMarkers(); saveAccount(); saveSession();
    }
    let n = 0; const i0 = S.idx;
    while (S.bars[S.idx] && S.bars[S.idx].t + S.tick < target && n++ < 400) { if (!step()) break; }
    if (S.idx !== i0) saveSession();
    if (Live.done(S.live, Date.now()) && !S.ended) { endSessionFlatten(); S.ended = true; saveSession(); setPlaying(false); showSummary(true); }
  } finally { liveBusy = false; }
  refresh();
}
function endLive() {
  if (!S || !S.live) return;
  if (!confirm('End the live session now? Any open position is closed at the current price.')) return;
  endSessionFlatten(); S.ended = true; saveSession(); setPlaying(false); refresh(); showSummary(false);
}
function renderLiveBar() {
  const el = $('liveBar'); if (!el) return;
  const on = !!(S && S.live && !S.ended); el.hidden = !on; document.body.classList.toggle('livesess', on); if (!on) return;
  const now = Date.now(), ms = Live.marketState(S.bars, S.idx, S.liveT || S.start);
  const closed = !ms.open ? (ms.until ? `Market closed · opens ${fmtTime(ms.until, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Market closed (no more data)') : '';
  $('lvEl').textContent = Live.fmtDur(Live.elapsed(S.live, now)); $('lvLeft').textContent = Live.fmtDur(Live.left(S.live, now));
  $('lvMkt').textContent = closed; $('lvMkt').hidden = !closed;
  const mob = document.body.classList.contains('mobile'); $('lvSync').textContent = cloud.enabled ? (mob ? 'Synced' : 'Synced to your devices') : (mob ? 'On this device only' : 'On this device only (cloud sync not set up yet)');
  $('lvSync').className = cloud.enabled ? 'ok' : 'warn';
}
function openLiveModal() {
  closePop && closePop();
  const sel = $('lvInst'), cur = sel.value || 'BTCUSDT';
  sel.innerHTML = insts.filter(i => i.days.length > 5).map(i => `<option value="${i.sym}">${esc(i.short || i.sym)} · ${MARKETS[i.market]}</option>`).join('');
  sel.value = insts.some(i => i.sym === cur) ? cur : insts[0].sym; liveDefault(); $('liveModal').hidden = false;
}
function liveDefault() {
  const i = insts.find(x => x.sym === $('lvInst').value); if (!i) return;
  const t = Live.defaultStart(i.days, E.zonedToUnix, settings.tz, 18, 0, i.market === 'crypto' ? [1, 2, 3] : [3]) || (Date.parse(i.days[Math.max(0, i.days.length - 4)] + 'T23:00:00Z') / 1000);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: settings.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t * 1000)).map(x => [x.type, x.value]));
  $('lvStart').value = `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  $('lvTz').textContent = settings.tz.replace('_', ' ');
  $('lvNote').textContent = i.market === 'crypto' ? 'Crypto trades all weekend.' : 'Forex, futures and CFDs close Friday afternoon and reopen Sunday evening, like the real market: the clock keeps running while it is closed.';
}
async function goLiveFromModal() {
  const v = $('lvStart').value, sym = $('lvInst').value; if (!v) return;
  const [d, hm] = v.split('T'), [y, m, dd] = d.split('-').map(Number), [hh, mm] = hm.split(':').map(Number);
  const start = E.zonedToUnix(y, m, dd, hh, mm, settings.tz);
  if (S && !S.ended && S.live && !confirm('A live session is already running. Replace it?')) return;
  const b = $('lvGo'); b.disabled = true;
  try { await startSession(insts.find(i => i.sym === sym).market, sym, null, { live: start }); if (S && S.live) { $('liveModal').hidden = true; setPlaying(true); liveTick(); } }
  finally { b.disabled = false; }
}

async function maybeLoadMore() {
  if (!S || S.loading) return; if (S.bars.length - S.idx > PREFETCH / 60) return;
  S.loading = true;
  try { const more = toBars(await rowsFrom(S.sym, S.loadedTo, S.loadedTo + CHUNK)); S.loadedTo += CHUNK; if (more.length) S.bars = S.bars.concat(more); else S.exhausted = true; } catch (e) {}
  S.loading = false;
}
function saveSession() {
  if (!S) return;
  const rec = { sym: S.sym, id: S.id, key: S.key, start: S.start, planEnd: S.planEnd, label: S.label, idx: S.idx, ended: S.ended, live: S.live || null, startBalance: S.startBalance, ts: (LS.get('session', null) || {}).ts || 0 };
  stamp('session', rec, sharedPlain);
  LS.set('session', rec); LS.set('eq', { sid: S.id, pts: S.eq.slice(-700) });
  saveDraw(); touchSync();
}
async function restoreSession() {
  const s = LS.get('session', null); if (!s) return false;
  inst = insts.find(i => i.sym === s.sym); if (!inst) return false; loadEvents();
  try {
    const hist = toBars(await rowsBefore(s.sym, s.start, HIST));
    const to = s.start + Math.max(CHUNK, Math.ceil((s.idx * 60 + 1800) / CHUNK) * CHUNK);
    const bars = toBars(await rowsFrom(s.sym, s.start, to));
    const eq = LS.get('eq', null);
    S = Object.assign({ hist, bars, loadedTo: to, forming: null, path: null, tick: 0, acc: 0, playing: false, last: hist.length ? hist[hist.length - 1].c : null }, s,
      { eq: eq && eq.sid === s.id && eq.pts && eq.pts.length ? eq.pts : [[s.start, s.startBalance]] });
    account.setContext(inst, S.id); applyCosts();
    draw = drawFor(inst.sym);
    setChartData(); resetTicketForInst(true); loadHourly(S);
    return true;
  } catch (e) { console.error(e); S = null; return false; }
}

// ---------------- playback ----------------
function step() {
  const bar = S.bars[S.idx];
  if (!bar) { maybeLoadMore(); return false; }
  const path = S.path && S.path.t === bar.t ? S.path.p : (S.path = { t: bar.t, p: E.tickPath(bar, 60) }).p;
  const g = Math.pow(10, dec() + 2), r = v => Math.round(v * g) / g, price = r(path[S.tick]);
  if (!S.forming || S.forming.t !== bar.t) S.forming = { t: bar.t, o: r(path[0]), h: r(path[0]), l: r(path[0]), c: r(path[0]) };
  S.forming.h = Math.max(S.forming.h, price); S.forming.l = Math.min(S.forming.l, price); S.forming.c = price;
  const ev = account.onTick(price, bar.t + S.tick, S.tick === 0);
  if (ev.length) onEvents(ev);
  syncLev(); checkLiquidation(price, bar.t + S.tick);
  if (window.TVUI && inst && S._alertPx != null) TVUI.checkAlerts(price, S._alertPx, inst.sym, bar.t + S.tick);
  S._alertPx = price;
  if (chalBreached(price)) { S.tick++; evalChallenge(); refresh(); return false; }
  S.tick++;
  if (S.tick >= 60) {
    S.forming = Object.assign({}, bar); S.idx++; S.tick = 0; pushForming(); S.forming = null; S.last = bar.c;
    S.eq.push([bar.t + 60, Math.round(account.equity(bar.c) * 100) / 100]);
  } else pushForming();
  if (!S.ended && nowT() >= S.planEnd) { S.ended = true; setPlaying(false); showSummary(true); }
  return true;
}
function setPlaying(on) {
  if (!S) on = false;
  if (S && S.live && !S.ended) on = true;   // a live session never pauses
  if (S) S.playing = on;
  const b = $('pauseBtn'); if (b) { b.hidden = !S || !!(S.live && !S.ended); b.innerHTML = icon(on ? 'pause' : 'play', 18); b.title = on ? 'Pause' : 'Resume'; }
  if (on) { S.lastWall = performance.now(); if (!loop) loop = setInterval(tickLoop, 100); if (settings.sound && !actx) beep([[1, 0.01]]); }
  else if (loop) { clearInterval(loop); loop = null; saveSession(); }
  refresh(); renderReplayBar();
}
function tickLoop() {
  if (!S || !S.playing) return;
  if (S.live) { liveTick(); return; }
  const now = performance.now(), dt = Math.min(now - S.lastWall, 5000); S.lastWall = now;
  const spd = (S.live ? 1 : replaySpeed());
  S.acc += dt / 1000 * spd;
  let n = Math.floor(S.acc); S.acc -= n;
  while (n-- > 0) { if (!step()) { S.acc = 0; break; } }
  maybeLoadMore(); refresh();
  if (now - (S.lastSave || 0) > 10000) { S.lastSave = now; saveSession(); }
}
function skip(mins) {
  if (!S || settings.strict || S.live) return;
  let n = mins * 60; while (n-- > 0) if (!step()) break;
  maybeLoadMore(); setChartData(); refresh(); saveSession();
}
function stepBar() { // finish the current minute
  if (!S || settings.strict || S.live) return;
  let n = S.tick === 0 ? 60 : 60 - S.tick; while (n-- > 0) if (!step()) break;
  setChartData(); refresh();
}

// ---------------- order ticket ----------------
// Strings the inputs show. Ticks never write these, so a focused field keeps what the user typed.
const ticketFields = {
  size: String(settings.ord.size ?? ''),
  riskVal: String(settings.ord.riskVal ?? ''),
  sl: settings.ord.sl == null ? '' : String(settings.ord.sl),
  tp: settings.ord.tp == null ? '' : String(settings.ord.tp),
  limit: '',
};
let ticketSnap = null, ticketFrame = 0;
const ticketListeners = new Set();
function emitTicket(now) {
  ticketSnap = null;
  if (now) {
    if (ticketFrame) { cancelAnimationFrame(ticketFrame); ticketFrame = 0; }
    ticketListeners.forEach(cb => cb());
    return;
  }
  if (ticketFrame) return;
  ticketFrame = requestAnimationFrame(() => {
    ticketFrame = 0;
    ticketSnap = null;
    ticketListeners.forEach(cb => cb());
  });
}
function onTicket(cb) { ticketListeners.add(cb); return () => ticketListeners.delete(cb); }
function currentOrd() {
  const o = settings.ord;
  return Object.assign({}, o, {
    size: fieldNum(ticketFields.size) ?? 0,
    riskVal: fieldNum(ticketFields.riskVal) ?? 0,
    sl: ticketFields.sl,
    tp: ticketFields.tp,
  });
}
function ordState() {
  const d = currentOrd();
  settings.ord.size = d.size; settings.ord.riskVal = d.riskVal; settings.ord.sl = d.sl; settings.ord.tp = d.tp;
  return settings.ord;
}
function modeFor(o) { return o.sizeMode === 'risk' && o.stopMode === 'usd' ? 'pts' : o.stopMode; }
// returns {size, r, error}
function ticket(side, entry) {
  const o = currentOrd(), mode = modeFor(o), slv = o.sl === '' ? null : Number(o.sl), tpv = o.tp === '' ? null : Number(o.tp);
  let size = o.size;
  if (o.sizeMode === 'risk') {
    const riskUsd = o.riskMode === 'pct' ? account.balance * o.riskVal / 100 : o.riskVal;
    const probe = E.resolveStops(inst, side, entry, 1, mode, slv, null);
    if (!probe.slDist) return { size: 0, r: probe, error: 'Enter a stop loss to size by risk' };
    size = E.sizeFromRisk(inst, riskUsd, probe.slDist, entry);
    if (!(size > 0)) return { size: 0, r: probe, error: `Risk ${money(riskUsd)} is too small for the minimum size (${inst.step})` };
  }
  if (!(size > 0)) return { size: 0, r: {}, error: 'Enter a size' };
  return { size, r: E.resolveStops(inst, side, entry, size, mode, slv, tpv) };
}
// ---------------- leverage (crypto, isolated margin) ----------------
function levOn() { return !!(window.Lev && inst && inst.market === 'crypto' && !(settings.chal && settings.chal.status === 'active')); }
function chalActive() { return !!(settings.chal && settings.chal.status === 'active'); }
// every market without the crypto leverage slider (and every market in a prop challenge) gets a margin cap
function capOn() { return !!(window.Lev && Lev.capFor && inst && !levOn()); }
function curCap() { return Lev.capFor(inst, chalActive()); }
function capMax(side, entry) {
  const mid = lastPrice(); if (mid == null) return null;
  const p = account.pos, eq = account.equity(mid), n = p ? account.notional(p.size, mid) : 0;
  if (Lev.DAY_MARGIN && Lev.DAY_MARGIN[inst.sym]) {   // real futures: contracts x day margin (+ prop contract limit)
    const c = Lev.futMaxContracts(eq + (p ? p.size * Lev.DAY_MARGIN[inst.sym] : 0), inst.sym, chalActive() ? settings.chal.size : 0);
    return Math.max(0, c - (p && p.side === side ? p.size : 0) + (p && p.side !== side ? p.size : 0));
  }
  return Lev.capMaxSize(eq, curCap(), account.notional(1, entry), p && p.side === side ? n : 0, p && p.side !== side ? n : 0, inst.step);
}
function curLev() { return window.Lev ? Lev.clampLev(settings.lev || 10) : 1; }
function usedMargin() { const p = account.pos; return levOn() && p ? (p.margin || 0) : 0; }
function availBal() { return account.balance - usedMargin(); }
function maxOpenSize(side) {
  const p = lastPrice(); if (!levOn() || p == null) return null;
  const entry = side === 'short' ? account.bid(p) : account.ask(p);
  let avail = availBal();
  if (account.pos && side && account.pos.side !== side) avail += account.pos.margin || 0;   // reversing frees the old margin
  const c = account.commission, fee = c && c.type === 'pct' && c.value > 0 ? c.value / 100 : 0;
  return Lev.maxSize(avail, entry, curLev(), inst.mult, inst.step, fee);
}
// keep margin and liquidation price on the open position in step with its size and average entry
function syncLev() {
  const p = account.pos; if (!p) return;
  if (!levOn()) { if (p.liq) { delete p.liq; delete p.margin; delete p.lev; } return; }
  const key = p.size + '@' + p.entry; if (p.levKey === key) return;
  p.lev = p.lev || curLev(); p.margin = account.notional(p.size, p.entry) / p.lev; p.liq = Lev.liqPrice(p.side, p.entry, p.lev); p.levKey = key;
}
function checkLiquidation(price, time) {
  const p = account.pos; if (!p) return false;
  if (!levOn()) {
    if (!capOn()) return false;
    const fm = Lev.DAY_MARGIN && Lev.DAY_MARGIN[inst.sym], cap = curCap(), eq = account.equity(price);
    if (fm ? !(eq < 0.5 * p.size * fm) : !Lev.stopOut(eq, account.notional(p.size, price), cap)) return false;
    const ev = account.flatten(xrnd(account.exitPrice(price)), time, 'margin call'), t = ev[0] && ev[0].trade;
    toast('loss', `Margin call · position closed`, `Equity fell below half the margin needed${fm ? '' : ' at ' + cap + ':1'}${t ? ' · ' + money(t.pnl, true) : ''}`);
    saveAccount(); updateMarkers(); renderDock(); refresh();
    return true;
  }
  syncLev(); if (!Lev.hit(p.side, p.liq, price, price)) return false;
  const margin = p.margin, ev = account.flatten(xrnd(p.liq), time, 'liquidation'), t = ev[0] && ev[0].trade;
  if (t) { t.pnl = -margin; t.r = null; t.gross = -margin + (t.comm || 0) + (t.funding || 0); t.grossMid = t.gross + (t.spread || 0); account.rebalance(); }   // parts add up: pnl = gross - comm - funding
  toast('loss', `Liquidated · ${money(-margin, true)}`, `${p.side === 'long' ? 'Long' : 'Short'} ${t ? t.size : ''} at ${p.lev}x hit ${px(p.liq)}`);
  saveAccount(); updateMarkers(); renderDock(); refresh();
  return true;
}
function levCheck(side, size, entry, sl) {
  if (!levOn()) {
    if (!capOn()) return null;
    const mid = lastPrice(), e = entry != null ? entry : mid; if (e == null) return null;
    const mx = capMax(side, e); if (mx == null) return null;
    if (size > mx + 1e-9) {
      const fm = Lev.DAY_MARGIN && Lev.DAY_MARGIN[inst.sym];
      return (fm ? `Max ${mx} more contracts ($${fm} day margin each)` : `Max size at ${curCap()}:1 margin is ${mx} ${inst.unit || ''}`.trim()) + (chalActive() ? ' (challenge limit)' : '');
    }
    return null;
  }
  if (entry != null && sl != null) {
    const same = account.pos && account.pos.side === side, lev = same && account.pos.lev ? account.pos.lev : curLev();
    if (Lev.stopPastLiq(side, sl, Lev.liqPrice(side, entry, lev))) return `Stop loss is past the liquidation price (${px(Lev.liqPrice(side, entry, lev))} at ${lev}x)`;
  }
  const same = account.pos && account.pos.side === side ? account.pos.size : 0;
  const mx = maxOpenSize(side); if (mx == null) return null;
  if (size > mx + 1e-9) return `Max open at ${curLev()}x is ${mx} ${inst.unit || ''}`.trim() + (same ? ' more' : '');
  return null;
}
function marketOrder(side) {
  if (!S) return;
  if (!started()) return toast('warn', 'Press Play first', 'Prices only exist once the clock is running.');
  const mid = lastPrice(), entry = xrnd(side === 'long' ? account.ask(mid) : account.bid(mid));
  const t = ticket(side, entry); if (t.error) return toast('error', 'Order not sent', t.error);
  const le = levCheck(side, t.size, entry, t.r.sl); if (le) return toast('error', 'Order not sent', le);
  try {
    const ev = account.order(side, t.size, entry, nowT(), { sl: t.r.sl, tp: t.r.tp });
    for (const e of ev) if (e.type === 'open' || e.type === 'add') toast('info', `${side === 'long' ? 'Bought' : 'Sold'} ${t.size} @ ${px(entry)}`, t.r.sl != null || t.r.tp != null ? `SL ${px(t.r.sl)} · TP ${px(t.r.tp)}` : '');
    onEvents(ev.filter(e => e.type === 'close'), true); afterTrade();
  } catch (err) { toast('error', 'Order rejected', err.message); }
}
function placePendingFromTicket(side, type, price) {
  if (!S || !started()) return toast('warn', 'Press Play first');
  const t = ticket(side, price); if (t.error) return toast('error', 'Order not placed', t.error);
  const le = levCheck(side, t.size, price, t.r.sl); if (le) return toast('error', 'Order not placed', le);
  try { account.placePending(type, side, t.size, price, lastPrice(), nowT(), { sl: t.r.sl, tp: t.r.tp }); saveAccount(); renderDock(); toast('info', `${side === 'long' ? 'Buy' : 'Sell'} ${type} placed`, `${t.size} @ ${px(price)}`); }
  catch (err) { toast('error', 'Order rejected', err.message); }
}
function ticketOrder(side) {
  const o = settings.ord;
  if (o.type === 'market') return marketOrder(side);
  const p = fieldNum(ticketFields.limit); if (p == null) return toast('error', 'Enter an order price');
  placePendingFromTicket(side, o.type, p);
}
function flatten(reason) {
  if (!S || !account.pos) return;
  const ev = account.flatten(xrnd(account.exitPrice(lastPrice())), nowT(), reason); onEvents(ev, true); afterTrade();
}
function closeHalf() {
  const p = account.pos; if (!p) return; const q = E.roundStep(p.size / 2, inst.step); if (!(q > 0) || q >= p.size) return flatten('flatten');
  const ev = account.order(p.side === 'long' ? 'short' : 'long', q, xrnd(account.exitPrice(lastPrice())), nowT()); onEvents(ev.filter(e => e.type === 'close'), true); afterTrade();
}
function endSessionFlatten() { if (account.pos && S) account.flatten(xrnd(account.exitPrice(lastPrice())), nowT(), 'session end'); saveAccount(); }
function afterTrade() { saveAccount(); updateMarkers(); renderDock(); refresh(); }
function updateStops() {
  const p = account.pos; if (!p) return toast('warn', 'No open position');
  const o = ordState(), mode = modeFor(o), slv = o.sl === '' ? null : Number(o.sl), tpv = o.tp === '' ? null : Number(o.tp);
  const r = E.resolveStops(inst, p.side, p.entry, p.size, mode, slv, tpv);
  try { account.setStops(r.sl, r.tp, lastPrice()); saveAccount(); renderDock(); toast('info', 'Stops updated', `SL ${px(r.sl)} · TP ${px(r.tp)}`); } catch (e) { toast('error', 'Cannot update', e.message); }
}
function onEvents(ev, manual) {
  for (const e of ev) {
    if (e.type === 'fill') toast('info', `${e.order.type === 'limit' ? 'Limit' : 'Stop'} filled`, `${e.order.side === 'long' ? 'Buy' : 'Sell'} ${e.order.size} @ ${px(e.price)}`);
    if (e.type === 'close') {
      const t = e.trade, why = { SL: 'Stop loss hit', TP: 'Take profit hit' }[t.reason] || 'Position closed';
      toast(t.pnl >= 0 ? 'win' : 'loss', `${why} · ${money(t.pnl, true)}`, `${t.side === 'long' ? 'Long' : 'Short'} ${t.size} · ${px(t.entry)} → ${px(t.exit)}${t.r != null ? ' · ' + t.r.toFixed(2) + 'R' : ''}`);
    }
  }
  if (!manual) { saveAccount(); updateMarkers(); renderDock(); }
}
function resetTicketForInst(keep) {
  if (!inst) return;
  const o = settings.ord;
  if (!keep) o.size = inst.market === 'futures' ? inst.presets[0] : inst.presets[1];
  ticketFields.size = String(o.size); ticketFields.riskVal = String(o.riskVal);
  ticketFields.sl = ''; ticketFields.tp = ''; o.sl = o.tp = '';
  const lp = lastPrice(); if (lp != null) ticketFields.limit = lp.toFixed(dec());
  syncTicketUI();
}
function orderLabels(type) {
  return type === 'market' ? ['Open short', 'Open long'] : type === 'limit' ? ['Sell limit', 'Buy limit'] : ['Sell stop', 'Buy stop'];
}
function syncTicketUI() {
  const o = settings.ord;
  if (o.sizeMode === 'risk' && o.stopMode === 'usd') o.stopMode = 'pts';
  ordState();
  const lab = orderLabels(o.type);
  const ms = document.querySelector('#mSell .lbl'); if (ms) ms.textContent = lab[0];
  const mb = document.querySelector('#mBuy .lbl'); if (mb) mb.textContent = lab[1];
  saveSettings();
  emitTicket(true);
}
function ticketQuote() {
  const o = currentOrd();
  if (!inst || !S) return { riskHint: '', rr: 'Start a session to trade.' };
  const ref = o.type === 'market' ? (lastPrice() || 0) : (fieldNum(ticketFields.limit) || lastPrice() || 0);
  const t = ticket('long', ref), r = t.r || {};
  let riskHint = '';
  if (o.sizeMode === 'risk') {
    const riskUsd = o.riskMode === 'pct' ? account.balance * o.riskVal / 100 : o.riskVal;
    riskHint = t.error ? t.error : `Risking ${money(riskUsd)} → size ${t.size} ${inst.unit.split(' ')[0]}`;
  }
  let rr = 'Set SL / TP to see risk and R:R';
  if (r.riskUsd != null || r.rewardUsd != null) {
    const dist = r.slDist ? ` · SL distance ${(r.slDist / inst.pip).toFixed(inst.pip < 0.01 ? 1 : 2).replace(/\.?0+$/, '')} ${inst.pipLabel}` : '';
    rr = `Risk ${r.riskUsd != null ? money(r.riskUsd) : '-'} · Reward ${r.rewardUsd != null ? money(r.rewardUsd) : '-'}` + (r.rr ? ` · R:R ${r.rr.toFixed(2)}` : '') + dist;
  }
  return { riskHint, rr };
}
function writeStopsFromPosition() {
  const p = account.pos; if (!p || !inst) return;
  const mode = modeFor(settings.ord);
  const one = price => {
    if (price == null || !isFinite(price)) return '';
    if (mode === 'price') return Number(price).toFixed(dec());
    if (mode === 'pts') return String(Math.round(Math.abs(price - p.entry) / (inst.pip || 1) * 1e4) / 1e4);
    return String(Math.round(Math.abs(account.pnl(p.side, p.entry, price, p.size)) * 100) / 100);
  };
  ticketFields.sl = one(p.sl); ticketFields.tp = one(p.tp);
  settings.ord.sl = ticketFields.sl; settings.ord.tp = ticketFields.tp;
  emitTicket(true);
}

// ---------------- rendering ----------------
function sessionPnl() { return S ? account.equity(lastPrice() ?? 0) - S.startBalance : 0; }

let ticketWin = null;
function isMobileTicket() { return document.body.classList.contains('mobile'); }
function pokeTicket() { if (window.__rtLoadTicket) window.__rtLoadTicket(); }
function openTicket() {
  pokeTicket();
  if (isMobileTicket()) { toggleSheet(true); return; }
  if (ticketWin && !ticketWin.closed) { ticketWin.focus(); return; }
  settings.side = true; saveSettings(); applyTicketChrome();
}
function closeTicket() {
  if (isMobileTicket()) { toggleSheet(false); return; }
  if (ticketWin && !ticketWin.closed) { try { ticketWin.close(); } catch (e) {} ticketWin = null; }
  settings.side = false; saveSettings(); applyTicketChrome();
}
function toggleTicket() {
  if (isMobileTicket()) { toggleSheet(); return; }
  if (ticketWin && !ticketWin.closed) { try { ticketWin.close(); } catch (e) {} ticketWin = null; settings.side = false; saveSettings(); applyTicketChrome(); return; }
  settings.side = !settings.side; saveSettings(); applyTicketChrome();
}
function clampTicketPos(x, y, el) {
  const w = (el && el.offsetWidth) || 320, h = (el && el.offsetHeight) || 240;
  return { x: Math.max(8, Math.min(x, Math.max(8, innerWidth - Math.min(w, innerWidth - 16)))), y: Math.max(8, Math.min(y, Math.max(8, innerHeight - 48))) };
}
function placeTicketFromSettings() {
  const el = $('side'); if (!el || isMobileTicket()) return;
  const pos = settings.ticketPos;
  let x, y;
  if (pos && pos.x != null && pos.y != null) { x = pos.x; y = pos.y; }
  else {
    const rail = $('rrail') && $('rrail').getBoundingClientRect();
    const top = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 54;
    x = (rail ? rail.left : innerWidth - 40) - (el.offsetWidth || 320) - 12;
    y = top + 12;
  }
  const c = clampTicketPos(x, y, el);
  el.style.left = c.x + 'px'; el.style.top = c.y + 'px'; el.style.right = 'auto';
}
function applyTicketChrome() {
  const popped = !!(ticketWin && !ticketWin.closed);
  if (!isMobileTicket()) {
    document.body.classList.toggle('ticket-on', !!settings.side && !popped);
    document.body.classList.toggle('ticket-popped', popped);
  }
  document.body.classList.add('side-off'); // never let the ticket steal chart width
  const btn = $('tradeBtn'); if (btn) btn.classList.toggle('on', !!settings.side || popped);
  if (settings.side && !popped && !isMobileTicket()) placeTicketFromSettings();
}
function bindTicketDrag() {
  const el = $('side'), handle = $('ticketDrag'); if (!el || !handle) return;
  handle.addEventListener('pointerdown', e => {
    if (isMobileTicket() || e.target.closest('button') || e.button) return;
    const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    const move = ev => { const c = clampTicketPos(ev.clientX - ox, ev.clientY - oy, el); el.style.left = c.x + 'px'; el.style.top = c.y + 'px'; };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); const r2 = el.getBoundingClientRect(); settings.ticketPos = { x: r2.left, y: r2.top }; saveSettings(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
  window.addEventListener('resize', () => { if (settings.side && !isMobileTicket()) placeTicketFromSettings(); });
}
function popOutTicket() {
  if (isMobileTicket()) return;
  if (ticketWin && !ticketWin.closed) { ticketWin.focus(); return; }
  ticketWin = window.open('ticket-popup.html', 'rt-trade', 'width=360,height=700,resizable=yes,scrollbars=yes');
  if (!ticketWin) { toast('warn', 'Pop-out blocked', 'Allow pop-ups for this site to open the ticket in its own window.'); return; }
  settings.side = true; saveSettings(); applyTicketChrome();
  const poll = setInterval(() => { if (!ticketWin || ticketWin.closed) { clearInterval(poll); ticketWin = null; applyTicketChrome(); } }, 400);
}
let liqLine = null, liqSeries = null, liqSig = '';
function drawLiqLine() {
  const p = account.pos, want = p && p.liq && levOn() ? p.liq : null, sig = series ? String(want) : '';
  if (series === liqSeries && sig === liqSig) return;
  if (liqLine && liqSeries) { try { liqSeries.removePriceLine(liqLine); } catch (e) {} }
  liqLine = null; liqSeries = series; liqSig = sig;
  if (want != null && series) liqLine = series.createPriceLine({ price: want, color: '#f0a04c', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: 'Liq' });
}
function ticketState() {
  if (ticketSnap) return ticketSnap;
  const o = settings.ord || {};
  const have = !!S, p = have ? lastPrice() : null;
  const u = p != null ? account.unrealized(p) : 0;
  const eq = p != null ? account.equity(p) : account.balance;
  const sp = sessionPnl();
  const tone = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
  let bid = '-', ask = '-', spread = '-';
  if (have && p != null && inst) {
    bid = px(account.bid(p)); ask = px(account.ask(p));
    const spr = inst.spread && account.spreadOn ? (inst.spread / inst.pip) : 0;
    spread = spr ? (spr < 10 ? spr.toFixed(1) : String(Math.round(spr))) + (inst.pipLabel === 'pips' ? 'p' : '') : '0';
  }
  const lab = orderLabels(o.type || 'market');
  const quote = ticketQuote();
  const sizeNum = fieldNum(ticketFields.size);
  const presets = (inst && inst.presets || []).map(v => ({ value: String(v), on: Number(v) === Number(sizeNum) }));
  ticketSnap = {
    equity: money(eq), balance: money(account.balance), pnl: money(u, true), pnlTone: tone(u),
    sess: money(sp, true), sessTone: tone(sp),
    bid, ask, spread, sellLabel: lab[0], buyLabel: lab[1],
    type: o.type || 'market', limit: ticketFields.limit,
    sizeMode: o.sizeMode || 'size', size: ticketFields.size,
    sizeUnit: inst ? '(' + inst.unit + ')' : '', unitLbl: inst ? inst.name : '',
    presets, riskVal: ticketFields.riskVal, riskMode: o.riskMode || 'pct', riskHint: quote.riskHint,
    stopMode: o.stopMode || 'price', ptsLabel: inst && inst.pipLabel === 'pips' ? 'Pips' : 'Pts',
    usdDisabled: o.sizeMode === 'risk', sl: ticketFields.sl, tp: ticketFields.tp,
    stopPlaceholder: ({ price: 'price', pts: inst ? inst.pipLabel : 'pts', usd: '$' })[o.stopMode] || 'price',
    rr: quote.rr, chal: chalView(),
    popped: !!(ticketWin && !ticketWin.closed), side: !!settings.side, flatEnabled: !!account.pos,
    pct: settings.ordPct == null ? -1 : settings.ordPct,
    tab: settings.ordTab === 'close' ? 'close' : 'open', tpsl: settings.tpsl !== false || !!(ticketFields.sl || ticketFields.tp),
    lev: { on: levOn(), value: curLev(), presets: window.Lev ? Lev.PRESETS : [] },
    available: money(levOn() ? availBal() : account.balance), margin: money(usedMargin()),
    maxLong: levOn() && p != null ? String(maxOpenSize('long')) : '', maxShort: levOn() && p != null ? String(maxOpenSize('short')) : '',
    liq: account.pos && account.pos.liq && levOn() ? px(account.pos.liq) : (levOn() && p != null && sizeNum > 0 ? '≈ ' + px(Lev.liqPrice('long', account.ask(p), curLev())) + ' / ' + px(Lev.liqPrice('short', account.bid(p), curLev())) : '-'),
    posLine: account.pos ? `${account.pos.side === 'long' ? 'Long' : 'Short'} ${account.pos.size} @ ${px(account.pos.entry)}${account.pos.lev && levOn() ? ' · ' + account.pos.lev + 'x' : ''}` : '',
    orders: (account.pending || []).filter(x => !S || x.sym === S.sym).map(x => ({ id: x.id, label: `${x.side === 'long' ? 'Buy' : 'Sell'} ${x.type} ${x.size} @ ${px(x.price)}` })),
  };
  return ticketSnap;
}
function ticketAction(name, payload) {
  const o = settings.ord, p = payload || {};
  if (name === 'type') {
    o.type = p.type || 'market';
    if (S && lastPrice() != null) ticketFields.limit = lastPrice().toFixed(dec());
    syncTicketUI();
  } else if (name === 'sizeMode') {
    o.sizeMode = p.mode === 'risk' ? 'risk' : 'size';
    syncTicketUI();
  } else if (name === 'riskMode') {
    o.riskMode = p.mode === 'usd' ? 'usd' : 'pct';
    ticketFields.riskVal = String(o.riskMode === 'pct' ? 1 : Math.round(account.balance * 0.01));
    syncTicketUI();
  } else if (name === 'stopMode') {
    if (p.mode === 'usd' && o.sizeMode === 'risk') return;
    o.stopMode = p.mode || 'price';
    ticketFields.sl = ''; ticketFields.tp = '';
    syncTicketUI();
  } else if (name === 'preset') {
    ticketFields.size = String(p.value ?? '');
    syncTicketUI();
  } else if (name === 'size' || name === 'risk' || name === 'sl' || name === 'tp' || name === 'limit') {
    if (name === 'size') settings.ordPct = null;
    const key = name === 'risk' ? 'riskVal' : name;
    ticketFields[key] = p.value == null ? '' : String(p.value);
    syncTicketUI();
  } else if (name === 'limitNow') {
    if (S && lastPrice() != null) ticketFields.limit = lastPrice().toFixed(dec());
    emitTicket(true);
  } else if (name === 'order') {
    ticketOrder(p.side === 'short' ? 'short' : 'long');
  } else if (name === 'flat') {
    flatten('flatten');
  } else if (name === 'stops') {
    updateStops();
  } else if (name === 'tab') {
    settings.ordTab = p.tab === 'close' ? 'close' : 'open'; saveSettings(); emitTicket(true);
  } else if (name === 'tpsl') {
    settings.tpsl = !!p.on; if (!p.on) { ticketFields.sl = ''; ticketFields.tp = ''; } saveSettings(); syncTicketUI();
  } else if (name === 'lev') {
    if (account.pos && levOn()) { toast('warn', 'Close the position first', 'Leverage applies to new positions.'); return; }
    settings.lev = window.Lev ? Lev.clampLev(p.value) : 1; saveSettings(); emitTicket(true);
  } else if (name === 'pct') {
    const side = 'long', mx = levOn() ? maxOpenSize(side) : null;
    const base = mx != null ? mx : (inst && inst.presets ? inst.presets[inst.presets.length - 1] : 0);
    settings.ordPct = Number(p.pct) || 0;
    ticketFields.size = String(E.roundStep(base * settings.ordPct / 100, inst ? inst.step : 0.01)); syncTicketUI();
  } else if (name === 'closePart') {
    closeHalf();
  } else if (name === 'cancel') {
    account.cancelPending(+p.id); saveAccount(); renderDock(); emitTicket(true);
  } else if (name === 'end') {
    endRun();
  } else if (name === 'chalEnd') {
    settings.chal = null; saveSettings(); applyCosts(); evalChallenge();
  }
}
function ticketBridge() {
  return {
    state() {
      const s = ticketState(), o = currentOrd();
      return {
        equity: s.equity, balance: s.balance, pnl: s.pnl, sess: s.sess,
        bid: s.bid, ask: s.ask, spread: s.spread,
        type: o.type || 'market', size: o.size, limit: ticketFields.limit,
        sl: ticketFields.sl, tp: ticketFields.tp,
      };
    },
    set(p) {
      const o = settings.ord;
      if (p.type) o.type = p.type;
      if (p.size != null && p.size !== '') ticketFields.size = String(p.size);
      if (p.limit != null) ticketFields.limit = String(p.limit);
      if (p.sl != null) ticketFields.sl = String(p.sl);
      if (p.tp != null) ticketFields.tp = String(p.tp);
      syncTicketUI(); refresh();
    },
    order(side, price) {
      if (settings.ord.type !== 'market' && price) ticketFields.limit = String(price);
      ticketOrder(side);
    },
    flatten() { flatten('flatten'); },
    setStops(sl, tp) { ticketFields.sl = sl == null ? '' : String(sl); ticketFields.tp = tp == null ? '' : String(tp); updateStops(); },
    onPopClose() { ticketWin = null; applyTicketChrome(); emitTicket(true); }
  };
}

function migrateLookBg() {
  const L = settings.look || (settings.look = {});
  const before = [L.bg, L.bg2, L.up, L.dn, L.gridVColor, L.gridHColor, L.crossColor].join();
  if (settings.theme === 'light') {
    const stockDark = !L.bg || ['#080b12', '#000000', '#111112', '#0b0e14', '#131722'].includes(String(L.bg).toLowerCase());
    if (stockDark) { L.bg = '#ffffff'; L.bg2 = '#ffffff'; }
    if (!L.gridVColor || ['#111826', '#2a2e39'].includes(L.gridVColor)) L.gridVColor = '#e0e3eb';
    if (!L.gridHColor || ['#111826', '#2a2e39'].includes(L.gridHColor)) L.gridHColor = '#e0e3eb';
    if (!L.crossColor || ['#4c5a7a', '#758696'].includes(L.crossColor)) L.crossColor = '#9598a1';
  } else {
    const oldBg = !L.bg || ['#080b12', '#000000', '#111112', '#0b0e14'].includes(String(L.bg).toLowerCase());
    if (oldBg) { L.bg = '#131722'; L.bg2 = '#131722'; }
  }
  if (!L.up || L.up === '#2ebd85' || L.up === '#26a756') L.up = '#089981';
  if (!L.dn || L.dn === '#f6465d' || L.dn === '#f5394f') L.dn = '#f23645';
  if (!L.gridVColor || ['#111826', '#e0e3eb', '#f0f3fa'].includes(L.gridVColor)) L.gridVColor = '#2a2e39';
  if (!L.gridHColor || ['#111826', '#e0e3eb', '#f0f3fa'].includes(L.gridHColor)) L.gridHColor = '#2a2e39';
  if (!L.crossColor || ['#4c5a7a', '#9598a1'].includes(L.crossColor)) L.crossColor = '#758696';
  if (before !== [L.bg, L.bg2, L.up, L.dn, L.gridVColor, L.gridHColor, L.crossColor].join()) { if (!freshDevice) settings.ts = Date.now(); saveSettings(); }
}
migrateLookBg();
applyTheme(false);
function refresh() {
  const have = !!S, p = have ? lastPrice() : null, u = p != null ? account.unrealized(p) : 0, eq = p != null ? account.equity(p) : account.balance;
  const set = (id, v, c) => { const el = $(id); el.textContent = v; if (c !== undefined) el.className = c; };
  set('tbBalance', money(account.balance)); set('tbEquity', money(eq)); set('tbPnl', money(u, true), cls(u));
  $('clock').textContent = have ? fmtTime(nowT(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--:--';
  $('clockDate').textContent = have ? fmtTime(nowT(), { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric' }) : '';
  const bb = $('bbClock');
  if (bb) bb.textContent = have ? fmtTime(nowT(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + (settings.tz || 'UTC').split('/').pop().replace(/_/g, ' ') : '';
  document.title = have && inst ? (inst.short || inst.sym) : 'Replay Trainer';
  pokeTimeFormat();
  $('instSym').textContent = inst ? (inst.short || inst.sym) : 'Select market'; $('instSub').textContent = inst ? MARKETS[inst.market] : '';
  if (window.TVLAY && inst) TVLAY.onMainSymbol(inst.sym);
  if (have && p != null) {
    $('mBid').textContent = px(account.bid(p)); $('mAsk').textContent = px(account.ask(p));
  }
  document.querySelectorAll('#tfs button').forEach(b => b.classList.toggle('on', tfEq(b.dataset.tf, settings.tf)));
  $('gate').hidden = have;
  document.body.classList.toggle('live', have); renderLiveBar(); renderReplayBar();
  document.body.classList.toggle('dock-off', !settings.dock);
  applyTicketChrome();
  $('soundBtn').innerHTML = icon(settings.sound ? 'volume-2' : 'volume-x'); $('soundBtn').classList.toggle('on', settings.sound);
  const pp = account.pos; $('mFlat').hidden = !pp; $('mFlat').textContent = pp ? `Close ${money(u, true)}` : '';
  $('mSheetLbl').textContent = (settings.ord.sizeMode === 'risk' ? settings.ord.riskVal + (settings.ord.riskMode === 'pct' ? '%' : '$') + ' risk' : 'Size ' + (fieldNum(ticketFields.size) ?? ''));
  syncLev(); drawLiqLine();
  updateLegend(); updateLive(); evalChallenge();
}

let indVals = {}, indData = {};
function fmtIndVal(k, v) {
  if (v == null || !isFinite(v)) return '';
  if (k === 'vol') return Math.round(v).toLocaleString('en-US');
  if (/^rsi|^sK|^sD|^fK|^fD|^macd/.test(k)) return Number(v).toFixed(2);
  try { return px(v); } catch (e) { return Number(v).toFixed(2); }
}
function fmtIndVals(keys) {
  return (keys || []).map(k => fmtIndVal(k, indVals[k])).filter(Boolean).join('  ');
}
function captureIndValues(d, atTime) {
  indData = d || {};
  indVals = {};
  for (const k of Object.keys(indData)) {
    const arr = indData[k]; if (!arr || !arr.length) continue;
    let pt = arr[arr.length - 1];
    if (atTime != null) { for (let i = arr.length - 1; i >= 0; i--) { if ((arr[i].time || arr[i].t) <= atTime) { pt = arr[i]; break; } } }
    const v = pt && (pt.value != null ? pt.value : pt.close != null ? pt.close : pt.c);
    if (v != null) indVals[k] = v;
  }
}
function barAt(time) {
  const bars = chartBars || [];
  if (!bars.length) return S && S.lastCandle;
  if (time == null) return bars[bars.length - 1];
  for (let i = bars.length - 1; i >= 0; i--) if (bars[i].t <= time) return bars[i];
  return bars[0];
}
function renderDataWindow(time) {
  const box = $('dwBody'); if (!box) return;
  const c = barAt(time), inst_ = inst;
  if (!c) { box.innerHTML = '<div class="muted" style="padding:12px">Hover the chart to inspect a bar.</div>'; return; }
  const chg = c.o ? (c.c - c.o) / c.o * 100 : 0;
  const when = typeof full === 'function' ? full(c.t) : c.t;
  let h = `<div class="dw-head"><b>${esc(inst_ && (inst_.name || inst_.sym) || '')}</b><span class="muted">${when} · ${tfName(settings.tf)}</span></div>`;
  const row = (k, v, col) => `<div class="dw-row"><span class="k">${k}</span><span class="v"${col ? ` style="color:${col}"` : ''}>${v}</span></div>`;
  h += '<div class="dw-row hd">Symbol</div>';
  h += row('Open', px(c.o)) + row('High', px(c.h)) + row('Low', px(c.l)) + row('Close', px(c.c), c.c >= c.o ? C.up : C.dn);
  h += row('Change', (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%', chg >= 0 ? C.up : C.dn);
  if (c.v != null) h += row('Volume', Math.round(c.v).toLocaleString('en-US'));
  if (time != null) captureIndValues(indData, time);
  const names = { rsi: 'RSI', rsiMa: 'RSI MA', sK: 'Stoch %K', sD: 'Stoch %D', fK: 'Fast %K', fD: 'Fast %D', macd: 'MACD', macdS: 'Signal', macdH: 'Hist', vwap: 'VWAP', vol: 'Volume', kcU: 'KC Upper', kcM: 'KC Mid', kcL: 'KC Lower', wU: 'Watson Up', wM: 'Watson Mid', wL: 'Watson Low', bbU: 'BB Upper', bbM: 'BB Mid', bbL: 'BB Lower', conv: 'Tenkan', base: 'Kijun', spanA: 'Span A', spanB: 'Span B' };
  const keys = Object.keys(indVals).filter(k => !k.startsWith('sess'));
  if (keys.length) {
    h += '<div class="dw-row hd">Indicators</div>';
    keys.forEach(k => {
      const label = names[k] || (k.startsWith('ma') ? ((settings.ind.ma[+k.slice(2)] || {}).type || 'MA').toUpperCase() + ' ' + ((settings.ind.ma[+k.slice(2)] || {}).len || '') : k);
      h += row(label, fmtIndVal(k, indVals[k]));
    });
  }
  box.innerHTML = h;
}

function updateLegend() {
  const c = S && S.lastCandle; if (!c) { $('legend').innerHTML = ''; return; }
  const L = settings.look || {};
  let h = window.TVSET ? TVSET.statusHtml({ S, inst, settings }, esc, px, tfName) : null;
  if (h == null) {
    const up = c.c >= c.o, col = up ? C.up : C.dn, chg = c.o ? (c.c - c.o) / c.o * 100 : 0;
    h = `<b>${esc(inst.name)}</b><span class="muted">${tfName(settings.tf)}</span><span style="color:${col}"><span class="k">O</span>${px(c.o)} <span class="k">H</span>${px(c.h)} <span class="k">L</span>${px(c.l)} <span class="k">C</span>${px(c.c)} ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span>`;
  }
  if (L.statusIndTitle !== false && settings.ind) {
    const I = settings.ind, bits = [];
    const add = (k, title, args, valKeys) => { if (!I[k] && !String(k).startsWith('ma')) return; const val = L.statusIndVal !== false ? fmtIndVals(valKeys || [k]) : ''; bits.push(`<span class="ind-leg" data-ind="${k}">${title}${L.statusIndArgs && args ? ' ' + args : ''}${val ? '<span class="iv">' + val + '</span>' : ''}</span>`); };
    (I.ma || []).forEach((m, i) => { if (m.on) add('ma' + i, (m.type === 'ema' ? 'EMA' : 'SMA') + ' ' + m.len); });
    if (I.rsi) add('rsi', 'RSI', I.rsiLen, ['rsi']);
    if (I.stoch) add('stoch', 'Stoch', [I.stochK, I.stochD, I.stochRsi, I.stochLen].join(' '), ['sK', 'sD']);
    if (I.fstoch) add('fstoch', 'Fast Stoch', [I.fK, I.fD, I.fRsi, I.fLen].join(' '), ['fK', 'fD']);
    if (I.macd) add('macd', 'MACD', '', ['macd', 'macdS']);
    if (I.keltner) add('keltner', 'KC');
    if (I.watson) add('watson', 'Watson');
    if (I.ichi) add('ichi', 'Ichimoku');
    if (I.bb) add('bb', 'BB');
    if (I.vwap) add('vwap', 'VWAP');
    if (I.vol) add('vol', 'Vol');
    if (window.IndLib) for (const st of studies()) { if (!IndLib.BY[st.id]) continue; const pl = IndLib.BY[st.id].plots[0], col = themeColor((st.colors && st.colors[pl.key]) || pl.color);
      bits.push(`<span class="st-leg" data-study="${st.uid}" style="color:${col}">${esc(IndLib.label(st))}<span class="gear" data-st-set="${st.uid}" title="Settings">⚙</span><span class="x" data-st-rm="${st.uid}" title="Remove">×</span></span>`); }
    const cmp = (settings.compare || []); cmp.forEach(c => { bits.push(`<span class="cmp-leg" data-cmp="${c.sym}" style="color:${c.color}">${c.sym}<span class="x" title="Remove">×</span></span>`); });
    if (bits.length) h += '<span class="ind-legs">' + bits.join('') + '</span>';
  }
  if ($('legend')._h !== h) {
    $('legend').innerHTML = h; $('legend')._h = h;
    $('legend').onclick = ev => { const sr = ev.target.closest('[data-st-rm]'); if (sr) { removeStudy(sr.dataset.stRm); return; } const ss = ev.target.closest('[data-st-set], [data-study]'); if (ss && window.TVUI && TVUI.openIndDialog) { TVUI.openIndDialog(ss.dataset.stSet || ss.dataset.study); return; } const rm = ev.target.closest('[data-cmp] .x, [data-cmp]'); if (ev.target.closest('.x') && ev.target.closest('[data-cmp]') && window.TVLAY) { TVLAY.removeCompare(ev.target.closest('[data-cmp]').dataset.cmp); return; } const b = ev.target.closest('[data-ind]'); if (b && window.TVSET) TVSET.openIndicator(b.dataset.ind, 'inputs'); };
  }
}

// dock
let posSig = '';
function setTab(t) { settings.tab = t; saveSettings(); document.querySelectorAll('#dockTabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); posSig = ''; renderDock(); }
function renderDock() {
  $('cntPos').textContent = account.pos ? 1 : 0; $('cntOrd').textContent = account.pending.length; $('cntHist').textContent = account.trades.length;
  const b = $('dockBody'), t = settings.tab, mid = S ? lastPrice() : null;
  if (t === 'positions') {
    const p = account.pos;
    b.innerHTML = !p ? '<div class="empty">No open position. Use the order ticket (Shift+B / Shift+S).</div>' :
      `<table><thead><tr><th>Symbol</th><th>Side</th><th>Size</th><th>Entry</th><th>Price</th><th>Stop loss</th><th>Take profit</th><th>P&amp;L</th><th>R</th><th></th></tr></thead><tbody><tr>
      <td>${esc(inst.short || p.sym)}</td><td><span class="badge ${p.side}">${p.side.toUpperCase()}</span></td><td>${p.size}</td><td>${px(p.entry)}</td><td id="dPx">-</td>
      <td><input id="dSl" type="number" step="any" value="${p.sl ?? ''}" placeholder="-"></td><td><input id="dTp" type="number" step="any" value="${p.tp ?? ''}" placeholder="-"></td>
      <td id="dPnl">-</td><td id="dR">-</td><td><button class="rowbtn" id="dHalf">Close ½</button><button class="rowbtn" id="dClose">Close</button></td></tr></tbody></table>`;
    if (p) {
      const apply = () => { try { account.setStops($('dSl').value === '' ? null : Number($('dSl').value), $('dTp').value === '' ? null : Number($('dTp').value), lastPrice()); saveAccount(); toast('info', 'Stops updated'); } catch (e) { toast('error', 'Cannot update', e.message); renderDock(); } };
      $('dSl').onchange = apply; $('dTp').onchange = apply; $('dClose').onclick = () => flatten('flatten'); $('dHalf').onclick = closeHalf;
    }
  } else if (t === 'orders') {
    const o = account.pending;
    b.innerHTML = !o.length ? '<div class="empty">No working orders. Right-click the chart to place a limit or stop.</div>' :
      `<table><thead><tr><th>Type</th><th>Side</th><th>Size</th><th>Price</th><th>Distance</th><th>SL</th><th>TP</th><th></th></tr></thead><tbody>${o.map(x => `<tr><td>${esc(String(x.type).toUpperCase())}</td><td><span class="badge ${x.side === 'long' ? 'buy' : 'sell'}">${x.side === 'long' ? 'BUY' : 'SELL'}</span></td><td>${esc(x.size)}</td><td>${px(x.price)}</td><td>${mid != null ? px(Math.abs(x.price - mid)) : '-'}</td><td>${px(x.sl)}</td><td>${px(x.tp)}</td><td><button class="rowbtn" data-cancel="${esc(x.id)}">Cancel</button></td></tr>`).join('')}</tbody></table>`;
    b.querySelectorAll('[data-cancel]').forEach(x => x.onclick = () => { account.cancelPending(+x.dataset.cancel); saveAccount(); renderDock(); });
  } else if (t === 'history') {
    const notes = getNotes(), tagOf = x => tagFrom(notes, x), all = account.trades, hf = renderDock.hf = renderDock.hf || {};
    const tr = Ana.filter(all, hf, tagOf).reverse(), syms = [...new Set(all.map(x => x.sym))], setups = [...new Set(all.map(x => tagOf(x).setup || '(untagged)'))];
    const sel = (k, label, opts, name) => `<select data-hf="${k}"><option value="">${label}</option>${opts.map(o => `<option value="${esc(o)}" ${hf[k] === o ? 'selected' : ''}>${esc(name ? name(o) : o)}</option>`).join('')}</select>`;
    const symName = k => { const i = insts.find(x => x.sym === k); return i ? i.short || i.sym : k; };
    b.innerHTML = !all.length ? '<div class="empty">No closed trades yet.</div>' :
      `<div class="hfilters">${sel('sym', 'All markets', syms, symName)}${sel('setup', 'All setups', setups)}${sel('side', 'Long & short', ['long', 'short'])}${sel('result', 'Wins & losses', ['win', 'loss'])}<span class="muted">${tr.length} of ${all.length}</span><div class="grow"></div><button class="chipbtn" id="anaOpen"><i data-icon="chart-column" data-size="14"></i> Analytics (A)</button></div>
      <table><thead><tr><th>#</th><th>Symbol</th><th>Side</th><th>Size</th><th>Entry</th><th>Exit</th><th>Entry time</th><th>Exit time</th><th>Held</th><th>P&amp;L</th><th>R</th><th>Reason</th><th>Setup</th><th></th></tr></thead><tbody>${tr.map(x => {
        const dd = insts.find(i => i.sym === x.sym) || inst, f = v => v.toFixed(dd ? dd.dec : 2), g = tagOf(x);
        return `<tr data-uid="${esc(Sync.tradeUid(x))}"><td>${x.id}</td><td>${esc((dd && dd.short) || x.sym)}</td><td><span class="badge ${x.side === 'short' ? 'short' : 'long'}">${x.side === 'short' ? 'SHORT' : 'LONG'}</span></td><td>${esc(x.size)}</td><td>${f(x.entry)}</td><td>${f(x.exit)}</td><td>${full(x.entryTime)}</td><td>${full(x.exitTime)}</td><td>${dur(x.exitTime - x.entryTime)}</td><td class="${cls(x.pnl)}">${money(x.pnl, true)}</td><td>${x.r == null ? '-' : x.r.toFixed(2)}</td><td>${esc(x.reason == null ? '' : x.reason)}</td><td>${esc(g.setup || '')}${g.emotion ? ` <span class="muted">· ${esc(g.emotion)}</span>` : ''}</td><td><button class="rowbtn" data-j="1"><i data-icon="tag" data-size="12"></i> Journal</button></td></tr>`; }).join('')}</tbody></table>`;
    Icons.hydrate(b);
    b.querySelectorAll('[data-hf]').forEach(x => x.onchange = () => { hf[x.dataset.hf] = x.value || undefined; renderDock(); });
    b.querySelectorAll('tr[data-uid]').forEach(r => r.onclick = () => openTrade(account.trades.find(x => Sync.tradeUid(x) === r.dataset.uid)));
    if ($('anaOpen')) $('anaOpen').onclick = openAnalytics;
  } else {
    const ts = S ? account.trades.filter(x => x.sessionId === S.id) : [], s = E.Account.summary(ts, S ? S.eq : []), a = E.Account.summary(account.trades);
    const k = (l, v, c) => `<div class="kpi"><span>${l}</span><b class="${c || ''}">${v}</b></div>`;
    b.innerHTML = `<div class="stats-wrap"><div><div class="kpis">${k('Trades', s.trades)}${k('Win rate', (s.winRate * 100).toFixed(0) + '%')}${k('Net P&L', money(s.totalPnl, true), cls(s.totalPnl))}${k('Avg R', s.avgR == null ? '-' : s.avgR.toFixed(2))}
      ${k('Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞')}${k('Max drawdown', money(s.maxDD), s.maxDD ? 'neg' : '')}${k('Best', money(s.best, true), 'pos')}${k('Worst', money(s.worst, true), 'neg')}</div>
      <p class="muted" style="margin:10px 2px 0">All-time: ${a.trades} trades · ${(a.winRate * 100).toFixed(0)}% win · <span class="${cls(a.totalPnl)}">${money(a.totalPnl, true)}</span> · ${getPlayed().length} sessions played</p></div>
      <textarea id="notes" placeholder="Journal: what did you do well? What would you change? (saved per session)"></textarea></div>`;
    const key = S ? S.id : '_'; $('notes').value = (getNotes()[key] || {}).text || ''; $('notes').oninput = e => { const n = getNotes(); n[key] = { text: e.target.value, ts: Date.now() }; LS.set('notes', n); touchSync(); };
  }
  updateLive();
}
function updateLive() {
  if (settings.tab !== 'positions' || !account.pos || !$('dPx')) return;
  const mid = lastPrice(), p = account.pos, u = account.unrealized(mid);
  $('dPx').textContent = px(account.exitPrice(mid)); $('dPnl').textContent = money(u, true); $('dPnl').className = cls(u); $('dR').textContent = p.risk ? (u / p.risk).toFixed(2) : '-';
}

// ---------------- journal: tags, chart screenshots, analytics ----------------
const SETUPS = ['Confluence short', 'Triple-top stoch', '100/200 cross', 'Keltner fade', 'Cloud regime', 'Breakout', 'Pullback', 'Reversal', 'Range fade', 'Trend continuation', 'Opening drive', 'Liquidity sweep', 'News'];
const EMOTIONS = ['Calm', 'Confident', 'Patient', 'FOMO', 'Fear', 'Greedy', 'Revenge', 'Bored', 'Tired'];
const MISTAKES = ['Early entry', 'Late entry / chased', 'No stop', 'Moved stop', 'Oversized', 'Exited too early', 'Held too long', 'Broke my plan', 'Overtraded'];
const tagKey = t => 'tag:' + Sync.tradeUid(t);
function tagFrom(notes, t) { const n = notes[tagKey(t)]; if (!n) return {}; try { return JSON.parse(n.text) || {}; } catch (e) { return {}; } }
function getTag(t) { return tagFrom(getNotes(), t); }
function setTag(t, tag) { const n = getNotes(); n[tagKey(t)] = { text: JSON.stringify(tag), ts: Date.now() }; LS.set('notes', n); touchSync(); }
// screenshots live in IndexedDB on this device (too big to sync)
const Shots = (() => {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('rt-shots', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const run = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('s', mode), q = fn(tx.objectStore('s')); tx.oncomplete = () => res(q.result); tx.onerror = () => rej(tx.error); }); };
  return { put: (k, v) => run('readwrite', s => s.put(v, k)), get: k => run('readonly', s => s.get(k)).catch(() => null) };
})();
const entryShotKey = (sid, t) => `e|${sid}|${t}`, exitShotKey = t => 'x|' + Sync.tradeUid(t);
function snapChart(keys) {
  setTimeout(() => {
    try {
      const c = chart.takeScreenshot(), w = Math.min(760, c.width), h = Math.round(c.height * w / c.width), o = document.createElement('canvas');
      o.width = w; o.height = h; const g = o.getContext('2d'); g.drawImage(c, 0, 0, w, h);
      g.font = '600 13px Inter, sans-serif'; g.fillStyle = '#c3cad8'; g.fillText(`${inst ? inst.short || inst.sym : ''} · ${tfName(settings.tf)} · ${full(nowT())}`, 10, h - 10);
      const url = o.toDataURL('image/jpeg', 0.72); for (const k of keys) Shots.put(k, url).catch(() => {});
    } catch (e) {}
  }, 90);
}
let jLastPos = null, jLastN = null;
function journalWatch() {   // called from saveAccount: notice new entries / exits and snapshot the chart
  const p = account.pos, pk = p ? p.sessionId + '|' + p.entryTime : null, n = account.trades.length;
  if (jLastN != null && S) {
    const keys = [];
    if (pk && pk !== jLastPos) keys.push(entryShotKey(p.sessionId, p.entryTime));
    if (n > jLastN) for (const t of account.trades.slice(jLastN)) if (t.sessionId === S.id) keys.push(exitShotKey(t));
    if (keys.length) snapChart(keys);
  }
  jLastPos = pk; jLastN = n;
}
function tradeByUid(uid) { return account.trades.find(t => Sync.tradeUid(t) === uid) || null; }
function symShort(k) { const i = insts.find(x => x.sym === k); return i ? i.short || i.sym : k; }
// The analytics and trade dialogs are React screens. These only build what they show.
function analyticsData(filters) {
  const notes = getNotes(), tagOf = t => tagFrom(notes, t), hourOf = t => +fmtTime(t, { hour: '2-digit' });
  const all = account.trades, f = filters || {};
  const list = Ana.filter(all, f, tagOf), s = Ana.stats(list, { tagOf, hourOf });
  const tone = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
  const pct = v => (v * 100).toFixed(0) + '%', rr = v => v == null ? '-' : (v >= 0 ? '+' : '') + v.toFixed(2) + 'R';
  const line = (label, value, toneName) => ({ label, value: String(value), tone: toneName });
  const neg = v => v ? money(-v, true) : money(0);
  const opt = (arr, name) => arr.map(k => ({ value: k, label: name ? name(k) : k }));
  const row = (r, name) => ({ key: String(name ? name(r.key) : r.key), n: String(r.n), win: pct(r.winRate), net: money(r.net, true), netTone: tone(r.net), exp: money(r.expectancy, true), expTone: tone(r.expectancy) });
  const mx = Math.max(0, ...s.by.hour.map(h => Math.abs(h.net))) || 1;
  const curve = s.curve.map((v, i) => [i, v]);
  const narrow = innerWidth < 640;
  return {
    filters: {
      sym: opt([...new Set(all.map(t => t.sym))], symShort),
      setup: opt([...new Set(all.map(t => tagOf(t).setup || '(untagged)'))]),
      side: [{ value: 'long', label: 'Long' }, { value: 'short', label: 'Short' }],
      result: [{ value: 'win', label: 'Win' }, { value: 'loss', label: 'Loss' }],
      mistake: opt([...new Set(all.flatMap(t => tagOf(t).mistakes || []))]),
    },
    countText: `${list.length} of ${all.length} trades`,
    kpis: [
      line('Trades', s.n, 'flat'), line('Win rate', pct(s.winRate), 'flat'), line('Net P&L', money(s.net, true), tone(s.net)),
      line('Expectancy', money(s.expectancy, true) + (s.expR != null ? ` · ${rr(s.expR)}` : ''), tone(s.expectancy)),
      line('Profit factor', isFinite(s.pf) ? s.pf.toFixed(2) : '∞', 'flat'),
      line('Avg win / loss', `${money(s.avgWin)} / ${money(Math.abs(s.avgLoss))}`, 'flat'),
      line('Avg hold', dur(s.avgHold), 'flat'), line('Streaks', `${s.maxWinStreak}W · ${s.maxLossStreak}L`, 'flat'),
      line('Max drawdown', money(s.maxDD), s.maxDD ? 'down' : 'flat'), line('Commission', money(s.comm), 'flat'),
    ],
    costs: [
      line('Gross P&L', money(s.gross, true), tone(s.gross)), line('Spread', neg(s.spread), s.spread ? 'down' : 'flat'),
      line('Commission', neg(s.comm), s.comm ? 'down' : 'flat'),
      line('Funding / swap', neg(s.funding), s.funding > 0 ? 'down' : s.funding < 0 ? 'up' : 'flat'),
      line('Net P&L', money(s.net, true), tone(s.net)),
    ],
    equitySvg: equitySVG(curve.length ? [[-1, 0]].concat(curve) : [], 0, narrow ? 520 : 860, narrow ? 96 : 170),
    hasHours: s.by.hour.length > 0,
    tables: { setup: s.by.setup.map(r => row(r)), sym: s.by.sym.map(r => row(r, symShort)), emotion: s.by.emotion.map(r => row(r)), mistake: s.by.mistake.map(r => row(r)) },
    tz: settings.tz || '',
    hours: Array.from({ length: 24 }, (_, h) => {
      const r = s.by.hour.find(x => x.key === h), v = r ? r.net : 0;
      return { hour: h, label: h % 3 ? '' : String(h), title: `${String(h).padStart(2, '0')}:00 · ${r ? r.n + ' trades · ' + pct(r.winRate) + ' win · ' + money(v, true) : 'no trades'}`, pct: Math.abs(v) / mx, up: v >= 0 };
    }),
    trades: list.slice().reverse().slice(0, 300).map(t => {
      const g = tagOf(t);
      return { uid: Sync.tradeUid(t), id: String(t.id), sym: symShort(t.sym), side: t.side.toUpperCase(), sideTone: t.side === 'long' ? 'up' : 'down', exit: full(t.exitTime), setup: g.setup || '', mistakes: (g.mistakes || []).length, pnl: money(t.pnl, true), pnlTone: tone(t.pnl), r: t.r == null ? '-' : t.r.toFixed(2) };
    }),
  };
}
function tradeData(uid) {
  const t = tradeByUid(uid); if (!t) return null;
  const tag = Object.assign({ setup: '', emotion: '', mistakes: [], note: '' }, getTag(t));
  const dd = insts.find(i => i.sym === t.sym) || inst, f = v => v.toFixed(dd ? dd.dec : 2);
  const tone = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
  const fact = (label, value, toneName) => ({ label, value: String(value), tone: toneName || 'flat' });
  return {
    title: `Trade #${t.id} · ${(dd && dd.short) || t.sym} ${t.side.toUpperCase()} ${t.size}`,
    subtitle: `${full(t.entryTime)} → ${full(t.exitTime)} · held ${dur(t.exitTime - t.entryTime)}`,
    facts: [
      fact('Entry', f(t.entry)), fact('Exit', f(t.exit)), fact('P&L', money(t.pnl, true), tone(t.pnl)),
      fact('R', t.r == null ? '-' : t.r.toFixed(2) + 'R', t.r == null ? 'flat' : tone(t.r)), fact('Reason', t.reason),
      fact('Gross', t.grossMid != null ? money(t.grossMid, true) : '-', t.grossMid != null ? tone(t.grossMid) : 'flat'),
      fact('Spread', t.spread ? money(-t.spread, true) : '-', t.spread ? 'down' : 'flat'),
      fact('Commission', t.comm ? money(-t.comm, true) : '-', t.comm ? 'down' : 'flat'),
      fact('Funding', t.funding ? money(-t.funding, true) : '-', t.funding > 0 ? 'down' : t.funding < 0 ? 'up' : 'flat'),
    ],
    tag, setups: [...new Set(SETUPS.concat(settings.setups || [], tag.setup ? [tag.setup] : []))],
    emotions: EMOTIONS, mistakes: MISTAKES,
  };
}
function tradeShots(uid) {
  const t = tradeByUid(uid);
  if (!t) return Promise.resolve({ entry: null, exit: null });
  return Promise.all([Shots.get(entryShotKey(t.sessionId, t.entryTime)), Shots.get(exitShotKey(t))]).then(([entry, exit]) => ({ entry: entry || null, exit: exit || null }));
}
function setTradeTag(uid, tag) { const t = tradeByUid(uid); if (t) setTag(t, tag); }
function addSetup(name) {
  const v = String(name || '').trim(); if (!v) return '';
  settings.setups = [...new Set((settings.setups || []).concat([v]))]; saveSettings(); return v;
}
function openScreen(fn) { if (window.RTUI) fn(); else window.addEventListener('rtui:ready', fn, { once: true }); }
function openTrade(t) {
  if (!t) return;
  const uid = typeof t === 'string' ? t : Sync.tradeUid(t);
  if (uid) openScreen(() => window.RTUI.open('trade', uid));
}
function openAnalytics() { openScreen(() => window.RTUI.open('analytics')); }

// ---------------- modals / popovers ----------------
function equitySVG(pts, base, w, h) {
  if (pts.length < 2) return `<div class="empty" style="height:${h}px">Not enough data</div>`;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]).concat([base]), x0 = Math.min(...xs), x1 = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo || 1) * 0.12;
  const X = t => 6 + (t - x0) / (x1 - x0 || 1) * (w - 12), Y = v => 8 + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (h - 16);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' '), last = pts[pts.length - 1][1], col = last >= base ? C.up : C.dn;
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none"><defs><linearGradient id="eqg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" x2="${w}" y1="${Y(base)}" y2="${Y(base)}" stroke="#3a4766" stroke-dasharray="4 4"/><path d="${d} L${X(x1)} ${h} L${X(x0)} ${h} Z" fill="url(#eqg)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
// The summary dialog is the React screen. This only builds what it shows and opens it.
function bestStreak(trades) {
  let best = 0, run = 0;
  for (const t of trades) { if (t.pnl > 0) { run += 1; if (run > best) best = run; } else run = 0; }
  return best;
}
function summaryData(auto) {
  if (!S || !inst) return null;
  const ts = account.trades.filter(t => t.sessionId === S.id), eq = S.eq.concat([[nowT(), Math.round(account.equity(lastPrice()) * 100) / 100]]);
  const s = E.Account.summary(ts, eq), pnl = sessionPnl(), c = s.costs, tone = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
  const line = (label, value, toneName) => ({ label, value: String(value), tone: toneName }), neg = v => v ? money(-v, true) : money(0);
  const streak = bestStreak(ts), ch = settings.chal;
  let title = 'RUN COMPLETE';
  if (ch && ch.status === 'passed') title = 'Challenge passed';
  else if (ch && ch.status === 'failed') title = 'Challenge failed';
  const fourth = s.avgR == null
    ? line('Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞', 'flat')
    : line('Avg R', s.avgR.toFixed(2), 'flat');
  return {
    title,
    subtitle: `${inst.name} · ${fmtTime(S.start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${S.label}`,
    ended: !!S.ended, // the recap card shows the date, so the button waits for the reveal
    openPosition: !!account.pos,
    pnlText: money(pnl, true), pnlTone: tone(pnl),
    equitySvg: equitySVG(eq, S.startBalance, innerWidth < 640 ? 520 : 700, innerWidth < 640 ? 72 : 110),
    tiles: [
      line('Win rate', (s.winRate * 100).toFixed(0) + '%', 'flat'),
      line('Trades', s.trades, 'flat'),
      line('Best streak', String(streak), 'flat'),
      fourth,
    ],
    kpis: [
      line('Trades', s.trades, 'flat'), line('Win rate', (s.winRate * 100).toFixed(0) + '%', 'flat'),
      line('Best streak', String(streak), 'flat'),
      line('Avg R', s.avgR == null ? '-' : s.avgR.toFixed(2), 'flat'), line('Total R', s.totalR == null ? '-' : s.totalR.toFixed(2), 'flat'),
      line('Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞', 'flat'),
      line('Max drawdown', money(s.maxDD) + (s.maxDDPct ? ` (${(s.maxDDPct * 100).toFixed(1)}%)` : ''), s.maxDD ? 'down' : 'flat'),
      line('Best trade', money(s.best, true), tone(s.best)), line('Worst trade', money(s.worst, true), tone(s.worst)),
    ],
    costs: [
      line('Gross P&L', money(c.gross, true), tone(c.gross)), line('Spread', neg(c.spread), c.spread ? 'down' : 'flat'),
      line('Commission', neg(c.comm), c.comm ? 'down' : 'flat'),
      line('Funding / swap', neg(c.funding), c.funding > 0 ? 'down' : c.funding < 0 ? 'up' : 'flat'),
      line('Net P&L', money(c.net, true), tone(c.net)),
    ],
    raw: { pnl, trades: s.trades, winRate: s.winRate, avgR: s.avgR, totalR: s.totalR, profitFactor: s.profitFactor, maxDD: s.maxDD, maxDDPct: s.maxDDPct, best: s.best, worst: s.worst, bestStreak: streak, gross: c.gross, spread: c.spread, comm: c.comm, funding: c.funding, net: c.net },
  };
}
function showSummary(auto) {
  if (!S) return;
  const go = () => { if (window.RTUI) window.RTUI.open('summary', !!auto); };
  if (window.RTUI) go(); else window.addEventListener('rtui:ready', go, { once: true });
}
function exportCsv() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([E.Account.toCSV(account.trades)], { type: 'text/csv' })); a.download = 'replay-trades.csv'; a.click();
}
// ---------------- recap card (9:16 PNG) ----------------
function recapData() {
  const ts = account.trades.filter(t => t.sessionId === S.id), eq = S.eq.concat([[nowT(), Math.round(account.equity(lastPrice()) * 100) / 100]]), s = E.Account.summary(ts, eq);
  return { sym: inst.short || inst.sym, name: inst.name, date: fmtTime(S.start, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }), label: S.label,
    net: sessionPnl(), totalR: s.totalR, eq, base: S.startBalance, winRate: s.winRate, pf: s.trades ? s.profitFactor : null, maxDD: s.maxDD, maxDDPct: s.maxDDPct, trades: s.trades,
    gross: s.costs.gross, fees: s.costs.fees };
}
function exportRecap() {
  if (!S || !S.ended || !window.Recap) return toast('warn', 'Recap card', 'Available once the session has ended and the date is revealed.');
  const cv = Recap.draw(document.createElement('canvas'), recapData());
  cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `replay-recap-${(inst.short || inst.sym).replace(/[^A-Za-z0-9]/g, '')}-${dayOf(S.start)}.png`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }, 'image/png');
}
// ---------------- beta feedback ----------------
// The form is the React screen. This only builds the context and opens it.
function fbContext() {
  return { symbol: inst ? inst.sym : null, sessionId: S ? S.id : null, timeframe: tfName(settings.tf), ui: { layout: settings.layoutMode || '1', dock: !!settings.dock, mobile: document.body.classList.contains('mobile') },
    device: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1, mobile: document.body.classList.contains('mobile'), ua: navigator.userAgent.slice(0, 160) } };
}
function openFeedback() {
  if (!window.Feedback || !window.RTUI) return;
  window.RTUI.open('feedback');
}
function bindFeedback() {
  if (!$('fbBtn') || !window.Feedback) return;
  $('fbBtn').onclick = openFeedback;
}
function closeStartModal() {
  const m = $('startModal');
  if (m) {
    if (typeof m.close === 'function' && m.open) m.close();
    m.hidden = true;
  }
  const ae = document.activeElement;
  if (ae && ae !== document.body && ae.closest && ae.closest('dialog')) ae.blur();
  window.dispatchEvent(new Event('rt:start-close'));
}
// force === false is the automatic first-visit open. A click always passes true.
function openStartModal(force) {
  if (window.RTUI) window.RTUI.open('start', force !== false);
}
function ensurePick() {
  if (!pick.mode) pick.mode = 'random';
  if (!pick.range) pick.range = { from: '', to: '' };
  if (pick.chalOn == null) pick.chalOn = false;
  if (!pick.chalPreset) pick.chalPreset = 'tradeify50k';
  if (!pick.custom) pick.custom = { target: '8', daily: '5', dd: '10', ddType: 'static', cons: '' };
  if (!pick.time) pick.time = 'rule';
  if (!pick.clock) pick.clock = '09:30';
  if (pick.session == null) pick.session = '';
  if (!pick.gameMode) pick.gameMode = 'free';
  if (pick.balance == null || pick.balance === '') pick.balance = String(Math.round(account.balance * 100) / 100);
}
function chalCustomOpts(size) {
  const c = pick.custom || {};
  const cons = Number(c.cons);
  return { size, targetPct: Number(c.target) || 8, dailyPct: Number(c.daily) || null, maxLossPct: Number(c.dd) || 10, ddType: c.ddType || 'static', consistency: cons > 0 ? cons : null };
}
function yearSpan(market, sym) {
  const list = insts.filter(i => i.days.length && inMarket(i, market) && (!sym || i.sym === sym));
  const ys = [...new Set(list.flatMap(i => [i.days[0].slice(0, 4), i.days[i.days.length - 1].slice(0, 4)]))].sort();
  const years = ys.length ? Array.from({ length: +ys[ys.length - 1] - +ys[0] + 1 }, (_, k) => String(+ys[0] + k)) : [];
  return { list, years };
}
function lastSetupView(markets) {
  const s = LS.get('lastSetup', null);
  if (!s || !s.market) return null;
  const cls = (markets.find(m => m.id === s.market) || {}).label || s.market;
  const row = insts.find(i => i.sym === s.sym);
  const sym = s.sym ? ((row && (row.short || row.sym)) || s.sym) : 'Random';
  const sess = { asia: 'Asia', london: 'London', ny: 'New York', random: 'Random', '': 'Usual open' }[s.session] || s.session || 'Usual open';
  const mode = { free: 'Free Play', strict: 'Real-Time', challenge: 'Prop Challenge', live: 'Live' }[s.gameMode] || 'Free Play';
  return { market: s.market, sym: s.sym || '', session: s.session || '', gameMode: s.gameMode || 'free', chalPreset: s.chalPreset || '', chalSize: s.chalSize == null ? '' : String(s.chalSize), label: `${cls} · ${sym} · ${sess} · ${mode}` };
}
function saveLastSetup() {
  LS.set('lastSetup', { market: pick.market || 'any', sym: pick.sym || '', session: pick.session || '', gameMode: pick.gameMode || 'free', chalPreset: pick.chalPreset || '', chalSize: pick.chalSize || '' });
}
function startModalData() {
  ensurePick();
  const span = yearSpan(pick.market, pick.sym);
  if (pick.range.from && !span.years.includes(pick.range.from)) pick.range.from = '';
  if (pick.range.to && !span.years.includes(pick.range.to)) pick.range.to = '';
  const classLbl = [['crypto', 'Crypto'], ['forex', 'Forex'], ['indices', 'Indices'], ['commodities', 'Commodities']];
  const withDays = insts.filter(i => i.days.length);
  const markets = [{ id: 'any', label: 'Random', detail: `${withDays.length} markets · surprise me` }];
  for (const [id, label] of classLbl) {
    const l = withDays.filter(i => instClass(i) === id);
    if (l.length) markets.push({ id, label, detail: `${l.length} markets` });
  }
  const instruments = withDays.filter(i => inMarket(i, pick.market)).map(i => ({ sym: i.sym, short: i.short || i.sym, name: i.name || i.sym }));
  const byM = {};
  for (const i of insts) if (i.days.length) (byM[i.market] = byM[i.market] || []).push(i);
  const depthInst = span.list;
  const depth = depthInst.map(i => ({ sym: i.sym, short: i.short || i.sym, years: yearsOf(i).toFixed(1) }));
  const depthSummary = Object.keys(byM).map(mk => `${MARKETS[mk] || mk} ${Math.max(...byM[mk].map(yearsOf)).toFixed(1)}y`).join(' · ');
  const n = span.list.reduce((a, i) => a + rangeDays(i, pick.range).length, 0);
  const chosen = insts.find(x => x.sym === pick.sym);
  let day = pick.day || '', dayMin = '', dayMax = '', dayInfo = '';
  if (pick.mode === 'date') {
    dayInfo = chosen ? `${chosen.short || chosen.sym}: ${chosen.days.length} days, ${chosen.days[0]} → ${chosen.days[chosen.days.length - 1]}` : 'Choose a market above.';
    if (chosen) {
      dayMin = chosen.days[0]; dayMax = chosen.days[chosen.days.length - 1];
      if (!day || day < dayMin || day > dayMax) {
        const wk = chosen.days.filter(d => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w > 0 && w < 6; });
        day = wk[wk.length - 1] || chosen.days[chosen.days.length - 1];
        pick.day = day;
      }
    }
  }
  const P = window.Prop ? Prop.PRESETS : {};
  const cur = pick.chalPreset || 'tradeify50k';
  const presets = Object.keys(P).map(k => ({ id: k, label: P[k].name + (P[k].market ? ' · ' + P[k].market : ''), note: P[k].note || '', src: P[k].src || '' }));
  let sizes = [], size = '', chalText = '', chalWarn = '', chalSrc = '';
  if (window.Prop && P[cur]) {
    const list = Prop.sizesOf(cur);
    const sz = list.includes(pick.chalSize) ? pick.chalSize : (P[cur].size && list.includes(P[cur].size) ? P[cur].size : list[0]);
    pick.chalPreset = cur; pick.chalSize = sz; size = String(sz);
    sizes = list.map(v => ({ value: String(v), label: '$' + (v / 1000).toLocaleString() + 'K' }));
    chalSrc = P[cur].src || '';
    try {
      const c = Prop.create(cur, cur === 'custom' ? chalCustomOpts(sz) : { size: sz }), lim = Prop.dailyLimit(c);
      const dd = { static: 'static', eod: 'trailing end of day', intraday: 'trailing intraday' }[c.ddType] || c.ddType;
      chalText = `Target ${money(c.target)} · max drawdown ${money(c.maxLoss)} ${dd} · daily ${lim != null ? money(lim) : c.dailyPct ? c.dailyPct + '% of day start' : 'none'}${c.consistency ? ` · consistency ${c.consistency}%` : ''}${c.minDays ? ` · ${c.minDays} days min` : ''}${c.commission ? ` · fee ${c.commission.value}%/side` : ''}${c.funding ? ` · swap ${c.funding.rate}%/day` : ''}. ${P[cur].note}`;
      if (P[cur].market && pick.market !== 'any' && pick.market !== P[cur].market) chalWarn = `${P[cur].short} is a ${P[cur].market} firm; pick ${P[cur].market} above to match.`;
    } catch (e) { chalText = e.message; chalSrc = ''; }
  }
  return {
    markets, instruments, showInstruments: pick.market !== 'any',
    years: span.years,
    rangeInfo: `${n.toLocaleString()} market-days in range. The exact date stays hidden until the session ends.`,
    depth, depthSummary,
    date: { on: pick.mode === 'date', info: dayInfo, min: dayMin, max: dayMax, day, showClock: pick.time === 'custom' },
    times: [{ value: 'rule', label: 'Usual open' }, { value: 'london', label: 'London 08:00' }, { value: 'ny', label: 'New York 09:30' }, { value: 'tokyo', label: 'Tokyo 09:00' }, { value: 'custom', label: 'Custom time…' }],
    challenge: { presets, sizes, size, text: chalText, warn: chalWarn, src: chalSrc, custom: cur === 'custom',
      ddTypes: [{ value: 'static', label: 'Static' }, { value: 'eod', label: 'Trailing (end of day)' }, { value: 'intraday', label: 'Trailing (intraday)' }] },
    pick: { market: pick.market, sym: pick.sym || '', mode: pick.mode, session: pick.session || '', gameMode: pick.gameMode || 'free', range: { from: pick.range.from || '', to: pick.range.to || '' },
      chalOn: !!pick.chalOn, chalPreset: pick.chalPreset, chalSize: size, custom: Object.assign({}, pick.custom),
      day, time: pick.time, clock: pick.clock, balance: String(pick.balance), proxyFill: !!settings.proxyFill },
    session: { running: !!S, resumable: !!S },
    lastSetup: lastSetupView(markets),
    played: getPlayed().length,
    balHint: 'Change it to reset your account and trade history.',
    startNote: 'Starts: futures/index 8:30 CT · forex London/NY open · crypto random hour',
  };
}
function setPick(partial) {
  partial = partial || {};
  ensurePick();
  if (partial.market != null && partial.market !== pick.market) {
    const mode = partial.mode != null ? partial.mode : pick.mode;
    pick = { market: partial.market, sym: '', mode: mode || 'random' };
    ensurePick();
  }
  if (partial.sym != null) pick.sym = partial.sym;
  if (partial.mode != null) {
    pick.mode = partial.mode;
    if (pick.mode === 'date' && pick.market === 'any') pick.market = 'futures';
  }
  if (partial.range) {
    if (partial.range.from != null) {
      pick.range.from = partial.range.from;
      if (pick.range.to && pick.range.from > pick.range.to) pick.range.to = pick.range.from;
    }
    if (partial.range.to != null) {
      pick.range.to = partial.range.to;
      if (partial.range.from == null && pick.range.from && pick.range.to < pick.range.from) pick.range.from = pick.range.to;
    }
  }
  if (partial.chalPreset != null) { pick.chalPreset = partial.chalPreset; pick.chalSize = null; }
  if (partial.chalSize != null) pick.chalSize = Number(partial.chalSize);
  if (partial.chalOn != null) pick.chalOn = !!partial.chalOn;
  if (partial.custom) pick.custom = Object.assign(pick.custom, partial.custom);
  if (partial.day != null) pick.day = partial.day;
  if (partial.time != null) pick.time = partial.time;
  if (partial.clock != null) pick.clock = partial.clock;
  if (partial.session != null) pick.session = partial.session;
  if (partial.gameMode != null) { pick.gameMode = partial.gameMode; pick.modeArmed = true; }
  if (partial.gameMode === 'challenge') pick.chalOn = true;
  if (partial.balance != null) pick.balance = String(partial.balance);
  if (partial.proxyFill != null) { settings.proxyFill = !!partial.proxyFill; saveSettings(); applyProxy(); }
  return startModalData();
}
function cancelStart() { const e = new Error('cancelled'); e.cancel = true; return e; }
async function start(opts) {
  opts = opts || {};
  if (opts.pick) setPick(opts.pick);
  ensurePick();
  const bal = Number(pick.balance);
  let balance = null;
  const opt = { fromModal: true };
  if (pick.mode === 'date') {
    if (!pick.sym) throw new Error('Choose a market for a specific date.');
    opt.day = pick.day; opt.time = pick.time === 'custom' ? pick.clock : pick.time;
    if (!opt.day) throw new Error('Pick a date');
  }
  if (pick.range && (pick.range.from || pick.range.to)) opt.range = { from: pick.range.from || '', to: pick.range.to || '' };
  if (pick.session) opt.session = pick.session;
  if (pick.modeArmed) {
    pick.modeArmed = false;
    if (pick.gameMode === 'strict') { settings.strict = true; settings.speed = 1; const el = $('rbSpeed'); if (el) el.value = '1'; saveSettings(); }
    else { settings.strict = false; saveSettings(); }
    if (pick.gameMode === 'challenge') pick.chalOn = true;
    else if (pick.gameMode === 'free' || pick.gameMode === 'strict') pick.chalOn = false;
  }
  if (pick.chalOn) {
    let c;
    try {
      const id = pick.chalPreset, size = Number(pick.chalSize);
      c = Prop.create(id, id === 'custom' ? chalCustomOpts(size) : { size });
    } catch (e) { throw new Error(e.message); }
    if (account.trades.length && !confirm(`Start a ${money(c.size)} ${c.name} challenge? This resets your account and trade history.`)) throw cancelStart();
    opt.chal = c;
  } else if (bal > 0 && Math.abs(bal - account.balance) > 0.005) {
    if (account.trades.length && !confirm('Changing the starting balance resets your account and trade history. Continue?')) throw cancelStart();
    balance = bal;
  }
  await startSession(pick.market, pick.sym, balance, opt);
  saveLastSetup();
}
function confirmNew(market, sym) {
  if (S && !S.ended && started() && (account.pos || account.trades.some(t => t.sessionId === S.id)) && !confirm('Start a new session? Any open position will be closed at market.')) return;
  startSession(market, sym, null);
}
let popKind = null;
function closePop() { $('pop').hidden = true; popKind = null; }
function showPop(anchor, html, kind) {
  const pop = $('pop'); if (popKind === kind && !pop.hidden) return closePop();
  popKind = kind; pop.className = 'gen'; pop.innerHTML = html; Icons.hydrate(pop); pop.hidden = false;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(6, Math.min(r.right + 6 > innerWidth - w ? r.left - w - 6 : r.right + 6, innerWidth - w - 6)) + 'px';
  pop.style.top = Math.max(6, Math.min(r.top, innerHeight - h - 6)) + 'px';
}
function openInstPop() {
  if (popKind === 'inst') return closePop();
  const pop = $('pop'); popKind = 'inst'; pop.className = 'inst'; let mk = 'all', q = '';
  const render = () => {
    const list = insts.filter(i => i.days.length && (mk === 'all' || i.market === mk) && (i.name + i.sym + (i.short || '')).toLowerCase().includes(q));
    pop.querySelector('.ilist').innerHTML = list.map(i => `<button class="irow" data-s="${esc(i.sym)}"><b>${esc(i.short || i.sym)}</b><span>${esc(i.name)}</span><em>${MARKETS[i.market]}</em></button>`).join('') || '<div class="empty">No match</div>';
    pop.querySelectorAll('.mtabs button').forEach(b => b.classList.toggle('on', b.dataset.k === mk));
  };
  pop.innerHTML = `<div class="search"><i data-icon="search" data-size="15"></i><input placeholder="Search markets" id="instQ"></div><div class="mtabs"><button data-k="all">All</button><button data-k="crypto">Crypto</button><button data-k="forex">Forex</button><button data-k="futures">Futures</button></div><div class="ilist"></div>`;
  Icons.hydrate(pop); const r = $('instBtn').getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.top = r.bottom + 6 + 'px'; pop.hidden = false;
  pop.querySelectorAll('.mtabs button').forEach(b => b.onclick = () => { mk = b.dataset.k; render(); });
  $('instQ').oninput = e => { q = e.target.value.toLowerCase(); render(); }; $('instQ').focus();
  pop.querySelector('.ilist').onclick = e => { const b = e.target.closest('.irow'); if (!b) return; closePop(); confirmNew('any', b.dataset.s); };
  render();
}
function openHelp() {
  if (window.HOTKEYS) HOTKEYS.openHelp();
}

// ---------------- mobile ----------------
const mq = window.matchMedia('(max-width: 760px), (max-height: 500px)');
function applyMobile() {
  const m = mq.matches; document.body.classList.toggle('mobile', m); document.body.classList.toggle('simple', !m); document.body.classList.toggle('land', m && innerWidth > innerHeight);
  if (!m) document.body.classList.remove('sheet-open');
}
function toggleSheet(on) {
  document.body.classList.toggle('sheet-open', on === undefined ? !document.body.classList.contains('sheet-open') : on);
  if (document.body.classList.contains('sheet-open')) pokeTicket();
}

// ---------------- cloud sync: collect / apply / status ----------------
function collectSnapshot() {
  return {
    account: { epoch: account.epoch, startBalance: account.startBalance, pos: account.pos, pending: account.pending, nextOrderId: account.nextOrderId, ts: account.ts || 0 },
    trades: account.trades,
    settings: Object.assign(sharedSettings(settings), { ts: settings.ts || 0 }),
    session: LS.get('session', null), eq: LS.get('eq', null), draw: LS.get('draw', null), notes: getNotes(), played: getPlayed(),
    templates: LS.get('templates', null), watchlist: LS.get('watchlist', null), alerts: LS.get('alerts', null),
  };
}
async function applyMerged(m) {
  if (m.account) {
    const a = m.account;
    Object.assign(account, { epoch: a.epoch || 0, startBalance: a.startBalance, pos: a.pos || null, pending: a.pending || [], nextOrderId: a.nextOrderId || 1, ts: a.ts || 0, trades: m.trades, nextId: m.trades.length + 1 });
    account.rebalance(); LS.set('account', account.toJSON()); lastJ.account = JSON.stringify(sharedAccount(account));
  }
  let ticketChanged = false;
  if (m.settings) {
    const ms = m.settings; ticketChanged = JSON.stringify(ms.ord) !== JSON.stringify(settings.ord);
    for (const k of ['tz', 'speed', 'strict', 'tf', 'tfFav', 'tfFavV', 'tfMenu', 'side', 'ticketPos', 'layoutMode', 'sync', 'compare', 'panes', 'ind', 'look', 'costs', 'chal']) if (ms[k] !== undefined) settings[k] = ms[k];
    const upgraded = !settings.ind || settings.ind.pack !== 'clean1';
    if (upgraded) { settings.ind = JSON.parse(JSON.stringify(CLEAN_IND)); settings.ts = Date.now(); }
    if (ms.ord) settings.ord = Object.assign({}, settings.ord, ms.ord);
    LS.set('tzPinned', !!ms.tzPinned); if (!upgraded) settings.ts = ms.ts || 0;
    $('tz').value = settings.tz; renderTfs(); if (chart) applyLook(); applyTicketChrome(); LS.set('settings', settings); lastJ.settings = JSON.stringify(sharedSettings(settings));
  }
  if (m.played) LS.set('played', m.played);
  if (m.notes) { LS.set('notes', m.notes); const n = $('notes'); if (n && document.activeElement !== n) n.value = ((m.notes[S ? S.id : '_']) || {}).text || ''; }
  if (m.draw) { LS.set('draw', m.draw); lastJ.draw = JSON.stringify(sharedPlain(m.draw)); }
  // the session itself: adopt the other device's if it is newer, unless this device is actively playing one
  let swapped = false;
  const cur = LS.get('session', null), ms = m.session;
  if (ms && !(S && S.playing) && (!cur || cur.id !== ms.id || cur.idx !== ms.idx || cur.ended !== ms.ended)) {
    LS.set('session', ms); lastJ.session = JSON.stringify(sharedPlain(ms));
    if (m.eq) LS.set('eq', m.eq);
    if (m.draw) LS.set('draw', m.draw);
    closeStartModal();
    swapped = await restoreSession();
  } else if (ms && cur && cur.ts !== ms.ts) { LS.set('session', ms); lastJ.session = JSON.stringify(sharedPlain(ms)); }
  if (!swapped) { if (m.draw && inst) { draw = drawFor(inst.sym); layoutSvg(); } if (S) setChartData(); }
  if (m.templates) { LS.set('templates', m.templates); if (window.TVUI) TVUI.renderTplBtn && TVUI.renderTplBtn(); }
  if (m.watchlist) { LS.set('watchlist', m.watchlist); if (window.TVUI) TVUI.renderWatch && TVUI.renderWatch(); }
  if (m.alerts) { LS.set('alerts', m.alerts); if (window.TVUI) TVUI.renderAlerts && TVUI.renderAlerts(); }
  if (ticketChanged && inst) resetTicketForInst(true); else syncTicketUI();
  updateMarkers(); renderDock(); refresh();
}
function setSyncStatus(o) {
  const b = $('syncBtn'); if (!b) return;
  b.dataset.state = o.state; b.querySelector('.lbl').textContent = o.label;
  const when = o.lastOk ? 'Last synced ' + new Date(o.lastOk).toLocaleTimeString() + '. ' : '';
  b.title = { ok: 'Synced across your devices. ', busy: 'Syncing with the cloud… ', off: 'Cannot reach the cloud right now. ', local: '' }[o.state] + when + (o.detail || '') + ' Click to sync now.';
}
function initSync() {
  for (const [name, v, f] of [['settings', settings, sharedSettings], ['account', account, sharedAccount]]) lastJ[name] = JSON.stringify(f(v));
  const ses = LS.get('session', null), dr = LS.get('draw', null);
  lastJ.session = ses ? JSON.stringify(sharedPlain(ses)) : ''; lastJ.draw = dr ? JSON.stringify(sharedPlain(dr)) : '';
  cloud = Sync.create(window.RT_CLOUD, { collect: collectSnapshot, apply: applyMerged, isPlaying: () => !!(S && S.playing), beforeFlush: saveSession, onStatus: setSyncStatus });
  $('syncBtn').onclick = () => { saveSession(); cloud.syncNow(); };
}

async function goLive() {
  if (S) return;
  const b = $('goBtn'); b.disabled = true;
  try { await startSession('any', '', null); if (S && !S.ended) setPlaying(true); }
  finally { b.disabled = false; }
}
function endRun() {
  if (!S) return;
  if (S.live && !S.ended) return endLive();
  if (!S.ended) { S.ended = true; saveSession(); }
  setPlaying(false); showSummary(false);
}
function openMore() {
  showPop($('moreBtn'), `<div class="pophd">Menu</div><button class="btn" id="newBtn" style="width:100%;margin:4px 0">New session</button><button class="btn" id="liveMenuBtn" style="width:100%;margin:0 0 4px">Go Live (76 h)</button><button class="btn" id="endBtn" style="width:100%">End run</button><button class="btn" id="fbMenuBtn" style="width:100%;margin-top:4px">Report a bug / feedback</button>`, 'more');
  $('liveMenuBtn').onclick = () => { closePop(); openLiveModal(); };
  $('newBtn').onclick = () => { closePop(); openStartModal(); };
  $('endBtn').onclick = () => { closePop(); endRun(); };
  $('fbMenuBtn').onclick = () => { closePop(); openFeedback(); };
}

// ---------------- init ----------------
function bindInstantTips() {
  if (document.getElementById('tip')) return;
  const tip = document.createElement('div');
  tip.id = 'tip'; tip.hidden = true;
  document.body.appendChild(tip);
  const hostOf = el => {
    const b = el && el.closest && el.closest('button, a, select, [role="button"]');
    if (!b || b.closest('#startModal')) return null;
    return b;
  };
  const labelOf = el => {
    const b = hostOf(el); if (!b || b.id === 'tip') return '';
    if (b.title) { b.dataset.tip = b.title; b.removeAttribute('title'); }
    const name = (b.dataset.tip || b.getAttribute('aria-label') || '').trim();
    if (name) return name;
    const text = (b.innerText || '').replace(/\s+/g, ' ').trim();
    return text.length && text.length < 48 ? text : '';
  };
  const place = b => {
    const r = b.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = r.left + r.width / 2 - w / 2;
    let y = r.bottom + 6;
    if (y + h > innerHeight - 4) y = r.top - h - 6;
    tip.style.left = Math.max(4, Math.min(x, innerWidth - w - 4)) + 'px';
    tip.style.top = Math.max(4, y) + 'px';
  };
  document.addEventListener('pointerover', e => {
    const b = hostOf(e.target), name = labelOf(e.target);
    if (!b || !name) { tip.hidden = true; return; }
    tip.textContent = name; tip.hidden = false; place(b);
  }, true);
  document.addEventListener('pointerout', e => {
    const b = hostOf(e.target); if (!b) return;
    if (hostOf(e.relatedTarget) === b) return;
    tip.hidden = true;
  }, true);
  document.addEventListener('pointerdown', () => { tip.hidden = true; }, true);
}
async function init() {
  bindInstantTips();
  Icons.hydrate();
  applyMobile(); mq.addEventListener('change', applyMobile); window.addEventListener('resize', applyMobile);
  if (mq.matches && !LS.get('settingsTouched', false)) settings.dock = false;
  initChart();
  $('tz').innerHTML = TZS.map(z => `<option value="${z}">${z.split('/').pop().replace('_', ' ')}</option>`).join(''); $('tz').value = settings.tz;
  try { insts = await (await fetch(dataUrl('index.json'))).json(); }
  catch (e) { if (DATA_BASE === 'data/') throw e; toast('warn', 'Data bucket unreachable', 'Using the bundled data instead.'); DATA_BASE = 'data/'; insts = await (await fetch(dataUrl('index.json'))).json(); }
  applyProxy();
  if (!LS.get('session', null) && window.RTUI) openStartModal(false);
  $('tz').onchange = e => { settings.tz = e.target.value; LS.set('tzPinned', true); saveSettings(); if (S) setChartData(); refresh(); renderDock(); };
  renderTfs();
  $('tfs').onclick = e => { const b = e.target.closest('button'); if (!b) return; setTf(parseFavTok(b.dataset.tf)); };
  $('tfs').addEventListener('keydown', e => { if (e.target.id !== 'tfCustom' || e.key !== 'Enter') return; e.preventDefault(); const sec = E.parseTf(e.target.value); if (!sec) { toast('error', 'Timeframe', 'Type 22, 81m, 5s, 10T, 9h, 3D or 1W'); return; } e.target.value = ''; setTf(sec); });
  $('tfMenuBtn') && ($('tfMenuBtn').onclick = ev => { ev.stopPropagation(); openTfMenu(); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#tfMenu,#tfMenuBtn')) closeTfMenu(); });
  if ($('tfMenu')) $('tfMenu').addEventListener('click', e => {
    const secH = e.target.closest('[data-sec].sec-h');
    if (secH) { saveTfMenu(Intervals.toggleSection(tfMenuState(), secH.dataset.sec)); renderTfMenu(); return; }
    const star = e.target.closest('[data-star]');
    if (star && star.dataset.star) { e.preventDefault(); e.stopPropagation(); saveTfMenu(Intervals.toggleFav(tfMenuState(), parseFavTok(star.dataset.star))); renderTfMenu(); return; }
    const hide = e.target.closest('[data-hide]');
    if (hide) { e.preventDefault(); e.stopPropagation(); saveTfMenu(Intervals.hideItem(tfMenuState(), hide.dataset.hide)); renderTfMenu(); return; }
    const row = e.target.closest('.row[data-tf]');
    if (row && row.dataset.tf && !row.disabled) { setTf(parseFavTok(row.dataset.tf)); closeTfMenu(); }
  });
  document.addEventListener('click', e => {
    if (e.target && e.target.id === 'tfAddGo') {
      const n = ($('tfAddN') && $('tfAddN').value) || '';
      const sec = E.parseTf(n);
      if (!sec) { toast('error', 'Interval', 'Type 22, 81m, 9h, 3D, 5s or 10T.'); return; }
      setTf(sec); rememberInterval(sec); closeTfMenu();
    }
  });

  $('pauseBtn').onclick = () => { if (S) setPlaying(!S.playing); };
  bindReplayBar(); bindMarquee();
  $('paneMaxBtn') && ($('paneMaxBtn').onclick = ev => { ev.stopPropagation(); togglePaneMax(0); });
  if ($('chartarea')) $('chartarea').addEventListener('dblclick', ev => { if (tool === 'path' && channelPts.length >= 2) { ev.preventDefault(); finishPath(); return; } if (ev.target.closest('#drawsvg g, #overlay, #replayBar, #liveBar')) return; if (window.TVLAY && TVLAY.mode() !== '1') togglePaneMax(0); });
  bindHotkeys();
  $('goBtn').onclick = goLive;
  $('moreBtn').onclick = openMore;
  $('liveGoBtn').onclick = openLiveModal; $('lvInst').onchange = liveDefault; $('lvGo').onclick = goLiveFromModal; $('lvCancel').onclick = $('lvClose').onclick = () => { $('liveModal').hidden = true; };
  $('lvEnd').onclick = endLive;
  addEventListener('pagehide', () => saveSession()); document.addEventListener('visibilitychange', () => { if (document.hidden) saveSession(); else if (S && S.live) liveTick(); });
  $('tools').onclick = e => {
    const chev = e.target.closest('.tg-chev');
    const bare = e.target.closest('.tg-main:not([data-tool])');
    if (chev || bare) {
      e.preventDefault(); e.stopImmediatePropagation();
      const g = (chev || bare).closest('.tg');
      const open = g.classList.contains('open');
      document.querySelectorAll('#tools .tg.open').forEach(x => x.classList.remove('open'));
      if (!open) {
        g.classList.add('open');
        const fly = g.querySelector('.fly'), r = g.getBoundingClientRect();
        if (fly) { fly.style.left = Math.round(r.right + 6) + 'px'; fly.style.top = Math.round(Math.min(r.top, innerHeight - 280)) + 'px'; }
      }
      return;
    }
    if (e.target.closest('button.dis,[disabled]')) return;
    const b = e.target.closest('button[data-tool]'); if (!b) return;
    const g = b.closest('.tg');
    if (g && b.closest('.fly')) {
      const main = g.querySelector('.tg-main');
      if (main) {
        main.dataset.tool = b.dataset.tool;
        main.title = b.getAttribute('title') || '';
        const ic = b.querySelector('i[data-icon]'), mic = main.querySelector('i[data-icon]');
        if (ic && mic) { mic.setAttribute('data-icon', ic.getAttribute('data-icon')); if (window.Icons) Icons.hydrate(main); }
      }
      g.classList.remove('open');
    }
    setTool(b.dataset.tool);
  };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#tools')) document.querySelectorAll('#tools .tg.open').forEach(x => x.classList.remove('open')); });
  $('clearDraw').onclick = () => { pushUndo(); draw = emptyDraw(); saveDraw(); setTool('cursor'); if (window.TVUI) TVUI.renderObjects(); };
  const togFlag = (key, btn, cls) => { drawFlags[key] = !drawFlags[key]; btn && btn.classList.toggle('on', drawFlags[key]); if (cls) document.body.classList.toggle(cls, drawFlags[key]); };
  $('magnetBtn') && ($('magnetBtn').onclick = () => togFlag('magnet', $('magnetBtn')));
  $('stayBtn') && ($('stayBtn').onclick = () => togFlag('stay', $('stayBtn')));
  $('lockDrawBtn') && ($('lockDrawBtn').onclick = () => togFlag('lock', $('lockDrawBtn')));
  $('hideDrawBtn') && ($('hideDrawBtn').onclick = () => { togFlag('hide', $('hideDrawBtn'), 'draw-hide'); });
  $('undoBtn') && ($('undoBtn').onclick = undoDraw); $('redoBtn') && ($('redoBtn').onclick = redoDraw);
  $('chart').addEventListener('dblclick', ev => {
    if (ev.target.closest('#styleBar,#ctxmenu')) return;
    if (sel && window.TVSET) { TVSET.openDrawing(sel.k, sel.i, 'style'); return; }
    if (window.RTUI || window.TVSET) { openChartSettings('symbol'); return; }
    if (window.TVUI) TVUI.openIndDialog(); else openIndPop();
  });
  $('instBtn').onclick = openInstPop; $('themeBtn') && ($('themeBtn').onclick = () => setTheme(themeName() === 'light' ? 'dark' : 'light'));
  $('helpBtn').onclick = openHelp; $('indBtn').onclick = () => { if (window.TVUI) TVUI.openIndDialog(); else openIndPop(); }; $('mToolBtn').onclick = () => { const tb = $('topbar').getBoundingClientRect(); document.documentElement.style.setProperty('--mtools-top', (tb.bottom + 6) + 'px'); document.body.classList.toggle('tools-on'); }; $('anaBtn').onclick = openAnalytics; $('setBtn').onclick = openSettings;
  applyLook();
  $('soundBtn').onclick = () => { settings.sound = !settings.sound; saveSettings(); refresh(); if (settings.sound) beep(SND.fill); };
  $('sideBtn') && ($('sideBtn').onclick = () => toggleTicket());
  $('tradeBtn') && ($('tradeBtn').onclick = ev => { ev.preventDefault(); toggleTicket(); });
  $('ticketPop') && ($('ticketPop').onclick = ev => { ev.preventDefault(); ev.stopPropagation(); popOutTicket(); });
  bindTicketDrag();
  $('dockToggle').onclick = () => { settings.dock = !settings.dock; LS.set('settingsTouched', true); saveSettings(); refresh(); };
  $('dockTabs').onclick = e => { const b = e.target.closest('button'); if (b) { if (!settings.dock) { settings.dock = true; refresh(); } setTab(b.dataset.tab); } };
  bindFeedback();
  $('csvBtn').onclick = exportCsv;
  // ticket form is React. The phone bar and the drag handle stay here.
  $('mBuy').onclick = () => ticketOrder('long'); $('mSell').onclick = () => ticketOrder('short'); $('mSheet').onclick = () => toggleSheet(); $('sheetClose').onclick = () => { if (isMobileTicket()) toggleSheet(false); else closeTicket(); };
  $('mFlat').onclick = () => flatten('flatten');
  window.addEventListener('beforeunload', saveSession); window.addEventListener('pagehide', () => { saveSession(); cloud.flush(); });
  initSync();
  await restoreSession();
  await Promise.race([cloud.syncNow(true), new Promise(r => setTimeout(r, 4000))]);   // adopt the other device's newer state before deciding what to show
  syncTicketUI(); setTab(settings.tab); refresh();
  Icons.hydrate();
  window.COST_LBL = COST_LBL; window.applyLook = applyLook; window.applyCosts = applyCosts;
  if (window.TVSET) TVSET.bind();
  bindBrush();
  if (window.TVLAY) TVLAY.bind({ getSettings: () => settings, saveSettings, getInst: () => inst, insts: () => insts, getChart: () => chart, getS: () => S, nowT, tfName, E, applyLook, updateCompare, rowsForSymbol: async (sym, now, limit) => { try { return toBars(await rowsBefore(sym, now, limit || 4000)); } catch (e) { return []; } } });
  if (window.TVUI) TVUI.bind({
    LS, Icons, toast, esc, MARKETS,
    insts: () => insts, getSettings: () => settings, saveSettings, getS: () => S, getInst: () => inst, getChart: () => chart, getDraw: () => draw,
    saveDraw, layoutSvg, nowT, dayStr, fmtTime, blind, loadDay, startSession,
    openInst(sym) { const i = insts.find(x => x.sym === sym); if (!i) return; if (S && S.live && !S.ended) { toast('warn', 'Live session', 'The live session stays on the current market. End it first to switch.'); return; } confirmNew(i.market, i.sym); },
    pxFor(i, v) { const d = i && i.dec != null ? i.dec : 2; return v == null || !isFinite(v) ? '—' : Number(v).toFixed(d); },
    px, touchSync, buildIndicatorSeries, updateIndicators, remakeSeries, applyLook, openIndPop, renderDataWindow, loadDay,
  });
  window.__rt = { setTheme, themeName, addStudy, removeStudy, setStudy, studies, paneCount: () => (chart ? chart.panes().length : 0), cloud, get chart() { return chart; }, dayLines: () => dayLines.length, get S() { return S; }, liveTick, Live, saveAccount, get inst() { return inst; }, account, step, skip, settings, priceToY, yToPrice, descriptors, startSession, marketOrder, flatten, ticketOrder, openTicket, closeTicket, toggleTicket, applyTicketChrome, ticketBridge: ticketBridge(), ticketState, ticketAction, onTicket, E, TVUI: window.TVUI, TVSET: window.TVSET, HOTKEYS: window.HOTKEYS, setTf, tfName, get draw() { return draw; }, setTool, remakeSeries, undoDraw, redoDraw, saveSettings, applyLook, saveDraw, layoutSvg, renderStyleBar, updateIndicators, buildIndicatorSeries, loadEvents, describeEvents, renderEvents, renderReplayBar, finishPath, togglePaneMax, evalChallenge, showSummary, summaryData, exportCsv, openAnalytics, openTrade, analyticsData, tradeData, tradeShots, setTradeTag, addSetup, renderDock, openStartModal, startModalData, setPick, start, applyCosts, exportRecap, recapData, openFeedback, fbContext, toast, blind, fmtTime, tickLabel, timeLabel, get DATA_BASE() { return DATA_BASE; } };
  window.dispatchEvent(new Event('rt:ready'));
  bindHotkeys();
  if (S) closeStartModal();
  else openStartModal(false);
  if (S && !S.ended) setPlaying(true);
}
let lastPtr = null, lastMod = { shift: false, ctrl: false }, drawClip = null;
drawFlags.magnetTemp = false;

function trackPointer(e) {
  lastMod.shift = !!e.shiftKey; lastMod.ctrl = !!(e.ctrlKey || e.metaKey);
  drawFlags.magnetTemp = lastMod.ctrl;
  const el = $('chart'); if (!el) return;
  const r = el.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
  lastPtr = { x: e.clientX - r.left, y: e.clientY - r.top, cx: e.clientX, cy: e.clientY };
}
function chartPointAt(pt) {
  if (!pt || !chart) return null;
  const price = yToPrice(pt.y); if (price == null) return null;
  let t = null;
  try { t = Math.round(l2t(chart.timeScale().coordinateToLogical(pt.x))); } catch (e) {}
  if (t == null) return null;
  const sn = magnetSnap(t, price);
  return { t: sn.t, price: rnd(sn.price) };
}
function lastChartPoint() { return chartPointAt(lastPtr) || (lastPrice() != null ? { t: nowT() || 0, price: lastPrice() } : null); }

function snapLocked(a, b, kind) {
  if (!a || !b || !chart) return b;
  const ts = chart.timeScale();
  const ax = ts.logicalToCoordinate(t2l(a.t)), ay = priceToY(a.price);
  const bx = ts.logicalToCoordinate(t2l(b.t)), by = priceToY(b.price);
  if (ax == null || ay == null || bx == null || by == null) return b;
  if (kind === 'rect' || kind === 'circle') {
    const dx = bx - ax, dy = by - ay, side = Math.max(Math.abs(dx), Math.abs(dy));
    const nx = ax + Math.sign(dx || 1) * side, ny = ay + Math.sign(dy || 1) * side;
    let t = b.t, pr = b.price;
    try { t = Math.round(l2t(ts.coordinateToLogical(nx))); } catch (e) {}
    const p = yToPrice(ny); if (p != null) pr = p;
    return { t, price: rnd(pr) };
  }
  const dx = bx - ax, dy = by - ay, ang = Math.atan2(dy, dx);
  const snap = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
  const len = Math.hypot(dx, dy) || 1;
  const nx = ax + Math.cos(snap) * len, ny = ay + Math.sin(snap) * len;
  let t = b.t, pr = b.price;
  try { t = Math.round(l2t(ts.coordinateToLogical(nx))); } catch (e) {}
  const p = yToPrice(ny); if (p != null) pr = p;
  return { t, price: rnd(pr) };
}


let replayPick = false, evCache = { key: '', list: [] };

function replaySpeed() {
  if (settings.strict) return 1;
  const el = $('rbSpeed');
  const v = el ? Number(el.value) : Number(settings.speed || 1);
  return (v > 0 && isFinite(v)) ? v : 1;
}
function renderReplayBar() {
  const bar = $('replayBar'); if (bar) bar.hidden = true;
  replayPick = false;
  const maxBtn = $('paneMaxBtn');
  if (maxBtn) maxBtn.hidden = !window.TVLAY || TVLAY.mode() === '1';
}
function pickReplayBar(pt) {
  if (!S || S.live || !pt) return;
  replayPick = false;
  let best = 0, bd = Infinity;
  for (let i = 0; i < S.bars.length; i++) { const d = Math.abs(S.bars[i].t - pt.t); if (d < bd) { bd = d; best = i; } }
  S.idx = best; S.tick = 0; S.forming = null;
  setPlaying(false);
  setChartData(); refresh(); renderReplayBar();
  toast('info', 'Replay', 'Started at ' + full(S.bars[best] && S.bars[best].t || pt.t));
}
async function jumpReplayToRealtime() {
  if (!S || S.live) return;
  while (S.idx < S.bars.length - 1) { if (!step()) break; }
  S.idx = Math.max(0, S.bars.length - 1); S.tick = 0; S.forming = S.bars[S.idx] ? Object.assign({}, S.bars[S.idx]) : null;
  setPlaying(false); setChartData(); refresh(); renderReplayBar();
}
function finishPath() {
  if (tool !== 'path' || channelPts.length < 2) return false;
  pushUndo();
  const pts = channelPts.map(p => ({ t: p.t, p: p.price }));
  draw.path.push({ pts, t1: pts[0].t, p1: pts[0].p, t2: pts[pts.length-1].t, p2: pts[pts.length-1].p, color: STY_DEF.color, width: STY_DEF.width, style: 0 });
  channelPts = []; saveDraw(); finishTool(); if (window.TVUI) TVUI.renderObjects();
  return true;
}
function bindReplayBar() {
  if (!$('replayBar') || $('replayBar')._b) return; $('replayBar')._b = 1;
  $('rbPlay') && ($('rbPlay').onclick = () => { if (S && !S.live) setPlaying(!S.playing); });
  $('rbStep') && ($('rbStep').onclick = () => { if (S && !S.live) { setPlaying(false); stepBar(); renderReplayBar(); } });
  $('rbPick') && ($('rbPick').onclick = () => { replayPick = !replayPick; if (replayPick) setPlaying(false); renderReplayBar(); });
  $('rbLive') && ($('rbLive').onclick = () => jumpReplayToRealtime());
  $('rbSpeed') && ($('rbSpeed').onchange = () => { settings.speed = Number($('rbSpeed').value) || 1; saveSettings(); renderReplayBar(); });
  const stepIco = $('rbStep'); if (stepIco) stepIco.innerHTML = icon('step-forward', 16);
}

function bindMarquee() {
  const el = $('chartarea') || $('chart'); if (!el || el._mq) return; el._mq = 1;
  el.addEventListener('pointerdown', ev => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.button !== 0) return;
    if (tool !== 'cursor' && tool !== 'crosshair') return;
    if (ev.target.closest && ev.target.closest('#drawsvg g[data-k]')) return;
    ev.preventDefault();
    const rect0 = $('drawsvg').getBoundingClientRect();
    const x0 = ev.clientX, y0 = ev.clientY;
    let box = $('selBox');
    if (!box) { box = document.createElement('div'); box.id = 'selBox'; $('chartarea').appendChild(box); }
    const move = ev2 => {
      const x = Math.min(x0, ev2.clientX), y = Math.min(y0, ev2.clientY), w = Math.abs(ev2.clientX-x0), h = Math.abs(ev2.clientY-y0);
      box.style.left = (x - rect0.left + $('drawsvg').offsetLeft) + 'px';
      box.style.top = (y - rect0.top + $('drawsvg').offsetTop) + 'px';
      box.style.width = w + 'px'; box.style.height = h + 'px'; box.hidden = false;
    };
    const up = ev2 => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      box.hidden = true;
      const x = Math.min(x0, ev2.clientX), y = Math.min(y0, ev2.clientY), r = Math.max(x0, ev2.clientX), b = Math.max(y0, ev2.clientY);
      if (Math.hypot(ev2.clientX-x0, ev2.clientY-y0) < 4) return;
      const hits = [];
      document.querySelectorAll('#drawsvg g[data-k]').forEach(g => {
        const bb = g.getBBox && g.getBBox(); if (!bb) return;
        const gr = g.getBoundingClientRect();
        if (gr.right >= x && gr.left <= r && gr.bottom >= y && gr.top <= b) hits.push({ k: g.dataset.k, i: +g.dataset.i });
      });
      sels = hits; sel = sels[0] || null; renderStyleBar(); layoutSvg();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
}

function evYahooSym(i) {
  if (!i) return null;
  if (i.source === 'yahoo') return i.sym;
  return null;
}
async function loadEvents() {
  evCache = { key: inst ? inst.sym : '', list: [] };
  if (!inst || !inst.events) { renderEvents(); return; }   // index.json flags instruments that have an events file
  try {
    const r = await fetch(dataUrl('events/' + inst.file + '.json'));
    if (r.ok) evCache.list = await r.json() || [];
  } catch (e) {}
  renderEvents();
}
function describeEvents() {
  const L = settings.look || {};
  const on = [L.evEarn && 'earnings', L.evDiv && 'dividends', L.evSplit && 'splits', L.evNews && 'news', L.evIdeas && 'ideas'].filter(Boolean);
  if (!on.length) return 'No event types are switched on.';
  if (!evYahooSym(inst)) return 'This market has no public Yahoo corporate calendar. News and ideas have no public feed without an API key.';
  const n = visibleEvents().length;
  return n ? (n + ' event' + (n===1?'':'s') + ' in the public Yahoo list for this symbol.') : 'No dividends, splits or earnings in the public Yahoo list for this symbol.';
}
function visibleEvents() {
  const L = settings.look || {};
  return (evCache.list || []).filter(e => (e.type === 'earn' && L.evEarn) || (e.type === 'div' && L.evDiv) || (e.type === 'split' && L.evSplit) || (e.type === 'news' && L.evNews) || (e.type === 'idea' && L.evIdeas));
}
function renderEvents() {
  let box = $('eventMarks');
  if (!box) { box = document.createElement('div'); box.id = 'eventMarks'; const area = $('chartarea'); if (area) area.appendChild(box); else return; }
  const L = settings.look || {};
  if (!S || !(L.evEarn || L.evDiv || L.evSplit || L.evNews || L.evIdeas)) { box.innerHTML = ''; return; }
  const evs = visibleEvents();
  const now = nowT();
  box.innerHTML = evs.map(e => {
    if (!chart || e.t > now) return '';
    const x = chart.timeScale().logicalToCoordinate(t2l(e.t)); if (x == null) return '';
    const lab = e.type === 'div' ? ('Div ' + (e.amt != null ? e.amt : '')) : e.type === 'split' ? ('Split ' + (e.ratio || '')) : e.type === 'earn' ? 'Earnings' : (e.title || e.type);
    return `<div class="ev-mark ${e.type}" style="left:${x}px;top:18px">${esc(String(lab))}</div>`;
  }).join('');
  const st = $('evStatus'); if (st) st.textContent = describeEvents();
}

function togglePaneMax(idx) {
  if (window.TVLAY && TVLAY.toggleMax) return TVLAY.toggleMax(idx);
  return false;
}

function placeAtPointer(kind) {
  const pt = lastChartPoint();
  if (!pt) { setTool(kind === 'xline' ? 'xline' : kind); return; }
  pushUndo();
  const sty = { color: STY_DEF.color, width: 1, style: kind === 'hline' ? 1 : 0 };
  if (kind === 'hline') draw.h.push({ p: pt.price, ...sty });
  else if (kind === 'hray') draw.hray.push({ t1: pt.t, p1: pt.price, t2: pt.t + (settings.tf || 60) * 80, p2: pt.price, ...sty, width: STY_DEF.width });
  else if (kind === 'vline') draw.vl.push({ t1: pt.t, p1: pt.price, ...sty, width: STY_DEF.width });
  else if (kind === 'xline') {
    draw.xline.push({ t1: pt.t, p1: pt.price, color: STY_DEF.color, width: STY_DEF.width, style: 0 });
  } else { setTool(kind); return; }
  saveDraw(); layoutSvg(); if (window.TVUI) TVUI.renderObjects(); finishTool();
}

function shiftObj(o, dt, dp) {
  if (!o) return;
  if (o.t != null) o.t = Math.round(o.t + dt);
  if (o.t1 != null) o.t1 = Math.round(o.t1 + dt);
  if (o.t2 != null) o.t2 = Math.round(o.t2 + dt);
  if (o.t3 != null) o.t3 = Math.round(o.t3 + dt);
  if (o.p != null) o.p = rnd(o.p + dp);
  if (o.p1 != null) o.p1 = rnd(o.p1 + dp);
  if (o.p2 != null) o.p2 = rnd(o.p2 + dp);
  if (o.p3 != null) o.p3 = rnd(o.p3 + dp);
  if (o.e != null) { o.e = rnd(o.e + dp); if (o.sl != null) o.sl = rnd(o.sl + dp); if (o.tp != null) o.tp = rnd(o.tp + dp); }
  if (o.pts) o.pts.forEach(pt => { if (pt.t != null) pt.t = Math.round(pt.t + dt); if (pt.p != null) pt.p = rnd(pt.p + dp); });
}
function nudgeSel(dxBar, dyDir) {
  const list = typeof selectedAll === 'function' ? selectedAll() : (sel ? [sel] : []);
  if (!list.length) return;
  const first = list[0];
  if (!draw[first.k] || !draw[first.k][first.i]) return;
  const o0 = draw[first.k][first.i]; if (o0.lock) return;
  pushUndo();
  const dt = dxBar * tfStep();
  let dp = 0;
  const p0 = o0.p != null ? o0.p : o0.p1 != null ? o0.p1 : o0.e;
  if (dyDir && p0 != null && typeof priceToY === 'function') {
    const y = priceToY(p0), p1 = yToPrice((y || 0) - dyDir);
    if (p1 != null) dp = p1 - p0;
  }
  list.forEach(s => { const o = draw[s.k] && draw[s.k][s.i]; if (o && !o.lock) shiftObj(o, dt, dp); });
  saveDraw(); layoutSvg();
}
function copySel() {
  if (!sel || !draw[sel.k]) return;
  drawClip = { k: sel.k, o: JSON.parse(JSON.stringify(draw[sel.k][sel.i])) };
  if (window.toast) toast('info', 'Copied', 'Drawing copied');
}
function pasteClip() {
  if (!drawClip) return;
  pushUndo();
  const o = JSON.parse(JSON.stringify(drawClip.o));
  shiftObj(o, (settings.tf || 60) * 4, 0);
  (draw[drawClip.k] || (draw[drawClip.k] = [])).push(o);
  sel = { k: drawClip.k, i: draw[drawClip.k].length - 1 };
  saveDraw(); layoutSvg(); renderStyleBar(); if (window.TVUI) TVUI.renderObjects();
}

function visibleRange() {
  try { return chart && chart.timeScale().getVisibleLogicalRange(); } catch (e) { return null; }
}
function scrollBars(n) {
  if (!chart || !n) return;
  const r = visibleRange(); if (!r) return;
  try { chart.timeScale().setVisibleLogicalRange({ from: r.from + n, to: r.to + n }); } catch (e) {}
}
function zoomChart(dir) {
  if (!chart) return;
  const r = visibleRange(); if (!r) return;
  const mid = (r.from + r.to) / 2, span = Math.max(8, (r.to - r.from) * (dir > 0 ? 0.8 : 1.25));
  try { chart.timeScale().setVisibleLogicalRange({ from: mid - span / 2, to: mid + span / 2 }); } catch (e) {}
}
function pageBars() {
  const r = visibleRange();
  return r ? Math.max(10, Math.round(r.to - r.from)) : 40;
}
function jumpEnd() { if (chart) try { chart.timeScale().scrollToRealTime(); } catch (e) { const n = (chartBars && chartBars.length) || 0; if (n) chart.timeScale().setVisibleLogicalRange({ from: n - 110, to: n + 14 }); } }
function jumpHome() { if (chart) try { chart.timeScale().setVisibleLogicalRange({ from: -2, to: Math.max(20, pageBars()) }); } catch (e) {} }
function resetChart() {
  try { if (chart) { chart.timeScale().fitContent(); chart.priceScale('right').applyOptions({ autoScale: true }); } } catch (e) {}
}
function toggleHideDrawings() {
  drawFlags.hide = !drawFlags.hide;
  document.body.classList.toggle('draw-hide', drawFlags.hide);
  $('hideDrawBtn') && $('hideDrawBtn').classList.toggle('on', drawFlags.hide);
}
function toggleInvert() {
  const L = settings.look || (settings.look = {});
  L.invert = !L.invert; saveSettings(); applyLook();
}
function addAlertAtPointer() {
  const pt = lastChartPoint(); const px0 = pt ? pt.price : lastPrice();
  if (px0 == null) return;
  if (window.TVUI) TVUI.addAlert(px0, '', inst && inst.sym);
  else if (window.TVUI) TVUI.openPanel && TVUI.openPanel('alerts');
}
function limitAtPointer(side) {
  const pt = lastChartPoint(); if (!pt) { openTicket(); return; }
  openTicket();
  try { placePendingFromTicket(side, 'limit', pt.price); } catch (e) { toast && toast('warn', 'Order', e.message); }
}
function copyImage() {
  try {
    const c = chart && chart.takeScreenshot && chart.takeScreenshot();
    if (!c) return (window.TVUI && TVUI.snapshot());
    c.toBlob(b => {
      if (navigator.clipboard && window.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]).then(() => toast('info', 'Snapshot', 'Chart image copied.')).catch(() => { if (window.TVUI) TVUI.snapshot(); });
      else if (window.TVUI) TVUI.snapshot();
    }, 'image/png');
  } catch (e) { if (window.TVUI) TVUI.snapshot(); }
}
function saveLayoutNow() { saveSettings(); saveDraw && saveDraw(); toast('info', 'Layout', 'Layout saved'); }
function closeOverlays() {
  const menuOpen = $('ctxmenu') && !$('ctxmenu').hidden;
  const popOpen = $('pop') && !$('pop').hidden;
  const dlg = document.querySelector('dialog[open]');
  $('ctxmenu') && ($('ctxmenu').hidden = true);
  closePop(); closeTfMenu();
  if (window.TVUI) TVUI.closeMenus();
  deselectDraw();
  if (S) { const sumClose = $('sumClose'); if (sumClose) sumClose.click(); closeStartModal(); }
  if (window.RTUI && window.RTUI.close) window.RTUI.close();
  const idlg = $('indDialog'); if (idlg) idlg.classList.remove('on');
  // Trade replaces analytics. One Escape closes the trade and the screen puts analytics back.
  if ($('tradeModal') && $('tradeModal').open) { const b = $('trClose'); if (b) b.click(); }
  else if ($('anaModal') && $('anaModal').open) { const b = $('anaClose'); if (b) b.click(); }
  if (!menuOpen && !popOpen && !dlg && !document.querySelector('dialog[open]')) {
    if (isMobileTicket()) { if (document.body.classList.contains('sheet-open')) toggleSheet(false); }
    else if (document.body.classList.contains('ticket-on')) closeTicket();
  }
  setTool('cursor');
}
function hitDrawingAt(cx, cy) {
  const svg = $('drawsvg'); if (!svg) return null;
  const el = document.elementFromPoint(cx, cy);
  const g = el && el.closest && el.closest('#drawsvg g[data-k]');
  if (!g) return null;
  return { k: g.dataset.k, i: +g.dataset.i };
}
function bindChartHotkeys() {
  const el = $('chart') || $('chartarea'); if (!el || el._hkPtr) return; el._hkPtr = 1;
  document.addEventListener('pointermove', trackPointer, { passive: true });
  document.addEventListener('keydown', ev => { lastMod.shift = ev.shiftKey; lastMod.ctrl = ev.ctrlKey || ev.metaKey; drawFlags.magnetTemp = lastMod.ctrl; }, true);
  document.addEventListener('keyup', ev => { lastMod.shift = ev.shiftKey; lastMod.ctrl = ev.ctrlKey || ev.metaKey; drawFlags.magnetTemp = lastMod.ctrl; }, true);
  el.addEventListener('pointerdown', ev => {
    trackPointer(ev);
    if (ev.button === 1) {
      ev.preventDefault();
      const hit = hitDrawingAt(ev.clientX, ev.clientY);
      const lv = ev.target.closest && ev.target.closest('[data-lv]');
      if (hit && lv && (ev.ctrlKey || ev.metaKey) && !drawFlags.lock) { hideFibLevel(hit.k, hit.i, lv.dataset.lv); return; }
      if (hit && !drawFlags.lock) { sel = hit; sels = [hit]; deleteSelected(); }
      return;
    }
    if (ev.shiftKey && ev.button === 0 && (tool === 'cursor' || tool === 'crosshair') && !ev.target.closest('#drawsvg g[data-k]')) {
      setTool('measure');
    }
  });
  el.addEventListener('wheel', ev => {
    if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); zoomChart(ev.deltaY > 0 ? -1 : 1); }
    else if (ev.shiftKey) { ev.preventDefault(); scrollBars(ev.deltaY > 0 ? 1 : -1); }
  }, { passive: false });
}

function bindHotkeys() {
  if (!window.HOTKEYS) return;
  bindChartHotkeys();
  HOTKEYS.bind({
    $, settings: () => settings, saveSettings, setTf, tfName,
    setTool, setPlaying, step, flatten: () => flatten('flatten'), rememberInterval,
    openTicket, closeTicket, toggleTicket, marketOrder, placePendingFromTicket,
    undoDraw, redoDraw, deleteSelected, deselectDraw,
    hasSelection: () => selectedAll().length > 0,
    finishPath, togglePaneMax,
    getChart: () => chart, getS: () => S, getInst: () => inst, lastPrice, yToPrice,
    applyLook, openSettings, openAnalytics,
    isLive: () => !!(S && S.live && !S.ended),
    isPlaying: () => !!(S && S.playing),
    closeOverlays, placeAtPointer, copySel, pasteClip, nudgeSel,
    scrollBars, zoomChart, pageBars, jumpHome, jumpEnd, resetChart,
    toggleHideDrawings, toggleInvert, toggleLog: () => window.TVUI && TVUI.toggleLog(),
    togglePct: () => window.TVUI && TVUI.togglePct(),
    openChartSettings,
    openIndicators: () => { if (window.TVUI) TVUI.openIndDialog(); else openIndPop(); },
    openSearch: ch => { if (window.TVUI) TVUI.onTypeSearch(ch || ''); else { const ss = $('symSearch'); if (ss) { ss.focus(); ss.value = ch || ''; } } },
    addWatch: () => window.TVUI && TVUI.addCurrentToWatch && TVUI.addCurrentToWatch(),
    cycleWatch: d => window.TVUI && TVUI.cycleWatch && TVUI.cycleWatch(d),
    watchlistFocused: () => window.TVUI && TVUI.watchlistFocused && TVUI.watchlistFocused(),
    cyclePane: d => window.TVLAY && TVLAY.cycle && TVLAY.cycle(d),
    layoutMode: () => window.TVLAY && TVLAY.mode && TVLAY.mode(),
    openLayoutMenu: () => window.TVLAY && TVLAY.openLayoutMenu && TVLAY.openLayoutMenu(),
    snapshot: () => window.TVUI && TVUI.snapshot(),
    copyImage, fullscreen: () => window.TVUI && TVUI.fullscreen(),
    goToDate: () => { const el = $('gotoDate'); if (el) { el.focus(); el.showPicker && el.showPicker(); } },
    addAlertAtPointer, limitAtPointer, saveLayout: saveLayoutNow,
    toggleLayout: () => { if (window.TVLAY) TVLAY.setMode(TVLAY.mode() === '1' ? '2v' : '1'); },
    journalLast: () => openTrade(account.trades[account.trades.length - 1]),
    listSymbols: () => insts || [],
    pickSymbol: sym => window.TVUI && TVUI.pickSymbol && TVUI.pickSymbol(sym),
    toast,
  });
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  // Reload only when a new worker replaces one that was already in charge (a fresh deploy).
  // A first visit also fires controllerchange when the worker claims the page; reloading then
  // would flash the UI and break tests that measure the ticket before React hydrates.
  if (navigator.serviceWorker.controller) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
  }
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.update();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update(); });
  }).catch(() => {});
}
init().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="color:#f66;padding:20px">${esc(e.stack || e)}</pre>`); });
})();
