// Unit tests for the cross-device merge rules (pure functions, no network).
const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../docs/sync.js');

const tr = (sid, n, pnl) => ({ id: n, sessionId: sid, sym: 'X', side: 'long', size: 1, entry: 100, exit: 100 + pnl, entryTime: 1000 + n * 100, exitTime: 1050 + n * 100, pnl, r: null, reason: 'manual' });
const acc = (o) => Object.assign({ epoch: 1, startBalance: 10000, pos: null, pending: [], nextOrderId: 1, ts: 10 }, o);
const snap = (o) => Object.assign({ account: acc(), trades: [], settings: { tz: 'UTC', ts: 1 }, session: null, eq: null, draw: null, notes: {}, played: [] }, o);

test('remote empty: local state is kept and everything needs pushing', () => {
  const L = snap({ trades: [tr('a', 1, 5)], played: ['k1'] });
  const m = S.merge(L, {});
  assert.equal(m.trades.length, 1); assert.deepEqual(m.played, ['k1']);
  const keys = Object.keys(S.diffKeys(S.toKeys(m), {}));
  assert.ok(keys.includes('account') && keys.includes('played') && keys.some(k => k.startsWith('trades:1:a')));
});

test('trades from both devices are unioned, de-duplicated and renumbered', () => {
  const shared = tr('a', 1, 5), mac = tr('a', 2, -3), phone = tr('b', 3, 8);
  const L = snap({ trades: [shared, mac] }), R = snap({ trades: [shared, phone], account: acc({ ts: 20 }) });
  const m = S.merge(L, R);
  assert.equal(m.trades.length, 3);
  assert.deepEqual(m.trades.map(t => t.id), [1, 2, 3]);
  assert.deepEqual(m.trades.map(t => t.pnl), [5, -3, 8]);
  // merging again from either side is stable (idempotent)
  assert.deepEqual(S.toKeys(S.merge(m, R)), S.toKeys(m));
  assert.deepEqual(S.toKeys(S.merge(R, m)), S.toKeys(m));
});

test('account position and pending orders: last write wins', () => {
  const pos = { side: 'long', size: 1, entry: 100, sessionId: 'a' };
  const L = snap({ account: acc({ ts: 50, pos }) }), R = snap({ account: acc({ ts: 40 }) });
  assert.deepEqual(S.merge(L, R).account.pos, pos);
  assert.equal(S.merge(R, L).account.pos.entry, 100);
  assert.equal(S.merge(L, snap({ account: acc({ ts: 60 }) })).account.pos, null);
});

test('a higher epoch (account reset) wins and drops older trades', () => {
  const L = snap({ account: acc({ epoch: 1, ts: 99 }), trades: [tr('a', 1, 5)] });
  const R = snap({ account: acc({ epoch: 2, startBalance: 500, ts: 5 }), trades: [] });
  const m = S.merge(L, R);
  assert.equal(m.account.epoch, 2); assert.equal(m.account.startBalance, 500); assert.equal(m.trades.length, 0);
  const keys = S.toKeys(m); assert.ok(!Object.keys(keys).some(k => k.startsWith('trades:1:')));
});

test('ts tie on the account prefers the side with more activity (legacy local data beats a blank device)', () => {
  const full = snap({ account: acc({ ts: 0 }), trades: [tr('a', 1, 5), tr('a', 2, 6)] }), blank = snap({ account: acc({ ts: 0 }) });
  assert.equal(S.merge(blank, full).trades.length, 2); assert.equal(S.merge(full, blank).trades.length, 2);
});

test('settings, session, drawings: last write wins; session equity curve follows the winning session', () => {
  const sa = { id: 'A', idx: 10, ts: 100 }, sb = { id: 'B', idx: 3, ts: 200 };
  const L = snap({ settings: { tz: 'UTC', ts: 300 }, session: sa, eq: { sid: 'A', pts: [[1, 1], [2, 2]] }, draw: { sym: 'A', h: [1], tl: [], ts: 5 } });
  const R = snap({ settings: { tz: 'America/Regina', ts: 100 }, session: sb, eq: { sid: 'B', pts: [[1, 9]] }, draw: { sym: 'B', h: [], tl: [], ts: 9 } });
  const m = S.merge(L, R);
  assert.equal(m.settings.tz, 'UTC'); assert.equal(m.session.id, 'B'); assert.equal(m.eq.sid, 'B'); assert.equal(m.draw.sym, 'B');
});

test('paused on one device, resumed on the other: the same bar index travels', () => {
  const L = snap({ session: { id: 'A', idx: 7, ts: 1 } }), R = snap({ session: { id: 'A', idx: 42, ts: 2 }, eq: { sid: 'A', pts: [[1, 1], [2, 2], [3, 3]] } });
  const m = S.merge(L, R); assert.equal(m.session.idx, 42); assert.equal(m.eq.pts.length, 3);
});

test('notes merge per session, played sessions are unioned', () => {
  const L = snap({ notes: { a: { text: 'old', ts: 1 }, b: { text: 'mac', ts: 5 } }, played: ['x', 'y'] });
  const R = snap({ notes: { a: { text: 'new', ts: 2 }, c: { text: 'ph', ts: 1 } }, played: ['y', 'z'] });
  const m = S.merge(L, R);
  assert.equal(m.notes.a.text, 'new'); assert.equal(m.notes.b.text, 'mac'); assert.equal(m.notes.c.text, 'ph');
  assert.deepEqual(m.played, ['x', 'y', 'z']);
});

test('toKeys / fromKeys round-trip, and only changed keys are diffed', () => {
  const m = S.merge(snap({ trades: [tr('a', 1, 5), tr('b', 2, 7)], session: { id: 'a', idx: 1, ts: 1 }, notes: { a: { text: 'hi', ts: 1 } }, played: ['k'] }), {});
  const keys = S.toKeys(m), back = S.merge(S.fromKeys(keys), {});
  assert.deepEqual(S.toKeys(back), keys);
  const m2 = S.merge(snap({ trades: m.trades.concat([tr('b', 3, 1)]), session: { id: 'a', idx: 1, ts: 1 }, notes: { a: { text: 'hi', ts: 1 } }, played: ['k'] }), {});
  const d = Object.keys(S.diffKeys(S.toKeys(m2), keys));
  assert.deepEqual(d, ['trades:1:b']);
});


test('templates, watchlist and alerts are last-write-wins and round-trip', () => {
  const L = snap({ templates: { ts: 10, current: 'a', user: [] }, watchlist: { ts: 10, syms: ['BTCUSDT'] }, alerts: { ts: 5, list: [{ id: '1', price: 1 }] } });
  const R = snap({ templates: { ts: 20, current: 'b', user: [{ id: 'u', name: 'Mine' }] }, watchlist: { ts: 1, syms: ['ETHUSDT'] }, alerts: { ts: 9, list: [{ id: '2', price: 2 }] } });
  const m = S.merge(L, R);
  assert.equal(m.templates.current, 'b');
  assert.deepEqual(m.watchlist.syms, ['BTCUSDT']);
  assert.equal(m.alerts.list[0].id, '2');
  const keys = S.toKeys(m), back = S.fromKeys(keys);
  assert.equal(back.templates.current, 'b');
  assert.deepEqual(back.watchlist.syms, ['BTCUSDT']);
  assert.equal(back.alerts.list[0].price, 2);
});
