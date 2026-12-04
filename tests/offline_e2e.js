// After one online visit the shell is precached and the lazy UI chunk is in the runtime cache.
// A reload with the network off must still reach the ready screen and the real RTUI.
const { chromium } = require('playwright'), assert = require('assert');
const { dismissStart } = require('./start_ui');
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
  await dismissStart(pg);
  const miss = await pg.evaluate(async () => {
    const list = await (await fetch('ui/precache.js')).text(), files = JSON.parse(list.slice(list.indexOf('{'), list.lastIndexOf('}') + 1)).files;
    const out = []; for (const f of files) if (!(await caches.match(new URL(f, location.href).href))) out.push(f);
    return { n: files.length, out };
  });
  ok(miss.n > 3 && miss.out.length === 0, `service worker precached all ${miss.n} UI files` + (miss.out.length ? ' (missing ' + miss.out.join(', ') + ')' : ''));
  await ctx.setOffline(true);
  await pg.reload({ waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.RTUI && window.RTUI.ready && document.querySelector('#chart canvas'), null, { timeout: 45000 });
  const gate = await pg.evaluate(() => {
    const g = document.getElementById('gate');
    return { hidden: !g || g.hidden, canvas: !!document.querySelector('#chart canvas'), ready: !!(window.RTUI && window.RTUI.ready) };
  });
  ok(gate.canvas && gate.ready && !gate.hidden, 'offline reload shows the ready screen and the real RTUI');
  await pg.evaluate(() => window.RTUI.open('feedback'));
  await pg.waitForSelector('dialog[open] #fbMsg', { timeout: 10000 });
  ok(true, 'a React dialog (feedback) opens while offline');
  const chunkErr = errs.filter(e => /import|chunk|module/i.test(e));
  ok(chunkErr.length === 0, chunkErr.length ? 'chunk failed offline: ' + chunkErr.join('; ') : 'offline reload loaded the UI chunk');
  await b.close();
})().catch(e => { console.error('OFFLINE FAIL', e); process.exit(1); });
