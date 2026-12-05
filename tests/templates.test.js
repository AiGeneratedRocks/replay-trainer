const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../docs/templates.js');

test('built-in presets are gone and a blank template leaves every indicator off', () => {
  assert.deepEqual(T.PRESETS, []);
  const b = T.blank();
  assert.ok(b.ma.every(m => !m.on));
  assert.deepEqual(b.ma.map(m => m.len), [9, 21, 50, 100, 200]);
  assert.equal(b.rsi, false);
  assert.equal(b.macd, false);
  assert.equal(b.bb, false);
  assert.equal(b.vwap, false);
  assert.equal(b.keltner, false);
  assert.equal(b.stoch, false);
  assert.equal(b.fstoch, false);
  assert.equal(b.ichi, false);
  assert.equal(b.watson, false);
  assert.deepEqual(b.rsiLevels, [30, 70]);
});

test('save / apply / rename / remove a user template', () => {
  let st = T.loadStore(null);
  assert.equal(st.current, '');
  assert.deepEqual(st.user, []);
  const ind = T.blank();
  ind.rsi = true;
  const s = T.save(st, 'My scalp', ind);
  assert.ok(s.id.startsWith('user-'));
  assert.equal(s.store.current, s.id);
  const a = T.apply(s.store, s.id);
  assert.equal(a.name, 'My scalp');
  assert.equal(a.ind.rsi, true);
  assert.equal(a.ind.ma[0].on, false);
  st = T.rename(a.store, s.id, 'Scalp v2');
  assert.equal(T.find(st, s.id).name, 'Scalp v2');
  assert.throws(() => T.rename(T.loadStore(null), 'missing', 'nope'));
  st = T.remove(st, s.id);
  assert.equal(T.find(st, s.id), null);
  assert.equal(st.current, '');
});
