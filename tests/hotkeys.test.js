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

it('marks tick, second and range intervals as disabled', () => {
  for (const txt of ['5s', '1s', '100t', '100T', '10R']) {
    const r = HK.parseIntervalInput(txt);
    assert.equal(r.ok, false, txt);
    assert.equal(r.disabled, true, txt + ' disabled');
    assert.ok(/do not have|need /.test(r.hint), txt + ' ' + r.hint);
  }
});

it('a bare number means minutes', () => {
  assert.equal(HK.parseIntervalInput('3').sec, 180);
  assert.equal(HK.parseIntervalInput('3m').sec, 180);
  assert.equal(HK.parseIntervalInput('3M').sec, 3 * 30 * 86400);
});
