// Real docs/config.js (served WITHOUT RT_NO_SYNC): a fresh visitor must stay local-only and never call the cloud.
// ?profile=<name> opts this device in (remembered), ?profile=off opts out. Every request to the cloud host is
// aborted here, so the real Turso data is never read or written.
//   URL=<site serving the real config.js> node tests/cloud_optin_e2e.js
const { chromium } = require('playwright'), assert = require('assert');
const URL = (process.env.URL || 'http://localhost:18830/').replace(/\/?$/, '/');
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ serviceWorkers: 'block' }), hits = [];
  await ctx.route(/turso\.io/, r => { hits.push(r.request().url()); r.abort(); });
  const pg = await ctx.newPage();
  const chip = async () => { await pg.waitForFunction(() => { const s = document.getElementById('syncBtn'); return s && s.dataset.state && s.dataset.state !== 'busy'; }, null, { timeout: 30000 }); return pg.evaluate(() => document.getElementById('syncBtn').dataset.state); };
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  ok(await chip() === 'local', 'fresh visitor shows Local only');
  ok(await pg.evaluate(() => !window.RT_CLOUD.token && window.RT_CLOUD.profile === 'local'), 'fresh visitor has no cloud token');
  await pg.waitForTimeout(1500);
  ok(hits.length === 0, 'fresh visitor made no cloud requests');
  await pg.goto(URL + '?profile=e2e-optin'); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  ok(await chip() === 'off', 'opted-in device tries the cloud (blocked here, so it shows Offline)');
  ok(hits.length > 0 && await pg.evaluate(() => window.RT_CLOUD.profile) === 'e2e-optin', 'opted-in device uses its own profile');
  ok(!(await pg.evaluate(() => location.search)).includes('profile'), '?profile is removed from the address bar');
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  ok(await pg.evaluate(() => window.RT_CLOUD.profile) === 'e2e-optin', 'opt-in is remembered on reload');
  await pg.goto(URL + '?profile=off'); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  ok(await chip() === 'local', '?profile=off returns to Local only');
  await b.close(); console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
