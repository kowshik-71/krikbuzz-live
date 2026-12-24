// Always-live demo match: bowls one ball at a time, forever
const MATCH_ID = 'demo';
const TEAMS = [
  ['Arjun', 'Rahul', 'Vikram', 'Sai', 'Kiran', 'Ravi', 'Teja', 'Manoj', 'Naveen', 'Suresh', 'Ajay'],
  ['Rohan', 'Imran', 'Deepak', 'Nikhil', 'Farhan', 'Gopal', 'Harsha', 'Irfan', 'Jay', 'Karthik', 'Lokesh'],
];

const batting = (innings) => TEAMS[(innings - 1) % 2];
const bowling = (innings) => TEAMS[innings % 2];
const newInnings = (innings) => ({
  innings, legal: 0, wickets: 0, striker: 0, nonStriker: 1,
});

// Moves the match state forward by one ball
function apply(state, ball) {
  state.seq = ball.seq;
  const ran = ball.extra_type ? 0 : ball.runs;
  if (ran % 2 === 1) [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
  if (ball.is_wicket) {
    state.wickets++;
    const out = batting(state.innings).indexOf(ball.batter);
    const next = state.wickets + 1;
    if (state.striker === out) state.striker = next;
    else state.nonStriker = next;
  }
  if (!ball.extra_type) {
    state.legal++;
    if (state.legal % 6 === 0) [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
  }
  // Innings over: 20 overs or 10 wickets. Innings number keeps increasing.
  if (state.legal === 120 || state.wickets === 10) {
    Object.assign(state, newInnings(state.innings + 1));
  }
}

function nextBall(state) {
  const r = Math.random();
  let runs = 0, extraType = null, extraRuns = 0, wicket = false;
  if (r < 0.04) { extraType = 'wide'; extraRuns = 1; }
  else if (r < 0.05) { extraType = 'noball'; extraRuns = 1; }
  else if (r < 0.10) wicket = true;
  else runs = [0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 4, 6][Math.floor(Math.random() * 13)];

  const overIndex = Math.floor(state.legal / 6);
  return {
    seq: state.seq + 1,
    innings: state.innings,
    over_no: overIndex + 1,
    ball_no: (state.legal % 6) + 1,
    batter: batting(state.innings)[state.striker],
    bowler: bowling(state.innings)[10 - (overIndex % 5)],
    runs, extra_type: extraType, extra_runs: extraRuns, is_wicket: wicket,
  };
}

async function createSimulator(pool, onBall = () => {}) {
  await pool.query(
    `INSERT INTO matches (id, team_a, team_b) VALUES ($1, 'Mumbai Strikers', 'Chennai Riders')
     ON CONFLICT (id) DO NOTHING`,
    [MATCH_ID]
  );

  // Rebuild the state from stored balls, so a restart continues the match
  const state = { seq: 0, ...newInnings(1) };
  const { rows } = await pool.query(
    `SELECT * FROM balls WHERE match_id = $1
     AND innings = (SELECT MAX(innings) FROM balls WHERE match_id = $1) ORDER BY seq`,
    [MATCH_ID]
  );
  if (rows[0]) state.innings = rows[0].innings;
  rows.forEach((ball) => apply(state, ball));

  async function bowl() {
    const b = nextBall(state);
    await pool.query(
      `INSERT INTO balls (match_id, seq, innings, over_no, ball_no, batter, bowler,
         runs, extra_type, extra_runs, is_wicket)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [MATCH_ID, b.seq, b.innings, b.over_no, b.ball_no, b.batter, b.bowler,
       b.runs, b.extra_type, b.extra_runs, b.is_wicket]
    );
    apply(state, b); // only after the ball is safely stored
    onBall(MATCH_ID, b);
    return b;
  }

  // One ball at a time, so the timer and the admin endpoint never collide
  let queue = Promise.resolve();
  const bowlNext = () => {
    const result = queue.then(bowl);
    queue = result.catch(() => {});
    return result;
  };

  const loop = async () => {
    try { await bowlNext(); }
    catch (err) { console.error('Simulator:', err.message); }
    setTimeout(loop, 2000);
  };

  return { bowlNext, start: loop };
}

module.exports = { createSimulator, apply };