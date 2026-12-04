// The order ticket's click handlers must be live at the moment Buy becomes clickable
// (visible, __rt set, and no [data-ticket-pending]), on a fresh load with the ticket open.
const { chromium } = require('playwright'), assert = require('assert');
const URL = process.env.URL || 'http://localhost:8777';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };

async function run(browser, name, viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'ticket-early' };
    localStorage.setItem('rt.settings', JSON.stringify({ side: true }));
  });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e.message || e)));
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => {
    const buy = document.getElementById('buy');
    if (!buy || !window.__rt || document.querySelector('[data-ticket-pending]')) return false;
    const r = buy.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }, null, { timeout: 20000 });
  // Phone keeps the sheet off-screen; a DOM click still runs the live handler.
  await pg.evaluate(() => {
    const btn = document.querySelector('#ordType [data-ot="limit"]')
    if (btn) btn.click()
  })
  const after = await pg.evaluate(() => {
    const price = document.getElementById('priceField');
    return {
      type: window.__rt.settings.ord.type,
      hidden: !price || price.hidden || price.hasAttribute('hidden'),
      saved: JSON.parse(localStorage.getItem('rt.settings') || '{}').ord.type,
    };
  });
  ok(after.type === 'limit' && !after.hidden && after.saved === 'limit', name + ' Limit is live when Buy is clickable (' + JSON.stringify(after) + ')');
  ok(!errs.length, name + ' no page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  await run(browser, 'desktop', { width: 1440, height: 900 }, false);
  await run(browser, 'phone', { width: 412, height: 915 }, true);
  await browser.close();
  console.log('ticket early E2E PASSED at', URL);
})().catch((e) => { console.error('TICKET EARLY FAIL', e); process.exit(1); });
