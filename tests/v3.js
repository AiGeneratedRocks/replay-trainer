// v3 features: date picker, indicators + panes, drawing tools, costs, dual layout, journal + analytics, prop challenge.
//   URL=... SHOTS=screenshots PREFIX=v3- NODE_PATH=... node tests/v3.js
const { chromium } = require('playwright'), assert = require('assert');
const { ensureStart } = require('./start_ui');
const URL = process.env.URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS || 'screenshots', P = process.env.PREFIX || 'v3-';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const shot = async n => { await pg.waitForTimeout(350); await pg.screenshot({ path: `${SHOTS}/${P}${n}.png` }); };
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  await ensureStart(pg); await pg.waitForSelector('#startModal:not([hidden])');
  const idx = await pg.evaluate(() => fetch('data/index.json').then(r => r.json()));
  const depth = Object.fromEntries(idx.map(i => [i.sym, i.days.length]));
  ok(depth.BTCUSDT >= 700 && depth.EURUSD >= 300 && depth.USA500IDXUSD >= 300 && depth.XRPUSDT >= 700 && depth.DEUIDXEUR >= 300, `deep history: BTC ${depth.BTCUSDT}d, EURUSD ${depth.EURUSD}d, US500 ${depth.USA500IDXUSD}d`);
  ok(idx.length >= 30 && ['XRPUSDT', 'DOGEUSDT', 'BNBUSDT', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURJPY', 'GBPJPY', 'DEUIDXEUR', 'GBRIDXGBP', 'JPNIDXJPY', 'XAGUSD', 'GASCMDUSD'].every(s => depth[s] > 100), `${idx.length} instruments incl. XRP, DOGE, BNB, USDCAD, USDCHF, NZDUSD, EURJPY, GBPJPY, GER40, UK100, JPN225, XAG, NATGAS`);

  // 1. pick a specific date (old day, proves history depth reaches the app)
  const eu = idx.find(i => i.sym === 'EURUSD'), day = eu.days.find(d => d >= eu.days[0] && new Date(d + 'T12:00:00Z').getUTCDay() === 3);
  await pg.evaluate(async (d) => { await window.__rt.start({ pick: { market: 'forex', sym: 'EURUSD', mode: 'date', day: d, time: 'london', session: '' } }); }, day);
  await shot('date-picker');
  const s0 = await pg.evaluate(() => ({ start: __rt.S.start, label: __rt.S.label, id: __rt.S.id }));
  ok(new Date(s0.start * 1000).toISOString().slice(0, 10) === day && s0.label === 'London open', `started EURUSD on chosen date ${day} at London open`);

  // 2. indicators: RSI + MACD panes, BB, levels. EMA length is in the indicator settings.
  await pg.evaluate(() => __rt.skip(90));
  await pg.click('#indBtn'); await pg.waitForSelector('#indDialog.on');
  await pg.check('#indDialog [data-k="rsi"]'); await pg.check('#indDialog [data-k="macd"]'); await pg.check('#indDialog [data-k="bb"]'); await pg.check('#indDialog [data-k="levels"]');
  await pg.check('#indDialog [data-ma="0"]');
  await pg.keyboard.press('Escape');
  await pg.click('#obBtn'); await pg.waitForSelector('#objTree [data-set-ind="ma0"]');
  await pg.click('#objTree [data-set-ind="ma0"]'); await pg.waitForSelector('#indicatorSettings[open] #_len');
  await pg.fill('#_len', '12'); await pg.locator('#_len').press('Enter');
  await pg.waitForTimeout(300);
  const ind = await pg.evaluate(() => ({ panes: __rt.chart.panes().length, ma0: __rt.settings.ind.ma[0].len, rsi: __rt.settings.ind.rsi, macd: __rt.settings.ind.macd }));
  ok(ind.rsi && ind.macd && ind.panes >= 3 && ind.ma0 === 12, `RSI + MACD in their own panes (${ind.panes} panes), EMA length editable (${ind.ma0})`);
  const posBefore = await pg.evaluate(() => window.__rt.account.pos);
  await pg.focus('#_len'); await pg.keyboard.press('Shift+B');
  ok(await pg.evaluate(p => JSON.stringify(window.__rt.account.pos) === JSON.stringify(p), posBefore), 'a key in indicator settings does not place a trade');
  await shot('indicators'); await pg.click('#indDone');
  await pg.waitForFunction(() => !document.getElementById('indicatorSettings'));
  ok(await pg.evaluate(() => __rt.dayLines() >= 3), 'previous-day H/L/C + session H/L lines drawn');

  // 3. drawing tools
  const cb = await (await pg.$('#chart')).boundingBox();
  const at = async (fx, fy) => { await pg.mouse.move(cb.x + cb.width * fx, cb.y + cb.height * fy); await pg.waitForTimeout(120); await pg.mouse.click(cb.x + cb.width * fx, cb.y + cb.height * fy); await pg.waitForTimeout(450); };
  await pg.keyboard.press('Alt+Shift+KeyR'); await at(.45, .2); await at(.58, .32);
  await pg.keyboard.press('Alt+KeyF'); await at(.25, .5); await at(.42, .15);
  await pg.click('#tools .tg-main[data-tool="pos"]'); await at(.66, .3); await at(.8, .38);
  const dr = await pg.evaluate(() => { const d = JSON.parse(localStorage.getItem('rt.draw')).by.EURUSD; return [d.rect.length, d.fib.length, d.pos.length, d.pos[0] && d.pos[0].side]; });
  ok(dr[0] === 1 && dr[1] === 1 && dr[2] === 1, `rectangle, fib and position tool drawn (${dr[3]} R:R box)`);
  await pg.evaluate(() => TVSET.openDrawing('rect', 0, 'coords'));
  await pg.waitForSelector('#drawingSettings[open] #dT1');
  const t1 = await pg.inputValue('#dT1');
  ok(!/\d{4}-\d{2}-\d{2}/.test(t1) && t1.length > 3, 'practice drawing time hides the calendar date (' + t1 + ')');
  const price0 = Number(await pg.inputValue('#dP1'));
  await pg.fill('#dP1', String(price0 + 1)); await pg.locator('#dP1').press('Enter');
  ok(await pg.evaluate(was => __rt.draw.rect[0].p1 !== was, price0), 'drawing price changes from the coordinates tab');
  await pg.click('#drawDone');
  await pg.waitForFunction(() => !document.getElementById('drawingSettings'));
  const tp0 = await pg.evaluate(() => JSON.parse(localStorage.getItem('rt.draw')).by.EURUSD.pos[0].tp);
  const hd = await (await pg.$('#drawsvg circle.hd[data-h="tp"]')).boundingBox();
  await pg.mouse.move(hd.x + 5, hd.y + 5); await pg.mouse.down(); await pg.mouse.move(hd.x + 5, hd.y + 5 + (dr[3] === 'long' ? -30 : 30), { steps: 5 }); await pg.mouse.up(); await pg.waitForTimeout(300);
  const tp1 = await pg.evaluate(() => JSON.parse(localStorage.getItem('rt.draw')).by.EURUSD.pos[0].tp);
  ok(tp1 !== tp0, `position tool target dragged ${tp0} -> ${tp1}`);
  await shot('drawings');
  await pg.reload(); await pg.waitForFunction(() => window.__rt && __rt.S, null, { timeout: 30000 }); await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => document.querySelectorAll('#drawsvg g[data-k]').length) === 3, 'drawings persist per instrument after reload');
  ok(await pg.evaluate(() => __rt.settings.ind.ma[0].len === 12), 'EMA length persists after reload');

  // 4. costs + dual layout. Colour, commission mode and funding apply immediately and survive a reload.
  await pg.keyboard.press('Control+Comma'); await pg.waitForSelector('#chartSet');
  await pg.locator('#lkUp').evaluate(el => {
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(el, '#112233');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  ok(await pg.evaluate(() => __rt.settings.look.up) === '#112233', 'up candle colour applies as soon as the colour changes');
  await pg.click('#setTabs [data-tab="replay"]');
  await pg.locator('#cOn input').check();
  await pg.locator('#cm-forex').click();
  await pg.getByRole('option', { name: '% of notional / side' }).click();
  await pg.click('#sprSeg [data-v="2"]'); await pg.click('#lkLay [data-v="dual"]');
  await pg.locator('#fOn input').check();
  const pos = await pg.evaluate(() => window.__rt.account.pos);
  await pg.focus('#fRate'); await pg.keyboard.press('Shift+B');
  ok(await pg.evaluate(p => JSON.stringify(window.__rt.account.pos) === JSON.stringify(p), pos), 'a key in chart settings does not place a trade');
  await shot('settings'); await pg.click('#chartSetDone');
  await pg.waitForFunction(() => !document.getElementById('chartSettings'));
  await pg.reload(); await pg.waitForFunction(() => window.__rt && __rt.S, null, { timeout: 30000 }); await pg.waitForTimeout(800);
  const kept = await pg.evaluate(() => {
    const series = __rt.chart.panes().flatMap(p => p.getSeries()).map(s => s.options()).find(o => o && o.upColor);
    return { up: __rt.settings.look.up, on: __rt.settings.costs.on, spread: __rt.settings.costs.spread, layout: __rt.settings.look.layout, mode: __rt.settings.costs.modes.forex, fund: !!(__rt.settings.costs.funding && __rt.settings.costs.funding.on), candle: series && series.upColor, dual: document.body.classList.contains('dual') };
  });
  ok(kept.up === '#112233' && kept.candle === '#112233' && kept.on && kept.spread === 2 && kept.layout === 'dual' && kept.dual && kept.mode === 'pct' && kept.fund, 'chart settings persist after reload and colour the candles ' + JSON.stringify(kept));
  await pg.evaluate(() => { __rt.skip(3); __rt.marketOrder('long'); __rt.skip(8); __rt.flatten('flatten'); __rt.skip(2); __rt.marketOrder('short'); __rt.skip(9); __rt.flatten('flatten'); __rt.skip(2); __rt.marketOrder('long'); });
  const tc = await pg.evaluate(() => { const t = __rt.account.trades.slice(-1)[0]; return { comm: t.comm, gross: t.gross, pnl: t.pnl, spreadMult: __rt.account.spreadMult, dual: document.body.classList.contains('dual') }; });
  ok(tc.comm > 0 && Math.abs(tc.gross - tc.comm - tc.pnl) < 1e-9 && tc.spreadMult === 2, `commission charged ($${tc.comm.toFixed(2)}) and spread at 2x`);
  ok(tc.dual && await pg.isVisible('#chart2'), 'two-chart layout (1m + 15m)'); await shot('dual-chart');

  // 5. journal: tag last trade, screenshots captured, analytics + filters
  await pg.evaluate(() => { __rt.skip(6); __rt.flatten('flatten'); }); await pg.waitForTimeout(600);
  await pg.keyboard.press('Shift+KeyJ'); await pg.waitForSelector('#tradeModal[open]');
  await pg.click('#tSetup [data-v="Pullback"]'); await pg.click('#tEmo [data-v="Calm"]'); await pg.click('#tMis [data-v="Exited too early"]'); await pg.fill('#tNote', 'Clean pullback to VWAP, took profit too soon.');
  await pg.waitForSelector('#shotE img', { timeout: 5000 }); await pg.waitForSelector('#shotX img', { timeout: 5000 });
  ok(true, 'chart screenshots saved at entry and exit'); await shot('journal-trade'); await pg.click('#trDone');
  await pg.waitForFunction(() => !document.getElementById('tradeModal'));
  await pg.keyboard.press('Shift+KeyJ'); await pg.waitForSelector('#tradeModal[open]');
  ok((await pg.inputValue('#tNote')) === 'Clean pullback to VWAP, took profit too soon.', 'journal note persists after reopening');
  ok(await pg.locator('#tSetup [data-v="Pullback"][aria-pressed="true"]').count() === 1, 'setup tag persists after reopening');
  ok(await pg.locator('#tEmo [data-v="Calm"][aria-pressed="true"]').count() === 1, 'emotion tag persists after reopening');
  ok(await pg.locator('#tMis [data-v="Exited too early"][aria-pressed="true"]').count() === 1, 'mistake tag persists after reopening');
  await pg.click('#trDone');
  await pg.keyboard.press('Shift+KeyA'); await pg.waitForSelector('#anaModal[open]');
  const kp = await pg.textContent('#anaKpis'); ok(/Expectancy/.test(kp) && /Profit factor/.test(kp) && /Streaks/.test(kp), 'analytics KPIs (expectancy, PF, streaks, hold)');
  await shot('analytics');
  await pg.click('#anaF-setup'); await pg.getByRole('option', { name: 'Pullback', exact: true }).click(); await pg.waitForTimeout(200);
  ok((await pg.textContent('#anaCount')).startsWith('1 of'), 'analytics filter by setup');
  await pg.click('#anaTrades tr[data-uid]'); await pg.waitForSelector('#tradeModal[open]');
  ok(!(await pg.locator('#anaModal').count()), 'trade dialog replaces analytics');
  await pg.keyboard.press('Escape'); await pg.waitForSelector('#anaModal[open]');
  ok(!(await pg.locator('#tradeModal').count()), 'Escape returns to analytics');
  await pg.click('#anaClose');
  await pg.waitForFunction(() => !document.getElementById('anaModal'));
  await pg.click('#dockTabs [data-tab="history"]'); await pg.selectOption('#dockBody [data-hf="result"]', 'loss'); await pg.waitForTimeout(200);
  const lossRows = await pg.evaluate(() => [...document.querySelectorAll('#dockBody tr[data-uid] td:nth-child(10)')].map(td => td.textContent));
  ok(lossRows.length >= 0 && lossRows.every(t => t.startsWith('-') || t === '$0.00'), `history filter: losses only (${lossRows.length})`);

  // 6. prop challenge
  await pg.click('#moreBtn'); await pg.click('#newBtn');
  await pg.click('#gmPlay'); await pg.click('#gmClass [data-m="indices"]'); await pg.click('#gmMarket [data-s="USA500IDXUSD"]');
  await pg.click('#gmSession [data-sess="ny"]'); await pg.click('#gmMode [data-mode="challenge"]');
  await pg.click('#gmFirms [data-preset="tradeify50k"]'); await pg.selectOption('#chalSize', '50000'); await shot('challenge-setup');
  pg.once('dialog', d => d.accept()); await pg.click('#startGo'); await pg.waitForFunction(() => __rt.S && document.getElementById('startModal').hidden && __rt.settings.chal, null, { timeout: 60000 });
  ok(await pg.evaluate(() => __rt.account.balance === 50000 && __rt.settings.chal.status === 'active'), 'challenge started at $50,000');
  await pg.evaluate(() => { __rt.skip(2); const p = __rt.S.forming ? __rt.S.forming.c : __rt.S.last; __rt.ticketAction('size', { value: String(Math.floor(50000 * 20 * 0.95 / (p * __rt.inst.mult))) }); const S = __rt.S; let hi = -Infinity, lo = Infinity; for (let i = S.idx + 1; i < S.bars.length; i++) { hi = Math.max(hi, S.bars[i].h); lo = Math.min(lo, S.bars[i].l); } __rt.marketOrder(p - lo > hi - p ? 'long' : 'short'); });   // largest size the 20:1 cap allows, on the losing side
  ok(await pg.evaluate(() => !!__rt.account.pos), 'challenge order within the 20:1 cap is accepted');
  for (let i = 0; i < 400; i++) { if (await pg.evaluate(() => __rt.settings.chal.status !== 'active')) break; await pg.evaluate(() => __rt.skip(3)); }
  const ch = await pg.evaluate(() => __rt.settings.chal); ok(ch.status === 'failed' && /limit|drawdown/i.test(ch.reason), `challenge fails on a rule break: ${ch.reason} ${JSON.stringify(await pg.evaluate(() => ({ st: __rt.settings.chal.status, bal: __rt.account.balance, pos: __rt.account.pos && __rt.account.pos.size, n: __rt.account.trades.length, last: __rt.account.trades.slice(-1)[0], idx: __rt.S.idx, len: __rt.S.bars.length, ended: __rt.S.ended })))}`);
  ok(await pg.evaluate(() => !__rt.account.pos), 'position closed on rule break'); await shot('challenge-failed');

  ok(errs.length === 0, 'no JS errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log('ALL V3 PASSED');
})().catch(e => { console.error('V3 FAIL', e.stack || e.message); process.exit(1); });
