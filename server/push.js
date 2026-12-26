// Push notifications for wickets
const express = require('express');
const webpush = require('web-push');
const { requireAuth } = require('./auth');

async function createPush(pool) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
  const enabled = Boolean(publicKey && privateKey);
  if (enabled) webpush.setVapidDetails('mailto:admin@example.com', publicKey, privateKey);

  await pool.query(`CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY, sub JSONB NOT NULL)`);

  console.log(enabled ? 'Push: enabled' : 'Push: VAPID keys missing in .env');

  const router = express.Router();
  router.get('/key', (req, res) => res.json({ key: enabled ? publicKey : null }));
  router.post('/subscribe', requireAuth, async (req, res) => {
    const sub = req.body;
    if (!String(sub?.endpoint).startsWith('https://') || !sub.keys) {
      return res.status(400).json({ error: 'Invalid subscription' });
    }
    await pool.query(
      'INSERT INTO push_subs (endpoint, sub) VALUES ($1, $2) ON CONFLICT (endpoint) DO NOTHING',
      [sub.endpoint, sub]
    );
    res.status(201).json({ ok: true });
  });

  let lastSent = 0;
  async function notify(ball) {
    // The demo never stops, so send at most one alert per minute
    if (!enabled || !ball.is_wicket || Date.now() - lastSent < 60000) return;
    lastSent = Date.now();
    const { rows } = await pool.query('SELECT sub FROM push_subs');
    console.log(`Push: wicket alert to ${rows.length} subscriber(s)`);
    const body = `${ball.batter} is out: ${ball.dismissal || `b ${ball.bowler}`}`;
    await Promise.all(rows.map(({ sub }) =>
      webpush.sendNotification(sub, body).catch(async (err) => {
        console.error('Push failed:', err.statusCode || err.message);
        if (err.statusCode === 404 || err.statusCode === 410) {
          await pool.query('DELETE FROM push_subs WHERE endpoint = $1', [sub.endpoint]);
        }
      })
    ));
  }

  return { router, notify };
}

module.exports = { createPush };