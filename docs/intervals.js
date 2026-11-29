// TradingView-style interval catalogue. Time-based intervals aggregate from 1-minute bars.
// Ticks, seconds and ranges are listed (like Supercharts) but cannot be formed from 1m data.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Intervals = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400, MONTH = 30 * DAY;
  const item = (n, u, sec, label, avail) => ({ n, u, sec: sec || null, label: label || (u === 'm' || u === '' ? n + 'm' : n + u), avail: avail !== false });
  const SECTIONS = [
    { id: 'ticks', name: 'TICKS', avail: true, reason: 'Built from recent public trades (Binance / Dukascopy). Older days fall back to an approximate path from 1-minute bars.',
      items: [1, 10, 100, 1000].map(n => Object.assign(item(n, 'T', null, n + ' tick' + (n > 1 ? 's' : ''), true), { kind: 'tick', id: n + 'T' })) },
    { id: 'seconds', name: 'SECONDS', avail: true, reason: 'Crypto uses real 1-second bars for recent days. Forex majors use Dukascopy ticks. Other markets are approximate, from 1-minute bars.',
      items: [1, 5, 10, 15, 30, 45].map(n => Object.assign(item(n, 's', n, n + 's', true), { kind: 'time', id: n + 's' })) },
    { id: 'minutes', name: 'MINUTES', avail: true,
      items: [1, 2, 3, 5, 10, 15, 30, 45].map(n => item(n, 'm', n * 60, n + 'm', true)) },
    { id: 'hours', name: 'HOURS', avail: true,
      items: [1, 2, 3, 4].map(n => item(n, 'h', n * 3600, n + 'h', true)) },
    { id: 'days', name: 'DAYS', avail: true,
      items: [
        item(1, 'D', DAY, '1D', true),
        item(1, 'W', 7 * DAY, '1W', true),
        item(1, 'M', MONTH, '1M', true),
        item(3, 'M', 3 * MONTH, '3M', true),
        item(6, 'M', 6 * MONTH, '6M', true),
        item(12, 'M', 12 * MONTH, '12M', true),
      ] },
    { id: 'ranges', name: 'RANGES', avail: true, reason: 'Built from recent public trades. The unit is the instrument tick (min price increment).',
      items: [1, 10, 100, 1000].map(n => Object.assign(item(n, 'R', null, n + 'R', true), { kind: 'range', id: n + 'R' })) },
  ];
  function name(sec) {
    if (sec == null) return '';
    if (typeof sec === 'object') {
      if (sec.kind === 'tick') return sec.n + 'T';
      if (sec.kind === 'range') return sec.n + 'R';
      if (sec.kind === 'time') sec = sec.sec;
    }
    if (typeof sec === 'string') return sec;
    if (!isFinite(sec)) return '';
    if (sec < 60) return sec + 's';
    if (sec % MONTH === 0 && sec >= MONTH) return (sec / MONTH) + 'M';
    if (sec % (7 * DAY) === 0) return (sec / (7 * DAY)) + 'W';
    if (sec % DAY === 0) return (sec / DAY) + 'D';
    if (sec % 3600 === 0) return (sec / 3600) + 'h';
    if (sec % 60 === 0) return (sec / 60) + 'm';
    return sec + 's';
  }
  function allTime() {
    const out = [];
    for (const s of SECTIONS) if (s.avail) for (const it of s.items) if (it.avail && it.sec) out.push(it);
    return out;
  }
  function find(sec) {
    const id = (sec && typeof sec === 'object') ? (sec.id || name(sec)) : sec;
    for (const s of SECTIONS) for (const it of s.items) {
      if (it.sec != null && it.sec === sec) return it;
      if (it.id && (it.id === sec || it.id === id)) return it;
    }
    return { n: null, u: 'custom', sec, label: name(sec), avail: true };
  }
  function loadMenu(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    return {
      ts: d.ts || 0,
      fav: Array.isArray(d.fav) ? d.fav.slice() : [60, 180, 300, 900, 3600],
      hidden: Array.isArray(d.hidden) ? d.hidden.slice() : [],
      custom: Array.isArray(d.custom) ? d.custom.slice() : [],
      collapsed: Object.assign({ ticks: false, seconds: false, minutes: false, hours: false, days: false, ranges: false }, d.collapsed || {}),
    };
  }
  function toggleFav(st, sec) {
    st = JSON.parse(JSON.stringify(st));
    const i = st.fav.indexOf(sec);
    if (i >= 0) st.fav.splice(i, 1); else st.fav.push(sec);
    st.ts = Date.now();
    return st;
  }
  function hideItem(st, key) {
    st = JSON.parse(JSON.stringify(st));
    if (!st.hidden.includes(key)) st.hidden.push(key);
    st.fav = st.fav.filter(s => String(s) !== String(key) && name(s) !== key);
    st.ts = Date.now();
    return st;
  }
  function addCustom(st, sec) {
    if (sec == null || (typeof sec === 'number' && sec < 1)) throw new Error('Interval must be at least 1 second.');
    st = JSON.parse(JSON.stringify(st));
    if (!st.custom.includes(sec)) st.custom.push(sec);
    if (!st.fav.includes(sec)) st.fav.push(sec);
    st.ts = Date.now();
    return st;
  }
  function toggleSection(st, id) {
    st = JSON.parse(JSON.stringify(st));
    st.collapsed[id] = !st.collapsed[id];
    st.ts = Date.now();
    return st;
  }
  function itemKey(it) { return it.id || it.sec || (it.u + ':' + it.n); }
  function visibleItems(section, st) {
    return section.items.filter(it => !st.hidden.includes(itemKey(it)) && !st.hidden.includes(it.sec));
  }
  return { SECTIONS, DAY, MONTH, name, allTime, find, loadMenu, toggleFav, hideItem, addCustom, toggleSection, itemKey, visibleItems };
});
