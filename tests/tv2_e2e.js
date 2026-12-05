// TV 1:1 follow-up: timeframe menu, then settings dialogs, then drawing flyouts.
//   NODE_PATH=/workspace/pwtest/node_modules URL=... SHOTS=screenshots node tests/tv2_e2e.js
// LIVE=1 is read-only (do not star, add, or change settings — that would sync to the shared profile).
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
  pg.on('dialog', d => d.accept());
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.Intervals, null, { timeout: 45000 });
  await dismissStart(pg);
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
  const hiRes = menu.rows.filter(r => /tick|s$|R$/i.test(r.t));
  ok(hiRes.length >= 4 && hiRes.every(r => !r.dis), 'ticks / seconds / ranges are listed and selectable: ' + hiRes.map(r => r.t).slice(0, 6).join(','));
  ok(menu.add, 'Add custom interval is in the menu');
  await pg.screenshot({ path: `${SHOTS}/tv2-tf-menu.png` });

  // collapse MINUTES
  await pg.click('#tfMenu .sec-h[data-sec="minutes"]');
  const collapsed = await pg.evaluate(() => !document.querySelector('#tfMenu .row .grow') ||
    ![...document.querySelectorAll('#tfMenu .row .grow')].some(e => e.textContent.trim() === '1m'));
  ok(collapsed, 'MINUTES section collapses');
  await pg.click('#tfMenu .sec-h[data-sec="minutes"]'); // reopen

  if (!LIVE) {
    // a bare number is minutes; Add applies it and stars it
    await pg.fill('#tfAddN', '81');
    await pg.click('#tfAddGo');
    await pg.waitForTimeout(400);
    const after = await pg.evaluate(() => ({ tf: window.__rt.settings.tf, fav: window.__rt.settings.tfFav, lbl: document.getElementById('tfMenuLbl').textContent }));
    ok(after.tf === 4860 && after.lbl === '81m', 'Add custom 81m applies and labels the button: ' + JSON.stringify(after));
    ok((after.fav || []).includes(4860), '81m is starred into the top-bar favourites');
    ok(await pg.$('#tfs [data-tf="4860"]'), '81m favourite button is on the top bar');
  }

  await pg.keyboard.press('Escape');

  // ---- chart settings ----
  await pg.click('#setBtn');
  await pg.waitForSelector('#chartSettings[open] #chartSet');
  const tabs = await pg.evaluate(() => [...document.querySelectorAll('#setTabs [data-tab]')].map(b => b.textContent.trim()));
  ok(tabs.join('|').includes('Symbol') && tabs.includes('Status line') && tabs.includes('Scales and lines') && tabs.includes('Canvas') && tabs.includes('Trading') && tabs.includes('Alerts') && tabs.includes('Events'),
    'chart settings tabs: ' + tabs.join(' | '));
  ok(await pg.evaluate(() => !!document.getElementById('lkUp') && !!document.getElementById('lkUpWick') && !!document.getElementById('lkPrev')), 'Symbol tab has body/wick colours and previous-close toggle');
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: `${SHOTS}/tv2-chart-settings.png` });
  await pg.click('#setTabs [data-tab="canvas"]');
  await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => !!document.getElementById('cvBg') && !!document.getElementById('cvXh')), 'Canvas tab has background and crosshair');
  await pg.click('#chartSetDone');

  // ---- indicator settings (RSI) ----
  const openedInd = await pg.evaluate(() => { if (window.TVSET) { TVSET.openIndicator('rsi', 'inputs'); return true; } return false; });
  ok(openedInd, 'opened RSI settings');
  await pg.waitForSelector('#indicatorSettings[open] #indSet');
  const itabs = await pg.evaluate(() => [...document.querySelectorAll('#indSet [data-itab]')].map(b => b.textContent.trim()));
  ok(itabs.join(' ').toLowerCase().includes('inputs') && itabs.join(' ').toLowerCase().includes('style') && itabs.join(' ').toLowerCase().includes('visibility'),
    'indicator tabs: ' + itabs.join(' | '));
  if (!LIVE) {
    const before = await pg.locator('#lvlList [data-lvl]').count();
    await pg.click('#lvlAdd');
    await pg.waitForTimeout(200);
    const after = await pg.locator('#lvlList [data-lvl]').count();
    ok(after === before + 1, 'RSI can add a level (' + before + ' -> ' + after + ')');
  }
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: `${SHOTS}/tv2-indicator-settings.png` });
  await pg.click('#indDone');
  await pg.waitForFunction(() => !document.getElementById('indicatorSettings'));

  // ---- drawing flyout + settings ----
  const chev = pg.locator('#tools .tg[data-g="trend"] .tg-chev');
  await chev.click();
  await pg.waitForSelector('#tools .tg[data-g="trend"].open .fly');
  ok(await pg.evaluate(() => [...document.querySelectorAll('#tools .tg[data-g="trend"] .fly [data-tool]')].map(b => b.dataset.tool).join(',')),
    'trend flyout lists ' + await pg.evaluate(() => [...document.querySelectorAll('#tools .tg[data-g="trend"] .fly [data-tool]')].map(b => b.dataset.tool).join(',')));
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: `${SHOTS}/tv2-drawing-flyout.png` });
  await pg.click('#tools .tg[data-g="trend"] .fly [data-tool="hline"]');
  // draw a line if a session is running (local mid-replay may already have one); otherwise open settings on a synthetic object
  const drew = await pg.evaluate(() => {
    if (!window.__rt || !window.__rt.draw || !window.TVSET) return null;
    const d = window.__rt.draw;
    if (!d.h) d.h = [];
    const added = !d.h.length;
    if (added) d.h.push({ t1: 0, p1: 1, color: '#4c8dff', width: 1, style: 0, _tmp: 1 });
    TVSET.openDrawing('h', 0, 'style');
    return { added };
  });
  if (drew) {
    await pg.waitForSelector('#drawingSettings[open] #drawSet');
    const dtabs = await pg.evaluate(() => [...document.querySelectorAll('#drawSet [data-dtab]')].map(b => b.textContent.trim()));
    const dnames = dtabs.join(' ');
    ok(dnames.includes('Style') && dnames.includes('Text') && dnames.includes('Coordinates') && dnames.includes('Visibility'),
      'drawing settings tabs: ' + dtabs.join(' | '));
    await pg.click('#drawSet [data-dtab="coords"]');
    await pg.fill('#dP1', '1.5'); await pg.locator('#dP1').press('Enter');
    ok(await pg.evaluate(() => window.__rt.draw.h[0].p1 === 1.5), 'drawing coordinate edit updates the line price');
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: `${SHOTS}/tv2-drawing-settings.png` });
    await pg.click('#drawDone');
    await pg.waitForFunction(() => !document.getElementById('drawingSettings'));
    if (drew.added) await pg.evaluate(() => {
      const d = window.__rt && window.__rt.draw;
      if (!d || !d.h) return;
      const i = d.h.findIndex(o => o && o._tmp);
      if (i >= 0) d.h.splice(i, 1);
    });
  } else ok(false, 'could not open drawing settings');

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
  await dismissStart(pp);
  await pp.waitForTimeout(600);
  if (await pp.$('#tfMenuBtn')) {
    await pp.tap('#tfMenuBtn');
    await pp.waitForTimeout(400);
    await pp.screenshot({ path: `${SHOTS}/tv2-tf-menu-phone.png` });
    ok(await pp.evaluate(() => { const m = document.getElementById('tfMenu'); return m && !m.hidden; }), 'phone: interval menu opens as a sheet');
  }
  await pp.evaluate(() => { const m = document.getElementById('tfMenu'); if (m) m.hidden = true; const I = window.__rt.settings.ind; I.ma[0].on = true; window.__rt.saveSettings(); if (window.TVUI && TVUI.renderObjects) TVUI.renderObjects(); if (window.TVUI && TVUI.openPanel) TVUI.openPanel('objects'); });
  await pp.waitForSelector('#objTree [data-set-ind="ma0"]');
  await pp.locator('#objTree [data-set-ind="ma0"]').click();
  await pp.waitForSelector('#indicatorSettings[open]', { timeout: 15000 });
  const box = await pp.locator('#indicatorSettings').boundingBox();
  const vp = pp.viewportSize();
  ok(!!box && !!vp && box.width > 200 && box.height > 120 && box.x >= -1 && box.y >= -1 && box.x + box.width <= vp.width + 2 && box.y + box.height <= vp.height + 2,
    'phone: indicator dialog from the object tree is fully on screen ' + JSON.stringify(box));
  await pp.screenshot({ path: `${SHOTS}/tv2-indicator-phone.png` });
  await pp.keyboard.press('Escape');
  await pp.waitForFunction(() => !document.getElementById('indicatorSettings'));
  const pjs = perrs.filter(e => !/favicon|service worker|Failed to load/i.test(e));
  ok(pjs.length === 0, 'phone: zero JS errors' + (pjs.length ? ' :: ' + pjs.join(' | ') : ''));
  await phone.close();
  await desk.close();
  await b.close();
  console.log('TV2 E2E (timeframes) PASSED at', URL);
})().catch(e => { console.error(e); process.exit(1); });
