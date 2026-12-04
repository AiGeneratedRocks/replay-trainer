// v3 features on a phone (412x915 touch): indicators popover, drawing tools, settings, journal, analytics, challenge card.
//   URL=... SHOTS=screenshots PREFIX=v3-m- NODE_PATH=... node tests/v3_mobile.js
const { chromium } = require('playwright'), assert = require('assert');
const URL = process.env.URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS || 'screenshots', P = process.env.PREFIX || 'v3-m-';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };

async function pickTool(pg, name) {
  const nodes = pg.locator(`#tools [data-tool="${name}"]`);
  const n = await nodes.count();
  for (let i = 0; i < n; i++) {
    const el = nodes.nth(i);
    if (await el.isVisible()) { await el.tap(); return; }
  }
  const chev = pg.locator(`#tools .tg:has([data-tool="${name}"]) .tg-chev`).first();
  await chev.tap();
  await pg.locator(`#tools .tg.open .fly [data-tool="${name}"]`).tap();
}

(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36' });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const shot = async n => { await pg.waitForTimeout(400); await pg.screenshot({ path: `${SHOTS}/${P}${n}.png` }); };
  const fits = sel => pg.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }, sel);
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  await pg.tap('#moreBtn'); await pg.tap('#newBtn'); await pg.waitForSelector('#startModal:not([hidden])');
  await pg.tap('#modeSeg [data-v="date"]'); await pg.tap('#marketCards [data-m="crypto"]'); await pg.tap('#instChips [data-s="XRPUSDT"]'); await pg.tap('#chalOn');
  ok(await fits('#startModal .card, #startModal > div'), 'start modal (date picker + challenge) fits the phone'); await shot('start');
  await pg.tap('#startGo'); await pg.waitForFunction(() => __rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  await pg.evaluate(() => __rt.skip(120));
  await pg.tap('#mToolBtn'); await pg.waitForTimeout(200); await shot('tools');
  const cb = await (await pg.$('#chart')).boundingBox();
  await pickTool(pg, 'pos');
  await pg.tap('#mToolBtn'); // the tool sheet sits on top of the chart
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); });
  await pg.tap('#chart', { position: { x: cb.width * .5, y: cb.height * .45 } }); await pg.waitForTimeout(800); await pg.tap('#chart', { position: { x: cb.width * .7, y: cb.height * .52 } }); await pg.waitForTimeout(450);
  ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('rt.draw')).by.XRPUSDT.pos.length) === 1, 'position tool drawn by touch on phone'); await shot('position-tool');
  const vis = await pg.evaluate(() => ['indBtn', 'anaBtn', 'setBtn'].map(id => { const e = document.getElementById(id); const r = e && e.getBoundingClientRect(); return !!(r && r.width && r.right <= innerWidth); }));
  ok(vis.every(Boolean), 'indicators, analytics and settings buttons reachable on phone');
  await pg.tap('#indBtn'); await pg.waitForSelector('#indDialog.on'); await pg.tap('#indDialog [data-k="macd"]'); await pg.waitForTimeout(300);
  ok(await fits('#indDialog'), 'indicator dialog fits'); await shot('indicators'); await pg.keyboard.press('Escape');
  await pg.evaluate(() => { __rt.marketOrder('long'); __rt.skip(5); __rt.flatten('flatten'); __rt.skip(2); __rt.marketOrder('short'); __rt.skip(5); __rt.flatten('flatten'); });
  await pg.waitForTimeout(500); await shot('chart');
  await pg.evaluate(() => document.getElementById('setBtn').click()); await pg.waitForSelector('#setModal:not([hidden])'); ok(await fits('#setModal .card, #setModal > div'), 'settings modal fits'); await shot('settings'); await pg.tap('#setDone');
  await pg.keyboard.press('Shift+KeyJ'); await pg.waitForSelector('#tradeModal:not([hidden])');
  await pg.tap('#tSetup [data-v="Breakout"]'); ok(await fits('#tradeModal .card, #tradeModal > div'), 'journal modal fits'); await shot('journal'); await pg.tap('#trDone');
  await pg.evaluate(() => document.getElementById('anaBtn').click()); await pg.waitForSelector('#anaModal:not([hidden])'); ok(await fits('#anaModal .card, #anaModal > div'), 'analytics modal fits'); await shot('analytics');
  ok(errs.length === 0, 'no JS errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log('V3 MOBILE PASSED');
})().catch(e => { console.error('V3 MOBILE FAIL', e.stack || e.message); process.exit(1); });
