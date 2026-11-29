// Real two-device sync on the live site, using the published docs/config.js (no token override).
//   URL=https://aigeneratedrocks.github.io/replay-trainer/ SHOTS=screenshots PREFIX=sync- node tests/sync_live_e2e.js
const { chromium } = require('playwright'), assert = require('assert');
const URL = process.env.URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS || 'screenshots', P = process.env.PREFIX || 'sync-';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, msg, ms = 25000) => { const t0 = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) {} if (Date.now() - t0 > ms) throw new Error('timeout: ' + msg); await sleep(300); } };

(async () => {
  const b = await chromium.launch(), errs = [];
  const mk = async (opts, name) => {
    const ctx = await b.newContext(Object.assign({ serviceWorkers: 'block' }, opts));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(name + ': ' + e.message));
    pg.on('console', m => m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(m.text()) && errs.push(name + ': ' + m.text()));
    return { ctx, pg, name };
  };
  const open = async d => {
    await d.pg.goto(URL);
    await d.pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
    await until(() => d.pg.evaluate(() => { const b = document.getElementById('syncBtn'); return b && b.dataset.state && b.dataset.state !== 'busy'; }), d.name + ' sync chip settled', 20000);
  };
  const chip = d => d.pg.evaluate(() => { const b = document.getElementById('syncBtn'); return { state: b.dataset.state, label: b.querySelector('.lbl').textContent, title: b.title }; });
  const snap = d => d.pg.evaluate(() => {
    const S = __rt.S, a = __rt.account, nowT = S ? (S.bars[S.idx] ? S.bars[S.idx].t + S.tick : S.start) : 0;
    const notes = JSON.parse(localStorage.getItem('rt.notes') || '{}');
    const tags = a.trades.map(t => { try { const n = notes['tag:' + [t.sessionId, t.entryTime, t.exitTime, t.side, t.size, t.entry, t.exit].join('|')]; return n && JSON.parse(n.text); } catch (e) { return null; } });
    return {
      sid: S && S.id, sym: S && S.sym, live: !!(S && S.live && !S.ended),
      data0: S && S.live && S.live.data0, wall0: S && S.live && S.live.wall0,
      t: nowT, idx: S && S.idx, tick: S && S.tick,
      pos: a.pos && { side: a.pos.side, entry: a.pos.entry, size: a.pos.size, sl: a.pos.sl, tp: a.pos.tp },
      n: a.trades.length, layout: __rt.settings.look.layout, up: __rt.settings.look.up,
      tags, chip: document.getElementById('syncBtn').dataset.state,
      chipLbl: document.getElementById('syncBtn').querySelector('.lbl').textContent,
      lvSync: (document.getElementById('lvSync') || {}).textContent || '',
      enabled: __rt.cloud.enabled
    };
  });
  const sync = d => d.pg.evaluate(() => __rt.cloud.syncNow());

  const mac = await mk({ viewport: { width: 1440, height: 900 } }, 'desktop');
  const phone = await mk({
    viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36'
  }, 'phone');

  // --- A: desktop starts a 76h live session and opens a position
  await open(mac);
  const c0 = await chip(mac);
  ok(c0.state === 'ok' && c0.label === 'Synced', 'desktop chip says Synced after first load (' + c0.state + ' / ' + c0.label + ')');
  ok((await snap(mac)).enabled, 'published config enabled cloud sync');
  mac.pg.on('dialog', d => d.accept());
  phone.pg.on('dialog', d => d.accept());
  if (await mac.pg.evaluate(() => !!(__rt.S && !__rt.S.ended))) {
    await mac.pg.evaluate(() => { if (__rt.S) { __rt.S.ended = true; if (__rt.account.pos) __rt.flatten('flatten'); } });
    const end = await mac.pg.$('#lvEnd'); if (end) await end.click();
    await mac.pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('rt.session')||'null'); if (s) { s.ended = true; localStorage.setItem('rt.session', JSON.stringify(s)); } return __rt.cloud.syncNow(); });
    await mac.pg.reload(); await mac.pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  }
  const go = mac.pg.locator('#liveGoBtn');
  if (!(await go.isVisible())) { await mac.pg.click('#moreBtn'); await mac.pg.click('#liveMenuBtn'); }
  else await go.click();
  await mac.pg.waitForSelector('#liveModal:not([hidden])');
  await mac.pg.selectOption('#lvInst', 'BTCUSDT');
  await mac.pg.click('#lvGo');
  await mac.pg.waitForFunction(() => __rt.S && __rt.S.live && document.getElementById('liveModal').hidden, null, { timeout: 60000 });
  await mac.pg.waitForTimeout(2000);
  await mac.pg.fill('#size', '0.1');
  await mac.pg.evaluate(() => __rt.marketOrder('long'));
  await sync(mac);
  await until(async () => (await chip(mac)).state === 'ok', 'desktop synced after opening the live position');
  const A = await snap(mac);
  ok(A.live && A.sym === 'BTCUSDT' && A.pos && A.pos.side === 'long' && A.pos.size === 0.1, `desktop live session + open long 0.1 @ ${A.pos && A.pos.entry}`);
  ok(A.chip === 'ok' && A.chipLbl === 'Synced' && /Synced/.test(A.lvSync), 'desktop LIVE banner and chip both say Synced');
  await mac.pg.screenshot({ path: `${SHOTS}/${P}desktop-live.png` });

  // --- B: phone opens fresh and must land on the same live session, market time and position
  await open(phone);
  await until(async () => { const s = await snap(phone); return s.live && s.sid === A.sid && s.pos && s.pos.side === 'long'; }, 'phone adopted the live session and open position', 30000);
  const B = await snap(phone);
  ok(B.sid === A.sid && B.data0 === A.data0 && B.wall0 === A.wall0, 'phone has the same live session (same id and time anchor)');
  ok(Math.abs(B.t - A.t) < 20, `phone market time matches desktop (${B.t} vs ${A.t}, ${B.t - A.t}s)`);
  ok(B.pos && B.pos.side === A.pos.side && B.pos.entry === A.pos.entry && B.pos.size === A.pos.size, `phone sees the same open long @ ${B.pos && B.pos.entry}`);
  ok(B.chip === 'ok' && B.chipLbl === 'Synced', 'phone chip says Synced');
  ok(/Synced/.test(B.lvSync), 'phone LIVE banner says Synced, not device-only');
  await phone.pg.screenshot({ path: `${SHOTS}/${P}phone-joined.png` });

  // --- settings A→B and a journaled trade A→B
  const n0 = A.n;
  await mac.pg.evaluate(() => __rt.flatten('flatten'));
  await until(async () => (await snap(mac)).n > n0 && !(await snap(mac)).pos, 'desktop closed the live position', 15000);
  await mac.pg.evaluate(() => {
    const t = __rt.account.trades[__rt.account.trades.length - 1];
    const tag = { setup: 'Pullback', emotion: 'Calm' };
    const n = JSON.parse(localStorage.getItem('rt.notes') || '{}');
    n['tag:' + [t.sessionId, t.entryTime, t.exitTime, t.side, t.size, t.entry, t.exit].join('|')] = { text: JSON.stringify(tag), ts: Date.now() };
    localStorage.setItem('rt.notes', JSON.stringify(n));
    __rt.cloud.touch();
  });
  await mac.pg.evaluate(() => {
    __rt.settings.look.layout = 'dual';
    __rt.settings.ts = Date.now();
    localStorage.setItem('rt.settings', JSON.stringify(__rt.settings));
    document.body.classList.add('dual');
    __rt.cloud.touch();
  });
  await sync(mac);
  await phone.pg.evaluate(() => { window.dispatchEvent(new Event('focus')); return __rt.cloud.syncNow(); });
  await until(async () => { const s = await snap(phone); return s.layout === 'dual' && s.n >= 1 && s.tags.some(t => t && t.setup === 'Pullback'); }, 'phone received settings + journal tag', 30000);
  const B2 = await snap(phone);
  ok(B2.layout === 'dual', 'settings A→B: phone switched to the two-chart layout');
  ok(B2.tags.some(t => t && t.setup === 'Pullback' && t.emotion === 'Calm'), 'journal A→B: phone has the Pullback / Calm tag');
  await phone.pg.screenshot({ path: `${SHOTS}/${P}phone-after-journal.png` });

  // --- settings B→A and a journaled trade B→A
  await phone.pg.evaluate(() => __rt.marketOrder('short'));
  await phone.pg.waitForTimeout(800);
  await phone.pg.evaluate(() => __rt.flatten('flatten'));
  await phone.pg.waitForTimeout(400);
  await until(async () => (await snap(phone)).n >= 2 && !(await snap(phone)).pos, 'phone closed its short', 15000);
  await phone.pg.evaluate(() => {
    const t = __rt.account.trades[__rt.account.trades.length - 1];
    const n = JSON.parse(localStorage.getItem('rt.notes') || '{}');
    n['tag:' + [t.sessionId, t.entryTime, t.exitTime, t.side, t.size, t.entry, t.exit].join('|')] = { text: JSON.stringify({ setup: 'Breakout', emotion: 'FOMO' }), ts: Date.now() };
    localStorage.setItem('rt.notes', JSON.stringify(n));
    __rt.cloud.touch();
  });
  await phone.pg.evaluate(() => { __rt.settings.look.up = '#26a69a'; __rt.settings.ts = Date.now(); localStorage.setItem('rt.settings', JSON.stringify(__rt.settings)); __rt.cloud.touch(); });
  await sync(phone);
  await mac.pg.evaluate(() => { window.dispatchEvent(new Event('focus')); return __rt.cloud.syncNow(); });
  await until(async () => { const s = await snap(mac); return s.up === '#26a69a' && s.n >= 2 && s.tags.some(t => t && t.setup === 'Breakout'); }, 'desktop received settings + journal tag', 30000);
  const A2 = await snap(mac);
  ok(A2.up === '#26a69a', 'settings B→A: desktop picked up the candle colour');
  ok(A2.n === B2.n + 1 || A2.n >= 2, 'both closed trades present on desktop');
  ok(A2.tags.some(t => t && t.setup === 'Breakout' && t.emotion === 'FOMO'), 'journal B→A: desktop has the Breakout / FOMO tag');
  ok(A2.tags.some(t => t && t.setup === 'Pullback'), 'desktop still has the earlier Pullback tag');
  await mac.pg.click('#anaBtn');
  await mac.pg.waitForSelector('#anaModal:not([hidden])', { timeout: 10000 }).catch(() => {});
  await mac.pg.screenshot({ path: `${SHOTS}/${P}desktop-analytics.png` });
  const cA = await chip(mac), cB = await chip(phone);
  ok(cA.state === 'ok' && cA.label === 'Synced' && cB.state === 'ok' && cB.label === 'Synced', 'both chips still say Synced');
  await mac.pg.keyboard.press('Escape');
  await mac.pg.screenshot({ path: `${SHOTS}/${P}desktop-synced.png` });

  ok(errs.length === 0, 'no JS errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  // end the test session and push that, so a real device does not inherit a running 76h session
  await mac.pg.evaluate(() => { if (__rt.account.pos) __rt.flatten('flatten'); if (__rt.S) __rt.S.ended = true; const s = JSON.parse(localStorage.getItem('rt.session')||'null'); if (s) { s.ended = true; localStorage.setItem('rt.session', JSON.stringify(s)); } return __rt.cloud.syncNow(); });
  await b.close();
  console.log('ALL LIVE SYNC TESTS PASSED');
})().catch(e => { console.error('SYNC FAIL', e.stack || e.message); process.exit(1); });
