(() => {
'use strict';
const E = Engine, $ = id => document.getElementById(id);
const LS = { get(k, d) { try { const v = localStorage.getItem('rt.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('rt.' + k, JSON.stringify(v)); } catch (e) {} } };
const TZS = ['America/Chicago', 'America/New_York', 'America/Regina', 'Europe/London', 'UTC'];
const CHUNK = 7200, PREFETCH = 1800, HIST = 3000;
const MARKETS = { crypto: 'Crypto', forex: 'Forex', futures: 'Futures / Index' };
const TFNAME = { 60: '1m', 300: '5m', 900: '15m', 3600: '1h' };
const C = { up: '#2ebd85', dn: '#f6465d', acc: '#4c8dff', warn: '#f0b44c' };

let insts = [], inst = null, S = null;
const settings = Object.assign({ ts: 0, tz: 'America/Chicago', speed: 1, strict: false, tf: 60, sound: false, side: true, dock: true, tab: 'positions',
  ord: { type: 'market', sizeMode: 'size', size: 1, riskMode: 'pct', riskVal: 1, stopMode: 'price', sl: '', tp: '' } }, LS.get('settings', {}));
settings.ord = Object.assign({ type: 'market', sizeMode: 'size', size: 1, riskMode: 'pct', riskVal: 1, stopMode: 'price', sl: '', tp: '' }, settings.ord);
const account = new E.Account(LS.get('account', null));
let chart, series, markersApi, loop = null, tool = 'cursor', draw = { h: [], tl: [] }, trendStart = null, mouse = null, drag = null, aggTimes = [];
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
const sharedSettings = o => ({ tz: o.tz, speed: o.speed, strict: o.strict, tf: o.tf, ord: o.ord, tzPinned: LS.get('tzPinned', false) });
const sharedAccount = a => ({ epoch: a.epoch, startBalance: a.startBalance, pos: a.pos, pending: a.pending, nextOrderId: a.nextOrderId, n: a.trades.length });
const sharedPlain = r => { const c = Object.assign({}, r); delete c.ts; return c; };
let cloud = { touch() {}, syncNow: async () => false, flush() {}, enabled: false };
const touchSync = () => cloud.touch();
const saveSettings = () => { stamp('settings', settings, sharedSettings); LS.set('settings', settings); touchSync(); };
const saveAccount = () => { stamp('account', account, sharedAccount); LS.set('account', account.toJSON()); touchSync(); };

// ---------------- helpers ----------------
// Static data layer: docs/data/index.json + docs/data/<SYM>/<YYYY-MM-DD>.json.gz (UTC days, rows [t,o,h,l,c,v])
const dayCache = new Map();
async function gunzipJSON(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0x1f && u8[1] === 0x8b) return JSON.parse(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  return JSON.parse(new TextDecoder().decode(buf));   // server already un-gzipped it
}
async function loadDay(i, day) {
  if (!i.days.includes(day)) return [];
  const key = i.sym + '|' + day;
  if (!dayCache.has(key)) {
    dayCache.set(key, (async () => {
      let lastErr;
      for (let k = 0; k < 3; k++) { try { const r = await fetch(`data/${i.file}/${day}.json.gz`); if (!r.ok) throw new Error('HTTP ' + r.status); return await gunzipJSON(await r.arrayBuffer()); } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 400 * (k + 1))); } }
      dayCache.delete(key); throw lastErr;
    })());
    if (dayCache.size > 40) dayCache.delete(dayCache.keys().next().value);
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
  const i = insts.find(x => x.sym === sym); let out = [];
  for (let d = Math.floor(before / 86400) * 86400, n = 0; n < 14 && out.length < limit; d -= 86400, n++) out = (await loadDay(i, dayStr(d))).filter(r => r[0] < before).concat(out);
  return out.slice(-limit);
}
const toBars = rows => rows.map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
const fmtTime = (t, o) => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: settings.tz, hourCycle: 'h23' }, o)).format(new Date(t * 1000));
const hhmm = t => fmtTime(t, { hour: '2-digit', minute: '2-digit' });
const full = t => fmtTime(t, { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dec = () => inst ? inst.dec : 2;
const money = (v, sign) => (v < 0 ? '-$' : (sign && v > 0 ? '+$' : '$')) + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const px = v => v == null || !isFinite(v) ? '-' : v.toFixed(dec());
const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const num = id => { const v = $(id).value.trim(); return v === '' ? null : Number(v); };
const rnd = v => Number(v.toFixed(dec()));
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const dur = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`; };
const icon = (n, s) => Icons.svg(n, s || 16);
const lastPrice = () => S ? (S.forming ? S.forming.c : (S.idx > 0 ? S.bars[S.idx - 1].c : S.last)) : null;
const nowT = () => S ? (S.bars[S.idx] ? S.bars[S.idx].t + S.tick : S.start) : 0;
const started = () => !!S && (S.idx > 0 || !!S.forming);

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
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, kind === 'error' ? 5200 : 4000);
  if (SND[kind] || kind === 'error') beep(SND[kind] || SND.loss);
}

// ---------------- chart ----------------
function initChart() {
  chart = LightweightCharts.createChart($('chart'), {
    autoSize: true,
    layout: { background: { color: '#080b12' }, textColor: '#8591a8', fontFamily: 'Inter, sans-serif', fontSize: 12 },
    grid: { vertLines: { color: '#111826' }, horzLines: { color: '#111826' } },
    rightPriceScale: { borderColor: '#1f2839', scaleMargins: { top: 0.1, bottom: 0.16 } },
    timeScale: { borderColor: '#1f2839', timeVisible: true, secondsVisible: false, rightOffset: 12, barSpacing: 9,
      tickMarkFormatter: (time, type) => type >= 3 ? hhmm(time) : fmtTime(time, { month: 'short', day: '2-digit' }) },
    localization: { timeFormatter: t => full(t) },
    crosshair: { mode: 0, vertLine: { color: '#4c5a7a', labelBackgroundColor: '#2a3550' }, horzLine: { color: '#4c5a7a', labelBackgroundColor: '#2a3550' } },
  });
  series = chart.addSeries(LightweightCharts.CandlestickSeries, { upColor: C.up, downColor: C.dn, borderVisible: false, wickUpColor: C.up, wickDownColor: C.dn });
  markersApi = LightweightCharts.createSeriesMarkers(series, []);
  // keep position / order / h-line prices inside the visible price range so their tags are always reachable
  series.applyOptions({ autoscaleInfoProvider: orig => {
    const r = orig(); if (!r || !S) return r;
    const ps = descriptors().map(d => d.price).filter(v => v != null && isFinite(v));
    if (!ps.length) return r;
    return { priceRange: { minValue: Math.min(r.priceRange.minValue, ...ps), maxValue: Math.max(r.priceRange.maxValue, ...ps) }, margins: r.margins };
  } });
  chart.subscribeClick(onChartClick);
  chart.subscribeCrosshairMove(p => { mouse = p.point || null; });
  $('chart').addEventListener('contextmenu', onContext);
  let lp = null;   // long-press (touch) opens the same menu as right-click
  $('chart').addEventListener('touchstart', e => { if (e.touches.length !== 1) return clearTimeout(lp); const t = e.touches[0], x0 = t.clientX, y0 = t.clientY;
    lp = setTimeout(() => { onContext({ clientX: x0, clientY: y0, preventDefault() {} }); if (navigator.vibrate) navigator.vibrate(12); }, 550);
    $('chart')._lp = { x0, y0 }; }, { passive: true });
  $('chart').addEventListener('touchmove', e => { const t = e.touches[0], p = $('chart')._lp; if (p && Math.hypot(t.clientX - p.x0, t.clientY - p.y0) > 9) clearTimeout(lp); }, { passive: true });
  ['touchend', 'touchcancel'].forEach(n => $('chart').addEventListener(n, () => clearTimeout(lp), { passive: true }));
  requestAnimationFrame(frame);
}
function setChartData() {
  if (!S) { series.setData([]); return; }
  const all = S.hist.concat(S.bars.slice(0, S.idx));
  const agg = E.aggregate(all, settings.tf);
  aggTimes = agg.map(b => b.t);
  series.setData(agg.map(b => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c })));
  S.lastCandle = agg[agg.length - 1] || null;
  if (S.forming) pushForming();
  series.applyOptions({ priceFormat: { type: 'price', precision: dec(), minMove: Math.pow(10, -dec()) } });
  const n = aggTimes.length;
  chart.timeScale().setVisibleLogicalRange({ from: n - 110, to: n + 14 });
  updateMarkers();
}
function pushForming() {
  const c = E.formingCandle(S.bars.slice(Math.max(0, S.idx - 70), S.idx), S.forming, settings.tf);
  S.lastCandle = c;
  if (!aggTimes.length || c.t > aggTimes[aggTimes.length - 1]) aggTimes.push(c.t);
  series.update({ time: c.t, open: c.o, high: c.h, low: c.l, close: c.c });
}
function updateMarkers() {
  if (!S) { markersApi.setMarkers([]); return; }
  const tf = settings.tf, m = [], b = t => E.bucket(t, tf);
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

// time <-> logical index (for drawings that extend beyond the data)
function t2l(t) {
  const a = aggTimes, n = a.length; if (!n) return 0;
  if (t >= a[n - 1]) return n - 1 + (t - a[n - 1]) / settings.tf;
  if (t <= a[0]) return (t - a[0]) / settings.tf;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (a[mid] <= t) lo = mid; else hi = mid; }
  return lo + (t - a[lo]) / (a[lo + 1] - a[lo]);
}
function l2t(l) {
  const a = aggTimes, n = a.length; if (!n) return 0;
  if (l >= n - 1) return a[n - 1] + (l - (n - 1)) * settings.tf;
  if (l <= 0) return a[0] + l * settings.tf;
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
  draw.h.forEach((p, i) => out.push({ id: 'h' + i, price: p, c: C.warn, dashed: true, drag: true, close: true, html: `<span class="t">${px(p)}</span>` }));
  return out;
}
function layoutOverlay() {
  const ov = $('overlay'), rw = chart.priceScale('right').width();
  ov.style.right = ($('chartarea').clientWidth - $('chart').clientWidth + rw) + 'px'; $('drawsvg').style.right = ov.style.right;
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
  else if (id[0] === 'h') { draw.h.splice(+id.slice(1), 1); saveDraw(); }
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
      if (g.id === 'sl') account.setStops(g.price, account.pos.tp, mid);
      else if (g.id === 'tp') account.setStops(account.pos.sl, g.price, mid);
      else if (g.id[0] === 'o') account.movePending(+g.id.slice(1), g.price, mid);
      else if (g.id[0] === 'h') { draw.h[+g.id.slice(1)] = g.price; saveDraw(); }
      saveAccount(); renderDock();
    } catch (err) { toast('error', 'Cannot move that line', err.message); }
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
}

// drawings (trend lines in SVG)
function saveDraw() {
  const d = Object.assign({ sym: S && S.id, ts: (LS.get('draw', null) || {}).ts || 0 }, draw);
  stamp('draw', d, sharedPlain); LS.set('draw', d); touchSync();
}
function layoutSvg() {
  const svg = $('drawsvg'); let h = '';
  const L = (x1, y1, x2, y2, extra) => `<line class="hit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${extra || ''}/><line class="vis" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${extra && extra.includes('opacity') ? '' : ''}/>`;
  const ts = chart.timeScale();
  draw.tl.forEach((l, i) => {
    const x1 = ts.logicalToCoordinate(t2l(l.t1)), x2 = ts.logicalToCoordinate(t2l(l.t2)), y1 = priceToY(l.p1), y2 = priceToY(l.p2);
    if ([x1, x2, y1, y2].some(v => v == null)) return;
    h += `<g data-i="${i}">${L(x1, y1, x2, y2)}</g>`;
  });
  if (trendStart && mouse) {
    const x1 = ts.logicalToCoordinate(t2l(trendStart.t)), y1 = priceToY(trendStart.price);
    if (x1 != null && y1 != null) h += `<line class="vis" style="opacity:.6;stroke-dasharray:5 4" x1="${x1}" y1="${y1}" x2="${mouse.x}" y2="${mouse.y}"/>`;
  }
  if (svg._h !== h) { svg.innerHTML = h; svg._h = h; svg.querySelectorAll('g').forEach(g => g.addEventListener('click', () => { draw.tl.splice(+g.dataset.i, 1); saveDraw(); setTool('cursor'); })); }
}
function frame() { try { if (chart) { layoutOverlay(); layoutSvg(); } } catch (e) { console.error(e); } requestAnimationFrame(frame); }

function setTool(t) {
  tool = t; trendStart = null;
  document.querySelectorAll('#tools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  $('chartarea').className = 'tool-' + t;
}
function onChartClick(p) {
  if (!S || !p.point) return;
  const price = yToPrice(p.point.y); if (price == null) return;
  if (tool === 'hline') { draw.h.push(rnd(price)); saveDraw(); setTool('cursor'); }
  else if (tool === 'trend') {
    const pt = { t: Math.round(l2t(p.logical != null ? p.logical : t2l(p.time))), price: rnd(price) };
    if (!trendStart) trendStart = pt; else { draw.tl.push({ t1: trendStart.t, p1: trendStart.price, t2: pt.t, p2: pt.price }); saveDraw(); setTool('cursor'); }
  }
}

// context menu: right click chart => limit / stop orders at that price
function onContext(e) {
  e.preventDefault(); if (!S || !started()) return;
  const rect = $('chart').getBoundingClientRect(), price = yToPrice(e.clientY - rect.top); if (price == null) return;
  const pr = rnd(price), mid = lastPrice(), above = pr > mid;
  const items = above
    ? [['Sell limit', 'limit', 'short', C.dn], ['Buy stop', 'stop', 'long', C.up]]
    : [['Buy limit', 'limit', 'long', C.up], ['Sell stop', 'stop', 'short', C.dn]];
  const m = $('ctxmenu');
  m.innerHTML = `<div class="mi hd">${px(pr)}</div>` + items.map((it, i) => `<button class="mi" data-i="${i}"><span class="d" style="background:${it[3]}"></span>${it[0]} @ ${px(pr)}</button>`).join('') +
    `<button class="mi" data-i="h"><span class="d" style="background:${C.warn}"></span>Horizontal line @ ${px(pr)}</button>`;
  m.hidden = false; m.style.left = Math.min(e.clientX, innerWidth - 230) + 'px'; m.style.top = Math.min(e.clientY, innerHeight - 160) + 'px';
  m.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return; m.hidden = true;
    if (b.dataset.i === 'h') { draw.h.push(pr); saveDraw(); return; }
    const it = items[+b.dataset.i]; placePendingFromTicket(it[2], it[1], pr);
  };
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('#ctxmenu')) $('ctxmenu').hidden = true; if (!e.target.closest('#pop') && !e.target.closest('#instBtn') && !e.target.closest('#helpBtn')) closePop(); });

// ---------------- session ----------------
const getPlayed = () => LS.get('played', []);
const getNotes = () => { const n = LS.get('notes', {}); for (const k of Object.keys(n)) if (typeof n[k] === 'string') n[k] = { text: n[k], ts: 1 }; return n; };
function markPlayed(key) { const p = getPlayed(); if (!p.includes(key)) { p.push(key); LS.set('played', p); touchSync(); } }
const dayOf = t => new Date(t * 1000).toISOString().slice(0, 10);
function startRule(i, dayStr) {
  const [y, m, d] = dayStr.split('-').map(Number), o = i.open.type;
  if (o === 'us') return { start: E.zonedToUnix(y, m, d, 8, 30, 'America/Chicago'), len: 6.5 * 3600, tz: 'America/Chicago', label: 'US open 8:30 CT' };
  if (o === 'fx') return Math.random() < 0.5
    ? { start: E.zonedToUnix(y, m, d, 8, 0, 'Europe/London'), len: 7 * 3600, tz: 'Europe/London', label: 'London open' }
    : { start: E.zonedToUnix(y, m, d, 8, 0, 'America/New_York'), len: 6 * 3600, tz: 'America/New_York', label: 'New York open' };
  return { start: E.zonedToUnix(y, m, d, Math.floor(Math.random() * 24), 0, 'UTC'), len: 6 * 3600, tz: 'UTC', label: 'Random hour' };
}
async function pickSession(market, sym, depth) {
  const pool = insts.filter(i => i.days.length > 3 && (market === 'any' || i.market === market) && (!sym || i.sym === sym));
  if (!pool.length) throw new Error('No cached data for that choice. Run: python3 fetch.py');
  const played = getPlayed();
  for (let attempt = 0; attempt < 80; attempt++) {
    const i = pool[Math.floor(Math.random() * pool.length)], day = i.days[Math.floor(Math.random() * i.days.length)], r = startRule(i, day);
    const wd = E.localWeekday(r.start, r.tz); if (wd === 0 || wd === 6) continue;
    if (!i.days.includes(dayOf(r.start)) || !i.days.includes(dayOf(r.start + r.len))) continue;
    const key = i.sym + '|' + (i.open.type === 'random' ? r.start : day); if (played.includes(key)) continue;
    const hist = toBars(await rowsBefore(i.sym, r.start, HIST));
    const bars = toBars(await rowsFrom(i.sym, r.start, r.start + CHUNK));
    if (hist.length < 300 || bars.length < CHUNK / 60 * 0.8) continue;
    return { inst: i, rule: r, key, hist, bars };
  }
  if (played.length && !depth) { LS.set('played', []); return pickSession(market, sym, 1); }
  throw new Error('Could not find a usable session.');
}
async function startSession(market, sym, balance) {
  const btn = $('startGo'); btn.disabled = true; btn.lastChild.textContent = ' Picking a session…';
  try {
    if (S) endSessionFlatten(); else if (account.pos) { account.flatten(account.pos.entry, account.pos.entryTime, 'session end'); }
    const p = await pickSession(market, sym);
    if (balance != null && Math.abs(balance - account.balance) > 0.005) { const ctx = [account.inst, account.sessionId]; Object.assign(account, new E.Account({ startBalance: balance, epoch: Date.now(), ts: Date.now() }), { inst: ctx[0], sessionId: ctx[1] }); }
    account.pending = []; saveAccount();
    markPlayed(p.key); inst = p.inst;
    S = { sym: inst.sym, id: inst.sym + '-' + p.rule.start, key: p.key, start: p.rule.start, planEnd: p.rule.start + p.rule.len, label: p.rule.label, hist: p.hist, bars: p.bars,
      loadedTo: p.rule.start + CHUNK, idx: 0, tick: 0, forming: null, path: null, last: p.hist.length ? p.hist[p.hist.length - 1].c : null, ended: false,
      startBalance: account.balance, eq: [[p.rule.start, account.balance]], playing: false, acc: 0 };
    if (!LS.get('tzPinned', false) && TZS.includes(p.rule.tz)) { settings.tz = p.rule.tz; $('tz').value = p.rule.tz; }
    account.setContext(inst, S.id);
    draw = { h: [], tl: [] }; saveDraw();
    $('startModal').hidden = true; $('sumModal').hidden = true;
    resetTicketForInst(); saveSession(); saveSettings(); setChartData(); setPlaying(false); refresh(); renderDock();
    toast('info', `${inst.name}`, `${p.rule.label}. Press Space to start.`);
  } catch (e) { toast('error', 'Could not start session', e.message); }
  btn.disabled = false; btn.lastChild.textContent = ' Start session';
}
async function maybeLoadMore() {
  if (!S || S.loading) return; if (S.bars.length - S.idx > PREFETCH / 60) return;
  S.loading = true;
  try { const more = toBars(await rowsFrom(S.sym, S.loadedTo, S.loadedTo + CHUNK)); S.loadedTo += CHUNK; if (more.length) S.bars = S.bars.concat(more); else S.exhausted = true; } catch (e) {}
  S.loading = false;
}
function saveSession() {
  if (!S) return;
  const rec = { sym: S.sym, id: S.id, key: S.key, start: S.start, planEnd: S.planEnd, label: S.label, idx: S.idx, ended: S.ended, startBalance: S.startBalance, ts: (LS.get('session', null) || {}).ts || 0 };
  stamp('session', rec, sharedPlain);
  LS.set('session', rec); LS.set('eq', { sid: S.id, pts: S.eq.slice(-700) });
  saveDraw(); touchSync();
}
async function restoreSession() {
  const s = LS.get('session', null); if (!s) return false;
  inst = insts.find(i => i.sym === s.sym); if (!inst) return false;
  try {
    const hist = toBars(await rowsBefore(s.sym, s.start, HIST));
    const to = s.start + Math.max(CHUNK, Math.ceil((s.idx * 60 + 1800) / CHUNK) * CHUNK);
    const bars = toBars(await rowsFrom(s.sym, s.start, to));
    const eq = LS.get('eq', null);
    S = Object.assign({ hist, bars, loadedTo: to, forming: null, path: null, tick: 0, acc: 0, playing: false, last: hist.length ? hist[hist.length - 1].c : null }, s,
      { eq: eq && eq.sid === s.id && eq.pts && eq.pts.length ? eq.pts : [[s.start, s.startBalance]] });
    account.setContext(inst, S.id);
    const d = LS.get('draw', null); draw = d && d.sym === S.id ? { h: d.h || [], tl: d.tl || [] } : { h: [], tl: [] };
    setChartData(); resetTicketForInst(true);
    return true;
  } catch (e) { S = null; return false; }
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
  if (S) S.playing = on;
  $('play').classList.toggle('playing', on); $('play').innerHTML = icon(on ? 'pause' : 'play', 18);
  if (on) { S.lastWall = performance.now(); if (!loop) loop = setInterval(tickLoop, 100); if (settings.sound && !actx) beep([[1, 0.01]]); }
  else if (loop) { clearInterval(loop); loop = null; saveSession(); }
  refresh();
}
function tickLoop() {
  if (!S || !S.playing) return;
  const now = performance.now(), dt = Math.min(now - S.lastWall, 5000); S.lastWall = now;
  S.acc += dt * (settings.strict ? 1 : settings.speed) / 1000;
  let n = Math.floor(S.acc); S.acc -= n;
  while (n-- > 0) { if (!step()) { S.acc = 0; break; } }
  maybeLoadMore(); refresh();
  if (now - (S.lastSave || 0) > 10000) { S.lastSave = now; saveSession(); }
}
function skip(mins) {
  if (!S || settings.strict) return;
  let n = mins * 60; while (n-- > 0) if (!step()) break;
  maybeLoadMore(); setChartData(); refresh(); saveSession();
}
function stepBar() { // finish the current minute
  if (!S || settings.strict) return;
  let n = S.tick === 0 ? 60 : 60 - S.tick; while (n-- > 0) if (!step()) break;
  setChartData(); refresh();
}

// ---------------- order ticket ----------------
function ordState() {
  const o = settings.ord;
  o.size = num('size') ?? 0; o.riskVal = num('riskVal') ?? 0; o.sl = $('sl').value; o.tp = $('tp').value; return o;
}
function modeFor(o) { return o.sizeMode === 'risk' && o.stopMode === 'usd' ? 'pts' : o.stopMode; }
// returns {size, r, error}
function ticket(side, entry) {
  const o = ordState(), mode = modeFor(o), slv = o.sl === '' ? null : Number(o.sl), tpv = o.tp === '' ? null : Number(o.tp);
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
function marketOrder(side) {
  if (!S) return;
  if (!started()) return toast('warn', 'Press Play first', 'Prices only exist once the clock is running.');
  const mid = lastPrice(), entry = rnd(side === 'long' ? account.ask(mid) : account.bid(mid));
  const t = ticket(side, entry); if (t.error) return toast('error', 'Order not sent', t.error);
  try {
    const ev = account.order(side, t.size, entry, nowT(), { sl: t.r.sl, tp: t.r.tp });
    for (const e of ev) if (e.type === 'open' || e.type === 'add') toast('info', `${side === 'long' ? 'Bought' : 'Sold'} ${t.size} @ ${px(entry)}`, t.r.sl != null || t.r.tp != null ? `SL ${px(t.r.sl)} · TP ${px(t.r.tp)}` : '');
    onEvents(ev.filter(e => e.type === 'close'), true); afterTrade();
  } catch (err) { toast('error', 'Order rejected', err.message); }
}
function placePendingFromTicket(side, type, price) {
  if (!S || !started()) return toast('warn', 'Press Play first');
  const t = ticket(side, price); if (t.error) return toast('error', 'Order not placed', t.error);
  try { account.placePending(type, side, t.size, price, lastPrice(), nowT(), { sl: t.r.sl, tp: t.r.tp }); saveAccount(); renderDock(); toast('info', `${side === 'long' ? 'Buy' : 'Sell'} ${type} placed`, `${t.size} @ ${px(price)}`); }
  catch (err) { toast('error', 'Order rejected', err.message); }
}
function ticketOrder(side) {
  const o = settings.ord;
  if (o.type === 'market') return marketOrder(side);
  const p = num('limitPrice'); if (p == null) return toast('error', 'Enter an order price');
  placePendingFromTicket(side, o.type, p);
}
function flatten(reason) {
  if (!S || !account.pos) return;
  const ev = account.flatten(rnd(account.exitPrice(lastPrice())), nowT(), reason); onEvents(ev, true); afterTrade();
}
function closeHalf() {
  const p = account.pos; if (!p) return; const q = E.roundStep(p.size / 2, inst.step); if (!(q > 0) || q >= p.size) return flatten('flatten');
  const ev = account.order(p.side === 'long' ? 'short' : 'long', q, rnd(account.exitPrice(lastPrice())), nowT()); onEvents(ev.filter(e => e.type === 'close'), true); afterTrade();
}
function endSessionFlatten() { if (account.pos && S) account.flatten(rnd(account.exitPrice(lastPrice())), nowT(), 'session end'); saveAccount(); }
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
  $('presets').innerHTML = inst.presets.map(v => `<button data-v="${v}">${v}</button>`).join('');
  if (!keep) o.size = inst.market === 'futures' ? inst.presets[0] : inst.presets[1];
  $('size').value = o.size; $('riskVal').value = o.riskVal; $('sl').value = ''; $('tp').value = ''; o.sl = o.tp = '';
  $('unitLbl').textContent = inst.name; $('sizeUnit').textContent = '(' + inst.unit + ')'; $('ptsBtn').textContent = inst.pipLabel === 'pips' ? 'Pips' : 'Pts';
  $('limitPrice').step = Math.pow(10, -inst.dec); const lp = lastPrice(); if (lp != null) $('limitPrice').value = lp.toFixed(dec());
  syncTicketUI();
}
function syncTicketUI() {
  const o = settings.ord;
  document.querySelectorAll('#ordType [data-ot]').forEach(b => b.classList.toggle('on', b.dataset.ot === o.type));
  document.querySelectorAll('#sizeMode [data-sm]').forEach(b => b.classList.toggle('on', b.dataset.sm === o.sizeMode));
  document.querySelectorAll('#riskMode [data-rm]').forEach(b => b.classList.toggle('on', b.dataset.rm === o.riskMode));
  if (o.sizeMode === 'risk' && o.stopMode === 'usd') o.stopMode = 'pts';
  document.querySelectorAll('#stopMode [data-st]').forEach(b => { b.classList.toggle('on', b.dataset.st === o.stopMode); if (b.dataset.st === 'usd') b.disabled = o.sizeMode === 'risk'; });
  $('sizeBox').hidden = o.sizeMode === 'risk'; $('riskBox').hidden = o.sizeMode !== 'risk'; $('priceField').hidden = o.type === 'market';
  const ph = { price: 'price', pts: inst ? inst.pipLabel : 'pts', usd: '$' }[o.stopMode]; $('sl').placeholder = ph; $('tp').placeholder = ph;
  const lab = o.type === 'market' ? ['SELL', 'BUY'] : o.type === 'limit' ? ['SELL LIMIT', 'BUY LIMIT'] : ['SELL STOP', 'BUY STOP'];
  document.querySelector('#sell .lbl').textContent = lab[0]; document.querySelector('#buy .lbl').textContent = lab[1];
  document.querySelector('#mSell .lbl').textContent = lab[0]; document.querySelector('#mBuy .lbl').textContent = lab[1];
  document.querySelectorAll('#presets button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === Number($('size').value)));
  saveSettings(); updateTicketInfo();
}
function updateTicketInfo() {
  if (!inst || !S) { $('rr').innerHTML = 'Start a session to trade.'; return; }
  const o = ordState(), ref = o.type === 'market' ? (lastPrice() || 0) : (num('limitPrice') || lastPrice() || 0);
  const t = ticket('long', ref), r = t.r || {};
  if (o.sizeMode === 'risk') {
    const riskUsd = o.riskMode === 'pct' ? account.balance * o.riskVal / 100 : o.riskVal;
    $('riskHint').innerHTML = t.error ? `<span class="muted">${esc(t.error)}</span>` : `Risking <b>${money(riskUsd)}</b> → size <b>${t.size}</b> ${esc(inst.unit.split(' ')[0])}`;
  }
  if (r.riskUsd == null && r.rewardUsd == null) { $('rr').innerHTML = 'Set SL / TP to see risk and R:R'; return; }
  $('rr').innerHTML = `Risk <b class="neg">${r.riskUsd != null ? money(r.riskUsd) : '-'}</b> · Reward <b class="pos">${r.rewardUsd != null ? money(r.rewardUsd) : '-'}</b>` +
    (r.rr ? ` · R:R <b>${r.rr.toFixed(2)}</b>` : '') + (r.slDist ? `<br>SL distance <b>${(r.slDist / inst.pip).toFixed(inst.pip < 0.01 ? 1 : 2).replace(/\.?0+$/, '')}</b> ${inst.pipLabel}` : '');
}

// ---------------- rendering ----------------
function sessionPnl() { return S ? account.equity(lastPrice() ?? 0) - S.startBalance : 0; }
function refresh() {
  const have = !!S, p = have ? lastPrice() : null, u = p != null ? account.unrealized(p) : 0, eq = p != null ? account.equity(p) : account.balance;
  const set = (id, v, c) => { const el = $(id); el.textContent = v; if (c !== undefined) el.className = c; };
  set('tbBalance', money(account.balance)); set('tbEquity', money(eq)); set('tbPnl', money(u, true), cls(u));
  set('sEquity', money(eq)); set('sBalance', money(account.balance)); set('sPnl', money(u, true), cls(u)); const sp = sessionPnl(); set('sSess', money(sp, true), cls(sp));
  $('clock').textContent = have ? fmtTime(nowT(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--:--';
  $('clockDate').textContent = have ? `${fmtTime(nowT(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · ${S.label}` : 'no session';
  $('instSym').textContent = inst ? (inst.short || inst.sym) : 'Select market'; $('instSub').textContent = inst ? MARKETS[inst.market] : '';
  if (have && p != null) {
    const mid = p, bid = account.bid(mid), ask = account.ask(mid);
    $('bidPx').textContent = px(bid); $('askPx').textContent = px(ask); $('mBid').textContent = px(bid); $('mAsk').textContent = px(ask);
    const spr = inst.spread && account.spreadOn ? (inst.spread / inst.pip) : 0; $('sprd').textContent = spr ? (spr < 10 ? spr.toFixed(1) : Math.round(spr)) + (inst.pipLabel === 'pips' ? 'p' : '') : '0';
  }
  document.querySelectorAll('#tfs button').forEach(b => b.classList.toggle('on', +b.dataset.tf === settings.tf));
  const strict = settings.strict;
  document.querySelectorAll('#speeds button').forEach(b => { b.disabled = strict; b.classList.toggle('on', (strict ? 1 : settings.speed) === +b.dataset.sp); });
  document.querySelectorAll('#skips button').forEach(b => b.disabled = strict || !have); $('stepBtn').disabled = strict || !have;
  $('strictBtn').classList.toggle('on', strict); $('strictBtn').innerHTML = icon(strict ? 'lock' : 'lock-open', 14) + ' Strict';
  $('waiting').hidden = !have || started();
  if (have) { const total = S.planEnd - S.start, el = Math.max(0, nowT() - S.start); $('progBar').style.width = Math.min(100, el / total * 100) + '%'; $('progText').textContent = `${dur(el)} / ${dur(total)}`; }
  document.body.classList.toggle('side-off', !settings.side); document.body.classList.toggle('dock-off', !settings.dock);
  $('soundBtn').innerHTML = icon(settings.sound ? 'volume-2' : 'volume-x'); $('soundBtn').classList.toggle('on', settings.sound);
  $('sideBtn').innerHTML = icon(settings.side ? 'panel-right-close' : 'panel-right-open');
  const pp = account.pos; $('mFlat').hidden = !pp; $('mFlat').textContent = pp ? `Close ${money(u, true)}` : '';
  $('mSheetLbl').textContent = (settings.ord.sizeMode === 'risk' ? settings.ord.riskVal + (settings.ord.riskMode === 'pct' ? '%' : '$') + ' risk' : 'Size ' + (num('size') ?? '')) ;
  updateLegend(); updateLive(); updateTicketInfo();
}
function updateLegend() {
  const c = S && S.lastCandle; if (!c) { $('legend').innerHTML = ''; return; }
  const up = c.c >= c.o, col = up ? C.up : C.dn, chg = c.o ? (c.c - c.o) / c.o * 100 : 0;
  const h = `<b>${esc(inst.name)}</b><span class="muted">${TFNAME[settings.tf]}</span><span style="color:${col}"><span class="k">O</span>${px(c.o)} <span class="k">H</span>${px(c.h)} <span class="k">L</span>${px(c.l)} <span class="k">C</span>${px(c.c)} ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span>`;
  if ($('legend')._h !== h) { $('legend').innerHTML = h; $('legend')._h = h; }
}

// dock
let posSig = '';
function setTab(t) { settings.tab = t; saveSettings(); document.querySelectorAll('#dockTabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); posSig = ''; renderDock(); }
function renderDock() {
  $('cntPos').textContent = account.pos ? 1 : 0; $('cntOrd').textContent = account.pending.length; $('cntHist').textContent = account.trades.length;
  const b = $('dockBody'), t = settings.tab, mid = S ? lastPrice() : null;
  if (t === 'positions') {
    const p = account.pos;
    b.innerHTML = !p ? '<div class="empty">No open position. Use the order ticket (B / S).</div>' :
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
      `<table><thead><tr><th>Type</th><th>Side</th><th>Size</th><th>Price</th><th>Distance</th><th>SL</th><th>TP</th><th></th></tr></thead><tbody>${o.map(x => `<tr><td>${x.type.toUpperCase()}</td><td><span class="badge ${x.side === 'long' ? 'buy' : 'sell'}">${x.side === 'long' ? 'BUY' : 'SELL'}</span></td><td>${x.size}</td><td>${px(x.price)}</td><td>${mid != null ? px(Math.abs(x.price - mid)) : '-'}</td><td>${px(x.sl)}</td><td>${px(x.tp)}</td><td><button class="rowbtn" data-cancel="${x.id}">Cancel</button></td></tr>`).join('')}</tbody></table>`;
    b.querySelectorAll('[data-cancel]').forEach(x => x.onclick = () => { account.cancelPending(+x.dataset.cancel); saveAccount(); renderDock(); });
  } else if (t === 'history') {
    const tr = account.trades.slice().reverse();
    b.innerHTML = !tr.length ? '<div class="empty">No closed trades yet.</div>' :
      `<table><thead><tr><th>#</th><th>Symbol</th><th>Side</th><th>Size</th><th>Entry</th><th>Exit</th><th>Entry time</th><th>Exit time</th><th>Held</th><th>P&amp;L</th><th>R</th><th>Reason</th></tr></thead><tbody>${tr.map(x => {
        const dd = insts.find(i => i.sym === x.sym) || inst, f = v => v.toFixed(dd ? dd.dec : 2);
        return `<tr><td>${x.id}</td><td>${esc((dd && dd.short) || x.sym)}</td><td><span class="badge ${x.side}">${x.side.toUpperCase()}</span></td><td>${x.size}</td><td>${f(x.entry)}</td><td>${f(x.exit)}</td><td>${full(x.entryTime)}</td><td>${full(x.exitTime)}</td><td>${dur(x.exitTime - x.entryTime)}</td><td class="${cls(x.pnl)}">${money(x.pnl, true)}</td><td>${x.r == null ? '-' : x.r.toFixed(2)}</td><td>${x.reason}</td></tr>`; }).join('')}</tbody></table>`;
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

// ---------------- modals / popovers ----------------
function equitySVG(pts, base, w, h) {
  if (pts.length < 2) return `<div class="empty" style="height:${h}px">Not enough data</div>`;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]).concat([base]), x0 = Math.min(...xs), x1 = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo || 1) * 0.12;
  const X = t => 6 + (t - x0) / (x1 - x0 || 1) * (w - 12), Y = v => 8 + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (h - 16);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' '), last = pts[pts.length - 1][1], col = last >= base ? C.up : C.dn;
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none"><defs><linearGradient id="eqg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" x2="${w}" y1="${Y(base)}" y2="${Y(base)}" stroke="#3a4766" stroke-dasharray="4 4"/><path d="${d} L${X(x1)} ${h} L${X(x0)} ${h} Z" fill="url(#eqg)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function showSummary(auto) {
  if (!S) return;
  const ts = account.trades.filter(t => t.sessionId === S.id), eq = S.eq.concat([[nowT(), Math.round(account.equity(lastPrice()) * 100) / 100]]);
  const s = E.Account.summary(ts, eq), pnl = sessionPnl(), k = (l, v, c) => `<div class="kpi"><span>${l}</span><b class="${c || ''}">${v}</b></div>`;
  $('sumTitle').textContent = auto ? 'Session complete' : 'Session summary';
  $('sumSub').textContent = `${inst.name} · ${fmtTime(S.start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${S.label}`;
  $('sumBody').innerHTML = `<div class="sum-eq"><h4><span>Equity curve</span><span class="big-pnl ${cls(pnl)}" id="sumPnl">${money(pnl, true)}</span></h4>${equitySVG(eq, S.startBalance, 700, 170)}</div>
    <div class="sum-grid">${k('Trades', s.trades)}${k('Win rate', (s.winRate * 100).toFixed(0) + '%')}${k('Avg R', s.avgR == null ? '-' : s.avgR.toFixed(2))}${k('Total R', s.totalR == null ? '-' : s.totalR.toFixed(2))}
    ${k('Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞')}${k('Max drawdown', money(s.maxDD) + (s.maxDDPct ? ` (${(s.maxDDPct * 100).toFixed(1)}%)` : ''), s.maxDD ? 'neg' : '')}${k('Best trade', money(s.best, true), 'pos')}${k('Worst trade', money(s.worst, true), 'neg')}</div>
    ${account.pos ? '<p class="muted">You still have an open position (marked to market in equity).</p>' : ''}`;
  $('sumModal').hidden = false;
}
function openStartModal() {
  const m = $('startModal');
  for (const mk of Object.keys(MARKETS)) { const l = insts.filter(i => i.market === mk && i.days.length); $(`cnt-${mk}`).textContent = `${l.length} instruments · ~${l.length ? Math.max(...l.map(i => i.days.length)) : 0} days`; }
  $('playedCount').textContent = getPlayed().length; $('startBal').value = Math.round(account.balance * 100) / 100;
  $('balHint').textContent = 'Change it to reset your account and trade history.';
  $('startClose').hidden = !S; $('resumeBtn').hidden = !S;
  $('startNote').textContent = 'Starts: futures/index 8:30 CT · forex London/NY open · crypto random hour';
  renderPick(); m.hidden = false;
}
function renderPick() {
  document.querySelectorAll('#marketCards .mcard').forEach(c => c.classList.toggle('on', c.dataset.m === pick.market));
  const list = insts.filter(i => i.days.length && (pick.market === 'any' || i.market === pick.market));
  $('instChips').innerHTML = `<button data-s="" class="${pick.sym ? '' : 'on'}">Any</button>` + list.map(i => `<button data-s="${i.sym}" class="${pick.sym === i.sym ? 'on' : ''}">${esc(i.short || i.sym)}</button>`).join('');
  $('instChips').style.display = pick.market === 'any' ? 'none' : ''; $('instLabel').style.display = $('instChips').style.display;
}
function startFromModal() {
  const bal = Number($('startBal').value); let balance = null;
  if (bal > 0 && Math.abs(bal - account.balance) > 0.005) { if (account.trades.length && !confirm('Changing the starting balance resets your account and trade history. Continue?')) return; balance = bal; }
  startSession(pick.market, pick.sym, balance);
}
function confirmNew(market, sym) {
  if (S && !S.ended && started() && (account.pos || account.trades.some(t => t.sessionId === S.id)) && !confirm('Start a new session? Any open position will be closed at market.')) return;
  startSession(market, sym, null);
}
let popKind = null;
function closePop() { $('pop').hidden = true; popKind = null; }
function openInstPop() {
  if (popKind === 'inst') return closePop();
  const pop = $('pop'); popKind = 'inst'; pop.className = 'inst'; let mk = 'all', q = '';
  const render = () => {
    const list = insts.filter(i => i.days.length && (mk === 'all' || i.market === mk) && (i.name + i.sym + (i.short || '')).toLowerCase().includes(q));
    pop.querySelector('.ilist').innerHTML = list.map(i => `<button class="irow" data-s="${i.sym}"><b>${esc(i.short || i.sym)}</b><span>${esc(i.name)}</span><em>${MARKETS[i.market]}</em></button>`).join('') || '<div class="empty">No match</div>';
    pop.querySelectorAll('.mtabs button').forEach(b => b.classList.toggle('on', b.dataset.k === mk));
  };
  pop.innerHTML = `<div class="search"><i data-icon="search" data-size="15"></i><input placeholder="Search instruments" id="instQ"></div><div class="mtabs"><button data-k="all">All</button><button data-k="crypto">Crypto</button><button data-k="forex">Forex</button><button data-k="futures">Futures</button></div><div class="ilist"></div>`;
  Icons.hydrate(pop); const r = $('instBtn').getBoundingClientRect(); pop.style.left = r.left + 'px'; pop.style.top = r.bottom + 6 + 'px'; pop.hidden = false;
  pop.querySelectorAll('.mtabs button').forEach(b => b.onclick = () => { mk = b.dataset.k; render(); });
  $('instQ').oninput = e => { q = e.target.value.toLowerCase(); render(); }; $('instQ').focus();
  pop.querySelector('.ilist').onclick = e => { const b = e.target.closest('.irow'); if (!b) return; closePop(); confirmNew('any', b.dataset.s); };
  render();
}
function openHelp() {
  if (popKind === 'help') return closePop();
  const pop = $('pop'); popKind = 'help'; pop.className = 'help';
  const row = (k, d) => `<div class="krow"><span>${d}</span><span>${k.map(x => `<kbd>${x}</kbd>`).join(' ')}</span></div>`;
  pop.innerHTML = `<h4>Keyboard shortcuts</h4>${row(['Space'], 'Play / pause')}${row(['B'], 'Buy at market')}${row(['S'], 'Sell at market')}${row(['F'], 'Flatten position')}${row(['→'], 'Next bar (not in strict)')}${row(['1', '2', '3', '4'], 'Timeframe 1m / 5m / 15m / 1h')}${row(['?'], 'This help')}${row(['Esc'], 'Close menus')}
    <p class="muted" style="margin:10px 0 0;font-size:12px">Drag the SL / TP / order tags on the chart to modify them. Right-click the chart for limit and stop orders.</p>`;
  const r = $('helpBtn').getBoundingClientRect(); pop.style.left = Math.min(r.left - 250, innerWidth - 360) + 'px'; pop.style.top = r.bottom + 6 + 'px'; pop.hidden = false;
}

// ---------------- mobile ----------------
const mq = window.matchMedia('(max-width: 760px), (max-height: 500px)');
function applyMobile() {
  const m = mq.matches; document.body.classList.toggle('mobile', m); document.body.classList.toggle('land', m && innerWidth > innerHeight);
  if (!m) document.body.classList.remove('sheet-open');
}
function toggleSheet(on) { document.body.classList.toggle('sheet-open', on === undefined ? !document.body.classList.contains('sheet-open') : on); }

// ---------------- cloud sync: collect / apply / status ----------------
function collectSnapshot() {
  return {
    account: { epoch: account.epoch, startBalance: account.startBalance, pos: account.pos, pending: account.pending, nextOrderId: account.nextOrderId, ts: account.ts || 0 },
    trades: account.trades,
    settings: Object.assign(sharedSettings(settings), { ts: settings.ts || 0 }),
    session: LS.get('session', null), eq: LS.get('eq', null), draw: LS.get('draw', null), notes: getNotes(), played: getPlayed(),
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
    for (const k of ['tz', 'speed', 'strict', 'tf']) if (ms[k] !== undefined) settings[k] = ms[k];
    if (ms.ord) settings.ord = Object.assign({}, settings.ord, ms.ord);
    LS.set('tzPinned', !!ms.tzPinned); settings.ts = ms.ts || 0;
    $('tz').value = settings.tz; LS.set('settings', settings); lastJ.settings = JSON.stringify(sharedSettings(settings));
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
    $('startModal').hidden = true;
    swapped = await restoreSession();
  } else if (ms && cur && cur.ts !== ms.ts) { LS.set('session', ms); lastJ.session = JSON.stringify(sharedPlain(ms)); }
  if (!swapped) { if (m.draw && S && m.draw.sym === S.id) { draw = { h: m.draw.h || [], tl: m.draw.tl || [] }; layoutSvg(); } if (S) setChartData(); }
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

// ---------------- init ----------------
async function init() {
  Icons.hydrate();
  applyMobile(); mq.addEventListener('change', applyMobile); window.addEventListener('resize', applyMobile);
  if (mq.matches && !LS.get('settingsTouched', false)) settings.dock = false;
  initChart();
  $('tz').innerHTML = TZS.map(z => `<option value="${z}">${z.split('/').pop().replace('_', ' ')}</option>`).join(''); $('tz').value = settings.tz;
  insts = await (await fetch('data/index.json')).json();
  $('tz').onchange = e => { settings.tz = e.target.value; LS.set('tzPinned', true); saveSettings(); if (S) setChartData(); refresh(); renderDock(); };
  $('tfs').onclick = e => { const b = e.target.closest('button'); if (!b) return; settings.tf = +b.dataset.tf; saveSettings(); if (S) setChartData(); refresh(); };
  $('play').onclick = () => { if (S) setPlaying(!S.playing); };
  $('speeds').onclick = e => { const b = e.target.closest('button'); if (!b || settings.strict) return; settings.speed = +b.dataset.sp; saveSettings(); refresh(); };
  $('skips').onclick = e => { const b = e.target.closest('button'); if (b) skip(+b.dataset.skip); };
  $('stepBtn').onclick = stepBar;
  $('strictBtn').onclick = () => { settings.strict = !settings.strict; if (settings.strict) settings.speed = 1; saveSettings(); refresh(); };
  $('tools').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tool) setTool(b.dataset.tool); };
  $('clearDraw').onclick = () => { draw = { h: [], tl: [] }; saveDraw(); setTool('cursor'); };
  $('instBtn').onclick = openInstPop; $('helpBtn').onclick = openHelp;
  $('soundBtn').onclick = () => { settings.sound = !settings.sound; saveSettings(); refresh(); if (settings.sound) beep(SND.fill); };
  $('sideBtn').onclick = () => { settings.side = !settings.side; saveSettings(); refresh(); };
  $('dockToggle').onclick = () => { settings.dock = !settings.dock; LS.set('settingsTouched', true); saveSettings(); refresh(); };
  $('dockTabs').onclick = e => { const b = e.target.closest('button'); if (b) { if (!settings.dock) { settings.dock = true; refresh(); } setTab(b.dataset.tab); } };
  $('newBtn').onclick = openStartModal;
  $('csvBtn').onclick = $('sumCsv').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([E.Account.toCSV(account.trades)], { type: 'text/csv' })); a.download = 'replay-trades.csv'; a.click(); };
  $('finishBtn').onclick = () => { if (!S) return; setPlaying(false); showSummary(false); };
  $('sumClose').onclick = $('sumKeep').onclick = () => { $('sumModal').hidden = true; };
  $('sumNew').onclick = () => { $('sumModal').hidden = true; openStartModal(); };
  $('startClose').onclick = $('resumeBtn').onclick = () => { $('startModal').hidden = true; };
  $('marketCards').onclick = e => { const c = e.target.closest('.mcard'); if (c) { pick = { market: c.dataset.m, sym: '' }; renderPick(); } };
  $('instChips').onclick = e => { const b = e.target.closest('button'); if (b) { pick.sym = b.dataset.s; renderPick(); } };
  $('startGo').onclick = startFromModal;
  // ticket
  $('ordType').onclick = e => { const b = e.target.closest('button'); if (!b) return; settings.ord.type = b.dataset.ot; if (S && lastPrice() != null) $('limitPrice').value = lastPrice().toFixed(dec()); syncTicketUI(); };
  $('sizeMode').onclick = e => { const b = e.target.closest('button'); if (b) { settings.ord.sizeMode = b.dataset.sm; syncTicketUI(); } };
  $('riskMode').onclick = e => { const b = e.target.closest('button'); if (b) { settings.ord.riskMode = b.dataset.rm; $('riskVal').value = b.dataset.rm === 'pct' ? 1 : Math.round(account.balance * 0.01); syncTicketUI(); } };
  $('stopMode').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { settings.ord.stopMode = b.dataset.st; $('sl').value = ''; $('tp').value = ''; syncTicketUI(); } };
  $('presets').onclick = e => { const b = e.target.closest('button'); if (b) { $('size').value = b.dataset.v; syncTicketUI(); } };
  ['size', 'riskVal', 'sl', 'tp', 'limitPrice'].forEach(id => $(id).addEventListener('input', () => { syncTicketUI(); }));
  $('lpNow').onclick = () => { if (S) $('limitPrice').value = lastPrice().toFixed(dec()); updateTicketInfo(); };
  $('buy').onclick = () => ticketOrder('long'); $('sell').onclick = () => ticketOrder('short');
  $('mBuy').onclick = () => ticketOrder('long'); $('mSell').onclick = () => ticketOrder('short'); $('mSheet').onclick = () => toggleSheet(); $('sheetClose').onclick = () => toggleSheet(false);
  $('mFlat').onclick = () => flatten('flatten');
  $('flat').onclick = () => flatten('flatten'); $('setstops').onclick = updateStops;
  document.addEventListener('keydown', onKey);
  window.addEventListener('beforeunload', saveSession); window.addEventListener('pagehide', () => { saveSession(); cloud.flush(); });
  initSync();
  await restoreSession();
  await Promise.race([cloud.syncNow(true), new Promise(r => setTimeout(r, 4000))]);   // adopt the other device's newer state before deciding what to show
  const ok = !!S;
  syncTicketUI(); setTab(settings.tab); refresh();
  Icons.hydrate();
  window.__rt = { cloud, get S() { return S; }, get inst() { return inst; }, account, step, skip, settings, priceToY, yToPrice, descriptors, startSession, marketOrder, flatten, E };
  if (!ok) openStartModal();
}
function onKey(e) {
  if (e.key === 'Escape') { $('ctxmenu').hidden = true; closePop(); if (S) { $('sumModal').hidden = true; $('startModal').hidden = true; } setTool('cursor'); return; }
  if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!$('startModal').hidden || !$('sumModal').hidden) return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); if (S) setPlaying(!S.playing); }
  else if (k === 'b' || k === 'B') marketOrder('long');
  else if (k === 's' || k === 'S') marketOrder('short');
  else if (k === 'f' || k === 'F') flatten('flatten');
  else if (k === 'ArrowRight') { e.preventDefault(); stepBar(); }
  else if (k === '?') openHelp();
  else if ('1234'.includes(k) && k) { settings.tf = [60, 300, 900, 3600][+k - 1]; saveSettings(); if (S) setChartData(); refresh(); }
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
init().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="color:#f66;padding:20px">${esc(e.stack || e)}</pre>`); });
})();
