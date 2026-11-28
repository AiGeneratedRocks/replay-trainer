// Pure logic (no DOM): tick paths, aggregation, paper account. Works in browser (window.Engine) and node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 60 plausible prices (one per second) for a 1m bar. Starts at open, ends at close, touches high and low.
  // Bullish bars go O->L->H->C, bearish O->H->L->C. Seeded by bar time so replays are identical.
  function tickPath(bar, n) {
    n = n || 60;
    const rnd = mulberry32((bar.t | 0) ^ 0x9e3779b9);
    const { o, h, l, c } = bar;
    const out = new Array(n);
    if (h === l) { out.fill(o); out[n - 1] = c; return out; }
    const bull = c >= o;
    const first = bull ? l : h, second = bull ? h : l;
    const a = Math.floor(n * (0.15 + rnd() * 0.2));     // first extreme
    const b = Math.floor(n * (0.55 + rnd() * 0.25));    // second extreme
    const wp = [[0, o], [a, first], [b, second], [n - 1, c]];
    const amp = (h - l) * 0.12;
    for (let s = 0; s < 3; s++) {
      const [i0, p0] = wp[s], [i1, p1] = wp[s + 1];
      const len = Math.max(1, i1 - i0);
      for (let i = i0; i <= i1; i++) {
        const f = (i - i0) / len;
        let p = p0 + (p1 - p0) * f;
        if (i !== i0 && i !== i1) p += (rnd() - 0.5) * 2 * amp * Math.sin(Math.PI * f);
        out[i] = Math.min(h, Math.max(l, p));
      }
    }
    out[0] = o; out[a] = first; out[b] = second; out[n - 1] = c;
    return out;
  }

  const bucket = (t, tf) => Math.floor(t / tf) * tf;

  function aggregate(bars, tf) {
    if (tf <= 60) return bars.map(b => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }));
    const out = []; let cur = null;
    for (const b of bars) {
      const k = bucket(b.t, tf);
      if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; out.push(cur); }
      else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; }
    }
    return out;
  }

  // Candle for tf-bucket containing `forming`, built ONLY from completed played bars + the forming bar.
  function formingCandle(playedBars, forming, tf) {
    const k = bucket(forming.t, tf);
    let cur = null;
    for (let i = playedBars.length - 1; i >= 0 && playedBars[i].t >= k; i--) {
      const b = playedBars[i];
      cur = cur ? { t: k, o: b.o, h: Math.max(cur.h, b.h), l: Math.min(cur.l, b.l), c: cur.c, v: cur.v + (b.v || 0) }
                : { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 };
    }
    return cur
      ? { t: k, o: cur.o, h: Math.max(cur.h, forming.h), l: Math.min(cur.l, forming.l), c: forming.c, v: cur.v }
      : { t: k, o: forming.o, h: forming.h, l: forming.l, c: forming.c, v: 0 };
  }

  // ---------------- paper account ----------------
  // One net position per account. mult = $ per 1.0 price move per 1 unit. quoteJPY: pnl is in JPY -> /exit price.
  class Account {
    constructor(state) {
      const s = state || {};
      this.startBalance = s.startBalance ?? 10000;
      this.balance = s.balance ?? this.startBalance;
      this.pos = s.pos || null;          // {side:'long'|'short', size, entry, sl, tp, entryTime, risk, sym, sessionId}
      this.trades = s.trades || [];      // closed fills
      this.nextId = s.nextId || 1;
      this.inst = null;                  // {sym, mult, quoteJPY}
      this.sessionId = null;
    }
    setContext(inst, sessionId) { this.inst = inst; this.sessionId = sessionId; }
    toJSON() { return { startBalance: this.startBalance, balance: this.balance, pos: this.pos, trades: this.trades, nextId: this.nextId }; }

    pnl(side, entry, exit, size) {
      const dir = side === 'long' ? 1 : -1;
      let d = (exit - entry) * dir * size * this.inst.mult;
      if (this.inst.quoteJPY) d = d / exit;
      return d;
    }
    unrealized(price) { return this.pos ? this.pnl(this.pos.side, this.pos.entry, price, this.pos.size) : 0; }
    equity(price) { return this.balance + this.unrealized(price); }

    _riskOf(side, entry, sl, size) {
      if (sl == null || !isFinite(sl)) return null;
      if (side === 'long' ? sl >= entry : sl <= entry) return null;
      return Math.abs(this.pnl(side, entry, sl, size));
    }

    // Market order. Same side adds; opposite side reduces / closes / flips. Returns list of events.
    order(side, size, price, time, opts) {
      opts = opts || {};
      if (!(size > 0)) throw new Error('size must be > 0');
      const ev = [];
      if (opts.sl != null && !this._stopsOk(side, price, opts.sl, opts.tp)) throw new Error('stop/target on wrong side of price');
      if (opts.tp != null && !this._stopsOk(side, price, opts.sl, opts.tp)) throw new Error('stop/target on wrong side of price');
      let remaining = size;
      if (this.pos && this.pos.side !== side) {
        const q = Math.min(remaining, this.pos.size);
        ev.push(this._close(q, price, time, 'manual'));
        remaining -= q;
      }
      if (remaining > 1e-12) {
        if (this.pos) { // add to same side
          const p = this.pos, ns = p.size + remaining;
          p.entry = (p.entry * p.size + price * remaining) / ns;
          const addRisk = this._riskOf(side, price, opts.sl, remaining);
          p.risk = (p.risk != null && addRisk != null) ? p.risk + addRisk : (p.risk ?? addRisk);
          p.size = ns;
          if (opts.sl != null) p.sl = opts.sl;
          if (opts.tp != null) p.tp = opts.tp;
          ev.push({ type: 'add', side, size: remaining, price });
        } else {
          this.pos = { side, size: remaining, entry: price, sl: opts.sl ?? null, tp: opts.tp ?? null, entryTime: time,
                       risk: this._riskOf(side, price, opts.sl, remaining), sym: this.inst.sym, sessionId: this.sessionId };
          ev.push({ type: 'open', side, size: remaining, price });
        }
      }
      return ev;
    }
    _stopsOk(side, price, sl, tp) {
      if (side === 'long') return (sl == null || sl < price) && (tp == null || tp > price);
      return (sl == null || sl > price) && (tp == null || tp < price);
    }
    setStops(sl, tp, price) {
      if (!this.pos) throw new Error('no position');
      if (!this._stopsOk(this.pos.side, price, sl, tp)) throw new Error('stop/target on wrong side of price');
      this.pos.sl = sl; this.pos.tp = tp;
      if (sl != null) { const r = this._riskOf(this.pos.side, this.pos.entry, sl, this.pos.size); if (r != null) this.pos.risk = r; }
    }
    _close(qty, price, time, reason) {
      const p = this.pos;
      qty = Math.min(qty, p.size);
      const pnl = this.pnl(p.side, p.entry, price, qty);
      const riskPart = p.risk != null ? p.risk * qty / p.size : null;
      const t = { id: this.nextId++, sessionId: p.sessionId, sym: p.sym, side: p.side, size: qty, entry: p.entry, exit: price,
                  entryTime: p.entryTime, exitTime: time, pnl, r: riskPart ? pnl / riskPart : null, reason };
      this.trades.push(t); this.balance += pnl;
      if (riskPart != null) p.risk -= riskPart;
      p.size -= qty;
      if (p.size <= 1e-12) this.pos = null;
      return { type: 'close', trade: t };
    }
    flatten(price, time, reason) { return this.pos ? [this._close(this.pos.size, price, time, reason || 'flatten')] : []; }

    // called for every price tick; fills SL/TP. `first` = first tick of a bar (gaps fill at the tick price).
    onTick(price, time, first) {
      const p = this.pos; if (!p) return [];
      const long = p.side === 'long';
      if (p.sl != null && (long ? price <= p.sl : price >= p.sl))
        return [this._close(p.size, first ? price : p.sl, time, 'SL')];
      if (p.tp != null && (long ? price >= p.tp : price <= p.tp))
        return [this._close(p.size, first ? price : p.tp, time, 'TP')];
      return [];
    }

    static summary(trades, startBalance) {
      const n = trades.length, wins = trades.filter(t => t.pnl > 0), losses = trades.filter(t => t.pnl < 0);
      const total = trades.reduce((a, t) => a + t.pnl, 0);
      const gw = wins.reduce((a, t) => a + t.pnl, 0), gl = -losses.reduce((a, t) => a + t.pnl, 0);
      const rs = trades.filter(t => t.r != null);
      return {
        trades: n, wins: wins.length, losses: losses.length, winRate: n ? wins.length / n : 0, totalPnl: total,
        profitFactor: gl > 0 ? gw / gl : (gw > 0 ? Infinity : 0),
        avgR: rs.length ? rs.reduce((a, t) => a + t.r, 0) / rs.length : null,
        totalR: rs.length ? rs.reduce((a, t) => a + t.r, 0) : null,
        best: n ? Math.max(...trades.map(t => t.pnl)) : 0, worst: n ? Math.min(...trades.map(t => t.pnl)) : 0,
      };
    }
    static toCSV(trades) {
      const head = ['id', 'session', 'symbol', 'side', 'size', 'entry_time_utc', 'entry', 'exit_time_utc', 'exit', 'pnl_usd', 'r_multiple', 'reason'];
      const iso = t => new Date(t * 1000).toISOString();
      const rows = trades.map(t => [t.id, t.sessionId, t.sym, t.side, t.size, iso(t.entryTime), t.entry, iso(t.exitTime), t.exit,
        t.pnl.toFixed(2), t.r == null ? '' : t.r.toFixed(2), t.reason]);
      return [head].concat(rows).map(r => r.join(',')).join('\n');
    }
  }

  // ----- time zone helpers (session start rules) -----
  function tzOffsetMs(utcMs, tz) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = {}; for (const x of f.formatToParts(new Date(utcMs))) p[x.type] = x.value;
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(utcMs / 1000) * 1000;
  }
  // local wall-clock time in tz -> unix seconds
  function zonedToUnix(y, m, d, hh, mm, tz) {
    let guess = Date.UTC(y, m - 1, d, hh, mm);
    for (let i = 0; i < 3; i++) guess = Date.UTC(y, m - 1, d, hh, mm) - tzOffsetMs(guess, tz);
    return Math.floor(guess / 1000);
  }
  function localWeekday(unix, tz) { // 0=Sun..6=Sat
    const s = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(unix * 1000));
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(s);
  }

  return { mulberry32, tickPath, aggregate, bucket, formingCandle, Account, zonedToUnix, localWeekday, tzOffsetMs };
});
