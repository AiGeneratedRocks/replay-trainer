// Trade analytics for the journal dashboard (pure, unit-tested in node).
//   stats(trades, { tagOf(trade) -> {setup, emotion, mistakes[]}, hourOf(unix) -> 0..23 })
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ana = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function core(tr) {
    const n = tr.length, wins = tr.filter(t => t.pnl > 0), losses = tr.filter(t => t.pnl <= 0);
    const net = tr.reduce((a, t) => a + t.pnl, 0), gw = wins.reduce((a, t) => a + t.pnl, 0), gl = -losses.reduce((a, t) => a + t.pnl, 0);
    const rs = tr.filter(t => t.r != null), hold = n ? tr.reduce((a, t) => a + (t.exitTime - t.entryTime), 0) / n : 0;
    let ws = 0, ls = 0, mws = 0, mls = 0, eq = 0, peak = 0, dd = 0; const curve = [];
    for (const t of tr) {
      if (t.pnl > 0) { ws++; ls = 0; } else { ls++; ws = 0; }
      mws = Math.max(mws, ws); mls = Math.max(mls, ls);
      eq += t.pnl; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); curve.push(eq);
    }
    return { n, wins: wins.length, losses: losses.length, winRate: n ? wins.length / n : 0, net, avgWin: wins.length ? gw / wins.length : 0, avgLoss: losses.length ? -gl / losses.length : 0,
      expectancy: n ? net / n : 0, expR: rs.length ? rs.reduce((a, t) => a + t.r, 0) / rs.length : null, pf: gl > 0 ? gw / gl : (gw > 0 ? Infinity : 0),
      avgHold: hold, maxWinStreak: mws, maxLossStreak: mls, curStreak: n ? (tr[n - 1].pnl > 0 ? ws : -ls) : 0, maxDD: dd, curve,
      comm: tr.reduce((a, t) => a + (t.comm || 0), 0), spread: tr.reduce((a, t) => a + (t.spread || 0), 0), funding: tr.reduce((a, t) => a + (t.funding || 0), 0),
      gross: tr.reduce((a, t) => a + (t.grossMid != null ? t.grossMid : t.pnl + (t.comm || 0) + (t.funding || 0) + (t.spread || 0)), 0) };
  }
  function group(tr, keyFn) {
    const m = new Map();
    for (const t of tr) for (const k of [].concat(keyFn(t))) { if (k == null || k === '') continue; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    return [...m.entries()].map(([k, list]) => { const c = core(list); return { key: k, n: c.n, winRate: c.winRate, net: c.net, expectancy: c.expectancy, expR: c.expR }; })
      .sort((a, b) => b.n - a.n || b.net - a.net);
  }
  function stats(trades, o) {
    o = o || {}; const tagOf = o.tagOf || (() => ({})), hourOf = o.hourOf || (t => new Date(t * 1000).getUTCHours());
    const tr = trades.slice().sort((a, b) => a.exitTime - b.exitTime), c = core(tr);
    c.by = {
      setup: group(tr, t => tagOf(t).setup || '(untagged)'),
      sym: group(tr, t => t.sym),
      hour: group(tr, t => hourOf(t.entryTime)).sort((a, b) => a.key - b.key),
      side: group(tr, t => t.side),
      emotion: group(tr, t => tagOf(t).emotion),
      mistake: group(tr, t => tagOf(t).mistakes || []),
    };
    return c;
  }
  function filter(trades, f, tagOf) {
    f = f || {}; tagOf = tagOf || (() => ({}));
    return trades.filter(t => (!f.sym || t.sym === f.sym) && (!f.side || t.side === f.side) && (!f.result || (f.result === 'win' ? t.pnl > 0 : t.pnl <= 0))
      && (!f.setup || (tagOf(t).setup || '(untagged)') === f.setup) && (!f.mistake || (tagOf(t).mistakes || []).includes(f.mistake)));
  }
  return { stats, filter, core };
});
