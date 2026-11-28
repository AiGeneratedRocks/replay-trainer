const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../docs/analytics.js');
const t = (pnl, i, o) => Object.assign({ pnl, entryTime: i * 3600, exitTime: i * 3600 + 600, sym: 'X', side: 'long', r: pnl / 10 }, o || {});
test('core stats: win rate, expectancy, profit factor, streaks, drawdown, hold', () => {
  const s = A.stats([t(10, 1), t(-5, 2), t(-5, 3), t(20, 4), t(-10, 5), t(5, 6)]);
  assert.equal(s.n, 6); assert.equal(s.winRate, 0.5); assert.equal(s.net, 15); assert.equal(s.expectancy, 2.5);
  assert.equal(s.pf, 35 / 20); assert.equal(s.maxLossStreak, 2); assert.equal(s.maxWinStreak, 1); assert.equal(s.maxDD, 10);
  assert.equal(s.avgHold, 600); assert.equal(s.avgWin, 35 / 3); assert.equal(s.avgLoss, -20 / 3); assert.equal(s.expR, 0.25); assert.equal(s.curStreak, 1);
  assert.deepEqual(s.curve, [10, 5, 0, 20, 10, 15]);
});
test('breakdowns by setup / hour / mistake, and filters', () => {
  const tags = { 1: { setup: 'Breakout', mistakes: ['Early entry'] }, 2: { setup: 'Breakout' }, 3: { setup: 'Pullback', mistakes: ['Early entry', 'Moved stop'] } };
  const tr = [t(10, 1, { id: 1 }), t(-4, 2, { id: 2, sym: 'Y' }), t(6, 3, { id: 3, side: 'short' }), t(-1, 4, { id: 4 })], tagOf = x => tags[x.id] || {};
  const s = A.stats(tr, { tagOf });
  const bo = s.by.setup.find(x => x.key === 'Breakout'); assert.equal(bo.n, 2); assert.equal(bo.net, 6); assert.equal(bo.winRate, 0.5);
  assert.ok(s.by.setup.find(x => x.key === '(untagged)'));
  assert.equal(s.by.mistake.find(x => x.key === 'Early entry').n, 2);
  assert.deepEqual(s.by.hour.map(x => x.key), [1, 2, 3, 4]);
  assert.equal(A.filter(tr, { setup: 'Breakout' }, tagOf).length, 2);
  assert.equal(A.filter(tr, { result: 'win', side: 'long' }, tagOf).length, 1);
  assert.equal(A.filter(tr, { sym: 'Y' }, tagOf).length, 1);
  assert.equal(A.filter(tr, { mistake: 'Moved stop' }, tagOf)[0].id, 3);
});
test('empty input is safe', () => { const s = A.stats([]); assert.equal(s.n, 0); assert.equal(s.winRate, 0); assert.equal(s.pf, 0); });
