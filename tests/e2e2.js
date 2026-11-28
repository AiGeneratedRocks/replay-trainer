const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8777'); await pg.waitForFunction(() => window.__rt);
  await pg.selectOption('#market', 'futures'); await pg.selectOption('#inst', 'LIGHTCMDUSD');
  await pg.click('#start'); await pg.waitForFunction(() => window.__rt.S, null, { timeout: 60000 });
  await pg.check('#strict');
  console.log('strict: skip disabled =', await pg.isDisabled('[data-skip="5"]'), ', 5x disabled =', await pg.isDisabled('[data-sp="5"]'));
  await pg.uncheck('#strict');
  // SL/TP via browser: buy, set SL just below, skip until it fires
  await pg.click('#play'); await pg.waitForTimeout(2200); await pg.click('#play');
  const price = await pg.evaluate(() => __rt.S.forming.c);
  await pg.fill('#size', '2'); await pg.fill('#sl', String((price - 0.05).toFixed(3))); await pg.fill('#tp', String((price + 0.05).toFixed(3)));
  await pg.click('#buy'); await pg.click('[data-skip="15"]'); await pg.click('[data-skip="15"]'); await pg.click('[data-skip="15"]');
  const t = await pg.evaluate(() => __rt.account.trades.slice(-1)[0]);
  console.log('SL/TP trade:', JSON.stringify(t && { reason: t.reason, entry: t.entry, exit: t.exit, pnl: +t.pnl.toFixed(2), r: t.r && +t.r.toFixed(2) }), 'expected pnl sign ok:', t && ((t.reason === 'TP') === (t.pnl > 0)));
  // 1m/5m/15m: 15m candles count must equal played-bucket count (no future)
  await pg.click('[data-tf="900"]');
  // h-line
  await pg.click('#hline'); await pg.mouse.click(600, 300); console.log('hlines:', await pg.evaluate(() => JSON.parse(localStorage.getItem('rt.lines')).lines.length));
  await pg.click('#end'); await pg.waitForSelector('#modal:not([hidden])');
  console.log((await pg.textContent('#modalbody')).replace(/\s+/g, ' '));
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#csv', { force: true }).catch(() => {})]).catch(() => [null]);
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
