// Innings summary: 3 highlights from stored balls, worded by AI
const express = require('express');
const { answerFrom } = require('./bot');

async function createSummary(pool, live, groq) {
  await pool.query(`CREATE TABLE IF NOT EXISTS summaries (
    match_id TEXT NOT NULL, innings INTEGER NOT NULL, summary TEXT NOT NULL,
    highlights JSONB NOT NULL, PRIMARY KEY (match_id, innings))`);

  async function summarise(matchId, innings) {
    const { rows } = await pool.query(
      'SELECT * FROM balls WHERE match_id = $1 AND innings = $2 ORDER BY seq', [matchId, innings]);
    if (!rows.length) return;
    const highlights = [
      `Top scorer: ${answerFrom(rows, 'top_scorer')}`,
      `Best bowling: ${answerFrom(rows, 'top_wicket_taker')}`,
      `Boundaries: ${answerFrom(rows, 'boundaries')}`,
    ];
    const facts = `${answerFrom(rows, 'score')} ${highlights.join(' ')}`;
    let summary = answerFrom(rows, 'score');
    try {
      const text = await groq(process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
        'Write a two sentence cricket innings summary using only these facts. Add no other numbers.', facts, 600);
      const allowed = new Set(facts.match(/\d+/g));
      if (text && (text.match(/\d+/g) || []).every((n) => allowed.has(n))) summary = text;
    } catch (err) { console.error('Summary AI failed:', err.message); }
    await pool.query(
      'INSERT INTO summaries VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [matchId, innings, summary, JSON.stringify(highlights)]);
    live.broadcast(matchId, { type: 'summary', innings, summary, highlights });
  }

  let current = (await pool.query("SELECT MAX(innings) AS i FROM balls WHERE match_id = 'demo'")).rows[0]?.i || 1;
  // A ball from a new innings means the old one has ended
  const onBall = async (matchId, ball) => {
    if (ball.innings <= current) return;
    const ended = current;
    current = ball.innings;
    await summarise(matchId, ended);
  };

  const router = express.Router();
  router.get('/:id/summary', async (req, res) => {
    const { rows } = await pool.query(
      'SELECT innings, summary, highlights FROM summaries WHERE match_id = $1 ORDER BY innings DESC LIMIT 1',
      [req.params.id]);
    res.json({ latest: rows[0] || null });
  });

  return { router, onBall };
}

module.exports = { createSummary };
