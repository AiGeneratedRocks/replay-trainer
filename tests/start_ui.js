// Helpers for the full-screen game menu. It opens by itself on a first visit.
async function dismissStart(pg) {
  const open = await pg.waitForSelector('#startModal:not([hidden])', { timeout: 8000 }).then(() => true).catch(() => false);
  if (!open) return;
  await pg.waitForSelector('#gmPlay', { timeout: 8000 });
  await pg.click('#startClose');
  await pg.waitForFunction(() => { const m = document.getElementById('startModal'); return m && m.hidden; }, null, { timeout: 8000 });
}

async function ensureStart(pg, tap) {
  const click = tap ? (sel) => pg.tap(sel) : (sel) => pg.click(sel);
  const seen = await pg.waitForSelector('#gmPlay', { state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  if (seen) return;
  await click('#moreBtn');
  await click('#newBtn');
  await pg.waitForSelector('#gmPlay', { timeout: 15000 });
}

async function playThrough(pg, opts) {
  opts = opts || {};
  const click = opts.tap ? (sel) => pg.tap(sel) : (sel) => pg.click(sel);
  const open = await pg.locator('#startModal:not([hidden])').count();
  if (!open) { await click('#moreBtn'); await click('#newBtn'); }
  await pg.waitForSelector('#startModal:not([hidden])');
  for (let i = 0; i < 6 && !(await pg.locator('#gmPlay').count()); i++) {
    if (await pg.locator('#gmBack').count()) await click('#gmBack');
    else break;
  }
  await click('#gmPlay');
  await click(`#gmClass [data-m="${opts.market}"]`);
  if (opts.market !== 'any') await click(`#gmMarket [data-s="${opts.sym == null ? '' : opts.sym}"]`);
  await click(`#gmSession [data-sess="${opts.session || 'random'}"]`);
  await click(`#gmMode [data-mode="${opts.mode || 'free'}"]`);
  await click('#startGo');
  await pg.waitForFunction(() => window.__rt && window.__rt.S && document.getElementById('startModal').hidden, null, { timeout: 60000 });
}

async function openList(pg, id) {
  await pg.click('#' + id);
  const controls = await pg.locator('#' + id).getAttribute('aria-controls');
  return pg.locator(controls ? '#' + controls : '[role="listbox"]');
}

async function choose(pg, id, name) {
  const list = await openList(pg, id);
  await list.getByRole('option', { name, exact: true }).click();
}

module.exports = { dismissStart, ensureStart, choose, openList, playThrough };
