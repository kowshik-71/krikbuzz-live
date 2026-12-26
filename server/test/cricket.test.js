// Cricket rules and statistics. No database or external API needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { apply } = require('../simulator');
const { answerFrom, guessIntent } = require('../bot');

const start = (overrides = {}) => ({
  seq: 0, innings: 1, target: null, runs: 0, legal: 0,
  wickets: 0, striker: 0, nonStriker: 1, ...overrides,
});
const ball = (seq, overrides = {}) => ({
  seq, innings: 1, over_no: 1, ball_no: seq, batter: 'Arjun', bowler: 'Lokesh',
  runs: 0, extra_type: null, extra_runs: 0, is_wicket: false, ...overrides,
});

test('extras add to score without consuming legal balls', () => {
  const state = start();
  apply(state, ball(1, { extra_type: 'wide', extra_runs: 1 }));
  apply(state, ball(2, { extra_type: 'noball', extra_runs: 1, runs: 4 }));
  assert.equal(state.runs, 6);
  assert.equal(state.legal, 0);
});

test('odd runs and the end of an over change strike', () => {
  const state = start();
  apply(state, ball(1, { runs: 1 }));
  assert.equal(state.striker, 1);
  state.legal = 5;
  apply(state, ball(6));
  assert.equal(state.striker, 0);
  assert.equal(state.legal, 6);
});

test('a wicket is counted and a new batter comes in', () => {
  const state = start();
  apply(state, ball(1, { is_wicket: true }));
  assert.equal(state.wickets, 1);
  assert.equal(state.striker, 2);
});

test('twenty overs set the chase target and reset innings totals', () => {
  const state = start({ legal: 119, runs: 149, wickets: 5 });
  apply(state, ball(120, { runs: 4 }));
  assert.equal(state.innings, 2);
  assert.equal(state.target, 154);
  assert.equal(state.runs, 0);
  assert.equal(state.legal, 0);
  assert.equal(state.wickets, 0);
});

test('all out sets a target even before the over limit', () => {
  const state = start({ legal: 42, runs: 67, wickets: 9 });
  apply(state, ball(43, { is_wicket: true }));
  assert.equal(state.innings, 2);
  assert.equal(state.target, 68);
  assert.equal(state.wickets, 0);
});

test('a successful chase starts the next match innings', () => {
  const state = start({ innings: 2, target: 101, runs: 99, legal: 80 });
  apply(state, ball(81, { innings: 2, runs: 2 }));
  assert.equal(state.innings, 3);
  assert.equal(state.target, null);
  assert.equal(state.runs, 0);
});

test('the chase continues until the target is reached', () => {
  const state = start({ innings: 2, target: 101, runs: 98, legal: 70 });
  apply(state, ball(71, { innings: 2, runs: 2 }));
  assert.equal(state.innings, 2);
  assert.equal(state.runs, 100);
  apply(state, ball(72, { innings: 2, runs: 1 }));
  assert.equal(state.innings, 3);
});

test('a ball from a completed innings does not change current totals', () => {
  const state = start({ innings: 2, target: 80, runs: 5, legal: 2 });
  apply(state, ball(3, { innings: 1, runs: 6 }));
  assert.equal(state.runs, 5);
  assert.equal(state.legal, 2);
});

test('player batting stats exclude wides from balls faced', () => {
  const balls = [ball(1, { runs: 4 }), ball(2, { extra_type: 'wide', extra_runs: 1 }), ball(3, { runs: 2 })];
  assert.equal(answerFrom(balls, 'player', 'Arjun'), 'Arjun: 6 runs off 2 balls, not out.');
});

test('player bowling figures', () => {
  const balls = [ball(1, { runs: 2 }), ball(2, { is_wicket: true })];
  assert.equal(answerFrom(balls, 'player', 'Lokesh'), 'Lokesh: 1 wicket(s), 2 run(s) given.');
});

test('statistics reflect stored runs, extras and wickets', () => {
  const balls = [ball(1, { runs: 4 }), ball(2, { runs: 6 }),
    ball(3, { extra_type: 'wide', extra_runs: 1 }), ball(4, { is_wicket: true })];
  assert.equal(answerFrom(balls, 'score'), 'Innings 1: 11/1 in 0.3 overs.');
  assert.equal(answerFrom(balls, 'boundaries'), '1 four(s) and 1 six(es) in innings 1.');
  assert.equal(answerFrom(balls, 'last_wicket'), 'Arjun was out, bowled by Lokesh.');
  assert.equal(guessIntent('What is the run rate?'), 'run_rate');
});