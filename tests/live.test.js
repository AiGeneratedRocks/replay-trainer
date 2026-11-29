const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../docs/engine.js'), Live = require('../docs/live.js');
const inst = { sym: 'TEST', mult: 1, dec: 2, spread: 0 };
// 24h of 1m bars from t0: drifts down 0.05/min from 100, with a weekend-style 2h gap after bar 300
function mkBars(t0) { const out = []; let p = 100; for (let i = 0; i < 1440; i++) { if (i >= 300 && i < 420) continue; const o = p, c = +(p - 0.05).toFixed(2); out.push({ t: t0 + i * 60, o, h: o + 0.02, l: c - 0.02, c }); p = c; } return out; }

test('time anchor: data time = data0 + wall elapsed at 1x, capped at 76h', () => {
  const wall0 = Date.UTC(2026, 10, 27, 23, 0), L = Live.create(1700000000, wall0);
  assert.equal(Live.dataNow(L, wall0), 1700000000);
  assert.equal(Live.dataNow(L, wall0 + 10 * 3600e3), 1700000000 + 36000);
  assert.equal(Live.left(L, wall0 + 10 * 3600e3), 66 * 3600);
  assert.equal(Live.dataNow(L, wall0 + 100 * 3600e3), 1700000000 + 76 * 3600);
  assert.ok(Live.done(L, wall0 + 76 * 3600e3) && !Live.done(L, wall0 + 75 * 3600e3));
  assert.equal(Live.dataNow(L, wall0 - 5000), 1700000000);      // a clock that is behind never rewinds before the start
});

test('reopen after 10h: catch-up lands on the right bar and fills the stop hit while closed, in order', () => {
  const t0 = 1764284400, bars = mkBars(t0), wall0 = 1e12, L = Live.create(t0, wall0);
  const a = new E.Account({ startBalance: 10000 }); a.setContext(inst, 's');
  // minute 2: long 10 @ ~99.9 with stop 95 (hit ~100 min later) and target far away; plus a sell limit at 120 (never reached)
  let st = Live.catchUp(a, bars, { idx: 0, tick: 0 }, Live.dataNow(L, wall0 + 120e3), { tickPath: b => E.tickPath(b, 60) });
  assert.deepEqual([st.idx, st.tick], [2, 0]);
  const px = bars[2].o; a.order('long', 10, px, bars[2].t, { sl: 95, tp: 130 });
  a.placePending('limit', 'short', 1, 120, px, bars[2].t);
  const saved = JSON.parse(JSON.stringify(a.toJSON())), savedSt = { idx: st.idx, tick: st.tick };
  // "close the tab", come back 10h later on another device: rebuild account from the saved state
  const b = new E.Account(saved); b.setContext(inst, 's');
  const target = Live.dataNow(L, wall0 + 10 * 3600e3);
  st = Live.catchUp(b, bars, savedSt, target, { tickPath: x => E.tickPath(x, 60) });
  // 10h = 600 min of wall time; 120 min of that is the data gap => 480 bars played
  assert.equal(bars[st.idx].t, t0 + 600 * 60); assert.equal(st.tick, 0);
  const closes = st.events.filter(e => e.type === 'close');
  assert.equal(closes.length, 1); assert.equal(closes[0].trade.reason, 'SL');
  assert.ok(closes[0].trade.exitTime > bars[2].t && closes[0].trade.exitTime < t0 + 300 * 60, 'stop filled when price crossed 95, before the gap');
  assert.ok(Math.abs(closes[0].trade.exit - 95) < 0.1); assert.equal(b.pos, null);
  assert.equal(b.pending.length, 1, 'untouched limit order still working');
  assert.ok(Math.abs(b.balance - (10000 + (closes[0].trade.exit - px) * 10)) < 1e-6);
});

test('market closed during the gap, open again after it; default start is the latest Friday with 3 days after', () => {
  const t0 = 1764284400, bars = mkBars(t0), idx = bars.findIndex(b => b.t >= t0 + 300 * 60);
  assert.deepEqual(Live.marketState(bars, idx, t0 + 330 * 60), { open: false, until: t0 + 420 * 60 });
  assert.equal(Live.marketState(bars, idx, t0 + 420 * 60).open, true);
  const days = ['2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-20', '2026-11-21', '2026-11-22'];
  const z = (y, m, d, hh, mm) => Date.UTC(y, m - 1, d, hh, mm) / 1000;
  assert.equal(Live.defaultStart(days, z, 'UTC', 18, 0, [1, 2, 3]), Date.UTC(2026, 10, 13, 18) / 1000);   // 11-20 lacks 11-23
  assert.equal(Live.fmtDur(36000 + 61), '10:01:01');
});
