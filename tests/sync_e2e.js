// Two-device sync test: a desktop context and a phone context (separate localStorage = separate devices) share one cloud profile.
//   URL=<site> CLOUD_URL=<turso or mock url> CLOUD_TOKEN=<token> [PROFILE=name] [SHOTS=screenshots PREFIX=live-] node tests/sync_e2e.js
const { chromium } = require('playwright'), assert = require('assert');
const URL = process.env.URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS || 'screenshots', P = process.env.PREFIX || '';
const CLOUD = { url: process.env.CLOUD_URL, token: process.env.CLOUD_TOKEN, profile: process.env.PROFILE || 'e2e-' + Math.random().toString(36).slice(2, 8) };
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, msg, ms = 20000) => { const t0 = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (e) {} if (Date.now() - t0 > ms) throw new Error('timeout: ' + msg); await sleep(250); } };
(async () => {
  const b = await chromium.launch(), errs = [];
  const mk = async (opts, name) => {
    const ctx = await b.newContext(Object.assign({ serviceWorkers: 'block' }, opts));
    await ctx.addInitScript(c => { window.RT_CLOUD_OVERRIDE = c; }, CLOUD);
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(name + ': ' + e.message)); pg.on('console', m => m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(m.text()) && errs.push(name + ': ' + m.text()));
    return { ctx, pg, name };
  };
  const open = async d => { await d.pg.goto(URL); await d.pg.waitForFunction(() => window.__rt, null, { timeout: 30000 }); await d.pg.waitForFunction(() => { const b = document.getElementById('syncBtn'); return b && b.dataset.state !== 'busy'; }, null, { timeout: 15000 }).catch(async e => { throw new Error(d.name + ' stuck: ' + JSON.stringify(await d.pg.evaluate(() => [document.getElementById('syncBtn').dataset.state, document.getElementById('syncBtn').title])) + ' errs=' + errs.join('|')); }); };
  const state = d => d.pg.evaluate(() => ({ sid: __rt.S && __rt.S.id, idx: __rt.S && __rt.S.idx, n: __rt.account.trades.length, bal: Math.round(__rt.account.balance * 100) / 100, pos: __rt.account.pos && { side: __rt.account.pos.side, entry: __rt.account.pos.entry, size: __rt.account.pos.size },
    pnl: __rt.account.trades.map(t => t.pnl.toFixed(4)).join(','), tf: __rt.settings.tf, chip: document.getElementById('syncBtn').dataset.state, played: JSON.parse(localStorage.getItem('rt.played') || '[]').length, note: ((JSON.parse(localStorage.getItem('rt.notes') || '{}')[__rt.S && __rt.S.id]) || {}).text || '' }));
  const mac = await mk({ viewport: { width: 1440, height: 900 } }, 'desktop');
  const phone = await mk({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36' }, 'phone');

  // 1. desktop: start a session, make one closed trade, leave one position open, journal a note, change timeframe, then PAUSE
  await open(mac);
  ok((await state(mac)).chip === 'ok', 'desktop shows "synced" chip after first load (' + CLOUD.profile + ')');
  await mac.pg.evaluate(() => __rt.startSession('futures', 'ES=F'));
  await mac.pg.waitForFunction(() => __rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
  await mac.pg.evaluate(() => { __rt.skip(5); __rt.marketOrder('long'); __rt.skip(10); __rt.flatten('flatten'); __rt.skip(3); __rt.marketOrder('short'); __rt.skip(12); });
  await mac.pg.click('#dockTabs [data-tab="stats"]');
  await mac.pg.fill('#notes', 'Held short into the lunch lull; waited for the retest.');
  await mac.pg.click('#tfs [data-tf="300"]');
  await mac.pg.evaluate(() => __rt.cloud.syncNow());
  const A = await state(mac); console.log('desktop state', JSON.stringify(A));
  ok(A.n === 1 && A.pos && A.pos.side === 'short', `desktop: 1 closed trade + open short (${A.sid}, bar ${A.idx})`);
  ok(A.chip === 'ok', 'desktop chip says synced');

  // 2. phone (fresh device): opens and lands on the same session, same bar, same account
  await open(phone);
  const B = await state(phone); console.log('phone state', JSON.stringify(B));
  ok(B.sid === A.sid && B.idx === A.idx, `phone resumed the same session at the same bar (${B.sid} bar ${B.idx})`);
  ok(B.n === A.n && B.bal === A.bal && B.pnl === A.pnl, `phone has the same trade history and balance ($${B.bal})`);
  ok(B.pos && B.pos.side === 'short' && B.pos.entry === A.pos.entry && B.pos.size === A.pos.size, 'phone sees the same open position');
  ok(B.tf === 300 && B.played === A.played && B.note === A.note && B.note.length > 5, 'phone has the same settings, played sessions and journal note');
  ok(!await phone.pg.isVisible('#startModal:not([hidden])'), 'phone did not ask to start a new session');
  await sleep(400); await phone.pg.screenshot({ path: `${SHOTS}/${P}sync-phone.png` });

  // 3. phone: advance a bit, close the position -> trade appears on desktop after focus
  await phone.pg.evaluate(() => { __rt.skip(4); __rt.flatten('flatten'); return __rt.cloud.syncNow(); });
  const B2 = await state(phone); ok(B2.n === 2 && !B2.pos, 'phone closed the short (2 trades now)');
  await mac.pg.evaluate(() => window.dispatchEvent(new Event('focus')));
  await until(async () => (await state(mac)).n === 2, 'desktop receives phone trade on focus');
  const A2 = await state(mac);
  ok(A2.n === 2 && !A2.pos && A2.bal === B2.bal && A2.pnl === B2.pnl, `desktop received the phone's trade on focus (balance $${A2.bal})`);
  ok(A2.sid === B2.sid && A2.idx === B2.idx, `desktop session followed the phone to bar ${A2.idx}`);

  // 4. both devices trade while "apart": nothing is lost (merge)
  await mac.ctx.setOffline(true);
  await mac.pg.evaluate(() => { __rt.marketOrder('long'); __rt.skip(6); __rt.flatten('flatten'); });
  await mac.pg.evaluate(() => window.dispatchEvent(new Event('offline')));
  await until(async () => (await state(mac)).chip === 'off', 'desktop offline chip');
  ok(true, 'desktop offline: chip says Offline and the trade is kept locally');
  await phone.pg.evaluate(() => { __rt.marketOrder('short'); __rt.skip(5); __rt.flatten('flatten'); return __rt.cloud.syncNow(); });
  await mac.ctx.setOffline(false);
  await mac.pg.evaluate(() => window.dispatchEvent(new Event('online')));
  await until(async () => (await state(mac)).chip === 'ok' && (await state(mac)).n === 4, 'desktop back online merges', 25000);
  await phone.pg.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  await until(async () => (await state(phone)).n === 4, 'phone gets desktop offline trade');
  const A3 = await state(mac), B3 = await state(phone);
  ok(A3.n === 4 && B3.n === 4 && A3.pnl.split(',').sort().join() === B3.pnl.split(',').sort().join() && A3.bal === B3.bal, `offline trade + phone trade both kept on both devices (4 trades, $${A3.bal})`);

  // 5. reload both: state survives, still identical
  await open(mac); await open(phone);
  const A4 = await state(mac), B4 = await state(phone);
  ok(A4.n === 4 && B4.n === 4 && A4.bal === B4.bal && A4.sid === B4.sid && A4.chip === 'ok' && B4.chip === 'ok', 'after reloading both: identical account and both show synced');
  await mac.pg.screenshot({ path: `${SHOTS}/${P}sync-desktop.png` });

  ok(errs.length === 0, 'no JS errors on either device' + (errs.length ? ': ' + errs.join(' | ') : ''));
  // tidy up the test profile in the cloud
  const base = CLOUD.url.replace(/^libsql:/, 'https:');
  await fetch(base + '/v2/pipeline', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + CLOUD.token },
    body: JSON.stringify({ requests: [{ type: 'execute', stmt: { sql: 'DELETE FROM kv WHERE k LIKE ?', args: [{ type: 'text', value: CLOUD.profile + '/%' }] } }, { type: 'close' }] }) }).catch(() => {});
  await b.close(); console.log('ALL SYNC TESTS PASSED');
})().catch(e => { console.error('FAIL', e.stack); process.exit(1); });
