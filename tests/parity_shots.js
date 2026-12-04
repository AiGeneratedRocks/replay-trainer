// Deterministic screenshots of the main screens (desktop 1440x900 + phone 412x915) for old-vs-new parity checks.
//   URL=http://localhost:18820 OUT=/tmp/parity/old node tests/parity_shots.js   then   python3 tests/parity_compare.py /tmp/parity/old /tmp/parity/new
// Cloud sync forced off. Math.random is seeded, then re-seeded just before Start so
// module-load draws (React) cannot change which day the session picks.
const { chromium } = require('playwright'), fs = require('fs');
const URL = process.env.URL || 'http://localhost:8777', OUT = process.env.OUT || '/tmp/parity/shots';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
async function run(b, name, vp, mobile) {
  const ctx = await b.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'parity' };
    let s = 42; Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    window.__seed = n => { s = n };
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  pg.on('dialog', d => d.accept());
  const shot = async (k, prep) => { await pg.waitForTimeout(500); if (prep) await prep(); await pg.screenshot({ path: `${OUT}/${name}-${k}.png` }); };
  const hide = sel => pg.evaluate(s => document.querySelectorAll(s).forEach(e => e.hidden = true), sel);
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.__rt.openStartModal, null, { timeout: 45000 });
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); window.__rt.openStartModal(); });
  await pg.waitForSelector('#marketCards [data-m="crypto"]', { timeout: 15000 });
  // DOM click, not a touch tap: a phone tap drops a text callout and sometimes scrolls the sheet.
  await pg.evaluate(() => document.querySelector('#marketCards [data-m="crypto"]').click());
  await pg.evaluate(() => document.querySelector('#instChips [data-s="BTCUSDT"]').click());
  // A phone tap during the modal's open animation sometimes scrolls the sheet. Pin it so the shot is the top of the form.
  await shot('01-start', () => pg.evaluate(() => { const b = document.getElementById('startBody'); if (b) b.scrollTop = 0; }));
  // Old pages have no RTUI. The new loader's ready flag means React's module-load draws are finished.
  await pg.waitForFunction(() => !window.RTUI || window.RTUI.ready, null, { timeout: 30000 });
  await pg.evaluate(() => window.__seed(42));
  await pg.click('#startGo');
  await pg.waitForFunction(() => window.__rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); });
  // The Start button sits on the left of the phone dialog. A click there leaves the pointer over the sell side of the ticket, so the quote tag flips. Park it on the buy side, where the old dialog's button was.
  if (mobile) await pg.mouse.move(vp.width - 50, vp.height - 36);
  await shot('02-chart');
  await pg.evaluate(() => { __rt.marketOrder('long'); __rt.skip(30); __rt.flatten('flatten'); __rt.skip(5); __rt.marketOrder('short'); __rt.skip(20); __rt.flatten('flatten'); });
  await pg.evaluate(() => document.getElementById('tradeBtn').click());
  await pg.waitForSelector('#buy', { state: 'visible', timeout: 15000 });
  await pg.waitForFunction(() => window.__rtTicketHydrated === true, null, { timeout: 20000 });
  await shot('03-ticket'); await pg.evaluate(() => document.getElementById('tradeBtn').click());
  await pg.evaluate(() => document.getElementById('setBtn').click());
  await pg.waitForSelector('#chartSettings[open]', { timeout: 15000 });
  await shot('04-settings');
  await pg.keyboard.press('Escape');
  await pg.waitForFunction(() => !document.getElementById('chartSettings'), null, { timeout: 5000 });
  // Indicator settings exist only on the React build. The old tree has no matching shot.
  const reactUi = await pg.evaluate(() => !!(window.RTUI && window.RTUI.ready));
  if (reactUi) {
    await pg.evaluate(() => { if (window.TVUI && TVUI.openPanel) TVUI.openPanel('objects'); });
    await pg.waitForSelector('#objTree [data-set-ind="ma0"]', { timeout: 5000 });
    await pg.evaluate(() => { const b = document.querySelector('#objTree [data-set-ind="ma0"]'); if (b) b.click(); });
    await pg.waitForSelector('#indicatorSettings[open]', { timeout: 15000 });
    await shot('04b-indicator');
    await pg.keyboard.press('Escape');
    await pg.waitForFunction(() => !document.getElementById('indicatorSettings'), null, { timeout: 5000 });
    await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); });
  }
  await pg.evaluate(() => document.querySelectorAll('.modal:not([hidden])').forEach(m => m.hidden = true));
  await pg.evaluate(() => document.getElementById('anaBtn').click());
  await pg.waitForSelector('#anaModal[open]', { timeout: 15000 }); await shot('05-analytics');
  await pg.evaluate(() => { const t = window.__rt.account.trades[window.__rt.account.trades.length - 1]; if (t) window.__rt.openTrade(t); });
  await pg.waitForSelector('#tradeModal[open]', { timeout: 15000 }); await shot('05b-trade');
  await pg.keyboard.press('Escape');
  await pg.waitForSelector('#anaModal[open]', { timeout: 15000 });
  await pg.keyboard.press('Escape');
  await pg.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 5000 });
  await pg.evaluate(() => document.querySelectorAll('.modal:not([hidden])').forEach(m => m.hidden = true));
  await pg.evaluate(() => document.getElementById('fbBtn').click());
  await pg.waitForSelector('#fbMsg', { timeout: 15000 });
  await shot('06-feedback');
  await pg.keyboard.press('Escape');
  await pg.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 5000 });
  await pg.evaluate(() => document.querySelectorAll('.modal:not([hidden])').forEach(m => m.hidden = true));
  await pg.evaluate(() => document.getElementById('moreBtn').click()); await pg.waitForTimeout(300); await pg.evaluate(() => document.getElementById('endBtn').click());
  await pg.waitForSelector('#sumModal[open]', { timeout: 15000 }); await shot('07-summary');
  await ctx.close();
}
(async () => {
  const b = await chromium.launch();
  await run(b, 'desk', { width: 1440, height: 900 });
  await run(b, 'phone', { width: 412, height: 915 }, true);
  await b.close();
  console.log(errors.length ? 'JS ERRORS:\n' + errors.join('\n') : 'no JS errors'); process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error('PARITY FAIL', e); process.exit(1); });
