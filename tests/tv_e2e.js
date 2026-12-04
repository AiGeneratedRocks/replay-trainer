// TradingView-parity chrome and behaviour. Server or live URL via URL=.
//   NODE_PATH=/workspace/pwtest/node_modules node tests/tv_e2e.js
// Set START_SESSION=1 to start a practice session (local only — do not use on the live
// site, or it will sync into the shared cloud profile).
const { chromium } = require('playwright'), assert = require('assert');
const fs = require('fs');
const { dismissStart, ensureStart } = require('./start_ui');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || 'screenshots';
const START = process.env.START_SESSION === '1';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const errsOf = pg => { const errs = []; pg.on('pageerror', e => errs.push(String(e.message || e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); pg.on('dialog', d => d.accept()); return errs; };

  // -------- desktop 1440x900 --------
  const desk = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await desk.newPage();
  const errs = errsOf(pg);
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await dismissStart(pg);
  await pg.waitForTimeout(1200);

  const chrome = await pg.evaluate(() => {
    const vis = id => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const tools = [...document.querySelectorAll('#tools [data-tool]')].map(b => b.dataset.tool);
    return {
      sym: vis('instBtn'), tfs: vis('tfs'), ctypeBtn: vis('ctypeBtn'), indBtn: vis('indBtn'), tplBtn: vis('tplBtn'),
      rrail: vis('rrail'), rpanel: document.body.classList.contains('rp-on') && vis('rpanel'),
      bottombar: vis('bottombar'), bbLog: vis('bbLog'), bbPct: vis('bbPct'), bbAuto: vis('bbAuto'),
      tools, hasTrend: tools.includes('trend'), hasRay: tools.includes('ray'), hasHline: tools.includes('hline'),
      hasFib: tools.includes('fib'), hasPos: tools.includes('pos'), hasMagnet: !!document.getElementById('magnetBtn'),
      wlSearch: !!document.getElementById('wlSearch'), ranges: [...document.querySelectorAll('#bbRange button')].map(b => b.dataset.r),
    };
  });
  ok(chrome.sym && chrome.tfs && chrome.ctypeBtn && chrome.indBtn && chrome.tplBtn, 'top bar: symbol, TFs, chart type, indicators, templates');
  ok(chrome.rrail && chrome.rpanel && chrome.wlSearch, 'right rail + watchlist panel open');
  ok(chrome.bottombar && chrome.bbLog && chrome.bbPct && chrome.bbAuto, 'bottom bar with log / % / auto');
  ok(chrome.hasTrend && chrome.hasRay && chrome.hasHline && chrome.hasFib && chrome.hasPos && chrome.hasMagnet, 'left toolbar has TV drawing tools + magnet');
  ok(chrome.ranges.join(',') === '1D,5D,1M,3M,6M,YTD,1Y,5Y,All', 'date range buttons ' + chrome.ranges.join(','));

  // symbol search lists all assets from the symbol button (the wide layout has no search field in the bar)
  await pg.click('#instBtn');
  await pg.waitForSelector('#instQ', { timeout: 8000 });
  await pg.fill('#instQ', 'btc');
  const sug = await pg.evaluate(() => [...document.querySelectorAll('#pop .irow')].map(b => b.dataset.s));
  ok(sug.some(s => /BTC/i.test(s)), 'symbol search finds BTC among all assets: ' + sug.slice(0, 6).join(','));
  await pg.keyboard.press('Escape');

  await pg.click('#tplBtn');
  await pg.waitForSelector('#tplMenu:not([hidden]) button');
  const tpls = await pg.evaluate(() => [...document.querySelectorAll('#tplMenu button[data-id]')].map(b => b.dataset.id));
  ok(tpls.includes('bnc-regime') && tpls.includes('bnc-ema') && tpls.includes('naked-all'), 'BNC templates listed: ' + tpls.join(','));
  await pg.keyboard.press('Escape');

  await pg.click('#ctypeBtn');
  await pg.waitForSelector('#ctypeMenu:not([hidden]) button');
  const types = await pg.evaluate(() => [...document.querySelectorAll('#ctypeMenu button')].map(b => b.dataset.id));
  ok(types.includes('candles') && types.includes('ha') && types.includes('line'), 'chart types include candles, Heikin Ashi, line');
  await pg.keyboard.press('Escape');

  await pg.click('#indBtn');
  await pg.waitForSelector('#indDialog.on');
  ok(await pg.isVisible('#indSearch'), 'indicators dialog has search');
  await pg.keyboard.press('Escape');

  // watchlist search
  await pg.fill('#wlSearch', 'XAU');
  await pg.waitForSelector('#symSuggest button', { timeout: 8000 });
  const wl = await pg.evaluate(() => [...document.querySelectorAll('#symSuggest button')].map(b => b.dataset.s));
  ok(wl.some(s => /XAU/i.test(s)), 'watchlist search finds metals across all assets');
  await pg.keyboard.press('Escape');

  if (START) {
    await ensureStart(pg);
    await pg.waitForSelector('#startModal:not([hidden])');
    await pg.click('#marketCards [data-m="futures"]');
    await pg.click('#instChips [data-s="ES=F"]');
    await pg.click('#startGo');
    await pg.waitForFunction(() => window.__rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
    await pg.waitForTimeout(800);
    // Alt+H places a horizontal line after a click
    await pg.keyboard.press('Alt+KeyH');
    const chart = await (await pg.$('#chart')).boundingBox();
    await pg.mouse.click(chart.x + 420, chart.y + 200);
    const hCount = await pg.evaluate(() => (__rt.draw && __rt.draw.h || []).length);
    ok(hCount >= 1, 'Alt+H + click drew a horizontal line (' + hCount + ')');
    await pg.screenshot({ path: `${SHOTS}/tv-desktop.png` });
  } else {
    await pg.screenshot({ path: `${SHOTS}/tv-live-desktop.png` });
  }

  const jsErrs = errs.filter(e => !/favicon|service worker|Failed to load/i.test(e));
  ok(jsErrs.length === 0, 'desktop: zero JS errors' + (jsErrs.length ? ' :: ' + jsErrs.join(' | ') : ''));
  await desk.close();

  // -------- phone 412x915 --------
  const phone = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const pp = await phone.newPage();
  const perrs = errsOf(pp);
  await pp.goto(URL, { waitUntil: 'domcontentloaded' });
  await pp.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await dismissStart(pp);
  await pp.waitForTimeout(1000);
  // phone: watchlist is a sheet, tools hide unless mToolBtn
  const mobile = await pp.evaluate(() => {
    document.body.classList.add('mobile');
    const vis = id => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    return { indBtn: vis('indBtn'), tplBtn: vis('tplBtn'), tfs: vis('tfs'), mTool: vis('mToolBtn') || !!document.getElementById('mToolBtn'), bottom: vis('bottombar'), wlBtn: vis('wlRailBtn') };
  });
  ok(mobile.indBtn && mobile.tfs, 'phone: indicators and timeframes stay reachable');
  ok(mobile.bottom, 'phone: bottom range bar present');
  if (await pp.$('#wlRailBtn')) { await pp.click('#wlRailBtn'); await pp.waitForTimeout(400); }
  await pp.screenshot({ path: `${SHOTS}/${START ? 'tv-phone.png' : 'tv-live-phone.png'}` });
  const pjs = perrs.filter(e => !/favicon|service worker|Failed to load/i.test(e));
  ok(pjs.length === 0, 'phone: zero JS errors' + (pjs.length ? ' :: ' + pjs.join(' | ') : ''));
  await phone.close();
  await b.close();
  console.log('ALL TV E2E PASSED at', URL);
})().catch(e => { console.error(e); process.exit(1); });
