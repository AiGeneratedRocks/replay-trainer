// docs/sync.js sanitize(): anything pulled from the cloud (or left over from the old shared profile) is untrusted.
const test = require('node:test'), assert = require('node:assert');
const Sync = require('../docs/sync.js');
const T = (o) => Object.assign({ sessionId: 's1', sym: 'BTCUSDT', side: 'long', size: 1, entry: 100, exit: 110, pnl: 10, entryTime: 1, exitTime: 2, reason: 'tp' }, o);

test('strings lose < > " and backticks everywhere except notes', () => {
  const s = Sync.sanitize({ settings: { tf: 60, look: { name: '<img src=x onerror=alert(1)>"x' } }, alerts: [{ id: '1" onclick="x', sym: 'BTC<b>', note: '`hi`' }],
    notes: { s1: { text: 'buy < 100 and "hold"', ts: 5 } }, trades: [T({ reason: '<script>alert(1)</script>' })] });
  assert.strictEqual(s.settings.look.name, 'img src=x onerror=alert(1)x');
  assert.strictEqual(s.alerts[0].id, '1 onclick=x'); assert.strictEqual(s.alerts[0].sym, 'BTCb'); assert.strictEqual(s.alerts[0].note, 'hi');
  assert.strictEqual(s.notes.s1.text, 'buy < 100 and "hold"');
  assert.strictEqual(s.trades[0].reason, 'scriptalert(1)/script');
});
test('trades with a bad side or non-numeric fields are dropped; numeric strings become numbers', () => {
  const s = Sync.sanitize({ trades: [T({ side: 'long" onmouseover="x' }), T({ size: '1 onclick=x' }), T({ size: '2', side: 'short' })] });
  assert.strictEqual(s.trades.length, 1); assert.strictEqual(s.trades[0].size, 2); assert.strictEqual(s.trades[0].side, 'short');
});
test('bad positions and pending orders are removed; tfFav keeps numbers only', () => {
  const s = Sync.sanitize({ account: { epoch: 0, pos: { side: 'x' }, pending: [{ type: 'limit', side: 'long', price: 5 }, { type: '<b>', side: 'long', price: 5 }, { type: 'stop', side: 'short', price: 'abc' }] }, settings: { tfFav: [60, '300', 'x<y'] } });
  assert.strictEqual(s.account.pos, null); assert.strictEqual(s.account.pending.length, 1);
  assert.deepStrictEqual(s.settings.tfFav, [60, 300]);
});
test('prototype keys are ignored and wrong types become null', () => {
  const s = Sync.sanitize(JSON.parse('{"settings":{"__proto__":{"polluted":1},"tf":60},"session":"<b>","played":["a<b"]}'));
  assert.strictEqual({}.polluted, undefined); assert.strictEqual(s.settings.tf, 60); assert.strictEqual(s.session, null); assert.deepStrictEqual(s.played, ['ab']);
});
test('sanitizeStorage cleans rt.* keys in place and keeps good data', () => {
  const m = new Map(), st = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
  st.setItem('rt.account', JSON.stringify({ startBalance: 10000, epoch: 0, pending: [], trades: [T(), T({ side: '"><img>' })] }));
  st.setItem('rt.alerts', JSON.stringify([{ id: '"x', sym: 'BTC' }]));
  st.setItem('rt.notes', JSON.stringify({ s1: { text: '<keep>', ts: 1 } }));
  Sync.sanitizeStorage(st);
  const a = JSON.parse(m.get('rt.account'));
  assert.strictEqual(a.trades.length, 1); assert.strictEqual(a.startBalance, 10000);
  assert.strictEqual(JSON.parse(m.get('rt.alerts'))[0].id, 'x');
  assert.strictEqual(JSON.parse(m.get('rt.notes')).s1.text, '<keep>');
  assert.strictEqual(m.get('rt.settings'), undefined);
});
test('a clean snapshot survives merge after sanitize unchanged', () => {
  const snap = { account: { epoch: 0, startBalance: 10000, pos: null, pending: [], nextOrderId: 1, ts: 3 }, trades: [T()], settings: { tf: 60, ts: 2 }, notes: {}, played: ['BTCUSDT|2024-01-01'] };
  const s = Sync.sanitize(snap);
  assert.deepStrictEqual(Sync.toKeys(Sync.merge({}, s)), Sync.toKeys(Sync.merge({}, snap)));
});
