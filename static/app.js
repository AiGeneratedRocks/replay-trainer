(() => {
const E = Engine, $ = id => document.getElementById(id);
const LS = { get(k, d) { try { const v = localStorage.getItem('rt.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { localStorage.setItem('rt.' + k, JSON.stringify(v)); } };
const TZS = ['America/Chicago', 'America/New_York', 'America/Regina', 'Europe/London', 'UTC'];
const CHUNK = 7200, PREFETCH = 1800, HIST = 3000;

let insts = [], inst = null;
let S = null;                 // current session
let settings = Object.assign({ tz: 'America/Chicago', speed: 1, strict: false, tf: 60 }, LS.get('settings', {}));
const account = new E.Account(LS.get('account', null));
let chart, series, lines = [], priceLines = [], hlineMode = false, loop = null;

// ---------- api ----------
const api = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(await r.text()); return r.json(); };
const toBars = rows => rows.map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));

// ---------- formatting ----------
const fmtTime = (t, o) => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: settings.tz, hourCycle: 'h23' }, o)).format(new Date(t * 1000));
const hhmm = t => fmtTime(t, { hour: '2-digit', minute: '2-digit' });
const full = t => fmtTime(t, { weekday: 'short', year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dec = () => inst ? inst.dec : 2;
const money = v => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const px = v => v == null ? '-' : v.toFixed(dec());
const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';

// ---------- chart ----------
function initChart() {
  chart = LightweightCharts.createChart($('chart'), {
    layout: { background: { color: '#0f1218' }, textColor: '#9aa4b5' },
    grid: { vertLines: { color: '#1a2030' }, horzLines: { color: '#1a2030' } },
    rightPriceScale: { borderColor: '#2c3546' },
    timeScale: { borderColor: '#2c3546', timeVisible: true, secondsVisible: false, rightOffset: 8,
      tickMarkFormatter: (time, type) => type >= 3 ? hhmm(time) : fmtTime(time, { month: 'short', day: '2-digit' }) },
    localization: { timeFormatter: t => full(t) },
    crosshair: { mode: 0 },
  });
  series = chart.addSeries(LightweightCharts.CandlestickSeries, { upColor: '#2ecc8f', downColor: '#ff6b5e', borderVisible: false, wickUpColor: '#2ecc8f', wickDownColor: '#ff6b5e' });
  chart.subscribeClick(p => {
    if (!hlineMode || !p.point) return;
    const price = series.coordinateToPrice(p.point.y);
    if (price == null) return;
    lines.push(price); LS.set('lines', { sym: S && S.sym, lines }); drawLines(); hlineMode = false; $('hline').classList.remove('on');
  });
  new ResizeObserver(() => chart.applyOptions({ width: $('chart').clientWidth, height: $('chart').clientHeight })).observe($('chart'));
}
let hlineHandles = [], posHandles = [];
function drawLines() {
  hlineHandles.forEach(h => series.removePriceLine(h)); hlineHandles = [];
  lines.forEach(p => hlineHandles.push(series.createPriceLine({ price: p, color: '#e0b84c', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '' })));
}
function drawPos() {
  posHandles.forEach(h => series.removePriceLine(h)); posHandles = [];
  const p = account.pos; if (!p) return;
  const add = (price, color, title) => price != null && posHandles.push(series.createPriceLine({ price, color, lineWidth: 1, lineStyle: 0, axisLabelVisible: true, title }));
  add(p.entry, p.side === 'long' ? '#2ecc8f' : '#ff6b5e', p.side.toUpperCase());
  add(p.sl, '#ff6b5e', 'SL'); add(p.tp, '#2ecc8f', 'TP');
}
function playedBars() { return S.bars.slice(0, S.idx); }
function setChartData() {
  const all = S.hist.concat(playedBars());
  series.setData(E.aggregate(all, settings.tf).map(b => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c })));
  if (S.forming) pushForming();
  series.applyOptions({ priceFormat: { type: 'price', precision: dec(), minMove: Math.pow(10, -dec()) } });
  const total = E.aggregate(all, settings.tf).length;
  chart.timeScale().setVisibleLogicalRange({ from: total - 120, to: total + 10 });
}
function pushForming() {
  const c = E.formingCandle(playedBars(), S.forming, settings.tf);
  series.update({ time: c.t, open: c.o, high: c.h, low: c.l, close: c.c });
}

// ---------- session ----------
const playedKey = () => LS.get('played', []);
function markPlayed(key) { const p = playedKey(); if (!p.includes(key)) { p.push(key); LS.set('played', p); } }

function startRule(i, dayStr) {
  const [y, m, d] = dayStr.split('-').map(Number);
  const o = i.open.type;
  if (o === 'us') { const s = E.zonedToUnix(y, m, d, 8, 30, 'America/Chicago'); return { start: s, len: 6.5 * 3600, tz: 'America/Chicago', label: 'US open 8:30 CT' }; }
  if (o === 'fx') {
    if (Math.random() < 0.5) return { start: E.zonedToUnix(y, m, d, 8, 0, 'Europe/London'), len: 7 * 3600, tz: 'Europe/London', label: 'London open' };
    return { start: E.zonedToUnix(y, m, d, 8, 0, 'America/New_York'), len: 6 * 3600, tz: 'America/New_York', label: 'New York open' };
  }
  const h = Math.floor(Math.random() * 24);
  return { start: E.zonedToUnix(y, m, d, h, 0, 'UTC'), len: 6 * 3600, tz: 'UTC', label: 'random hour' };
}
const dayOf = t => new Date(t * 1000).toISOString().slice(0, 10);

async function pickSession(market, sym) {
  let pool = insts.filter(i => i.days.length > 3 && (market === 'any' || i.market === market) && (!sym || i.sym === sym));
  if (!pool.length) throw new Error('No cached data for that choice. Run: python3 fetch.py');
  const played = playedKey();
  for (let attempt = 0; attempt < 80; attempt++) {
    const i = pool[Math.floor(Math.random() * pool.length)];
    const day = i.days[Math.floor(Math.random() * i.days.length)];
    const r = startRule(i, day);
    const wd = E.localWeekday(r.start, r.tz);
    if (wd === 0 || wd === 6) continue;
    if (!i.days.includes(dayOf(r.start)) || !i.days.includes(dayOf(r.start + r.len))) continue;
    const key = i.sym + '|' + (i.open.type === 'random' ? r.start : day);
    if (played.includes(key)) continue;
    const hist = toBars(await api(`/api/bars?sym=${encodeURIComponent(i.sym)}&before=${r.start}&limit=${HIST}`));
    const bars = toBars(await api(`/api/bars?sym=${encodeURIComponent(i.sym)}&from=${r.start}&to=${r.start + CHUNK}`));
    if (hist.length < 300 || bars.length < CHUNK / 60 * 0.8) continue;   // holiday / thin data
    return { inst: i, rule: r, key, hist, bars };
  }
  if (played.length) { LS.set('played', []); return pickSession(market, sym); }
  throw new Error('Could not find a usable session.');
}

async function startSession() {
  $('start').disabled = true; $('start').textContent = 'Picking…';
  try {
    if (S) endSessionFlatten(); else if (account.pos) { account.flatten(account.pos.entry, account.pos.entryTime, 'session end'); saveAccount(); }
    const p = await pickSession($('market').value, $('inst').value || null);
    markPlayed(p.key);
    inst = p.inst;
    S = { sym: inst.sym, id: inst.sym + '-' + p.rule.start, key: p.key, start: p.rule.start, planEnd: p.rule.start + p.rule.len, label: p.rule.label,
          hist: p.hist, bars: p.bars, loadedTo: p.rule.start + CHUNK, idx: 0, tick: 0, v: 0, forming: null, path: null, last: p.hist.length ? p.hist[p.hist.length - 1].c : null, ended: false, done: false };
    if (p.rule.tz !== settings.tz && ['America/Chicago','America/New_York','Europe/London','UTC'].includes(p.rule.tz) && !LS.get('tzPinned', false)) { settings.tz = p.rule.tz; $('tz').value = p.rule.tz; saveSettings(); }
    account.setContext(inst, S.id);
    lines = []; drawLines();
    saveSession(); setChartData(); refresh(); setPlaying(false);
    $('msg').textContent = 'Session ready. Press Play.';
  } catch (e) { alert(e.message); }
  $('start').disabled = false; $('start').textContent = 'Start random session';
}

function lastPrice() { return S ? (S.forming ? S.forming.c : (S.idx > 0 ? S.bars[S.idx - 1].c : S.last)) : null; }
function nowT() { return S ? (S.bars[S.idx] ? S.bars[S.idx].t + S.tick : S.start) : 0; }

async function maybeLoadMore() {
  if (!S || S.loading) return;
  if (S.bars.length - S.idx > PREFETCH / 60) return;
  S.loading = true;
  try {
    const more = toBars(await api(`/api/bars?sym=${encodeURIComponent(S.sym)}&from=${S.loadedTo}&to=${S.loadedTo + CHUNK}`));
    S.loadedTo += CHUNK;
    if (more.length) S.bars = S.bars.concat(more); else S.exhausted = true;
  } catch (e) { /* retry next time */ }
  S.loading = false;
}

// advance exactly one tick (1 second of market time)
function step() {
  const bar = S.bars[S.idx];
  if (!bar) { if (S.exhausted || S.loading === false) maybeLoadMore(); return false; }
  const path = S.path && S.path.t === bar.t ? S.path.p : (S.path = { t: bar.t, p: E.tickPath(bar, 60) }).p;
  const rd = v => Math.round(v * Math.pow(10, dec() + 2)) / Math.pow(10, dec() + 2);   // keep ticks on a sane grid
  const price = rd(path[S.tick]);
  S.forming = S.forming && S.forming.t === bar.t ? S.forming : { t: bar.t, o: rd(path[0]), h: rd(path[0]), l: rd(path[0]), c: rd(path[0]) };
  S.forming.h = Math.max(S.forming.h, price); S.forming.l = Math.min(S.forming.l, price); S.forming.c = price;
  const ev = account.onTick(price, bar.t + S.tick, S.tick === 0);
  if (ev.length) onFills(ev);
  S.tick++;
  if (S.tick >= 60) { S.forming = Object.assign({}, bar); S.idx++; S.tick = 0; pushForming(); S.forming = null; S.last = bar.c; }
  else pushForming();
  if (!S.ended && nowT() >= S.planEnd) { S.ended = true; setPlaying(false); showSummary(true); }
  return true;
}

function onFills(ev) {
  for (const e of ev) if (e.type === 'close') { $('msg').textContent = `${e.trade.reason}: ${money(e.trade.pnl)}`; }
  saveAccount(); renderTrades(); drawPos();
}

// ---------- playback loop ----------
function setPlaying(on) {
  if (!S) on = false;
  S && (S.playing = on); $('play').textContent = on ? '⏸ Pause' : '▶ Play';
  if (on) { S.lastWall = performance.now(); if (!loop) loop = setInterval(tickLoop, 100); }
  else if (loop) { clearInterval(loop); loop = null; saveSession(); }
}
function tickLoop() {
  if (!S || !S.playing) return;
  const now = performance.now(), dt = Math.min(now - S.lastWall, 5000); S.lastWall = now;
  S.acc = (S.acc || 0) + dt * (settings.strict ? 1 : settings.speed) / 1000;
  let n = Math.floor(S.acc); S.acc -= n;
  while (n-- > 0) { if (!step()) { S.acc = 0; break; } }
  maybeLoadMore(); refresh();
}
function skip(mins) {
  if (!S || settings.strict) return;
  let n = mins * 60; while (n-- > 0) if (!step()) break;
  maybeLoadMore(); setChartData(); refresh(); saveSession();
}

// ---------- trading ----------
const num = id => { const v = $(id).value.trim(); return v === '' ? null : Number(v); };
function trade(side) {
  if (!S) return; const price = lastPrice(); if (price == null || S.tick === 0 && !S.forming && S.idx === 0) { $('msg').textContent = 'Press Play first'; return; }
  try {
    const size = num('size'); const ev = account.order(side, size, price, nowT(), { sl: num('sl'), tp: num('tp') });
    saveAccount(); renderTrades(); drawPos(); refresh();
    $('msg').textContent = ev.map(e => e.type === 'close' ? `closed ${money(e.trade.pnl)}` : `${e.type} ${e.side} @ ${px(e.price)}`).join(', ');
  } catch (e) { $('msg').textContent = e.message; }
}
function flatten(reason) { if (!S) return; const ev = account.flatten(lastPrice(), nowT(), reason); if (ev.length) onFills(ev); refresh(); }
function endSessionFlatten() { if (account.pos) account.flatten(lastPrice(), nowT(), 'session end'); saveAccount(); renderTrades(); drawPos(); }

// ---------- rendering ----------
function refresh() {
  const p = S ? lastPrice() : null;
  $('price').textContent = px(p);
  $('balance').textContent = money(account.balance);
  $('equity').textContent = p != null ? money(account.equity(p)) : money(account.balance);
  const u = p != null ? account.unrealized(p) : 0; $('upnl').textContent = money(u); $('upnl').className = cls(u);
  $('clock').textContent = S ? full(nowT()) : '--';
  $('sessinfo').textContent = S ? `${inst.name} · ${S.label} · ${fmtTime(S.start, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}` : 'no session';
  $('unit').textContent = inst ? '(' + inst.unit + ')' : '';
  const q = account.pos;
  $('pos').innerHTML = q ? `<b class="${q.side === 'long' ? 'pos' : 'neg'}">${q.side.toUpperCase()}</b> ${q.size} @ ${px(q.entry)}<br>SL ${px(q.sl)} · TP ${px(q.tp)}<br>Open P&amp;L <b class="${cls(u)}">${money(u)}</b>` : 'flat';
  $('strict').checked = settings.strict;
  $('skips').querySelectorAll('button').forEach(b => b.disabled = settings.strict || !S);
  $('speeds').querySelectorAll('button').forEach(b => { b.disabled = settings.strict; b.classList.toggle('on', (settings.strict ? 1 : settings.speed) === +b.dataset.sp); });
  $('tfs').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.tf === settings.tf));
}
function renderTrades() {
  $('trades').innerHTML = account.trades.slice().reverse().map(t => `<tr><td>${t.id}</td><td>${t.sym}</td><td class="${t.side === 'long' ? 'pos' : 'neg'}">${t.side}</td><td>${t.size}</td><td>${t.entry.toFixed(5).replace(/0+$/, '').replace(/\.$/, '')}</td><td>${t.exit.toFixed(5).replace(/0+$/, '').replace(/\.$/, '')}</td><td>${full(t.entryTime)}</td><td>${full(t.exitTime)}</td><td class="${cls(t.pnl)}">${money(t.pnl)}</td><td>${t.r == null ? '-' : t.r.toFixed(2)}</td><td>${t.reason}</td></tr>`).join('');
}
function showSummary(auto) {
  const ts = S ? account.trades.filter(t => t.sessionId === S.id) : [];
  const s = E.Account.summary(ts), all = E.Account.summary(account.trades);
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  $('modalbody').innerHTML = `<h3>${auto ? 'Session complete' : 'Session summary'}</h3><table>` +
    row('Trades', s.trades) + row('Win rate', (s.winRate * 100).toFixed(0) + '%') + row('Session P&amp;L', `<b class="${cls(s.totalPnl)}">${money(s.totalPnl)}</b>`) +
    row('Total R', s.totalR == null ? '-' : s.totalR.toFixed(2)) + row('Avg R', s.avgR == null ? '-' : s.avgR.toFixed(2)) +
    row('Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞') + row('Best / worst', money(s.best) + ' / ' + money(s.worst)) +
    row('Account balance', money(account.balance)) + row('All-time trades / P&amp;L', `${all.trades} / ${money(all.totalPnl)}`) + `</table>` +
    (account.pos ? '<p class="muted">You still have an open position (marked to market).</p>' : '');
  $('modal').hidden = false;
}
const saveAccount = () => LS.set('account', account.toJSON());
const saveSettings = () => LS.set('settings', settings);
function saveSession() {
  if (!S) return;
  LS.set('session', { sym: S.sym, id: S.id, key: S.key, start: S.start, planEnd: S.planEnd, label: S.label, idx: S.idx, tick: S.tick, ended: S.ended });
  LS.set('lines', { sym: S.sym, lines });
}
async function restoreSession() {
  const s = LS.get('session', null); if (!s) return;
  inst = insts.find(i => i.sym === s.sym); if (!inst) return;
  try {
    const hist = toBars(await api(`/api/bars?sym=${encodeURIComponent(s.sym)}&before=${s.start}&limit=${HIST}`));
    const to = s.start + Math.max(CHUNK, Math.ceil((s.idx * 60 + 1800) / CHUNK) * CHUNK);
    const bars = toBars(await api(`/api/bars?sym=${encodeURIComponent(s.sym)}&from=${s.start}&to=${to}`));
    S = Object.assign({ hist, bars, loadedTo: to, forming: null, path: null, v: 0, last: hist.length ? hist[hist.length - 1].c : null, done: false }, s);
    S.tick = 0;   // resume at the start of the current minute
    account.setContext(inst, S.id);
    const l = LS.get('lines', null); lines = l && l.sym === s.sym ? l.lines : []; drawLines();
    setChartData(); drawPos(); refresh();
    $('msg').textContent = 'Session restored (paused). Press Play.';
  } catch (e) { S = null; }
}

// ---------- wiring ----------
function fillInstruments() {
  const m = $('market').value;
  $('inst').innerHTML = '<option value="">Random instrument</option>' + insts.filter(i => (m === 'any' || i.market === m) && i.days.length).map(i => `<option value="${i.sym}">${i.name} (${i.days.length}d)</option>`).join('');
}
async function init() {
  initChart();
  $('tz').innerHTML = TZS.map(z => `<option>${z}</option>`).join(''); $('tz').value = settings.tz;
  insts = await api('/api/instruments'); fillInstruments(); renderTrades();
  $('market').onchange = fillInstruments;
  $('start').onclick = startSession;
  $('play').onclick = () => { if (!S) return; setPlaying(!S.playing); };
  $('speeds').onclick = e => { const b = e.target.closest('button'); if (!b || settings.strict) return; settings.speed = +b.dataset.sp; saveSettings(); refresh(); };
  $('tfs').onclick = e => { const b = e.target.closest('button'); if (!b) return; settings.tf = +b.dataset.tf; saveSettings(); if (S) setChartData(); refresh(); };
  $('skips').onclick = e => { const b = e.target.closest('button'); if (b) skip(+b.dataset.skip); };
  $('strict').onchange = e => { settings.strict = e.target.checked; if (settings.strict) settings.speed = 1; saveSettings(); refresh(); };
  $('tz').onchange = e => { settings.tz = e.target.value; LS.set('tzPinned', true); saveSettings(); if (S) setChartData(); refresh(); renderTrades(); };
  $('buy').onclick = () => trade('long'); $('sell').onclick = () => trade('short');
  $('flat').onclick = () => flatten('flatten');
  $('setstops').onclick = () => { try { account.setStops(num('sl'), num('tp'), lastPrice()); saveAccount(); drawPos(); refresh(); $('msg').textContent = 'SL/TP updated'; } catch (e) { $('msg').textContent = e.message; } };
  $('hline').onclick = () => { hlineMode = !hlineMode; $('hline').classList.toggle('on', hlineMode); };
  $('clearlines').onclick = () => { lines = []; drawLines(); saveSession(); };
  $('csv').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([E.Account.toCSV(account.trades)], { type: 'text/csv' })); a.download = 'replay-trades.csv'; a.click(); };
  $('summary').onclick = () => showSummary(false);
  $('end').onclick = () => { if (!S) return; setPlaying(false); endSessionFlatten(); S.ended = true; refresh(); showSummary(true); };
  $('reset').onclick = () => { if (confirm('Reset account balance and delete the trade log?')) { Object.assign(account, new E.Account(), { inst: account.inst, sessionId: account.sessionId }); saveAccount(); renderTrades(); drawPos(); refresh(); } };
  $('modalclose').onclick = () => { $('modal').hidden = true; };
  $('modalnew').onclick = () => { $('modal').hidden = true; startSession(); };
  window.addEventListener('beforeunload', saveSession);
  await restoreSession(); refresh();
  window.__rt = { get S() { return S; }, account, step, skip, startSession, trade, settings };   // handy for tests
}
init();
})();
