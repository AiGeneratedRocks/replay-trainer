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
  function smaVals(vals, n) {
    const out = new Array(vals.length).fill(null); let sum = 0, q = [];
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i]; if (v == null) { q = []; sum = 0; continue; }
      q.push(v); sum += v; if (q.length > n) sum -= q.shift();
      if (q.length === n) out[i] = sum / n;
    }
    return out;
  }
  function atr(bars, n) {
    n = n || 10; const out = new Array(bars.length).fill(null); let a = 0;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i], tr = i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c));
      if (i < n) { a += tr; if (i === n - 1) out[i] = a / n; continue; }
      a = (a * (n - 1) + tr) / n; out[i] = a;
    }
    return out;
  }
  // TradingView Keltner: EMA of close ± multiplier × Wilder ATR.
  function keltner(bars, len, mult, atrLen) {
    len = len || 20; mult = mult == null ? 1 : mult; atrLen = atrLen || 10;
    const mid = ema(bars, len), a = atr(bars, atrLen);
    const up = mid.map((m, i) => m != null && a[i] != null ? m + mult * a[i] : null);
    const lo = mid.map((m, i) => m != null && a[i] != null ? m - mult * a[i] : null);
    return { mid, up, lo };
  }
  // TradingView Stochastic RSI input order: K smooth, D smooth, RSI length, stochastic length.
  function stochRsi(bars, rsiLen, stochLen, kSm, dSm) {
    rsiLen = rsiLen || 14; stochLen = stochLen || 14; kSm = kSm || 3; dSm = dSm || 3;
    const r = rsi(bars, rsiLen), raw = new Array(bars.length).fill(null);
    for (let i = 0; i < r.length; i++) {
      if (r[i] == null || i < stochLen - 1) continue;
      let hi = -Infinity, lo = Infinity, ok = true;
      for (let j = i - stochLen + 1; j <= i; j++) { if (r[j] == null) { ok = false; break; } hi = Math.max(hi, r[j]); lo = Math.min(lo, r[j]); }
      if (ok) raw[i] = hi === lo ? r[i] : (r[i] - lo) / (hi - lo) * 100;
    }
    const k = smaVals(raw, kSm), d = smaVals(k, dSm);
    return { k, d };
  }
  function hlMid(bars, i, n) {
    let h = -Infinity, l = Infinity;
    for (let j = i - n + 1; j <= i; j++) { h = Math.max(h, bars[j].h); l = Math.min(l, bars[j].l); }
    return (h + l) / 2;
  }
  // Standard Ichimoku. spanA/spanB are the cloud at that bar (already shifted forward).
  // leadA/leadB are the next `disp` bars, which use only prices already printed.
  function ichimoku(bars, tenkan, kijun, senkou, disp) {
    tenkan = tenkan || 9; kijun = kijun || 26; senkou = senkou || 52; disp = disp || 26;
    const n = bars.length, conv = new Array(n).fill(null), base = new Array(n).fill(null);
    const spanA = new Array(n).fill(null), spanB = new Array(n).fill(null);
    const leadA = new Array(disp).fill(null), leadB = new Array(disp).fill(null);
    const put = (arr, lead, i, v) => { const at = i + disp; if (at < n) arr[at] = v; else if (at - n < disp) lead[at - n] = v; };
    for (let i = 0; i < n; i++) {
      if (i >= tenkan - 1) conv[i] = hlMid(bars, i, tenkan);
      if (i >= kijun - 1) base[i] = hlMid(bars, i, kijun);
      if (i >= senkou - 1) put(spanB, leadB, i, hlMid(bars, i, senkou));
      if (conv[i] != null && base[i] != null) put(spanA, leadA, i, (conv[i] + base[i]) / 2);
    }
    return { conv, base, spanA, spanB, leadA, leadB, disp };
  }
  // Causal Nadaraya-Watson envelope (LuxAlgo-style kernel). Each bar uses only itself and older bars,
  // so a replay cannot see the future. The published script repaints; this one does not.
  function watson(bars, h, mult, win) {
    h = h || 8; mult = mult == null ? 3 : mult; win = Math.max(8, win || 128);
    const n = bars.length, y = bars.map(b => b.c), mid = new Array(n).fill(null);
    const up = new Array(n).fill(null), lo = new Array(n).fill(null), twoh = 2 * h * h;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - win + 1); let num = 0, den = 0;
      for (let j = a; j <= i; j++) { const d = i - j, w = Math.exp(-(d * d) / twoh); num += y[j] * w; den += w; }
      mid[i] = num / den;
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - win + 1); let s = 0, c = 0;
      for (let j = a; j <= i; j++) { s += Math.abs(y[j] - mid[j]); c++; }
      const mae = s / c; up[i] = mid[i] + mult * mae; lo[i] = mid[i] - mult * mae;
    }
    return { mid, up, lo };
  }
  const last = a => a.length ? a[a.length - 1] : null;
  const rsiZone = v => v == null ? 'no read yet' : v >= 65 ? '65+ bull-trap zone' : v >= 56 ? 'above 56, bullish' : v >= 46 ? '46–56, coin flip' : v >= 36 ? 'below 46, bearish' : 'below 36, nothing good';
  // One-line read of the Naked stack on the last bar. `bars` must already be only the bars that have printed.
  function nakedRead(bars, opt) {
    const I = opt || {}, i = bars.length - 1; if (i < 0) return null;
    const px = bars[i].c, fmt = v => v == null ? null : Math.round(v * 100) / 100;
    const vs = (line) => line == null ? '—' : px > line ? 'above' : px < line ? 'below' : 'on';
    const emas = (I.ma || []).filter(m => m.on && m.type === 'ema').map(m => ({ len: m.len, v: last(ema(bars, m.len)), vs: vs(last(ema(bars, m.len))) }));
    const e100 = ema(bars, 100), e200 = ema(bars, 200);
    let cross = '100/200 not ready';
    if (e100[i] != null && e200[i] != null) {
      const now = e100[i] - e200[i], prev = i && e100[i - 1] != null && e200[i - 1] != null ? e100[i - 1] - e200[i - 1] : now;
      cross = prev === 0 || now === 0 || (prev > 0) === (now > 0) ? (now >= 0 ? '100 is above 200' : '100 is below 200') : (now > 0 ? '100 just crossed above 200' : '100 just crossed below 200');
    }
    const rv = I.rsi === false ? null : last(rsi(bars, I.rsiLen || 14));
    const slow = I.stoch === false ? null : stochRsi(bars, I.stochRsi || 14, I.stochLen || 14, I.stochK || 3, I.stochD || 3);
    const fast = I.fstoch === false ? null : stochRsi(bars, I.fRsi || 6, I.fLen || 9, I.fK || 3, I.fD || 3);
    const sk = slow ? last(slow.k) : null, fk = fast ? last(fast.k) : null;
    const skPrev = slow && i ? slow.k[i - 1] : null;
    const kc = I.keltner === false ? null : keltner(bars, I.kcLen || 20, I.kcMult == null ? 1 : I.kcMult, I.kcAtr || 10);
    let kPos = 'Keltner off';
    if (kc && kc.up[i] != null) kPos = px > kc.up[i] ? 'price above the channel' : px < kc.lo[i] ? 'price below the channel' : px >= kc.mid[i] ? 'holding the middle' : 'under the middle';
    const w = I.watson === false ? null : watson(bars, I.wH || 8, I.wMult == null ? 3 : I.wMult, I.wWin || 128);
    let wNote = '';
    if (w && kc && w.up[i] != null && kc.up[i] != null) {
      if (px > Math.max(kc.up[i], w.up[i]) || px < Math.min(kc.lo[i], w.lo[i])) wNote = 'Outside Keltner and Watson at the same time.';
      else if (w.up[i] < kc.up[i] && w.up[i] > kc.lo[i]) wNote = 'Green Watson band is inside the Keltner (bearish tell).';
      else if (w.lo[i] > kc.lo[i] && w.lo[i] < kc.up[i]) wNote = 'Red Watson band is inside the Keltner (bullish tell).';
    }
    const ic = I.ichi === false ? null : ichimoku(bars, I.ichiTenkan, I.ichiKijun, I.ichiSenkou, I.ichiDisp);
    let cloud = 'Cloud not ready';
    if (ic && ic.spanA[i] != null && ic.spanB[i] != null) {
      const top = Math.max(ic.spanA[i], ic.spanB[i]), bot = Math.min(ic.spanA[i], ic.spanB[i]);
      cloud = px > top ? 'above the cloud' : px < bot ? 'below the cloud' : 'inside the cloud';
    }
    const e9 = emas.find(m => m.len === 9);
    const filters = [];
    if (e9 && e9.vs === 'above' && sk != null && skPrev != null && sk > skPrev) filters.push('No short: price is above the 9 and stochastic is still rising.');
    if (sk != null && sk >= 80) filters.push('Stochastic is overbought. Do not open a long here.');
    if (sk != null && sk <= 20) filters.push('Stochastic is oversold. Do not open a short here.');
    if (fk != null && fk >= 40 && fk <= 60 && skPrev != null && sk != null && sk < skPrev) filters.push('Fast stochastic is stalling between 40 and 60.');
    return { px, emas, cross, cloud, rsi: rv, rsiZone: rsiZone(rv), stochK: sk, stochD: slow ? last(slow.d) : null, fastK: fk, fastD: fast ? last(fast.d) : null, kPos, wNote, filters, fmt };
  }
  return { sma, ema, emaVals, rsi, macd, bollinger, vwap, dayLevels, SESSIONS, sessionAt, smaVals, atr, keltner, stochRsi, ichimoku, watson, nakedRead };
});
