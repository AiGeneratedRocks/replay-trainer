// Live Session: a replay anchored to the wall clock. Pure functions, unit-tested in node (tests/live.test.js).
// data time = data0 + (now - wall0) at 1x, capped at len (76 h). Closing the tab does not stop it: on reopen
// catchUp() runs every elapsed 1m bar through the normal engine so stops, targets and pending orders fill in order.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.Live = f(); })(this, function () {
  const LEN = 76 * 3600;
  const create = (data0, wallMs, len) => ({ data0: Math.floor(data0), wall0: wallMs, len: len || LEN });
  const elapsed = (L, nowMs) => Math.max(0, Math.min(L.len, Math.floor((nowMs - L.wall0) / 1000)));
  const dataNow = (L, nowMs) => L.data0 + elapsed(L, nowMs);
  const left = (L, nowMs) => L.len - elapsed(L, nowMs);
  const done = (L, nowMs) => elapsed(L, nowMs) >= L.len;
  // Run ticks from st={idx,tick} until data time reaches target. opt: tickPath(bar)->prices[60], round(p),
  // stop(price)->bool (e.g. prop rule broken), onBar(bar). Returns new {idx, tick, events, stopped}.
  function catchUp(account, bars, st, target, opt) {
    let idx = st.idx, tick = st.tick, events = [], stopped = false, path = null, pt = null;
    const round = opt.round || (x => x);
    while (idx < bars.length && bars[idx].t + tick < target) {
      const bar = bars[idx];
      if (pt !== bar.t) { path = opt.tickPath(bar); pt = bar.t; }
      const price = round(path[tick]);
      const ev = account.onTick(price, bar.t + tick, tick === 0); if (ev.length) events = events.concat(ev);
      tick++;
      if (tick >= 60) { if (opt.onBar) opt.onBar(bar); idx++; tick = 0; }
      if (opt.stop && opt.stop(price)) { stopped = true; break; }
    }
    return { idx, tick, events, stopped };
  }
  // Market state at data time t: next bar in the future => closed until then.
  function marketState(bars, idx, t) {
    const b = bars[idx];
    if (!b) return { open: false, until: null };
    return b.t > t + 90 ? { open: false, until: b.t } : { open: true, until: null };
  }
  // Default start: the latest Friday with `need` days of data after it, at hh:mm in tz.
  function defaultStart(days, zonedToUnix, tz, hh, mm, need) {
    const set = new Set(days), plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    for (let k = days.length - 1; k >= 0; k--) {
      const d = days[k]; if (new Date(d + 'T12:00:00Z').getUTCDay() !== 5) continue;
      if (need.some(n => !set.has(plus(d, n)))) continue;
      const [y, m, dd] = d.split('-').map(Number); return zonedToUnix(y, m, dd, hh, mm, tz);
    }
    return null;
  }
  const fmtDur = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
  return { LEN, create, elapsed, dataNow, left, done, catchUp, marketState, defaultStart, fmtDur };
});
