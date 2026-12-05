// docs/app.js esc() and dataOverrideOk(): checked by extracting the source, since app.js runs only in a browser.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../docs/app.js'), 'utf8');
const escSrc = src.match(/const esc = s => [^\n]+/)[0];
const esc = new Function(escSrc + '; return esc;')();
const okSrc = src.match(/function dataOverrideOk\(b\) \{[\s\S]*?\n\}/)[0];
const dataOverrideOk = (b, href) => new Function('location', 'URL', okSrc + '; return dataOverrideOk;')(new URL(href), URL)(b);

test('esc escapes & < > " and \'', () => {
  assert.strictEqual(esc(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.strictEqual(esc(5), '5');
});
test('?data= accepts this site and the official data host only', () => {
  const h = 'https://steadwellsupply.com/';
  assert.ok(dataOverrideOk('data/', h)); assert.ok(dataOverrideOk('/data/', h));
  assert.ok(dataOverrideOk('https://data.steadwellsupply.com/', h));
  assert.ok(!dataOverrideOk('https://evil.example/', h)); assert.ok(!dataOverrideOk('//evil.example/x/', h));
  assert.ok(!dataOverrideOk('http://data.steadwellsupply.com/', h)); assert.ok(!dataOverrideOk('javascript:alert(1)', h));
  assert.ok(dataOverrideOk('http://localhost:8000/data/', 'http://localhost:8000/'));
});
