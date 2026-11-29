// TV 1:1 follow-up: timeframe menu, then settings dialogs, then drawing flyouts.
//   NODE_PATH=/workspace/pwtest/node_modules URL=... SHOTS=screenshots node tests/tv2_e2e.js
// LIVE=1 is read-only (do not star, add, or change settings — that would sync to the shared profile).
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || 'screenshots';
const LIVE = process.env.LIVE === '1' || /github\.io/.test(URL);
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const desk = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await desk.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e)));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  pg.on('dialog', d => d.accept());
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.Intervals, null, { timeout: 45000 });
  await pg.waitForTimeout(800);

  ok(await pg.isVisible('#tfs'), 'favourites row #tfs is visible');
  ok(await pg.isVisible('#tfMenuBtn'), 'interval dropdown button is visible');
  await pg.click('#tfMenuBtn');
  await pg.waitForSelector('#tfMenu:not([hidden])');
  const menu = await pg.evaluate(() => {
    const heads = [...document.querySelectorAll('#tfMenu .sec-h')].map(e => e.innerText.replace(/\s+/g, ' ').trim());
    const rows = [...document.querySelectorAll('#tfMenu .row')].map(e => ({ t: e.querySelector('.grow').textContent.trim(), dis: e.classList.contains('dis') || e.disabled }));
    return { heads, rows, add: !!document.getElementById('tfAddGo') };
  });
  const names = menu.heads.map(h => h.replace(/[▾▸]/g, '').trim());
  ok(names.includes('TICKS') && names.includes('SECONDS') && names.includes('MINUTES') && names.includes('HOURS') && names.includes('DAYS') && names.includes('RANGES'),
    'sections: ' + names.join(' | '));
  const mins = menu.rows.filter(r => ['1m','2m','3m','5m','10m','15m','30m','45m'].includes(r.t)).map(r => r.t);
  ok(mins.length === 8, 'MINUTES 1,2,3,5,10,15,30,45: ' + mins.join(','));
  const hours = menu.rows.filter(r => ['1h','2h','3h','4h'].includes(r.t)).map(r => r.t);
  ok(hours.length === 4, 'HOURS 1–4: ' + hours.join(','));
  const days = menu.rows.filter(r => ['1D','1W','1M','3M','6M','12M'].includes(r.t)).map(r => r.t);
  ok(days.length === 6, 'DAYS 1D,1W,1M,3M,6M,12M: ' + days.join(','));
  ok(menu.rows.filter(r => /tick|s$|R$/i.test(r.t) && r.dis).length >= 4, 'ticks / seconds / ranges are listed and disabled');
  ok(menu.add, 'Add custom interval is in the menu');
  await pg.screenshot({ path: `${SHOTS}/tv2-tf-menu.png` });

  // collapse MINUTES
  await pg.click('#tfMenu .sec-h[data-sec="minutes"]');
  const collapsed = await pg.evaluate(() => !document.querySelector('#tfMenu .row .grow') ||
    ![...document.querySelectorAll('#tfMenu .row .grow')].some(e => e.textContent.trim() === '1m'));
  ok(collapsed, 'MINUTES section collapses');
  await pg.click('#tfMenu .sec-h[data-sec="minutes"]'); // reopen

  if (!LIVE) {
    // star 81m custom, apply 9m
    await pg.fill('#tfAddN', '81');
    await pg.selectOption('#tfAddU', 'm');
    await pg.click('#tfAddGo');
    await pg.waitForTimeout(400);
    const after = await pg.evaluate(() => ({ tf: window.__rt.settings.tf, fav: window.__rt.settings.tfFav, lbl: document.getElementById('tfMenuLbl').textContent }));
    ok(after.tf === 4860 && after.lbl === '81m', 'Add custom 81m applies and labels the button: ' + JSON.stringify(after));
    ok((after.fav || []).includes(4860), '81m is starred into the top-bar favourites');
    ok(await pg.$('#tfs [data-tf="4860"]'), '81m favourite button is on the top bar');
  }

  await pg.keyboard.press('Escape');

  const js = errs.filter(e => !/favicon|service worker|Failed to load/i.test(e));
  ok(js.length === 0, 'desktop: zero JS errors' + (js.length ? ' :: ' + js.join(' | ') : ''));

  // phone
  const phone = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const pp = await phone.newPage();
  const perrs = [];
  pp.on('pageerror', e => perrs.push(String(e.message || e)));
  pp.on('console', m => { if (m.type() === 'error') perrs.push(m.text()); });
  await pp.goto(URL, { waitUntil: 'domcontentloaded' });
  await pp.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await pp.waitForTimeout(600);
  if (await pp.$('#tfMenuBtn')) {
    await pp.tap('#tfMenuBtn');
    await pp.waitForTimeout(400);
    await pp.screenshot({ path: `${SHOTS}/tv2-tf-menu-phone.png` });
    ok(await pp.evaluate(() => { const m = document.getElementById('tfMenu'); return m && !m.hidden; }), 'phone: interval menu opens as a sheet');
  }
  const pjs = perrs.filter(e => !/favicon|service worker|Failed to load/i.test(e));
  ok(pjs.length === 0, 'phone: zero JS errors' + (pjs.length ? ' :: ' + pjs.join(' | ') : ''));
  await phone.close();
  await desk.close();
  await b.close();
  console.log('TV2 E2E (timeframes) PASSED at', URL);
})().catch(e => { console.error(e); process.exit(1); });
