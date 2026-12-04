// Phone test (Galaxy S26 Ultra-like 412x915, touch) against local or live URL.
//   URL=https://.../ SHOTS=screenshots PREFIX=live- NODE_PATH=... node tests/mobile.js
const { chromium, devices } = require('playwright'), assert = require('assert');
const { ensureStart } = require('./start_ui');
const URL = process.env.URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS || 'screenshots', P = process.env.PREFIX || '';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36', serviceWorkers: 'allow' });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const cdp = await ctx.newCDPSession(pg);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  ok(await pg.evaluate(() => document.body.classList.contains('mobile')), 'mobile layout active');
  await ensureStart(pg, true);
  await pg.waitForSelector('#startModal:not([hidden])'); await pg.waitForTimeout(600); await pg.screenshot({ path: `${SHOTS}/${P}m1-start.png` });
  await pg.tap('#marketCards [data-m="futures"]'); await pg.tap('#instChips [data-s="ES=F"]'); await pg.tap('#startGo');
  await pg.waitForFunction(() => window.__rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  await pg.tap('#pauseBtn'); await pg.waitForTimeout(2500);
  const ticks = await pg.evaluate(() => __rt.S.idx * 60 + __rt.S.tick); ok(ticks >= 2, `plays on phone (${ticks} ticks in 2.5s)`);
  // quick trade bar: tap BUY
  await pg.tap('#mBuy'); const pos = await pg.evaluate(() => JSON.parse(JSON.stringify(__rt.account.pos))); ok(pos && pos.side === 'long', `BUY from bottom bar, entry ${pos && pos.entry}`);
  // bottom sheet: open ticket, set SL/TP in points, update stops
  await pg.tap('#mSheet'); await pg.waitForSelector('#sl', { state: 'visible' }); ok(await pg.evaluate(() => document.body.classList.contains('sheet-open')), 'ticket bottom sheet opens');
  await pg.screenshot({ path: `${SHOTS}/${P}m2-sheet.png` });
  await pg.tap('#stopMode [data-st="pts"]'); await pg.fill('#sl', '6'); await pg.fill('#tp', '12'); await pg.tap('#setstops');
  const p2 = await pg.evaluate(() => __rt.account.pos); ok(Math.abs(p2.entry - p2.sl - 6) < 1e-6 && Math.abs(p2.tp - p2.entry - 12) < 1e-6, `SL/TP set from sheet (${p2.sl} / ${p2.tp})`);
  await pg.tap('#sheetClose');
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); });
  await pg.tap('#pauseBtn'); await pg.waitForTimeout(500);   // pause: the price scale moves while playing
  // touch-drag the SL tag
  await pg.waitForSelector('.ov[data-id="sl"] .tg'); const box = await (await pg.$('.ov[data-id="sl"] .tg')).boundingBox(); const cb = await (await pg.$('#chart')).boundingBox();
  const target = p2.sl + 2, ty = cb.y + await pg.evaluate(p => __rt.priceToY(p), target), x = box.x + 14, y0 = box.y + box.height / 2;
  await touch('touchStart', x, y0); for (let i = 1; i <= 8; i++) await touch('touchMove', x, y0 + (ty - y0) * i / 8); await touch('touchEnd');
  await pg.waitForTimeout(200); const sl3 = await pg.evaluate(() => __rt.account.pos.sl); ok(Math.abs(sl3 - target) < 0.8, `touch-dragged SL ${p2.sl} -> ${sl3} (target ${target})`);
  // long press opens order menu
  const my = cb.y + await pg.evaluate(() => __rt.priceToY(__rt.S.forming.c - 5));
  await touch('touchStart', cb.x + 120, my); await pg.waitForTimeout(800); await touch('touchEnd');
  ok(await pg.isVisible('#ctxmenu'), 'long-press opens limit/stop menu'); await pg.tap('#ctxmenu .mi:has-text("limit")');
  ok((await pg.evaluate(() => __rt.account.pending.length)) === 1, 'limit order placed by long-press');
  // placing the order opens the ticket sheet, which covers the dock
  if (await pg.evaluate(() => document.body.classList.contains('sheet-open'))) await pg.tap('#sheetClose');
  await pg.tap('#dockTabs [data-tab="orders"]'); await pg.waitForTimeout(400); ok((await pg.textContent('#dockBody')).includes('LIMIT'), 'dock expands on tap');
  await pg.tap('#dockToggle'); await pg.waitForTimeout(400);
  await pg.screenshot({ path: `${SHOTS}/${P}m3-main-portrait.png` });
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal page scroll');
  ok(await pg.evaluate(() => { const r = document.getElementById('pauseBtn').getBoundingClientRect(), c = document.getElementById('chart').getBoundingClientRect(); return !document.getElementById('playbar') && r.bottom <= c.top + 2; }), 'pause sits in the header, not on the chart');
  ok(await pg.evaluate(() => 'serviceWorker' in navigator && !!document.querySelector('link[rel=manifest]')), 'manifest linked');
  // landscape
  await pg.setViewportSize({ width: 915, height: 412 }); await pg.waitForTimeout(700);
  ok(await pg.evaluate(() => document.body.classList.contains('land')), 'landscape layout'); await pg.screenshot({ path: `${SHOTS}/${P}m4-landscape.png` });
  await pg.tap('#mSheet'); await pg.waitForTimeout(500); await pg.screenshot({ path: `${SHOTS}/${P}m5-landscape-ticket.png` });
  console.log('js errors:', JSON.stringify(errs)); assert.deepStrictEqual(errs, []); await b.close(); console.log('MOBILE PASSED');
})().catch(e => { console.error('MOBILE FAIL', e); process.exit(1); });
