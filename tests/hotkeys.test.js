const { it } = require('node:test');
const assert = require('node:assert/strict');
const HK = require('../docs/hotkeys.js');

it('parses TradingView interval box values (3h, 15, 1D, 2W, 12M, 81)', () => {
  const cases = [
    ['3h', 3 * 3600, '3 hours'],
    ['3H', 3 * 3600, '3 hours'],
    ['15', 15 * 60, '15 minutes'],
    ['1D', 86400, '1 day'],
    ['1d', 86400, '1 day'],
    ['2W', 2 * 7 * 86400, '2 weeks'],
    ['12M', 12 * 30 * 86400, '12 months'],
    ['81', 81 * 60, '81 minutes'],
    ['1', 60, '1 minute'],
    ['1h', 3600, '1 hour'],
  ];
  for (const [txt, sec, hint] of cases) {
    const r = HK.parseIntervalInput(txt);
    assert.equal(r.ok, true, txt + ' ok');
    assert.equal(r.disabled, false, txt + ' enabled');
    assert.equal(r.sec, sec, txt + ' seconds');
    assert.equal(r.hint, hint, txt + ' hint');
  }
});

it('parses second, tick and range interval box values', () => {
  const s = HK.parseIntervalInput('5s');
  assert.equal(s.ok, true); assert.equal(s.sec, 5); assert.match(s.hint, /5 seconds/);
  const t = HK.parseIntervalInput('10T');
  assert.equal(t.ok, true); assert.equal(t.kind, 'tick'); assert.equal(t.id, '10T');
  const r = HK.parseIntervalInput('100R');
  assert.equal(r.ok, true); assert.equal(r.kind, 'range'); assert.equal(r.id, '100R');
});

it('Mac Option shortcuts use the physical key, not the typed character', () => {
  assert.equal(HK.eventKey({ code: 'KeyT', key: '†' }), 't');
  assert.equal(HK.eventKey({ code: 'KeyL', key: '¬' }), 'l');
  assert.equal(HK.eventKey({ code: 'Digit2', key: '2' }), '2');
  assert.equal(HK.eventKey({ code: 'Comma', key: ',' }), ',');
});

it('a bare number means minutes', () => {
  assert.equal(HK.parseIntervalInput('3').sec, 180);
  assert.equal(HK.parseIntervalInput('3m').sec, 180);
  assert.equal(HK.parseIntervalInput('3M').sec, 3 * 30 * 86400);
});
