const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const { createAuthRouter, requireAuth } = require('./auth');
const { createMatchRouter } = require('./matches');
const { createSimulator } = require('./simulator');
const { createLive } = require('./live');
const { createPredictionRouter } = require('./predictions');
const { createChatRouter } = require('./chat');
const { createAI } = require('./ai');
const { createPush } = require('./push');
const { createSummary } = require('./summary');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing in .env');
  process.exit(1);
}

const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.on('error', (err) => console.error('Database pool error:', err.message));

app.use(cors());
app.use(express.json());
app.use(express.static(require('path').join(__dirname, 'public')));

// Required by the contract tests
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', createAuthRouter(pool));
app.get('/api/me', requireAuth, (req, res) => res.json({ user: req.user }));

// Errors always go back as JSON
const jsonErrors = (err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error' : 'Invalid request' });
};

async function start() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      team_a TEXT NOT NULL,
      team_b TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS balls (
      match_id TEXT NOT NULL REFERENCES matches(id),
      seq INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over_no INTEGER NOT NULL,
      ball_no INTEGER NOT NULL,
      batter TEXT NOT NULL,
      bowler TEXT NOT NULL,
      runs INTEGER NOT NULL,
      extra_type TEXT,
      extra_runs INTEGER NOT NULL DEFAULT 0,
      is_wicket BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (match_id, seq)
    )`);
  console.log('Database connected');
  const live = createLive(pool);
  const ai = await createAI(pool, live);
  const push = await createPush(pool);
  app.use('/api/push', push.router);
  const summary = await createSummary(pool, live, ai.groq);
  app.use('/api/matches', summary.router);
  const simulator = await createSimulator(pool, (matchId, ball) => {
    live.onBall(matchId, ball); // fans get the ball first
    push.notify(ball).catch((err) => console.error('Push:', err.message));
    summary.onBall(matchId, ball).catch((err) => console.error('Summary:', err.message));
    ai.commentate(matchId, ball).catch((err) => console.error('Commentary:', err.message));
  });
  app.use('/api/matches', ai.router);
  app.use('/api/matches', createMatchRouter(pool, simulator));
  app.use('/api/matches', await createPredictionRouter(pool));
  app.use('/api/matches', await createChatRouter(pool, live.broadcast));
  app.use(jsonErrors);
  const PORT = process.env.PORT || 3000;
  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    // Run the simulator on ONE instance only
    if (process.env.RUN_SIMULATOR !== 'false') simulator.start();
  });
  live.attach(server);
}

start().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});