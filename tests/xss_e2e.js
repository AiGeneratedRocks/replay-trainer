// Poisoned local data (as an old shared cloud profile could have left it) must not run script, and ?data= must not
// load an index from another site.   URL=<site> node tests/xss_e2e.js
const { chromium } = require('playwright'), assert = require('assert');
const URL = (process.env.URL || 'http://localhost:18820/').replace(/\/?$/, '/');
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ serviceWorkers: 'block' }), evil = [], dialogs = [];
  await ctx.route(u => u.hostname === 'evil.example', r => { evil.push(r.request().url()); r.abort(); });
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    const T = o => Object.assign({ sessionId: 'x1', sym: 'BTCUSDT', side: 'long', size: 1, entry: 100, exit: 110, pnl: 10, entryTime: 1700000000, exitTime: 1700000600, reason: 'tp' }, o);
    localStorage.setItem('rt.account', JSON.stringify({ startBalance: 10000, epoch: 0, pending: [], nextId: 3, trades: [T({ reason: '<img src=x onerror="window.__pwn=1">' }), T({ side: 'long"><img src=x onerror="window.__pwn=2">', exitTime: 1700000700 })] }));
    localStorage.setItem('rt.alerts', JSON.stringify([{ id: '1"><img src=x onerror="window.__pwn=3">', sym: 'BTCUSDT', price: 1, note: '<b>x</b>' }]));
  });
  const pg = await ctx.newPage(); pg.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  await pg.goto(URL + '?data=https://evil.example/'); await pg.waitForFunction(() => window.__rt, null, { timeout: 30000 });
  await pg.waitForTimeout(1500);
  const st = await pg.evaluate(() => ({ trades: JSON.parse(localStorage.getItem('rt.account')).trades, alerts: JSON.parse(localStorage.getItem('rt.alerts')) }));
  ok(st.trades.length === 1 && !/[<>"]/.test(st.trades[0].reason), 'bad trade dropped and markup stripped from the kept one');
  ok(!/[<>"]/.test(st.alerts[0].id), 'alert id cleaned');
  await pg.evaluate(() => { const t = [...document.querySelectorAll('[data-tab],[data-dock],button')].find(x => /history/i.test(x.textContent || '')); if (t) t.click(); });
  await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => window.__pwn === undefined && !document.querySelector('img[src="x"]')), 'no injected script ran and no injected <img> exists');
  ok(evil.length === 0, '?data= pointing at another site was ignored');
  ok(dialogs.length === 0, 'no dialogs');
  await b.close(); console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
