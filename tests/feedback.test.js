const test = require('node:test'), assert = require('node:assert/strict');
const F = require('../docs/feedback.js');
const ctx = { symbol: 'BTCUSDT', sessionId: 'BTCUSDT-1765432800', timeframe: '5m', device: { w: 412, h: 915, dpr: 2.6, mobile: true, ua: 'x' }, errors: [{ t: 'now', msg: 'TypeError: boom' }] };

test('report never carries the real session id (it encodes the start time)', () => {
  const r = F.report({ category: 'Data Issue', message: ' gap at open ', rating: 4 }, ctx);
  assert.equal(r.category, 'Data Issue'); assert.equal(r.message, 'gap at open'); assert.equal(r.rating, 4);
  assert.match(r.session, /^s-[0-9a-z]+$/); assert.ok(!JSON.stringify(r).includes('1765432800'));
  assert.equal(r.session, F.hideId('BTCUSDT-1765432800'));   // stable, so reports from one session group together
  assert.equal(r.app.version, F.VERSION); assert.equal(r.errors.length, 1);
  assert.equal(F.report({ category: 'nope', rating: 9 }, ctx).category, 'Bug');
  assert.equal(F.report({ rating: 9 }, ctx).rating, null);
});

test('target detection', () => {
  assert.equal(F.kindOf(''), 'download');
  assert.equal(F.kindOf('https://discord.com/api/webhooks/1/abc'), 'discord');
  assert.equal(F.kindOf('https://api.telegram.org/bot123:ABC/sendMessage'), 'telegram');
  assert.equal(F.kindOf('https://example.com/hook'), 'json');
});

test('Discord and Telegram bodies follow their formats and limits', () => {
  const r = F.report({ category: 'Bug', message: 'x'.repeat(1500), rating: 2 }, ctx);
  const d = F.payload('discord', r);
  assert.ok(d.content.length <= 2000 && d.embeds[0].description.length <= 4096 && d.embeds[0].fields.length <= 25);
  assert.equal(d.embeds[0].fields.find(f => f.name === 'Symbol').value, 'BTCUSDT');
  const t = F.payload('telegram', r, { TELEGRAM_CHAT_ID: '-100' });
  assert.equal(t.chat_id, '-100'); assert.ok(t.text.length <= 4096 && /TypeError: boom/.test(t.text));
});

test('send posts JSON to the webhook', async () => {
  let seen; const ok = await F.send(F.report({ category: 'UX Friction', message: 'hi' }, ctx), { FEEDBACK_WEBHOOK_URL: 'https://discord.com/api/webhooks/1/abc' },
    async (url, o) => { seen = { url, o }; return { ok: true, status: 204 }; });
  assert.equal(ok, 'sent'); assert.equal(seen.o.method, 'POST'); assert.ok(JSON.parse(seen.o.body).embeds);
});
