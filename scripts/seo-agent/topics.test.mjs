import test from 'node:test';
import assert from 'node:assert/strict';
import { pickTopic, dailyPlan, CLIENT_TOPICS, CLIENT_QUESTIONS, MOVER_TOPICS, ROUTE_TOPICS } from './topics.mjs';

test('four articles a day: three for clients, one for movers', () => {
  const plan = dailyPlan(['Lille']);
  assert.equal(plan.length, 4);
  assert.equal(plan.filter((p) => p.audience === 'client').length, 3);
  assert.equal(plan.filter((p) => p.audience === 'mover').length, 1);
});
test('the same day never gets the same topic twice', () => {
  const done = new Set();
  const picked = dailyPlan(['Lille']).map((p) => { const t = pickTopic(p.lanes, done); done.add(t); return t; });
  assert.equal(new Set(picked).size, 4);
  assert.ok(CLIENT_TOPICS.includes(picked[0]) && CLIENT_QUESTIONS.includes(picked[1]) && ROUTE_TOPICS.includes(picked[2]) && MOVER_TOPICS.includes(picked[3]));
});
test('a topic already written is never taken again, whatever its case', () => {
  assert.equal(pickTopic([['Déménagement Nice', 'déménagement angers']], ['déménagement nice']), 'déménagement angers');
  assert.equal(pickTopic([['a'], ['b']], ['a']), 'b');
});
test('nothing is written once every topic is used', () => {
  assert.equal(pickTopic([['a'], ['b']], ['A', 'b ']), null);
});
test('no topic is listed twice', () => {
  const all = [...CLIENT_TOPICS, ...CLIENT_QUESTIONS, ...MOVER_TOPICS, ...ROUTE_TOPICS].map((t) => t.toLowerCase());
  assert.equal(new Set(all).size, all.length);
  assert.equal(ROUTE_TOPICS.length, 55);
});
