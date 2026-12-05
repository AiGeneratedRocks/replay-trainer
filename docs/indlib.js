// Indicator library: every study is computed from bars[0..i] only (no look-ahead). Pure functions, UMD.
// calc(id, bars, inputs) -> { plotKey: Array<number|null> } aligned with bars (ZigZag returns sparse points via .points).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IndLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const N = v => (v == null || !isFinite(v) ? null : v);
  const src = (bars, s) => bars.map(b => s === 'open' ? b.o : s === 'high' ? b.h : s === 'low' ? b.l : s === 'hl2' ? (b.h + b.l) / 2 : s === 'hlc3' ? (b.h + b.l + b.c) / 3 : s === 'ohlc4' ? (b.o + b.h + b.l + b.c) / 4 : b.c);
  function sma(a, n) { const r = new Array(a.length).fill(null); let s = 0, k = 0; for (let i = 0; i < a.length; i++) { if (a[i] == null) { continue; } s += a[i]; k++; if (k > n) { s -= a[i - n]; k = n; } if (k === n) r[i] = s / n; } return r; }
  function ema(a, n) { const r = new Array(a.length).fill(null), al = 2 / (n + 1); let p = null, seed = [], st = -1;
    for (let i = 0; i < a.length; i++) { if (a[i] == null) continue; if (p == null) { seed.push(a[i]); if (seed.length === n) { p = seed.reduce((x, y) => x + y, 0) / n; r[i] = p; } continue; } p = a[i] * al + p * (1 - al); r[i] = p; } return r; }
  function rma(a, n) { const r = new Array(a.length).fill(null); let p = null, seed = [];
    for (let i = 0; i < a.length; i++) { if (a[i] == null) continue; if (p == null) { seed.push(a[i]); if (seed.length === n) { p = seed.reduce((x, y) => x + y, 0) / n; r[i] = p; } continue; } p = (p * (n - 1) + a[i]) / n; r[i] = p; } return r; }
  function wma(a, n) { const r = new Array(a.length).fill(null), d = n * (n + 1) / 2; for (let i = n - 1; i < a.length; i++) { let s = 0, ok = true; for (let j = 0; j < n; j++) { const v = a[i - j]; if (v == null) { ok = false; break; } s += v * (n - j); } if (ok) r[i] = s / d; } return r; }
  function stdev(a, n) { const m = sma(a, n); return a.map((_, i) => { if (m[i] == null) return null; let s = 0; for (let j = 0; j < n; j++) s += (a[i - j] - m[i]) ** 2; return Math.sqrt(s / n); }); }
  function highest(a, n, i) { let m = -Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.max(m, a[j]); return m; }
  function lowest(a, n, i) { let m = Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.min(m, a[j]); return m; }
  function tr(bars) { return bars.map((b, i) => i ? Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)) : b.h - b.l); }
  function atr(bars, n) { return rma(tr(bars), n); }
  function rsi(a, n) { const up = [], dn = []; for (let i = 0; i < a.length; i++) { const d = i ? a[i] - a[i - 1] : null; up.push(d == null ? null : Math.max(d, 0)); dn.push(d == null ? null : Math.max(-d, 0)); }
    const u = rma(up, n), d = rma(dn, n); return a.map((_, i) => u[i] == null ? null : d[i] === 0 ? 100 : 100 - 100 / (1 + u[i] / d[i])); }
  function macd(a, f, s, sig) { const ef = ema(a, f), es = ema(a, s), m = a.map((_, i) => ef[i] == null || es[i] == null ? null : ef[i] - es[i]); const sg = ema(m, sig); return { macd: m, signal: sg, hist: m.map((v, i) => v == null || sg[i] == null ? null : v - sg[i]) }; }
  function bollinger(a, n, k) { const m = sma(a, n), sd = stdev(a, n); return { upper: m.map((v, i) => v == null ? null : v + k * sd[i]), basis: m, lower: m.map((v, i) => v == null ? null : v - k * sd[i]) }; }
  const dayKey = t => Math.floor(t / 86400);
  const weekKey = t => Math.floor((dayKey(t) + 4) / 7);
  // VWAP typical price is hlc3. Resets at the chosen anchor. 'session' starts at ctx.sessionStart
  // (the replay session open) and falls back to a UTC/market day when no session is given.
  function vwapPeriod(t, anchor, ctx) {
    const dk = (ctx && ctx.dayKey) || dayKey;
    if (anchor === 'week') return 'w' + ((ctx && ctx.weekKey) ? ctx.weekKey(t) : weekKey(t));
    if (anchor === 'session' && ctx && ctx.sessionStart != null) return t >= ctx.sessionStart ? 's' + ctx.sessionStart : 'pre' + dk(t);
    return 'd' + dk(t);
  }
  function vwap(bars, inp, ctx) {
    const typ = src(bars, !inp.source || inp.source === 'close' ? 'hlc3' : inp.source);
    const anchor = inp.anchor || 'session';
    let pv = 0, vv = 0, prev = null;
    return { v: bars.map((x, k) => {
      const key = vwapPeriod(x.t, anchor, ctx);
      if (k && key !== prev) { pv = 0; vv = 0; }
      prev = key;
      if (anchor === 'session' && ctx && ctx.sessionStart != null && x.t < ctx.sessionStart) return null;
      if (typ[k] == null) return null;
      const w = x.v > 0 ? x.v : 1;
      pv += typ[k] * w; vv += w;
      return pv / vv;
    }) };
  }
  const CAT = ['Trend', 'Momentum', 'Volatility', 'Volume', 'Bands and Channels', 'Levels'];
  const C = ['#2962ff', '#f0a04c', '#c77dff', '#3dd68c', '#f6465d', '#36c5f0', '#e8eef8'];
  const num = (key, label, def, min, step) => ({ key, label, type: 'number', def, min: min == null ? 1 : min, step: step || 1 });
  const srcIn = { key: 'source', label: 'Source', type: 'select', def: 'close', options: ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'] };
  const P = (key, color, style) => ({ key, color, style: style || 'line' });
  const LIST = [
    { id: 'sma', name: 'Simple Moving Average (SMA)', short: 'SMA', cat: 'Trend', pane: false, inputs: [num('length', 'Length', 20), srcIn], plots: [P('v', C[0])], calc: (b, i) => ({ v: sma(src(b, i.source), i.length) }) },
    { id: 'ema', name: 'Exponential Moving Average (EMA)', short: 'EMA', cat: 'Trend', pane: false, inputs: [num('length', 'Length', 21), srcIn], plots: [P('v', C[1])], calc: (b, i) => ({ v: ema(src(b, i.source), i.length) }) },
    { id: 'wma', name: 'Weighted Moving Average (WMA)', short: 'WMA', cat: 'Trend', pane: false, inputs: [num('length', 'Length', 20), srcIn], plots: [P('v', C[2])], calc: (b, i) => ({ v: wma(src(b, i.source), i.length) }) },
    { id: 'hma', name: 'Hull Moving Average (HMA)', short: 'HMA', cat: 'Trend', pane: false, inputs: [num('length', 'Length', 21), srcIn], plots: [P('v', C[3])], calc: (b, i) => { const a = src(b, i.source), n = i.length, h = wma(a, Math.max(1, Math.round(n / 2))), f = wma(a, n); return { v: wma(a.map((_, k) => h[k] == null || f[k] == null ? null : 2 * h[k] - f[k]), Math.max(1, Math.round(Math.sqrt(n)))) }; } },
    { id: 'vwma', name: 'Volume Weighted Moving Average (VWMA)', short: 'VWMA', cat: 'Trend', pane: false, inputs: [num('length', 'Length', 20), srcIn], plots: [P('v', C[5])], calc: (b, i) => { const a = src(b, i.source), pv = sma(a.map((x, k) => x * (b[k].v || 1)), i.length), v = sma(b.map(x => x.v || 1), i.length); return { v: pv.map((x, k) => x == null ? null : x / v[k]) }; } },
    { id: 'vwap', name: 'VWAP (session)', short: 'VWAP', cat: 'Trend', pane: false, inputs: [{ key: 'anchor', label: 'Anchor', type: 'select', def: 'session', options: ['session', 'day', 'week'] }, srcIn], plots: [P('v', C[5])], calc: vwap },
    { id: 'ribbon', name: 'Moving Average Ribbon', short: 'MA Ribbon', cat: 'Trend', pane: false, inputs: [num('l1', 'MA 1', 20), num('l2', 'MA 2', 50), num('l3', 'MA 3', 100), num('l4', 'MA 4', 200)], plots: [P('a', '#f6e05e'), P('b', '#f0a04c'), P('c', '#f6465d'), P('d', '#c77dff')], calc: (b, i) => { const a = src(b, 'close'); return { a: ema(a, i.l1), b: ema(a, i.l2), c: ema(a, i.l3), d: ema(a, i.l4) }; } },
    { id: 'ichimoku', name: 'Ichimoku Cloud', short: 'Ichimoku', cat: 'Trend', pane: false, inputs: [num('conv', 'Conversion', 9), num('base', 'Base', 26), num('span', 'Span B', 52)], plots: [P('conv', '#2962ff'), P('base', '#b71c1c'), P('a', '#3dd68c'), P('b', '#f6465d')],
      calc: (b, i) => { const hi = b.map(x => x.h), lo = b.map(x => x.l), mid = (n, k) => (highest(hi, n, k) + lowest(lo, n, k)) / 2; const ok = (n, k) => k >= n - 1;
        const conv = b.map((_, k) => ok(i.conv, k) ? mid(i.conv, k) : null), base = b.map((_, k) => ok(i.base, k) ? mid(i.base, k) : null);
        // spans are drawn at the bar where they are known (not shifted into the future)
        return { conv, base, a: conv.map((v, k) => v == null || base[k] == null ? null : (v + base[k]) / 2), b: b.map((_, k) => ok(i.span, k) ? mid(i.span, k) : null) }; } },
    { id: 'supertrend', name: 'Supertrend', short: 'Supertrend', cat: 'Trend', pane: false, inputs: [num('length', 'ATR length', 10), num('mult', 'Factor', 3, 0.1, 0.1)], plots: [P('v', '#3dd68c')],
      calc: (b, i) => { const a = atr(b, i.length); let up = null, dn = null, dir = 1; return { v: b.map((x, k) => { if (a[k] == null) return null; const m = (x.h + x.l) / 2, u = m - i.mult * a[k], d = m + i.mult * a[k];
        up = up == null || b[k - 1].c < up ? u : Math.max(u, up); dn = dn == null || b[k - 1].c > dn ? d : Math.min(d, dn);
        if (dir === 1 && x.c < up) dir = -1; else if (dir === -1 && x.c > dn) dir = 1; return dir === 1 ? up : dn; }) }; } },
    { id: 'psar', name: 'Parabolic SAR', short: 'SAR', cat: 'Trend', pane: false, inputs: [num('start', 'Start', 0.02, 0.001, 0.01), num('inc', 'Increment', 0.02, 0.001, 0.01), num('max', 'Max', 0.2, 0.01, 0.01)], plots: [P('v', '#e8eef8', 'dots')],
      calc: (b, i) => { const r = new Array(b.length).fill(null); if (b.length < 2) return { v: r }; let long = b[1].c >= b[0].c, sar = long ? b[0].l : b[0].h, ep = long ? b[1].h : b[1].l, af = i.start;
        for (let k = 1; k < b.length; k++) { sar = sar + af * (ep - sar);
          if (long) { sar = Math.min(sar, b[k - 1].l, k > 1 ? b[k - 2].l : b[k - 1].l); if (b[k].l < sar) { long = false; sar = ep; ep = b[k].l; af = i.start; } else if (b[k].h > ep) { ep = b[k].h; af = Math.min(af + i.inc, i.max); } }
          else { sar = Math.max(sar, b[k - 1].h, k > 1 ? b[k - 2].h : b[k - 1].h); if (b[k].h > sar) { long = true; sar = ep; ep = b[k].h; af = i.start; } else if (b[k].l < ep) { ep = b[k].l; af = Math.min(af + i.inc, i.max); } }
          r[k] = sar; } return { v: r }; } },
    { id: 'rsi', name: 'Relative Strength Index (RSI)', short: 'RSI', cat: 'Momentum', pane: true, levels: [30, 70], inputs: [num('length', 'Length', 14), srcIn], plots: [P('v', '#c77dff')], calc: (b, i) => ({ v: rsi(src(b, i.source), i.length) }) },
    { id: 'macd', name: 'MACD', short: 'MACD', cat: 'Momentum', pane: true, inputs: [num('fast', 'Fast', 12), num('slow', 'Slow', 26), num('signal', 'Signal', 9), srcIn], plots: [P('hist', '#26a69a', 'hist'), P('macd', '#2962ff'), P('signal', '#f0a04c')], calc: (b, i) => macd(src(b, i.source), i.fast, i.slow, i.signal) },
    { id: 'stoch', name: 'Stochastic', short: 'Stoch', cat: 'Momentum', pane: true, levels: [20, 80], inputs: [num('k', '%K length', 14), num('ks', '%K smoothing', 1), num('d', '%D smoothing', 3)], plots: [P('k', '#2962ff'), P('d', '#f0a04c')],
      calc: (b, i) => { const hi = b.map(x => x.h), lo = b.map(x => x.l); const raw = b.map((x, k) => { if (k < i.k - 1) return null; const H = highest(hi, i.k, k), L = lowest(lo, i.k, k); return H === L ? 50 : (x.c - L) / (H - L) * 100; }); const k = sma(raw, i.ks); return { k, d: sma(k, i.d) }; } },
    { id: 'stochrsi', name: 'Stochastic RSI', short: 'Stoch RSI', cat: 'Momentum', pane: true, levels: [20, 80], inputs: [num('rsi', 'RSI length', 14), num('stoch', 'Stoch length', 14), num('k', 'K', 3), num('d', 'D', 3)], plots: [P('k', '#2962ff'), P('d', '#f0a04c')],
      calc: (b, i) => { const r = rsi(src(b, 'close'), i.rsi); const raw = r.map((v, k) => { if (v == null) return null; let H = -Infinity, L = Infinity, n = 0; for (let j = k; j > k - i.stoch && j >= 0 && r[j] != null; j--) { H = Math.max(H, r[j]); L = Math.min(L, r[j]); n++; } if (n < i.stoch) return null; return H === L ? 50 : (v - L) / (H - L) * 100; }); const k = sma(raw, i.k); return { k, d: sma(k, i.d) }; } },
    { id: 'cci', name: 'Commodity Channel Index (CCI)', short: 'CCI', cat: 'Momentum', pane: true, levels: [-100, 100], inputs: [num('length', 'Length', 20)], plots: [P('v', '#36c5f0')],
      calc: (b, i) => { const a = src(b, 'hlc3'), m = sma(a, i.length); return { v: a.map((x, k) => { if (m[k] == null) return null; let md = 0; for (let j = 0; j < i.length; j++) md += Math.abs(a[k - j] - m[k]); md /= i.length; return md ? (x - m[k]) / (0.015 * md) : 0; }) }; } },
    { id: 'willr', name: 'Williams %R', short: '%R', cat: 'Momentum', pane: true, levels: [-80, -20], inputs: [num('length', 'Length', 14)], plots: [P('v', '#c77dff')], calc: (b, i) => { const hi = b.map(x => x.h), lo = b.map(x => x.l); return { v: b.map((x, k) => { if (k < i.length - 1) return null; const H = highest(hi, i.length, k), L = lowest(lo, i.length, k); return H === L ? -50 : (H - x.c) / (H - L) * -100; }) }; } },
    { id: 'mom', name: 'Momentum', short: 'Mom', cat: 'Momentum', pane: true, inputs: [num('length', 'Length', 10), srcIn], plots: [P('v', '#3dd68c')], calc: (b, i) => { const a = src(b, i.source); return { v: a.map((x, k) => k >= i.length ? x - a[k - i.length] : null) }; } },
    { id: 'roc', name: 'Rate of Change (ROC)', short: 'ROC', cat: 'Momentum', pane: true, levels: [0], inputs: [num('length', 'Length', 9), srcIn], plots: [P('v', '#2962ff')], calc: (b, i) => { const a = src(b, i.source); return { v: a.map((x, k) => k >= i.length && a[k - i.length] ? (x - a[k - i.length]) / a[k - i.length] * 100 : null) }; } },
    { id: 'ao', name: 'Awesome Oscillator', short: 'AO', cat: 'Momentum', pane: true, inputs: [num('fast', 'Fast', 5), num('slow', 'Slow', 34)], plots: [P('v', '#26a69a', 'hist')], calc: (b, i) => { const m = src(b, 'hl2'), f = sma(m, i.fast), s = sma(m, i.slow); return { v: m.map((_, k) => f[k] == null || s[k] == null ? null : f[k] - s[k]) }; } },
    { id: 'atr', name: 'Average True Range (ATR)', short: 'ATR', cat: 'Volatility', pane: true, inputs: [num('length', 'Length', 14)], plots: [P('v', '#f6465d')], calc: (b, i) => ({ v: atr(b, i.length) }) },
    { id: 'adx', name: 'ADX / DMI', short: 'ADX', cat: 'Volatility', pane: true, levels: [25], inputs: [num('length', 'DI length', 14), num('smooth', 'ADX smoothing', 14)], plots: [P('adx', '#f0a04c'), P('plus', '#3dd68c'), P('minus', '#f6465d')],
      calc: (b, i) => { const pdm = b.map((x, k) => k ? ((x.h - b[k - 1].h > b[k - 1].l - x.l && x.h - b[k - 1].h > 0) ? x.h - b[k - 1].h : 0) : null), mdm = b.map((x, k) => k ? ((b[k - 1].l - x.l > x.h - b[k - 1].h && b[k - 1].l - x.l > 0) ? b[k - 1].l - x.l : 0) : null);
        const t = rma(tr(b).map((v, k) => k ? v : null), i.length), p = rma(pdm, i.length), m = rma(mdm, i.length);
        const plus = t.map((v, k) => v ? 100 * p[k] / v : null), minus = t.map((v, k) => v ? 100 * m[k] / v : null);
        const dx = plus.map((v, k) => v == null || minus[k] == null ? null : (v + minus[k] ? 100 * Math.abs(v - minus[k]) / (v + minus[k]) : 0));
        return { adx: rma(dx, i.smooth), plus, minus }; } },
    { id: 'aroon', name: 'Aroon', short: 'Aroon', cat: 'Volatility', pane: true, inputs: [num('length', 'Length', 14)], plots: [P('up', '#f0a04c'), P('down', '#2962ff')],
      calc: (b, i) => { const n = i.length, up = [], dn = []; for (let k = 0; k < b.length; k++) { if (k < n) { up.push(null); dn.push(null); continue; } let hi = k, lo = k; for (let j = k - n; j <= k; j++) { if (b[j].h >= b[hi].h) hi = j; if (b[j].l <= b[lo].l) lo = j; } up.push(100 * (n - (k - hi)) / n); dn.push(100 * (n - (k - lo)) / n); } return { up, down: dn }; } },
    { id: 'chop', name: 'Choppiness Index', short: 'CHOP', cat: 'Volatility', pane: true, levels: [38.2, 61.8], inputs: [num('length', 'Length', 14)], plots: [P('v', '#36c5f0')],
      calc: (b, i) => { const t = tr(b), n = i.length, hi = b.map(x => x.h), lo = b.map(x => x.l); return { v: b.map((_, k) => { if (k < n) return null; let s = 0; for (let j = k - n + 1; j <= k; j++) s += t[j]; const r = highest(hi, n, k) - lowest(lo, n, k); return r > 0 ? 100 * Math.log10(s / r) / Math.log10(n) : null; }) }; } },
    { id: 'hv', name: 'Historical Volatility', short: 'HV', cat: 'Volatility', pane: true, inputs: [num('length', 'Length', 10), num('annual', 'Periods per year', 365)], plots: [P('v', '#c77dff')],
      calc: (b, i) => { const lr = b.map((x, k) => k && b[k - 1].c > 0 ? Math.log(x.c / b[k - 1].c) : null); const sd = lr.map((_, k) => { if (k < i.length) return null; let m = 0; for (let j = 0; j < i.length; j++) m += lr[k - j]; m /= i.length; let s = 0; for (let j = 0; j < i.length; j++) s += (lr[k - j] - m) ** 2; return Math.sqrt(s / (i.length - 1)); }); return { v: sd.map(v => v == null ? null : 100 * v * Math.sqrt(i.annual)) }; } },
    { id: 'volume', name: 'Volume', short: 'Vol', cat: 'Volume', pane: true, inputs: [num('ma', 'MA length', 20)], plots: [P('v', '#26a69a', 'volhist'), P('ma', '#f0a04c')], calc: (b, i) => { const v = b.map(x => x.v || 0); return { v, ma: sma(v, i.ma) }; } },
    { id: 'obv', name: 'On Balance Volume (OBV)', short: 'OBV', cat: 'Volume', pane: true, inputs: [], plots: [P('v', '#2962ff')], calc: b => { let s = 0; return { v: b.map((x, k) => { if (k) s += x.c > b[k - 1].c ? (x.v || 0) : x.c < b[k - 1].c ? -(x.v || 0) : 0; return s; }) }; } },
    { id: 'mfi', name: 'Money Flow Index (MFI)', short: 'MFI', cat: 'Volume', pane: true, levels: [20, 80], inputs: [num('length', 'Length', 14)], plots: [P('v', '#c77dff')],
      calc: (b, i) => { const tp = src(b, 'hlc3'); return { v: b.map((_, k) => { if (k < i.length) return null; let p = 0, n = 0; for (let j = k - i.length + 1; j <= k; j++) { const f = tp[j] * (b[j].v || 0); if (tp[j] > tp[j - 1]) p += f; else if (tp[j] < tp[j - 1]) n += f; } return n === 0 ? 100 : 100 - 100 / (1 + p / n); }) }; } },
    { id: 'cmf', name: 'Chaikin Money Flow (CMF)', short: 'CMF', cat: 'Volume', pane: true, levels: [0], inputs: [num('length', 'Length', 20)], plots: [P('v', '#3dd68c')],
      calc: (b, i) => { const mfv = b.map(x => x.h === x.l ? 0 : ((x.c - x.l) - (x.h - x.c)) / (x.h - x.l) * (x.v || 0)); const a = sma(mfv, i.length), v = sma(b.map(x => x.v || 0), i.length); return { v: a.map((x, k) => x == null || !v[k] ? null : x / v[k]) }; } },
    { id: 'ad', name: 'Accumulation / Distribution', short: 'A/D', cat: 'Volume', pane: true, inputs: [], plots: [P('v', '#f0a04c')], calc: b => { let s = 0; return { v: b.map(x => { s += x.h === x.l ? 0 : ((x.c - x.l) - (x.h - x.c)) / (x.h - x.l) * (x.v || 0); return s; }) }; } },
    { id: 'bb', name: 'Bollinger Bands', short: 'BB', cat: 'Bands and Channels', pane: false, inputs: [num('length', 'Length', 20), num('mult', 'StdDev', 2, 0.1, 0.1), srcIn], plots: [P('upper', '#2962ff'), P('basis', '#f0a04c'), P('lower', '#2962ff')], calc: (b, i) => bollinger(src(b, i.source), i.length, i.mult) },
    { id: 'keltner', name: 'Keltner Channels', short: 'KC', cat: 'Bands and Channels', pane: false, inputs: [num('length', 'Length', 20), num('mult', 'Multiplier', 2, 0.1, 0.1), num('atr', 'ATR length', 10)], plots: [P('upper', '#3dd68c'), P('basis', '#3dd68c'), P('lower', '#3dd68c')],
      calc: (b, i) => { const m = ema(src(b, 'close'), i.length), a = atr(b, i.atr); return { upper: m.map((v, k) => v == null || a[k] == null ? null : v + i.mult * a[k]), basis: m, lower: m.map((v, k) => v == null || a[k] == null ? null : v - i.mult * a[k]) }; } },
    { id: 'donchian', name: 'Donchian Channels', short: 'DC', cat: 'Bands and Channels', pane: false, inputs: [num('length', 'Length', 20)], plots: [P('upper', '#36c5f0'), P('basis', '#f0a04c'), P('lower', '#36c5f0')],
      calc: (b, i) => { const hi = b.map(x => x.h), lo = b.map(x => x.l), u = b.map((_, k) => k >= i.length - 1 ? highest(hi, i.length, k) : null), l = b.map((_, k) => k >= i.length - 1 ? lowest(lo, i.length, k) : null); return { upper: u, basis: u.map((v, k) => v == null ? null : (v + l[k]) / 2), lower: l }; } },
    { id: 'env', name: 'Envelopes', short: 'Env', cat: 'Bands and Channels', pane: false, inputs: [num('length', 'Length', 20), num('pct', 'Percent', 1, 0.01, 0.1)], plots: [P('upper', '#c77dff'), P('basis', '#f0a04c'), P('lower', '#c77dff')],
      calc: (b, i) => { const m = sma(src(b, 'close'), i.length); return { upper: m.map(v => v == null ? null : v * (1 + i.pct / 100)), basis: m, lower: m.map(v => v == null ? null : v * (1 - i.pct / 100)) }; } },
    { id: 'pivots', name: 'Pivot Points Standard', short: 'Pivots', cat: 'Levels', pane: false, inputs: [], plots: [P('p', '#f0a04c'), P('r1', '#f6465d'), P('s1', '#3dd68c'), P('r2', '#f6465d'), P('s2', '#3dd68c')], calc: b => pivots(b, false) },
    { id: 'pivotsfib', name: 'Pivot Points Fibonacci', short: 'Fib pivots', cat: 'Levels', pane: false, inputs: [], plots: [P('p', '#f0a04c'), P('r1', '#f6465d'), P('s1', '#3dd68c'), P('r2', '#f6465d'), P('s2', '#3dd68c')], calc: b => pivots(b, true) },
    { id: 'vp', name: 'Volume Profile (visible range: POC, VAH, VAL)', short: 'VP', cat: 'Levels', pane: false, inputs: [num('rows', 'Rows', 24), num('va', 'Value area %', 70, 1)], plots: [P('poc', '#f0a04c'), P('vah', '#36c5f0'), P('val', '#36c5f0')], calc: (b, i) => vprofile(b, i) },
    { id: 'zigzag', name: 'ZigZag', short: 'ZigZag', cat: 'Levels', pane: false, inputs: [num('dev', 'Deviation %', 1, 0.05, 0.05)], plots: [P('v', '#f6e05e')], calc: (b, i) => zigzag(b, i.dev) },
  ];
  // previous day's H/L/C -> today's pivots (known at the open of each day)
  function pivots(b, fib) {
    const out = { p: [], r1: [], s1: [], r2: [], s2: [] }; let prev = null, cur = null, lv = null;
    for (let k = 0; k < b.length; k++) {
      const d = dayKey(b[k].t);
      if (!cur || cur.d !== d) { if (cur) prev = cur; cur = { d, h: b[k].h, l: b[k].l, c: b[k].c };
        if (prev) { const p = (prev.h + prev.l + prev.c) / 3, r = prev.h - prev.l; lv = fib ? { p, r1: p + 0.382 * r, s1: p - 0.382 * r, r2: p + 0.618 * r, s2: p - 0.618 * r } : { p, r1: 2 * p - prev.l, s1: 2 * p - prev.h, r2: p + r, s2: p - r }; } }
      else { cur.h = Math.max(cur.h, b[k].h); cur.l = Math.min(cur.l, b[k].l); cur.c = b[k].c; }
      for (const key of Object.keys(out)) out[key].push(lv ? lv[key] : null);
      if (k && lv && dayKey(b[k - 1].t) !== d) for (const key of Object.keys(out)) out[key][k - 1] = null;   // break the line at the day change
    }
    return out;
  }
  // profile of the bars handed in (the replay only hands in bars that have printed); flat lines across them
  function vprofile(b, i) {
    if (!b.length) return { poc: [], vah: [], val: [] };
    const lo = Math.min(...b.map(x => x.l)), hi = Math.max(...b.map(x => x.h)), rows = Math.max(2, i.rows | 0), step = (hi - lo) / rows || 1, vol = new Array(rows).fill(0);
    for (const x of b) { const a = Math.min(rows - 1, Math.floor((x.l - lo) / step)), z = Math.min(rows - 1, Math.floor((x.h - lo) / step)), v = (x.v || 1) / (z - a + 1); for (let r = a; r <= z; r++) vol[r] += v; }
    let poc = 0; vol.forEach((v, r) => { if (v > vol[poc]) poc = r; });
    const total = vol.reduce((s, v) => s + v, 0); let inVa = vol[poc], up = poc, dn = poc;
    while (inVa < total * i.va / 100 && (up < rows - 1 || dn > 0)) { const nu = up < rows - 1 ? vol[up + 1] : -1, nd = dn > 0 ? vol[dn - 1] : -1; if (nu >= nd) { up++; inVa += nu; } else { dn--; inVa += nd; } }
    const f = v => b.map(() => v);
    return { poc: f(lo + (poc + 0.5) * step), vah: f(lo + (up + 1) * step), val: f(lo + dn * step) };
  }
  // confirmed swings only: a pivot is added once price has reversed by dev% from it
  function zigzag(b, dev) {
    const pts = []; if (!b.length) return { v: [], points: pts };
    let dir = 0, ext = b[0].c, extI = 0;
    for (let k = 1; k < b.length; k++) {
      const x = b[k];
      if (dir >= 0) { if (x.h >= ext) { ext = x.h; extI = k; } else if (dir === 1 && x.l <= ext * (1 - dev / 100)) { pts.push([extI, ext]); dir = -1; ext = x.l; extI = k; } }
      if (dir <= 0) { if (x.l <= ext) { ext = x.l; extI = k; } else if (dir === -1 && x.h >= ext * (1 + dev / 100)) { pts.push([extI, ext]); dir = 1; ext = x.h; extI = k; } }
      if (dir === 0) { if (x.h >= b[0].c * (1 + dev / 100)) { pts.push([0, b[0].c]); dir = 1; ext = x.h; extI = k; } else if (x.l <= b[0].c * (1 - dev / 100)) { pts.push([0, b[0].c]); dir = -1; ext = x.l; extI = k; } }
    }
    const v = new Array(b.length).fill(null); for (const [k, p] of pts) v[k] = p;
    return { v, points: pts };
  }
  const BY = Object.fromEntries(LIST.map(x => [x.id, x]));
  function defaults(id) { const m = BY[id]; const o = {}; if (m) for (const inp of m.inputs) o[inp.key] = inp.def; return o; }
  function calc(id, bars, inputs, ctx) { const m = BY[id]; if (!m) return {}; const i = Object.assign(defaults(id), inputs || {}); for (const inp of m.inputs) if (inp.type === 'number') i[inp.key] = Math.max(inp.min, Number(i[inp.key]) || inp.def); return m.calc(bars, i, ctx || {}); }
  function label(st) { const m = BY[st.id]; if (!m) return st.id; const args = m.inputs.filter(x => x.type === 'number').map(x => (st.inputs && st.inputs[x.key] != null ? st.inputs[x.key] : x.def)); return m.short + (args.length ? ' ' + args.join(' ') : ''); }
  return { LIST, BY, CAT, calc, defaults, label, sma, ema, wma, rma, rsi, macd, atr, bollinger, stdev, vwap, dayKey };
});
