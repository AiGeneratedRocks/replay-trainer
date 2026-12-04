// After one online visit the shell is precached and the lazy UI chunk is in the runtime cache.
// A reload with the network off must still reach the ready screen and the real RTUI.
const { chromium } = require('playwright'), assert = require('assert');
const URL = process.env.URL || 'http://localhost:8777';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'allow' });
  await ctx.addInitScript(() => { window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'offline' }; });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e)));
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && navigator.serviceWorker.controller, null, { timeout: 45000 });
  await pg.waitForFunction(() => window.RTUI && window.RTUI.ready, null, { timeout: 20000 });
  const cached = await pg.evaluate(async () => {
    const keys = await caches.keys();
    let js = 0;
    for (const k of keys) {
      const c = await caches.open(k);
      for (const req of await c.keys()) if (/\/ui\/.+\.js$/.test(req.url) && !req.url.endsWith('/ui/main.js')) js++;
    }
    return js;
  });
  ok(cached > 0, 'online visit cached the lazy UI chunk (' + cached + ')');
  await ctx.setOffline(true);
  await pg.reload({ waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.RTUI && window.RTUI.ready && document.querySelector('#chart canvas'), null, { timeout: 45000 });
  const gate = await pg.evaluate(() => {
    const g = document.getElementById('gate');
    return { hidden: !g || g.hidden, canvas: !!document.querySelector('#chart canvas'), ready: !!(window.RTUI && window.RTUI.ready) };
  });
  ok(gate.canvas && gate.ready && !gate.hidden, 'offline reload shows the ready screen and the real RTUI');
  const chunkErr = errs.filter(e => /import|chunk|module/i.test(e));
  ok(chunkErr.length === 0, chunkErr.length ? 'chunk failed offline: ' + chunkErr.join('; ') : 'offline reload loaded the UI chunk');
  await b.close();
})().catch(e => { console.error('OFFLINE FAIL', e); process.exit(1); });
