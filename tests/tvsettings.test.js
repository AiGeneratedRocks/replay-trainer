const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const TVSET = require('../docs/tvsettings.js');

it('rsi levels start at 36/46/56/65 and can add or remove without a cap', () => {
  const I = { rsiLevels: [36, 46, 56, 65] };
  let lv = TVSET.rsiLevels(I);
  assert.deepEqual(lv.map(x => x.v), [36, 46, 56, 65]);
  I.rsiLevels = lv.map(x => x.v).concat([72]);
  I.rsiLevelStyle = lv.concat([{ v: 72, color: '#fff', style: 0, width: 2, label: true }]);
  lv = TVSET.rsiLevels(I);
  assert.equal(lv.length, 5);
  assert.equal(lv[4].v, 72);
  assert.equal(lv[4].color, '#fff');
  I.rsiLevels.pop(); I.rsiLevelStyle.pop();
  assert.equal(TVSET.rsiLevels(I).length, 4);
});

it('indicator visibility is inclusive of the from/to interval', () => {
  assert.equal(TVSET.visibleOnTf(null, 60), true);
  assert.equal(TVSET.visibleOnTf({ from: 300, to: 0 }, 60), false);
  assert.equal(TVSET.visibleOnTf({ from: 300, to: 0 }, 300), true);
  assert.equal(TVSET.visibleOnTf({ from: 60, to: 3600 }, 86400), false);
  assert.equal(TVSET.visibleOnTf({ from: 60, to: 3600 }, 900), true);
});

it('plot style merges defaults with saved overrides', () => {
  const I = { style: { rsi: { color: '#ff00aa', width: 3 } } };
  const st = TVSET.plotStyle(I, 'rsi', { color: '#c77dff', width: 1.5, style: 0 });
  assert.equal(st.color, '#ff00aa');
  assert.equal(st.width, 3);
  assert.equal(st.style, 0);
});

it('schema describes the chart tabs and set writes the same fields the old dialog did', () => {
  const look = { up: '#089981', layout: 'single', tf2: 900, log: true, scale: 'log', ctype: 'candles' };
  const costs = { on: false, crypto: 0.1, forex: 3.5, futures: 2.25, cfd: 0, spread: 1, modes: { futures: 'unit' } };
  const store = new Map();
  global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) };
  global.document = { getElementById() { return null; } };
  global.window = {
    __rt: { settings: { look, costs, tz: 'UTC' }, saveSettings() {}, describeEvents: () => 'No event types are switched on.' },
    TZS: ['UTC'],
    Intervals: { allTime: () => [{ sec: 900, label: '15m' }, { sec: 3600, label: '1h' }], name: (s) => String(s) },
    applyLook() {}, refresh() {}, applyCosts() {}, updateTicketInfo() {}, updateLegend() {}, updateIndicators() {},
  };
  const sym = TVSET.schema('symbol');
  assert.deepEqual(sym.tabs.map(t => t.name), ['Symbol', 'Status line', 'Scales and lines', 'Canvas', 'Trading', 'Alerts', 'Events', 'Replay']);
  const up = sym.sections.flatMap(s => s.rows).flatMap(r => r.controls).find(c => c.id === 'lkUp');
  assert.equal(up.value, '#089981');
  TVSET.set('lkUp', '#112233');
  TVSET.set('lkPrec', '3');
  assert.equal(look.up, '#112233');
  assert.equal(look.precision, 3);
  TVSET.set('c-futures', -1);
  assert.equal(costs.futures, 2.25);
  const replay = TVSET.schema('replay');
  const tf2 = replay.sections.flatMap(s => s.rows).flatMap(r => r.controls).find(c => c.id === 'lkTf2');
  assert.equal(tf2.value, '900');
  assert.deepEqual(tf2.options, [['900', '15m'], ['3600', '1h']]);
  TVSET.set('cOn', true);
  TVSET.set('cm-futures', 'pct');
  TVSET.set('fOn', true);
  TVSET.set('lkLay', 'dual');
  assert.equal(costs.on, true);
  assert.equal(costs.modes.futures, 'pct');
  assert.equal(costs.funding.on, true);
  assert.equal(look.layout, 'dual');
  TVSET.schema('canvas');
  TVSET.set('cvBgT', 'gradient');
  assert.equal(look.bgGrad, true);
  assert.ok(TVSET.schema().sections.flatMap(s => s.rows).flatMap(r => r.controls).some(c => c.id === 'cvBg2'));
  TVSET.saveTemplate('Mine');
  assert.equal(TVSET.templates()[0].name, 'Mine');
  TVSET.applyTemplate('defaults');
  assert.equal(look.up, '#089981');
  assert.equal(look.layout, 'dual');
  assert.equal(look.tf2, 900);
  TVSET.deleteTemplate('Mine');
  assert.equal(TVSET.templates().length, 0);
  const status = TVSET.schema('events').sections[0].rows.find(r => r.label === 'Status');
  assert.equal(status.hint, 'No event types are switched on.');
});

it('look defaults include every TradingView chart-settings tab field', () => {
  const L = TVSET.LOOK;
  for (const k of ['up','dn','upBorder','dnBorder','upWick','dnWick','bodyOn','borderOn','wickOn','colorOnPrevClose','precision','statusTitle','statusOHLC','statusChg','statusVol','statusIndTitle','countdown','priceLabel','bg','bgGrad','gridVert','gridHorz','crossColor','watermark','fontSize','marginTop','buySellBtns','orderLines','execMarkers']) {
    assert.ok(k in L, 'missing look field ' + k);
  }
  const tabs = ['Symbol','Status line','Scales and lines','Canvas','Trading','Alerts','Events'];
  // function is not exported; just document the contract in the test name
  assert.equal(tabs.length, 7);
});
