// Side order panel + crypto leverage: market buy, limit fill, TP hit, 125x liquidation, close, results. Desktop, sync off.
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || '/tmp/rt-e2e/shots';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'panel-test' }; });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e)));
  pg.on('dialog', d => d.accept());
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('#gmPlay', { timeout: 45000 });
  await pg.click('#gmPlay'); await pg.click('#gmClass [data-m="crypto"]'); await pg.click('#gmMarket [data-s="BTCUSDT"]');
  await pg.click('#gmSession [data-sess="ny"]'); await pg.click('#gmMode [data-mode="free"]'); await pg.click('#startGo');
  await pg.waitForFunction(() => window.__rt.S && window.__rt.S.bars && window.__rt.S.bars.length > 100 && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  await pg.evaluate(() => { for (let i = 0; i < 60; i++) window.__rt.step(); });
  const R = (fn, arg) => pg.evaluate(fn, arg);
  const steps = n => R(n => { for (let i = 0; i < n; i++) window.__rt.step(); }, n);

  ok(await pg.isVisible('#opanel') && await pg.isVisible('#buy') && await pg.isVisible('#sell'), 'order panel is docked and open');
  ok(await pg.locator('#hud').count() === 0, 'no floating HUD buttons on the chart');
  const box = await pg.locator('#side').boundingBox();
  ok(box && box.x + box.width >= 1440 - 2 && box.height > 600, 'panel is a tall right-side column');
  ok(await pg.isVisible('#levBox'), 'crypto shows the leverage selector');

  // market buy at 10x, 25% of max
  await pg.click('#levPresets [data-lev="10"]'); await pg.click('#pctStops [data-pct="25"]');
  const st = await R(() => window.__rt.ticketState());
  ok(Number(st.size) > 0 && Math.abs(Number(st.size) - Number(st.maxLong) / 4) <= Number(st.maxLong) * 0.02 + 0.002, `25% of max size (${st.size} of ${st.maxLong})`);
  await pg.click('#buy');
  await pg.waitForFunction(() => window.__rt.account.pos && window.__rt.account.pos.side === 'long');
  const pos = await R(() => window.__rt.account.pos);
  ok(pos.lev === 10 && pos.liq > 0 && pos.liq < pos.entry && Math.abs(pos.margin - pos.size * pos.entry / 10) < 0.01, `10x margin ${pos.margin.toFixed(2)} and liq ${pos.liq.toFixed(2)}`);
  ok(/Liq/.test(await pg.textContent('#opStats')), 'panel shows the liquidation price');
  await pg.click('#opTabClose'); ok(await pg.isVisible('#opPos'), 'Close tab lists the position');
  await pg.click('#flat');
  await pg.waitForFunction(() => !window.__rt.account.pos);
  ok(await R(() => window.__rt.account.trades.length) === 1, 'Close all closes the market buy');
  await pg.click('#opTabOpen');

  // limit order that fills: price taken from the coming bars
  const plan = await R(() => { const S = window.__rt.S, p = window.__rt.S.forming ? window.__rt.S.forming.c : S.last; let lo = Infinity, hi = -Infinity;
    for (let i = S.idx + 1; i < Math.min(S.bars.length, S.idx + 30); i++) { lo = Math.min(lo, S.bars[i].l); hi = Math.max(hi, S.bars[i].h); }
    return { p, lo, hi }; });
  const side = plan.lo < plan.p - 1 ? 'long' : 'short';
  const lp = side === 'long' ? Math.ceil(plan.lo + 0.5) : Math.floor(plan.hi - 0.5);
  await pg.click('#ordType [data-ot="limit"]');
  await pg.fill('#size', '0.01'); await pg.fill('#limitPrice', String(lp));
  await pg.click(side === 'long' ? '#buy' : '#sell');
  ok(await R(() => window.__rt.account.pending.length) === 1, `${side} limit placed at ${lp}`);
  for (let i = 0; i < 40 && await R(() => !window.__rt.account.pos); i++) await steps(60);
  ok(await R(() => !!window.__rt.account.pos && window.__rt.account.pending.length === 0), 'limit order filled');
  await pg.click('#flat'); await pg.waitForFunction(() => !window.__rt.account.pos);

  // TP hit: target from the coming bars
  await pg.click('#ordType [data-ot="market"]');
  if (!(await pg.isChecked('#tpslOn'))) await pg.click('#tpslOn');
  await pg.click('#stopMode [data-st="price"]');
  const fut = await R(() => { const S = window.__rt.S, p = S.forming ? S.forming.c : S.last; let hi = -Infinity, lo = Infinity;
    for (let i = S.idx + 1; i < Math.min(S.bars.length, S.idx + 40); i++) { hi = Math.max(hi, S.bars[i].h); lo = Math.min(lo, S.bars[i].l); } return { p, hi, lo }; });
  const up = fut.hi - fut.p > fut.p - fut.lo;
  await pg.fill('#size', '0.01'); await pg.fill('#sl', ''); await pg.fill('#tp', String(up ? Math.floor((fut.p + fut.hi) / 2) : Math.ceil((fut.p + fut.lo) / 2)));
  await pg.click(up ? '#buy' : '#sell');
  await pg.waitForFunction(() => !!window.__rt.account.pos);
  for (let i = 0; i < 45 && await R(() => !!window.__rt.account.pos); i++) await steps(60);
  ok(await R(() => { const t = window.__rt.account.trades; return t[t.length - 1].reason === 'TP'; }), 'take profit hit');
  await pg.fill('#tp', '');

  // 125x liquidation
  await pg.click('#levPresets [data-lev="125"]');
  const dir = await R(() => { const S = window.__rt.S, p = S.forming ? S.forming.c : S.last; let hi = -Infinity, lo = Infinity;
    for (let i = S.idx + 1; i < S.bars.length; i++) { hi = Math.max(hi, S.bars[i].h); lo = Math.min(lo, S.bars[i].l); } return (p - lo) > (hi - p) ? 'long' : 'short'; });
  await pg.click('#pctStops [data-pct="100"]');
  await pg.click(dir === 'long' ? '#buy' : '#sell');
  await pg.waitForFunction(() => !!window.__rt.account.pos);
  const lpos = await R(() => window.__rt.account.pos);
  ok(lpos.lev === 125 && Math.abs(lpos.margin - lpos.size * lpos.entry / 125) < 0.05, `125x ${dir} margin ${lpos.margin.toFixed(2)} liq ${lpos.liq.toFixed(2)}`);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: `${SHOTS}/panel-125x.png` });
  const n0 = await R(() => window.__rt.account.trades.length);
  for (let i = 0; i < 400 && await R(() => !!window.__rt.account.pos); i++) await steps(60);
  const liq = await R(() => { const t = window.__rt.account.trades; return t[t.length - 1]; });
  ok(liq.reason === 'liquidation' && Math.abs(liq.pnl + lpos.margin) < 0.01 && await R(() => window.__rt.account.trades.length) === n0 + 1, `liquidated at ${liq.exit}, lost the margin ${liq.pnl.toFixed(2)}`);
  ok(Math.abs(liq.gross - (liq.comm || 0) - (liq.funding || 0) - liq.pnl) < 1e-6, 'liquidation record adds up (gross - commission - funding = P&L)');

  // results
  await pg.click('#panelEnd');
  await pg.waitForSelector('#sumModal[open]', { timeout: 15000 });
  ok(/Trades/.test(await pg.textContent('#sumModal')), 'results screen after End run');
  await pg.screenshot({ path: `${SHOTS}/panel-results.png` });
  ok(errs.length === 0, 'no JS errors ' + errs.join(' | '));
  await b.close();
  console.log('ALL PANEL E2E PASSED');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
