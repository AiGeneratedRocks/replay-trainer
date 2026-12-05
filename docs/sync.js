// Cross-device sync for the Replay Trainer.
//  - merge()/toKeys()/fromKeys(): pure functions (unit-tested in node) that decide what the merged account state is.
//  - create(): browser glue — talks to a Turso (libSQL) database over its HTTP API, keeps a debounced push loop,
//    pulls on load / focus / reconnect / every 20 s, and reports a status for the little indicator in the top bar.
// The store is one table:  kv(k TEXT PRIMARY KEY, v TEXT, ts INTEGER).  Every key is prefixed with the profile name.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sync = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const tradeUid = t => [t.sessionId, t.entryTime, t.exitTime, t.side, t.size, t.entry, t.exit].join('|');
  const score = (trades, a) => (trades || []).length + (a && a.pos ? 1 : 0) + (a && a.pending ? a.pending.length : 0);
  // last-write-wins on .ts; on a tie prefer the remote copy (keeps devices from ping-ponging)
  const lww = (l, r) => (!r ? l : !l ? r : (l.ts || 0) > (r.ts || 0) ? l : r);

  // A snapshot is the whole shared state:
  // { account:{epoch,startBalance,pos,pending,nextOrderId,ts}, trades:[...], settings:{...,ts}, session:{...,ts}|null,
  //   eq:{sid,pts}|null, draw:{sym,h,tl,ts}|null, notes:{sid:{text,ts}}, played:[...] }
  function merge(L, R) {
    L = L || {}; R = R || {};
    const la = L.account, ra = R.account, out = {};
    let acc;
    if (!ra) acc = la;
    else if (!la) acc = ra;
    else if ((ra.epoch || 0) !== (la.epoch || 0)) acc = (ra.epoch || 0) > (la.epoch || 0) ? ra : la;
    else if ((ra.ts || 0) !== (la.ts || 0)) acc = (ra.ts || 0) > (la.ts || 0) ? ra : la;
    else acc = score(L.trades, la) > score(R.trades, ra) ? la : ra;
    out.account = acc;
    if (acc) {
      const epoch = acc.epoch || 0, seen = new Map();
      if (la && (la.epoch || 0) === epoch) for (const t of L.trades || []) seen.set(tradeUid(t), t);
      if (ra && (ra.epoch || 0) === epoch) for (const t of R.trades || []) if (!seen.has(tradeUid(t))) seen.set(tradeUid(t), t);
      const list = [...seen.values()].sort((a, b) => (a.exitTime - b.exitTime) || (a.entryTime - b.entryTime) || (tradeUid(a) < tradeUid(b) ? -1 : 1));
      out.trades = list.map((t, i) => Object.assign({}, t, { id: i + 1 }));
    } else out.trades = [];
    out.settings = lww(L.settings, R.settings);
    out.session = lww(L.session, R.session);
    const sid = out.session && out.session.id, cands = [L.eq, R.eq].filter(e => e && e.sid === sid && e.pts);
    out.eq = cands.length ? cands.sort((a, b) => b.pts.length - a.pts.length)[0] : null;
    out.draw = lww(L.draw, R.draw);
    out.templates = lww(L.templates, R.templates);
    out.watchlist = lww(L.watchlist, R.watchlist);
    out.alerts = lww(L.alerts, R.alerts);
    out.notes = {};
    for (const k of new Set([...Object.keys(L.notes || {}), ...Object.keys(R.notes || {})])) out.notes[k] = lww((L.notes || {})[k], (R.notes || {})[k]);
    out.played = [...new Set([...(L.played || []), ...(R.played || [])])].sort();
    return out;
  }

  const stable = v => JSON.stringify(v);
  // snapshot -> {key: jsonString}. Trades are grouped per (epoch, session) so a sync only rewrites what changed.
  function toKeys(s) {
    const k = {};
    if (s.account) {
      const a = s.account;
      k.account = stable({ epoch: a.epoch || 0, startBalance: a.startBalance, pos: a.pos || null, pending: a.pending || [], nextOrderId: a.nextOrderId || 1, ts: a.ts || 0 });
      const by = {};
      for (const t of s.trades || []) (by[t.sessionId] = by[t.sessionId] || []).push(t);
      for (const sid of Object.keys(by)) k['trades:' + (a.epoch || 0) + ':' + sid] = stable(by[sid].map(t => { const c = Object.assign({}, t); delete c.id; return c; }));
    }
    if (s.settings) k.settings = stable(s.settings);
    if (s.session) k.session = stable(s.session);
    if (s.eq) k.eq = stable(s.eq);
    if (s.draw) k.draw = stable(s.draw);
    if (s.templates) k.templates = stable(s.templates);
    if (s.watchlist) k.watchlist = stable(s.watchlist);
    if (s.alerts) k.alerts = stable(s.alerts);
    if (s.notes && Object.keys(s.notes).length) k.notes = stable(s.notes);
    if (s.played && s.played.length) k.played = stable(s.played);
    return k;
  }
  function fromKeys(map) {
    const P = k => { try { return map[k] == null ? null : JSON.parse(map[k]); } catch (e) { return null; } };
    const s = { account: P('account'), trades: [], settings: P('settings'), session: P('session'), eq: P('eq'), draw: P('draw'), templates: P('templates'), watchlist: P('watchlist'), alerts: P('alerts'), notes: P('notes') || {}, played: P('played') || [] };
    if (s.account) {
      const pre = 'trades:' + (s.account.epoch || 0) + ':';
      for (const k of Object.keys(map)) if (k.startsWith(pre)) for (const t of P(k) || []) s.trades.push(t);
    }
    return s;
  }

  // ---------------- sanitising data that came from the cloud (or an old shared profile) ----------------
  // The app renders some synced fields into HTML. Anything from another device is untrusted:
  //  - every string loses < > " and ` (all our attributes are double-quoted, so this blocks markup and attribute breakouts),
  //    except journal notes, which are only ever shown in a <textarea> value;
  //  - trades must have side long/short and finite numbers, otherwise they are dropped;
  //  - depth, string length and list length are capped.
  const NUM_T = ['size', 'entry', 'exit', 'pnl', 'entryTime', 'exitTime'];
  function cleanStr(v) { return String(v).replace(/[<>"`]/g, '').slice(0, 2000); }
  function deep(v, depth) {
    if (depth > 12) return null;
    if (typeof v === 'string') return cleanStr(v);
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'boolean' || v == null) return v == null ? null : v;
    if (Array.isArray(v)) return v.slice(0, 100000).map(x => deep(x, depth + 1));
    if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 2000)) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue; o[cleanStr(k)] = deep(v[k], depth + 1); } return o; }
    return null;
  }
  function cleanTrade(t) {
    if (!t || typeof t !== 'object' || (t.side !== 'long' && t.side !== 'short')) return null;
    for (const k of NUM_T) if (t[k] != null && !Number.isFinite(Number(t[k]))) return null;
    const c = deep(t, 1);
    for (const k of NUM_T) if (c[k] != null) c[k] = Number(c[k]);
    return c;
  }
  function cleanNotes(n) {
    const o = {}; if (!n || typeof n !== 'object' || Array.isArray(n)) return o;
    for (const k of Object.keys(n).slice(0, 5000)) { const v = n[k]; if (!v || typeof v !== 'object') continue; o[cleanStr(k)] = { text: String(v.text == null ? '' : v.text).slice(0, 20000), ts: Number(v.ts) || 0 }; }
    return o;
  }
  function sanitize(s) {
    s = s || {};
    const out = {};
    for (const k of ['account', 'settings', 'session', 'eq', 'draw', 'templates', 'watchlist', 'alerts']) out[k] = s[k] == null || typeof s[k] !== 'object' ? null : deep(s[k], 0);
    if (out.account) {
      const a = out.account;
      if (a.pos && (typeof a.pos !== 'object' || (a.pos.side !== 'long' && a.pos.side !== 'short'))) a.pos = null;
      a.pending = Array.isArray(a.pending) ? a.pending.filter(o => o && (o.type === 'limit' || o.type === 'stop') && (o.side === 'long' || o.side === 'short') && Number.isFinite(Number(o.price))) : [];
    }
    if (out.settings && Array.isArray(out.settings.tfFav)) out.settings.tfFav = out.settings.tfFav.map(Number).filter(Number.isFinite);
    out.trades = (Array.isArray(s.trades) ? s.trades : []).map(cleanTrade).filter(Boolean);
    out.notes = cleanNotes(s.notes);
    out.played = (Array.isArray(s.played) ? s.played : []).map(x => cleanStr(x).slice(0, 200));
    return out;
  }
  // Clean what is already in this browser's localStorage (rt.* keys), e.g. data pulled from the old shared profile.
  function sanitizeStorage(store) {
    const get = k => { try { const v = store.getItem('rt.' + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } };
    const put = (k, v) => { try { store.setItem('rt.' + k, JSON.stringify(v)); } catch (e) {} };
    const acc = get('account');
    const snap = sanitize({ account: acc, trades: acc && acc.trades, settings: get('settings'), session: get('session'), eq: get('eq'), draw: get('draw'), templates: get('templates'), watchlist: get('watchlist'), alerts: get('alerts'), notes: get('notes'), played: get('played') });
    if (acc) put('account', Object.assign(snap.account || {}, { trades: snap.trades }));
    for (const k of ['settings', 'session', 'eq', 'draw', 'templates', 'watchlist', 'alerts']) if (get(k) != null) put(k, snap[k]);
    if (get('notes') != null) put('notes', snap.notes);
    if (get('played') != null) put('played', snap.played);
  }

  // keys whose value differs (after normalising JSON formatting) -> what must be written
  function diffKeys(want, have) {
    const norm = v => { try { return stable(JSON.parse(v)); } catch (e) { return v; } };
    const out = {};
    for (const k of Object.keys(want)) if (have[k] == null || norm(have[k]) !== norm(want[k])) out[k] = want[k];
    return out;
  }

  // ---------------- Turso HTTP (hrana v2 pipeline) ----------------
  const arg = a => typeof a === 'number' ? { type: 'integer', value: String(Math.round(a)) } : a == null ? { type: 'null' } : { type: 'text', value: String(a) };
  const cell = c => c == null ? null : c.type === 'null' ? null : c.value;
  async function pipeline(cfg, stmts, opts) {
    const base = cfg.url.replace(/^libsql:/, 'https:').replace(/\/$/, '');
    const body = { requests: stmts.map(s => ({ type: 'execute', stmt: { sql: s.sql, args: (s.args || []).map(arg) } })).concat([{ type: 'close' }]) };
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl && setTimeout(() => ctl.abort(), (opts && opts.timeout) || 15000);
    try {
      const r = await fetch(base + '/v2/pipeline', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.token }, body: JSON.stringify(body), keepalive: !!(opts && opts.keepalive), signal: ctl ? ctl.signal : undefined });
      if (!r.ok) throw new Error('cloud HTTP ' + r.status);
      const j = await r.json();
      return j.results.slice(0, stmts.length).map(x => {
        if (x.type === 'error') throw new Error((x.error && x.error.message) || 'cloud error');
        const res = x.response.result; return res.rows.map(row => row.map(cell));
      });
    } finally { if (timer) clearTimeout(timer); }
  }
  const SCHEMA = 'CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, ts INTEGER NOT NULL DEFAULT 0)';
  const UPSERT = 'INSERT INTO kv (k, v, ts) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ts = excluded.ts';
  async function cloudPull(cfg) {
    const pre = cfg.profile + '/';
    const res = await pipeline(cfg, [{ sql: SCHEMA }, { sql: 'SELECT k, v FROM kv WHERE substr(k, 1, ?) = ?', args: [pre.length, pre] }]), rows = res[1];
    const map = {}; for (const [k, v] of rows) map[k.slice(pre.length)] = v;
    return map;
  }
  function cloudPush(cfg, changed, opts) {
    const now = Date.now(), pre = cfg.profile + '/';
    const stmts = Object.keys(changed).map(k => ({ sql: UPSERT, args: [pre + k, changed[k], now] }));
    return stmts.length ? pipeline(cfg, stmts, opts) : Promise.resolve();
  }

  // ---------------- browser glue ----------------
  // hooks: collect() -> snapshot, apply(merged, {localKeys}) -> void, isPlaying() -> bool, onStatus({state, label, detail})
  function create(cfg, hooks) {
    const enabled = !!(cfg && cfg.url && cfg.token);
    let remote = null /* last known remote key map */, busy = null, again = false, timer = null, lastOk = 0, st = '';
    const status = (state, detail) => { st = state; hooks.onStatus && hooks.onStatus({ state, detail: detail || '', lastOk, label: { ok: 'Synced', busy: 'Syncing…', off: 'Offline', local: 'Local only' }[state] }); };
    if (!enabled) { status('local', 'Cloud sync is not configured, so this device keeps its own data.'); return { enabled, touch() {}, syncNow: async () => false, flush() {}, status: () => st }; }

    async function run(initial) {
      status('busy');
      const local = hooks.collect();
      const pulled = await cloudPull(cfg);
      const merged = merge(local, sanitize(fromKeys(pulled)));
      const want = toKeys(merged), mine = toKeys(local);
      const toWrite = diffKeys(want, pulled);
      // apply whatever differs from what this device holds (adopt other device's changes)
      if (Object.keys(diffKeys(want, mine)).length) await hooks.apply(merged, { initial: !!initial });
      if (Object.keys(toWrite).length) await cloudPush(cfg, toWrite);
      remote = Object.assign({}, pulled, toWrite);
      lastOk = Date.now(); status('ok');
    }
    function syncNow(initial) {
      if (busy) { again = true; return busy; }
      busy = (async () => {
        try { await run(initial); return true; }
        catch (e) { status('off', String(e && e.message || e)); return false; }
        finally { busy = null; if (again) { again = false; setTimeout(() => syncNow(), 50); } }
      })();
      return busy;
    }
    function touch() { clearTimeout(timer); timer = setTimeout(() => syncNow(), hooks.isPlaying && hooks.isPlaying() ? 12000 : 2500); }
    // last-chance push when the tab is closing/hiding: only the keys that changed since the last sync
    function flush() {
      try {
        if (hooks.beforeFlush) hooks.beforeFlush();
        const want = toKeys(hooks.collect()), changed = diffKeys(want, remote || {});
        if (remote && Object.keys(changed).length) cloudPush(cfg, changed, { keepalive: true, timeout: 4000 }).catch(() => {});
      } catch (e) {}
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); else flush(); });
    window.addEventListener('focus', () => syncNow());
    window.addEventListener('online', () => syncNow());
    window.addEventListener('offline', () => status('off', 'No connection. Changes are kept on this device and will upload when you are back online.'));
    setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 20000);
    return { enabled, touch, syncNow, flush, status: () => st };
  }

  return { merge, toKeys, fromKeys, diffKeys, tradeUid, sanitize, sanitizeStorage, create, _pipeline: pipeline, _pull: cloudPull, _push: cloudPush };
});
