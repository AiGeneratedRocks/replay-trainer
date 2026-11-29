const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../docs/engine.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} !~ ${b}`);

test('tickPath starts at open, ends at close, touches H/L, stays in range, deterministic', () => {
  for (const bar of [{ t: 1000, o: 100, h: 105, l: 99, c: 104 }, { t: 1060, o: 100, h: 101, l: 95, c: 96 }, { t: 1120, o: 5, h: 5, l: 5, c: 5 }]) {
    const p = E.tickPath(bar);
    assert.equal(p.length, 60); assert.equal(p[0], bar.o); assert.equal(p[59], bar.c);
    assert.equal(Math.max(...p), bar.h); assert.equal(Math.min(...p), bar.l);
    assert.deepEqual(p, E.tickPath(bar));
  }
});

test('custom timeframe text and day-aligned buckets', () => {
  assert.equal(E.parseTf('22'), 1320); assert.equal(E.parseTf('81m'), 4860); assert.equal(E.parseTf('9h'), 32400);
  assert.equal(E.parseTf('3D'), 259200); assert.equal(E.parseTf('1W'), 604800); assert.equal(E.parseTf('nope'), null);
  assert.equal(E.parseTf('3m'), 180); assert.equal(E.parseTf('3M'), 30 * 86400 * 3); assert.equal(E.parseTf('12M'), 30 * 86400 * 12);
  assert.equal(E.parseTf('27m'), 1620); assert.equal(E.parseTf('81m'), 4860);
  assert.equal(E.bucket(86340, 1320), 65 * 1320); assert.equal(E.bucket(86400, 1320), 86400);
  const monday = 4 * 86400; assert.equal(E.bucket(monday + 86400, 604800), monday);
});
test('aggregate 5m and forming candle never include future bars', () => {
  const bars = []; for (let i = 0; i < 20; i++) bars.push({ t: 600 + i * 60, o: i, h: i + 2, l: i - 1, c: i + 1, v: 1 });
  const a = E.aggregate(bars, 300);
  assert.equal(a.length, 4); assert.deepEqual(a[0], { t: 600, o: 0, h: 6, l: -1, c: 5, v: 5 });
  // played only bars 0..6 (7 bars), forming = bar 7 partially
  const played = bars.slice(0, 7), forming = { t: bars[7].t, o: 7, h: 7.5, l: 6.9, c: 7.2 };
  const c = E.formingCandle(played, forming, 300);   // bucket 900..1199 holds bars 5,6,7(forming)
  assert.equal(c.t, 900); assert.equal(c.o, 5); assert.equal(c.h, 8 /* bar6 high 8 */); assert.equal(c.l, 4); assert.equal(c.c, 7.2);
});

const inst = (o) => Object.assign({ sym: 'X', mult: 1 }, o);
test('long, TP fill, R multiple', () => {
  const a = new E.Account({ startBalance: 10000 }); a.setContext(inst({ mult: 50 }), 's1');
  a.order('long', 2, 5000, 1, { sl: 4990, tp: 5030 });          // risk = 10*2*50 = 1000
  assert.equal(a.pos.risk, 1000);
  assert.deepEqual(a.onTick(5010, 2, false), []);
  near(a.unrealized(5010), 1000);
  const ev = a.onTick(5030.5, 3, false);
  assert.equal(ev[0].trade.reason, 'TP'); near(ev[0].trade.exit, 5030);
  near(ev[0].trade.pnl, 30 * 2 * 50); near(ev[0].trade.r, 3); near(a.balance, 13000); assert.equal(a.pos, null);
});
test('short, SL fill, gap fills at tick price', () => {
  const a = new E.Account(); a.setContext(inst({ mult: 1 }), 's');
  a.order('short', 10, 100, 1, { sl: 101 });
  let ev = a.onTick(101.5, 2, true);                       // first tick of a bar => gap
  near(ev[0].trade.exit, 101.5); near(ev[0].trade.pnl, -15); near(ev[0].trade.r, -1.5);
  a.order('short', 10, 100, 3, { sl: 101 });
  ev = a.onTick(101.2, 4, false); near(ev[0].trade.exit, 101); near(ev[0].trade.pnl, -10); near(a.balance, 10000 - 25);
});
test('add, reduce, flip', () => {
  const a = new E.Account(); a.setContext(inst({ mult: 2 }), 's');
  a.order('long', 1, 100, 1); a.order('long', 3, 104, 2);
  near(a.pos.entry, 103); assert.equal(a.pos.size, 4);
  a.order('short', 1, 105, 3);                               // reduce by 1: pnl = 2*1*2 = 4
  near(a.trades[0].pnl, 4); assert.equal(a.pos.size, 3);
  a.order('short', 5, 106, 4);                               // closes 3 (pnl 3*3*2=18) and flips short 2
  near(a.trades[1].pnl, 18); assert.equal(a.pos.side, 'short'); assert.equal(a.pos.size, 2); near(a.pos.entry, 106);
  near(a.balance, 10000 + 22);
});
test('JPY quote converts to USD; wrong-side stops rejected', () => {
  const a = new E.Account(); a.setContext(inst({ sym: 'USDJPY', mult: 100000, quoteJPY: true }), 's');
  a.order('long', 1, 150, 1);
  near(a.pnl('long', 150, 151, 1), 100000 / 151);          // 1 lot, +1.00 yen
  assert.throws(() => a.order('long', 1, 150, 2, { sl: 151 }));
  assert.throws(() => new E.Account().order('short', 0, 1, 1));
});
test('summary + csv', () => {
  const a = new E.Account(); a.setContext(inst({ mult: 1 }), 's');
  a.order('long', 1, 10, 1, { sl: 9 }); a.flatten(12, 2);   // +2, 2R
  a.order('long', 1, 10, 3, { sl: 9 }); a.flatten(9.5, 4);  // -0.5, -0.5R
  const s = E.Account.summary(a.trades);
  assert.equal(s.trades, 2); assert.equal(s.winRate, 0.5); near(s.totalPnl, 1.5); near(s.totalR, 1.5); near(s.profitFactor, 4);
  assert.equal(E.Account.toCSV(a.trades).split('\n').length, 3);
});
test('time zone: 8:30 CT in CDT and CST', () => {
  assert.equal(new Date(E.zonedToUnix(2025, 10, 14, 8, 30, 'America/Chicago') * 1000).toISOString(), '2025-10-14T13:30:00.000Z');
  assert.equal(new Date(E.zonedToUnix(2025, 12, 2, 8, 30, 'America/Chicago') * 1000).toISOString(), '2025-12-02T14:30:00.000Z');
  assert.equal(E.localWeekday(E.zonedToUnix(2025, 10, 14, 8, 30, 'America/Chicago'), 'America/Chicago'), 2);
});

test('limit and stop orders: validation, fills, gap fills', () => {
  const a = new E.Account(); a.setContext(inst({ mult: 1 }), 's');
  assert.throws(() => a.placePending('limit', 'long', 1, 101, 100));     // buy limit above market
  assert.throws(() => a.placePending('stop', 'short', 1, 101, 100));     // sell stop above market
  const o = a.placePending('limit', 'long', 2, 99, 100, 1, { sl: 98, tp: 103 });
  assert.equal(a.pending.length, 1);
  assert.deepEqual(a.onTick(99.5, 2, false), []);
  const ev = a.onTick(98.9, 3, false);
  assert.equal(ev[0].type, 'fill'); near(ev[0].price, 99); assert.equal(a.pending.length, 0);
  assert.equal(a.pos.side, 'long'); near(a.pos.entry, 99); assert.equal(a.pos.sl, 98); near(a.pos.risk, 2);
  // sell stop gapping through on first tick fills at tick price
  const b = new E.Account(); b.setContext(inst({ mult: 1 }), 's');
  b.placePending('stop', 'short', 1, 95, 100, 1);
  const e2 = b.onTick(93, 2, true); near(e2[0].price, 93); near(b.pos.entry, 93);
  // move + cancel
  const c = new E.Account(); c.setContext(inst({ mult: 1 }), 's');
  const p = c.placePending('limit', 'short', 1, 105, 100, 1); c.movePending(p.id, 106, 100); assert.equal(c.pending[0].price, 106);
  assert.throws(() => c.movePending(p.id, 99, 100)); assert.ok(c.cancelPending(p.id)); assert.equal(c.pending.length, 0);
});

test('spread: buys at ask, long marks/exits at bid', () => {
  const a = new E.Account(); a.setContext(inst({ mult: 100, spread: 1 }), 's');   // half = 0.5
  near(a.ask(100), 100.5); near(a.bid(100), 99.5);
  a.order('long', 1, a.ask(100), 1, { tp: 105 });
  near(a.unrealized(100), (99.5 - 100.5) * 100);                                   // immediately -spread
  assert.deepEqual(a.onTick(104.4, 2, false), []);                                 // bid 103.9 < tp
  assert.equal(a.onTick(105.6, 3, false)[0].trade.reason, 'TP');                   // bid 105.1 >= tp
  const s = new E.Account(); s.setContext(inst({ mult: 1, spread: 2 }), 's'); s.spreadOn = false;
  near(s.ask(100), 100);
});

test('risk sizing, stop modes, R:R', () => {
  const es = inst({ sym: 'ES=F', mult: 50, step: 1, pip: 1 });
  assert.equal(E.sizeFromRisk(es, 500, 5, 5000), 2);                // 500 / (50*5) = 2 contracts
  assert.equal(E.sizeFromRisk(es, 100, 5, 5000), 0);                // can't afford 1 contract at that risk
  const eu = inst({ sym: 'EURUSD', mult: 100000, step: 0.01, pip: 0.0001 });
  near(E.sizeFromRisk(eu, 100, 0.0010, 1.1), 1);                    // 10 pips, $100 => 1 lot
  const jp = inst({ sym: 'USDJPY', mult: 100000, step: 0.01, pip: 0.01, quoteJPY: true });
  near(E.sizeFromRisk(jp, 100, 0.2, 150), 0.75);                    // 0.2 yen *100000/150 = $133 per lot
  let r = E.resolveStops(es, 'long', 5000, 2, 'pts', 5, 10);
  near(r.sl, 4995); near(r.tp, 5010); near(r.riskUsd, 500); near(r.rewardUsd, 1000); near(r.rr, 2);
  r = E.resolveStops(es, 'short', 5000, 2, 'usd', 500, 1000);
  near(r.sl, 5005); near(r.tp, 4990);
  r = E.resolveStops(eu, 'long', 1.1, 1, 'pts', 10, 20); near(r.sl, 1.099); near(r.tp, 1.102);
  r = E.resolveStops(es, 'long', 5000, 1, 'price', 4990, null); near(r.riskUsd, 500); assert.equal(r.tp, null);
});

test('max drawdown + summary extras', () => {
  const dd = E.Account.maxDrawdown([[0, 100], [1, 120], [2, 90], [3, 130], [4, 100]]);
  near(dd.abs, 30); near(dd.pct, 0.25);
  const a = new E.Account(); a.setContext(inst({ mult: 1 }), 's');
  a.order('long', 1, 10, 1); a.flatten(13, 2); a.order('long', 1, 10, 3); a.flatten(9, 4);
  const s = E.Account.summary(a.trades, [[0, 10000], [1, 10003], [2, 10002]]);
  near(s.maxDD, 1); near(s.avgWin, 3); near(s.avgLoss, -1);
});

test('pending orders survive JSON round trip', () => {
  const a = new E.Account(); a.setContext(inst({ mult: 1 }), 's'); a.placePending('limit', 'long', 1, 90, 100, 1);
  const b = new E.Account(JSON.parse(JSON.stringify(a.toJSON()))); assert.equal(b.pending.length, 1); assert.equal(b.nextOrderId, 2);
});

test('commissions (per unit and % of notional) and spread multiplier', () => {
  const a = new E.Account({ startBalance: 1000 }); a.setContext({ sym: 'X', mult: 1, spread: 2 }, 's');
  a.spreadMult = 0; a.commission = { type: 'unit', value: 1.5 };
  a.order('long', 2, 100, 1); const ev = a.order('short', 2, 110, 2);
  const t = ev[0].trade; assert.equal(t.gross, 20); assert.equal(t.comm, 6); assert.equal(t.pnl, 14); assert.equal(a.balance, 1014);
  a.spreadMult = 2; assert.equal(a.ask(100), 102);
  const b = new E.Account({ startBalance: 1000 }); b.setContext({ sym: 'Y', mult: 1, spread: 0 }, 's'); b.commission = { type: 'pct', value: 0.1 };
  b.order('long', 1, 1000, 1); const t2 = b.order('short', 1, 1000, 2)[0].trade; near(t2.comm, 2); near(t2.pnl, -2);
  assert.ok(Math.abs(b.rebalance() - 998) < 1e-9);
});

test('parses second, tick and range specs', () => {
  assert.equal(E.parseTf('5s'), 5);
  assert.equal(E.parseTf('1s'), 1);
  assert.deepEqual(E.parseSpec('10T'), { kind: 'tick', n: 10, id: '10T' });
  assert.deepEqual(E.parseSpec('100R'), { kind: 'range', n: 100, id: '100R' });
  assert.equal(E.parseTf('15'), 900);
  assert.equal(E.specId({ kind: 'time', sec: 5 }), '5s');
  assert.equal(E.tfStep('10T'), 1);
  assert.equal(E.tfStep(300), 300);
});

test('aggregates 1-second bars into 5s and 15s', () => {
  const src = [];
  for (let i = 0; i < 60; i++) src.push({ t: 1700000000 + i, o: 1 + i * 0.01, h: 1 + i * 0.01 + 0.01, l: 1 + i * 0.01, c: 1 + i * 0.01 + 0.005, v: 1 });
  const a = E.aggregate(src, 5);
  assert.equal(a.length, 12);
  assert.equal(a[0].t, 1700000000);
  assert.equal(a[1].t, 1700000005);
  assert.equal(a[0].v, 5);
  const b = E.aggregate(src, 15);
  // 15s buckets are day-aligned, so a start time not on a 15s boundary yields a short first/last bar
  assert.equal(b.length, 5);
  assert.equal(b[0].t, 1700000000 - (1700000000 % 15));
});

test('builds tick and range bars from trades', () => {
  const trades = [];
  let p = 100;
  for (let i = 0; i < 250; i++) { p += (i % 5 === 0 ? 0.05 : -0.01); trades.push({ t: 1700000000 + i, p, v: 2 }); }
  const t10 = E.barsFromTrades(trades, { kind: 'tick', n: 10 });
  assert.equal(t10.length, 25);
  assert.equal(t10[0].v, 20);
  const r = E.barsFromTrades(trades, { kind: 'range', n: 10, inc: 0.01 });
  assert.ok(r.length >= 1);
  assert.ok(r[0].h - r[0].l >= 0.1 || r.length === 1);
});

test('simulates 1-second bars from a 1-minute bar', () => {
  const out = E.secondsFromMinuteBars([{ t: 1700000000, o: 10, h: 12, l: 9, c: 11, v: 60 }]);
  assert.equal(out.length, 60);
  assert.equal(out[0].t, 1700000000);
  assert.equal(out[59].t, 1700000059);
  assert.ok(Math.abs(out.reduce((s, b) => s + b.v, 0) - 60) < 1e-9);
});

test('unpacks compact v3 trades', () => {
  const obj = { v: 3, kind: 'trd', p: 2, vp: 0, t0: 1700000000, p0: 10000, r: [[0, 0, 5], [1, 3, 2], [1, -1, 1]] };
  const rows = E.unpack(obj);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].t, 1700000000);
  assert.equal(rows[0].p, 100);
  assert.equal(rows[1].t, 1700000001);
  assert.equal(rows[1].p, 100.03);
  assert.equal(rows[2].p, 100.02);
});
