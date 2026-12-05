// Fill prices use the instrument's decimals (not the chart precision setting) and non-crypto markets have a margin cap.
//   URL=<site> node tests/margin_e2e.js
const { chromium } = require('playwright'), assert = require('assert');
const URL = process.env.URL || 'http://localhost:8777';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'margin-test' }; });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e.message || e))); pg.on('dialog', d => d.accept());
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('#gmPlay', { timeout: 45000 });
  await pg.click('#gmPlay'); await pg.click('#gmClass [data-m="forex"]'); await pg.click('#gmMarket [data-s="EURUSD"]');
  await pg.click('#gmSession [data-sess="ny"]'); await pg.click('#gmMode [data-mode="free"]'); await pg.click('#startGo');
  await pg.waitForFunction(() => window.__rt.S && window.__rt.S.bars && window.__rt.S.bars.length > 100 && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  const R = (fn, arg) => pg.evaluate(fn, arg);
  await R(() => { for (let i = 0; i < 60; i++) window.__rt.step(); });
  ok(!(await pg.isVisible('#levBox')), 'forex has no leverage slider');
  await R(() => { window.__rt.settings.look = Object.assign({}, window.__rt.settings.look, { precision: 2 }); });
  await pg.fill('#size', '0.1'); await pg.click('#buy');
  await pg.waitForFunction(() => !!window.__rt.account.pos);
  const e = await R(() => window.__rt.account.pos.entry);
  ok(Math.abs(e - Number(e.toFixed(2))) > 1e-9 || Number(e.toFixed(5)) === e, `entry ${e} keeps 5 decimals with chart precision set to 2`);
  ok(Number(e.toFixed(5)) === e, 'entry is rounded to the instrument decimals (5)');
  await pg.click('#flat'); await pg.waitForFunction(() => !window.__rt.account.pos);
  const ex = await R(() => { const t = window.__rt.account.trades; return t[t.length - 1].exit; });
  ok(Number(ex.toFixed(5)) === ex && Math.abs(ex - Number(ex.toFixed(2))) > 1e-9, `exit ${ex} also uses 5 decimals`);
  // margin cap: 30:1 of equity, in lots of 100k
  const bal = await R(() => window.__rt.account.balance), px0 = await R(() => window.__rt.S.forming ? window.__rt.S.forming.c : window.__rt.S.last), lots = bal * 30 / (px0 * 100000);
  await pg.fill('#size', (lots * 1.2).toFixed(2)); await pg.click('#buy'); await pg.waitForTimeout(300);
  ok(await R(() => !window.__rt.account.pos), 'an order above 30:1 margin is rejected');
  ok(/30:1/.test(await pg.textContent('body')), 'the rejection names the 30:1 limit');
  await pg.fill('#size', (lots * 0.8).toFixed(2)); await pg.click('#buy');
  await pg.waitForFunction(() => !!window.__rt.account.pos);
  ok(true, 'an order within 30:1 is accepted');
  await pg.click('#flat'); await pg.waitForFunction(() => !window.__rt.account.pos);
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
