// Isolated-margin leverage maths for crypto perpetuals. Pure functions, no state.
//   margin   = notional / leverage
//   maxSize  = floor(available / (price * mult * (1/leverage + 2*fee)), step)
//   liq long = entry * (1 - 1/lev + MMR), liq short = entry * (1 + 1/lev - MMR)
// At liquidation the position loses its whole margin.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Lev = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MMR = 0.004;            // maintenance margin rate (0.4%, a typical top-tier exchange rate)
  const MAX = 125, PRESETS = [1, 5, 10, 20, 50, 100, 125];
  const clampLev = v => Math.max(1, Math.min(MAX, Math.round(Number(v) || 1)));
  function margin(notional, lev) { return Math.abs(notional) / clampLev(lev); }
  // feeRate: commission as a fraction of notional per side; the entry fee and the exit fee at liquidation are reserved.
  function maxSize(available, price, lev, mult, step, feeRate) {
    if (!(available > 0) || !(price > 0)) return 0;
    const perUnit = price * (mult || 1) * (1 / clampLev(lev) + 2 * (feeRate || 0));
    const raw = available / perUnit;
    step = step || 0.001;
    const d = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
    return Number((Math.floor(raw / step + 1e-9) * step).toFixed(d));
  }
  function liqPrice(side, entry, lev, mmr) {
    const l = clampLev(lev), m = mmr == null ? MMR : mmr;
    if (l <= 1 && side === 'long') return 0;                     // a 1x long only loses everything at zero
    return side === 'long' ? entry * (1 - 1 / l + m) : entry * (1 + 1 / l - m);
  }
  function hit(side, liq, low, high) { return liq > 0 && (side === 'long' ? low <= liq : high >= liq); }

  // ---- margin caps for markets that do not use the crypto leverage slider (and for every market in a prop challenge) ----
  // Max leverage = max notional / equity. Defaults follow common retail/broker limits.
  const METALS = /^XAU/, SILVER = /^XAG/, MINORS = /^(AUDUSD|NZDUSD)/, ENERGY = /^(CL=F|LIGHTCMD|BRENTCMD|GASCMD)/, MAJORS = /^(BTC|ETH)/;
  const CAPS = { forex: 30, forexMinor: 20, metals: 20, silver: 10, indices: 20, energy: 10, crypto: MAX, other: 10 };
  const PROP_CAPS = { forex: 30, forexMinor: 20, metals: 20, silver: 10, indices: 20, energy: 10, cryptoMajor: 5, cryptoAlt: 2, other: 10 };
  function capClass(inst) {
    const sym = (inst && inst.sym) || '', m = inst && inst.market;
    if (m === 'crypto') return MAJORS.test(sym) ? 'cryptoMajor' : 'cryptoAlt';
    if (METALS.test(sym) || sym === 'GC=F') return 'metals';
    if (SILVER.test(sym)) return 'silver';
    if (MINORS.test(sym)) return 'forexMinor';
    if (ENERGY.test(sym)) return 'energy';
    if (m === 'forex') return 'forex';
    if (m === 'futures') return 'indices';
    return 'other';
  }
  function capFor(inst, prop) {
    const c = capClass(inst);
    if (prop) return PROP_CAPS[c] || PROP_CAPS.other;
    return c === 'cryptoMajor' || c === 'cryptoAlt' ? CAPS.crypto : (CAPS[c] || CAPS.other);
  }
  // largest position size (units) whose total notional stays within equity * cap. notionalPerUnit = price * mult (* fx).
  // sameSideNotional: notional already open on the same side (adding to it); an opposite position is netted first.
  function capMaxSize(equity, cap, notionalPerUnit, sameSideNotional, oppositeNotional, step) {
    if (!(equity > 0) || !(notionalPerUnit > 0)) return 0;
    const room = equity * cap - (sameSideNotional || 0) + (oppositeNotional || 0);   // a flip closes the old side first, so its size is free
    if (room <= 0) return 0;
    step = step || 0.001;
    const d = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
    return Number((Math.floor(room / notionalPerUnit / step + 1e-9) * step).toFixed(d));
  }
  // stop-out: equity has fallen below `level` (default 50%) of the margin the position needs at this cap
  function stopOut(equity, notional, cap, level) {
    if (!(notional > 0) || !(cap > 0)) return false;
    return equity < (level == null ? 0.5 : level) * Math.abs(notional) / cap;
  }
  // Real futures (ES/NQ/CL/GC) are sized in contracts against a per-contract intraday margin (typical discount-broker
  // day-trade margins), not a leverage ratio. Prop futures accounts also have a contract limit: 1 mini per $12,500 of
  // account size (50K -> 4 minis, as on Tradeify Select).
  const PROP_CONTRACTS = { 25000: 1, 50000: 4, 100000: 8, 150000: 12 };   // Tradeify Select full-size limits
  const DAY_MARGIN = { 'ES=F': 500, 'NQ=F': 1000, 'CL=F': 500, 'GC=F': 500 };
  function futMaxContracts(equity, sym, propSize) {
    const m = DAY_MARGIN[sym]; if (!m) return null;
    let n = Math.max(0, Math.floor((equity > 0 ? equity : 0) / m));
    if (propSize > 0) n = Math.min(n, PROP_CONTRACTS[propSize] || Math.max(1, Math.floor(propSize / 12500)));
    return n;
  }
  // a stop-loss past the liquidation price would never be reached; reject it
  function stopPastLiq(side, sl, liq) {
    if (sl == null || !(liq > 0)) return false;
    return side === 'long' ? sl < liq : sl > liq;
  }
  return { MMR, MAX, PRESETS, clampLev, margin, maxSize, liqPrice, hit, CAPS, PROP_CAPS, DAY_MARGIN, futMaxContracts, capClass, capFor, capMaxSize, stopOut, stopPastLiq };
});
