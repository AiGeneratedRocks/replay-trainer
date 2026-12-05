// Indicator templates: user-saved setups only. The chart starts with every indicator off.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.TPL = f(); })(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULTS = [];
  function blank() {
    return {
      vol: false, vwap: false, levels: false, sessions: false,
      ma: [
        { type: 'ema', len: 9, color: '#8b93a7', on: false },
        { type: 'ema', len: 21, color: '#8b93a7', on: false },
        { type: 'ema', len: 50, color: '#8b93a7', on: false },
        { type: 'ema', len: 100, color: '#8b93a7', on: false },
        { type: 'ema', len: 200, color: '#8b93a7', on: false },
      ],
      bb: false, bbLen: 20, bbMult: 2, rsi: false, rsiLen: 14, rsiLevels: [30, 70], rsiMa: false, rsiMaLen: 14, macd: false,
      keltner: false, kcLen: 20, kcMult: 1, kcAtr: 10,
      stoch: false, stochK: 3, stochD: 3, stochRsi: 14, stochLen: 14,
      fstoch: false, fK: 3, fD: 3, fRsi: 6, fLen: 9,
      ichi: false, ichiTenkan: 9, ichiKijun: 26, ichiSenkou: 52, ichiDisp: 26, ichiTenkanOn: false,
      watson: false, wH: 8, wMult: 3, wWin: 128,
    };
  }
  const PRESETS = [];
  const clone = v => JSON.parse(JSON.stringify(v));
  function loadStore(raw) {
    const d = raw && typeof raw === 'object' ? raw : { ts: 0, current: '', user: [] };
    return { ts: d.ts || 0, current: d.current || '', user: Array.isArray(d.user) ? d.user : [] };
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
    if (st.current === id) st.current = '';
    st.ts = Date.now(); return st;
  }
  return { DEFAULTS, PRESETS, blank, clone, loadStore, all, find, apply, save, rename, remove };
});
