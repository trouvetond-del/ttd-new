import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_PLAN, dueSlots } from './plan.mjs';
test('four posts a day: three for clients, one for movers, each slot unique', () => {
  assert.equal(DAILY_PLAN.length, 4);
  assert.equal(DAILY_PLAN.filter(s => s.kind === 'article_client').length, 3);
  assert.equal(DAILY_PLAN.filter(s => s.kind === 'article_mover').length, 1);
  assert.equal(new Set(DAILY_PLAN.map(s => `${s.kind}:${s.no}`)).size, 4);
  assert.ok(DAILY_PLAN.every(s => s.kind.startsWith('article')));
});
test('posts are spread over the day and a late run catches up', () => {
  assert.equal(dueSlots(7).length, 0);
  assert.equal(dueSlots(8).length, 1);
  assert.equal(dueSlots(12).length, 2);
  assert.equal(dueSlots(23).length, 4);
});
