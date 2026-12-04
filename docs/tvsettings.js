/* TradingView-style chart / indicator / drawing settings. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TVSET = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  const $ = id => document.getElementById(id);
  const LOOK = {
    up: '#089981', dn: '#f23645',
    upBorder: '#089981', dnBorder: '#f23645',
    upWick: '#089981', dnWick: '#f23645',
    bodyOn: true, borderOn: false, wickOn: true,
    colorOnPrevClose: false,
    precision: 'default',
    statusTitle: true, statusOHLC: true, statusChg: true, statusVol: false,
    statusIndTitle: true, statusIndArgs: false, statusIndVal: true,
    priceLabel: true, highLow: false, countdown: false, indLabels: true,
    scale: 'log', log: true, lockRatio: false, scaleSide: 'right', invert: false,
    bg: '#131722', bg2: '#131722', bgGrad: false,
    grid: true, gridVert: true, gridHorz: true,
    gridVColor: '#2a2e39', gridHColor: '#2a2e39',
    crossColor: '#758696', crossStyle: 0, crossWidth: 1,
    watermark: false, watermarkOp: 12, fontSize: 12,
    marginTop: 10, marginBottom: 16, rightOffset: 12,
    buySellBtns: true, orderLines: true, execMarkers: true,
    alertColor: '#f0b44c', alertWidth: 1, alertStyle: 1,
    alertLines: true, alertLabels: true, alertExtend: true,
    alertOnlyActive: false, alertOnlySymbol: true, alertToast: true, alertSound: true, alertOnce: true,
    evEarn: false, evDiv: false, evSplit: false, evNews: false, evIdeas: false,
    grid: true, layout: 'single', tf2: 900, ctype: 'candles'
  };
  const TABS = [
    ['symbol', 'Symbol'],
    ['status', 'Status line'],
    ['scales', 'Scales and lines'],
    ['canvas', 'Canvas'],
    ['trading', 'Trading'],
    ['alerts', 'Alerts'],
    ['events', 'Events'],
    ['replay', 'Replay']
  ];
  const LINE_STYLES = [[0, 'Solid'], [1, 'Dashed'], [2, 'Dotted']];
  const PREC = [['default', 'Default'], ...[0,1,2,3,4,5,6,7,8].map(n => [String(n), String(n)])];
  const HOST = () => window.__rt || {};

  function hex(c, fb) {
    const s = String(c || fb || '#888888');
    const m = s.match(/#([0-9a-fA-F]{6})/);
    if (m) return '#' + m[1].toLowerCase();
    const r = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (r) return '#' + [r[1], r[2], r[3]].map(n => ('0' + Number(n).toString(16)).slice(-2)).join('');
    return fb || '#888888';
  }
  function mergeLook(L) { return Object.assign({}, LOOK, L || {}); }
  function settings() { return HOST().settings || {}; }
  function save() { if (HOST().saveSettings) HOST().saveSettings(); else if (window.saveSettings) window.saveSettings(); }
  function apply() {
    const h = HOST();
    if (typeof window.applyLook === 'function') window.applyLook();
    else if (h.applyLook) h.applyLook();
    if (typeof window.refresh === 'function') window.refresh();
    if (typeof window.applyCosts === 'function') window.applyCosts();
    if (typeof window.updateTicketInfo === 'function') window.updateTicketInfo();
    if (typeof window.updateLegend === 'function') window.updateLegend();
    if (typeof window.updateIndicators === 'function') window.updateIndicators(true);
  }
  function prow(label, ctl) { return `<div class="prow"><span>${label}</span><div class="ctl">${ctl}</div></div>`; }
  function col(id, v) { return `<input type="color" id="${id}" value="${hex(v)}">`; }
  function ck(id, on) { return `<input type="checkbox" id="${id}" ${on ? 'checked' : ''}>`; }
  function num(id, v, step, min, max) {
    return `<input class="n" type="number" id="${id}" value="${v}" step="${step || 'any'}"${min != null ? ` min="${min}"` : ''}${max != null ? ` max="${max}"` : ''}>`;
  }
  function sel(id, opts, v) {
    return `<select id="${id}">${opts.map(o => `<option value="${o[0]}" ${String(o[0]) === String(v) ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`;
  }

  function rsiLevels(I) {
    const lv = (I && I.rsiLevels && I.rsiLevels.length) ? I.rsiLevels : [36, 46, 56, 65];
    const st = (I && I.rsiLevelStyle) || [];
    return lv.map((x, i) => {
      const base = (x && typeof x === 'object')
        ? { v: Number(x.v), color: x.color, style: x.style, width: x.width, label: x.label !== false }
        : { v: Number(x), color: null, style: 2, width: 1, label: true };
      return Object.assign({}, base, st[i] || {});
    });
  }
  function levelValues(list) { return list.map(x => (x && typeof x === 'object') ? Number(x.v) : Number(x)).filter(n => isFinite(n)); }
  function visibleOnTf(vis, tf) {
    if (!vis) return true;
    if (vis.from && tf < vis.from) return false;
    if (vis.to && tf > vis.to) return false;
    return true;
  }
  function plotStyle(I, id, def) {
    I.style = I.style || {};
    return Object.assign({}, def || {}, I.style[id] || {});
  }
  const VIS_OPTS = [
    [0, 'Any'],
    [60, '1 minute'], [180, '3 minutes'], [300, '5 minutes'], [900, '15 minutes'],
    [3600, '1 hour'], [14400, '4 hours'], [86400, '1 day'], [604800, '1 week'], [2592000, '1 month']
  ];

  /* ---------- chart settings ---------- */
  let chartTab = 'symbol';
  function ctlCheck(id, value) { return { id: id, type: 'checkbox', value: !!value }; }
  function ctlColor(id, value, label) {
    const c = { id: id, type: 'color', value: hex(value) };
    if (label) c.label = label;
    return c;
  }
  function ctlNum(id, value, step, min, max, label) {
    const c = { id: id, type: 'number', value: Number(value) };
    if (step != null) c.step = step;
    if (min != null) c.min = min;
    if (max != null) c.max = max;
    if (label) c.label = label;
    return c;
  }
  function ctlSelect(id, value, options, label) {
    const c = { id: id, type: 'select', value: value == null ? '' : String(value), options: options.map(o => [String(o[0]), String(o[1])]) };
    if (label) c.label = label;
    return c;
  }
  function ctlSeg(id, value, options) {
    return { id: id, type: 'segmented', value: String(value), options: options.map(o => [String(o[0]), String(o[1])]) };
  }
  function row(label, controls, hint) {
    const r = { label: label, controls: controls || [] };
    if (hint) r.hint = hint;
    return r;
  }
  function section(title, rows) { return { title: title, rows: rows }; }

  function chartSections(tab) {
    const S = settings(), L = mergeLook(S.look), c = S.costs || {};
    const zones = (typeof window !== 'undefined' && window.TZS) || ['America/Chicago', 'America/New_York', 'UTC'];
    if (tab === 'symbol') {
      return [
        section('Candle colours', [
          row('Body', [ctlCheck('lkBodyOn', L.bodyOn !== false), ctlColor('lkUp', L.up, 'Up'), ctlColor('lkDn', L.dn, 'Down')]),
          row('Borders', [ctlCheck('lkBorderOn', !!L.borderOn), ctlColor('lkUpBorder', L.upBorder || L.up, 'Up'), ctlColor('lkDnBorder', L.dnBorder || L.dn, 'Down')]),
          row('Wick', [ctlCheck('lkWickOn', L.wickOn !== false), ctlColor('lkUpWick', L.upWick || L.up, 'Up'), ctlColor('lkDnWick', L.dnWick || L.dn, 'Down')]),
          row('Color bars based on previous close', [ctlCheck('lkPrev', !!L.colorOnPrevClose)])
        ]),
        section('Precision & timezone', [
          row('Precision', [ctlSelect('lkPrec', L.precision == null ? 'default' : String(L.precision), PREC)]),
          row('Time zone', [ctlSelect('lkTz', S.tz || zones[0], zones.map(z => [z, z]))])
        ])
      ];
    }
    if (tab === 'status') {
      return [
        section('Status line', [
          row('Title (symbol name)', [ctlCheck('stTitle', L.statusTitle !== false)]),
          row('Open, high, low, close', [ctlCheck('stOHLC', L.statusOHLC !== false)]),
          row('Change (value / %)', [ctlCheck('stChg', L.statusChg !== false)]),
          row('Volume', [ctlCheck('stVol', !!L.statusVol)])
        ]),
        section('Indicator values', [
          row('Indicator titles', [ctlCheck('stIndT', L.statusIndTitle !== false)]),
          row('Indicator arguments', [ctlCheck('stIndA', !!L.statusIndArgs)]),
          row('Indicator values', [ctlCheck('stIndV', L.statusIndVal !== false)])
        ])
      ];
    }
    if (tab === 'scales') {
      const mode = L.scale || (L.log ? 'log' : 'regular');
      return [
        section('Labels', [
          row('Label last price on price scale', [ctlCheck('scLab', L.priceLabel !== false)]),
          row('High and low price labels', [ctlCheck('scHL', !!L.highLow)]),
          row('Countdown to bar close', [ctlCheck('scCd', !!L.countdown)]),
          row('Indicator names on the price scale', [ctlCheck('scInd', L.indLabels !== false)])
        ]),
        section('Scale modes', [
          row('Scale', [ctlSelect('scMode', mode, [['regular', 'Regular'], ['log', 'Logarithmic'], ['pct', 'Percent'], ['index', 'Indexed to 100']])]),
          row('Lock price to bar ratio', [ctlCheck('scLock', !!L.lockRatio)]),
          row('Invert scale', [ctlCheck('scInv', !!L.invert)]),
          row('Scale placement', [ctlSelect('scSide', L.scaleSide || 'right', [['right', 'Right'], ['left', 'Left'], ['both', 'Both'], ['hidden', 'Auto / hidden']])])
        ])
      ];
    }
    if (tab === 'canvas') {
      const bg = [ctlSelect('cvBgT', L.bgGrad ? 'gradient' : 'solid', [['solid', 'Solid'], ['gradient', 'Gradient']]), ctlColor('cvBg', L.bg)];
      if (L.bgGrad) bg.push(ctlColor('cvBg2', L.bg2 || L.bg, 'Second'));
      return [
        section('Background', [row('Background', bg)]),
        section('Grid lines', [
          row('Vert grid', [ctlCheck('cvGV', L.gridVert !== false && L.grid !== false), ctlColor('cvGVc', L.gridVColor)]),
          row('Horz grid', [ctlCheck('cvGH', L.gridHorz !== false && L.grid !== false), ctlColor('cvGHc', L.gridHColor)])
        ]),
        section('Crosshair', [
          row('Crosshair', [
            ctlColor('cvXh', L.crossColor),
            ctlSelect('cvXhS', L.crossStyle || 0, LINE_STYLES),
            ctlSelect('cvXhW', L.crossWidth || 1, [[1, '1'], [2, '2'], [3, '3'], [4, '4']])
          ])
        ]),
        section('Watermark & typography', [
          row('Watermark (symbol)', [ctlCheck('cvWm', !!L.watermark), ctlNum('cvWmO', L.watermarkOp == null ? 12 : L.watermarkOp, 1, 1, 80, 'Opacity')]),
          row('Scales font size', [ctlSelect('cvFs', L.fontSize || 12, [[10, '10'], [11, '11'], [12, '12'], [13, '13'], [14, '14'], [16, '16']])]),
          row('Top margin %', [ctlNum('cvMT', L.marginTop == null ? 10 : L.marginTop, 1, 0, 40)]),
          row('Bottom margin %', [ctlNum('cvMB', L.marginBottom == null ? 16 : L.marginBottom, 1, 0, 40)]),
          row('Right offset (bars)', [ctlNum('cvRO', L.rightOffset == null ? 12 : L.rightOffset, 1, 0, 80)])
        ])
      ];
    }
    if (tab === 'trading') {
      return [section('Trading', [
        row('Buy / Sell buttons', [ctlCheck('trBS', L.buySellBtns !== false)]),
        row('Order and position lines', [ctlCheck('trOL', L.orderLines !== false)]),
        row('Executions (trade markers)', [ctlCheck('trEx', L.execMarkers !== false)]),
        row('', [], 'The order ticket on the right is the replay trainer ticket. These switches hide its buy/sell buttons, position lines, and fill markers, the same way Supercharts does.')
      ])];
    }
    if (tab === 'alerts') {
      return [section('Alerts', [
        row('Show alert lines on the chart', [ctlCheck('alLines', L.alertLines !== false)]),
        row('Show labels', [ctlCheck('alLab', L.alertLabels !== false)]),
        row('Extend lines', [ctlCheck('alExt', L.alertExtend !== false)]),
        row('Only active (unfired) alerts', [ctlCheck('alAct', !!L.alertOnlyActive)]),
        row('Only this symbol', [ctlCheck('alSym', L.alertOnlySymbol !== false)]),
        row('Toast when an alert fires', [ctlCheck('alToast', L.alertToast !== false)]),
        row('Sound when an alert fires', [ctlCheck('alSnd', L.alertSound !== false)]),
        row('Fire once, then disable', [ctlCheck('alOnce', L.alertOnce !== false)]),
        row('Alert line colour', [ctlColor('alCol', L.alertColor || '#f0b44c')]),
        row('Line width', [ctlNum('alW', L.alertWidth || 1, 1, 1, 4)]),
        row('Line style', [ctlSelect('alSt', L.alertStyle || 1, LINE_STYLES)]),
        row('', [], 'Create alerts from the bell on the right rail, the header bell, or right-click the chart. Lines, toasts and sound follow these switches.')
      ])];
    }
    if (tab === 'events') {
      const status = (window.__rt && typeof window.__rt.describeEvents === 'function') ? window.__rt.describeEvents() : '';
      return [section('Events', [
        row('Earnings', [ctlCheck('evEarn', !!L.evEarn)]),
        row('Dividends', [ctlCheck('evDiv', !!L.evDiv)]),
        row('Splits', [ctlCheck('evSplit', !!L.evSplit)]),
        row('News', [ctlCheck('evNews', !!L.evNews)]),
        row('Ideas', [ctlCheck('evIdeas', !!L.evIdeas)]),
        row('Status', [], status),
        row('', [], 'Earnings, dividends and splits come from the public Yahoo Finance event list when the instrument has a Yahoo symbol (futures such as ES, NQ, CL, GC). Crypto, spot forex and most CFDs have no corporate calendar, so those flags stay empty. News and ideas have no public feed without an API key, so those lists stay honestly empty.')
      ])];
    }
    const labels = (typeof window !== 'undefined' && window.COST_LBL) || { crypto: ['Crypto', '% / side'], forex: ['Forex', '$ / lot'], futures: ['Futures', '$ / contract'], cfd: ['CFD', '$ / unit'] };
    const modes = c.modes || {};
    const fd = Object.assign({ on: false, rate: 0.01, every: 8, mode: 'perp' }, c.funding || {});
    const modeOpts = [['pct', '% of notional / side'], ['unit', '$ per contract / lot / side']];
    const costRows = Object.keys(labels).map(k => {
      const m = modes[k] || (k === 'crypto' ? 'pct' : 'unit');
      return row(labels[k][0], [
        ctlNum('c-' + k, c[k] != null ? c[k] : 0, 0.01, 0, null, 'Amount'),
        ctlSelect('cm-' + k, m, modeOpts, 'Mode')
      ]);
    });
    const listed = (typeof window !== 'undefined' && window.Intervals && typeof window.Intervals.allTime === 'function') ? window.Intervals.allTime() : null;
    const tfOpts = listed
      ? listed.filter(it => it && it.sec).map(it => [it.sec, it.label || window.Intervals.name(it.sec)])
      : [[60, '1m'], [180, '3m'], [300, '5m'], [900, '15m'], [3600, '1h'], [86400, '1D']];
    return [
      section('Trading costs', [
        row('Charge commissions', [ctlCheck('cOn', !!(c && c.on))]),
        ...costRows,
        row('Crypto overnight funding', [ctlCheck('fOn', !!fd.on)]),
        row('Funding rate', [
          ctlNum('fRate', fd.rate, 0.01, null, null, 'Rate %'),
          ctlNum('fEvery', fd.every, 1, 1, null, 'Every (hours)'),
          ctlSelect('fMode', fd.mode === 'fee' ? 'fee' : 'perp', [['perp', 'Perp (longs pay, shorts get)'], ['fee', 'Swap fee (both sides pay)']], 'Mode')
        ]),
        row('', [], 'A prop challenge with its own fees (Breakout 0.04%/side, Tradeify 247 and Breakout 0.033%/day swap) uses those while it runs. The session summary and journal show gross P&L, spread, commission, funding and net.'),
        row('Spread × typical', [ctlSeg('sprSeg', (c.spread || 0), [[0, 'Off'], [1, '1×'], [1.5, '1.5×'], [2, '2×'], [3, '3×']])])
      ]),
      section('Layout', [
        row('Charts', [ctlSeg('lkLay', L.layout === 'dual' ? 'dual' : 'single', [['single', '1 chart'], ['dual', '2 charts']])]),
        row('Second chart interval', [ctlSelect('lkTf2', L.tf2 == null ? 900 : L.tf2, tfOpts)]),
        row('', [], 'This Replay tab is only in the trainer (commissions, spread, 1-or-2 charts). Everything else matches Supercharts chart settings.')
      ])
    ];
  }

  function schema(tab) {
    if (tab) chartTab = tab;
    return {
      tab: chartTab,
      tabs: TABS.map(([id, name]) => ({ id: id, name: name })),
      sections: chartSections(chartTab)
    };
  }

  function fundingBag() {
    const c = settings().costs;
    if (!c) return null;
    c.funding = Object.assign({ on: false, rate: 0.01, every: 8, mode: 'perp' }, c.funding || {});
    return c.funding;
  }
  function flag(key) {
    return v => { settings().look[key] = !!v; };
  }
  function eventFlag(key) {
    return v => {
      settings().look[key] = !!v;
      if (window.__rt && window.__rt.loadEvents) window.__rt.loadEvents();
    };
  }
  const HANDLERS = {
    lkBodyOn: flag('bodyOn'),
    lkUp: v => { settings().look.up = v; },
    lkDn: v => { settings().look.dn = v; },
    lkBorderOn: flag('borderOn'),
    lkUpBorder: v => { settings().look.upBorder = v; },
    lkDnBorder: v => { settings().look.dnBorder = v; },
    lkWickOn: flag('wickOn'),
    lkUpWick: v => { settings().look.upWick = v; },
    lkDnWick: v => { settings().look.dnWick = v; },
    lkPrev: v => {
      settings().look.colorOnPrevClose = !!v;
      if (typeof window.setChartData === 'function' && window.__rt && window.__rt.S) window.setChartData();
    },
    lkPrec: v => {
      settings().look.precision = v === 'default' ? 'default' : +v;
      if (window.__rt && window.__rt.remakeSeries) window.__rt.remakeSeries();
    },
    lkTz: v => { settings().tz = v; },
    stTitle: flag('statusTitle'),
    stOHLC: flag('statusOHLC'),
    stChg: flag('statusChg'),
    stVol: flag('statusVol'),
    stIndT: flag('statusIndTitle'),
    stIndA: flag('statusIndArgs'),
    stIndV: flag('statusIndVal'),
    scLab: flag('priceLabel'),
    scHL: flag('highLow'),
    scCd: v => { settings().look.countdown = !!v; updateCountdown(); },
    scInd: flag('indLabels'),
    scMode: v => { const L = settings().look; L.scale = v; L.log = v === 'log'; L.logTouched = true; },
    scLock: flag('lockRatio'),
    scInv: flag('invert'),
    scSide: v => { settings().look.scaleSide = v; },
    cvBgT: v => { settings().look.bgGrad = v === 'gradient'; },
    cvBg: v => { settings().look.bg = v; },
    cvBg2: v => { settings().look.bg2 = v; },
    cvGV: v => { const L = settings().look; L.gridVert = !!v; L.grid = !!(L.gridVert || L.gridHorz); },
    cvGH: v => { const L = settings().look; L.gridHorz = !!v; L.grid = !!(L.gridVert || L.gridHorz); },
    cvGVc: v => { settings().look.gridVColor = v; },
    cvGHc: v => { settings().look.gridHColor = v; },
    cvXh: v => { settings().look.crossColor = v; },
    cvXhS: v => { settings().look.crossStyle = +v; },
    cvXhW: v => { settings().look.crossWidth = +v; },
    cvWm: flag('watermark'),
    cvWmO: v => { settings().look.watermarkOp = +v; },
    cvFs: v => { settings().look.fontSize = +v; },
    cvMT: v => { settings().look.marginTop = +v; },
    cvMB: v => { settings().look.marginBottom = +v; },
    cvRO: v => { settings().look.rightOffset = +v; },
    trBS: flag('buySellBtns'),
    trOL: flag('orderLines'),
    trEx: flag('execMarkers'),
    alCol: v => { settings().look.alertColor = v; },
    alW: v => { settings().look.alertWidth = +v || 1; },
    alSt: v => { settings().look.alertStyle = +v; },
    alLines: flag('alertLines'),
    alLab: flag('alertLabels'),
    alExt: flag('alertExtend'),
    alAct: flag('alertOnlyActive'),
    alSym: flag('alertOnlySymbol'),
    alToast: flag('alertToast'),
    alSnd: flag('alertSound'),
    alOnce: flag('alertOnce'),
    evEarn: eventFlag('evEarn'),
    evDiv: eventFlag('evDiv'),
    evSplit: eventFlag('evSplit'),
    evNews: eventFlag('evNews'),
    evIdeas: eventFlag('evIdeas'),
    cOn: v => { const c = settings().costs; if (c) c.on = !!v; },
    fOn: v => { const f = fundingBag(); if (f) f.on = !!v; },
    fRate: v => { const f = fundingBag(); if (f) f.rate = Number(v); },
    fEvery: v => { const f = fundingBag(); if (f) f.every = Number(v); },
    fMode: v => { const f = fundingBag(); if (f) f.mode = v; },
    sprSeg: v => { const c = settings().costs; if (c) c.spread = Number(v); },
    lkLay: v => { settings().look.layout = v; },
    lkTf2: v => { settings().look.tf2 = +v; }
  };

  function set(id, value) {
    const S = settings();
    if (!S.look) return schema();
    const c = S.costs;
    let applied = false;
    if (HANDLERS[id]) { HANDLERS[id](value); applied = true; }
    else if (c && id.indexOf('c-') === 0) {
      const v = Number(value);
      if (v >= 0) { c[id.slice(2)] = v; applied = true; }
    } else if (c && id.indexOf('cm-') === 0) {
      c.modes = Object.assign({}, c.modes || {}, { [id.slice(3)]: value });
      applied = true;
    }
    if (applied) { save(); apply(); }
    return schema();
  }

  function templates() {
    try { return JSON.parse(localStorage.getItem('rt-chartTpl') || '[]'); } catch (e) { return []; }
  }
  function saveTemplates(arr) { try { localStorage.setItem('rt-chartTpl', JSON.stringify(arr)); } catch (e) {} }
  function saveTemplate(name) {
    const n = String(name || '').trim();
    if (!n) return templates();
    const S = settings();
    const arr = templates();
    arr.push({ name: n, look: JSON.parse(JSON.stringify(S.look || {})), tz: S.tz });
    saveTemplates(arr);
    return templates();
  }
  // Last save with this name wins. deleteTemplate removes every copy of that name.
  function deleteTemplate(name) {
    saveTemplates(templates().filter(t => t && t.name !== name));
    return templates();
  }
  function applyTemplate(name) {
    const S = settings();
    const L = S.look;
    if (!L) return schema();
    if (name === 'defaults') {
      const keep = { ctype: L.ctype, layout: L.layout, tf2: L.tf2 };
      Object.keys(LOOK).forEach(k => { L[k] = LOOK[k]; });
      Object.assign(L, keep);
      L.log = true;
      L.scale = 'log';
      save(); apply();
    } else {
      const arr = templates();
      let t = null;
      for (let i = 0; i < arr.length; i++) if (arr[i] && arr[i].name === name) t = arr[i];
      if (t && t.look) {
        Object.assign(L, t.look);
        if (t.tz) S.tz = t.tz;
        save(); apply();
      }
    }
    return schema();
  }

  function openChart(tab) {
    chartTab = tab || chartTab || 'symbol';
    if (typeof window !== 'undefined' && window.RTUI && window.RTUI.open) window.RTUI.open('chartSettings', chartTab);
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  /* ---------- indicator settings ---------- */
  function indMeta(key, I) {
    const maIdx = /^ma(\d+)$/.exec(key);
    if (maIdx) {
      const i = +maIdx[1], m = (I.ma || [])[i] || {};
      return {
        name: (m.type === 'sma' ? 'SMA' : 'EMA') + ' ' + (m.len || ''),
        flag: null, ma: i,
        inputs: [
          { k: '_type', label: 'Type', type: 'sel', opts: [['ema', 'EMA'], ['sma', 'SMA']], get: () => m.type || 'ema', set: v => { m.type = v; } },
          { k: '_len', label: 'Length', type: 'num', min: 1, get: () => m.len, set: v => { m.len = Math.round(v); } },
          { k: '_step', label: 'Step line', type: 'bool', get: () => !!m.step, set: v => { m.step = v; } }
        ],
        plots: [{ id: 'ma' + i, label: 'MA', def: { color: m.color || '#e8eef8', width: m.step ? 2 : 1.5, style: 0 }, onColor: v => { m.color = v; } }]
      };
    }
    const table = {
      rsi: { name: 'Relative Strength Index', flag: 'rsi',
        inputs: [{ k: 'rsiLen', label: 'Length', min: 1 }, { k: 'rsiMa', label: 'Smoothed MA', type: 'bool' }, { k: 'rsiMaLen', label: 'MA length', min: 1 }],
        plots: [{ id: 'rsi', label: 'RSI', def: { color: '#c77dff', width: 1.5, style: 0 } }, { id: 'rsiMa', label: 'RSI-based MA', def: { color: '#f0b44c', width: 1, style: 2 } }],
        levels: 'rsiLevels' },
      stoch: { name: 'Stochastic RSI', flag: 'stoch',
        inputs: [{ k: 'stochK', label: '%K', min: 1 }, { k: 'stochD', label: '%D', min: 1 }, { k: 'stochRsi', label: 'RSI length', min: 1 }, { k: 'stochLen', label: 'Stochastic length', min: 1 }],
        plots: [{ id: 'sK', label: '%K', def: { color: '#e8eef8', width: 1.5, style: 0 } }, { id: 'sD', label: '%D', def: { color: '#7c88a0', width: 1, style: 0 } }],
        levels: 'stochLevels', levelDefault: [20, 50, 80] },
      fstoch: { name: 'Fast Stochastic RSI', flag: 'fstoch',
        inputs: [{ k: 'fK', label: '%K', min: 1 }, { k: 'fD', label: '%D', min: 1 }, { k: 'fRsi', label: 'RSI length', min: 1 }, { k: 'fLen', label: 'Stochastic length', min: 1 }],
        plots: [{ id: 'fK', label: 'Fast %K', def: { color: '#f0b44c', width: 1.5, style: 0 } }, { id: 'fD', label: 'Fast %D', def: { color: '#f0a04c88', width: 1, style: 0 } }] },
      keltner: { name: 'Keltner Channels', flag: 'keltner',
        inputs: [{ k: 'kcLen', label: 'Length', min: 1 }, { k: 'kcMult', label: 'Multiplier', step: 0.1 }, { k: 'kcAtr', label: 'ATR length', min: 1 }],
        plots: [{ id: 'kcU', label: 'Upper', def: { color: '#3dd68c', width: 1, style: 0 } }, { id: 'kcM', label: 'Basis', def: { color: '#3dd68c88', width: 1, style: 2 } }, { id: 'kcL', label: 'Lower', def: { color: '#3dd68c', width: 1, style: 0 } }] },
      watson: { name: 'Watson Envelope', flag: 'watson',
        inputs: [{ k: 'wH', label: 'Half-life', min: 1 }, { k: 'wMult', label: 'Multiplier', step: 0.1 }, { k: 'wWin', label: 'Window', min: 8 }],
        plots: [{ id: 'wU', label: 'Upper', def: { color: '#3dd68c', width: 1, style: 2 } }, { id: 'wM', label: 'Mid', def: { color: '#7c88a066', width: 1, style: 0 } }, { id: 'wL', label: 'Lower', def: { color: '#f6465d', width: 1, style: 2 } }] },
      ichi: { name: 'Ichimoku Cloud', flag: 'ichi',
        inputs: [{ k: 'ichiTenkan', label: 'Conversion', min: 1 }, { k: 'ichiKijun', label: 'Base', min: 1 }, { k: 'ichiSenkou', label: 'Leading span B', min: 1 }, { k: 'ichiDisp', label: 'Displacement', min: 0 }],
        plots: [{ id: 'conv', label: 'Conversion', def: { color: '#e8eef8', width: 1, style: 0 } }, { id: 'base', label: 'Base', def: { color: '#f0a04c', width: 1, style: 0 } }, { id: 'spanA', label: 'Span A', def: { color: '#2ebd85', width: 1, style: 0 } }, { id: 'spanB', label: 'Span B', def: { color: '#f6465d', width: 1, style: 0 } }] },
      macd: { name: 'MACD', flag: 'macd',
        inputs: [{ k: 'macdF', label: 'Fast', min: 1 }, { k: 'macdS', label: 'Slow', min: 1 }, { k: 'macdSig', label: 'Signal', min: 1 }],
        plots: [{ id: 'macd', label: 'MACD', def: { color: '#4c8dff', width: 1.5, style: 0 } }, { id: 'macdS', label: 'Signal', def: { color: '#f0b44c', width: 1, style: 0 } }, { id: 'macdH', label: 'Histogram', def: { color: '#2ebd85', width: 1, style: 0 } }] },
      bb: { name: 'Bollinger Bands', flag: 'bb',
        inputs: [{ k: 'bbLen', label: 'Length', min: 1 }, { k: 'bbMult', label: 'StdDev', step: 0.1 }],
        plots: [{ id: 'bbU', label: 'Upper', def: { color: '#8a7dff', width: 1, style: 0 } }, { id: 'bbM', label: 'Basis', def: { color: '#8a7dff', width: 1, style: 2 } }, { id: 'bbL', label: 'Lower', def: { color: '#8a7dff', width: 1, style: 0 } }] },
      vwap: { name: 'VWAP', flag: 'vwap', inputs: [], plots: [{ id: 'vwap', label: 'VWAP', def: { color: '#36c5f0', width: 1.5, style: 0 } }] },
      vol: { name: 'Volume', flag: 'vol', inputs: [], plots: [{ id: 'vol', label: 'Volume', def: { color: '#4c8dff', width: 1, style: 0 } }] }
    };
    return table[key] || null;
  }

  let indTab = 'inputs', indKey = 'rsi';
  function openIndicator(key, tab) {
    const S = settings(), I = S.ind; if (!I) return;
    indKey = key || indKey; indTab = tab || indTab || 'inputs';
    const meta = indMeta(indKey, I); if (!meta) return;
    I.style = I.style || {}; I.vis = I.vis || {}; I.prec = I.prec || {}; if (I.rsiMaLen == null) I.rsiMaLen = 14;
    const vis = I.vis[indKey] || {};
    const modal = $('setModal'), body = $('setBody'); if (!modal || !body) return;
    const head = modal.querySelector('.mhead h2'); if (head) head.textContent = meta.name;
    const sub = modal.querySelector('.mhead p'); if (sub) sub.textContent = 'Inputs, style and visibility — the same three tabs as a TradingView indicator.';
    modal.querySelector('.mbox') && modal.querySelector('.mbox').classList.add('tvset');
    let pane = '';
    if (indTab === 'inputs') {
      pane = (meta.inputs || []).map(inp => {
        if (inp.type === 'bool') {
          const on = inp.get ? inp.get() : !!I[inp.k];
          return prow(inp.label, `<input type="checkbox" data-ib="${inp.k}" ${on ? 'checked' : ''}>`);
        }
        if (inp.type === 'sel') {
          const v = inp.get ? inp.get() : I[inp.k];
          return prow(inp.label, sel('x', inp.opts, v).replace('id="x"', `data-is="${inp.k}"`));
        }
        const v = inp.get ? inp.get() : (I[inp.k] != null ? I[inp.k] : '');
        return prow(inp.label, `<input class="n" type="number" step="${inp.step || 1}" min="${inp.min != null ? inp.min : ''}" data-in="${inp.k}" value="${v}">`);
      }).join('') || '<p class="muted small">This indicator has no numeric inputs.</p>';
      if (meta.levels) {
        const lv = meta.levels === 'rsiLevels' ? rsiLevels(I) : (I[meta.levels] || (meta.levelDefault || []).map(v => ({ v, style: 2, width: 1, label: true })));
        if (meta.levels === 'stochLevels' && !I.stochLevels) I.stochLevels = (meta.levelDefault || []).map(v => ({ v, style: 2, width: 1, label: true }));
        pane += `<h4>Levels</h4><div id="lvlList">${lv.map((lv, i) => prow(`Level ${i + 1}`, `<input class="n" type="number" step="any" data-lv="${i}" value="${lv.v}"><button type="button" class="icon-btn" data-lvdel="${i}" title="Remove">×</button>`)).join('')}</div>
          <button type="button" class="btn" id="lvlAdd">Add level</button>
          <p class="muted small">Add as many as you want (for example RSI 36, 46, 56, 65).</p>`;
      }
      pane += prow('Precision', sel('indPrec', PREC, I.prec[indKey] == null ? 'default' : String(I.prec[indKey])));
    } else if (indTab === 'style') {
      pane = (meta.plots || []).map(p => {
        const st = plotStyle(I, p.id, p.def);
        return `<h4>${esc(p.label)}</h4>
          ${prow('Color', col('x', st.color).replace('id="x"', `data-pc="${p.id}"`) + ' opacity ' + num('x', st.op == null ? 100 : st.op, 1, 1, 100).replace('id="x"', `data-po="${p.id}"`))}
          ${prow('Line width', sel('x', [[1,'1'],[1.5,'1.5'],[2,'2'],[3,'3'],[4,'4']], st.width || 1).replace('id="x"', `data-pw="${p.id}"`))}
          ${prow('Line style', sel('x', LINE_STYLES, st.style || 0).replace('id="x"', `data-ps="${p.id}"`))}
          ${prow('Labels on price scale', `<input type="checkbox" data-pl="${p.id}" ${st.label !== false ? 'checked' : ''}>`)}`;
      }).join('') || '<p class="muted small">No plots.</p>';
      if (meta.levels) {
        const lv = meta.levels === 'rsiLevels' ? rsiLevels(I) : (I[meta.levels] || []);
        pane += `<h4>Level styles</h4>` + lv.map((item, i) => prow('Level ' + item.v, col('x', item.color || '#f0b44c').replace('id="x"', `data-lc="${i}"`) + ' ' + sel('x', LINE_STYLES, item.style || 2).replace('id="x"', `data-ls="${i}"`) + ' ' + sel('x', [[1,'1'],[2,'2']], item.width || 1).replace('id="x"', `data-lw="${i}"`) + ` <label class="ck">label <input type="checkbox" data-ll="${i}" ${item.label !== false ? 'checked' : ''}></label>`)).join('');
      }
    } else {
      pane = `<h4>Visibility</h4>
        <p class="muted small">Show this indicator only between the chosen intervals, like TradingView.</p>
        ${prow('From interval', sel('visFrom', VIS_OPTS, vis.from || 0))}
        ${prow('To interval', sel('visTo', VIS_OPTS, vis.to || 0))}`;
    }
    body.innerHTML = `<div class="tv-set" id="indSet">
      <nav class="tv-tabs">${['inputs','style','visibility'].map(t => `<button type="button" data-itab="${t}" class="${t === indTab ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</nav>
      <div class="tv-pane sgrid" id="setPane">${pane}</div>
    </div>`;
    body.querySelector('.tv-tabs').onclick = e => { const b = e.target.closest('[data-itab]'); if (b) openIndicator(indKey, b.dataset.itab); };
    const applyInd = rebuild => { save(); if (typeof window.updateIndicators === 'function') window.updateIndicators(true); if (rebuild) openIndicator(indKey, indTab); if (window.TVUI && TVUI.renderObjects) TVUI.renderObjects(); };
    const metaInputs = meta.inputs || [];
    body.querySelectorAll('[data-in]').forEach(el => el.onchange = () => {
      const inp = metaInputs.find(x => x.k === el.dataset.in); const v = Number(el.value);
      if (inp && inp.set) inp.set(v); else I[el.dataset.in] = v;
      applyInd(false);
    });
    body.querySelectorAll('[data-ib]').forEach(el => el.onchange = () => {
      const inp = metaInputs.find(x => x.k === el.dataset.ib);
      if (inp && inp.set) inp.set(el.checked); else I[el.dataset.ib] = el.checked;
      applyInd(true);
    });
    body.querySelectorAll('[data-is]').forEach(el => el.onchange = () => {
      const inp = metaInputs.find(x => x.k === el.dataset.is);
      if (inp && inp.set) inp.set(el.value);
      applyInd(true);
    });
    const prec = $('indPrec'); if (prec) prec.onchange = () => { I.prec[indKey] = prec.value === 'default' ? 'default' : +prec.value; applyInd(true); };
    if ($('lvlAdd')) $('lvlAdd').onclick = () => {
      if (meta.levels === 'rsiLevels') {
        const lv = rsiLevels(I); lv.push({ v: 50, style: 2, width: 1, label: true });
        I.rsiLevels = lv.map(x => x.v);
        I.rsiLevelStyle = lv;
      } else {
        I[meta.levels] = (I[meta.levels] || []).concat([{ v: 50, style: 2, width: 1, label: true }]);
      }
      applyInd(true);
    };
    body.querySelectorAll('[data-lv]').forEach(el => el.onchange = () => {
      const i = +el.dataset.lv, v = Number(el.value);
      if (meta.levels === 'rsiLevels') {
        const lv = rsiLevels(I); if (lv[i]) lv[i].v = v;
        I.rsiLevels = lv.map(x => x.v); I.rsiLevelStyle = lv;
      } else if (I[meta.levels] && I[meta.levels][i]) I[meta.levels][i].v = v;
      applyInd(true);
    });
    body.querySelectorAll('[data-lvdel]').forEach(el => el.onclick = () => {
      const i = +el.dataset.lvdel;
      if (meta.levels === 'rsiLevels') {
        const lv = rsiLevels(I); lv.splice(i, 1);
        I.rsiLevels = lv.map(x => x.v); I.rsiLevelStyle = lv;
      } else if (I[meta.levels]) I[meta.levels].splice(i, 1);
      applyInd(true);
    });
    const bumpStyle = (id, patch) => { I.style[id] = Object.assign({}, plotStyle(I, id, (meta.plots.find(p => p.id === id) || {}).def), patch); applyInd(true); };
    body.querySelectorAll('[data-pc]').forEach(el => el.oninput = () => {
      bumpStyle(el.dataset.pc, { color: el.value });
      const p = meta.plots.find(x => x.id === el.dataset.pc); if (p && p.onColor) p.onColor(el.value);
    });
    body.querySelectorAll('[data-po]').forEach(el => el.onchange = () => bumpStyle(el.dataset.po, { op: +el.value }));
    body.querySelectorAll('[data-pw]').forEach(el => el.onchange = () => bumpStyle(el.dataset.pw, { width: +el.value }));
    body.querySelectorAll('[data-ps]').forEach(el => el.onchange = () => bumpStyle(el.dataset.ps, { style: +el.value }));
    body.querySelectorAll('[data-pl]').forEach(el => el.onchange = () => bumpStyle(el.dataset.pl, { label: el.checked }));
    const setLvlStyle = (i, patch) => {
      if (meta.levels === 'rsiLevels') {
        const lv = rsiLevels(I); Object.assign(lv[i], patch); I.rsiLevelStyle = lv; I.rsiLevels = lv.map(x => x.v);
      } else if (I[meta.levels] && I[meta.levels][i]) Object.assign(I[meta.levels][i], patch);
      applyInd(true);
    };
    body.querySelectorAll('[data-lc]').forEach(el => el.oninput = () => setLvlStyle(+el.dataset.lc, { color: el.value }));
    body.querySelectorAll('[data-ls]').forEach(el => el.onchange = () => setLvlStyle(+el.dataset.ls, { style: +el.value }));
    body.querySelectorAll('[data-lw]').forEach(el => el.onchange = () => setLvlStyle(+el.dataset.lw, { width: +el.value }));
    body.querySelectorAll('[data-ll]').forEach(el => el.onchange = () => setLvlStyle(+el.dataset.ll, { label: el.checked }));
    if ($('visFrom')) $('visFrom').onchange = () => { I.vis[indKey] = I.vis[indKey] || {}; I.vis[indKey].from = +$('visFrom').value; applyInd(false); };
    if ($('visTo')) $('visTo').onchange = () => { I.vis[indKey] = I.vis[indKey] || {}; I.vis[indKey].to = +$('visTo').value; applyInd(false); };
    const tpl = $('setTpl'); if (tpl && tpl.parentElement) tpl.parentElement.style.display = 'none';
    modal.hidden = false;
  }
  /* ---------- drawing settings ---------- */
  let drawTab = 'style';
  function fmtTs(t) {
    if (!t) return '';
    try {
      const h = HOST();
      if (h.blind && h.blind() && h.fmtTime) return h.fmtTime(t, { weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      return new Date(t * 1000).toISOString().slice(0, 19);
    } catch (e) { return String(t); }
  }
  function parseTs(s) {
    const n = Date.parse(s);
    return isFinite(n) ? Math.round(n / 1000) : null;
  }
  function openDrawing(k, i, tab) {
    const h = HOST();
    const d = (h.draw || (typeof window !== 'undefined' && window.draw));
    const o = d && d[k] && d[k][i]; if (!o) return;
    drawTab = tab || drawTab || 'style';
    const modal = $('setModal'), body = $('setBody'); if (!modal || !body) return;
    const names = { h: 'Horizontal line', tl: 'Trend line', ray: 'Ray', hray: 'Horizontal ray', vl: 'Vertical line', ch: 'Parallel channel', rect: 'Rectangle', circle: 'Circle', fib: 'Fib retracement', pos: 'Long/Short position', txt: 'Text', emo: 'Icon' };
    const head = modal.querySelector('.mhead h2'); if (head) head.textContent = names[k] || k;
    const sub = modal.querySelector('.mhead p'); if (sub) sub.textContent = 'Style, text, coordinates and visibility — same tabs as a TradingView drawing.';
    modal.querySelector('.mbox') && modal.querySelector('.mbox').classList.add('tvset');
    o.vis = o.vis || {};
    let pane = '';
    if (drawTab === 'style') {
      pane = `${prow('Color', col('dCol', o.color || '#4c8dff'))}
        ${prow('Width', sel('dW', [[1,'1'],[1.5,'1.5'],[2,'2'],[3,'3'],[4,'4']], o.width || 1))}
        ${prow('Line style', sel('dSt', LINE_STYLES, o.style || 0))}
        ${k === 'tl' || k === 'ray' || k === 'hray' || k === 'h' ? prow('Extend left / right', `${ck('dEL', !!o.extL)} left &nbsp; ${ck('dER', !!o.extR)} right`) : ''}
        ${k === 'rect' || k === 'circle' || k === 'ch' || k === 'fib' || k === 'pos' ? prow('Fill opacity', num('dFill', o.fill == null ? 20 : o.fill, 1, 0, 100)) : ''}
        ${prow('Locked', ck('dLock', !!o.lock))}`;
    } else if (drawTab === 'text') {
      pane = `${prow('Text', `<input id="dTxt" type="text" value="${esc(o.text || o.label || '')}" style="width:220px">`)}
        ${prow('Text color', col('dTCol', o.textColor || o.color || '#e8eef8'))}
        ${prow('Text size', sel('dTSz', [[10,'10'],[12,'12'],[14,'14'],[16,'16'],[20,'20'],[24,'24']], o.fontSize || 12))}
        ${prow('Bold', ck('dTBold', !!o.bold))}`;
    } else if (drawTab === 'coords') {
      pane = `${o.t1 != null ? prow('Time 1', `<input id="dT1" type="text" value="${fmtTs(o.t1)}" style="width:200px">`) : ''}
        ${o.p1 != null || o.e != null ? prow('Price 1', num('dP1', o.p1 != null ? o.p1 : o.e)) : ''}
        ${o.t2 != null ? prow('Time 2', `<input id="dT2" type="text" value="${fmtTs(o.t2)}" style="width:200px">`) : ''}
        ${o.p2 != null ? prow('Price 2', num('dP2', o.p2)) : ''}
        <p class="muted small">Times are UTC (YYYY-MM-DDTHH:MM:SS).</p>`;
    } else {
      pane = `${prow('From interval', sel('dFrom', VIS_OPTS, (o.vis && o.vis.from) || 0))}
        ${prow('To interval', sel('dTo', VIS_OPTS, (o.vis && o.vis.to) || 0))}`;
    }
    body.innerHTML = `<div class="tv-set" id="drawSet">
      <nav class="tv-tabs">${['style','text','coords','visibility'].map(t => `<button type="button" data-dtab="${t}" class="${t === drawTab ? 'on' : ''}">${t === 'coords' ? 'Coordinates' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</nav>
      <div class="tv-pane sgrid" id="setPane">${pane}</div>
    </div>`;
    body.querySelector('.tv-tabs').onclick = e => { const b = e.target.closest('[data-dtab]'); if (b) openDrawing(k, i, b.dataset.dtab); };
    const touch = () => { if (typeof window.saveDraw === 'function') window.saveDraw(); if (typeof window.layoutSvg === 'function') window.layoutSvg(); if (typeof window.renderStyleBar === 'function') window.renderStyleBar(); };
    const bind = (id, fn, ev) => { const el = $(id); if (el) el.addEventListener(ev || 'change', e => { fn(e.target); touch(); }); };
    bind('dCol', el => { o.color = el.value; }, 'input');
    bind('dW', el => { o.width = +el.value; });
    bind('dSt', el => { o.style = +el.value; });
    bind('dEL', el => { o.extL = el.checked; });
    bind('dER', el => { o.extR = el.checked; });
    bind('dFill', el => { o.fill = +el.value; });
    bind('dLock', el => { o.lock = el.checked; });
    bind('dTxt', el => { o.text = el.value; }, 'input');
    bind('dTCol', el => { o.textColor = el.value; }, 'input');
    bind('dTSz', el => { o.fontSize = +el.value; });
    bind('dTBold', el => { o.bold = el.checked; });
    bind('dT1', el => { const t = parseTs(el.value); if (t) o.t1 = t; });
    bind('dT2', el => { const t = parseTs(el.value); if (t) o.t2 = t; });
    bind('dP1', el => { const v = Number(el.value); if (isFinite(v)) { if (o.p1 != null) o.p1 = v; else o.e = v; } });
    bind('dP2', el => { const v = Number(el.value); if (isFinite(v)) o.p2 = v; });
    bind('dFrom', el => { o.vis = o.vis || {}; o.vis.from = +el.value; });
    bind('dTo', el => { o.vis = o.vis || {}; o.vis.to = +el.value; });
    const tpl = $('setTpl'); if (tpl && tpl.parentElement) tpl.parentElement.style.display = 'none';
    modal.hidden = false;
  }
  /* ---------- apply look to the live chart ---------- */
  function applyChartOptions(chart, look) {
    if (!chart || !look) return;
    const L = mergeLook(look);
    const bg = L.bgGrad
      ? { type: 'gradient', topColor: L.bg || '#131722', bottomColor: L.bg2 || '#131722' }
      : { type: 'solid', color: L.bg || '#131722' };
    const mode = L.scale === 'pct' ? 2 : L.scale === 'index' ? 3 : (L.scale === 'log' || (L.log && L.scale !== 'regular')) ? 1 : 0;
    try {
      chart.applyOptions({
        layout: { background: bg, textColor: '#d1d4dc', fontFamily: 'Trebuchet MS, sans-serif', fontSize: L.fontSize || 11, attributionLogo: false },
        grid: {
          vertLines: { visible: L.grid !== false && L.gridVert !== false, color: L.gridVColor || '#2a2e39' },
          horzLines: { visible: L.grid !== false && L.gridHorz !== false, color: L.gridHColor || '#2a2e39' }
        },
        crosshair: {
          vertLine: { color: L.crossColor || '#758696', style: L.crossStyle || 0, width: L.crossWidth || 1, labelBackgroundColor: '#363a45' },
          horzLine: { color: L.crossColor || '#758696', style: L.crossStyle || 0, width: L.crossWidth || 1, labelBackgroundColor: '#363a45' }
        },
        timeScale: { borderColor: '#2a2e39', timeVisible: true, secondsVisible: true, rightOffset: L.rightOffset == null ? 12 : L.rightOffset },
        rightPriceScale: { borderColor: '#2a2e39',
          visible: L.scaleSide !== 'left' && L.scaleSide !== 'hidden',
          mode, invertScale: !!L.invert, alignLabels: true,
          scaleMargins: { top: (L.marginTop == null ? 10 : L.marginTop) / 100, bottom: (L.marginBottom == null ? 16 : L.marginBottom) / 100 }
        },
        leftPriceScale: { visible: L.scaleSide === 'left' || L.scaleSide === 'both', mode, invertScale: !!L.invert }
      });
    } catch (e) {}
    try { chart.priceScale('right').applyOptions({ mode, invertScale: !!L.invert, entireTextOnly: false }); } catch (e) {}
    const wm = $('wmMark');
    if (wm) {
      const inst = HOST().inst;
      wm.textContent = inst ? (inst.name || inst.sym) : '';
      wm.style.opacity = String((L.watermarkOp == null ? 12 : L.watermarkOp) / 100);
      wm.hidden = !L.watermark;
    }
    document.body.classList.toggle('hide-buysell', L.buySellBtns === false);
    document.body.classList.toggle('hide-orders', L.orderLines === false);
    document.body.classList.toggle('hide-execs', L.execMarkers === false);
    updateCountdown();
  }

  function seriesLook(opt, look, ctype) {
    const L = mergeLook(look);
    const out = Object.assign({}, opt || {});
    if (ctype === 'line') Object.assign(out, { color: L.up, lineWidth: 2 });
    else if (ctype === 'area') Object.assign(out, { lineColor: L.up, topColor: (L.up || '') + '66', bottomColor: (L.up || '') + '10' });
    else Object.assign(out, {
      upColor: L.bodyOn === false ? 'rgba(0,0,0,0)' : L.up,
      downColor: L.bodyOn === false ? 'rgba(0,0,0,0)' : L.dn,
      wickUpColor: L.upWick || L.up, wickDownColor: L.dnWick || L.dn,
      borderUpColor: L.upBorder || L.up, borderDownColor: L.dnBorder || L.dn,
      borderVisible: ctype === 'bars' || !!L.borderOn,
      wickVisible: L.wickOn !== false,
      lastValueVisible: L.priceLabel !== false,
      priceLineVisible: L.priceLabel !== false
    });
    return out;
  }

  function colorPoint(pt, bar, prev, look, ctype) {
    if (!look || !look.colorOnPrevClose || !prev || ctype === 'line' || ctype === 'area') return pt;
    const up = bar.c >= prev.c;
    pt.color = up ? look.up : look.dn;
    pt.wickColor = up ? (look.upWick || look.up) : (look.dnWick || look.dn);
    pt.borderColor = up ? (look.upBorder || look.up) : (look.dnBorder || look.dn);
    return pt;
  }

  function updateCountdown() {
    const el = $('barCd'); if (!el) return;
    const S = HOST().S, L = mergeLook((HOST().settings || {}).look);
    if (!L.countdown || !S || S.ended) { el.hidden = true; return; }
    const tf = (HOST().settings || {}).tf || 60;
    const t = (typeof window.nowT === 'function') ? window.nowT() : Math.floor(Date.now() / 1000);
    let left = (Math.floor(t / tf) * tf + tf) - t; if (left < 0) left = 0;
    const pad = n => (n < 10 ? '0' : '') + n;
    const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = Math.floor(left % 60);
    el.textContent = h ? (h + ':' + pad(m) + ':' + pad(s)) : (m + ':' + pad(s));
    el.hidden = false;
  }

  function statusHtml(host, htmlEsc, px, tfName) {
    const S = host.S, inst = host.inst, set = host.settings, L = mergeLook(set.look);
    const c = S && S.lastCandle; if (!c) return '';
    const up = c.c >= c.o, col = up ? (L.up || '#2ebd85') : (L.dn || '#f6465d');
    const chg = c.o ? (c.c - c.o) / c.o * 100 : 0;
    const chgPts = c.c - c.o;
    let h = '';
    if (L.statusTitle !== false) h += `<b>${htmlEsc(inst && inst.name || '')}</b>`;
    h += `<span class="muted">${tfName(set.tf)}</span>`;
    const parts = [];
    if (L.statusOHLC !== false) parts.push(`<span class="k">O</span>${px(c.o)} <span class="k">H</span>${px(c.h)} <span class="k">L</span>${px(c.l)} <span class="k">C</span>${px(c.c)}`);
    if (L.statusChg !== false) parts.push(`${chgPts >= 0 ? '+' : ''}${px(chgPts)} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)`);
    if (L.statusVol && c.v != null) parts.push(`<span class="k">Vol</span> ${c.v}`);
    if (parts.length) h += `<span style="color:${col}">${parts.join(' ')}</span>`;
    return h;
  }

  /* ---------- tool flyouts ---------- */
  function bindTools() {
    const nav = $('tools'); if (!nav) return;
    function placeFly(g) {
      const fly = g && g.querySelector('.fly'); if (!fly) return;
      const r = g.getBoundingClientRect();
      fly.style.position = 'fixed';
      fly.style.left = Math.round(r.right + 6) + 'px';
      fly.style.top = Math.round(r.top) + 'px';
      requestAnimationFrame(() => {
        const fr = fly.getBoundingClientRect();
        if (fr.bottom > innerHeight - 8) fly.style.top = Math.max(8, innerHeight - fr.height - 8) + 'px';
      });
    }
    nav.addEventListener('click', ev => {
      const item = ev.target.closest('.fly [data-tool]');
      if (item) {
        const g = item.closest('.tg');
        if (g) {
          const main = g.querySelector('.tg-main');
          if (main) {
            main.dataset.tool = item.dataset.tool;
            main.title = item.getAttribute('title') || item.textContent.trim();
            const ic = item.querySelector('i[data-icon]');
            const mic = main.querySelector('i[data-icon]');
            if (ic && mic) mic.setAttribute('data-icon', ic.getAttribute('data-icon'));
            if (window.Icons) Icons.hydrate(main);
          }
          g.classList.remove('open');
        }
      }
    });
    document.addEventListener('pointerdown', ev => {
      if (!ev.target.closest('#tools')) nav.querySelectorAll('.tg.open').forEach(x => x.classList.remove('open'));
    }, true);
  }

  function bind() {
    bindTools();
    if ($('setBtn')) $('setBtn').addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); openChart('symbol'); }, true);
    setInterval(updateCountdown, 500);
  }

  return {
    LOOK, mergeLook, openChart, openIndicator, openDrawing,
    schema, set, templates, applyTemplate, saveTemplate, deleteTemplate,
    applyChartOptions, seriesLook, colorPoint, updateCountdown, statusHtml,
    rsiLevels, levelValues, visibleOnTf, plotStyle, indMeta, bind
  };
}));
