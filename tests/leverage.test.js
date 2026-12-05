const test = require('node:test'), assert = require('assert');
const Lev = require('../docs/leverage.js');
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);

test('margin is notional / leverage at several leverages', () => {
  near(Lev.margin(10000, 1), 10000, '1x'); near(Lev.margin(10000, 10), 1000, '10x');
  near(Lev.margin(10000, 125), 80, '125x'); near(Lev.margin(10000, 500), 80, 'clamped to 125x');
});
test('max size follows leverage and rounds down to the step', () => {
  assert.equal(Lev.maxSize(1000, 50000, 1, 1, 0.001), 0.02);
  assert.equal(Lev.maxSize(1000, 50000, 10, 1, 0.001), 0.2);
  assert.equal(Lev.maxSize(1000, 50000, 125, 1, 0.001), 2.5);
  assert.equal(Lev.maxSize(71.85, 3000, 20, 1, 0.001), 0.479);
  assert.equal(Lev.maxSize(0, 50000, 125, 1), 0);
});
test('liquidation price long and short', () => {
  near(Lev.liqPrice('long', 50000, 10), 50000 * (1 - 0.1 + Lev.MMR), 'long 10x');
  near(Lev.liqPrice('short', 50000, 10), 50000 * (1 + 0.1 - Lev.MMR), 'short 10x');
  near(Lev.liqPrice('long', 50000, 125), 50000 * (1 - 0.008 + Lev.MMR), 'long 125x');
  near(Lev.liqPrice('short', 50000, 125), 50000 * (1 + 0.008 - Lev.MMR), 'short 125x');
  near(Lev.liqPrice('short', 100, 1), 100 * (2 - Lev.MMR), 'short 1x');
  assert.equal(Lev.liqPrice('long', 100, 1), 0);
  assert.ok(Lev.liqPrice('long', 100, 125) > Lev.liqPrice('long', 100, 20), 'higher leverage liquidates closer to entry');
});
test('hit checks the bar range on the right side', () => {
  const l = Lev.liqPrice('long', 100, 50);
  assert.ok(Lev.hit('long', l, l - 0.01, 101)); assert.ok(!Lev.hit('long', l, l + 0.01, 101));
  const s = Lev.liqPrice('short', 100, 50);
  assert.ok(Lev.hit('short', s, 99, s)); assert.ok(!Lev.hit('short', s, 99, s - 0.01));
});
test('100% of max size uses the whole available balance as margin (no 2x reserve)', () => {
  for (const lev of [1, 10, 50, 125]) {
    const avail = 10000, price = 42000, size = Lev.maxSize(avail, price, lev, 1, 0.001);
    const m = Lev.margin(size * price, lev);
    assert.ok(m <= avail && m > avail - price * 0.001 / lev - 1e-6, `${lev}x margin ${m}`);
    for (const pct of [25, 50, 75]) {
      const part = Math.floor(size * pct / 100 / 0.001 + 1e-9) * 0.001;
      assert.ok(Math.abs(Lev.margin(part * price, lev) - avail * pct / 100) <= 2 * price * 0.001 / lev + 1e-6, `${pct}% at ${lev}x`);
    }
  }
});
test('fees are reserved: margin plus round-trip fee fits in the balance', () => {
  const avail = 10000, price = 42000, fee = 0.0005, size = Lev.maxSize(avail, price, 125, 1, 0.001, fee);
  const notional = size * price;
  assert.ok(Lev.margin(notional, 125) + 2 * fee * notional <= avail + 1e-6);
  assert.ok(Lev.margin(notional, 125) + 2 * fee * notional > avail - price * 0.002);
});
