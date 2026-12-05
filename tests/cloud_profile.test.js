// docs/config.js: visitors are local-only unless this device opted into a profile with ?profile=<name>.
const test = require('node:test'), assert = require('node:assert');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const ctx = { URLSearchParams }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../docs/config.js'), 'utf8'), ctx);
const pick = ctx.RT_CLOUD_PICK;
const store = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };

test('fresh visitor is local-only (no url, no token)', () => {
  const r = pick('', store());
  assert.strictEqual(r.cfg.token, ''); assert.strictEqual(r.cfg.url, ''); assert.strictEqual(r.changed, false);
});
test('?profile=caleb opts this device in and is remembered', () => {
  const s = store();
  const r = pick('?profile=caleb', s);
  assert.strictEqual(r.cfg.profile, 'caleb'); assert.ok(r.cfg.token.length > 20); assert.ok(r.cfg.url.startsWith('https://')); assert.strictEqual(r.changed, true);
  const again = pick('', s);
  assert.strictEqual(again.cfg.profile, 'caleb'); assert.strictEqual(again.changed, false);
});
test('?profile=off turns sync back off', () => {
  const s = store(); pick('?profile=caleb', s);
  const r = pick('?profile=off', s);
  assert.strictEqual(r.cfg.token, ''); assert.strictEqual(s.getItem('rt.cloudProfile'), null);
});
test('invalid profile names are ignored', () => {
  const s = store();
  for (const bad of ['../x', 'a b', '<script>', 'x'.repeat(41)]) assert.strictEqual(pick('?profile=' + encodeURIComponent(bad), s).cfg.token, '');
  s.setItem('rt.cloudProfile', '"><img>'); assert.strictEqual(pick('', s).cfg.token, '');
});
test('storage errors fall back to local-only', () => {
  const r = pick('?profile=caleb', { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() {} });
  assert.strictEqual(r.cfg.token, '');
});
