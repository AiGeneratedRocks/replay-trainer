// Indicator templates: BareNakedCrypto presets (from /workspace/tv-templates/spec.md) plus user-saved ones.
// Unknown BNC inputs are TV defaults and flagged in .defaults.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.TPL = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DEFAULTS = {
    rsiLen: 14, rsiMaLen: 14,
    stochK: 3, stochD: 3, stochRsi: 14, stochLen: 14,
    kcLen: 20, kcAtr: 10,
    wH: 8, wMult: 3, wWin: 128,
    ichiTenkan: 9, ichiKijun: 26, ichiSenkou: 52, ichiDisp: 26,
  };
  function blank() {
    return {
      pack: 'custom', vol: false, vwap: false, levels: false, sessions: false,
      ma: [
        { type: 'ema', len: 9, color: '#e8eef8', on: false, step: true },
        { type: 'ema', len: 30, color: '#c77dff', on: false },
        { type: 'ema', len: 50, color: '#f0a04c', on: false },
        { type: 'ema', len: 100, color: '#7ec8ff', on: false },
        { type: 'ema', len: 200, color: '#f6465d', on: false },
      ],
      bb: false, bbLen: 20, bbMult: 2,
      rsi: false, rsiLen: 14, rsiLevels: [36, 46, 56, 65], rsiMa: false, rsiMaLen: 14,
      macd: false,
      keltner: false, kcLen: 20, kcMult: 1, kcAtr: 10,
      stoch: false, stochK: 3, stochD: 3, stochRsi: 14, stochLen: 14,
      fstoch: false, fK: 3, fD: 3, fRsi: 6, fLen: 9,
      ichi: false, ichiTenkan: 9, ichiKijun: 26, ichiSenkou: 52, ichiDisp: 26, ichiTenkanOn: false,
      watson: false, wH: 8, wMult: 3, wWin: 128,
    };
  }
  function withMa(onLens) {
    const I = blank(); I.ma.forEach(m => { m.on = onLens.includes(m.len); }); return I;
  }
  const PRESETS = [
    { id: 'bnc-regime', name: 'BNC 1 – Regime', builtin: true, note: 'Ichimoku baseline (Kijun 26, purple) + Leading Span A/B cloud only. Hide Tenkan and Chikou. Meant for BTC/ETH daily and weekly.',
      defaults: ['Ichimoku lengths 9/26/52/26 (TV default, not stated in BNC files)'],
      ind: Object.assign(blank(), { ichi: true, ichiTenkanOn: false }) },
    { id: 'bnc-ema', name: 'BNC 2 – EMA stack', builtin: true, note: '9 white step line, 30 purple, 50 orange, 100 baby blue, 200 red. No 21.',
      defaults: [], ind: withMa([9, 30, 50, 100, 200]) },
    { id: 'bnc-rsi', name: 'BNC 3 – RSI', builtin: true, note: 'RSI with 36/46/56/65 levels and a moving average.',
      defaults: ['RSI length 14 (TV default, not stated)', 'RSI MA length 14 (TV default, not stated)'],
      ind: Object.assign(blank(), { rsi: true, rsiMa: true, rsiMaLen: 14 }) },
    { id: 'bnc-stoch', name: 'BNC 4 – Stoch RSI', builtin: true, note: 'Slow Stoch RSI at TV default 3-3-14-14 plus BNC fast 3-3-6-9, lines at 20/50/80.',
      defaults: ['Slow Stoch RSI 3, 3, 14, 14 (TV default, not stated in BNC files)'],
      ind: Object.assign(blank(), { stoch: true, fstoch: true }) },
    { id: 'bnc-ext', name: 'BNC 5 – Extension', builtin: true, note: 'Keltner multiplier 1 + causal Nadaraya–Watson-style envelope (green/red). The public LuxAlgo script repaints; this one does not.',
      defaults: ['Keltner length 20 and ATR 10 (TV default, not stated)', 'Watson bandwidth 8, multiplier 3, window 128 (not in Chart FAQ)'],
      ind: Object.assign(blank(), { keltner: true, kcMult: 1, watson: true }) },
    { id: 'bnc-intraday', name: 'BNC Intraday core', builtin: true, note: 'Optional combo of RSI + both Stochs + Keltner/Watson, no EMAs. Not a BNC-named grouping.',
      defaults: ['Same default lengths as BNC 3–5'],
      ind: Object.assign(blank(), { rsi: true, rsiMa: true, stoch: true, fstoch: true, keltner: true, kcMult: 1, watson: true }) },
    { id: 'naked-all', name: 'Naked (all)', builtin: true, note: 'The current all-on Naked practice stack.',
      defaults: [],
      ind: Object.assign(blank(), { rsi: true, rsiMa: true, keltner: true, stoch: true, fstoch: true, ichi: true, ichiTenkanOn: true, watson: true,
        ma: withMa([9, 30, 50, 100, 200]).ma }) },
  ];
  // Deep-copy a preset's ind so callers can mutate it.
  const clone = v => JSON.parse(JSON.stringify(v));
  function store(list) { return list; }
  function loadStore(raw) {
    const d = raw && typeof raw === 'object' ? raw : { ts: 0, current: 'naked-all', user: [] };
    return { ts: d.ts || 0, current: d.current || 'naked-all', user: Array.isArray(d.user) ? d.user : [] };
  }
  function all(st) { return PRESETS.concat(st.user || []); }
  function find(st, id) { return all(st).find(t => t.id === id) || null; }
  function apply(st, id) {
    const t = find(st, id); if (!t) throw new Error('Unknown template');
    st = clone(st); st.current = id; st.ts = Date.now();
    return { store: st, ind: clone(t.ind), name: t.name, defaults: t.defaults || [], note: t.note || '' };
  }
  function save(st, name, ind, id) {
    st = clone(st);
    const row = { id: id || ('user-' + Date.now().toString(36)), name: String(name || 'Untitled').trim() || 'Untitled', builtin: false, ind: clone(ind), ts: Date.now() };
    const i = st.user.findIndex(t => t.id === row.id);
    if (i >= 0) st.user[i] = row; else st.user.push(row);
    st.current = row.id; st.ts = Date.now();
    return { store: st, id: row.id };
  }
  function rename(st, id, name) {
    st = clone(st); const t = st.user.find(x => x.id === id); if (!t) throw new Error('Cannot rename a built-in template');
    t.name = String(name || '').trim() || t.name; st.ts = Date.now(); return st;
  }
  function remove(st, id) {
    st = clone(st); const n = st.user.length; st.user = st.user.filter(t => t.id !== id);
    if (st.user.length === n) throw new Error('Cannot delete a built-in template');
    if (st.current === id) st.current = 'naked-all';
    st.ts = Date.now(); return st;
  }
  return { DEFAULTS, PRESETS, blank, clone, loadStore, all, find, apply, save, rename, remove };
});
