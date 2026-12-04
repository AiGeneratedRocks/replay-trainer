// Headless browser test + screenshots. Server must be running.
//   NODE_PATH=/path/to/node_modules node tests/e2e.js      (URL=... SHOTS=dir optional)
const { chromium } = require('playwright'), assert = require('assert');
const { ensureStart } = require('./start_ui');
const URL = process.env.URL || 'http://localhost:8777', SHOTS = process.env.SHOTS || 'screenshots';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };

async function pickTool(pg, name) {
  const nodes = pg.locator(`#tools [data-tool="${name}"]`);
  const n = await nodes.count();
  for (let i = 0; i < n; i++) {
    const el = nodes.nth(i);
    if (await el.isVisible()) { await el.click(); return; }
  }
  const chev = pg.locator(`#tools .tg:has([data-tool="${name}"]) .tg-chev`).first();
  await chev.click();
  await pg.locator(`#tools .tg.open .fly [data-tool="${name}"]`).click();
}

(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1470, height: 956 } }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text())); pg.on('dialog', d => d.accept());
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt);

  // 1. start modal
  await ensureStart(pg);
  await pg.waitForSelector('#startModal:not([hidden])'); await pg.waitForTimeout(600); await pg.screenshot({ path: `${SHOTS}/${process.env.PREFIX || ""}01-start-modal.png` });
  await pg.click('#marketCards [data-m="futures"]'); await pg.click('#instChips [data-s="ES=F"]'); await pg.click('#startGo');
  await pg.waitForFunction(() => window.__rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  const info = await pg.evaluate(() => ({ sym: __rt.S.sym, hist: __rt.S.hist.length, bars: __rt.S.bars.length }));
  ok(info.sym === 'ES=F' && info.hist > 300, `session started ${JSON.stringify(info)}`);
  ok(await pg.evaluate(() => {
    const box = document.querySelector('.clockbox');
    const bb = (document.getElementById('bbClock') || {}).textContent || '';
    return (!box || getComputedStyle(box).display === 'none') && !/\b20\d\d\b/.test(bb);
  }), 'date stays hidden while the session runs');

  // 2. real-time playback: Shift+↓ is play/pause. 3.3s => ~3 ticks at 1x
  const play = () => pg.keyboard.press('Shift+ArrowDown');
  const ticks = () => pg.evaluate(() => __rt.S.idx * 60 + __rt.S.tick);
  const t0 = await ticks(); await play(); await pg.waitForTimeout(3300); await play(); const t1 = await ticks();
  ok(t1 - t0 >= 3 && t1 - t0 <= 4, `1x real time: ${t1 - t0} ticks in 3.3s`);
  await pg.waitForTimeout(1200); ok((await ticks()) === t1, 'paused: no ticks while paused');

  // 3. open long with SL/TP in points via the ticket (Trade opens the floating ticket)
  await pg.click('#tradeBtn'); await pg.waitForSelector('#size', { state: 'visible' });
  await pg.click('#stopMode [data-st="pts"]'); await pg.fill('#sl', '8'); await pg.fill('#tp', '16');
  const rr = await pg.textContent('#rr'); ok(/R:R\s*2\.00/.test(rr), `R:R shown: ${rr.replace(/\s+/g, ' ')}`);
  await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('Shift+B');
  const pos = await pg.evaluate(() => JSON.parse(JSON.stringify(__rt.account.pos)));
  ok(pos && pos.side === 'long' && pos.size === 1, `bought: entry ${pos.entry}`);
  ok(Math.abs(pos.entry - pos.sl - 8) < 1e-6 && Math.abs(pos.tp - pos.entry - 16) < 1e-6, `SL ${pos.sl} / TP ${pos.tp} resolved from points`);
  await pg.click('#tradeBtn'); // close the ticket so it does not cover the price scale
  await pg.waitForSelector('.ov[data-id="sl"] .tg'); await pg.waitForSelector('.ov[data-id="entry"] .tg');

  // 4. drag SL on the chart
  const slEl = await pg.$('.ov[data-id="sl"] .tg'); const box = await slEl.boundingBox();
  const newSl = pos.sl + 3, y = await pg.evaluate(p => __rt.priceToY(p), newSl);
  const chartBox = await (await pg.$('#chart')).boundingBox();
  await pg.mouse.move(box.x + 12, box.y + box.height / 2); await pg.mouse.down(); await pg.mouse.move(box.x + 12, chartBox.y + y, { steps: 8 }); await pg.mouse.up();
  const sl2 = await pg.evaluate(() => __rt.account.pos.sl);
  ok(Math.abs(sl2 - newSl) < 0.6, `dragged SL ${pos.sl} -> ${sl2} (target ${newSl}) toasts=${await pg.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '))} box=${JSON.stringify(box)} y=${y}`);
  // dragging to the wrong side is rejected
  const entryNow = pos.entry, yBad = await pg.evaluate(p => __rt.priceToY(p), entryNow + 6);
  const b2 = await (await pg.$('.ov[data-id="sl"] .tg')).boundingBox();
  await pg.mouse.move(b2.x + 12, b2.y + b2.height / 2); await pg.mouse.down(); await pg.mouse.move(b2.x + 12, chartBox.y + yBad, { steps: 5 }); await pg.mouse.up();
  ok((await pg.evaluate(() => __rt.account.pos.sl)) === sl2, 'SL dragged above price is rejected (unchanged)');
  ok(await pg.isVisible('.toast'), 'toast shown');
  await pg.click('#tradeBtn'); await pg.waitForSelector('#sl', { state: 'visible' });
  const shownSl = Number(await pg.inputValue('#sl'));
  ok(Math.abs(shownSl - Math.abs(pos.entry - sl2)) < 0.8, `ticket SL follows the chart drag (${shownSl})`);
  await pg.click('#tradeBtn');

  // 5. right-click: place a buy limit below the market
  const midY = await pg.evaluate(() => __rt.priceToY(__rt.S.forming.c - 6));
  await pg.mouse.click(chartBox.x + 300, chartBox.y + midY, { button: 'right' });
  await pg.waitForSelector('#ctxmenu:not([hidden])'); await pg.click('#ctxmenu .mi:has-text("Buy limit")');
  ok((await pg.evaluate(() => __rt.account.pending.length)) === 1, 'limit order placed from chart context menu');
  await pg.click('#dockTabs [data-tab="orders"]'); ok((await pg.textContent('#dockBody')).includes('LIMIT'), 'Orders tab lists it');

  // 6. skip forward a bit, then screenshot with position open
  await pg.click('#dockTabs [data-tab="positions"]');
  await play(); await pg.waitForTimeout(1500); await play();
  await pg.evaluate(() => { const p = __rt.account.pos; return p; });
  await pg.mouse.move(700, 400); await pg.waitForTimeout(300);
  await pg.click('#tfs [data-tf="300"]'); await pg.waitForTimeout(4800);
  await pg.screenshot({ path: `${SHOTS}/${process.env.PREFIX || ""}02-main-open-position.png` });
  await pg.click('#tfs [data-tf="60"]');

  // 7. flatten with F and check P&L maths
  const before = await pg.evaluate(() => __rt.account.balance);
  const st = await pg.evaluate(() => ({ pos: __rt.account.pos, ex: __rt.account.exitPrice(__rt.S.forming ? __rt.S.forming.c : __rt.S.last) }));
  await pg.keyboard.press('Shift+X');
  const tr = await pg.evaluate(() => __rt.account.trades.slice(-1)[0]);
  const exp = (tr.exit - tr.entry) * 1 * 1 * 50;
  ok(!(await pg.evaluate(() => __rt.account.pos)) && Math.abs(tr.pnl - exp) < 1e-6, `flatten: pnl ${tr.pnl.toFixed(2)} == (exit-entry)*50 = ${exp.toFixed(2)}`);
  ok(Math.abs((await pg.evaluate(() => __rt.account.balance)) - (before + tr.pnl)) < 1e-6, 'balance updated');

  // 8. risk-based sizing: 12% of ~$10k risk, SL 10 pts on ES => floor(~1200/(50*10)) = 2
  // the chart menu opens the ticket again; only toggle Trade when it is closed
  if (!(await pg.isVisible('#size'))) await pg.click('#tradeBtn');
  await pg.waitForSelector('#size', { state: 'visible' });
  await pg.click('#sizeMode [data-sm="risk"]'); await pg.fill('#riskVal', '12'); await pg.click('#stopMode [data-st="pts"]'); await pg.fill('#sl', '10'); await pg.fill('#tp', '');
  ok((await pg.textContent('#riskHint')).includes('size 2'), `risk hint: ${(await pg.textContent('#riskHint')).trim()}`);
  await pg.click('#riskMode [data-rm="usd"]'); await pg.fill('#riskVal', '1000');
  ok((await pg.textContent('#riskHint')).includes('size 2'), `dollar risk hint: ${(await pg.textContent('#riskHint')).trim()}`);
  await pg.click('#riskMode [data-rm="pct"]'); await pg.fill('#riskVal', '12');
  await pg.click('#buy'); const p2 = await pg.evaluate(() => __rt.account.pos);
  ok(p2 && p2.size === 2, `risk-sized order size ${p2 && p2.size}`);
  await pg.click('#flat');
  const midPx = await pg.evaluate(() => __rt.S.forming.c);
  await pg.click('#ordType [data-ot="limit"]'); await pg.click('#sizeMode [data-sm="size"]'); await pg.fill('#size', '1'); await pg.fill('#limitPrice', String(midPx - 8)); await pg.click('#buy');
  ok(await pg.evaluate(() => __rt.account.pending.some(o => o.type === 'limit' && o.side === 'long')), 'ticket buy limit is working');
  await pg.click('#ordType [data-ot="stop"]'); await pg.fill('#limitPrice', String(midPx + 8)); await pg.click('#buy');
  ok(await pg.evaluate(() => __rt.account.pending.some(o => o.type === 'stop' && o.side === 'long')), 'ticket buy stop is working');
  await pg.evaluate(() => { __rt.account.pending.slice().forEach(o => __rt.account.cancelPending(o.id)); __rt.saveAccount(); });
  await pg.click('#ordType [data-ot="market"]');
  const [pop] = await Promise.all([pg.waitForEvent('popup'), pg.click('#ticketPop')]);
  await pop.waitForSelector('#pBuy');
  await pop.fill('#pSize', '1'); await pop.click('#pBuy');
  const popped = await pg.evaluate(() => __rt.account.pos);
  ok(popped && popped.side === 'long' && popped.size === 1, 'pop-out window places a buy');
  await pop.click('#pFlat');
  ok(!(await pg.evaluate(() => __rt.account.pos)), 'pop-out flatten closes the position');
  await pop.close();
  await pg.waitForSelector('#size', { state: 'visible' });

  // 9. real speed only: the replay strip (speed, jump, select-bar) stays off the chart
  ok(await pg.evaluate(() => {
    const bar = document.getElementById('replayBar');
    const shown = bar && getComputedStyle(bar).display !== 'none' && !bar.hidden;
    const speed = document.getElementById('rbSpeed');
    const speedShown = speed && speed.offsetParent;
    return !document.getElementById('playbar') && !document.getElementById('speeds') && !shown && !speedShown;
  }), 'no fast-forward bar or speed control on the chart');

  // 10. stop-loss hit produces a trade with reason SL
  await pg.click('#sizeMode [data-sm="size"]'); await pg.click('#stopMode [data-st="pts"]'); await pg.fill('#sl', '3'); await pg.fill('#tp', '3');
  await pg.click('#sell'); await pg.evaluate(() => __rt.skip(30));
  const t3 = await pg.evaluate(() => __rt.account.trades.slice(-1)[0]);
  ok(['SL', 'TP'].includes(t3.reason) && ((t3.reason === 'TP') === (t3.pnl > 0)), `short closed by ${t3.reason}: ${t3.pnl.toFixed(2)}`);
  ok(await pg.isVisible('.toast'), 'SL/TP toast');

  // 11. trendline + h-line tools
  await pickTool(pg, 'hline'); await pg.mouse.click(chartBox.x + 400, chartBox.y + 200); await pg.waitForTimeout(600);
  await pickTool(pg, 'trend'); await pg.mouse.click(chartBox.x + 300, chartBox.y + 250); await pg.waitForTimeout(500); await pg.mouse.move(chartBox.x + 500, chartBox.y + 150, { steps: 5 }); await pg.mouse.click(chartBox.x + 500, chartBox.y + 150);
  const d = await pg.evaluate(() => JSON.parse(localStorage.getItem('rt.draw')).by[__rt.inst.sym]); ok(d.h.length === 1 && d.tl.length === 1, 'h-line and trend line drawn ' + JSON.stringify(d));

  // 12. instrument popover + shortcuts help
  await pg.click('#instBtn'); await pg.fill('#instQ', 'eur'); ok((await pg.textContent('#pop .ilist')).includes('EUR/USD'), 'instrument search works'); await pg.keyboard.press('Escape');
  await pg.keyboard.press('Control+Slash'); await pg.waitForSelector('#hotkeyDlg:not([hidden])');
  ok((await pg.textContent('#hotkeyDlg')).includes('Start or stop replay playback'), 'shortcuts list play/pause'); await pg.keyboard.press('Escape');

  // 13. summary modal + persistence
  await pg.click('#moreBtn'); await pg.click('#endBtn'); await pg.waitForSelector('#sumModal[open]', { timeout: 15000 }); await pg.waitForTimeout(600);
  ok((await pg.innerHTML('#sumBody')).includes('<svg'), 'summary has equity curve');
  ok(/\d{4}/.test(await pg.textContent('#sumSub')), 'summary reveals the session date');
  await pg.screenshot({ path: `${SHOTS}/${process.env.PREFIX || ""}03-summary-modal.png` });
  await pg.click('#sumKeep');
  const before2 = await pg.evaluate(() => [__rt.account.trades.length, __rt.account.balance, __rt.S.idx]);
  await pg.reload(); await pg.waitForFunction(() => window.__rt && window.__rt.S);
  const after = await pg.evaluate(() => [__rt.account.trades.length, __rt.account.balance, __rt.S.idx]);
  ok(after[0] === before2[0] && after[1] === before2[1] && after[2] >= before2[2], `reload restores account + session ${JSON.stringify(after)}`);

  // 14. other markets start (crypto, forex), played counter
  for (const [m, s] of [['crypto', 'BTCUSDT'], ['forex', 'EURUSD']]) {
    await pg.click('#moreBtn'); await pg.click('#newBtn'); await pg.click(`#marketCards [data-m="${m}"]`); await pg.click(`#instChips [data-s="${s}"]`); await pg.click('#startGo');
    await pg.waitForFunction(x => window.__rt.S.sym === x && document.getElementById('startModal').hidden, s, { timeout: 60000 });
    await play(); await pg.waitForTimeout(1300); await play();
    ok((await pg.evaluate(() => __rt.S.tick)) >= 1, `${s} session plays`);
  }
  await pg.click('#moreBtn'); await pg.click('#newBtn'); ok(Number(await pg.textContent('#playedCount')) >= 3, 'played-session counter'); await pg.keyboard.press('Escape');

  // 15. MacBook Air 1280x800
  await pg.setViewportSize({ width: 1280, height: 800 }); await pg.waitForTimeout(500); await pg.screenshot({ path: `${SHOTS}/${process.env.PREFIX || ""}04-main-1280x800.png` });
  console.log('js errors:', JSON.stringify(errs)); assert.deepStrictEqual(errs, []);
  await b.close(); console.log('ALL E2E PASSED');
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
