const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../static/engine.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} !~ ${b}`);

test('tickPath starts at open, ends at close, touches H/L, stays in range, deterministic', () => {
  for (const bar of [{ t: 1000, o: 100, h: 105, l: 99, c: 104 }, { t: 1060, o: 100, h: 101, l: 95, c: 96 }, { t: 1120, o: 5, h: 5, l: 5, c: 5 }]) {
    const p = E.tickPath(bar);
    assert.equal(p.length, 60); assert.equal(p[0], bar.o); assert.equal(p[59], bar.c);
    assert.equal(Math.max(...p), bar.h); assert.equal(Math.min(...p), bar.l);
    assert.deepEqual(p, E.tickPath(bar));
  }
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
