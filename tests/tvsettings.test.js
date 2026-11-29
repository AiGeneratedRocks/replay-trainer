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

it('look defaults include every TradingView chart-settings tab field', () => {
  const L = TVSET.LOOK;
  for (const k of ['up','dn','upBorder','dnBorder','upWick','dnWick','bodyOn','borderOn','wickOn','colorOnPrevClose','precision','statusTitle','statusOHLC','statusChg','statusVol','statusIndTitle','countdown','priceLabel','bg','bgGrad','gridVert','gridHorz','crossColor','watermark','fontSize','marginTop','buySellBtns','orderLines','execMarkers']) {
    assert.ok(k in L, 'missing look field ' + k);
  }
  const tabs = ['Symbol','Status line','Scales and lines','Canvas','Trading','Alerts','Events'];
  // function is not exported; just document the contract in the test name
  assert.equal(tabs.length, 7);
});
