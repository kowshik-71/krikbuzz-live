// Over predictions and leaderboard
const express = require('express');
const { requireAuth } = require('./auth');

const BUCKETS = ['0-5', '6-10', '11+'];

async function createPredictionRouter(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS predictions (
      match_id TEXT NOT NULL REFERENCES matches(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      innings INTEGER NOT NULL,
      over_no INTEGER NOT NULL,
      bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (match_id, user_id, innings, over_no)
    )`);

  const router = express.Router();

  // Which over can a fan predict now?
  router.get('/:id/next-over', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT b.innings, b.over_no,
         (SELECT COUNT(*) FROM balls w WHERE w.match_id = b.match_id
            AND w.innings = b.innings AND w.is_wicket)::int AS wickets,
         (b.innings % 2 = 0 AND
           (SELECT SUM(runs + extra_runs) FROM balls c WHERE c.match_id = b.match_id AND c.innings = b.innings) >
           (SELECT SUM(runs + extra_runs) FROM balls p WHERE p.match_id = b.match_id AND p.innings = b.innings - 1)
         ) AS chased
       FROM balls b WHERE b.match_id = $1 ORDER BY b.seq DESC LIMIT 1`,
      [req.params.id]
    );
    const last = rows[0];
    if (!last) return res.json({ innings: 1, over: 1 });
    const ended = last.over_no >= 20 || last.wickets >= 10 || last.chased;
    res.json(ended
      ? { innings: last.innings + 1, over: 1 }
      : { innings: last.innings, over: last.over_no + 1 });
  });

  router.post('/:id/predictions', requireAuth, async (req, res) => {
    const { innings, over, bucket } = req.body || {};
    if (!Number.isInteger(innings) || innings < 1 || innings > 1000000 ||
        !Number.isInteger(over) || over < 1 || over > 20 || !BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: 'Send innings, over (1-20) and bucket 0-5, 6-10 or 11+' });
    }
    try {
      // Lock check and insert happen in one statement
      const { rowCount } = await pool.query(
        `INSERT INTO predictions (match_id, user_id, innings, over_no, bucket)
         SELECT $1::text, $2::int, $3::int, $4::int, $5::text
         WHERE NOT EXISTS (
           SELECT 1 FROM balls WHERE match_id = $1::text
           AND (innings > $3::int OR (innings = $3::int AND over_no >= $4::int)))`,
        [req.params.id, req.user.id, innings, over, bucket]
      );
      if (!rowCount) return res.status(409).json({ error: 'Predictions are locked for this over' });
      res.status(201).json({ innings, over, bucket });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'You already predicted this over' });
      if (err.code === '23503') return res.status(404).json({ error: 'Match or user not found' });
      throw err;
    }
  });

  // Points are calculated from stored balls, so nothing can be scored twice
  router.get('/:id/leaderboard', async (req, res) => {
    const { rows } = await pool.query(
      `WITH overs AS (
         SELECT innings, over_no, SUM(runs + extra_runs) AS runs,
           COUNT(*) FILTER (WHERE extra_type IS NULL) AS legal, MAX(seq) AS last_seq
         FROM balls WHERE match_id = $1 GROUP BY innings, over_no
       ),
       done AS (
         SELECT innings, over_no,
           CASE WHEN runs <= 5 THEN 0 WHEN runs <= 10 THEN 1 ELSE 2 END AS actual
         FROM overs
         WHERE legal = 6 OR last_seq < (SELECT MAX(seq) FROM balls WHERE match_id = $1)
       )
       SELECT u.id AS user_id, u.name,
         SUM(CASE ABS(array_position(ARRAY['0-5','6-10','11+'], p.bucket) - 1 - d.actual)
               WHEN 0 THEN 10 WHEN 1 THEN 3 ELSE 0 END)::int AS points
       FROM predictions p
       JOIN done d ON d.innings = p.innings AND d.over_no = p.over_no
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = $1
       GROUP BY u.id, u.name ORDER BY points DESC, u.name LIMIT 20`,
      [req.params.id]
    );
    res.json({ leaderboard: rows });
  });

  return router;
}

module.exports = { createPredictionRouter };
