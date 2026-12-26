// AI commentary and the Ask route
const express = require('express');
const { requireAuth } = require('./auth');
const { smallTalk, guessIntent, answerFrom } = require('./bot');

async function groq(model, system, user, maxTokens = 400) {
  if (!process.env.GROQ_API_KEY) throw new Error('No GROQ_API_KEY');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      model, temperature: 0.7, reasoning_effort: 'low', max_completion_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
  });
  if (!res.ok) throw new Error(`Groq status ${res.status}`);
  return ((await res.json()).choices?.[0]?.message?.content || '').trim();
}
const json = (text) => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
const SMALL = () => process.env.COMMENTARY_MODEL || 'openai/gpt-oss-20b';

const kind = (b) => (b.is_wicket ? 'wicket' : b.extra_type || `run${b.runs}`);
// Used only until the first AI batch arrives, or with no key
const bank = {
  wicket: ['{bowler} strikes, {batter} has to go!'], wide: ['{bowler} strays wide to {batter}.'],
  noball: ['No ball from {bowler}.'], run0: ['{bowler} keeps {batter} quiet.'],
  run1: ['{batter} nudges a single.'], run2: ['{batter} comes back for a couple.'],
  run3: ['Great running from {batter}, three taken.'], run4: ['{batter} finds the fence off {bowler}!'],
  run6: ['{batter} launches {bowler} into the stands!'],
};

// One AI call writes many lines, so free-tier limits never leave a ball without commentary
async function refillBank() {
  try {
    const lines = json(await groq(SMALL(),
      `Write cricket commentary. Reply only JSON with keys ${Object.keys(bank).join(', ')} (run0 is a dot ball, ` +
      'run4 a four). Each value is an array of 5 lively lines under 14 words. Use {batter} and {bowler} ' +
      'as placeholders. No digits, no player names, no records or match situation.', 'Go', 3000));
    for (const key of Object.keys(bank)) {
      const good = (lines[key] || []).filter((l) => typeof l === 'string' && l.length < 120 && !/\d/.test(l));
      if (good.length) bank[key] = good;
    }
  } catch (err) { console.error('Commentary batch failed:', err.message); }
}

async function createAI(pool, live) {
  await pool.query('ALTER TABLE balls ADD COLUMN IF NOT EXISTS commentary TEXT');
  let pausedUntil = 0;
  refillBank();
  setInterval(refillBank, 15 * 60000).unref();

  async function commentate(matchId, ball) {
    const options = bank[kind(ball)] || bank.run0;
    let text = options[ball.seq % options.length]
      .replaceAll('{batter}', ball.batter).replaceAll('{bowler}', ball.bowler);
    // A fresh line per ball while someone watches and quota allows
    if (live.hasViewers(matchId) && Date.now() > pausedUntil) {
      try {
        const line = await groq(SMALL(),
          'Write one cricket commentary line under 15 words using only these facts. No numbers.',
          `Bowler ${ball.bowler}, batter ${ball.batter}, result: ${kind(ball)}`);
        if (line && line.length <= 150 && !/\d/.test(line)) text = line;
      } catch (err) {
        pausedUntil = Date.now() + 60000;
        console.error('Live commentary paused, using AI batch lines:', err.message);
      }
    }
    await pool.query('UPDATE balls SET commentary = $1 WHERE match_id = $2 AND seq = $3', [text, matchId, ball.seq]);
    live.broadcast(matchId, { type: 'commentary', seq: ball.seq, text });
  }

  // AI is asked only when the keywords do not match
  async function understand(question) {
    const intent = guessIntent(question);
    if (intent !== 'unsupported') return intent;
    try {
      const reply = json(await groq(process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
        'Classify a question (English, Telugu or Hindi, maybe misheard) about the CURRENT cricket innings. ' +
        'Reply only JSON {"intent":""}. intent: score, run_rate, overs, top_scorer, top_wicket_taker, most_sixes, ' +
        'most_fours, sixes, fours, boundaries, extras, dots, wickets, last_wicket, last_ball, this_over, last_over, ' +
        'bowler, batters, teams, unsupported. Use unsupported for other matches, predictions and opinions.', question));
      return reply.intent;
    } catch (err) {
      console.error('Ask AI failed:', err.message);
      return 'unsupported';
    }
  }

  const router = express.Router();
  router.post('/:id/ask', requireAuth, async (req, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 200) return res.status(400).json({ error: 'Question must be 1-200 characters' });
    const reply = smallTalk(question);
    if (reply) return res.json({ answer: reply });

    const { rows } = await pool.query(
      `SELECT * FROM balls WHERE match_id = $1
       AND innings = (SELECT MAX(innings) FROM balls WHERE match_id = $1) ORDER BY seq`, [req.params.id]);
    if (!rows.length) return res.json({ answer: 'No balls have been bowled yet.' });
    const teams = (await pool.query('SELECT * FROM matches WHERE id = $1', [req.params.id])).rows[0];

    const words = question.toLowerCase().split(/[^a-z]+/);
    const players = rows.flatMap((b) => [b.batter, b.bowler]);
    // Full name first, then any part of it ("Sharma", "Santner")
    const named = players.find((n) => question.toLowerCase().includes(n.toLowerCase()))
      || players.find((n) => n.toLowerCase().split(' ').some((part) => part.length > 2 && words.includes(part)));
    const intent = named ? 'player' : await understand(question);
    console.log(`Ask: "${question}" -> ${intent}`);
    res.json({ answer: answerFrom(rows, intent, named, teams) });
  });

  return { commentate, router, groq };
}

module.exports = { createAI, answerFrom, guessIntent, smallTalk };