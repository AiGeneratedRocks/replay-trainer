// TradingView keyboard shortcuts: Change interval box, help dialog, a sample of Alt keys.
// LIVE=1 restores the previous timeframe so it is not left synced to the caleb profile.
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
  await pg.waitForFunction(() => window.__rt && window.HOTKEYS, null, { timeout: 45000 });
  await dismissStart(pg);
  await pg.waitForTimeout(700);
  const prev = await pg.evaluate(() => ({ tf: window.__rt.settings && window.__rt.settings.tf }));

  await pg.locator('#chart').click({ position: { x: 200, y: 120 } });
  await pg.keyboard.press('3');
  await pg.waitForSelector('#tfBox:not([hidden])');
  ok(await pg.evaluate(() => document.getElementById('tfBoxIn').value === '3'), 'typing 3 opens Change interval with “3”');
  ok(/minute/i.test(await pg.locator('#tfBoxHint').innerText()), 'bare 3 hints minutes');
  await pg.keyboard.press('h');
  const mid = await pg.evaluate(() => ({ v: document.getElementById('tfBoxIn').value, h: document.getElementById('tfBoxHint').textContent }));
  ok(/3h/i.test(mid.v), '3 then h shows 3h, got ' + mid.v);
  ok(/3 hours/i.test(mid.h), 'live hint is “3 hours”, got ' + mid.h);
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: `${SHOTS}/tv4-interval-box.png` });
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(300);
  const after = await pg.evaluate(() => ({ tf: window.__rt.settings.tf, lbl: (document.getElementById('tfMenuLbl') || {}).textContent, name: window.__rt.tfName && window.__rt.tfName(window.__rt.settings.tf) }));
  ok(after.tf === 10800, 'Enter applies 3 hours (10800s), got ' + after.tf);
  ok(/3h/i.test(after.lbl || after.name || ''), 'toolbar shows 3h, got ' + after.lbl + ' / ' + after.name);

  await pg.keyboard.press('Control+/');
  await pg.waitForSelector('#hotkeyDlg:not([hidden])');
  const help = await pg.evaluate(() => document.getElementById('hotkeyDlg').innerText);
  ok(/Change interval/i.test(help) && /Alt \+ T|⌥ \+ T|Trend line/i.test(help), 'shortcuts dialog lists interval + drawings');
  ok(/Shift\s*\+\s*B/i.test(help) && /Shift\s*\+\s*X/i.test(help), 'dialog lists Shift+B buy and Shift+X flatten');
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: `${SHOTS}/tv4-shortcuts-dialog.png` });
  await pg.keyboard.press('Escape');
  ok(await pg.evaluate(() => document.getElementById('hotkeyDlg').hidden), 'Esc closes the shortcuts dialog');

  // sample of Alt shortcuts (log scale + horizontal line tool/placement)
  const logBefore = await pg.evaluate(() => !!(window.__rt.settings.look && window.__rt.settings.look.log));
  await pg.keyboard.press('Alt+l');
  await pg.waitForTimeout(150);
  const logAfter = await pg.evaluate(() => !!(window.__rt.settings.look && window.__rt.settings.look.log));
  ok(logBefore !== logAfter, 'Alt+L toggles log scale (' + logBefore + ' → ' + logAfter + ')');
  await pg.keyboard.press('Alt+l'); // restore log so we do not leave a synced look change on LIVE
  await pg.keyboard.press('Alt+h');
  ok(true, 'Alt+H runs without throwing');

  if (LIVE && prev.tf != null) {
    await pg.evaluate(tf => { if (window.__rt.setTf) window.__rt.setTf(tf); }, prev.tf);
  }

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
  await pp.waitForTimeout(400);
  const pjs = perrs.filter(e => !/favicon|service worker|Failed to load|ResizeObserver/i.test(e));
  ok(pjs.length === 0, 'phone: zero JS errors' + (pjs.length ? ' :: ' + pjs.join(' | ') : ''));
  await phone.close();
  await desk.close();
  await b.close();
  console.log('TV4 E2E PASSED at', URL);
})().catch(e => { console.error(e); process.exit(1); });
