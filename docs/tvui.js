// TradingView-style chrome: symbol search, chart types, templates, watchlist, alerts,
// bottom range bar, snapshot/fullscreen, and helpers the app wires in at init.
(function (root) {
  'use strict';
  const SECTIONS = [
    { id: 'crypto', name: 'Crypto', test: i => i.market === 'crypto' },
    { id: 'forex', name: 'Forex', test: i => i.market === 'forex' && !/XAU|XAG/.test(i.sym) },
    { id: 'indices', name: 'Indices', test: i => /IDX/.test(i.sym) },
    { id: 'metals', name: 'Metals', test: i => /XAU|XAG/.test(i.sym) },
    { id: 'futures', name: 'Futures', test: i => /^(ES=F|NQ=F|CL=F|GC=F)$/.test(i.sym) || /LIGHTCMD|GASCMD|BRENT/.test(i.sym) || i.market === 'futures' },
  ];
  const CTYPE = [
    { id: 'candles', name: 'Candles', icon: 'chart-candlestick' },
    { id: 'bars', name: 'Bars', icon: 'bar-chart-2' },
    { id: 'line', name: 'Line', icon: 'line-chart' },
    { id: 'area', name: 'Area', icon: 'activity' },
    { id: 'ha', name: 'Heikin Ashi', icon: 'chart-candlestick' },
  ];
  const DEFAULT_WL = { ts: 0, syms: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'EURUSD', 'GBPUSD', 'XAUUSD', 'ES=F', 'NQ=F', 'USA500IDXUSD', 'XAGUSD'] };
  const RANGES = { '1D': 86400, '5D': 5 * 86400, '1M': 30 * 86400, '3M': 90 * 86400, '6M': 182 * 86400, '1Y': 365 * 86400, '5Y': 5 * 365 * 86400 };

  let host = null, quotes = {}, qBusy = 0;

  const $ = id => document.getElementById(id);
  const hide = (el, on) => { if (el) el.hidden = !!on; };
  const closeMenus = () => { ['tplMenu', 'ctypeMenu', 'symSuggest'].forEach(id => hide($(id), true)); const d = $('indDialog'); if (d) d.classList.remove('on'); };

  function sectionOf(i) { return (SECTIONS.find(s => s.test(i)) || { id: 'other', name: 'Other' }); }

  function loadWL() { const base = { ts: 0, syms: DEFAULT_WL.syms.slice() }; if (!host || !host.LS) return base; return Object.assign(base, host.LS.get('watchlist', DEFAULT_WL)); }
  function saveWL(w) { if (!host || !host.LS) return; w.ts = Date.now(); host.LS.set('watchlist', w); host.touchSync && host.touchSync(); }
  function loadAL() { const base = { ts: 0, list: [] }; if (!host || !host.LS) return base; return Object.assign(base, host.LS.get('alerts', base)); }
  function saveAL(a) { a.ts = Date.now(); host.LS.set('alerts', a); host.touchSync && host.touchSync(); renderAlerts(); }

  function loadTpl() { const st = TPL.loadStore(host.LS.get('templates', null)); return st; }
  function saveTpl(st) { st.ts = Date.now(); host.LS.set('templates', st); host.touchSync && host.touchSync(); renderTplBtn(); }

  // ---------- templates ----------
  function renderTplBtn() {
    const st = loadTpl(), t = TPL.find(st, st.current);
    const lbl = $('tplLbl'); if (lbl) lbl.textContent = t ? t.name : 'Templates';
  }
  function openTplMenu(anchor) {
    closeMenus();
    const st = loadTpl(), menu = $('tplMenu');
    const esc = host.esc;
    menu.innerHTML = TPL.all(st).map(t => `<button data-id="${esc(t.id)}" class="${t.id === st.current ? 'on' : ''}"><span><b>${esc(t.name)}</b>${t.note ? `<span class="note">${esc(t.note)}</span>` : ''}${t.defaults && t.defaults.length ? `<span class="note">Defaults: ${esc(t.defaults.join('; '))}</span>` : ''}</span></button>`).join('') +
      `<div style="border-top:1px solid var(--bd);margin:4px 0"></div>
       <button data-act="save">Save current as…</button>
       <button data-act="rename">Rename current</button>
       <button data-act="delete">Delete current</button>`;
    const r = (anchor || $('tplBtn')).getBoundingClientRect();
    menu.style.left = Math.min(r.left, innerWidth - 280) + 'px'; menu.style.top = r.bottom + 6 + 'px'; menu.hidden = false;
    menu.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'save') {
        const name = prompt('Template name', 'My template'); if (!name) return;
        const out = TPL.save(loadTpl(), name, host.getSettings().ind); saveTpl(out.store); closeMenus(); host.toast('info', 'Template saved', name); return;
      }
      if (b.dataset.act === 'rename') {
        const st = loadTpl(); const cur = TPL.find(st, st.current); if (!cur || cur.builtin) { host.toast('warn', 'Templates', 'Built-in templates cannot be renamed.'); return; }
        const name = prompt('New name', cur.name); if (!name) return;
        saveTpl(TPL.rename(st, cur.id, name)); closeMenus(); return;
      }
      if (b.dataset.act === 'delete') {
        const st = loadTpl(); const cur = TPL.find(st, st.current); if (!cur || cur.builtin) { host.toast('warn', 'Templates', 'Built-in templates cannot be deleted.'); return; }
        if (!confirm('Delete “' + cur.name + '”?')) return;
        const next = TPL.remove(st, cur.id); saveTpl(next); applyTemplate(next.current); closeMenus(); return;
      }
      applyTemplate(b.dataset.id); closeMenus();
    };
  }
  function applyTemplate(id) {
    const out = TPL.apply(loadTpl(), id);
    saveTpl(out.store);
    const settings = host.getSettings();
    Object.keys(settings.ind).forEach(k => delete settings.ind[k]);
    Object.assign(settings.ind, out.ind);
    host.saveSettings();
    if (host.buildIndicatorSeries) host.buildIndicatorSeries();
    if (host.updateIndicators) host.updateIndicators(true);
    if (out.defaults && out.defaults.length) host.toast('info', out.name, 'Using defaults: ' + out.defaults[0]);
    else host.toast('info', 'Template', out.name);
    renderTplBtn(); renderObjects();
  }

  // ---------- chart type ----------
  function openCtype(anchor) {
    closeMenus();
    const cur = (host.getSettings().look.ctype || 'candles'), menu = $('ctypeMenu');
    menu.innerHTML = CTYPE.map(t => `<button data-id="${t.id}" class="${t.id === cur ? 'on' : ''}"><i data-icon="${t.icon}"></i> ${t.name}</button>`).join('');
    host.Icons.hydrate(menu);
    const r = (anchor || $('ctypeBtn')).getBoundingClientRect();
    menu.style.left = r.left + 'px'; menu.style.top = r.bottom + 6 + 'px'; menu.hidden = false;
    menu.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; setCtype(b.dataset.id); closeMenus(); };
  }
  function setCtype(id) {
    const settings = host.getSettings(); settings.look.ctype = id; host.saveSettings();
    const t = CTYPE.find(x => x.id === id) || CTYPE[0];
    $('ctypeLbl').textContent = t.name;
    const ic = $('ctypeBtn').querySelector('[data-icon]'); if (ic) { ic.dataset.icon = t.icon; delete ic.dataset.done; ic.innerHTML = ''; host.Icons.hydrate($('ctypeBtn')); }
    host.remakeSeries && host.remakeSeries();
  }

  // ---------- symbol search ----------
  function matchInst(q) {
    q = (q || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const list = host.insts();
    if (!q) return list.slice(0, 12);
    return list.filter(i => (i.sym + ' ' + (i.short || '') + ' ' + (i.name || '') + ' ' + i.market).toLowerCase().replace(/[^a-z0-9]/g, '').includes(q)).slice(0, 20);
  }
  function showSuggest(input, items, onPick) {
    const box = $('symSuggest');
    box.innerHTML = items.map((i, n) => `<button data-s="${host.esc(i.sym)}" class="${n === 0 ? 'on' : ''}"><span class="s-sym">${host.esc(i.short || i.sym)}</span><span class="s-name">${host.esc(i.name || host.MARKETS[i.market] || '')}</span></button>`).join('') || `<div class="muted" style="padding:8px">No matches.</div>`;
    const r = input.getBoundingClientRect();
    box.style.left = r.left + 'px'; box.style.top = r.bottom + 4 + 'px'; box.style.minWidth = Math.max(240, r.width) + 'px'; box.hidden = false;
    box.onclick = ev => { const b = ev.target.closest('button'); if (b) { onPick(b.dataset.s); box.hidden = true; } };
  }
  async function pickSymbol(sym) {
    const i = host.insts().find(x => x.sym === sym); if (!i) return;
    closeMenus();
    if (host.getS() && host.getS().live && !host.getS().ended) { host.toast('warn', 'Live session', 'The live session stays on the current market. End it first to switch.'); return; }
    if (host.getS() && !host.getS().ended) {
      const day = new Date(host.nowT() * 1000).toISOString().slice(0, 10);
      try { await host.startSession(i.market, i.sym, null, { day, time: 'rule' }); } catch (e) { host.openInst && host.openInst(sym); }
    } else { host.openInst && host.openInst(sym); }
  }

  // ---------- watchlist ----------
  function renderWatch() {
    const w = loadWL(), body = $('wlBody'); if (!body) return;
    const insts = host.insts(), by = {};
    for (const s of SECTIONS) by[s.id] = [];
    for (const sym of w.syms) {
      const i = insts.find(x => x.sym === sym); if (!i) continue;
      const sec = sectionOf(i); (by[sec.id] = by[sec.id] || []).push(i);
    }
    const cur = host.getInst() && host.getInst().sym;
    const px = (i, v) => v == null ? '—' : (host.pxFor ? host.pxFor(i, v) : String(v));
    let h = '<div class="wl-cols"><span>Symbol</span><span>Last</span><span>Chg</span><span>Chg%</span><span></span></div>';
    for (const s of SECTIONS) {
      const rows = by[s.id] || []; if (!rows.length) continue;
      h += `<div class="wl-sec"><h4>${s.name}</h4>`;
      for (const i of rows) {
        const q = quotes[i.sym] || {};
        const chg = q.chg, cls = chg > 0 ? 'pos' : chg < 0 ? 'neg' : '';
        const pts = chg == null ? '' : (chg >= 0 ? '+' : '−') + px(i, Math.abs(chg));
        const pct = q.pct == null ? '' : (q.pct >= 0 ? '+' : '') + q.pct.toFixed(2) + '%';
        h += `<div class="wl-row ${i.sym === cur ? 'on' : ''}" data-s="${host.esc(i.sym)}"><b>${host.esc(i.short || i.sym)}</b><span class="last">${px(i, q.last)}</span><span class="chg ${cls}">${pts}</span><span class="chg ${cls}">${pct}</span><button class="x" data-del="${host.esc(i.sym)}" title="Remove">×</button></div>`;
      }
      h += `</div>`;
    }
    body.innerHTML = h || '<div class="muted" style="padding:12px">Add a symbol with search.</div>';
    body.onclick = ev => {
      const del = ev.target.closest('[data-del]'); if (del) { ev.stopPropagation(); const w = loadWL(); w.syms = w.syms.filter(s => s !== del.dataset.del); saveWL(w); renderWatch(); return; }
      const row = ev.target.closest('.wl-row'); if (row) { pickSymbol(row.dataset.s); showDetail(row.dataset.s); }
    };
  }
  function showDetail(sym) {
    const i = host.insts().find(x => x.sym === sym), box = $('wlDetail'); if (!box || !i) return;
    const q = quotes[sym] || {}, days = i.days || [];
    const cls = q.chg > 0 ? 'pos' : q.chg < 0 ? 'neg' : '';
    const last = q.last != null ? (host.pxFor ? host.pxFor(i, q.last) : String(q.last)) : '—';
    const pct = q.pct != null ? (q.pct >= 0 ? '+' : '') + q.pct.toFixed(2) + '%' : '';
    const range = (host.blind && host.blind()) ? '' : `<div class="muted">Data ${days[0] || '—'} to ${days[days.length - 1] || '—'}</div>`;
    box.innerHTML = `<div class="wl-quote"><b>${host.esc(i.short || i.sym)}</b><div class="muted">${host.esc(i.name || '')}</div><div class="px">${last} ${pct ? `<span class="${cls}">${pct}</span>` : ''}</div>${range}</div>`;
  }
  async function refreshQuotes() {
    if (!host.loadDay || qBusy) return; qBusy = 1;
    const w = loadWL(), t = host.nowT() || Math.floor(Date.now() / 1000);
    try {
      await Promise.all(w.syms.map(async sym => {
        const i = host.insts().find(x => x.sym === sym); if (!i) return;
        const day = host.dayStr(t);
        let rows = [];
        try { rows = await host.loadDay(i, day); } catch (e) {}
        if (!rows || !rows.length) {
          const prev = (i.days || []).filter(d => d < day).pop();
          if (prev) try { rows = await host.loadDay(i, prev); } catch (e) {}
        }
        if (!rows || !rows.length) return;
        let last = null, prev = null;
        for (const r of rows) { if (r[0] <= t) { prev = last; last = r; } else break; }
        if (!last) last = rows[rows.length - 1];
        const close = last[4], open = (prev && prev[4]) != null ? prev[4] : last[1];
        quotes[sym] = { last: close, chg: close - open, pct: open ? (close - open) / open * 100 : 0 };
      }));
    } finally { qBusy = 0; }
    renderWatch();
    const inst = host.getInst(); if (inst) showDetail(inst.sym);
  }

  function openPanel(id) {
    document.body.classList.add('rp-on');
    document.querySelectorAll('#rrail [data-panel]').forEach(b => b.classList.toggle('on', b.dataset.panel === id));
    $('rpWatch').hidden = id !== 'watch'; $('rpAlerts').hidden = id !== 'alerts'; $('rpObjects').hidden = id !== 'objects'; if ($('rpData')) $('rpData').hidden = id !== 'data';
    $('rpTitle').textContent = { watch: 'Watchlist', alerts: 'Alerts', objects: 'Object tree', data: 'Data Window' }[id] || id;
    if (id === 'watch') { renderWatch(); refreshQuotes(); }
    if (id === 'alerts') renderAlerts();
    if (id === 'objects') renderObjects();
    if (id === 'data' && host.renderDataWindow) host.renderDataWindow();
  }
  function closePanel() { document.body.classList.remove('rp-on'); }

  // ---------- alerts ----------
  function renderAlerts() {
    const a = loadAL(), box = $('alertsList'); if (!box) return;
    const inst = host.getInst();
    const L = (host.getSettings() && host.getSettings().look) || {};
    let list = a.list || [];
    if (L.alertOnlySymbol !== false && inst) list = list.filter(x => x.sym === inst.sym);
    if (L.alertOnlyActive) list = list.filter(x => !x.fired);
    box.innerHTML = list.map(x => `<div class="al ${x.fired ? 'muted' : ''}"><span><b>${host.esc(x.sym)}</b> ${host.px ? host.px(x.price) : host.esc(x.price)}${x.note ? ' · ' + host.esc(x.note) : ''}${x.fired ? ' · fired' : ' · active'}</span><button class="icon-btn" data-del="${host.esc(x.id)}" title="Delete"><i data-icon="x"></i></button></div>`).join('') || '<div class="muted" style="padding:12px">No alerts yet. Right-click the chart or type a price below.</div>';
    host.Icons.hydrate(box);
    box.onclick = ev => { const b = ev.target.closest('[data-del]'); if (!b) return; removeAlert(b.dataset.del); };
    if (inst && $('alPrice') && document.activeElement !== $('alPrice')) $('alPrice').placeholder = inst.short || inst.sym;
  }
  function addAlert(price, note, sym) {
    const a = loadAL();
    a.list.push({ id: Date.now().toString(36), sym: sym || (host.getInst() && host.getInst().sym), price: +price, note: note || '', fired: false, ts: Date.now() });
    saveAL(a);
    host.toast('info', 'Alert set', (sym || '') + ' @ ' + price);
  }
  function removeAlert(id) {
    const a = loadAL(); a.list = a.list.filter(x => String(x.id) !== String(id)); saveAL(a);
  }
  // Called from the engine tick: fire any unfired alert whose price was crossed by this tick (or skipped over).
  function checkAlerts(price, prev, sym, time) {
    if (price == null || prev == null || price === prev) return;
    const L = (host.getSettings() && host.getSettings().look) || {};
    const a = loadAL(); let n = 0;
    for (const x of a.list) {
      if (x.fired || x.sym !== sym) continue;
      const hit = (prev - x.price) * (price - x.price) <= 0;
      if (hit) {
        if (L.alertOnce !== false) { x.fired = true; x.firedAt = time; }
        n++;
        if (L.alertToast !== false) host.toast('warn', 'Alert', `${x.sym} traded through ${x.price}${x.note ? ' · ' + x.note : ''}`);
        if (L.alertSound === false && host.toast) { /* toast may still beep; honour mute via settings.sound already */ }
      }
    }
    if (n) saveAL(a);
  }

  // ---------- object tree ----------
  function renderObjects() {
    const box = $('objTree'); if (!box) return;
    const d = host.getDraw && host.getDraw(); const I = host.getSettings().ind;
    let h = '<h4 class="muted" style="padding:8px 12px 0">Indicators</h4>';
    const flags = [['rsi', 'RSI'], ['stoch', 'Stoch RSI'], ['fstoch', 'Fast Stoch'], ['keltner', 'Keltner'], ['watson', 'Watson'], ['ichi', 'Ichimoku'], ['macd', 'MACD'], ['vwap', 'VWAP'], ['bb', 'Bollinger'], ['vol', 'Volume']];
    (I.ma || []).forEach((m, i) => { if (m.on) flags.push(['ma' + i, (m.type === 'ema' ? 'EMA ' : 'SMA ') + m.len]); });
    for (const [k, name] of flags) {
      const on = k.startsWith('ma') ? true : !!I[k];
      if (!on && !k.startsWith('ma')) continue;
      h += `<div class="ob" data-ind="${k}"><i data-icon="activity"></i><span class="grow">${name}</span><button class="icon-btn" data-set-ind="${k}" title="Settings"><i data-icon="settings"></i></button><button class="icon-btn" data-hide-ind="${k}" title="Hide"><i data-icon="eye-off"></i></button></div>`;
    }
    h += '<h4 class="muted" style="padding:8px 12px 0">Drawings</h4>';
    if (d) {
      const kinds = { h: 'Horizontal', tl: 'Trend', ray: 'Ray', eline: 'Extended line', info: 'Info line', xline: 'Cross line', regr: 'Regression trend', hray: 'Horiz. ray', vl: 'Vertical', ch: 'Channel', rect: 'Rectangle', circle: 'Circle', ellipse: 'Ellipse', tri: 'Triangle', path: 'Polyline', fib: 'Fib', fx: 'Fib extension', ffan: 'Fib fan', ftz: 'Fib time zones', fcirc: 'Fib circles', fchan: 'Fib channel', gbox: 'Gann box', gfan: 'Gann fan', gsq: 'Gann square', pitch: 'Pitchfork', pitchschiff: 'Schiff pitchfork', pitchmod: 'Modified Schiff', pitchin: 'Inside pitchfork', xabcd: 'XABCD', abcd: 'ABCD', hs: 'Head and shoulders', brush: 'Brush', hi: 'Highlighter', plab: 'Price label', call: 'Callout', pos: 'Position', txt: 'Text', emo: 'Icon' };
      for (const k of Object.keys(kinds)) (d[k] || []).forEach((o, i) => { h += `<div class="ob" data-k="${k}" data-i="${i}"><i data-icon="pencil"></i><span class="grow">${kinds[k]} ${i + 1}</span><button class="icon-btn" data-set-d="${k}:${i}" title="Settings"><i data-icon="settings"></i></button><button class="icon-btn" data-del-d="${k}:${i}"><i data-icon="trash-2"></i></button></div>`; });
    }
    box.innerHTML = h; host.Icons.hydrate(box);
    box.onclick = ev => {
      const hi = ev.target.closest('[data-hide-ind]');
      if (hi) { const k = hi.dataset.hideInd, settings = host.getSettings(); if (k.startsWith('ma')) { const i = +k.slice(2); if (settings.ind.ma[i]) settings.ind.ma[i].on = false; } else settings.ind[k] = false; host.saveSettings(); host.buildIndicatorSeries && host.buildIndicatorSeries(); host.updateIndicators && host.updateIndicators(true); renderObjects(); return; }
      const si = ev.target.closest('[data-set-ind]');
      if (si && window.TVSET) { TVSET.openIndicator(si.dataset.setInd, 'inputs'); return; }
      const row = ev.target.closest('.ob[data-ind]');
      if (row && window.TVSET && !ev.target.closest('button')) { TVSET.openIndicator(row.dataset.ind, 'inputs'); return; }
      const sd = ev.target.closest('[data-set-d]');
      if (sd && window.TVSET) { const [k, i] = sd.dataset.setD.split(':'); TVSET.openDrawing(k, +i, 'style'); return; }
      const drow = ev.target.closest('.ob[data-k]');
      if (drow && !ev.target.closest('button')) { if (host.selectDraw) host.selectDraw(drow.dataset.k, +drow.dataset.i); else if (window.TVSET) TVSET.openDrawing(drow.dataset.k, +drow.dataset.i, 'style'); return; }
      const del = ev.target.closest('[data-del-d]');
      if (del) { const [k, i] = del.dataset.delD.split(':'); const d = host.getDraw(); if (d[k]) { d[k].splice(+i, 1); host.saveDraw(); host.layoutSvg(); renderObjects(); } }
    };
  }

  // ---------- bottom bar ----------
  function setRange(key) {
    const chart = host.getChart && host.getChart(); if (!chart) return;
    document.querySelectorAll('#bbRange button').forEach(b => b.classList.toggle('on', b.dataset.r === key));
    const end = host.nowT() || Math.floor(Date.now() / 1000);
    if (key === 'All') { chart.timeScale().fitContent(); return; }
    let span = RANGES[key];
    if (key === 'YTD') { const d = new Date(end * 1000); span = end - Date.UTC(d.getUTCFullYear(), 0, 1) / 1000; }
    if (!span) return;
    try { chart.timeScale().setVisibleRange({ from: end - span, to: end + 600 }); } catch (e) { chart.timeScale().fitContent(); }
  }
  function goTo(val) {
    const chart = host.getChart && host.getChart(); if (!chart || !val) return;
    const t = Math.floor(new Date(val).getTime() / 1000);
    try { chart.timeScale().setVisibleRange({ from: t - 3 * 3600, to: t + 3600 }); } catch (e) {}
  }
  function syncToggles() {
    const L = host.getSettings().look;
    $('bbLog') && $('bbLog').classList.toggle('on', !!L.log);
    $('bbPct') && $('bbPct').classList.toggle('on', L.scale === 'pct');
    const clk = $('bbClock'); if (clk && host.nowT()) { const tz = (host.getSettings().tz || 'UTC').split('/').pop().replace(/_/g, ' '); clk.textContent = host.fmtTime(host.nowT(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + tz; }
  }
  function toggleLog() { const L = host.getSettings().look; L.log = !L.log; L.scale = L.log ? 'log' : (L.scale === 'pct' ? 'pct' : 'normal'); host.saveSettings(); host.applyLook(); syncToggles(); }
  function togglePct() { const L = host.getSettings().look; L.scale = L.scale === 'pct' ? (L.log ? 'log' : 'normal') : 'pct'; host.saveSettings(); host.applyLook(); syncToggles(); }
  function autoFit() { const c = host.getChart && host.getChart(); if (c) c.timeScale().fitContent(); }

  // ---------- snapshot / fullscreen ----------
  function snapshot() {
    try {
      const c = host.getChart && host.getChart(); if (!c || !c.takeScreenshot) throw new Error('no screenshot');
      const canvas = c.takeScreenshot();
      canvas.toBlob(b => {
        const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'replay-' + Date.now() + '.png'; a.click();
        host.toast('info', 'Snapshot', 'Chart image downloaded.');
      }, 'image/png');
    } catch (e) { host.toast('error', 'Snapshot', e.message); }
  }
  function fullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement) el.requestFullscreen && el.requestFullscreen(); else document.exitFullscreen && document.exitFullscreen();
  }

  // ---------- indicators dialog ----------
  const IND_CATALOG = [
    { k: 'rsi', name: 'RSI', group: 'Oscillators' },
    { k: 'stoch', name: 'Stochastic RSI (slow)', group: 'Oscillators' },
    { k: 'fstoch', name: 'Stochastic RSI (fast)', group: 'Oscillators' },
    { k: 'macd', name: 'MACD', group: 'Oscillators' },
    { k: 'keltner', name: 'Keltner Channels', group: 'Overlays' },
    { k: 'watson', name: 'Nadaraya–Watson envelope', group: 'Overlays' },
    { k: 'ichi', name: 'Ichimoku Cloud', group: 'Overlays' },
    { k: 'bb', name: 'Bollinger Bands', group: 'Overlays' },
    { k: 'vwap', name: 'VWAP', group: 'Overlays' },
    { k: 'vol', name: 'Volume', group: 'Volumes' },
    { k: 'levels', name: 'Prev day / session H/L', group: 'Levels' },
    { k: 'sessions', name: 'Asia / London / NY shading', group: 'Levels' },
  ];
  function openIndDialog(focusUid) {
    closeMenus();
    const I = host.getSettings().ind, fav = host.LS.get('indFav', []), R = window.__rt || {}, Lib = window.IndLib;
    let cat = 'All', open = typeof focusUid === 'string' ? focusUid : null;
    const box = $('indDialog');
    box.innerHTML = `<div class="hd"><b>Indicators</b><input id="indSearch" type="search" placeholder="Search indicators" style="flex:1"><button class="icon-btn" id="indClose"><i data-icon="x"></i></button></div>
      <div class="body" id="indBody"></div>`;
    host.Icons.hydrate(box);
    const body = $('indBody');
    const escH = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const editor = st => { const m = Lib.BY[st.id]; if (!m) return '';
      const ins = m.inputs.map(inp => inp.type === 'select'
        ? `<label class="st-in">${inp.label}<select data-sin="${st.uid}:${inp.key}">${inp.options.map(o => `<option ${String(st.inputs[inp.key]) === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`
        : `<label class="st-in">${inp.label}<input type="number" step="${inp.step}" min="${inp.min}" value="${escH(st.inputs[inp.key] != null ? st.inputs[inp.key] : inp.def)}" data-sin="${st.uid}:${inp.key}"></label>`).join('');
      const cols = m.plots.map(pl => `<label class="st-in">${pl.key}<input type="color" value="${(st.colors && st.colors[pl.key]) || pl.color}" data-scol="${st.uid}:${pl.key}"></label>`).join('');
      return `<div class="st-edit" data-edit="${st.uid}">${ins}${cols}</div>`; };
    const paintLib = () => {
      if (!Lib) return '';
      const q = ($('indSearch').value || '').toLowerCase(), on = (R.studies ? R.studies() : []);
      let h = `<div class="st-cats">${['All'].concat(Lib.CAT).map(c => `<button class="chipbtn ${c === cat ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>`;
      h += `<h4 class="muted">On chart (${on.length})</h4>` + (on.length ? on.map(st => `<div class="st-row" data-uid="${st.uid}"><button class="st-name" data-sopen="${st.uid}">${escH(Lib.label(st))}</button><button class="icon-btn" data-sopen="${st.uid}" title="Settings">⚙</button><button class="icon-btn" data-srm="${st.uid}" title="Remove">×</button></div>${open === st.uid ? editor(st) : ''}`).join('') : '<div class="muted">Nothing yet. Add as many as you like, even the same one twice.</div>');
      const list = Lib.LIST.filter(m => (cat === 'All' || m.cat === cat) && (m.name + ' ' + m.short).toLowerCase().includes(q));
      h += `<h4 class="muted" style="margin-top:12px">Library</h4>` + list.map(m => `<div class="st-row"><button class="st-add" data-lib="${m.id}"><span class="plus">+</span> ${escH(m.name)}</button><span class="muted st-cat">${m.cat}</span></div>`).join('') + (list.length ? '' : '<div class="muted">No match</div>');
      return `<div id="indLib">${h}</div><h4 class="muted" style="margin-top:16px">Classic toggles</h4>`;
    };
    const paint = () => {
      const q = ($('indSearch').value || '').toLowerCase();
      let h = paintLib() + '<h4 class="muted">Favourites</h4>';
      const show = (item, star) => `<div class="ind-row"><button class="icon-btn ${fav.includes(item.k) ? 'on' : ''}" data-fav="${item.k}"><i data-icon="star"></i></button><label class="ck grow"><input type="checkbox" data-k="${item.k}" ${I[item.k] ? 'checked' : ''}> ${item.name}</label></div>`;
      const favItems = IND_CATALOG.filter(x => fav.includes(x.k) && x.name.toLowerCase().includes(q));
      h += favItems.map(x => show(x, true)).join('') || '<div class="muted">Star an indicator to pin it here.</div>';
      const groups = [...new Set(IND_CATALOG.map(x => x.group))];
      for (const g of groups) {
        const rows = IND_CATALOG.filter(x => x.group === g && x.name.toLowerCase().includes(q)); if (!rows.length) continue;
        h += `<h4 class="muted" style="margin-top:12px">${g}</h4>` + rows.map(x => show(x)).join('');
      }
      h += '<h4 class="muted" style="margin-top:12px">Moving averages</h4>';
      (I.ma || []).forEach((m, i) => { h += `<div class="ind-row"><label class="ck"><input type="checkbox" data-ma="${i}" ${m.on ? 'checked' : ''}> ${(m.type || 'ema').toUpperCase()} ${m.len}</label></div>`; });
      body.innerHTML = h; host.Icons.hydrate(body);
    };
    paint();
    box.classList.add('on');
    $('indClose').onclick = () => box.classList.remove('on');
    $('indSearch').oninput = paint;
    body.onclick = ev => {
      const c = ev.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; paint(); return; }
      const ad = ev.target.closest('[data-lib]'); if (ad && R.addStudy) { open = R.addStudy(ad.dataset.lib); paint(); return; }
      const rm = ev.target.closest('[data-srm]'); if (rm && R.removeStudy) { R.removeStudy(rm.dataset.srm); paint(); return; }
      const op = ev.target.closest('[data-sopen]'); if (op) { open = open === op.dataset.sopen ? null : op.dataset.sopen; paint(); return; }
      const fv = ev.target.closest('[data-fav]');
      if (fv) { ev.preventDefault(); let f = host.LS.get('indFav', []); const k = fv.dataset.fav; f = f.includes(k) ? f.filter(x => x !== k) : f.concat(k); host.LS.set('indFav', f); paint(); return; }
    };
    body.onchange = ev => {
      const t = ev.target, settings = host.getSettings();
      if (t.dataset.sin && R.setStudy) { const [uid, key] = t.dataset.sin.split(':'); R.setStudy(uid, { inputs: { [key]: t.type === 'number' ? Number(t.value) : t.value } }); paint(); return; }
      if (t.dataset.scol && R.setStudy) { const [uid, key] = t.dataset.scol.split(':'); R.setStudy(uid, { colors: { [key]: t.value } }); return; }
      if (t.dataset.k) settings.ind[t.dataset.k] = t.checked;
      if (t.dataset.ma) settings.ind.ma[+t.dataset.ma].on = t.checked;
      host.saveSettings(); host.buildIndicatorSeries && host.buildIndicatorSeries(); host.updateIndicators && host.updateIndicators(true); renderObjects();
    };
  }

  function bind(h) {
    host = h;
    renderTplBtn(); renderWatch(); renderAlerts(); renderObjects(); syncToggles();
    if (!document.body.classList.contains('simple')) document.body.classList.add('rp-on');
    const cur = (host.getSettings().look.ctype || 'candles'); const t = CTYPE.find(x => x.id === cur); if (t) $('ctypeLbl').textContent = t.name;
    $('tplBtn').onclick = ev => { ev.stopPropagation(); $('tplMenu').hidden ? openTplMenu($('tplBtn')) : closeMenus(); };
    $('ctypeBtn').onclick = ev => { ev.stopPropagation(); $('ctypeMenu').hidden ? openCtype($('ctypeBtn')) : closeMenus(); };
    $('indBtn') && ($('indBtn').onclick = ev => { ev.preventDefault(); ev.stopPropagation(); openIndDialog(); });
    $('alertBtn') && ($('alertBtn').onclick = () => openPanel('alerts'));
    $('shotBtn') && ($('shotBtn').onclick = snapshot);
    $('fullBtn') && ($('fullBtn').onclick = fullscreen);
    $('wlBtn').onclick = () => { document.body.classList.contains('rp-on') && $('rpWatch') && !$('rpWatch').hidden ? closePanel() : openPanel('watch'); };
    $('alRailBtn').onclick = () => openPanel('alerts');
    $('obBtn').onclick = () => openPanel('objects');
    $('dwBtn') && ($('dwBtn').onclick = () => openPanel('data'));
    $('rpClose').onclick = closePanel;
    $('wlRailBtn') && ($('wlRailBtn').onclick = () => openPanel('watch'));
    $('alAdd') && ($('alAdd').onclick = () => { const p = Number($('alPrice').value); if (!p) return; addAlert(p, $('alNote').value); $('alNote').value = ''; });
    const ss = $('symSearch');
    if (ss) {
      ss.addEventListener('input', () => showSuggest(ss, matchInst(ss.value), pickSymbol));
      ss.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') { ev.preventDefault(); const first = matchInst(ss.value)[0]; if (first) pickSymbol(first.sym); hide($('symSuggest'), true); }
        if (ev.key === 'Escape') { hide($('symSuggest'), true); ss.blur(); }
      });
    }
    const wls = $('wlSearch');
    if (wls) wls.addEventListener('input', () => showSuggest(wls, matchInst(wls.value), sym => {
      const w = loadWL(); if (!w.syms.includes(sym)) w.syms.push(sym); saveWL(w); renderWatch(); refreshQuotes(); hide($('symSuggest'), true); pickSymbol(sym);
    }));
    $('bbRange').onclick = ev => { const b = ev.target.closest('button'); if (b) setRange(b.dataset.r); };
    $('gotoDate').addEventListener('change', ev => goTo(ev.target.value));
    $('bbLog').onclick = toggleLog; $('bbPct').onclick = togglePct; $('bbAuto').onclick = autoFit;
    document.addEventListener('pointerdown', ev => {
      if (ev.target.closest('#tplMenu,#ctypeMenu,#symSuggest,#indDialog,#tplBtn,#ctypeBtn,#symSearch,#wlSearch,#indBtn')) return;
      closeMenus();
    });
    setInterval(() => { if (document.body.classList.contains('rp-on') && !$('rpWatch').hidden) refreshQuotes(); syncToggles(); }, 15000);
    if (!document.body.classList.contains('simple')) openPanel('watch');
  }

  function addCurrentToWatch() {
    const inst = host.getInst && host.getInst(); if (!inst) return false;
    const w = loadWL();
    if (!w.syms.includes(inst.sym)) { w.syms.push(inst.sym); saveWL(w); renderWatch(); if (host.toast) host.toast('info', 'Watchlist', (inst.short || inst.sym) + ' added'); }
    else if (host.toast) host.toast('info', 'Watchlist', (inst.short || inst.sym) + ' is already on the list');
    return true;
  }
  function cycleWatch(dir) {
    const w = loadWL(), inst = host.getInst && host.getInst();
    if (!w.syms || !w.syms.length) return false;
    let i = inst ? w.syms.indexOf(inst.sym) : -1;
    i = (i + (dir >= 0 ? 1 : -1) + w.syms.length) % w.syms.length;
    pickSymbol(w.syms[i]);
    return true;
  }
  function watchlistFocused() {
    const el = document.activeElement;
    return !!(el && el.closest && (el.closest('#rpWatch') || el.closest('#wlBody') || el.id === 'wlSearch'));
  }
  function onTypeSearch(ch) {
    const ss = $('symSearch'); if (!ss) return;
    ss.focus(); ss.value = ch || ''; ss.dispatchEvent && ch === '' && ss.select && ss.select();
    if (ch) showSuggest(ss, matchInst(ch), pickSymbol); else { ss.select && ss.select(); showSuggest(ss, matchInst(ss.value || ''), pickSymbol); }
  }

  root.TVUI = {
    bind, applyTemplate, openTplMenu, openIndDialog, openCtype, setCtype, openPanel, closePanel,
    addAlert, removeAlert, checkAlerts, renderAlerts, renderObjects, renderWatch, refreshQuotes, showDetail, renderTplBtn,
    setRange, goTo, toggleLog, togglePct, autoFit, snapshot, fullscreen, onTypeSearch, closeMenus, addCurrentToWatch, cycleWatch, watchlistFocused, pickSymbol,
    loadWL, loadAL, loadTpl, CTYPE, SECTIONS, DEFAULT_WL
  };
})(window);
