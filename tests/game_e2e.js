// Game menu, clean chart, HUD trade, and results screen. Desktop 1440x900. Sync off.
//   NODE_PATH=/workspace/pwtest/node_modules node tests/game_e2e.js
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || '/tmp/rt-e2e/shots';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'game-test' }; });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e)));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon|service worker|Failed to load/i.test(m.text())) errs.push(m.text()); });
  pg.on('dialog', d => d.accept());
  const shot = async (n) => { await pg.waitForTimeout(300); await pg.screenshot({ path: `${SHOTS}/game-${n}.png` }); };

  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await pg.waitForSelector('#gmPlay', { timeout: 15000 });
  ok(await pg.isVisible('#gmPlay'), 'title screen has Play');
  ok(/Build /.test(await pg.textContent('#rt-build')), 'build id is on the title screen');
  ok(await pg.isVisible('#gmTheme [data-gm-theme="light"]') && await pg.isVisible('#gmTheme [data-gm-theme="dark"]'), 'title has a Dark / Light toggle');
  ok(await pg.evaluate(() => !document.documentElement.classList.contains('light') && (window.__rt.themeName() === 'dark')), 'dark is the default theme');
  await pg.click('#gmTheme [data-gm-theme="light"]');
  ok(await pg.evaluate(() => document.documentElement.classList.contains('light') && window.__rt.themeName() === 'light'), 'light mode applies');
  await pg.reload({ waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt, null, { timeout: 45000 });
  await pg.waitForSelector('#gmPlay', { timeout: 15000 });
  ok(await pg.evaluate(() => document.documentElement.classList.contains('light') && window.__rt.themeName() === 'light' && (JSON.parse(localStorage.getItem('rt.settings') || '{}').theme === 'light')), 'light theme persists after reload');
  await pg.click('#gmTheme [data-gm-theme="dark"]');
  ok(await pg.evaluate(() => !document.documentElement.classList.contains('light')), 'can switch back to dark');
  await shot('01-title');

  await pg.click('#gmPlay');
  await pg.waitForSelector('#gmClass [data-m="crypto"]');
  await shot('02-class');
  await pg.click('#gmClass [data-m="crypto"]');
  await pg.waitForSelector('#gmMarket [data-s="BTCUSDT"]');
  await shot('03-market');
  await pg.click('#gmMarket [data-s="BTCUSDT"]');
  await pg.waitForSelector('#gmSession [data-sess="london"]');
  await shot('04-session');
  await pg.click('#gmSession [data-sess="london"]');
  await pg.waitForSelector('#gmMode [data-mode="free"]');
  ok(/Pick your game mode/.test(await pg.textContent('#startModal')), 'mode step is titled Pick your game mode');
  await shot('05-mode');
  await pg.click('#gmMode [data-mode="free"]');
  await pg.click('#startGo');
  await pg.waitForFunction(() => window.__rt && window.__rt.S && window.__rt.S.bars && window.__rt.S.bars.length && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  const first = await pg.evaluate(() => ({ id: window.__rt.S.id, sym: window.__rt.S.sym, label: window.__rt.S.label }));
  ok(first.sym === 'BTCUSDT' && first.label === 'London open', 'London session on BTC ' + first.label);

  const ind = await pg.evaluate(() => {
    const I = window.__rt.settings.ind;
    const legend = (document.getElementById('legend') || {}).textContent || '';
    return { pack: I.pack, ma: I.ma.some(m => m.on), rsi: !!I.rsi, macd: !!I.macd, bb: !!I.bb, keltner: !!I.keltner, stoch: !!I.stoch, ichi: !!I.ichi, watson: !!I.watson, legend: /EMA|RSI/.test(legend) };
  });
  ok(ind.pack === 'clean1' && !ind.ma && !ind.rsi && !ind.macd && !ind.bb && !ind.keltner && !ind.stoch && !ind.ichi && !ind.watson && !ind.legend, 'candles only, no indicator series');

  await pg.evaluate(() => { for (let i = 0; i < 5; i++) window.__rt.step(); });
  await pg.click('#buy');
  await pg.waitForFunction(() => window.__rt.account.pos && window.__rt.account.pos.side === 'long', null, { timeout: 10000 });
  await pg.evaluate(() => { for (let i = 0; i < 8; i++) window.__rt.step(); });
  await pg.click('#flat');
  await pg.waitForFunction(() => !window.__rt.account.pos && window.__rt.account.trades.length === 1, null, { timeout: 10000 });
  ok(true, 'HUD buy then close writes one trade');
  await shot('06-chart');

  await pg.click('#panelEnd');
  await pg.waitForSelector('#sumModal[open]', { timeout: 15000 });
  const results = await pg.textContent('#sumModal');
  ok(/RUN COMPLETE/.test(results) && /Win rate/.test(results) && /Trades/.test(results) && /Best streak/.test(results) && await pg.locator('#sumPnl').isVisible(), 'results show P&L, win rate, trades, best streak');
  await shot('07-results');

  await pg.click('#sumAgain');
  await pg.waitForFunction((id) => window.__rt.S && window.__rt.S.id !== id && window.__rt.S.sym === 'BTCUSDT' && document.getElementById('startModal').hidden, first.id, { timeout: 60000 });
  ok(true, 'play again starts a new day on the same market');

  await pg.click('#moreBtn');
  await pg.click('#newBtn');
  await pg.waitForSelector('#gmQuick', { timeout: 15000 });
  ok(/Quick play:/.test(await pg.textContent('#gmQuick')), 'quick play is offered');
  await pg.click('#gmPlay');
  await pg.waitForSelector('#gmBack');
  await pg.click('#gmClass [data-m="crypto"]');
  ok(/Crypto/.test(await pg.textContent('#gmCrumb')), 'breadcrumb names the class');
  await pg.click('#gmBack');
  ok(await pg.isVisible('#gmClass'), 'back returns to the class step');
  await pg.click('#gmBack');
  ok(await pg.isVisible('#gmPlay'), 'back returns to the title');

  await pg.click('#gmPlay');
  await pg.click('#gmClass [data-m="crypto"]');
  await pg.click('#gmMarket [data-s="BTCUSDT"]');
  await pg.click('#gmSession [data-sess="london"]');
  await pg.click('#gmMode [data-mode="challenge"]');
  const firms = await pg.locator('#gmFirms [data-preset]').count();
  ok(firms >= 5, 'challenge step lists firm presets (' + firms + ')');
  await pg.click('#gmFirms [data-preset="tradeify50k"]');
  await pg.click('#startGo');
  const started = await pg.waitForFunction(() => {
    const err = document.getElementById('startError');
    if (err && err.textContent) return 'err:' + err.textContent;
    const S = window.__rt && window.__rt.S;
    const c = window.__rt && window.__rt.settings && window.__rt.settings.chal;
    if (S && c && c.status === 'active' && document.getElementById('startModal').hidden) return 'ok';
    return false;
  }, null, { timeout: 120000 });
  ok(await started.jsonValue() === 'ok', 'challenge start: ' + await started.jsonValue());
  ok(await pg.evaluate(() => window.__rt.account.balance === 50000), 'challenge starts at the preset size');

  ok(errs.length === 0, 'no JS errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log('ALL GAME E2E PASSED');
})().catch(e => { console.error('GAME E2E FAIL', e.stack || e.message); process.exit(1); });
