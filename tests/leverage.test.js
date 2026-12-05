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

// ---- margin caps for non-crypto markets and prop challenges ----
test('cap classes and defaults', () => {
  const I = (sym, market) => ({ sym, market });
  assert.strictEqual(Lev.capFor(I('EURUSD', 'forex')), 30);
  assert.strictEqual(Lev.capFor(I('XAUUSD', 'forex')), 20);
  assert.strictEqual(Lev.capFor(I('ES=F', 'futures')), 20);
  assert.strictEqual(Lev.capFor(I('CL=F', 'futures')), 10);
  assert.strictEqual(Lev.capFor(I('BRENTCMDUSD', 'futures')), 10);
  assert.strictEqual(Lev.capFor(I('BTCUSDT', 'crypto')), 125);
  assert.strictEqual(Lev.capFor(I('BTCUSDT', 'crypto'), true), 5);
  assert.strictEqual(Lev.capFor(I('ETHUSDT', 'crypto'), true), 5);
  assert.strictEqual(Lev.capFor(I('SOLUSDT', 'crypto'), true), 2);
  assert.strictEqual(Lev.capFor(I('ES=F', 'futures'), true), 20);
  assert.strictEqual(Lev.capFor(I('AUDUSD', 'forex')), 20);
  assert.strictEqual(Lev.capFor(I('XAGUSD', 'forex')), 10);
});
test('capMaxSize: equity * cap of notional, adding and flipping', () => {
  assert.strictEqual(Lev.capMaxSize(10000, 30, 1.1, 0, 0, 1), 272727);               // 300k / 1.1
  assert.strictEqual(Lev.capMaxSize(10000, 30, 1.1, 110000, 0, 1), 172727);          // already 110k long
  assert.strictEqual(Lev.capMaxSize(10000, 30, 1.1, 0, 110000, 1), 372727);          // flipping a 110k short
  assert.strictEqual(Lev.capMaxSize(0, 30, 1.1, 0, 0, 1), 0);
  assert.strictEqual(Lev.capMaxSize(10000, 5, 60000, 0, 0, 0.001), 0.833);
});
test('stopOut below half the required margin', () => {
  assert.strictEqual(Lev.stopOut(5001, 300000, 30), false);   // margin 10k, half = 5k
  assert.strictEqual(Lev.stopOut(4999, 300000, 30), true);
  assert.strictEqual(Lev.stopOut(-1, 0, 30), false);
});
test('stopPastLiq rejects stops beyond liquidation', () => {
  assert.strictEqual(Lev.stopPastLiq('long', 89, 90), true);
  assert.strictEqual(Lev.stopPastLiq('long', 91, 90), false);
  assert.strictEqual(Lev.stopPastLiq('short', 111, 110), true);
  assert.strictEqual(Lev.stopPastLiq('short', null, 110), false);
});
test('futures: contracts against day margin, prop contract limit', () => {
  assert.strictEqual(Lev.futMaxContracts(10000, 'ES=F'), 20);
  assert.strictEqual(Lev.futMaxContracts(10000, 'NQ=F'), 10);
  assert.strictEqual(Lev.futMaxContracts(50000, 'ES=F', 50000), 4);
  assert.strictEqual(Lev.futMaxContracts(25000, 'ES=F', 25000), 1);
  assert.strictEqual(Lev.futMaxContracts(150000, 'ES=F', 150000), 12);
  assert.strictEqual(Lev.futMaxContracts(-5, 'ES=F'), 0);
  assert.strictEqual(Lev.futMaxContracts(10000, 'EURUSD'), null);
});
