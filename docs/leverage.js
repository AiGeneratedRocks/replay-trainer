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
  return { MMR, MAX, PRESETS, clampLev, margin, maxSize, liqPrice, hit };
});
