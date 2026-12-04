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

  // Intraday buckets start at UTC midnight, so a 22m chart does not drift across the day.
  // Daily multiples start at the Unix epoch (UTC midnight). Weeks start Monday 00:00 UTC.
  function bucket(t, tf) {
    tf = +tf;
    if (!tf || tf <= 1 || !isFinite(tf)) return t;
    if (tf % 604800 === 0) { const origin = 4 * 86400; return Math.floor((t - origin) / tf) * tf + origin; }
    if (tf >= 86400 && tf % 86400 === 0) return Math.floor(t / tf) * tf;
    const day = Math.floor(t / 86400) * 86400;
    return day + Math.floor((t - day) / tf) * tf;
  }
  // TradingView-style text: "22" or "22m" minutes, "9h", "3D", "1W".
  function parseSpec(s) {
    if (s && typeof s === 'object' && s.kind) return s;
    const raw = String(s == null ? '' : s).trim();
    if (!raw) return null;
    if (/^\d+$/.test(raw) && Number(raw) >= 1 && Number(raw) < 60 && raw.length <= 2 && false) {}
    const m = raw.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]*)$/);
    if (!m) return null;
    const n = Number(m[1]); if (!n) return null;
    const u = m[2] || '', ul = u.toLowerCase();
    if (ul === 't' || ul === 'tick' || ul === 'ticks' || u === 'T') return { kind: 'tick', n, id: n + 'T' };
    if (ul === 'r' || ul === 'rng' || ul === 'range') return { kind: 'range', n, id: n + 'R' };
    let sec = null;
    if (ul === 's' || ul === 'sec' || ul === 'secs' || ul === 'second' || ul === 'seconds') sec = n;
    else if (!u || u === 'm' || ul === 'min' || ul === 'mins') sec = n * 60;
    else if (ul === 'h' || ul === 'hr' || ul === 'hrs') sec = n * 3600;
    else if (ul === 'd' || ul === 'day' || ul === 'days') sec = n * 86400;
    else if (ul === 'w' || ul === 'wk' || ul === 'week' || ul === 'weeks') sec = n * 604800;
    else if (u === 'M' || ul === 'mo' || ul === 'mon' || ul === 'month' || ul === 'months') sec = n * 30 * 86400;
    else return null;
    if (!(sec >= 1 && sec <= 86400 * 366)) return null;
    return { kind: 'time', sec: Math.round(sec), id: sec < 60 ? sec + 's' : null };
  }
  function parseTf(s) {
    const spec = parseSpec(s);
    if (!spec) return null;
    if (spec.kind === 'time') return spec.sec;
    return spec;
  }
  function specId(spec) {
    if (spec == null) return '';
    if (typeof spec !== 'object') {
      const n = Number(spec);
      if (isFinite(n)) return n < 60 ? n + 's' : null;
      return String(spec);
    }
    if (spec.kind === 'tick') return spec.n + 'T';
    if (spec.kind === 'range') return spec.n + 'R';
    if (spec.kind === 'time' && spec.sec < 60) return spec.sec + 's';
    return spec.sec;
  }
  function tfStep(spec) {
    if (typeof spec === 'number' && isFinite(spec)) return Math.max(1, spec);
    const s = (spec && typeof spec === 'object') ? spec : parseSpec(spec) || { kind: 'time', sec: +spec || 60 };
    if (s.kind === 'time') return Math.max(1, s.sec || 60);
    return 1;
  }

  function aggregate(bars, tf) {
    const spec = (tf && typeof tf === 'object') ? tf : (typeof tf === 'string' && /[TR]$/i.test(tf) ? parseSpec(tf) : null);
    if (spec && spec.kind === 'tick') return barsFromTrades(bars, spec);
    if (spec && spec.kind === 'range') return barsFromTrades(bars, spec);
    const step = spec ? spec.sec : +tf;
    if (!bars || !bars.length) return [];
    let res = 60;
    if (bars.length >= 2) {
      const d = (bars[1].t || bars[1][0]) - (bars[0].t || bars[0][0]);
      if (d > 0 && d < 60) res = d;
    }
    const mapped = bars.map(b => b.t != null ? { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v } : { t: b[0], o: b[1], h: b[2], l: b[3], c: b[4], v: b[5] });
    if (!step || step <= res) return mapped;
    const out = []; let cur = null;
    for (const b of mapped) {
      const k = bucket(b.t, step);
      if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; out.push(cur); }
      else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; }
    }
    return out;
  }

  // trades: [{t,p,v}] or [t,p,v] (t in unix seconds or ms), or already bars with o/h/l/c
  function barsFromTrades(src, spec, inc) {
    const trades = [];
    for (const x of src || []) {
      if (x && x.p != null) trades.push({ t: x.t, p: x.p, v: x.v || 0 });
      else if (Array.isArray(x)) trades.push({ t: x[0], p: x[1], v: x[2] || 0 });
      else if (x && x.c != null) trades.push({ t: x.t, p: x.c, v: x.v || 0 });
    }
    if (!trades.length) return [];
    const toSec = t => t > 1e11 ? Math.floor(t / 1000) : t;
    if (spec.kind === 'tick') {
      const n = Math.max(1, spec.n || 1);
      const out = []; let cur = null, cnt = 0;
      for (const tr of trades) {
        const t = toSec(tr.t), p = tr.p;
        if (!cur || cnt >= n) { cur = { t, o: p, h: p, l: p, c: p, v: tr.v || 0 }; out.push(cur); cnt = 1; }
        else { cur.h = Math.max(cur.h, p); cur.l = Math.min(cur.l, p); cur.c = p; cur.v += tr.v || 0; cnt++; }
      }
      return out;
    }
    const rng = (spec.n || 1) * (inc || spec.inc || 0.01);
    const out = []; let cur = null;
    for (const tr of trades) {
      const t = toSec(tr.t), p = tr.p;
      if (!cur) { cur = { t, o: p, h: p, l: p, c: p, v: tr.v || 0 }; out.push(cur); continue; }
      cur.h = Math.max(cur.h, p); cur.l = Math.min(cur.l, p); cur.c = p; cur.v += tr.v || 0;
      if (cur.h - cur.l >= rng) cur = null;
    }
    return out;
  }

  function secondsFromMinuteBars(bars) {
    const out = [];
    for (const b of bars || []) {
      const path = tickPath(b, 60), vol = (b.v || 0) / 60;
      for (let i = 0; i < 60; i++) {
        const p = path[i];
        out.push({ t: b.t + i, o: p, h: p, l: p, c: p, v: vol });
      }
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
      this.pending = s.pending || [];    // {id, type:'limit'|'stop', side, size, price, sl, tp, sym, sessionId, created}
      this.nextOrderId = s.nextOrderId || 1;
      this.epoch = s.epoch || 0;         // bumped on account reset; sync ignores trades from older epochs
      this.ts = s.ts || 0;               // last local modification (ms), used for cross-device last-write-wins
      this.spreadOn = true;
      this.spreadMult = 1;               // realistic-spread setting: 0 = none, 1 = typical, 2+ = wide
      this.commission = null;            // {type:'unit', value:$ per unit per side} | {type:'pct', value:% of notional per side}
      this.funding = null;               // {rate:% of notional per period, every:sec, anchor:sec of UTC day, mode:'perp'|'fee'} - overnight funding / swap
      this.inst = null;                  // {sym, mult, quoteJPY}
      this.sessionId = null;
    }
    setContext(inst, sessionId) { this.inst = inst; this.sessionId = sessionId; }
    toJSON() { return { startBalance: this.startBalance, balance: this.balance, pos: this.pos, trades: this.trades, nextId: this.nextId, pending: this.pending, nextOrderId: this.nextOrderId, epoch: this.epoch, ts: this.ts }; }
    // balance is always derived: starting balance + realised P&L of every trade (keeps devices consistent after a merge)
    rebalance() { this.balance = this.startBalance + this.trades.reduce((a, t) => a + t.pnl, 0); return this.balance; }

    pnl(side, entry, exit, size) {
      const dir = side === 'long' ? 1 : -1;
      let d = (exit - entry) * dir * size * this.inst.mult;
      if (this.inst.quoteJPY) d = d / exit;
      return d;
    }
    half() { return this.spreadOn && this.inst && this.inst.spread ? this.inst.spread * (this.spreadMult ?? 1) / 2 : 0; }
    // commission for one side of a fill of qty at price (USD)
    commFor(qty, price) {
      const c = this.commission; if (!c || !(c.value > 0) || !this.inst) return 0;
      if (c.type === 'pct') { let notional = qty * price * this.inst.mult; if (this.inst.quoteJPY) notional /= price; return notional * c.value / 100; }
      return qty * c.value;
    }
    // notional in account currency for qty at price
    notional(qty, price) { let n = qty * price * this.inst.mult; if (this.inst.quoteJPY) n /= price; return n; }
    // funding charges due for boundaries crossed in (from, to]: returns count of periods
    static fundingPeriods(f, from, to) {
      if (!f || !(f.every > 0) || !(to > from)) return 0;
      const a = f.anchor || 0, k = t => Math.floor((t - a) / f.every);
      return Math.max(0, k(to) - k(from));
    }
    // cost (positive = you pay) of n funding periods on the open position at price
    fundingCost(n, price) {
      const f = this.funding, p = this.pos; if (!f || !p || !n || !(f.rate)) return 0;
      const amt = this.notional(p.size, price) * f.rate / 100 * n;
      return f.mode === 'perp' ? (p.side === 'long' ? amt : -amt) : Math.abs(amt);
    }
    _accrueFunding(price, time) {
      const p = this.pos; if (!p || !this.funding) return;
      const from = p.fundT ?? p.entryTime; if (!(time > from)) return;
      const n = Account.fundingPeriods(this.funding, from, time);
      p.fundT = time; if (n) p.funding = (p.funding || 0) + this.fundingCost(n, price);
    }
    bid(price) { return price - this.half(); }
    ask(price) { return price + this.half(); }
    // price at which the open position would be closed right now (long sells at bid, short buys at ask)
    exitPrice(price) { return this.pos && this.pos.side === 'short' ? this.ask(price) : this.bid(price); }
    unrealized(price) { return this.pos ? this.pnl(this.pos.side, this.pos.entry, this.exitPrice(price), this.pos.size) - (this.pos.funding || 0) : 0; }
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
          p.sprd = ((p.sprd || 0) * p.size + this.half() * remaining) / ns;
          const addRisk = this._riskOf(side, price, opts.sl, remaining);
          p.risk = (p.risk != null && addRisk != null) ? p.risk + addRisk : (p.risk ?? addRisk);
          p.size = ns;
          if (opts.sl != null) p.sl = opts.sl;
          if (opts.tp != null) p.tp = opts.tp;
          ev.push({ type: 'add', side, size: remaining, price });
        } else {
          this.pos = { side, size: remaining, entry: price, sl: opts.sl ?? null, tp: opts.tp ?? null, entryTime: time,
                       risk: this._riskOf(side, price, opts.sl, remaining), sym: this.inst.sym, sessionId: this.sessionId, sprd: this.half() };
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
      if (this.funding) this._accrueFunding(price, time);
      const share = qty / p.size, fund = (p.funding || 0) * share;
      const gross = this.pnl(p.side, p.entry, price, qty), comm = this.commFor(qty, p.entry) + this.commFor(qty, price), pnl = gross - comm - fund;
      // spread paid on the round trip (entry half + exit half), in account currency
      const dir = p.side === 'long' ? 1 : -1, sprCost = (p.sprd || 0) + this.half();
      const spread = sprCost ? Math.abs(this.pnl(p.side, p.entry, price + dir * sprCost, qty) - gross) : 0;
      const riskPart = p.risk != null ? p.risk * qty / p.size : null;
      const t = { id: this.nextId++, sessionId: p.sessionId, sym: p.sym, side: p.side, size: qty, entry: p.entry, exit: price,
                  entryTime: p.entryTime, exitTime: time, pnl, r: riskPart ? pnl / riskPart : null, reason };
      t.gross = gross; t.grossMid = gross + spread;   // fill-to-fill, and before spread
      if (comm) t.comm = comm;
      if (spread) t.spread = spread;
      if (fund) t.funding = fund;
      if (p.funding) p.funding -= fund;
      this.trades.push(t); this.balance += pnl;
      if (riskPart != null) p.risk -= riskPart;
      p.size -= qty;
      if (p.size <= 1e-12) this.pos = null;
      return { type: 'close', trade: t };
    }
    flatten(price, time, reason) { return this.pos ? [this._close(this.pos.size, price, time, reason || 'flatten')] : []; }

    // ---- pending (limit / stop) orders ----
    _pendingOk(type, side, price, mid) {
      const a = this.ask(mid), b = this.bid(mid);
      if (type === 'limit') return side === 'long' ? price < a : price > b;
      return side === 'long' ? price > a : price < b;
    }
    placePending(type, side, size, price, mid, time, opts) {
      opts = opts || {};
      if (!(size > 0)) throw new Error('size must be > 0');
      if (!this._pendingOk(type, side, price, mid))
        throw new Error(`${side === 'long' ? 'Buy' : 'Sell'} ${type} must be ${(type === 'limit') === (side === 'long') ? 'below' : 'above'} the market`);
      if ((opts.sl != null || opts.tp != null) && !this._stopsOk(side, price, opts.sl, opts.tp)) throw new Error('stop/target on wrong side of order price');
      const o = { id: this.nextOrderId++, type, side, size, price, sl: opts.sl ?? null, tp: opts.tp ?? null, sym: this.inst.sym, sessionId: this.sessionId, created: time };
      this.pending.push(o); return o;
    }
    cancelPending(id) { const i = this.pending.findIndex(o => o.id === id); return i >= 0 ? this.pending.splice(i, 1)[0] : null; }
    movePending(id, price, mid) {
      const o = this.pending.find(x => x.id === id); if (!o) throw new Error('order not found');
      if (!this._pendingOk(o.type, o.side, price, mid)) throw new Error('order price is on the wrong side of the market');
      if (!this._stopsOk(o.side, price, o.sl, o.tp)) throw new Error('would put SL/TP on the wrong side');
      o.price = price; return o;
    }

    // called for every price tick (mid price); fills pending orders then SL/TP.
    // `first` = first tick of a bar (gaps fill at the tick price).
    onTick(price, time, first) {
      const ev = [];
      if (this.funding && this.pos) this._accrueFunding(price, time);
      const a = this.ask(price), b = this.bid(price);
      for (const o of this.pending.slice()) {
        if (o.sym !== (this.inst && this.inst.sym)) continue;
        const long = o.side === 'long';
        const hit = o.type === 'limit' ? (long ? a <= o.price : b >= o.price) : (long ? a >= o.price : b <= o.price);
        if (!hit) continue;
        this.cancelPending(o.id);
        const fill = first ? (long ? a : b) : o.price;
        let opts = { sl: o.sl, tp: o.tp };
        if (!this._stopsOk(o.side, fill, o.sl, o.tp)) opts = {};
        ev.push({ type: 'fill', order: o, price: fill });
        ev.push(...this.order(o.side, o.size, fill, time, opts));
      }
      const p = this.pos; if (!p) return ev;
      const long = p.side === 'long', ex = long ? b : a;   // long exits at bid, short exits at ask
      if (p.sl != null && (long ? ex <= p.sl : ex >= p.sl)) { ev.push(this._close(p.size, first ? ex : p.sl, time, 'SL')); return ev; }
      if (p.tp != null && (long ? ex >= p.tp : ex <= p.tp)) { ev.push(this._close(p.size, first ? ex : p.tp, time, 'TP')); return ev; }
      return ev;
    }

    // max drawdown of an equity series [[t, equity], ...] -> {abs, pct}
    static maxDrawdown(series) {
      let peak = -Infinity, abs = 0, pct = 0;
      for (const p of series || []) {
        const e = p[1]; if (e > peak) peak = e;
        const dd = peak - e; if (dd > abs) { abs = dd; pct = peak > 0 ? dd / peak : 0; }
      }
      return { abs, pct };
    }
    static summary(trades, equitySeries) {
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
        maxDD: Account.maxDrawdown(equitySeries).abs, maxDDPct: Account.maxDrawdown(equitySeries).pct,
        avgWin: wins.length ? gw / wins.length : 0, avgLoss: losses.length ? -gl / losses.length : 0,
        costs: Account.costs(trades),
      };
    }
    // gross (mid, before spread and fees) -> net breakdown. Older trades without the fields count as zero cost.
    static costs(trades) {
      const o = { gross: 0, spread: 0, comm: 0, funding: 0, net: 0 };
      for (const t of trades || []) {
        const sp = t.spread || 0, cm = t.comm || 0, fd = t.funding || 0;
        o.spread += sp; o.comm += cm; o.funding += fd; o.net += t.pnl;
        o.gross += t.grossMid != null ? t.grossMid : t.pnl + cm + fd + sp;
      }
      o.fees = o.spread + o.comm + o.funding;
      return o;
    }
    static toCSV(trades) {
      const head = ['id', 'session', 'symbol', 'side', 'size', 'entry_time_utc', 'entry', 'exit_time_utc', 'exit', 'pnl_usd', 'r_multiple', 'reason'];
      const iso = t => new Date(t * 1000).toISOString();
      const rows = trades.map(t => [t.id, t.sessionId, t.sym, t.side, t.size, iso(t.entryTime), t.entry, iso(t.exitTime), t.exit,
        t.pnl.toFixed(2), t.r == null ? '' : t.r.toFixed(2), t.reason]);
      return [head].concat(rows).map(r => r.join(',')).join('\n');
    }
  }

  // ----- sizing / stop helpers -----
  const dp = v => Math.round(v * 1e8) / 1e8;
  function dollarsPerPoint(inst, size, price) { let v = size * inst.mult; if (inst.quoteJPY) v /= price; return v; }  // $ for a 1.0 price move
  function roundStep(v, step) { step = step || 0.01; const d = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)); return Number((Math.floor(v / step + 1e-9) * step).toFixed(d)); }
  function sizeFromRisk(inst, riskUsd, dist, price) {
    if (!(riskUsd > 0) || !(dist > 0)) return 0;
    return roundStep(riskUsd / (dollarsPerPoint(inst, 1, price) * dist), inst.step);
  }
  // Turn SL/TP entries into prices. mode: 'price' | 'pts' (pips/points) | 'usd'. Returns distances + $ risk/reward + R:R.
  function resolveStops(inst, side, entry, size, mode, slv, tpv) {
    const dir = side === 'long' ? 1 : -1, per = dollarsPerPoint(inst, size, entry);
    const toDist = v => v == null || !isFinite(v) || v <= 0 ? null
      : mode === 'pts' ? v * (inst.pip || 1) : mode === 'usd' ? (per > 0 ? v / per : null) : null;
    let slD = null, tpD = null, sl = null, tp = null;
    if (mode === 'price') {
      if (slv != null && isFinite(slv)) { sl = slv; slD = Math.abs(entry - slv); }
      if (tpv != null && isFinite(tpv)) { tp = tpv; tpD = Math.abs(tpv - entry); }
    } else {
      slD = toDist(slv); tpD = toDist(tpv);
      if (slD != null) sl = dp(entry - dir * slD);
      if (tpD != null) tp = dp(entry + dir * tpD);
    }
    const riskUsd = slD != null ? slD * per : null, rewardUsd = tpD != null ? tpD * per : null;
    return { sl, tp, slDist: slD, tpDist: tpD, riskUsd, rewardUsd, rr: slD && tpD ? tpD / slD : null };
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

  // data files: v1 = [[t,o,h,l,c,v],...]; v2 = compact integer deltas (see fetch.py pack())
  function unpack(obj) {
    if (Array.isArray(obj)) return obj;
    if (obj && obj.kind === 'trd') return unpackTrades(obj);
    const S = Math.pow(10, obj.p), V = Math.pow(10, obj.vp), out = new Array(obj.r.length);
    let t = obj.t0, pc = obj.c0;
    for (let i = 0; i < obj.r.length; i++) {
      const r = obj.r[i]; if (i) t += r[0];
      const O = pc + r[1], C = O + r[4], H = Math.max(O, C) + r[2], L = Math.min(O, C) - r[3]; pc = C;
      out[i] = [t, O / S, H / S, L / S, C / S, r[5] / V];
    }
    return out;
  }
  function unpackTrades(obj) {
    const S = Math.pow(10, obj.p), V = Math.pow(10, obj.vp || 0), out = new Array(obj.r.length);
    let t = obj.t0, p = obj.p0;
    for (let i = 0; i < obj.r.length; i++) {
      const r = obj.r[i]; t += i ? r[0] : 0; if (!i) t = obj.t0;
      p += r[1];
      out[i] = { t, p: p / S, v: (r[2] || 0) / V };
    }
    return out;
  }
  return { unpack, unpackTrades, dollarsPerPoint, roundStep, sizeFromRisk, resolveStops, mulberry32, tickPath, aggregate, bucket, parseTf, parseSpec, specId, tfStep, barsFromTrades, secondsFromMinuteBars, formingCandle, Account, zonedToUnix, localWeekday, tzOffsetMs };
});
