const { it } = require('node:test');
const assert = require('node:assert/strict');
const TVLAY = require('../docs/layouts.js');

it('layout presets cover 1–8 charts', () => {
  for (const k of ['1','2h','2v','3','4','6','8']) assert.ok(TVLAY.PRESETS[k], k);
  assert.equal(TVLAY.PRESETS['8'].n, 8);
  assert.equal(TVLAY.PRESETS['3'].n, 3);
});

it('compare list starts empty and can add or remove a symbol', () => {
  const settings = { compare: [], look: {}, layoutMode: '1', sync: {} };
  const host = { getSettings: () => settings, saveSettings() {}, insts: () => [{ sym: 'ETHUSDT', name: 'ETH' }] };
  global.document = global.document || { getElementById() { return null; }, addEventListener() {} };
  TVLAY.bind(host);
  TVLAY.addCompare('ETHUSDT');
  assert.equal(TVLAY.compares().length, 1);
  assert.equal(TVLAY.compares()[0].sym, 'ETHUSDT');
  TVLAY.removeCompare('ETHUSDT');
  assert.equal(TVLAY.compares().length, 0);
});
