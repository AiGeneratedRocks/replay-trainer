// Indicator library: clean start, add 2x RSI + VWAP from the dialog, change a setting, reload, everything persists. Desktop, sync off.
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || '/tmp/rt-e2e/shots';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'ind-test' }; });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e)));
  pg.on('dialog', d => d.accept());
  const start = async () => {
    await pg.waitForFunction(() => document.querySelector('#gmPlay') && document.querySelector('#gmPlay').offsetParent || (window.__rt && window.__rt.S && window.__rt.S.bars && window.__rt.S.bars.length > 100), null, { timeout: 45000 });
    if (!(await pg.isVisible('#gmPlay'))) return;
    await pg.click('#gmPlay'); await pg.click('#gmClass [data-m="crypto"]'); await pg.click('#gmMarket [data-s="BTCUSDT"]');
    await pg.click('#gmSession [data-sess="ny"]'); await pg.click('#gmMode [data-mode="free"]'); await pg.click('#startGo');
    await pg.waitForFunction(() => window.__rt.S && window.__rt.S.bars && window.__rt.S.bars.length > 100 && document.getElementById('startModal').hidden, null, { timeout: 60000 });
    await pg.evaluate(() => { for (let i = 0; i < 120; i++) window.__rt.step(); });
  };
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await start();
  ok(await pg.evaluate(() => window.IndLib && window.IndLib.LIST.length >= 30), 'library has 30+ indicators');
  ok(await pg.evaluate(() => window.__rt.studies().length === 0 && document.querySelectorAll('#legend .st-leg').length === 0), 'chart starts clean');

  await pg.click('#indBtn'); await pg.waitForSelector('#indDialog.on #indLib');
  for (const c of ['Trend', 'Momentum', 'Volatility', 'Volume', 'Bands and Channels', 'Levels']) ok(await pg.locator(`#indDialog [data-cat="${c}"]`).count() === 1, `category ${c}`);
  await pg.click('#indDialog [data-cat="Momentum"]');
  ok(await pg.locator('#indDialog [data-lib="rsi"]').count() === 1 && await pg.locator('#indDialog [data-lib="vwap"]').count() === 0, 'category filter works');
  await pg.click('#indDialog [data-lib="rsi"]'); await pg.click('#indDialog [data-lib="rsi"]');
  await pg.click('#indDialog [data-cat="All"]'); await pg.fill('#indSearch', 'vwap'); await pg.dispatchEvent('#indSearch', 'input');
  await pg.click('#indDialog [data-lib="vwap"]');
  let sts = await pg.evaluate(() => window.__rt.studies());
  ok(sts.length === 3 && sts.filter(s => s.id === 'rsi').length === 2 && sts.some(s => s.id === 'vwap'), 'added 2 RSI + VWAP');
  await pg.fill('#indSearch', ''); await pg.dispatchEvent('#indSearch', 'input');
  // change the second RSI length to 21
  const uid = sts.filter(s => s.id === 'rsi')[1].uid;
  await pg.click(`#indDialog .st-row[data-uid="${uid}"] [data-sopen]`);
  const inp = pg.locator(`#indDialog [data-sin="${uid}:length"]`); await inp.fill('21'); await inp.dispatchEvent('change');
  ok(await pg.evaluate(u => window.__rt.studies().find(s => s.uid === u).inputs.length === 21, uid), 'RSI length changed to 21');
  await pg.screenshot({ path: SHOTS + '/indicators-dialog.png' });
  await pg.keyboard.press('Escape'); await pg.click('#indClose').catch(() => {});
  const panes = await pg.evaluate(() => window.__rt.paneCount());
  const legs = await pg.locator('#legend .st-leg').allTextContents();
  ok(legs.length === 3 && legs.some(t => /RSI 21/.test(t)), 'legend lists the 3 studies: ' + legs.join(' | '));
  if (panes >= 0) ok(panes >= 3, `oscillators get their own panes (${panes})`);
  ok(await pg.evaluate(() => window.__rt.chart.panes().slice(1).every(p => p.getSeries().every(s => s.priceScale().options().mode === 0))), 'oscillator panes use a linear scale');
  await pg.screenshot({ path: SHOTS + '/indicators-chart.png' });

  await pg.reload({ waitUntil: 'domcontentloaded' });
  await start();
  sts = await pg.evaluate(() => window.__rt.studies());
  ok(sts.length === 3 && sts.filter(s => s.id === 'rsi').map(s => s.inputs.length).sort().join() === '14,21' && sts.some(s => s.id === 'vwap'), 'studies + setting persist after reload');
  ok((await pg.locator('#legend .st-leg').count()) === 3, 'legend restored after reload');
  const vw = await pg.evaluate(() => {
    const chart = window.__rt.chart, vr = chart.timeScale().getVisibleRange();
    let lo = Infinity, hi = -Infinity, vwap = null;
    for (const s of chart.panes()[0].getSeries()) {
      const typ = s.seriesType(), data = s.data().filter(d => vr && d.time >= vr.from && d.time <= vr.to);
      if (typ === 'Candlestick' || typ === 'Bar') data.forEach(d => { lo = Math.min(lo, d.low); hi = Math.max(hi, d.high); });
      if (typ === 'Line' && /^VWAP/.test(s.options().title || '')) {
        const pts = s.data().filter(d => d.value != null); vwap = pts.length ? pts[pts.length - 1].value : null;
      }
    }
    return { lo, hi, vwap };
  });
  ok(vw.vwap != null && vw.vwap >= vw.lo && vw.vwap <= vw.hi, `VWAP last ${vw.vwap} is within visible ${vw.lo}–${vw.hi}`);
  // remove from legend
  await pg.click(`#legend [data-st-rm="${uid}"]`);
  ok(await pg.evaluate(() => window.__rt.studies().length === 2), 'remove via legend ×');
  ok(errs.length === 0, 'no page errors ' + errs.join('; '));
  await b.close(); console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
