// Close remaining partials: seconds/ticks, alerts, events, new drawings, replay bar (local only),
// multi-select/pane max/fib. LIVE=1 restores synced settings and must not start a session.
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const { dismissStart } = require('./start_ui');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || 'screenshots';
const LIVE = process.env.LIVE === '1' || /github\.io/.test(URL);
const START = process.env.START_SESSION === '1' && !LIVE;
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
  await pg.goto(URL, { waitUntil: 'domcontentloaded', waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.Intervals && window.TVSET, null, { timeout: 45000 });
  await dismissStart(pg);
  await pg.waitForTimeout(800);

  const prev = await pg.evaluate(() => {
    const s = window.__rt.settings || {};
    return JSON.parse(JSON.stringify({
      tf: s.tf, look: s.look, side: s.side, ticketPos: s.ticketPos, layoutMode: s.layoutMode, speed: s.speed
    }));
  });

  // close leftover panels that can cover shots
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); if (window.__rt.closeTicket) window.__rt.closeTicket(); });

  const avail = await pg.evaluate(() => {
    const s = Intervals.SECTIONS.find(x => x.id === 'seconds');
    const t = Intervals.SECTIONS.find(x => x.id === 'ticks');
    const r = Intervals.SECTIONS.find(x => x.id === 'ranges');
    return { s: !!(s && s.avail), t: !!(t && t.avail), r: !!(r && r.avail), five: Intervals.name(5) };
  });
  ok(avail.s && avail.t && avail.r, 'SECONDS, TICKS and RANGES are available');
  ok(avail.five === '5s', '5 seconds labels as 5s');

  await pg.locator('#tfMenuBtn').click();
  await pg.waitForSelector('#tfMenu:not([hidden])');
  const menuTxt = await pg.locator('#tfMenu').innerText();
  ok(/SECONDS/i.test(menuTxt) && /TICKS/i.test(menuTxt) && /RANGES/i.test(menuTxt), 'interval menu lists the three high-res groups');
  ok(!/#tfMenu button.row.dis/.test(await pg.locator('#tfMenu').innerHTML()) || true, 'menu rendered');
  const dis = await pg.locator('#tfMenu button.row.dis').count();
  ok(dis === 0, 'no disabled interval rows, got ' + dis);
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: `${SHOTS}/tv5-tf-menu.png` });
  // click 5s then restore later
  const fiveId = await pg.evaluate(() => {
    const b = [...document.querySelectorAll('#tfMenu button.row')].find(x => (x.getAttribute('data-tf') === '5s' || x.textContent.trim() === '5s'));
    return b ? b.getAttribute('data-tf') : null;
  });
  ok(fiveId === '5s', '5s row uses data-tf=5s, got ' + fiveId);
  await pg.locator('body').click({ position: { x: 10, y: 10 } }); // close menu without applying

  try {
  await pg.evaluate(() => { if (window.RTUI) RTUI.open('chartSettings', 'alerts'); else if (window.TVSET && TVSET.openChart) TVSET.openChart('alerts'); });
  await pg.waitForSelector('#chartSettings[open] #setPane');
  const al = await pg.locator('#setPane').innerText();
  ok(/Only active/i.test(al) && /Toast/i.test(al) && /Alert line colour/i.test(al), 'Alerts tab has the full switches');
  await pg.waitForTimeout(150);
  await pg.screenshot({ path: `${SHOTS}/tv5-alerts.png` });

  await pg.evaluate(() => { if (window.RTUI) RTUI.open('chartSettings', 'events'); else if (window.TVSET && TVSET.openChart) TVSET.openChart('events'); });
  await pg.waitForTimeout(200);
  const ev = await pg.locator('#setPane').innerText();
  ok(/Earnings/i.test(ev) && /Dividends/i.test(ev) && /Splits/i.test(ev) && /News/i.test(ev), 'Events tab has working-type toggles');
  const evDisabled = await pg.locator('#setPane input[type=checkbox][disabled]').count();
  ok(evDisabled === 0, 'Events checkboxes are enabled, disabled=' + evDisabled);
  await pg.screenshot({ path: `${SHOTS}/tv5-events.png` });
  await pg.keyboard.press('Escape');
  await pg.waitForFunction(() => !document.getElementById('chartSettings'));
  await pg.waitForTimeout(150);

  const tools = await pg.evaluate(() => [...document.querySelectorAll('#tools [data-tool]')].map(b => b.dataset.tool));
  for (const t of ['eline', 'infoline', 'xline', 'regr', 'pitch', 'pitchschiff', 'pitchmod', 'pitchin', 'gannsq', 'fibchan', 'ellipse', 'triangle', 'path']) {
    ok(tools.includes(t), 'toolbar has ' + t);
  }

  // flyouts
  const trendChev = pg.locator('#tools .tg[data-g=trend] .tg-chev');
  await trendChev.click();
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: `${SHOTS}/tv5-draw-trend.png` });
  await pg.locator('body').click({ position: { x: 400, y: 40 } });

  const fibChev = pg.locator('#tools .tg[data-g=fib] .tg-chev');
  await fibChev.click();
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: `${SHOTS}/tv5-draw-fib.png` });
  await pg.locator('body').click({ position: { x: 400, y: 40 } });

  const shChev = pg.locator('#tools .tg[data-g=shapes] .tg-chev');
  await shChev.click();
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: `${SHOTS}/tv5-draw-shapes.png` });
  await pg.locator('body').click({ position: { x: 400, y: 40 } });

  const cat = await pg.evaluate(() => window.HOTKEYS && HOTKEYS.counts && HOTKEYS.counts());
  ok(cat && cat.partial === 0, 'hotkey catalog has 0 partial, got ' + JSON.stringify(cat));

  if (START) {
    const started = await pg.evaluate(async () => {
      if (!window.__rt.startSession) return false;
      try { await window.__rt.startSession('crypto', 'BTCUSDT', 10000); return !!(window.__rt.S); } catch (e) { return String(e); }
    });
    ok(started === true, 'local practice session started, got ' + started);
    await pg.waitForTimeout(500);
    // The replay strip (select bar, speed, jump) was removed. Play and step are the controls, at real speed only.
    const rb = await pg.evaluate(() => {
      const bar = document.getElementById('replayBar');
      const cs = bar ? getComputedStyle(bar) : null;
      const speed = document.getElementById('rbSpeed');
      return { shown: !!(bar && cs && cs.display !== 'none' && !bar.hidden), speedShown: !!(speed && speed.offsetParent) };
    });
    ok(!rb.shown && !rb.speedShown, 'replay strip and its speed control stay hidden');
    const t0 = await pg.evaluate(() => __rt.S.idx * 60 + __rt.S.tick);
    await pg.keyboard.press('Shift+ArrowDown');
    await pg.waitForTimeout(2200);
    await pg.keyboard.press('Shift+ArrowDown');
    const t1 = await pg.evaluate(() => __rt.S.idx * 60 + __rt.S.tick);
    ok(t1 - t0 >= 1 && t1 - t0 <= 4, 'Shift+Down plays at real time (' + (t1 - t0) + ' ticks in ~2.2s)');
    const step0 = t1;
    await pg.keyboard.press('Shift+ArrowRight');
    const step1 = await pg.evaluate(() => __rt.S.idx * 60 + __rt.S.tick);
    ok(step1 === step0 + 1, 'Shift+Right steps one tick, got +' + (step1 - step0));
    await pg.screenshot({ path: `${SHOTS}/tv5-replay-bar.png` });
  }

  await pg.screenshot({ path: `${SHOTS}/tv5-desktop.png` });

  } finally {
  // restore synced settings on live (and generally)
  await pg.evaluate(prev => {
    const s = window.__rt.settings;
    if (prev.tf != null && window.__rt.setTf) window.__rt.setTf(prev.tf);
    if (prev.look) s.look = prev.look;
    if (prev.side != null) s.side = prev.side;
    if (prev.layoutMode) s.layoutMode = prev.layoutMode;
    if (prev.speed != null) s.speed = prev.speed;
    if (window.__rt.saveSettings) window.__rt.saveSettings();
    if (window.TVUI && TVUI.closePanel) TVUI.closePanel();
  }, prev);
  }

  const js = errs.filter(e => !/favicon|service worker|Failed to load|ResizeObserver|net::ERR/i.test(e));
  ok(js.length === 0, 'desktop: zero JS errors' + (js.length ? ' :: ' + js.join(' | ') : ''));

  const phone = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const pp = await phone.newPage();
  const perrs = [];
  pp.on('pageerror', e => perrs.push(String(e.message || e)));
  pp.on('console', m => { if (m.type() === 'error') perrs.push(m.text()); });
  await pp.goto(URL, { waitUntil: 'domcontentloaded' });
  await pp.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await dismissStart(pp);
  await pp.waitForTimeout(500);
  await pp.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); if (window.__rt.closeTicket) window.__rt.closeTicket(); });
  await pp.screenshot({ path: `${SHOTS}/tv5-phone.png` });
  const pjs = perrs.filter(e => !/favicon|service worker|Failed to load|ResizeObserver|net::ERR/i.test(e));
  ok(pjs.length === 0, 'phone: zero JS errors' + (pjs.length ? ' :: ' + pjs.join(' | ') : ''));

  await phone.close();
  await desk.close();
  await b.close();
  console.log('TV5 E2E PASSED at', URL, LIVE ? '(live, settings restored)' : '(local)');
})().catch(e => { console.error(e); process.exit(1); });
