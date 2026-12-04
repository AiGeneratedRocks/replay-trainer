// Deterministic screenshots of the main screens (desktop 1440x900 + phone 412x915) for old-vs-new parity checks.
//   URL=http://localhost:18820 OUT=/tmp/parity/old node tests/parity_shots.js   then   python3 tests/parity_compare.py /tmp/parity/old /tmp/parity/new
// Cloud sync forced off; Math.random is seeded so the same session/date is picked each run.
const { chromium } = require('playwright'), fs = require('fs');
const URL = process.env.URL || 'http://localhost:8777', OUT = process.env.OUT || '/tmp/parity/shots';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
async function run(b, name, vp, mobile) {
  const ctx = await b.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'parity' };
    let s = 42; Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  pg.on('dialog', d => d.accept());
  const shot = async k => { await pg.waitForTimeout(500); await pg.screenshot({ path: `${OUT}/${name}-${k}.png` }); };
  const hide = sel => pg.evaluate(s => document.querySelectorAll(s).forEach(e => e.hidden = true), sel);
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.__rt.openStartModal, null, { timeout: 45000 });
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); window.__rt.openStartModal(); });
  await pg.click('#marketCards [data-m="crypto"]'); await pg.click('#instChips [data-s="BTCUSDT"]');
  await shot('01-start');
  await pg.click('#startGo');
  await pg.waitForFunction(() => window.__rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); });
  await shot('02-chart');
  await pg.evaluate(() => { __rt.marketOrder('long'); __rt.skip(30); __rt.flatten('flatten'); __rt.skip(5); __rt.marketOrder('short'); __rt.skip(20); __rt.flatten('flatten'); });
  await pg.evaluate(() => document.getElementById('tradeBtn').click()); await shot('03-ticket'); await pg.evaluate(() => document.getElementById('tradeBtn').click());
  await pg.evaluate(() => document.getElementById('setBtn').click()); await shot('04-settings'); await pg.keyboard.press('Escape');
  await pg.evaluate(() => document.querySelectorAll('.modal:not([hidden])').forEach(m => m.hidden = true));
  await pg.evaluate(() => document.getElementById('anaBtn').click()); await shot('05-analytics'); await pg.keyboard.press('Escape');
  await pg.evaluate(() => document.querySelectorAll('.modal:not([hidden])').forEach(m => m.hidden = true));
  await pg.evaluate(() => document.getElementById('fbBtn').click()); await shot('06-feedback'); await pg.keyboard.press('Escape');
  await pg.evaluate(() => document.querySelectorAll('.modal:not([hidden])').forEach(m => m.hidden = true));
  await pg.evaluate(() => document.getElementById('moreBtn').click()); await pg.waitForTimeout(300); await pg.evaluate(() => document.getElementById('endBtn').click()); await pg.waitForTimeout(800); await shot('07-summary');
  await ctx.close();
}
(async () => {
  const b = await chromium.launch();
  await run(b, 'desk', { width: 1440, height: 900 });
  await run(b, 'phone', { width: 412, height: 915 }, true);
  await b.close();
  console.log(errors.length ? 'JS ERRORS:\n' + errors.join('\n') : 'no JS errors'); process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error('PARITY FAIL', e); process.exit(1); });
