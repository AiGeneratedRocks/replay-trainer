/* Multi-chart layouts (1–8) and compare-symbol overlay. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TVLAY = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  const $ = id => document.getElementById(id);
  const PRESETS = {
    '1':  { n: 1, label: '1 chart' },
    '2h': { n: 2, label: '2 side by side' },
    '2v': { n: 2, label: '2 stacked' },
    '3':  { n: 3, label: '3 charts' },
    '4':  { n: 4, label: '4 charts' },
    '6':  { n: 6, label: '6 charts' },
    '8':  { n: 8, label: '8 charts' }
  };
  const CMP_COLORS = ['#f0b44c', '#4c8dff', '#c77dff', '#36c5f0', '#e8eef8', '#f6465d'];
  let host = null, panes = [], unsub = [];

  function settings() { return (host && host.getSettings()) || {}; }
  function mode() { return (settings().layoutMode) || (settings().look && settings().look.layout === 'dual' ? '2v' : '1'); }
  function sync() { const s = settings(); s.sync = Object.assign({ symbol: true, interval: false, crosshair: true, time: true }, s.sync || {}); return s.sync; }
  function paneList() {
    const s = settings(), n = (PRESETS[mode()] || PRESETS['1']).n;
    s.panes = s.panes || [];
    while (s.panes.length < n) s.panes.push({ sym: null, tf: null });
    s.panes = s.panes.slice(0, Math.max(n, s.panes.length));
    return s.panes;
  }

  function applyGrid() {
    const g = $('chartgrid'); if (!g) return;
    const m = mode();
    g.dataset.lo = m;
    const lbl = $('layoutLbl'); if (lbl) lbl.textContent = String((PRESETS[m] || PRESETS['1']).n);
    const btn = $('layoutBtn'); if (btn) btn.classList.toggle('on', m !== '1');
  }

  function destroyPanes() {
    unsub.forEach(fn => { try { fn(); } catch (e) {} }); unsub = [];
    panes.forEach(p => { try { if (p.chart) p.chart.remove(); } catch (e) {} });
    panes = [];
    const box = $('extraPanes'); if (box) box.innerHTML = '';
  }

  function paneOpts() {
    const L = (settings().look) || {};
    const bg = L.bg || '#131722';
    return {
      autoSize: true,
      layout: { background: { color: bg }, textColor: '#d1d4dc', fontFamily: 'Trebuchet MS, Inter, sans-serif', fontSize: L.fontSize || 11, attributionLogo: false },
      grid: { vertLines: { color: L.gridVColor || '#111826', visible: L.grid !== false }, horzLines: { color: L.gridHColor || '#111826', visible: L.grid !== false } },
      rightPriceScale: { borderColor: '#1f2839', scaleMargins: { top: 0.08, bottom: 0.12 } },
      timeScale: { borderColor: '#1f2839', timeVisible: true, secondsVisible: false, rightOffset: 8, barSpacing: 7,
        tickMarkFormatter: (time, type) => (window.__rt && window.__rt.tickLabel ? window.__rt.tickLabel(time, type) : '') },
      localization: { timeFormatter: t => (window.__rt && window.__rt.timeLabel ? window.__rt.timeLabel(t) : '') },
      crosshair: { mode: 0 }
    };
  }

  async function fillPane(p, i) {
    const s = settings(), inst = host.getInst && host.getInst(), mainTf = s.tf || 60;
    const want = paneList()[i] || {};
    const sym = want.sym || (inst && inst.sym);
    const tf = want.tf || mainTf;
    p.meta = { sym, tf };
    const h = p.el.querySelector('.cp-h');
    if (h) h.innerHTML = `<b>${sym || '—'}</b><span class="muted">${host.tfName ? host.tfName(tf) : tf}</span>`;
    if (!sym || !host.rowsForSymbol) { try { p.series.setData([]); } catch (e) {} return; }
    const now = (host.nowT && host.nowT()) || Math.floor(Date.now() / 1000);
    const rows = await host.rowsForSymbol(sym, now, 4000);
    const raw = rows || [];
    const bars = raw.map(b => (b && b.t != null) ? b : { t: b.time || (Array.isArray(b) ? b[0] : 0), o: b.o != null ? b.o : b[1], h: b.h != null ? b.h : b[2], l: b.l != null ? b.l : b[3], c: b.c != null ? b.c : b[4], v: b.v != null ? b.v : b[5] }).filter(b => b.t <= now);
    const agg = host.E ? host.E.aggregate(bars, tf) : bars;
    const pts = agg.map(b => b.c != null ? { time: b.t, open: b.o, high: b.h, low: b.l, close: b.c } : b);
    try { p.series.setData(pts); if (pts.length) p.chart.timeScale().setVisibleLogicalRange({ from: pts.length - 110, to: pts.length + 10 }); } catch (e) {}
  }

  function bindSync(p) {
    const s = sync();
    if (s.crosshair && host.getChart) {
      const un = p.chart.subscribeCrosshairMove(param => {
        if (p._syncing || !param || param.time == null) return;
        const main = host.getChart();
        if (main && main !== p.chart) {
          try { main.setCrosshairPosition && param.seriesData && main.setCrosshairPosition(undefined, param.time, undefined); } catch (e) {}
        }
        panes.forEach(o => {
          if (o === p || o._syncing) return;
          o._syncing = true;
          try { if (param.point) o.chart.setCrosshairPosition(undefined, param.time, o.series); } catch (e) {}
          o._syncing = false;
        });
      });
      if (typeof un === 'function') unsub.push(un);
    }
    if (s.time && host.getChart) {
      const main = host.getChart();
      if (main) {
        const un2 = main.timeScale().subscribeVisibleLogicalRangeChange(range => {
          if (!range) return;
          // map by time if possible; otherwise skip secondary
          try {
            const vr = main.timeScale().getVisibleRange();
            if (!vr) return;
            panes.forEach(o => { try { o.chart.timeScale().setVisibleRange(vr); } catch (e) {} });
          } catch (e) {}
        });
        if (typeof un2 === 'function') unsub.push(un2);
      }
    }
  }

  async function rebuild() {
    if (!host || !window.LightweightCharts) return;
    applyGrid();
    destroyPanes();
    const n = (PRESETS[mode()] || PRESETS['1']).n;
    const box = $('extraPanes'); if (!box) return;
    for (let i = 1; i < n; i++) {
      const el = document.createElement('div');
      el.className = 'cpane';
      el.innerHTML = `<div class="cp-h"></div><button type="button" class="pane-max-btn" data-pmax="${i}" title="Maximize pane">⛶</button><div class="cp-chart" id="cpChart${i}"></div>`;
      box.appendChild(el);
      const chart = LightweightCharts.createChart(el.querySelector('.cp-chart'), paneOpts());
      const L = (settings().look) || {};
      const series = chart.addSeries(LightweightCharts.CandlestickSeries, { upColor: L.up || '#2ebd85', downColor: L.dn || '#f6465d', wickUpColor: L.upWick || L.up || '#2ebd85', wickDownColor: L.dnWick || L.dn || '#f6465d', borderVisible: false });
      const p = { el, chart, series, i };
      panes.push(p);
      bindSync(p);
      el.querySelector('[data-pmax]').onclick = ev => { ev.stopPropagation(); toggleMax(i); };
      el.addEventListener('dblclick', ev => { if (ev.target.closest('.pane-max-btn, .cp-h')) return; toggleMax(i); });
      fillPane(p, i);
    }
    hookMainCrosshair();
    applyMax();
  }

  function hookMainCrosshair() {
    const main = host.getChart && host.getChart();
    if (!main || !sync().crosshair) return;
    const un = main.subscribeCrosshairMove(param => {
      if (!param || param.time == null) return;
      panes.forEach(o => {
        if (o._syncing) return;
        o._syncing = true;
        try { o.chart.setCrosshairPosition(undefined, param.time, o.series); } catch (e) {}
        o._syncing = false;
      });
    });
    if (typeof un === 'function') unsub.push(un);
  }


  function applyMax() {
    const s = settings();
    const i = s.paneMax;
    const grid = $('chartgrid'); if (!grid) return;
    grid.classList.toggle('pane-max', i != null);
    const main = $('chartarea');
    if (main) {
      main.classList.toggle('is-max', i === 0);
      const btn = $('paneMaxBtn'); if (btn) { btn.hidden = mode() === '1'; btn.textContent = i === 0 ? '⛶' : '⛶'; btn.title = i === 0 ? 'Restore pane' : 'Maximize pane'; }
    }
    panes.forEach((p, k) => p.el && p.el.classList.toggle('is-max', i === k + 1));
    document.querySelectorAll('.pane-max-btn').forEach(b => b.classList.toggle('on', String(s.paneMax) === (b.id === 'paneMaxBtn' ? '0' : b.dataset.pmax)));
  }
  function toggleMax(i) {
    const s = settings();
    if (mode() === '1') return false;
    s.paneMax = (s.paneMax === i) ? null : i;
    if (host.saveSettings) host.saveSettings();
    applyMax();
    try { if (host.getChart) host.getChart().timeScale().fitContent && host.getChart().applyOptions({}); } catch (e) {}
    return true;
  }
  function setMode(m) {
    const s = settings();
    s.layoutMode = PRESETS[m] ? m : '1'; s.paneMax = null;
    if (s.look) s.look.layout = (s.layoutMode === '2v' || s.layoutMode === '2h') ? 'dual' : 'single';
    if (host.saveSettings) host.saveSettings();
    closeMenus();
    rebuild();
    if (host.applyLook) try { host.applyLook(); } catch (e) {}
  }

  function onMainSymbol(sym) {
    if (!sync().symbol) return;
    const list = paneList();
    list.forEach(p => { p.sym = sym; });
    panes.forEach((p, i) => fillPane(p, i + 1));
  }
  function onMainInterval(tf) {
    if (!sync().interval) return;
    paneList().forEach(p => { p.tf = tf; });
    panes.forEach((p, i) => fillPane(p, i + 1));
  }
  function refreshPanes() { panes.forEach((p, i) => fillPane(p, i + 1)); }
  let paneFocus = 0;
  function cycle(dir) {
    const n = (PRESETS[mode()] || PRESETS['1']).n;
    if (n <= 1) return false;
    paneFocus = (paneFocus + (dir >= 0 ? 1 : -1) + n) % n;
    const grid = document.getElementById('chartgrid');
    if (grid) grid.dataset.focus = String(paneFocus);
    document.querySelectorAll('#chartarea, #extraPanes .cpane, #chartgrid .cpane').forEach((el, i) => el.classList.toggle('pane-on', i === paneFocus));
    const main = document.getElementById('chartarea') || document.getElementById('chart');
    if (main) main.classList.toggle('pane-on', paneFocus === 0);
    panes.forEach((p, i) => p.el && p.el.classList.toggle('pane-on', i + 1 === paneFocus));
    return true;
  }

  function openLayoutMenu(anchor) {
    const menu = $('layoutMenu'); if (!menu) return;
    const s = sync(), m = mode();
    const ico = key => {
      const n = PRESETS[key].n;
      if (key === '2h') return '<span class="grid-ico" style="grid-template-columns:1fr 1fr"><i></i><i></i></span>';
      if (key === '2v') return '<span class="grid-ico" style="grid-template-rows:1fr 1fr"><i></i><i></i></span>';
      const cols = key === '6' ? 3 : key === '8' ? 4 : key === '1' ? 1 : 2;
      const cells = Array.from({ length: n }, () => '<i></i>').join('');
      return `<span class="grid-ico" style="grid-template-columns:repeat(${cols},1fr)">${cells}</span>`;
    };
    menu.innerHTML = Object.keys(PRESETS).map(k => `<button type="button" data-lo="${k}" class="${k === m ? 'on' : ''}">${ico(k)} ${PRESETS[k].label}</button>`).join('') +
      `<div class="sync">
        <label><input type="checkbox" data-sy="symbol" ${s.symbol ? 'checked' : ''}> Sync symbol</label>
        <label><input type="checkbox" data-sy="interval" ${s.interval ? 'checked' : ''}> Sync interval</label>
        <label><input type="checkbox" data-sy="crosshair" ${s.crosshair ? 'checked' : ''}> Sync crosshair</label>
        <label><input type="checkbox" data-sy="time" ${s.time ? 'checked' : ''}> Sync time</label>
      </div>`;
    const r = (anchor || $('layoutBtn')).getBoundingClientRect();
    menu.hidden = false;
    menu.style.left = Math.min(r.left, innerWidth - 260) + 'px';
    menu.style.top = (r.bottom + 4) + 'px';
    menu.onclick = ev => {
      const b = ev.target.closest('[data-lo]');
      if (b) { setMode(b.dataset.lo); return; }
      const ck = ev.target.closest('[data-sy]');
      if (ck) { sync()[ck.dataset.sy] = ck.checked; if (host.saveSettings) host.saveSettings(); rebuild(); }
    };
  }
  function closeMenus() { const m = $('layoutMenu'); if (m) m.hidden = true; const c = $('cmpMenu'); if (c) c.hidden = true; }

  /* ---------- compare ---------- */
  function compares() {
    const s = settings();
    s.compare = Array.isArray(s.compare) ? s.compare : [];
    return s.compare;
  }
  function openCompare(anchor) {
    const menu = $('cmpMenu'); if (!menu || !host) return;
    const insts = (host.insts && host.insts()) || [];
    const cur = compares();
    menu.innerHTML = `<input id="cmpQ" type="search" placeholder="Add symbol to compare">
      <div id="cmpHits"></div>
      ${cur.length ? cur.map((c, i) => `<div class="cmp-row"><span style="color:${c.color}">●</span><span class="grow">${c.sym}</span><button data-rm="${i}" type="button">×</button></div>`).join('') : '<div class="muted" style="padding:8px 12px">Overlay another symbol on a percent scale.</div>'}`;
    const r = (anchor || $('cmpBtn')).getBoundingClientRect();
    menu.hidden = false;
    menu.style.left = r.left + 'px';
    menu.style.top = (r.bottom + 4) + 'px';
    const q = $('cmpQ'), hits = $('cmpHits');
    const renderHits = () => {
      const v = (q.value || '').trim().toLowerCase();
      const list = insts.filter(i => !v || (i.sym + ' ' + (i.name || '') + ' ' + (i.short || '')).toLowerCase().includes(v)).slice(0, 12);
      hits.innerHTML = list.map(i => `<button type="button" class="cmp-row" data-add="${i.sym}">${i.short || i.sym} <span class="muted">${i.name || ''}</span></button>`).join('');
    };
    if (q) { q.oninput = renderHits; q.focus(); renderHits(); }
    menu.onclick = ev => {
      const add = ev.target.closest('[data-add]');
      if (add) { addCompare(add.dataset.add); closeMenus(); return; }
      const rm = ev.target.closest('[data-rm]');
      if (rm) { compares().splice(+rm.dataset.rm, 1); if (host.saveSettings) host.saveSettings(); if (host.updateCompare) host.updateCompare(); openCompare(anchor); }
    };
  }
  function addCompare(sym) {
    const cur = compares();
    if (cur.some(c => c.sym === sym)) return;
    cur.push({ sym, color: CMP_COLORS[cur.length % CMP_COLORS.length], on: true });
    if (host.saveSettings) host.saveSettings();
    if (host.updateCompare) host.updateCompare();
  }
  function removeCompare(sym) {
    const cur = compares();
    const i = cur.findIndex(c => c.sym === sym);
    if (i >= 0) { cur.splice(i, 1); if (host.saveSettings) host.saveSettings(); if (host.updateCompare) host.updateCompare(); }
  }

  function bind(h) {
    host = h;
    settings().layoutMode = settings().layoutMode || (settings().look && settings().look.layout === 'dual' ? '2v' : '1');
    settings().sync = sync();
    settings().compare = compares();
    applyGrid();
    $('layoutBtn') && ($('layoutBtn').onclick = ev => { ev.stopPropagation(); const m = $('layoutMenu'); if (m && !m.hidden) closeMenus(); else openLayoutMenu($('layoutBtn')); });
    $('cmpBtn') && ($('cmpBtn').onclick = ev => { ev.stopPropagation(); const m = $('cmpMenu'); if (m && !m.hidden) closeMenus(); else openCompare($('cmpBtn')); });
    document.addEventListener('pointerdown', ev => {
      if (!ev.target.closest('#layoutMenu,#layoutBtn,#cmpMenu,#cmpBtn')) closeMenus();
    });
    // rebuild extra panes after charts exist
    setTimeout(() => { if (mode() !== '1') rebuild(); }, 400);
  }

  return { bind, setMode, mode, rebuild, refreshPanes, onMainSymbol, onMainInterval, openLayoutMenu, openCompare, addCompare, removeCompare, compares, closeMenus, cycle, toggleMax, applyMax, PRESETS };
}));
