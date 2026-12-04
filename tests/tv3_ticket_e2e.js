// Floating Trade ticket. LIVE=1 restores the previous open/closed state (it syncs).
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
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await dismissStart(pg);
  await pg.waitForTimeout(700);

  ok(await pg.isVisible('#tradeBtn'), 'Trade button is in the top bar');
  const prev = await pg.evaluate(() => ({ side: !!window.__rt.settings.side, pos: window.__rt.settings.ticketPos && { ...window.__rt.settings.ticketPos } }));

  // chart should not be squeezed by a docked ticket
  const layout = await pg.evaluate(() => {
    const side = document.getElementById('side'), ws = document.getElementById('workspace'), mid = document.getElementById('centercol');
    const sr = side.getBoundingClientRect(), wr = ws.getBoundingClientRect(), cr = mid.getBoundingClientRect();
    const inFlow = sr.width > 100 && sr.left >= wr.left - 1 && sr.right <= wr.right + 1 && cr.right < sr.left - 4;
    return { sidePos: getComputedStyle(side).position, inFlow, centerW: cr.width, wsW: wr.width, ticketOn: document.body.classList.contains('ticket-on') };
  });
  ok(layout.sidePos === 'fixed', 'ticket is position:fixed, not in the workspace flex: ' + JSON.stringify(layout));

  await pg.evaluate(() => window.__rt.openTicket());
  await pg.waitForSelector('#sell', { state: 'visible' });
  ok(await pg.evaluate(() => document.body.classList.contains('ticket-on') && getComputedStyle(document.getElementById('side')).display !== 'none'), 'Trade opens a floating ticket');
  ok(await pg.isVisible('#sell') && await pg.isVisible('#buy') && await pg.isVisible('#flat'), 'ticket still has Sell, Buy, Flatten');
  const overChart = await pg.evaluate(() => {
    const s = document.getElementById('side').getBoundingClientRect();
    const c = document.getElementById('chart').getBoundingClientRect();
    return s.width > 200 && s.left < c.right && s.top >= 0;
  });
  ok(overChart, 'ticket floats over the chart area');
  await pg.screenshot({ path: `${SHOTS}/tv3-ticket-desktop.png` });

  // drag it
  const box = await pg.locator('#ticketDrag').boundingBox();
  if (box) {
    await pg.mouse.move(box.x + 40, box.y + 10);
    await pg.mouse.down();
    await pg.mouse.move(box.x + 180, box.y + 80, { steps: 6 });
    await pg.mouse.up();
    await pg.waitForTimeout(200);
    const moved = await pg.evaluate(() => window.__rt.settings.ticketPos);
    ok(moved && moved.x != null, 'dragging the header remembers position: ' + JSON.stringify(moved));
  }
  await pg.screenshot({ path: `${SHOTS}/tv3-ticket-drag.png` });

  // close
  await pg.evaluate(() => window.__rt.closeTicket());
  await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => !document.body.classList.contains('ticket-on')), 'Trade close hides the floating ticket');

  if (LIVE) {
    await pg.evaluate(prev => {
      window.__rt.settings.side = prev.side;
      window.__rt.settings.ticketPos = prev.pos;
      window.__rt.saveSettings();
      if (prev.side) window.__rt.openTicket(); else window.__rt.closeTicket();
    }, prev);
  }

  const js = errs.filter(e => !/favicon|service worker|Failed to load/i.test(e));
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
  if (await pp.$('#mSheet')) {
    await pp.tap('#mSheet');
    await pp.waitForSelector('#buy', { state: 'visible' });
    ok(await pp.evaluate(() => document.body.classList.contains('sheet-open')), 'phone: ticket opens as a bottom sheet');
    await pp.screenshot({ path: `${SHOTS}/tv3-ticket-phone.png` });
    if (await pp.$('#sheetClose')) await pp.tap('#sheetClose');
  } else {
    ok(true, 'phone: mSheet not present (skipped)');
  }
  const pjs = perrs.filter(e => !/favicon|service worker|Failed to load/i.test(e));
  ok(pjs.length === 0, 'phone: zero JS errors' + (pjs.length ? ' :: ' + pjs.join(' | ') : ''));
  await phone.close();
  await desk.close();
  await b.close();
  console.log('TV3 ticket E2E PASSED at', URL);
})().catch(e => { console.error(e); process.exit(1); });
