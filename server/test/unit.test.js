const test = require('node:test');
const assert = require('node:assert');
const { apply } = require('../simulator');
const { answerFrom, guessIntent } = require('../ai');
const { isRateLimited, isAbusive } = require('../chat');

const ball = (seq, extra = {}) => ({
  seq, innings: 1, batter: 'Arjun', bowler: 'Jay', runs: 0,
  extra_type: null, extra_runs: 0, is_wicket: false, ...extra,
});
const start = () => ({ seq: 0, innings: 1, legal: 0, wickets: 0, striker: 0, nonStriker: 1 });

test('wide does not count as a legal ball', () => {
  const state = start();
  apply(state, ball(1, { extra_type: 'wide', extra_runs: 1 }));
  assert.strictEqual(state.legal, 0);
});

test('innings changes after 10 wickets', () => {
  const state = start();
  for (let i = 1; i <= 10; i++) apply(state, ball(i, { is_wicket: true }));
  assert.strictEqual(state.innings, 2);
});

test('score answer comes from stored balls', () => {
  const balls = [ball(1, { runs: 4 }), ball(2, { extra_type: 'wide', extra_runs: 1 })];
  assert.strictEqual(answerFrom(balls, 'score'), 'Innings 1: 5/0 in 0.1 overs.');
});

test('unknown questions are refused', () => {
  assert.strictEqual(guessIntent('who will win?'), 'unsupported');
  assert.match(answerFrom([ball(1)], 'unsupported'), /can't answer/);
});

test('sixth message within 10 seconds is limited', () => {
  for (let i = 0; i < 5; i++) assert.strictEqual(isRateLimited('u1'), false);
  assert.strictEqual(isRateLimited('u1'), true);
});

test('abusive text is blocked', async () => {
  assert.strictEqual(await isAbusive('you idiot'), true);
});