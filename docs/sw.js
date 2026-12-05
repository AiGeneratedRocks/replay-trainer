// Offline cache: app shell is network-first (always fresh when online), market data is cache-first (it never changes).
// BUILD is stamped by `npm run build` so a new deploy changes this file, the browser installs the new worker, and old caches are dropped.
importScripts('ui/precache.js');   // self.RT_UI = { hash, files }: the hashed React/Astryx chunks from the build
const UI = self.RT_UI || { hash: '0', files: [] };
<<<<<<< HEAD
const BUILD = '624bb34848bc'; // npm run build replaces this
const V = 'rt-' + BUILD, SHELL = [...new Set((UI.files || []).concat(['./', 'index.html', 'ticket-popup.html', 'style.css', 'ui/main.js', 'app.js', 'engine.js', 'live.js', 'indicators.js', 'intervals.js', 'layouts.js', 'hotkeys.js', 'tvsettings.js', 'templates.js', 'tvui.js', 'analytics.js', 'prop.js', 'data-config.js', 'feedback.js', 'recap.js', 'sync.js', 'config.js', 'icons.js', 'lightweight-charts.js', 'fonts/inter-latin-wght-normal.woff2', 'manifest.webmanifest', 'icons/icon.svg', 'data/index.json']))];   // addAll rejects duplicates
=======
const BUILD = 'b00ff093d604'; // npm run build replaces this
const V = 'rt-' + BUILD, SHELL = [...new Set((UI.files || []).concat(['./', 'index.html', 'ticket-popup.html', 'style.css', 'ui/main.js', 'app.js', 'engine.js', 'live.js', 'indicators.js', 'intervals.js', 'layouts.js', 'hotkeys.js', 'leverage.js', 'indlib.js', 'tvsettings.js', 'templates.js', 'tvui.js', 'analytics.js', 'prop.js', 'data-config.js', 'feedback.js', 'recap.js', 'sync.js', 'config.js', 'icons.js', 'lightweight-charts.js', 'fonts/inter-latin-wght-normal.woff2', 'manifest.webmanifest', 'icons/icon.svg', 'data/index.json']))];   // addAll rejects duplicates
>>>>>>> v3-ind
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  const bucketDay = u.origin !== location.origin && /\/\d{4}-\d{2}-\d{2}\.json\.gz$/.test(u.pathname);   // DATA_BASE_URL bucket (R2) day files
  if (r.method !== 'GET' || (u.origin !== location.origin && !bucketDay)) return;
  const isData = bucketDay || (u.pathname.includes('/data/') && u.pathname.endsWith('.gz'));
  if (isData) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(ca => ca.put(r, c)); } return res; })));
  } else {
    // Network-first for HTML/JS/CSS and the rest of the app shell; cache is only the offline fallback.
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(ca => ca.put(r, c)); } return res; }).catch(() => caches.match(r)));
  }
});
