// Stage 1: history depth selector, prop presets, fees/funding, gross vs net. Local only: cloud sync is forced off.
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || 'screenshots';
if (/github\.io/.test(URL)) { console.log('stage1_e2e starts sessions: run it against a local server only'); process.exit(1); }
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
fs.mkdirSync(SHOTS, { recursive: true });
const OFF = { url: '', token: '', profile: 'stage1-test' };

async function open(b, vp, qs) {
  const ctx = await b.newContext({ viewport: vp });
  await ctx.addInitScript(c => { window.RT_CLOUD_OVERRIDE = c; }, OFF);
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e)));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FILE_NOT_FOUND/.test(m.text())) errs.push(m.text()); });
  pg.on('dialog', d => d.accept());
  pg.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  await pg.goto(URL + (qs || ''), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.Prop && window.__rt.openStartModal, null, { timeout: 45000 });
  await pg.waitForTimeout(600);
  return { ctx, pg, errs };
}

(async () => {
  const b = await chromium.launch();
  const { pg, errs } = await open(b, { width: 1440, height: 900 });
  ok(await pg.evaluate(() => window.__rt.cloud == null || !window.RT_CLOUD.token), 'cloud sync is off for this test');
  ok(await pg.evaluate(() => window.__rt.DATA_BASE === 'https://data.steadwellsupply.com/'), 'data base is the R2 archive');

  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); window.__rt.setPick({ market: 'crypto' }); });
  const r = await pg.evaluate(() => {
    const d = window.__rt.startModalData();
    return { years: d.years, depth: d.depth.map(x => x.short + ' ' + x.years + 'y').join(' '), summary: d.depthSummary, info: d.rangeInfo };
  });
  ok(r.years.length >= 3 && r.years.includes('2025'), 'year range offers the years in the archive: ' + r.years.join(','));
  ok(/BTC[^y]*\dy/.test(r.depth) && /Crypto \d/.test(r.summary), 'depth list shows years per instrument and market: ' + r.summary.slice(0, 60));
  ok(/instrument-days in range/.test(r.info) && !/\d{4}-\d{2}-\d{2}/.test(r.info), 'range info hides exact dates');
  await pg.evaluate(() => window.__rt.openStartModal());
  await pg.waitForSelector('#gmPlay', { timeout: 15000 });
  await pg.click('#gmPlay');
  await pg.click('#gmClass [data-m="crypto"]');
  await pg.click('#gmMarket [data-s="BTCUSDT"]');
  await pg.click('#gmSession [data-sess="random"]');
  await pg.click('#gmMode [data-mode="challenge"]');
  const names = await pg.locator('#gmFirms button').allTextContents();
  const presets = await pg.evaluate(() => window.__rt.startModalData().challenge.presets.map(p => p.id));
  await pg.click('#gmFirms [data-preset="tradeify50k"]');
  ok(['tradeify50k', 'tradeify247', 'hyro', 'breakout', 'custom'].every(k => presets.includes(k)) && names.length === 5, 'five prop presets listed');
  ok(/Target \$3,000\.00 · max drawdown \$2,000\.00 trailing end of day/.test(await pg.textContent('#chalInfo')), 'Tradeify 50K shows $3,000 target / $2,000 EOD trailing');
  await pg.screenshot({ path: `${SHOTS}/stage1-start-modal.png` });
  await pg.click('#gmFirms [data-preset="custom"]');
  ok(await pg.isVisible('#chalCons'), 'custom shows its own fields incl. consistency');
  await pg.click('#gmFirms [data-preset="breakout"]');
  await pg.selectOption('#chalSize', '50000');
  await pg.evaluate(() => window.__rt.setPick({ market: 'crypto', sym: 'BTCUSDT', range: { from: '2025', to: '2025' }, gameMode: 'challenge', chalOn: true }));
  await pg.screenshot({ path: `${SHOTS}/stage1-start-breakout.png` });
  await pg.click('#startGo');
  await pg.waitForFunction(() => window.__rt.S && window.__rt.S.bars && window.__rt.S.bars.length, null, { timeout: 30000 });
  const s = await pg.evaluate(() => ({ y: new Date(window.__rt.S.start * 1000).getUTCFullYear(), comm: window.__rt.account.commission, fund: window.__rt.account.funding, chal: window.__rt.settings.chal && window.__rt.settings.chal.preset, bal: window.__rt.account.balance }));
  ok(s.y === 2025, 'session date is inside the chosen 2025 range');
  ok(s.chal === 'breakout' && s.bal === 50000, 'Breakout 50K challenge started at $50,000');
  ok(s.comm && s.comm.type === 'pct' && s.comm.value === 0.04, 'Breakout 0.04%/side fee applied');
  ok(s.fund && s.fund.rate === 0.033 && s.fund.every === 86400, 'Breakout 0.033%/day swap applied');

  // trade: long 0.5 BTC, run 3 minutes of ticks, close
  await pg.waitForFunction(() => !!document.getElementById('chalCard'), null, { timeout: 20000 });
  const t = await pg.evaluate(() => {
    const R = window.__rt; R.S.playing = false; for (let k = 0; k < 5; k++) R.step();
    R.marketOrder('long'); if (!R.account.pos) R.account.order('long', 0.5, R.account.ask(R.S.last || R.S.bars[0].o), R.S.bars[R.S.idx].t + R.S.tick);
    for (let k = 0; k < 180; k++) R.step();
    R.flatten('test'); R.evalChallenge();
    const tr = R.account.trades[R.account.trades.length - 1];
    return { tr, card: (document.getElementById('chalCard') || {}).textContent || '' };
  });
  ok(t.tr && t.tr.comm > 0 && t.tr.grossMid != null, 'closed trade carries commission and gross-before-costs');
  ok(Math.abs(t.tr.grossMid - (t.tr.spread || 0) - t.tr.comm - (t.tr.funding || 0) - t.tr.pnl) < 1e-6, 'gross - spread - commission - funding = net');
  ok(/Breakout 1-Step Classic 50K/.test(t.card) && /floor \$47,000\.00/.test(t.card), 'challenge card shows the firm and the $47,000 static floor');
  await pg.screenshot({ path: `${SHOTS}/stage1-challenge-card.png` });

  await pg.evaluate(() => window.__rt.showSummary(false));
  await pg.waitForSelector('#sumModal[open]', { timeout: 15000 });
  const sum = await pg.textContent('#costRow');
  ok(/Gross P&L/.test(sum) && /Spread/.test(sum) && /Commission/.test(sum) && /Funding/.test(sum) && /Net P&L/.test(sum), 'session summary shows gross, spread, commission, funding and net');
  ok(/RUN COMPLETE/.test(await pg.textContent('#sumModal')), 'manual summary title');
  ok(!/\d{4}/.test(await pg.textContent('#sumSub')), 'summary hides the calendar year while the session is still running');
  const sumPos = await pg.evaluate(() => window.__rt.account.pos);
  await pg.keyboard.press('b');
  ok(await pg.evaluate(p => JSON.stringify(window.__rt.account.pos) === JSON.stringify(p), sumPos), 'a key pressed in the summary does not place a trade');
  await pg.screenshot({ path: `${SHOTS}/stage1-summary-costs.png` });
  await pg.click('#sumClose');
  await pg.waitForFunction(() => !document.getElementById('sumModal'));
  await pg.evaluate(() => window.__rt.openTrade(window.__rt.account.trades[window.__rt.account.trades.length - 1]));
  await pg.waitForSelector('#tradeModal[open]', { timeout: 15000 });
  const jr = await pg.textContent('#trBody');
  ok(/Gross/.test(jr) && /Spread/.test(jr) && /Funding/.test(jr), 'journal trade view shows gross, spread, commission and funding');
  await pg.screenshot({ path: `${SHOTS}/stage1-journal-costs.png` });
  // recap card: hidden until the session ends (date reveal), then a 1080x1920 PNG
  await pg.click('#trDone');
  await pg.waitForFunction(() => !document.getElementById('tradeModal'));
  await pg.evaluate(() => window.__rt.showSummary(false));
  await pg.waitForSelector('#sumModal[open]');
  ok(!(await pg.locator('#sumRecap').isVisible()), 'recap card button is hidden while the session runs');
  await pg.evaluate(() => { const R = window.__rt; R.S.planEnd = R.S.bars[R.S.idx].t + R.S.tick; R.S.ended = true; R.showSummary(true); });
  await pg.waitForSelector('#sumRecap');
  ok(await pg.isVisible('#sumRecap'), 'recap card button appears after the session ends');
  ok(/RUN COMPLETE|Challenge passed|Challenge failed/.test(await pg.textContent('#sumModal')), 'auto summary title after the session ends');
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#sumRecap')]);
  const png = `${SHOTS}/stage1-recap-card.png`; await dl.saveAs(png);
  const hd = fs.readFileSync(png); ok(hd.readUInt32BE(16) === 1080 && hd.readUInt32BE(20) === 1920, `recap PNG is 1080x1920 (${dl.suggestedFilename()})`);
  await pg.screenshot({ path: `${SHOTS}/stage1-summary-recap-button.png` });
  await pg.click('#sumMenu');
  await pg.waitForSelector('#startModal:not([hidden])');
  ok(await pg.isVisible('#gmPlay'), 'main menu from the summary opens the start menu');
  await pg.click('#startClose');
  await pg.waitForFunction(() => document.getElementById('startModal').hidden && !document.getElementById('sumModal'));
  await pg.evaluate(() => window.__rt.showSummary(true));
  await pg.waitForSelector('#sumModal[open]');
  await pg.keyboard.press('Escape');
  await pg.waitForFunction(() => !document.getElementById('sumModal'));
  ok(!(await pg.locator('#sumModal').count()), 'Escape closes the summary');

  // beta feedback: no webhook -> JSON download; a Discord URL -> POST (intercepted here, nothing leaves the box)
  await pg.click('#fbBtn');
  await pg.waitForSelector('#fbMsg', { timeout: 15000 });
  await pg.click('#fbCat [data-v="Data Issue"]'); await pg.fill('#fbMsg', 'Candle gap at the open'); await pg.click('#fbRate [data-r="4"]');
  const prev = JSON.parse((await pg.textContent('#fbPreview')).trim());
  ok(prev.category === 'Data Issue' && prev.rating === 4 && prev.symbol === 'BTCUSDT' && /^s-/.test(prev.session) && prev.device.w === 1440 && Array.isArray(prev.errors), 'feedback attaches version, symbol, hidden session id, timeframe, viewport, errors');
  ok(!JSON.stringify(prev).includes(String(await pg.evaluate(() => window.__rt.S.start))), 'feedback never includes the session start time');
  ok(/1,?500/.test(await pg.locator('#fbMsg').evaluate(el => el.parentElement.textContent)), 'message shows a 1500 character counter');
  const pos = await pg.evaluate(() => window.__rt.account.pos);
  await pg.focus('#fbMsg');
  await pg.keyboard.press('b');
  await pg.keyboard.press('Shift+B');
  ok(await pg.evaluate(p => JSON.stringify(window.__rt.account.pos) === JSON.stringify(p), pos), 'typing in the feedback message does not place a trade');
  await pg.fill('#fbMsg', 'Candle gap at the open');
  await pg.screenshot({ path: `${SHOTS}/stage1-feedback-modal.png` });
  const [fdl] = await Promise.all([pg.waitForEvent('download'), pg.click('#fbSend')]);
  ok(/^replay-feedback-.*\.json$/.test(fdl.suggestedFilename()), 'no webhook configured: report downloads as JSON');
  ok(/Saved as a JSON file/.test(await pg.textContent('#toasts')), 'no webhook: toast says the report was saved');
  let posted = null;
  await pg.route('https://discord.com/api/webhooks/**', r => { posted = JSON.parse(r.request().postData()); r.fulfill({ status: 204, body: '' }); });
  await pg.evaluate(() => { window.RT_FEEDBACK = { FEEDBACK_WEBHOOK_URL: 'https://discord.com/api/webhooks/0/test-not-real' }; });
  await pg.click('#fbBtn');
  await pg.waitForSelector('#fbMsg');
  const pos2 = await pg.evaluate(() => window.__rt.account.pos);
  await pg.focus('#fbMsg');
  await pg.keyboard.type('b');
  ok(await pg.evaluate(p => JSON.stringify(window.__rt.account.pos) === JSON.stringify(p), pos2) && (await pg.inputValue('#fbMsg')) === 'b', 'a letter in the message types, and does not open a trade');
  await pg.fill('#fbMsg', 'Ticket covers the price scale'); await pg.click('#fbCat [data-v="UX Friction"]'); await pg.click('#fbSend');
  await pg.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });
  ok(posted && posted.embeds && posted.embeds[0].title === 'UX Friction', 'Discord-format POST sent to the configured webhook (intercepted)');
  ok(/Thanks, sent/.test(await pg.textContent('#toasts')), 'webhook: toast says thanks, sent');
  await pg.unroute('https://discord.com/api/webhooks/**');
  await pg.click('#fbBtn');
  await pg.waitForSelector('#fbMsg');
  await pg.keyboard.press('Escape');
  await pg.waitForFunction(() => !document.querySelector('dialog[open]'));
  ok(!(await pg.locator('dialog[open]').count()), 'Escape closes feedback');

  await pg.evaluate(() => { window.RTUI.open('chartSettings', 'replay'); });
  await pg.waitForSelector('#setPane [data-cm="futures"]', { timeout: 15000 });
  ok(await pg.isVisible('#setPane [data-cm="futures"]') && await pg.isVisible('#fOn'), 'settings have % vs fixed commission and a funding toggle');
  await pg.locator('#cm-futures').click();
  await pg.getByRole('option', { name: '% of notional / side' }).click();
  await pg.locator('#fOn input').check();
  await pg.fill('#fRate', '0.05'); await pg.locator('#fRate').press('Enter');
  await pg.click('#lkLay [data-v="dual"]');
  const costs = await pg.evaluate(() => ({ mode: __rt.settings.costs.modes.futures, fund: !!__rt.settings.costs.funding.on, rate: __rt.settings.costs.funding.rate, layout: __rt.settings.look.layout, dual: document.body.classList.contains('dual') }));
  ok(costs.mode === 'pct' && costs.fund && costs.rate === 0.05 && costs.layout === 'dual' && costs.dual, 'replay tab sets commission mode, funding and a 2-chart layout');
  await pg.click('#chartSetDone');
  await pg.waitForFunction(() => !document.getElementById('chartSettings'));
  await pg.screenshot({ path: `${SHOTS}/stage1-cost-settings.png` });
  // CFD proxy for short futures history
  const px = await pg.evaluate(async () => {
    const R = window.__rt, es = () => window.__rt.S;
    const before = (await (await fetch('data/index.json')).json()).find(i => i.sym === 'ES=F').days.length;
    const sumClose = document.getElementById('sumClose'); if (sumClose) sumClose.click(); if (window.RTUI && RTUI.close) RTUI.close();
    R.openStartModal();
    await R.setPick({ proxyFill: true });
    await R.startSession(null, 'ES=F', null, { day: '2026-03-10', time: 'rule' });
    const out = { before, label: es() && es().label, sym: es() && es().sym, bars: es() && es().bars.length, mult: R.inst && R.inst.mult };
    await R.setPick({ proxyFill: false });
    return out;
  });
  ok(px.before < 60 && px.sym === 'ES=F' && /CFD proxy/.test(px.label) && px.bars > 30 && px.mult === 50, `proxy: ES on 2026-03-10 plays from the US500 CFD (${px.bars} bars, ES contract size 50)`);
  await pg.waitForTimeout(500); await pg.screenshot({ path: `${SHOTS}/stage1-es-proxy.png` });
  ok(errs.length === 0, 'desktop: 0 JS errors' + (errs.length ? ' ' + errs.join(' | ') : ''));

  const ph = await open(b, { width: 412, height: 915 });
  await ph.pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); window.__rt.openStartModal(); });
  await ph.pg.waitForSelector('#gmPlay', { timeout: 15000 });
  await ph.pg.click('#gmPlay');
  await ph.pg.click('#gmClass [data-m="crypto"]');
  await ph.pg.click('#gmMarket [data-s="BTCUSDT"]');
  await ph.pg.click('#gmSession [data-sess="random"]');
  await ph.pg.click('#gmMode [data-mode="challenge"]');
  await ph.pg.click('#gmFirms [data-preset="hyro"]');
  await ph.pg.waitForTimeout(200);
  ok(/Target \$5,000\.00 · max drawdown \$4,000\.00 static · daily \$2,000\.00/.test(await ph.pg.textContent('#chalInfo')), 'phone: HyroTrader 50K numbers');
  await ph.pg.screenshot({ path: `${SHOTS}/stage1-phone-start.png`, fullPage: true });
  for (let i = 0; i < 6 && await ph.pg.locator('#gmBack').count(); i++) await ph.pg.click('#gmBack');
  await ph.pg.click('#startClose');
  await ph.pg.waitForFunction(() => { const m = document.getElementById('startModal'); return m && m.hidden; });
  ok(await ph.pg.isVisible('#fbBtn'), 'phone: feedback button visible');
  await ph.pg.screenshot({ path: `${SHOTS}/stage1-phone-feedback-btn.png` });
  await ph.pg.click('#fbBtn');
  await ph.pg.waitForSelector('#fbMsg', { timeout: 15000 });
  const fit = await ph.pg.evaluate(() => {
    const dlg = document.querySelector('dialog');
    const msg = document.getElementById('fbMsg');
    if (!dlg || !msg) return null;
    msg.focus();
    const d = dlg.getBoundingClientRect();
    const m = msg.getBoundingClientRect();
    return { top: d.top, left: d.left, bottom: d.bottom, right: d.right, msgTop: m.top, msgBottom: m.bottom, msgH: m.height };
  });
  ok(fit && fit.top >= -1 && fit.left >= -1 && fit.bottom <= 916 && fit.right <= 413 && fit.msgH > 40 && fit.msgTop >= 0 && fit.msgBottom <= 915, 'phone: feedback dialog fits and the message stays on screen ' + JSON.stringify(fit));
  await ph.pg.keyboard.press('Escape');
  await ph.pg.waitForFunction(() => !document.querySelector('dialog[open]'));
  ok(ph.errs.length === 0, 'phone: 0 JS errors' + (ph.errs.length ? ' ' + ph.errs.join(' | ') : ''));
  if (process.env.BUCKET) {   // a static bucket (R2-style) holding an older archive, read through ?data=
    const bk = await open(b, { width: 1440, height: 900 }, '?data=' + encodeURIComponent(process.env.BUCKET));
    const info = await bk.pg.evaluate(async () => {
      const R = window.__rt; await R.startSession(null, 'EURUSD', null, { day: '2021-12-07', time: 'rule' });
      return { base: R.DATA_BASE, y: R.S && new Date(R.S.start * 1000).getUTCFullYear(), n: R.S && R.S.bars.length };
    });
    ok(info.base === process.env.BUCKET && info.y === 2021 && info.n > 100, `bucket: ${info.n} bars of Dec 2021 EURUSD loaded from ${info.base}`);
    await bk.pg.waitForTimeout(800); await bk.pg.screenshot({ path: `${SHOTS}/stage1-bucket-2021.png` });
    ok(bk.errs.length === 0, 'bucket: 0 JS errors' + (bk.errs.length ? ' ' + bk.errs.join(' | ') : ''));
  }
  await b.close();
  console.log('stage1_e2e: all passed');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
