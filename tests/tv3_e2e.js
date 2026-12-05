// Phase 4: data window, scale menus, layouts, compare, new drawing tools.
// LIVE=1 is read-only (open menus only; do not change layout, compare, or settings).
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const { dismissStart } = require('./start_ui');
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
  pg.on('dialog', d => d.dismiss());
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.TVLAY, null, { timeout: 45000 });
  await dismissStart(pg);
  await pg.evaluate(() => document.body.classList.remove('simple'));
  await pg.waitForTimeout(800);
  const prevTicket = await pg.evaluate(() => { const s = window.__rt.settings || {}; return { side: !!s.side, ticketPos: s.ticketPos || null }; });
  await pg.evaluate(() => { if (window.__rt.closeTicket) window.__rt.closeTicket(); });
  await pg.waitForTimeout(200);

  ok(await pg.isVisible('#tradeBtn'), 'Trade button present');
  ok(await pg.isVisible('#cmpBtn'), 'Compare (+) button present');
  ok(await pg.isVisible('#layoutBtn'), 'Layout button present');
  ok(await pg.isVisible('#dwBtn'), 'Data Window rail button present');

  await pg.click('#dwBtn');
  await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => { const p = document.getElementById('rpData'); return p && !p.hidden; }), 'Data Window panel opens');
  await pg.screenshot({ path: `${SHOTS}/tv3-data-window.png` });

  // price-scale context menu: click near the right edge of the chart
  const chart = await pg.locator('#chart').boundingBox();
  await pg.mouse.click(chart.x + chart.width - 20, chart.y + chart.height * 0.4, { button: 'right' });
  await pg.waitForTimeout(250);
  const priceMenu = await pg.evaluate(() => {
    const m = document.getElementById('ctxmenu');
    return m && !m.hidden ? m.innerText : '';
  });
  ok(/Price scale|Logarithmic|Percent|Indexed/.test(priceMenu), 'price-scale menu: ' + priceMenu.replace(/\s+/g, ' ').slice(0, 120));
  await pg.screenshot({ path: `${SHOTS}/tv3-price-scale-menu.png` });
  await pg.keyboard.press('Escape');

  // time-scale menu: bottom of the chart
  await pg.mouse.click(chart.x + chart.width * 0.5, chart.y + chart.height - 12, { button: 'right' });
  await pg.waitForTimeout(250);
  const timeMenu = await pg.evaluate(() => {
    const m = document.getElementById('ctxmenu');
    return m && !m.hidden ? m.innerText : '';
  });
  ok(/Time scale|Go to date|Reset time/.test(timeMenu), 'time-scale menu: ' + timeMenu.replace(/\s+/g, ' ').slice(0, 120));
  await pg.screenshot({ path: `${SHOTS}/tv3-time-scale-menu.png` });
  await pg.keyboard.press('Escape');

  await pg.click('#layoutBtn');
  await pg.waitForSelector('#layoutMenu:not([hidden])');
  const layouts = await pg.evaluate(() => [...document.querySelectorAll('#layoutMenu [data-lo]')].map(b => b.dataset.lo));
  ok(['1','2h','2v','3','4','6','8'].every(k => layouts.includes(k)), 'layout menu has 1–8: ' + layouts.join(','));
  ok(await pg.evaluate(() => !!document.querySelector('#layoutMenu [data-sy="symbol"]') && !!document.querySelector('#layoutMenu [data-sy="crosshair"]')), 'layout menu has sync symbol/interval/crosshair/time');
  await pg.screenshot({ path: `${SHOTS}/tv3-layout-menu.png` });
  if (!LIVE) {
    await pg.click('#layoutMenu [data-lo="2h"]');
    await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => document.getElementById('chartgrid').dataset.lo === '2h'), '2-wide layout applied');
    await pg.screenshot({ path: `${SHOTS}/tv3-layout-2h.png` });
    await pg.click('#layoutBtn');
    await pg.waitForSelector('#layoutMenu:not([hidden])');
    await pg.click('#layoutMenu [data-lo="1"]');
    await pg.waitForTimeout(200);
  } else {
    await pg.keyboard.press('Escape');
  }

  await pg.click('#cmpBtn');
  await pg.waitForSelector('#cmpMenu:not([hidden])');
  ok(await pg.evaluate(() => !!document.getElementById('cmpQ')), 'compare menu has a symbol search');
  await pg.screenshot({ path: `${SHOTS}/tv3-compare-menu.png` });
  await pg.keyboard.press('Escape');

  // drawing flyouts: Gann & Fib, Patterns
  await pg.click('#tools .tg[data-g="fib"] .tg-chev');
  await pg.waitForTimeout(200);
  const fibTools = await pg.evaluate(() => [...document.querySelectorAll('#tools .tg[data-g="fib"] .fly [data-tool]')].map(b => b.dataset.tool));
  ok(['fib','fibext','fibfan','fibtz','fibcirc','gannbox','gannfan'].every(t => fibTools.includes(t)), 'fib/gann tools: ' + fibTools.join(','));
  await pg.screenshot({ path: `${SHOTS}/tv3-drawing-fib.png` });
  await pg.mouse.click(400, 80); // dismiss

  await pg.click('#tools .tg[data-g="patterns"] .tg-chev');
  await pg.waitForTimeout(200);
  const pat = await pg.evaluate(() => [...document.querySelectorAll('#tools .tg[data-g="patterns"] .fly [data-tool]')].map(b => b.dataset.tool));
  ok(['xabcd','hs','abcd'].every(t => pat.includes(t)), 'pattern tools: ' + pat.join(','));
  await pg.screenshot({ path: `${SHOTS}/tv3-drawing-patterns.png` });

  await pg.keyboard.press('Escape');
  await pg.evaluate(() => {
    if (window.TVUI && TVUI.closePanel) TVUI.closePanel();
    document.querySelectorAll('.tv-fly, #tools .fly').forEach(el => { el.style.display = 'none'; el.hidden = true; });
    document.querySelectorAll('#tools .tg.open').forEach(el => el.classList.remove('open'));
  });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: `${SHOTS}/tv3-desktop.png` });

  await pg.evaluate((prev) => {
    const s = window.__rt && window.__rt.settings; if (!s) return;
    s.side = prev.side; if (prev.ticketPos) s.ticketPos = prev.ticketPos;
    if (typeof window.__rt.saveSettings === 'function') window.__rt.saveSettings();
    if (typeof window.__rt.applyTicketChrome === 'function') window.__rt.applyTicketChrome();
  }, prevTicket);

  const js = errs.filter(e => !/favicon|service worker|Failed to load|ResizeObserver/i.test(e));
  ok(js.length === 0, 'desktop: zero JS errors' + (js.length ? ' :: ' + js.join(' | ') : ''));

  const phone = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const pp = await phone.newPage();
  const perrs = [];
  pp.on('pageerror', e => perrs.push(String(e.message || e)));
  pp.on('console', m => { if (m.type() === 'error') perrs.push(m.text()); });
  await pp.goto(URL, { waitUntil: 'domcontentloaded' });
  await pp.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await dismissStart(pp);
  await pp.waitForTimeout(600);
  await pp.screenshot({ path: `${SHOTS}/tv3-phone.png` });
  const pjs = perrs.filter(e => !/favicon|service worker|Failed to load|ResizeObserver/i.test(e));
  ok(pjs.length === 0, 'phone: zero JS errors' + (pjs.length ? ' :: ' + pjs.join(' | ') : ''));
  await phone.close();
  await desk.close();
  await b.close();
  console.log('TV3 E2E PASSED at', URL);
})().catch(e => { console.error(e); process.exit(1); });
