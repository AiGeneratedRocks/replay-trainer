// Indicator math for the Replay Trainer (pure functions, unit-tested in node).
// Input bars: [{t,o,h,l,c,v}] oldest first. Outputs are arrays aligned to bars (null where not enough data yet).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ind = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const src = (b, s) => s === 'hl2' ? (b.h + b.l) / 2 : s === 'hlc3' ? (b.h + b.l + b.c) / 3 : b[s || 'c'];

  function sma(bars, n, s) {
    const out = new Array(bars.length).fill(null); let sum = 0;
    for (let i = 0; i < bars.length; i++) {
      sum += src(bars[i], s); if (i >= n) sum -= src(bars[i - n], s);
      if (i >= n - 1) out[i] = sum / n;
    }
    return out;
  }
  function emaVals(vals, n) {
    const out = new Array(vals.length).fill(null), k = 2 / (n + 1); let e = null, seed = 0, cnt = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i]; if (v == null) continue;
      if (e == null) { seed += v; cnt++; if (cnt === n) { e = seed / n; out[i] = e; } continue; }
      e = v * k + e * (1 - k); out[i] = e;
    }
    return out;
  }
  const ema = (bars, n, s) => emaVals(bars.map(b => src(b, s)), n);

  // Wilder RSI
  function rsi(bars, n) {
    n = n || 14; const out = new Array(bars.length).fill(null); let ag = 0, al = 0;
    for (let i = 1; i < bars.length; i++) {
      const d = bars[i].c - bars[i - 1].c, g = Math.max(d, 0), l = Math.max(-d, 0);
      if (i <= n) { ag += g / n; al += l / n; if (i === n) out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); continue; }
      ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n;
      out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    }
    return out;
  }
  function macd(bars, fast, slow, sig) {
    fast = fast || 12; slow = slow || 26; sig = sig || 9;
    const f = ema(bars, fast), s = ema(bars, slow), line = bars.map((_, i) => f[i] != null && s[i] != null ? f[i] - s[i] : null);
    const signal = emaVals(line, sig), hist = line.map((v, i) => v != null && signal[i] != null ? v - signal[i] : null);
    return { line, signal, hist };
  }
  function bollinger(bars, n, mult) {
    n = n || 20; mult = mult == null ? 2 : mult;
    const mid = sma(bars, n), up = new Array(bars.length).fill(null), lo = new Array(bars.length).fill(null);
    for (let i = n - 1; i < bars.length; i++) {
      let ss = 0; for (let j = i - n + 1; j <= i; j++) ss += (bars[j].c - mid[i]) ** 2;
      const sd = Math.sqrt(ss / n); up[i] = mid[i] + mult * sd; lo[i] = mid[i] - mult * sd;
    }
    return { mid, up, lo };
  }
  // VWAP anchored at each new "day" (dayKey(t) changes). Typical price weighted by volume; zero-volume bars count as weight 1.
  function vwap(bars, dayKey) {
    const out = new Array(bars.length).fill(null); let k = null, pv = 0, vv = 0;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i], d = dayKey(b.t);
      if (d !== k) { k = d; pv = 0; vv = 0; }
      const w = b.v > 0 ? b.v : 1; pv += src(b, 'hlc3') * w; vv += w; out[i] = pv / vv;
    }
    return out;
  }
  // Day levels: for the day containing the last bar -> today's high/low so far; for the previous day -> its high/low/close.
  function dayLevels(bars, dayKey) {
    if (!bars.length) return null;
    const days = []; let cur = null;
    for (const b of bars) {
      const d = dayKey(b.t);
      if (!cur || cur.d !== d) { cur = { d, h: b.h, l: b.l, c: b.c, t0: b.t }; days.push(cur); }
      else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; }
    }
    const today = days[days.length - 1], prev = days.length > 1 ? days[days.length - 2] : null;
    return { today, prev };
  }
  // trading sessions in their home time zones. tzMinutes(t, tz) -> minutes since local midnight.
  const SESSIONS = [
    { id: 'asia', name: 'Asia', tz: 'Asia/Tokyo', from: 9 * 60, to: 15 * 60, color: 'rgba(76,141,255,0.07)' },
    { id: 'london', name: 'London', tz: 'Europe/London', from: 8 * 60, to: 16 * 60 + 30, color: 'rgba(240,180,76,0.06)' },
    { id: 'ny', name: 'New York', tz: 'America/New_York', from: 9 * 60 + 30, to: 16 * 60, color: 'rgba(46,189,133,0.06)' },
  ];
  function sessionAt(t, tzMinutes) {
    const on = [];
    for (const s of SESSIONS) { const m = tzMinutes(t, s.tz); if (m >= s.from && m < s.to) on.push(s.id); }
    return on;
  }
  return { sma, ema, emaVals, rsi, macd, bollinger, vwap, dayLevels, SESSIONS, sessionAt };
});
