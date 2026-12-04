// Helpers for the React session-setup dialog. The dialog opens by itself on a first visit.
async function dismissStart(pg) {
  const open = await pg.waitForSelector('#startGo', { state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  if (!open) return;
  await pg.click('#startClose');
  await pg.waitForFunction(() => { const m = document.getElementById('startModal'); return m && m.hidden; }, null, { timeout: 8000 });
}

async function ensureStart(pg, tap) {
  const click = tap ? (sel) => pg.tap(sel) : (sel) => pg.click(sel);
  const seen = await pg.waitForSelector('#marketCards', { state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  if (seen) return;
  await click('#moreBtn');
  await click('#newBtn');
  await pg.waitForSelector('#marketCards', { timeout: 15000 });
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

module.exports = { dismissStart, ensureStart, choose, openList };
