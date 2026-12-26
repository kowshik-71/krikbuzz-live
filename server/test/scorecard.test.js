const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulator } = require('../simulator');

test('a simulated wicket stores its dismissal and broadcasts the same details', async (t) => {
  const randomValues = [0.06, 0.1, 0.3];
  t.mock.method(Math, 'random', () => randomValues.shift() ?? 0);
  let insert, broadcast;
  const pool = {
    async query(sql, values) {
      if (sql.includes('INSERT INTO balls')) insert = values;
      return { rows: [] };
    },
  };
  const simulator = await createSimulator(pool, (id, ball) => { broadcast = { id, ball }; });
  const ball = await simulator.bowlNext();
  assert.equal(ball.is_wicket, true);
  assert.equal(ball.batter, 'Vaibhav Sooryavanshi');
  assert.equal(ball.bowler, 'Blair Tickner');
  assert.equal(ball.dismissal, 'c Tim Seifert b Blair Tickner');
  assert.equal(insert[11], ball.dismissal);
  assert.equal(broadcast.id, 'demo');
  assert.deepEqual(broadcast.ball, ball);
});

test('the next delivery brings in the next batter after a wicket', async (t) => {
  const randomValues = [0.06, 0.1, 0.7, 0.2, 0.2];
  t.mock.method(Math, 'random', () => randomValues.shift() ?? 0);
  const simulator = await createSimulator({ query: async () => ({ rows: [] }) });
  const wicket = await simulator.bowlNext();
  const next = await simulator.bowlNext();
  assert.equal(wicket.dismissal, 'b Blair Tickner');
  assert.equal(next.seq, wicket.seq + 1);
  assert.equal(next.batter, 'Ishan Kishan');
  assert.equal(next.dismissal, null);
});
