const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../docs/templates.js');

test('BNC presets exist and start from a clean slate (no leftover EMAs on RSI, etc.)', () => {
  const names = T.PRESETS.map(p => p.id);
  assert.deepEqual(names, ['bnc-regime', 'bnc-ema', 'bnc-rsi', 'bnc-stoch', 'bnc-ext', 'bnc-intraday', 'naked-all']);
  const ema = T.find({ user: [] }, 'bnc-ema').ind;
  assert.deepEqual(ema.ma.filter(m => m.on).map(m => [m.len, m.color, !!m.step]), [[9, '#e8eef8', true], [30, '#c77dff', false], [50, '#f0a04c', false], [100, '#7ec8ff', false], [200, '#f6465d', false]]);
  assert.equal(ema.ma.some(m => m.len === 21 && m.on), false);
  assert.equal(ema.rsi, false); assert.equal(ema.ichi, false);
  const r = T.find({ user: [] }, 'bnc-regime').ind;
  assert.equal(r.ichi, true); assert.equal(r.ichiTenkanOn, false); assert.ok(r.ma.every(m => !m.on));
  const rsi = T.find({ user: [] }, 'bnc-rsi').ind;
  assert.equal(rsi.rsi, true); assert.equal(rsi.rsiMa, true); assert.deepEqual(rsi.rsiLevels, [36, 46, 56, 65]);
  const st = T.find({ user: [] }, 'bnc-stoch').ind;
  assert.equal(st.stoch, true); assert.equal(st.fstoch, true); assert.equal(st.fRsi, 6); assert.equal(st.fLen, 9);
  const ex = T.find({ user: [] }, 'bnc-ext').ind;
  assert.equal(ex.keltner, true); assert.equal(ex.kcMult, 1); assert.equal(ex.watson, true);
  assert.ok(T.find({ user: [] }, 'bnc-ext').defaults.length >= 1, 'unknown settings are flagged as defaults');
});

test('apply / save / rename / delete user templates, built-ins are protected', () => {
  let st = T.loadStore(null);
  const a = T.apply(st, 'bnc-ema');
  assert.equal(a.name, 'BNC 2 – EMA stack'); assert.equal(a.store.current, 'bnc-ema'); assert.equal(a.ind.ma[0].on, true);
  const s = T.save(a.store, 'My scalp', a.ind);
  assert.ok(s.id.startsWith('user-'));
  st = T.rename(s.store, s.id, 'Scalp v2');
  assert.equal(T.find(st, s.id).name, 'Scalp v2');
  assert.throws(() => T.rename(st, 'bnc-ema', 'nope'));
  assert.throws(() => T.remove(st, 'bnc-ema'));
  st = T.remove(st, s.id);
  assert.equal(T.find(st, s.id), null);
  assert.equal(st.current, 'naked-all');
});
