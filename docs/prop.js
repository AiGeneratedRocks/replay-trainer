// Prop firm challenge rules (pure, unit-tested in node).
// Presets carry the firm's published numbers (checked 2026-12-03, sources in SOURCES / PLAN-stage1.md).
// A challenge `c` is plain JSON so it can live in settings and sync between devices.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Prop = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400;
  // ddType: 'static' (floor = size - maxLoss) | 'eod' (trails the highest end-of-day balance) | 'intraday' (trails peak equity)
  // daily: $ amount, or dailyPct of the day-start value; dailyBasis 'balance' | 'equity'; dailySoft = stops the day instead of failing
  // consistency: % ; consBasis 'profit' (best day <= x% of total profit) | 'target' (a day counts at most x% of the target)
  // reset: second of the UTC day when the trading day rolls over
  const PRESETS = {
    tradeify50k: { name: 'Tradeify Select 50K', short: 'Tradeify 50K', market: 'futures', size: 50000, target: 3000, maxLoss: 2000, ddType: 'eod',
      daily: null, consistency: 40, consBasis: 'profit', minDays: 3, reset: 22 * 3600,
      note: 'Futures evaluation. $2,000 end-of-day trailing drawdown that never locks in the evaluation, enforced in real time. No daily loss limit. Best day at most 40% of total profit, 3 days minimum.',
      sizes: { 25000: { target: 1500, maxLoss: 1000 }, 50000: { target: 3000, maxLoss: 2000 }, 100000: { target: 6000, maxLoss: 3000 }, 150000: { target: 9000, maxLoss: 4500 } },
      src: 'https://help.tradeify.co/en/articles/12853921-select-evaluation-accounts' },
    tradeify247: { name: 'Tradeify 247 1-Step 50K', short: 'Tradeify 247', market: 'crypto', size: 50000, target: 6000, maxLoss: 3000, ddType: 'static',
      daily: 1500, dailyBasis: 'balance', consistency: null, minDays: 0, reset: 22 * 3600,
      funding: { rate: 0.033, every: DAY, anchor: 22 * 3600, mode: 'fee' },
      note: 'Crypto 1-Step. 12% target, 3% daily loss from the 22:00 UTC balance snapshot, 6% static max drawdown, 0.033%/day swap at 22:00 UTC. New purchases are closed (existing accounts keep these rules).',
      sizes: [10000, 25000, 50000, 100000],
      src: 'https://help.tradeify247.co/en/articles/13744939-1-step-evaluations-guide' },
    hyro: { name: 'HyroTrader One-Step 50K', short: 'HyroTrader', market: 'crypto', size: 50000, target: 5000, maxLoss: 4000, ddType: 'static',
      daily: 2000, dailyBasis: 'equity', consistency: 40, consBasis: 'target', minDays: 3, reset: 0,
      note: 'Crypto One-Step (bought from Nov 5, 2026). 10% target, 4% daily loss of the initial balance below 00:00 UTC equity, 8% static max loss, 3 days minimum, no day counts more than 40% of the target.',
      sizes: [5000, 10000, 25000, 50000, 100000, 200000],
      src: 'https://www.hyrotrader.com/trading-rules/' },
    breakout: { name: 'Breakout 1-Step Classic 50K', short: 'Breakout', market: 'crypto', size: 50000, target: 5000, maxLoss: 3000, ddType: 'static',
      dailyPct: 3, dailyBasis: 'balance', consistency: null, minDays: 0, reset: 1800,
      commission: { type: 'pct', value: 0.04 }, funding: { rate: 0.033, every: DAY, anchor: 0, mode: 'fee' },
      note: 'Crypto 1-Step Classic. $5,000 target, $3,000 static max drawdown, daily loss 3% of the balance at 00:30 UTC. 0.04% crypto trading fee and 0.033% daily swap at 00:00 UTC.',
      sizes: [5000, 10000, 25000, 50000, 100000],
      src: 'https://www.breakoutprop.com/program-rules/' },
    custom: { name: 'Custom', short: 'Custom', market: null, size: 10000, targetPct: 8, dailyPct: 5, dailyBasis: 'balance', maxLossPct: 10, ddType: 'static',
      consistency: null, consBasis: 'profit', minDays: 0, reset: 0, note: 'Your own numbers.' },
  };

  function create(id, o) {
    const p = PRESETS[id] || PRESETS.custom; o = o || {};
    const size = o.size || p.size, k = size / (p.size || size);   // scale preset $ amounts to another size (when the firm scales by %)
    const fixed = p.sizes && !Array.isArray(p.sizes) ? p.sizes[size] : null;   // firms whose numbers are a per-size table
    if (p.sizes && !Array.isArray(p.sizes) && !fixed) throw new Error(`${p.name} has no ${size} account`);
    const pick = (abs, pct, key) => fixed && fixed[key] != null ? fixed[key] : abs != null ? abs * k : pct != null ? size * pct / 100 : null;
    const c = {
      preset: PRESETS[id] ? id : 'custom', name: o.name || p.name, size,
      target: o.target != null ? o.target : pick(p.target, o.targetPct ?? p.targetPct, 'target'),
      maxLoss: o.maxLoss != null ? o.maxLoss : pick(p.maxLoss, o.maxLossPct ?? p.maxLossPct, 'maxLoss'),
      ddType: o.ddType || p.ddType || 'static',
      daily: o.daily !== undefined ? o.daily : (p.daily != null ? p.daily * k : null),
      dailyPct: o.dailyPct !== undefined ? o.dailyPct : (p.daily == null ? (p.dailyPct ?? null) : null),
      dailyBasis: o.dailyBasis || p.dailyBasis || 'balance', dailySoft: !!(o.dailySoft ?? p.dailySoft),
      consistency: o.consistency !== undefined ? o.consistency : p.consistency, consBasis: o.consBasis || p.consBasis || 'profit',
      minDays: o.minDays ?? p.minDays ?? 0, reset: o.reset ?? p.reset ?? 0,
      funding: o.funding !== undefined ? o.funding : (p.funding || null), commission: o.commission !== undefined ? o.commission : (p.commission || null),
      status: 'active', reason: '', dayKey: null, dayStart: size, dayBal: size, eodHigh: size, peak: size, days: {}, traded: {}, startedAt: Date.now(),
    };
    if (!(c.target > 0) || !(c.maxLoss > 0)) throw new Error('Target and max drawdown must be above zero');
    return c;
  }
  const dayKey = (c, t) => Math.floor((t - (c.reset || 0)) / DAY);
  function floor(c) {
    if (c.ddType === 'eod') return Math.max(c.size, c.eodHigh) - c.maxLoss;
    if (c.ddType === 'intraday') return Math.max(c.size, c.peak) - c.maxLoss;
    return c.size - c.maxLoss;
  }
  function dailyLimit(c) {
    if (c.daily != null && c.daily > 0) return c.daily;
    if (c.dailyPct != null && c.dailyPct > 0) return c.dailyStartForPct != null ? c.dailyStartForPct * c.dailyPct / 100 : c.dayStart * c.dailyPct / 100;
    return null;
  }
  // roll the trading day if t is in a new one. balance/equity are the values at that moment.
  function roll(c, t, balance, equity) {
    const k = dayKey(c, t); if (c.dayKey === k) return false;
    if (c.dayKey != null) c.eodHigh = Math.max(c.eodHigh, balance);   // yesterday closed at this balance
    c.dayKey = k; c.dayBal = balance; c.dayStart = c.dailyBasis === 'equity' ? equity : balance; c.dailyStartForPct = balance; c.halted = false;
    return true;
  }
  // a trade closed at time t with net pnl
  function onTrade(c, t, pnl) {
    const k = String(dayKey(c, t)); c.days[k] = (c.days[k] || 0) + pnl; c.traded[k] = true;
  }
  const tradedDays = c => Object.keys(c.traded || {}).length;
  // consistency: returns { ok, counted, best, need } where counted = profit that counts toward the target
  function consistency(c) {
    const vals = Object.values(c.days || {}), total = vals.reduce((a, v) => a + v, 0), best = vals.length ? Math.max(0, ...vals) : 0;
    if (!c.consistency) return { ok: true, counted: total, best, total };
    if (c.consBasis === 'target') {
      const cap = c.target * c.consistency / 100, counted = vals.reduce((a, v) => a + (v > 0 ? Math.min(v, cap) : v), 0);
      return { ok: counted >= c.target, counted, best, total, cap };
    }
    const need = best / (c.consistency / 100);
    return { ok: total > 0 && best <= total * c.consistency / 100 + 1e-9, counted: total, best, total, need };
  }
  // evaluate after every tick. s = { t, balance, equity, flat }. Returns null or { kind: 'fail'|'soft'|'pass', reason }
  function update(c, s) {
    if (!c || c.status !== 'active') return null;
    roll(c, s.t, s.balance, s.equity);
    if (c.ddType === 'intraday') c.peak = Math.max(c.peak, s.equity);
    const f = floor(c), lim = dailyLimit(c), lost = c.dayStart - s.equity;
    if (s.equity <= f + 1e-9) { c.status = 'failed'; c.reason = `Max drawdown hit (equity ${s.equity.toFixed(2)}, floor ${f.toFixed(2)})`; return { kind: 'fail', reason: c.reason }; }
    if (lim != null && !c.halted && lost >= lim - 1e-9) {
      if (c.dailySoft) { c.halted = true; return { kind: 'soft', reason: `Daily loss limit hit (-${lost.toFixed(2)}, limit ${lim.toFixed(2)}): done for the day` }; }
      c.status = 'failed'; c.reason = `Daily loss limit hit (-${lost.toFixed(2)} today, limit ${lim.toFixed(2)})`; return { kind: 'fail', reason: c.reason };
    }
    const cs = consistency(c), profit = s.balance - c.size;
    if (s.flat && profit >= c.target - 1e-9 && tradedDays(c) >= (c.minDays || 0) && cs.ok) {
      c.status = 'passed'; c.reason = `Target reached in ${tradedDays(c)} trading day${tradedDays(c) === 1 ? '' : 's'}`; return { kind: 'pass', reason: c.reason };
    }
    return null;
  }
  // what still blocks a pass (for the card)
  function blockers(c, balance) {
    const out = [], cs = consistency(c), profit = balance - c.size;
    if (profit < c.target) out.push(`profit ${profit.toFixed(0)} / ${c.target.toFixed(0)}`);
    if (tradedDays(c) < (c.minDays || 0)) out.push(`${tradedDays(c)} / ${c.minDays} trading days`);
    if (c.consistency && !cs.ok && profit >= c.target) out.push(c.consBasis === 'target' ? `only ${cs.counted.toFixed(0)} counts (one day max ${cs.cap.toFixed(0)})` : `best day ${cs.best.toFixed(0)} is over ${c.consistency}% of profit (need ${cs.need.toFixed(0)} total)`);
    return out;
  }
  const sizesOf = id => { const p = PRESETS[id]; if (!p || !p.sizes) return [5000, 10000, 25000, 50000, 100000, 200000]; return Array.isArray(p.sizes) ? p.sizes : Object.keys(p.sizes).map(Number); };
  return { PRESETS, sizesOf, create, update, roll, onTrade, floor, dailyLimit, consistency, tradedDays, blockers, dayKey };
});
