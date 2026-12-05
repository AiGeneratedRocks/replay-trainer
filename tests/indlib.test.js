const test = require('node:test'), assert = require('assert');
const L = require('../docs/indlib.js');
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);

test('SMA known values', () => { assert.deepEqual(L.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]); });
test('EMA known values (seeded with the SMA)', () => { const e = L.ema([1, 2, 3, 4, 5], 3); assert.deepEqual(e.slice(0, 2), [null, null]); near(e[2], 2, 1e-12, 'seed'); near(e[3], 3, 1e-12, 'e3'); near(e[4], 4, 1e-12, 'e4'); });
test('RSI matches the Wilder textbook example (70.46 unrounded; StockCharts prints 70.53 from rounded averages)', () => {
  const c = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00];
  const r = L.rsi(c, 14);
  assert.equal(r[13], null); near(r[14], 70.464, 0.001, 'first RSI'); near(r[15], 66.250, 0.001, 'second RSI');
  assert.equal(L.rsi([1, 2, 3, 4, 5, 6], 3)[5], 100, 'only gains = 100');
});
test('MACD is EMA(fast) - EMA(slow), hist = macd - signal', () => {
  const a = Array.from({ length: 80 }, (_, i) => 100 + Math.sin(i / 5) * 3 + i * 0.1), m = L.macd(a, 12, 26, 9), f = L.ema(a, 12), s = L.ema(a, 26);
  near(m.macd[60], f[60] - s[60], 1e-9, 'macd'); near(m.hist[60], m.macd[60] - m.signal[60], 1e-9, 'hist');
  const flat = L.macd(new Array(60).fill(5), 12, 26, 9); near(flat.macd[59], 0, 1e-12, 'flat macd'); near(flat.signal[59], 0, 1e-12, 'flat signal');
});
test('ATR of bars with a constant 2-point range and no gaps is 2', () => {
  const b = Array.from({ length: 30 }, (_, i) => ({ t: i * 60, o: 10, h: 11, l: 9, c: 10, v: 1 }));
  const a = L.atr(b, 14); assert.equal(a[12], null); near(a[13], 2, 1e-12, 'seed'); near(a[29], 2, 1e-12, 'later');
});
test('Bollinger bands known values', () => {
  const r = L.bollinger([1, 2, 3], 3, 2); near(r.basis[2], 2, 1e-12, 'basis'); near(r.upper[2], 2 + 2 * Math.sqrt(2 / 3), 1e-12, 'upper'); near(r.lower[2], 2 - 2 * Math.sqrt(2 / 3), 1e-12, 'lower');
});
test('every study is causal: values on the first 200 bars do not change when more bars arrive', () => {
  const b = []; let p = 100; for (let i = 0; i < 400; i++) { const o = p; p += Math.sin(i / 7) + Math.cos(i / 3) * 0.5; b.push({ t: 1700000000 + i * 60, o, h: Math.max(o, p) + 0.3, l: Math.min(o, p) - 0.3, c: p, v: 100 + i % 17 }); }
  assert.ok(L.LIST.length >= 30, L.LIST.length + ' studies');
  for (const m of L.LIST) { if (m.id === 'vp') continue; const all = L.calc(m.id, b, {}), part = L.calc(m.id, b.slice(0, 200), {});
    for (const k of Object.keys(part)) { if (k === 'points') continue; for (let i = 0; i < 200; i++) { const x = all[k][i], y = part[k][i]; if (x == null && y == null) continue; assert.ok(Math.abs(x - y) < 1e-9, `${m.id}.${k} changed at ${i}`); } } }
});

test('VWAP over two days resets on day two and stays within that day\'s high and low', () => {
  const t0 = Math.floor(1700000000 / 86400) * 86400;
  const bars = [];
  for (let i = 0; i < 24; i++) bars.push({ t: t0 + i * 60, o: 100, h: 110, l: 90, c: 100, v: 10 + i });
  for (let i = 0; i < 24; i++) bars.push({ t: t0 + 86400 + i * 60, o: 200, h: 220, l: 200, c: 210, v: 10 + i });
  for (const inputs of [{}, { anchor: 'day' }, { anchor: 'session' }]) {
    const r = L.calc('vwap', bars, inputs);
    const d1 = r.v.slice(0, 24), d2 = r.v.slice(24);
    d1.forEach(v => assert.ok(v >= 90 && v <= 110, `day1 ${inputs.anchor || 'default'} ${v}`));
    d2.forEach(v => assert.ok(v >= 200 && v <= 220, `day2 ${inputs.anchor || 'default'} ${v}`));
    near(d2[0], (220 + 200 + 210) / 3, 1e-12, `day2 first typ ${inputs.anchor || 'default'}`);
    assert.ok(d1[23] < 120 && d2[23] > 190, 'the two days do not share a running average');
  }
  // session anchor with an open mid-day: pre-session is blank, session VWAP stays in that window
  const sess = t0 + 86400 + 8 * 60;
  const r = L.calc('vwap', bars, { anchor: 'session' }, { sessionStart: sess });
  r.v.slice(0, 24 + 8).forEach(v => assert.equal(v, null, 'pre-session'));
  r.v.slice(24 + 8).forEach(v => assert.ok(v >= 200 && v <= 220, 'session vwap ' + v));
  near(r.v[24 + 8], (220 + 200 + 210) / 3, 1e-12, 'resets at sessionStart');
});
