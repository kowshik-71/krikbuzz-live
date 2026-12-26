// Always-live demo match: bowls one ball at a time, forever
const MATCH_ID = 'demo';
const TEAMS = [
  ['Vaibhav Sooryavanshi', 'Abhishek Sharma', 'Ishan Kishan', 'Shreyas Iyer', 'Tilak Varma', 'Shivam Dube',
    'Axar Patel', 'Mohammed Siraj', 'Prince Yadav', 'Varun Chakaravarthy', 'Arshdeep Singh'],
  ['Tim Seifert', 'Finn Allen', 'Daryl Mitchell', 'Glenn Phillips', 'Bevon Jacobs', 'Michael Bracewell',
    'Mitchell Santner', 'Nathan Smith', 'Adam Milne', 'Jacob Duffy', 'Blair Tickner'],
];

const batting = (innings) => TEAMS[(innings - 1) % 2];
const bowling = (innings) => TEAMS[innings % 2];
const newInnings = (innings, target = null) => ({
  innings, target, runs: 0, legal: 0, wickets: 0, striker: 0, nonStriker: 1,
});

// Moves the match state forward by one ball
function apply(state, ball) {
  state.seq = ball.seq;
  if (ball.innings !== state.innings) return; // old balls bowled after a chase was complete
  state.runs = (state.runs || 0) + ball.runs + ball.extra_runs;
  const ran = ball.extra_type ? 0 : ball.runs;
  if (ran % 2 === 1) [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
  if (ball.is_wicket) {
    state.wickets++;
    const out = batting(state.innings).indexOf(ball.batter);
    const next = state.wickets + 1;
    if (state.nonStriker === out) state.nonStriker = next;
    else state.striker = next;
  }
  if (!ball.extra_type) {
    state.legal++;
    if (state.legal % 6 === 0) [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
  }
  // Innings over: 20 overs, 10 wickets or target reached. Then the loop carries on.
  const chased = state.innings % 2 === 0 && state.target && state.runs >= state.target;
  if (chased || state.legal === 120 || state.wickets === 10) {
    const target = state.innings % 2 ? state.runs + 1 : null;
    Object.assign(state, newInnings(state.innings + 1, target));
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
  const bowler = bowling(state.innings)[10 - (overIndex % 5)];
  let dismissal = null;
  if (wicket) {
    const fielder = bowling(state.innings)[Math.floor(Math.random() * 6)];
    const how = Math.random();
    dismissal = how < 0.5 ? `c ${fielder} b ${bowler}` : how < 0.8 ? `b ${bowler}` : `lbw b ${bowler}`;
  }
  return {
    seq: state.seq + 1,
    innings: state.innings,
    over_no: overIndex + 1,
    ball_no: (state.legal % 6) + 1,
    batter: batting(state.innings)[state.striker],
    bowler, dismissal,
    runs, extra_type: extraType, extra_runs: extraRuns, is_wicket: wicket,
  };
}

async function createSimulator(pool, onBall = () => {}) {
  await pool.query('ALTER TABLE balls ADD COLUMN IF NOT EXISTS dismissal TEXT');
  await pool.query(
    `INSERT INTO matches (id, team_a, team_b) VALUES ($1, 'India', 'New Zealand')
     ON CONFLICT (id) DO UPDATE SET team_a = EXCLUDED.team_a, team_b = EXCLUDED.team_b`,
    [MATCH_ID]
  );

  // Rebuild the state from stored balls, so a restart continues the match
  const state = { seq: 0, ...newInnings(1) };
  const { rows } = await pool.query(
    `SELECT * FROM balls WHERE match_id = $1
     AND innings >= (SELECT MAX(innings) - (MAX(innings) - 1) % 2 FROM balls WHERE match_id = $1) ORDER BY seq`,
    [MATCH_ID]
  );
  if (rows[0]) state.innings = rows[0].innings;
  rows.forEach((ball) => apply(state, ball));

  async function bowl() {
    const b = nextBall(state);
    await pool.query(
      `INSERT INTO balls (match_id, seq, innings, over_no, ball_no, batter, bowler,
         runs, extra_type, extra_runs, is_wicket, dismissal)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [MATCH_ID, b.seq, b.innings, b.over_no, b.ball_no, b.batter, b.bowler,
       b.runs, b.extra_type, b.extra_runs, b.is_wicket, b.dismissal]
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