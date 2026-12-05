// worker/index.js: headers, nonce, /api placeholders, cache rules. Uses a fake ASSETS binding with the real docs/ files.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const DOCS = path.join(__dirname, '../docs');
let W;
const env = { RT_BUILD: 'test', ASSETS: { seen: [], async fetch(req) { const p = new URL(req.url).pathname; this.seen.push(p); const f = path.join(DOCS, p); if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('nope', { status: 404 }); return new Response(fs.readFileSync(f), { status: 200, headers: { ETag: '"x"', 'Content-Type': 'text/html' } }); } } };
const get = (p, m) => W.default.fetch(new Request('https://replay-trainer.example.workers.dev' + p, { method: m || 'GET' }), env);
test.before(async () => { W = await import('../worker/index.js'); });

test('GET /api/health is JSON with security headers', async () => {
  const r = await get('/api/health'); const j = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(j.ok, true);
  assert.ok(r.headers.get('strict-transport-security')); assert.ok(r.headers.get('content-security-policy')); assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  assert.strictEqual(r.headers.get('cache-control'), 'no-store');
});
test('POST /api/health is 405 and other /api routes are 501', async () => {
  assert.strictEqual((await get('/api/health', 'POST')).status, 405);
  const r = await get('/api/auth/login'); assert.strictEqual(r.status, 501); assert.strictEqual((await r.json()).error, 'not_implemented');
});
test('/ serves index.html with a nonce on every inline script and no unsafe-inline scripts', async () => {
  const r = await get('/'); const html = await r.text(), c = r.headers.get('content-security-policy');
  const nonce = c.match(/'nonce-([^']+)'/)[1];
  const inline = html.match(/<script(?![^>]*\bsrc=)[^>]*>/gi);
  assert.ok(inline.length >= 2); for (const t of inline) assert.ok(t.includes(`nonce="${nonce}"`), t);
  assert.ok(!/script-src[^;]*unsafe-inline/.test(c)); assert.strictEqual(r.headers.get('etag'), null); assert.strictEqual(r.headers.get('cache-control'), 'no-cache');
  assert.ok(html.includes('rt-build:'));
});
test('addNonce leaves external scripts alone', () => {
  assert.strictEqual(W.addNonce('<script src="app.js"></script><script>x</script>', 'n'), '<script src="app.js"></script><script nonce="n">x</script>');
});
test('cache rules', () => {
  assert.match(W.cacheControlFor('/ui/main-ABC123.js'), /immutable/);
  for (const p of ['/ui/main.js', '/ui/precache.js', '/app.js', '/sw.js', '/index.html']) assert.strictEqual(W.cacheControlFor(p), 'no-cache', p);
});
test('missing files are real 404s, not index.html', async () => {
  const r = await get('/data/NOPE/2020-01-01.json.gz'); assert.strictEqual(r.status, 404);
});
test('www redirects to the apex', async () => {
  const r = await W.default.fetch(new Request('https://www.steadwellsupply.com/x?y=1'), env);
  assert.strictEqual(r.status, 301); assert.strictEqual(r.headers.get('location'), 'https://steadwellsupply.com/x?y=1');
});
test('CSP connect-src covers the data host and the cloud sync host', () => {
  const c = W.csp(null), dc = fs.readFileSync(path.join(DOCS, 'data-config.js'), 'utf8'), cfg = fs.readFileSync(path.join(DOCS, 'config.js'), 'utf8');
  assert.ok(c.includes(new URL(dc.match(/https:\/\/data\.[^'"\s]+/)[0]).origin));
  assert.ok(c.includes(new URL(cfg.match(/url: '([^']+)'/)[1]).origin));
});

test('config.js is generated: local-only without secrets, opt-in with them', async () => {
  const w = W;
  const vm = require('node:vm');
  const run = (env, search, stored) => { const store = new Map(stored ? [['rt.cloudProfile', stored]] : []);
    const ctx = { URLSearchParams, globalThis: {} }; vm.runInNewContext(w.configJs(env), ctx);
    return ctx.globalThis.RT_CLOUD_PICK(search, { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }).cfg; };
  assert.equal(run({}, '?profile=caleb').profile, 'local');
  assert.equal(run({ TURSO_URL: 'https://x', TURSO_TOKEN: 't' }, '').profile, 'local');
  assert.deepEqual(run({ TURSO_URL: 'https://x', TURSO_TOKEN: 't' }, '?profile=caleb'), { url: 'https://x', token: 't', profile: 'caleb' });
  const res = await w.default.fetch(new Request('https://a.workers.dev/config.js'), { ASSETS: { fetch: () => { throw new Error('no'); } } });
  assert.equal(res.status, 200); assert.match(res.headers.get('cache-control'), /no-store/);
});

test('/data/* is proxied to the R2 bucket', async () => {
  const seen = []; const orig = globalThis.fetch;
  globalThis.fetch = async (u) => { seen.push(String(u)); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  try {
    const r = await W.default.fetch(new Request('https://a.workers.dev/data/index.json?x=1'), env);
    assert.equal(r.status, 200); assert.deepEqual(seen, ['https://data.steadwellsupply.com/index.json?x=1']);
    const d = await W.default.fetch(new Request('https://a.workers.dev/data/BTCUSDT/2026-01-02.json.gz'), env);
    assert.match(d.headers.get('cache-control'), /immutable/);
  } finally { globalThis.fetch = orig; }
});
