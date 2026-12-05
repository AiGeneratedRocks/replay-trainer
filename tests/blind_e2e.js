// Blind replay: a practice session must not show the calendar date until it ends.
// Local only: cloud sync is forced off.
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs');
const { playThrough } = require('./start_ui');
const URL = process.env.URL || 'http://localhost:8777';
const SHOTS = process.env.SHOTS || 'screenshots';
if (/github\.io/.test(URL)) { console.log('blind_e2e starts sessions: run it against a local server only'); process.exit(1); }
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };
fs.mkdirSync(SHOTS, { recursive: true });
const OFF = { url: '', token: '', profile: 'blind-test' };
const YEAR = /\b(?:19|20)\d{2}\b/;
const MONTH = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/;

function leakOf(text) {
  const cleaned = String(text || '').replace(/\d+\.\d+/g, ' ');
  const year = cleaned.match(YEAR);
  const month = cleaned.match(MONTH);
  if (!year && !month) return '';
  const hit = (year && year[0]) || (month && month[0]);
  const i = cleaned.indexOf(hit);
  return hit + ' … ' + cleaned.slice(Math.max(0, i - 40), i + hit.length + 40).replace(/\s+/g, ' ');
}

async function open(b, vp) {
  const ctx = await b.newContext({ viewport: vp });
  await ctx.addInitScript(c => { window.RT_CLOUD_OVERRIDE = c; }, OFF);
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push('pageerror ' + String(e.message || e)));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FILE_NOT_FOUND/.test(m.text())) errs.push(m.text()); });
  pg.on('dialog', d => d.accept());
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__rt && window.__rt.openStartModal && window.__rt.tickLabel, null, { timeout: 45000 });
  await pg.waitForTimeout(400);
  return { ctx, pg, errs };
}

async function startRandom(pg) {
  await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); });
  const menu = await pg.locator('#startModal:not([hidden])').count();
  if (menu) await playThrough(pg, { market: 'any', session: 'random', mode: 'free' });
  else await pg.evaluate(() => window.__rt.start({ pick: { market: 'any', sym: '', mode: 'random', session: '' } }));
  await pg.waitForFunction(() => {
    const S = window.__rt && window.__rt.S;
    return S && !S.live && !S.ended && S.bars && S.bars.length > 30;
  }, null, { timeout: 60000 });
  await pg.evaluate(async () => {
    if (window.TVUI && TVUI.openPanel) TVUI.openPanel('watch');
    if (window.TVUI && TVUI.refreshQuotes) await TVUI.refreshQuotes();
  });
  await pg.waitForTimeout(300);
}

async function blindBits(pg) {
  return pg.evaluate(() => {
    const R = window.__rt;
    const modal = document.getElementById('startModal');
    const parent = modal && modal.parentNode, next = modal && modal.nextSibling;
    if (modal && parent) parent.removeChild(modal);
    const text = document.body.innerText || '';
    const title = document.title || '';
    if (modal && parent) parent.insertBefore(modal, next);
    const bar = R.S.bars[Math.min(R.S.idx || 0, R.S.bars.length - 1)];
    const times = [R.S.start, bar && bar.t, R.S.bars[0] && R.S.bars[0].t, R.S.bars[Math.floor(R.S.bars.length / 2)].t].filter(Boolean);
    const lines = [];
    const opts = R.chart && R.chart.options ? R.chart.options() : {};
    const tick = (opts.timeScale && opts.timeScale.tickMarkFormatter) || R.tickLabel;
    const cross = (opts.localization && opts.localization.timeFormatter) || R.timeLabel;
    lines.push('tick:' + typeof tick);
    lines.push('cross:' + typeof cross);
    for (const t of times) {
      for (const ty of [0, 1, 2, 3, 4]) {
        lines.push(String(tick(t, ty, 'en-US')));
        lines.push(String(R.tickLabel(t, ty)));
      }
      lines.push(String(cross(t)));
      lines.push(String(R.timeLabel(t)));
      lines.push(String(R.fmtTime(t, { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric' })));
    }
    return { text, title, fmt: lines.join('\n'), blind: R.blind() };
  });
}

(async () => {
  const b = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 412, height: 915 }]]) {
    const { pg, errs } = await open(b, vp);
    ok(await pg.evaluate(() => window.__rt.cloud == null || !window.RT_CLOUD.token), name + ': cloud sync is off');
    await startRandom(pg);
    ok(await pg.evaluate(() => window.__rt.blind()), name + ': practice session is blind');
    const bits = await blindBits(pg);
    const pageLeak = leakOf(bits.text);
    const titleLeak = leakOf(bits.title);
    const fmtLeak = leakOf(bits.fmt);
    ok(!pageLeak, name + ': visible text has no calendar date' + (pageLeak ? ' (' + pageLeak + ')' : ''));
    ok(!titleLeak, name + ': document title has no calendar date' + (titleLeak ? ' (' + titleLeak + ')' : ''));
    ok(bits.fmt.includes('tick:function') && bits.fmt.includes('cross:function'), name + ': chart axis and crosshair formatters are installed');
    ok(!fmtLeak, name + ': axis, crosshair and clock formatters hide the date' + (fmtLeak ? ' (' + fmtLeak + ')' : ''));
    await pg.screenshot({ path: `${SHOTS}/blind-${name}-running.png` });

    await pg.evaluate(() => { if (window.TVUI && TVUI.closePanel) TVUI.closePanel(); });
    await pg.click('#moreBtn');
    await pg.click('#endBtn');
    await pg.waitForSelector('#sumModal[open]', { timeout: 15000 });
    const revealed = await pg.evaluate(() => {
      const R = window.__rt, t = R.S.start;
      return { sub: document.getElementById('sumSub').textContent, cross: R.timeLabel(t), tick: R.tickLabel(t, 2), ended: !!R.S.ended };
    });
    ok(revealed.ended, name + ': End marks the session ended before the summary is drawn');
    ok(YEAR.test(revealed.sub) && /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(revealed.sub), name + ': summary shows the full date (' + revealed.sub + ')');
    ok(YEAR.test(revealed.cross), name + ': crosshair formatter shows the year after End (' + revealed.cross + ')');
    ok(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(revealed.tick), name + ': day mark shows the month after End (' + revealed.tick + ')');
    await pg.screenshot({ path: `${SHOTS}/blind-${name}-summary.png` });
    ok(errs.length === 0, name + ': 0 JS errors' + (errs.length ? ' ' + errs.join(' | ') : ''));
    await pg.context().close();
  }
  await b.close();
  console.log('blind_e2e: all passed');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
