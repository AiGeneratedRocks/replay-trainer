// Headless browser test. Run: NODE_PATH=/path/to/node_modules node tests/e2e.js   (server must be running on :8777)
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8777';
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt);
  const out = {};
  for (const [market, sym] of [['crypto', 'BTCUSDT'], ['forex', 'EURUSD'], ['futures', 'ES=F'], ['futures', 'USA500IDXUSD']]) {
    await pg.selectOption('#market', market); await pg.selectOption('#inst', sym);
    await pg.click('#start'); await pg.waitForFunction(() => document.getElementById('start').textContent.startsWith('Start') && window.__rt.S, null, { timeout: 60000 });
    const info = await pg.evaluate(() => ({ s: document.getElementById('sessinfo').textContent, hist: __rt.S.hist.length, bars: __rt.S.bars.length }));
    // real-time check: 1x for ~6s => ~6 ticks
    await pg.click('#play'); const t0 = await pg.evaluate(() => __rt.S.idx * 60 + __rt.S.tick);
    await pg.waitForTimeout(6200); await pg.click('#play');
    const t1 = await pg.evaluate(() => __rt.S.idx * 60 + __rt.S.tick);
    // trade: buy 1 with SL/TP, skip +5m, flatten
    const p0 = await pg.evaluate(() => __rt.S.forming ? __rt.S.forming.c : null);
    await pg.fill('#size', '1'); await pg.click('#buy');
    await pg.click('[data-skip="5"]'); await pg.click('#flat');
    const r = await pg.evaluate(() => { const t = __rt.account.trades.slice(-1)[0]; return t && { side: t.side, entry: t.entry, exit: t.exit, pnl: t.pnl, reason: t.reason }; });
    out[sym] = { info, ticksIn6s: t1 - t0, played: t1, trade: r, clock: await pg.textContent('#clock') };
    console.log(sym, JSON.stringify(out[sym]));
    if (sym === 'ES=F') { await pg.click('[data-tf="300"]'); await pg.click('#play'); await pg.waitForTimeout(1500); await pg.screenshot({ path: process.env.SHOT || 'screenshot.png' }); await pg.click('#play'); }
  }
  // persistence: reload keeps balance + trades
  const before = await pg.evaluate(() => [__rt.account.trades.length, __rt.account.balance]);
  await pg.reload(); await pg.waitForFunction(() => window.__rt && window.__rt.S);
  const after = await pg.evaluate(() => [__rt.account.trades.length, __rt.account.balance, __rt.S.idx]);
  console.log('persist', JSON.stringify({ before, after }));
  console.log('js errors:', JSON.stringify(errs));
  await b.close();
})();
