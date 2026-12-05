// Live Session e2e with a fake wall clock: start Friday-evening BTC live session, open a bracket + a far limit,
// close the tab, jump 10 hours, reopen on a phone: market is where real elapsed time puts it and the bracket filled.
//   URL=... SHOTS=screenshots NODE_PATH=... node tests/live_e2e.js
const { chromium } = require('playwright'), assert = require('assert');
const { dismissStart } = require('./start_ui');
const URL = process.env.URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS || 'screenshots', P = process.env.PREFIX || 'live-session-';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
const T0 = Date.parse('2026-11-27T23:30:00Z');   // "Friday after work"
(async () => {
  const b = await chromium.launch(), errs = [];
  const watch = pg => { pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text())); pg.on('dialog', d => d.accept()); };
  // ---- desktop, Friday evening
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }); await ctx.clock.install({ time: T0 });
  const pg = await ctx.newPage(); watch(pg);
  await pg.goto(URL); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  await dismissStart(pg);
  await pg.waitForSelector('#liveGoBtn'); await pg.click('#liveGoBtn'); await pg.waitForSelector('#liveModal:not([hidden])');
  await pg.selectOption('#lvInst', 'BTCUSDT'); await pg.waitForTimeout(200);
  const startVal = await pg.inputValue('#lvStart');
  ok(/^\d{4}-\d\d-\d\dT18:00$/.test(startVal) && new Date(startVal.slice(0, 10) + 'T12:00:00Z').getUTCDay() === 5, `default start is a historical Friday evening (${startVal})`);
  await pg.screenshot({ path: `${SHOTS}/${P}modal.png` });
  await pg.click('#lvGo'); await pg.waitForFunction(() => __rt.S && __rt.S.live && document.getElementById('liveModal').hidden, null, { timeout: 60000 });
  await pg.waitForTimeout(3500);
  const s1 = await pg.evaluate(() => ({ live: __rt.S.live, idx: __rt.S.idx, tick: __rt.S.tick, t: __rt.S.bars[__rt.S.idx].t + __rt.S.tick, pause: document.getElementById('pauseBtn').hidden, bar: !document.getElementById('liveBar').hidden, sync: document.getElementById('lvSync').textContent }));
  ok(s1.live.len === 76 * 3600 && s1.live.wall0 === T0 + (s1.live.wall0 - T0) && s1.t - s1.live.data0 >= 2 && s1.t - s1.live.data0 <= 6, `clock runs at 1x from the chosen time (+${s1.t - s1.live.data0}s after ~3.5s)`);
  ok(s1.pause && s1.bar, 'no pause button; LIVE banner with elapsed / left / End session');
  ok(/device only/i.test(s1.sync), `banner says: "${s1.sync}"`);
  await pg.keyboard.press(' '); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => __rt.S.playing), 'Space does not pause a live session');
  await pg.keyboard.press('Shift+ArrowDown'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => __rt.S.playing), 'play shortcut does not pause a live session');
  // bracket: long with SL/TP 0.4% away, plus a sell limit 30% above that should never fill
  const px = await pg.evaluate(() => __rt.S.forming ? __rt.S.forming.c : __rt.S.last);
  if (!(await pg.isVisible('#size'))) await pg.click('#tradeBtn'); await pg.waitForSelector('#size', { state: 'visible' });
  await pg.click('#stopMode [data-st="price"]');
  await pg.fill('#size', '0.1'); await pg.fill('#sl', String(Math.round(px * 0.996))); await pg.fill('#tp', String(Math.round(px * 1.004)));
  await pg.evaluate(() => __rt.marketOrder('long'));
  const pos = await pg.evaluate(() => __rt.account.pos && { sl: __rt.account.pos.sl, tp: __rt.account.pos.tp, entry: __rt.account.pos.entry, t: __rt.account.pos.entryTime });
  ok(pos && pos.sl && pos.tp, `long 0.1 BTC @ ${pos && pos.entry}, SL ${pos && pos.sl}, TP ${pos && pos.tp}`);
  await pg.evaluate(p => { __rt.account.placePending('limit', 'short', 0.1, Math.round(p * 1.3), p, __rt.S.bars[__rt.S.idx].t); __rt.saveAccount(); }, px);
  await pg.screenshot({ path: `${SHOTS}/${P}desktop-friday.png` });
  await pg.waitForTimeout(600);
  const state = await ctx.storageState(); await pg.close();
  // ---- 10 hours later, phone at the gym
  const T1 = T0 + 10 * 3600e3;
  const mctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', storageState: state,
    userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36' });
  await mctx.clock.install({ time: T1 }); const mp = await mctx.newPage(); watch(mp);
  await mp.goto(URL); await mp.waitForFunction(() => window.__rt && __rt.S && __rt.S.live, null, { timeout: 30000 });
  const expect = s1.live.data0 + Math.floor((T1 - s1.live.wall0) / 1000);
  await mp.waitForFunction(e => { const S = __rt.S, b = S.bars[S.idx]; return b && Math.abs(b.t + S.tick - e) < 30; }, expect, { timeout: 60000 });
  await mp.waitForTimeout(1500);
  const r = await mp.evaluate(async () => {
    const S = __rt.S, a = __rt.account, prev = S.bars[S.idx - 1];
    const day = new Date(prev.t * 1000).toISOString().slice(0, 10), buf = await (await fetch(`data/BTCUSDT/${day}.json.gz`)).arrayBuffer();
    const u8 = new Uint8Array(buf), txt = u8[0] === 0x1f ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(buf);
    const raw = __rt.E.unpack(JSON.parse(txt)).find(x => x[0] === prev.t);
    return { t: S.bars[S.idx].t + S.tick, prevT: prev.t, prevC: prev.c, rawC: raw && raw[4], pos: a.pos, pending: a.pending.length, trades: a.trades.filter(t => t.sessionId === S.id).map(t => ({ reason: t.reason, exit: t.exit, et: t.exitTime })), el: document.getElementById('lvEl').textContent, left: document.getElementById('lvLeft').textContent };
  });
  ok(Math.abs(r.t - expect) < 30, `reopened 10h later: data time ${new Date(r.t * 1000).toISOString()} = start + 10h (${r.el} elapsed, ${r.left} left)`);
  ok(r.rawC === r.prevC, `last closed bar matches the real 1m file (${new Date(r.prevT * 1000).toISOString().slice(11, 16)}Z close ${r.prevC})`);
  const tr = r.trades.find(t => t.reason === 'SL' || t.reason === 'TP');
  ok(!r.pos && tr && tr.et > pos.t && tr.et < expect && (Math.abs(tr.exit - pos.sl) < pos.entry * 0.002 || Math.abs(tr.exit - pos.tp) < pos.entry * 0.002), `bracket filled while away: ${tr && tr.reason} @ ${tr && tr.exit} at ${tr && new Date(tr.et * 1000).toISOString()}`);
  ok(r.pending >= 1, 'far limit order still working after catch-up');
  await mp.screenshot({ path: `${SHOTS}/${P}mobile-10h-later.png` });
  // keeps running at 1x after catch-up
  const ta = await mp.evaluate(() => __rt.S.bars[__rt.S.idx].t + __rt.S.tick); await mp.waitForTimeout(3000);
  const tb = await mp.evaluate(() => __rt.S.bars[__rt.S.idx].t + __rt.S.tick); ok(tb - ta >= 2 && tb - ta <= 5, `still running at 1x on the phone (+${tb - ta}s in 3s)`);
  // ---- forex across the weekend: market closed, clock keeps running
  await mp.evaluate(() => { document.getElementById('moreBtn').click(); }); await mp.click('#liveMenuBtn'); await mp.selectOption('#lvInst', 'GBPUSD'); await mp.waitForTimeout(200);
  await mp.click('#lvGo'); await mp.waitForFunction(() => __rt.S && __rt.S.live && __rt.S.sym === 'GBPUSD' && document.getElementById('liveModal').hidden, null, { timeout: 60000 }); await mp.waitForTimeout(1500);
  const fx = await mp.evaluate(() => ({ mkt: document.getElementById('lvMkt').textContent, hidden: document.getElementById('lvMkt').hidden }));
  ok(!fx.hidden && /closed/.test(fx.mkt), `forex Friday evening: "${fx.mkt}"`);
  await mp.screenshot({ path: `${SHOTS}/${P}mobile-forex-closed.png` });
  await mctx.clock.setSystemTime(T1 + 50 * 3600e3); await mp.reload(); await mp.waitForFunction(() => window.__rt && __rt.S && __rt.S.live && __rt.S.sym === 'GBPUSD', null, { timeout: 30000 });
  await mp.waitForFunction(() => document.getElementById('lvMkt').hidden && __rt.S.idx > 0, null, { timeout: 60000 }); await mp.waitForTimeout(800);
  const fx2 = await mp.evaluate(() => ({ t: __rt.S.bars[__rt.S.idx].t + __rt.S.tick, d0: __rt.S.live.data0 }));
  ok(fx2.t - fx2.d0 > 48 * 3600, `50h later the forex market has reopened (Sunday evening) and is trading: ${new Date(fx2.t * 1000).toUTCString()}`);
  await mp.screenshot({ path: `${SHOTS}/${P}mobile-forex-reopened.png` });
  await mp.click('#lvEnd'); await mp.waitForTimeout(800);
  ok(await mp.evaluate(() => __rt.S.ended && document.getElementById('liveBar').hidden), 'End session stops the live session');
  ok(errs.length === 0, 'no JS errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log('ALL LIVE SESSION TESTS PASSED');
})().catch(e => { console.error('LIVE FAIL', e.stack || e.message); process.exit(1); });
