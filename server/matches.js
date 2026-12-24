// Matches, ball replay, scorecard and admin simulate
const express = require('express');
const { requireAuth, requireRole } = require('./auth');

function createMatchRouter(pool, simulator) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM matches ORDER BY id');
    res.json({ matches: rows });
  });

  router.get('/:id/balls', async (req, res) => {
    const since = Number.parseInt(req.query.since, 10) || 0;
    const { rows } = await pool.query(
      'SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq',
      [req.params.id, since]
    );
    res.json({ balls: rows });
  });

  router.get('/:id/score', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT innings,
         SUM(runs + extra_runs)::int AS runs,
         COUNT(*) FILTER (WHERE is_wicket)::int AS wickets,
         COUNT(*) FILTER (WHERE extra_type IS NULL)::int AS legal,
         MAX(seq)::int AS "lastSeq"
       FROM balls WHERE match_id = $1
       GROUP BY innings ORDER BY innings DESC LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'No balls yet' });
    const { innings, runs, wickets, legal, lastSeq } = rows[0];
    res.json({
      innings, runs, wickets, legal, lastSeq,
      overs: `${Math.floor(legal / 6)}.${legal % 6}`,
      runRate: legal ? Number(((runs * 6) / legal).toFixed(2)) : 0,
    });
  });

  router.post('/:id/simulate', requireAuth, requireRole('admin'), async (req, res) => {
    if (req.params.id !== 'demo' || process.env.RUN_SIMULATOR === 'false') return res.status(404).json({ error: 'Match not found' });
    res.json({ ball: await simulator.bowlNext() });
  });

  return router;
}

module.exports = { createMatchRouter };