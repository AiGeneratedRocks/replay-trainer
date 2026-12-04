const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../docs/engine.js'), P = require('../docs/prop.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const acct = (inst, o) => { const a = new E.Account({ startBalance: 50000 }); a.setContext(Object.assign({ sym: 'X', mult: 1 }, inst), 's'); Object.assign(a, o || {}); return a; };

test('crypto 0.04%/side taker fee on a 1 BTC round trip', () => {
  const a = acct({ sym: 'BTCUSDT', mult: 1 }, { spreadOn: false, commission: { type: 'pct', value: 0.04 } });
  a.order('long', 1, 100000, 0); a.flatten(101000, 60);
  const t = a.trades[0];
  near(t.comm, 100000 * 0.0004 + 101000 * 0.0004);   // 40 + 40.4
  near(t.gross, 1000); near(t.pnl, 1000 - 80.4); near(a.balance, 50000 + 919.6);
});

test('futures fixed fee per contract per side', () => {
  const a = acct({ sym: 'ES=F', mult: 50 }, { spreadOn: false, commission: { type: 'unit', value: 2.25 } });
  a.order('short', 2, 5000, 0); a.flatten(4990, 60);
  near(a.trades[0].gross, 10 * 50 * 2); near(a.trades[0].comm, 2 * 2.25 * 2); near(a.trades[0].pnl, 1000 - 9);
});

test('spread cost is the round-trip half-spreads and gross-before-costs adds it back', () => {
  const a = acct({ sym: 'EURUSD', mult: 100000, spread: 0.0001 }, { commission: { type: 'unit', value: 3.5 } });
  a.order('long', 1, a.ask(1.1000), 0);   // fills at 1.10005
  a.flatten(a.bid(1.1010), 60);            // exits at 1.10095
  const t = a.trades[0];
  near(t.gross, 90, 1e-6); near(t.spread, 10, 1e-6); near(t.grossMid, 100, 1e-6); near(t.comm, 7); near(t.pnl, 83, 1e-6);
  const c = E.Account.costs(a.trades); near(c.gross, 100, 1e-6); near(c.fees, 17, 1e-6); near(c.net, 83, 1e-6);
});

test('perp funding every 8h: longs pay, shorts receive; only boundaries crossed count', () => {
  const f = { rate: 0.01, every: 8 * 3600, anchor: 0, mode: 'perp' };
  assert.equal(E.Account.fundingPeriods(f, 7 * 3600, 7.5 * 3600), 0);
  assert.equal(E.Account.fundingPeriods(f, 7 * 3600, 8 * 3600), 1);
  assert.equal(E.Account.fundingPeriods(f, 1, 86400 + 1), 3);
  const L = acct({ mult: 1 }, { spreadOn: false, funding: f });
  L.order('long', 2, 50000, 7 * 3600); L.onTick(50000, 9 * 3600, true); L.onTick(50000, 17 * 3600, true); L.flatten(50000, 17 * 3600 + 5);
  near(L.trades[0].funding, 2 * 50000 * 0.0001 * 2); near(L.trades[0].pnl, -20);
  const S = acct({ mult: 1 }, { spreadOn: false, funding: f });
  S.order('short', 2, 50000, 7 * 3600); S.flatten(50000, 9 * 3600);
  near(S.trades[0].funding, -10); near(S.trades[0].pnl, 10);
});

test('prop-firm daily swap (fee mode) charges both sides and shows in unrealized', () => {
  const a = acct({ mult: 1 }, { spreadOn: false, funding: { rate: 0.033, every: 86400, anchor: 22 * 3600, mode: 'fee' } });
  a.order('short', 1, 100000, 20 * 3600); a.onTick(100000, 23 * 3600, true);
  near(a.unrealized(100000), -33); a.flatten(100000, 23 * 3600 + 1); near(a.trades[0].funding, 33);
});

test('partial close splits accrued funding pro rata', () => {
  const a = acct({ mult: 1 }, { spreadOn: false, funding: { rate: 0.1, every: 3600, anchor: 0, mode: 'fee' } });
  a.order('long', 4, 100, 10); a.onTick(100, 3600 + 10, true);   // 1 period: 4*100*0.001 = 0.4
  a.order('short', 1, 100, 3700); near(a.trades[0].funding, 0.1); a.flatten(100, 3800); near(a.trades[1].funding, 0.3);
});

test('Tradeify Select 50K: EOD trailing floor, 40% consistency, 3 days', () => {
  const c = P.create('tradeify50k'); assert.equal(c.target, 3000); assert.equal(c.maxLoss, 2000);
  const D = 86400, at = d => 1700000000 + d * D;
  P.update(c, { t: at(0), balance: 50000, equity: 50000, flat: true });
  P.onTrade(c, at(0), 1800); assert.equal(P.update(c, { t: at(0) + 60, balance: 51800, equity: 51800, flat: true }), null);
  // next day: floor trails the 51,800 close
  P.update(c, { t: at(1), balance: 51800, equity: 51800, flat: true }); assert.equal(P.floor(c), 49800);
  P.onTrade(c, at(1), 700); P.onTrade(c, at(2), 700);
  P.update(c, { t: at(2), balance: 53200, equity: 53200, flat: true });
  // 3,200 profit, best day 1,800 = 56% > 40%: not passed yet (needs 4,500 total)
  assert.equal(c.status, 'active'); assert.match(P.blockers(c, 53200).join(), /best day 1800/);
  P.onTrade(c, at(3), 1300); const r = P.update(c, { t: at(3) + 9, balance: 54500, equity: 54500, flat: true });
  assert.equal(r.kind, 'pass');
  // intraday touch of the trailing floor fails
  const d = P.create('tradeify50k'); P.update(d, { t: at(0), balance: 50000, equity: 50000, flat: true }); P.onTrade(d, at(0), 1000);
  P.update(d, { t: at(1), balance: 51000, equity: 51000, flat: false });
  assert.equal(P.update(d, { t: at(1) + 5, balance: 51000, equity: 48999, flat: false }).kind, 'fail');
});

test('HyroTrader One-Step: 4% daily from 00:00 equity, 40%-of-target day cap', () => {
  const c = P.create('hyro'); assert.equal(c.daily, 2000); assert.equal(c.maxLoss, 4000);
  P.update(c, { t: 0, balance: 50000, equity: 50500, flat: false });   // day starts with +500 open
  assert.equal(P.update(c, { t: 100, balance: 50000, equity: 48501, flat: false }), null);
  assert.equal(P.update(c, { t: 200, balance: 50000, equity: 48500, flat: false }).kind, 'fail');
  const h = P.create('hyro'); P.update(h, { t: 0, balance: 50000, equity: 50000, flat: true });
  P.onTrade(h, 10, 4500); P.onTrade(h, 86400 + 10, 400); P.onTrade(h, 2 * 86400 + 10, 200);
  assert.equal(P.consistency(h).counted, 2000 + 400 + 200);   // big day counts 2,000 (40% of 5,000)
  assert.equal(P.update(h, { t: 2 * 86400 + 20, balance: 55100, equity: 55100, flat: true }), null);
});

test('Breakout Classic: 3% of day-start balance, static floor; size scaling', () => {
  const c = P.create('breakout'); P.update(c, { t: 1800, balance: 52000, equity: 52000, flat: true });
  near(P.dailyLimit(c), 1560); assert.equal(P.floor(c), 47000);
  const big = P.create('breakout', { size: 100000 }); assert.equal(big.target, 10000); assert.equal(big.maxLoss, 6000);
  assert.deepEqual(big.commission, { type: 'pct', value: 0.04 });
});

test('custom challenge uses percentages of the size', () => {
  const c = P.create('custom', { size: 25000, targetPct: 10, maxLossPct: 6, dailyPct: 3, ddType: 'intraday' });
  assert.equal(c.target, 2500); assert.equal(c.maxLoss, 1500);
  P.update(c, { t: 0, balance: 25000, equity: 26000, flat: false }); assert.equal(P.floor(c), 24500);
});

test('Tradeify Select uses the published per-size table, not a straight scale', () => {
  const c = P.create('tradeify50k', { size: 100000 }); assert.equal(c.target, 6000); assert.equal(c.maxLoss, 3000);
  assert.throws(() => P.create('tradeify50k', { size: 70000 }));
  assert.deepEqual(P.sizesOf('tradeify50k'), [25000, 50000, 100000, 150000]);
  const h = P.create('hyro', { size: 200000 }); assert.equal(h.target, 20000); assert.equal(h.daily, 8000); assert.equal(h.maxLoss, 16000);
});
