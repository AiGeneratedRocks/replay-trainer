const test = require('node:test'), assert = require('node:assert/strict');
const I = require('../docs/indicators.js'), E = require('../docs/engine.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} !~ ${b}`);
const bars = cs => cs.map((c, i) => ({ t: i * 60, o: i ? cs[i - 1] : c, h: Math.max(c, i ? cs[i - 1] : c) + 0.5, l: Math.min(c, i ? cs[i - 1] : c) - 0.5, c, v: 10 }));

test('SMA / EMA: warm-up nulls, constant and linear inputs', () => {
  const b = bars([1, 2, 3, 4, 5, 6]);
  assert.deepEqual(I.sma(b, 3).slice(0, 3), [null, null, 2]); near(I.sma(b, 3)[5], 5);
  const e = I.ema(b, 3); assert.equal(e[1], null); near(e[2], 2); near(e[3], 3); near(e[5], 5);   // linear series: EMA(3) lags by exactly 1
  const k = I.ema(bars([7, 7, 7, 7, 7]), 2); near(k[4], 7);
});
test('RSI: all-up = 100, all-down = 0, alternating ~50', () => {
  near(I.rsi(bars([1, 2, 3, 4, 5, 6, 7, 8]), 5).at(-1), 100);
  near(I.rsi(bars([8, 7, 6, 5, 4, 3, 2, 1]), 5).at(-1), 0);
  const alt = I.rsi(bars(Array.from({ length: 60 }, (_, i) => 100 + (i % 2))), 14).at(-1); assert.ok(alt > 40 && alt < 60, alt);
});
test('MACD of a constant series is 0; Bollinger of constant has zero width', () => {
  const b = bars(Array(60).fill(50)), m = I.macd(b); near(m.line.at(-1), 0); near(m.signal.at(-1), 0); near(m.hist.at(-1), 0);
  const bb = I.bollinger(b, 20, 2); near(bb.up.at(-1), 50); near(bb.lo.at(-1), 50);
});
test('VWAP resets per day and weights by volume', () => {
  const b = [{ t: 0, h: 10, l: 10, c: 10, v: 1 }, { t: 60, h: 20, l: 20, c: 20, v: 3 }, { t: 86400, h: 5, l: 5, c: 5, v: 2 }];
  const v = I.vwap(b, t => Math.floor(t / 86400)); near(v[0], 10); near(v[1], 17.5); near(v[2], 5);
});
test('day levels: previous day H/L/C and today', () => {
  const b = [{ t: 0, h: 10, l: 5, c: 7 }, { t: 60, h: 12, l: 6, c: 11 }, { t: 86400, h: 13, l: 9, c: 10 }];
  const lv = I.dayLevels(b, t => Math.floor(t / 86400)); assert.deepEqual([lv.prev.h, lv.prev.l, lv.prev.c], [12, 5, 11]); assert.deepEqual([lv.today.h, lv.today.l], [13, 9]);
});
test('sessions: 10:00 New York in winter is London + NY, 07:00 Tokyo is between sessions', () => {
  const tzMin = (t, tz) => { const off = E.tzOffsetMs(t * 1000, tz) / 1000; return Math.floor(((t + off) % 86400 + 86400) % 86400 / 60); };
  assert.deepEqual(I.sessionAt(E.zonedToUnix(2026, 1, 14, 10, 0, 'America/New_York'), tzMin).sort(), ['london', 'ny']);
  assert.deepEqual(I.sessionAt(E.zonedToUnix(2026, 1, 14, 7, 0, 'Asia/Tokyo'), tzMin), []);
  assert.deepEqual(I.sessionAt(E.zonedToUnix(2026, 1, 14, 10, 0, 'Asia/Tokyo'), tzMin), ['asia']);
});
test('Naked stack: flat market sits on every line, a climb pins stochastic at 100', () => {
  const flat = Array.from({ length: 80 }, (_, i) => ({ t: i * 60, o: 10, h: 10, l: 10, c: 10, v: 1 }));
  const k = I.keltner(flat, 20, 1, 10); near(k.mid.at(-1), 10); near(k.up.at(-1), 10); near(k.lo.at(-1), 10);
  const ic = I.ichimoku(flat, 9, 26, 52, 26); near(ic.conv.at(-1), 10); near(ic.spanA.at(-1), 10); near(ic.leadA[25], 10);
  const w = I.watson(flat, 8, 3, 32); near(w.mid.at(-1), 10); near(w.up.at(-1), 10);
  const up = Array.from({ length: 40 }, (_, i) => ({ t: i * 60, o: i, h: i + 1, l: i - 1, c: i + 1, v: 1 }));
  const st = I.stochRsi(up, 6, 9, 3, 3); assert.ok(st.k.at(-1) > 90, st.k.at(-1));
  const read = I.nakedRead(flat, { ma: [{ type: 'ema', len: 9, on: true }], rsi: true, rsiLen: 14, stoch: true, fstoch: false, keltner: true, watson: true, wWin: 32, ichi: true });
  assert.equal(read.cloud, 'inside the cloud'); assert.equal(read.emas[0].vs, 'on'); assert.equal(read.kPos, 'holding the middle');
});
test('data file v2 unpack matches the packed rows', () => {
  const rows = [[1000, 1.1, 1.2, 1.0, 1.15, 5.5], [1060, 1.15, 1.16, 1.14, 1.141, 0]];
  const S = 1000, pk = { v: 2, p: 3, vp: 1, t0: 1000, c0: 1100, r: [[0, 0, 50, 100, 50, 55], [60, 0, 10, 1, -9, 0]] };
  assert.deepEqual(E.unpack(pk).map(r => r.map(x => Math.round(x * S) / S)), rows); assert.equal(E.unpack(rows), rows);
});
