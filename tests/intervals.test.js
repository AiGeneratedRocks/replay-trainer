const test = require('node:test'), assert = require('node:assert/strict');
const I = require('../docs/intervals.js');
const E = require('../docs/engine.js');

test('TV interval sections and labels match Supercharts', () => {
  const ids = I.SECTIONS.map(s => s.id);
  assert.deepEqual(ids, ['ticks', 'seconds', 'minutes', 'hours', 'days', 'ranges']);
  const mins = I.SECTIONS.find(s => s.id === 'minutes').items.map(x => x.n);
  assert.deepEqual(mins, [1, 2, 3, 5, 10, 15, 30, 45]);
  const hours = I.SECTIONS.find(s => s.id === 'hours').items.map(x => x.n);
  assert.deepEqual(hours, [1, 2, 3, 4]);
  const days = I.SECTIONS.find(s => s.id === 'days').items.map(x => x.label);
  assert.deepEqual(days, ['1D', '1W', '1M', '3M', '6M', '12M']);
  assert.equal(I.SECTIONS.find(s => s.id === 'ticks').avail, true);
  assert.equal(I.SECTIONS.find(s => s.id === 'seconds').avail, true);
  assert.equal(I.SECTIONS.find(s => s.id === 'ranges').avail, true);
  assert.equal(I.name(81 * 60), '81m');
  assert.equal(I.name(9 * 3600), '9h');
  assert.equal(I.name(3 * 86400), '3D');
  assert.equal(I.name(3 * I.MONTH), '3M');
});

test('BNC custom intervals parse and aggregate from 1-minute bars', () => {
  for (const [txt, sec] of [['9m', 540], ['27m', 1620], ['81m', 4860], ['3h', 10800], ['9h', 32400], ['3D', 259200]]) {
    assert.equal(E.parseTf(txt), sec, txt);
  }
  const bars = [];
  for (let i = 0; i < 81; i++) bars.push({ t: 1000 * 86400 + i * 60, o: i, h: i + 1, l: i - 1, c: i, v: 1 });
  const a = E.aggregate(bars, E.parseTf('27m'));
  assert.ok(a.length >= 3);
  assert.equal(a[0].o, bars[0].o);
});

test('favourites, hide, custom, and collapse are stored on the menu state', () => {
  let st = I.loadMenu(null);
  assert.ok(st.fav.includes(60));
  st = I.toggleFav(st, 540);
  assert.ok(st.fav.includes(540));
  st = I.addCustom(st, E.parseTf('81m'));
  assert.ok(st.custom.includes(4860) && st.fav.includes(4860));
  st = I.toggleSection(st, 'minutes');
  assert.equal(st.collapsed.minutes, true);
  const nine = I.SECTIONS.find(s => s.id === 'minutes').items.find(x => x.n === 1);
  st = I.hideItem(st, I.itemKey(nine));
  assert.ok(!I.visibleItems(I.SECTIONS.find(s => s.id === 'minutes'), st).some(x => x.n === 1));
});

test('SECONDS, TICKS and RANGES are available', () => {
  const ids = I.SECTIONS.map(s => s.id + ':' + s.avail);
  assert.ok(I.SECTIONS.find(s => s.id === 'seconds').avail);
  assert.ok(I.SECTIONS.find(s => s.id === 'ticks').avail);
  assert.ok(I.SECTIONS.find(s => s.id === 'ranges').avail);
  const five = I.find(5);
  assert.equal(five.sec, 5);
  assert.equal(I.name(5), '5s');
  assert.equal(I.name('10T'), '10T');
  let st = I.loadMenu({});
  st = I.addCustom(st, '15s');
  assert.ok(st.custom.includes('15s'));
  st = I.toggleFav(st, '10T');
  assert.ok(st.fav.includes('10T'));
});
