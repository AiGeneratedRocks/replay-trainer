// The order ticket must accept clicks at the moment Buy counts as clickable
// (visible, __rt set, and no [data-ticket-pending]), before React hydrates,
// and the same controls must still work after hydration without moving the ticket.
const { chromium } = require('playwright'), assert = require('assert');
const URL = process.env.URL || 'http://localhost:8777';
const ok = (c, m) => { assert.ok(c, m); console.log('PASS', m); };

function boxOf(b) {
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) };
}

async function run(browser, name, viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.__rtHoldTicket = true;
    window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'ticket-early' };
    // This test is about prerender/hydration layout, not the archive. Pin the bundled
    // docs/data so a slow R2 index.json cannot resize the ticket between the two measurements.
    window.RT_DATA_OVERRIDE = { ONLINE_MODE: false, DATA_BASE_URL: 'data/' };
    localStorage.setItem('rt.settings', JSON.stringify({ side: true }));
    window.typeInto = (id, value) => {
      const el = document.getElementById(id);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
      el.dispatchEvent(new InputEvent('input', { bubbles: true }));
      return el;
    };
  });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e.message || e)));
  pg.on('console', (m) => {
    const text = m.text();
    if (m.type() === 'error' || /hydration/i.test(text)) errs.push(text);
  });
  await pg.goto(URL, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => {
    const buy = document.getElementById('buy');
    if (!buy || !window.__rt || document.querySelector('[data-ticket-pending]')) return false;
    const r = buy.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }, null, { timeout: 20000 });
  const early = await pg.evaluate(() => {
    document.querySelector('#ordType [data-ot="limit"]').click();
    const size = window.typeInto('size', '2.5');
    size.focus();
    size.setSelectionRange(1, 1);
    const price = document.getElementById('priceField');
    const box = document.getElementById('ticket-root').getBoundingClientRect();
    const saved = JSON.parse(localStorage.getItem('rt.settings') || '{}');
    return {
      type: window.__rt.settings.ord.type,
      size: window.__rt.settings.ord.size,
      savedType: saved.ord && saved.ord.type,
      savedSize: saved.ord && saved.ord.size,
      hidden: !price || price.hidden || price.hasAttribute('hidden'),
      value: size.value,
      caret: size.selectionStart,
      hydrated: window.__rtTicketHydrated === true,
      box: { x: box.x, y: box.y, w: box.width, h: box.height },
    };
  });
  ok(early.hydrated === false, name + ' Limit click happened before React hydrated');
  ok(early.type === 'limit' && !early.hidden && early.savedType === 'limit', name + ' Limit is live when Buy is clickable (' + JSON.stringify(early) + ')');
  ok(early.size === 2.5 && early.savedSize === 2.5 && early.value === '2.5', name + ' typed size stuck (' + JSON.stringify(early) + ')');
  const clipOf = () => pg.evaluate(() => {
    function inside(btn, px) {
      const b = btn.getBoundingClientRect(), p = px.getBoundingClientRect();
      return { top: Math.round(p.top - b.top), bottom: Math.round(b.bottom - p.bottom), size: getComputedStyle(px).fontSize };
    }
    return {
      sell: inside(document.getElementById('sell'), document.querySelector('#sell [data-text="sellLabel"]')),
      buy: inside(document.getElementById('buy'), document.querySelector('#buy [data-text="buyLabel"]')),
      family: getComputedStyle(document.getElementById('sEquity')).fontFamily,
    };
  });
  const earlyClip = await clipOf();
  await pg.waitForFunction(() => window.__rtReleaseTicket || window.__rtTicketHydrated === true, null, { timeout: 20000 });
  await pg.evaluate(() => { if (window.__rtReleaseTicket) window.__rtReleaseTicket(); });
  await pg.waitForFunction(() => window.__rtTicketHydrated === true, null, { timeout: 20000 });
  await pg.waitForFunction(() => [...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => /\/ui\/main-.*\.css/.test(l.href)), null, { timeout: 20000 });
  const mid = await pg.evaluate(() => {
    const size = document.getElementById('size');
    const box = document.getElementById('ticket-root').getBoundingClientRect();
    return {
      caret: document.activeElement === size ? size.selectionStart : -1,
      value: size.value,
      box: { x: box.x, y: box.y, w: box.width, h: box.height },
    };
  });
  const later = await pg.evaluate(() => {
    const price = document.getElementById('priceField');
    const size = window.typeInto('size', '3');
    size.focus();
    document.querySelector('#ordType [data-ot="stop"]').click();
    const saved = JSON.parse(localStorage.getItem('rt.settings') || '{}');
    return {
      type: window.__rt.settings.ord.type,
      size: window.__rt.settings.ord.size,
      savedType: saved.ord && saved.ord.type,
      savedSize: saved.ord && saved.ord.size,
      hidden: !price || price.hidden || price.hasAttribute('hidden'),
    };
  });
  const before = boxOf(early.box), after = boxOf(mid.box);
  ok(before.x === after.x && before.y === after.y && before.w === after.w && before.h === after.h, name + ' ticket box stayed put (' + JSON.stringify(before) + ' -> ' + JSON.stringify(after) + ')');
  const laterClip = await clipOf();
  for (const side of ['sell', 'buy']) {
    ok(earlyClip[side].top >= 2 && earlyClip[side].bottom >= 2, name + ' ' + side + ' price fully inside the button (' + JSON.stringify(earlyClip[side]) + ')');
    ok(earlyClip[side].size === '16px', name + ' ' + side + ' label is 16px (' + earlyClip[side].size + ')');
    ok(laterClip[side].top === earlyClip[side].top && laterClip[side].bottom === earlyClip[side].bottom && laterClip[side].size === earlyClip[side].size, name + ' ' + side + ' price box survived the stylesheet (' + JSON.stringify(earlyClip[side]) + ' -> ' + JSON.stringify(laterClip[side]) + ')');
  }
  ok(earlyClip.family === laterClip.family, name + ' ticket font stayed (' + earlyClip.family + ' -> ' + laterClip.family + ')');
  ok(later.type === 'stop' && !later.hidden && later.savedType === 'stop' && later.size === 3 && later.savedSize === 3, name + ' controls still work after hydration (' + JSON.stringify(later) + ')');
  ok(mid.caret === 1 && mid.value === '2.5', name + ' caret survived hydration (' + mid.caret + ', ' + mid.value + ')');
  ok(!errs.length, name + ' no page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  await run(browser, 'desktop', { width: 1440, height: 900 }, false);
  await run(browser, 'phone', { width: 412, height: 915 }, true);
  await browser.close();
  console.log('ticket early E2E PASSED at', URL);
})().catch((e) => { console.error('TICKET EARLY FAIL', e); process.exit(1); });
