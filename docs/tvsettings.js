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
  function rsiLevels(I) {
    const lv = (I && I.rsiLevels && I.rsiLevels.length) ? I.rsiLevels : [30, 70];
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
  function ctlCheck(id, value, label) {
    const c = { id: id, type: 'checkbox', value: !!value };
    if (label) c.label = label;
    return c;
  }
  function ctlColor(id, value, label) {
    const c = { id: id, type: 'color', value: hex(value) };
    if (label) c.label = label;
    return c;
  }
  function ctlButton(id, label) { return { id: id, type: 'button', value: true, label: label }; }
  function ctlText(id, value) { return { id: id, type: 'text', value: value == null ? '' : String(value) }; }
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
  function row(label, controls, hint, id) {
    const r = { label: label, controls: controls || [] };
    if (hint) r.hint = hint;
    if (id) r.id = id;
    return r;
  }
  function section(title, rows, id) {
    const s = { title: title, rows: rows };
    if (id) s.id = id;
    return s;
  }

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

  const IND_TABS = [['inputs', 'Inputs'], ['style', 'Style'], ['visibility', 'Visibility']];
  const DRAW_TABS = [['style', 'Style'], ['text', 'Text'], ['coords', 'Coordinates'], ['visibility', 'Visibility']];
  const WIDTHS = [[1, '1'], [1.5, '1.5'], [2, '2'], [3, '3'], [4, '4']];
  const DRAW_NAMES = { h: 'Horizontal line', tl: 'Trend line', ray: 'Ray', hray: 'Horizontal ray', vl: 'Vertical line', ch: 'Parallel channel', rect: 'Rectangle', circle: 'Circle', fib: 'Fib retracement', pos: 'Long/Short position', txt: 'Text', emo: 'Icon' };
  let indTab = 'inputs', indKey = 'rsi', drawTab = 'style';

  function ensureInd(I) {
    I.style = I.style || {}; I.vis = I.vis || {}; I.prec = I.prec || {};
    if (I.rsiMaLen == null) I.rsiMaLen = 14;
  }
  function levelList(I, meta, withDefault) {
    if (!meta.levels) return [];
    if (meta.levels === 'rsiLevels') return rsiLevels(I);
    if (withDefault && meta.levels === 'stochLevels' && !I.stochLevels) {
      I.stochLevels = (meta.levelDefault || []).map(v => ({ v: v, style: 2, width: 1, label: true }));
    }
    return I[meta.levels] || (withDefault ? (meta.levelDefault || []).map(v => ({ v: v, style: 2, width: 1, label: true })) : []);
  }
  function indSections(I, meta, key, tab) {
    const vis = I.vis[key] || {};
    if (tab === 'style') {
      const sections = (meta.plots || []).map(p => {
        const st = plotStyle(I, p.id, p.def);
        return section(p.label, [
          row('Color', [ctlColor('pc:' + p.id, st.color), ctlNum('po:' + p.id, st.op == null ? 100 : st.op, 1, 1, 100, 'Opacity')]),
          row('Line width', [ctlSelect('pw:' + p.id, st.width || 1, WIDTHS)]),
          row('Line style', [ctlSelect('ps:' + p.id, st.style || 0, LINE_STYLES)]),
          row('Labels on price scale', [ctlCheck('pl:' + p.id, st.label !== false)])
        ]);
      });
      if (!sections.length) sections.push(section('', [row('', [], 'No plots.')]));
      if (meta.levels) {
        const lv = levelList(I, meta, false);
        sections.push(section('Level styles', lv.map((item, i) => row('Level ' + item.v, [
          ctlColor('lc:' + i, item.color || '#f0b44c'),
          ctlSelect('ls:' + i, item.style || 2, LINE_STYLES),
          ctlSelect('lw:' + i, item.width || 1, [[1, '1'], [2, '2']]),
          ctlCheck('ll:' + i, item.label !== false, 'Label')
        ]))));
      }
      return sections;
    }
    if (tab === 'visibility') {
      return [section('Visibility', [
        row('', [], 'Show this indicator only between the chosen intervals, like TradingView.'),
        row('From interval', [ctlSelect('visFrom', vis.from || 0, VIS_OPTS)]),
        row('To interval', [ctlSelect('visTo', vis.to || 0, VIS_OPTS)])
      ])];
    }
    const inputs = (meta.inputs || []).map(inp => {
      if (inp.type === 'bool') return row(inp.label, [ctlCheck(inp.k, inp.get ? inp.get() : !!I[inp.k])]);
      if (inp.type === 'sel') return row(inp.label, [ctlSelect(inp.k, inp.get ? inp.get() : I[inp.k], inp.opts)]);
      const v = inp.get ? inp.get() : (I[inp.k] != null ? I[inp.k] : '');
      return row(inp.label, [ctlNum(inp.k, v, inp.step || 1, inp.min != null ? inp.min : null, null)]);
    });
    if (!inputs.length) inputs.push(row('', [], 'This indicator has no numeric inputs.'));
    const sections = [section('Inputs', inputs)];
    if (meta.levels) {
      const lv = levelList(I, meta, true);
      sections.push(section('Levels', lv.map((item, i) => row('Level ' + (i + 1), [
        ctlNum('lvl:' + i, item.v, null, null, null),
        ctlButton('lvlDel:' + i, 'Remove')
      ], null, String(i))).concat([
        row('', [ctlButton('lvlAdd', 'Add level')]),
        row('', [], 'Add as many as you want (for example RSI 30 and 70).')
      ]), 'lvlList'));
    }
    sections.push(section('Precision', [row('Precision', [ctlSelect('indPrec', I.prec[key] == null ? 'default' : String(I.prec[key]), PREC)])]));
    return sections;
  }
  function indSchema(key, tab) {
    const S = settings(), I = S.ind; if (!I) return null;
    ensureInd(I);
    indKey = key || indKey; indTab = tab || indTab || 'inputs';
    const meta = indMeta(indKey, I); if (!meta) return null;
    return {
      tab: indTab,
      title: meta.name,
      subtitle: 'Inputs, style and visibility. Changes apply on the chart immediately.',
      tabs: IND_TABS.map(t => ({ id: t[0], name: t[1] })),
      sections: indSections(I, meta, indKey, indTab)
    };
  }
  function applyInd() {
    save();
    if (typeof window.updateIndicators === 'function') window.updateIndicators(true);
    if (window.TVUI && window.TVUI.renderObjects) window.TVUI.renderObjects();
  }
  function setLvlStyle(I, meta, i, patch) {
    if (!meta.levels) return false;
    if (meta.levels === 'rsiLevels') {
      const lv = rsiLevels(I); if (!lv[i]) return false;
      Object.assign(lv[i], patch); I.rsiLevelStyle = lv; I.rsiLevels = lv.map(x => x.v);
    } else if (I[meta.levels] && I[meta.levels][i]) Object.assign(I[meta.levels][i], patch);
    else return false;
    return true;
  }
  function setPlot(I, meta, id, patch) {
    const plot = (meta.plots || []).find(p => p.id === id) || {};
    I.style[id] = Object.assign({}, plotStyle(I, id, plot.def), patch);
    if (patch.color != null && plot.onColor) plot.onColor(patch.color);
    return true;
  }
  const indHandlers = {
    input(ctx, value) {
      const inp = (ctx.meta.inputs || []).find(x => x.k === ctx.id); if (!inp) return false;
      if (inp.type === 'bool') { if (inp.set) inp.set(!!value); else ctx.I[ctx.id] = !!value; return true; }
      if (inp.type === 'sel') { if (inp.set) inp.set(value); return true; }
      const v = Number(value); if (inp.set) inp.set(v); else ctx.I[ctx.id] = v; return false;
    },
    indPrec(ctx, value) { ctx.I.prec[ctx.key] = value === 'default' ? 'default' : +value; return true; },
    lvlAdd(ctx) {
      if (!ctx.meta.levels) return false;
      if (ctx.meta.levels === 'rsiLevels') {
        const lv = rsiLevels(ctx.I); lv.push({ v: 50, style: 2, width: 1, label: true });
        ctx.I.rsiLevels = lv.map(x => x.v); ctx.I.rsiLevelStyle = lv;
      } else ctx.I[ctx.meta.levels] = (ctx.I[ctx.meta.levels] || []).concat([{ v: 50, style: 2, width: 1, label: true }]);
      return true;
    },
    lvl(ctx, value) {
      const i = +ctx.rest, v = Number(value);
      if (ctx.meta.levels === 'rsiLevels') {
        const lv = rsiLevels(ctx.I); if (lv[i]) lv[i].v = v;
        ctx.I.rsiLevels = lv.map(x => x.v); ctx.I.rsiLevelStyle = lv;
      } else if (ctx.I[ctx.meta.levels] && ctx.I[ctx.meta.levels][i]) ctx.I[ctx.meta.levels][i].v = v;
      return true;
    },
    lvlDel(ctx) {
      const i = +ctx.rest;
      if (ctx.meta.levels === 'rsiLevels') {
        const lv = rsiLevels(ctx.I); lv.splice(i, 1);
        ctx.I.rsiLevels = lv.map(x => x.v); ctx.I.rsiLevelStyle = lv;
      } else if (ctx.I[ctx.meta.levels]) ctx.I[ctx.meta.levels].splice(i, 1);
      return true;
    },
    pc(ctx, value) { return setPlot(ctx.I, ctx.meta, ctx.rest, { color: value }); },
    po(ctx, value) { return setPlot(ctx.I, ctx.meta, ctx.rest, { op: +value }); },
    pw(ctx, value) { return setPlot(ctx.I, ctx.meta, ctx.rest, { width: +value }); },
    ps(ctx, value) { return setPlot(ctx.I, ctx.meta, ctx.rest, { style: +value }); },
    pl(ctx, value) { return setPlot(ctx.I, ctx.meta, ctx.rest, { label: !!value }); },
    lc(ctx, value) { return setLvlStyle(ctx.I, ctx.meta, +ctx.rest, { color: value }); },
    ls(ctx, value) { return setLvlStyle(ctx.I, ctx.meta, +ctx.rest, { style: +value }); },
    lw(ctx, value) { return setLvlStyle(ctx.I, ctx.meta, +ctx.rest, { width: +value }); },
    ll(ctx, value) { return setLvlStyle(ctx.I, ctx.meta, +ctx.rest, { label: !!value }); },
    visFrom(ctx, value) { ctx.I.vis[ctx.key] = ctx.I.vis[ctx.key] || {}; ctx.I.vis[ctx.key].from = +value; return false; },
    visTo(ctx, value) { ctx.I.vis[ctx.key] = ctx.I.vis[ctx.key] || {}; ctx.I.vis[ctx.key].to = +value; return false; }
  };
  function indSet(key, id, value) {
    const S = settings(), I = S.ind; if (!I) return indSchema(key, indTab);
    ensureInd(I);
    const k = key || indKey; indKey = k;
    const meta = indMeta(k, I); if (!meta) return indSchema(k, indTab);
    const sid = String(id), colon = sid.indexOf(':');
    const head = colon > 0 ? sid.slice(0, colon) : sid;
    const ctx = { I: I, meta: meta, key: k, id: sid, rest: colon > 0 ? sid.slice(colon + 1) : '' };
    const fn = indHandlers[head] || indHandlers.input;
    fn(ctx, value);
    applyInd();
    return indSchema(k, indTab);
  }
  function openIndicator(key, tab) {
    const S = settings(), I = S.ind; if (!I) return;
    indKey = key || indKey; indTab = tab || indTab || 'inputs';
    if (!indMeta(indKey, I)) return;
    ensureInd(I);
    if (typeof window !== 'undefined' && window.RTUI && window.RTUI.open) window.RTUI.open('indicatorSettings', indKey, indTab);
  }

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
  function drawingAt(k, i) {
    const h = HOST();
    const d = h.draw || (typeof window !== 'undefined' && window.draw);
    return d && d[k] && d[k][i];
  }
  function drawSections(k, o, tab) {
    if (tab === 'text') {
      return [section('Text', [
        row('Text', [ctlText('dTxt', o.text || o.label || '')]),
        row('Text color', [ctlColor('dTCol', o.textColor || o.color || '#e8eef8')]),
        row('Text size', [ctlSelect('dTSz', o.fontSize || 12, [[10, '10'], [12, '12'], [14, '14'], [16, '16'], [20, '20'], [24, '24']])]),
        row('Bold', [ctlCheck('dTBold', !!o.bold)])
      ])];
    }
    if (tab === 'coords') {
      const h = HOST();
      const hint = (h.blind && h.blind()) ? 'Time follows the practice clock (no calendar date).' : 'Times are UTC (YYYY-MM-DDTHH:MM:SS).';
      const rows = [];
      if (o.t1 != null) rows.push(row('Time 1', [ctlText('dT1', fmtTs(o.t1))]));
      if (o.p1 != null || o.e != null) rows.push(row('Price 1', [ctlNum('dP1', o.p1 != null ? o.p1 : o.e)]));
      if (o.t2 != null) rows.push(row('Time 2', [ctlText('dT2', fmtTs(o.t2))]));
      if (o.p2 != null) rows.push(row('Price 2', [ctlNum('dP2', o.p2)]));
      rows.push(row('', [], hint));
      return [section('Coordinates', rows)];
    }
    if (tab === 'visibility') {
      return [section('Visibility', [
        row('From interval', [ctlSelect('dFrom', (o.vis && o.vis.from) || 0, VIS_OPTS)]),
        row('To interval', [ctlSelect('dTo', (o.vis && o.vis.to) || 0, VIS_OPTS)])
      ])];
    }
    const rows = [
      row('Color', [ctlColor('dCol', o.color || '#4c8dff')]),
      row('Width', [ctlSelect('dW', o.width || 1, WIDTHS)]),
      row('Line style', [ctlSelect('dSt', o.style || 0, LINE_STYLES)])
    ];
    if (k === 'tl' || k === 'ray' || k === 'hray' || k === 'h') rows.push(row('Extend left / right', [ctlCheck('dEL', !!o.extL, 'Left'), ctlCheck('dER', !!o.extR, 'Right')]));
    if (k === 'rect' || k === 'circle' || k === 'ch' || k === 'fib' || k === 'pos') rows.push(row('Fill opacity', [ctlNum('dFill', o.fill == null ? 20 : o.fill, 1, 0, 100)]));
    rows.push(row('Locked', [ctlCheck('dLock', !!o.lock)]));
    return [section('Style', rows)];
  }
  function drawSchema(k, i, tab) {
    const o = drawingAt(k, i); if (!o) return null;
    drawTab = tab || drawTab || 'style';
    o.vis = o.vis || {};
    return {
      tab: drawTab,
      title: DRAW_NAMES[k] || k,
      subtitle: 'Style, text, coordinates and visibility. Changes apply on the chart immediately.',
      tabs: DRAW_TABS.map(t => ({ id: t[0], name: t[1] })),
      sections: drawSections(k, o, drawTab)
    };
  }
  function touchDraw() {
    if (typeof window.saveDraw === 'function') window.saveDraw();
    if (typeof window.layoutSvg === 'function') window.layoutSvg();
    if (typeof window.renderStyleBar === 'function') window.renderStyleBar();
  }
  const drawHandlers = {
    dCol(o, value) { o.color = value; },
    dW(o, value) { o.width = +value; },
    dSt(o, value) { o.style = +value; },
    dEL(o, value) { o.extL = !!value; },
    dER(o, value) { o.extR = !!value; },
    dFill(o, value) { o.fill = +value; },
    dLock(o, value) { o.lock = !!value; },
    dTxt(o, value) { o.text = value; },
    dTCol(o, value) { o.textColor = value; },
    dTSz(o, value) { o.fontSize = +value; },
    dTBold(o, value) { o.bold = !!value; },
    dT1(o, value) { const t = parseTs(value); if (t) o.t1 = t; },
    dT2(o, value) { const t = parseTs(value); if (t) o.t2 = t; },
    dP1(o, value) { const v = Number(value); if (isFinite(v)) { if (o.p1 != null) o.p1 = v; else o.e = v; } },
    dP2(o, value) { const v = Number(value); if (isFinite(v)) o.p2 = v; },
    dFrom(o, value) { o.vis = o.vis || {}; o.vis.from = +value; },
    dTo(o, value) { o.vis = o.vis || {}; o.vis.to = +value; }
  };
  function drawSet(k, i, id, value) {
    const o = drawingAt(k, i); if (!o) return drawSchema(k, i, drawTab);
    const fn = drawHandlers[id];
    if (fn) { fn(o, value); touchDraw(); }
    return drawSchema(k, i, drawTab);
  }
  function openDrawing(k, i, tab) {
    if (!drawingAt(k, i)) return;
    drawTab = tab || drawTab || 'style';
    if (typeof window !== 'undefined' && window.RTUI && window.RTUI.open) window.RTUI.open('drawingSettings', k, +i, drawTab);
  }

  /* ---------- apply look to the live chart ---------- */
  function applyChartOptions(chart, look) {
    if (!chart || !look) return;
    const L = mergeLook(look);
    const ink = (() => {
      if (L.themeText) return L.themeText;
      const h = hex(L.bg || '#131722', '#131722').slice(1);
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.6 ? '#131722' : '#d1d4dc';
    })();
    const bd = L.gridVColor || (ink === '#131722' ? '#e0e3eb' : '#2a2e39');
    const labelBg = ink === '#131722' ? '#f0f3fa' : '#363a45';
    const bg = L.bgGrad
      ? { type: 'gradient', topColor: L.bg || '#131722', bottomColor: L.bg2 || '#131722' }
      : { type: 'solid', color: L.bg || '#131722' };
    const mode = L.scale === 'pct' ? 2 : L.scale === 'index' ? 3 : (L.scale === 'log' || (L.log && L.scale !== 'regular')) ? 1 : 0;
    try {
      chart.applyOptions({
        layout: { background: bg, textColor: ink, fontFamily: 'Trebuchet MS, sans-serif', fontSize: L.fontSize || 11, attributionLogo: false },
        grid: {
          vertLines: { visible: L.grid !== false && L.gridVert !== false, color: L.gridVColor || bd },
          horzLines: { visible: L.grid !== false && L.gridHorz !== false, color: L.gridHColor || bd }
        },
        crosshair: {
          vertLine: { color: L.crossColor || '#758696', style: L.crossStyle || 0, width: L.crossWidth || 1, labelBackgroundColor: labelBg },
          horzLine: { color: L.crossColor || '#758696', style: L.crossStyle || 0, width: L.crossWidth || 1, labelBackgroundColor: labelBg }
        },
        timeScale: { borderColor: bd, timeVisible: true, secondsVisible: true, rightOffset: L.rightOffset == null ? 12 : L.rightOffset },
        rightPriceScale: { borderColor: bd,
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
    indSchema, indSet, drawSchema, drawSet,
    schema, set, templates, applyTemplate, saveTemplate, deleteTemplate,
    applyChartOptions, seriesLook, colorPoint, updateCountdown, statusHtml,
    rsiLevels, levelValues, visibleOnTf, plotStyle, indMeta, bind
  };
}));
