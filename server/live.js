// WebSocket hub: replays missed balls, then streams live ones in order
const { WebSocketServer, WebSocket } = require('ws');

function createLive(pool) {
  const rooms = new Map(); // matchId -> Set of clients

  function send(client, message) {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    if (message.type === 'ball') {
      if (message.seq <= client.lastSeq) return; // never send a ball twice
      client.lastSeq = message.seq;
    }
    client.ws.send(JSON.stringify(message));
  }

  function deliver(matchId, message) {
    for (const client of rooms.get(matchId) || []) {
      if (client.pending) client.pending.push(message); // still replaying
      else send(client, message);
    }
  }

  // With REDIS_URL, every instance receives every message through Redis
  let publisher = null;
  if (process.env.REDIS_URL) {
    const { createClient } = require('redis');
    const pub = createClient({ url: process.env.REDIS_URL });
    const sub = pub.duplicate();
    pub.on('error', (err) => console.error('Redis:', err.message));
    sub.on('error', (err) => console.error('Redis:', err.message));
    Promise.all([pub.connect(), sub.connect()])
      .then(() => sub.subscribe('live', (raw) => {
        const { matchId, message } = JSON.parse(raw);
        deliver(matchId, message);
      }))
      .then(() => { publisher = pub; console.log('Redis: connected'); })
      .catch((err) => console.error('Redis:', err.message));
  }

  function broadcast(matchId, message) {
    if (publisher?.isReady) {
      publisher.publish('live', JSON.stringify({ matchId, message }))
        .catch(() => deliver(matchId, message));
    } else deliver(matchId, message);
  }

  const onBall = (matchId, ball) =>
    broadcast(matchId, { type: 'ball', match_id: matchId, ...ball });

  function attach(server) {
    const wss = new WebSocketServer({ server, path: '/ws' });

    wss.on('connection', async (ws, req) => {
      const params = new URL(req.url, 'http://localhost').searchParams;
      const matchId = params.get('matchId') || 'demo';
      const since = Number.parseInt(params.get('since'), 10) || 0;
      const client = { ws, lastSeq: since, pending: [] };

      // Join before reading the database, so no ball slips through the gap
      if (!rooms.has(matchId)) rooms.set(matchId, new Set());
      rooms.get(matchId).add(client);
      ws.on('close', () => rooms.get(matchId).delete(client));
      ws.on('error', () => ws.terminate());

      try {
        // No since given: live balls only, not the whole history
        const { rows } = !params.has('since') ? { rows: [] } : await pool.query(
          'SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq',
          [matchId, since]
        );
        rows.forEach((row) => send(client, { type: 'ball', ...row }));
        client.pending.forEach((message) => send(client, message));
        client.pending = null;
      } catch (err) {
        console.error('Replay failed:', err.message);
        ws.close(1011, 'Replay failed');
      }
    });

    // Drop dead connections (phone lost network without closing)
    const timer = setInterval(() => {
      wss.clients.forEach((ws) => {
        if (ws.isAlive === false) return ws.terminate();
        ws.isAlive = false;
        ws.ping();
      });
    }, 30000);
    wss.on('connection', (ws) => {
      ws.isAlive = true;
      ws.on('pong', () => { ws.isAlive = true; });
    });
    wss.on('close', () => clearInterval(timer));
    return wss;
  }

  const hasViewers = (matchId) => (rooms.get(matchId)?.size || 0) > 0;

  return { attach, broadcast, onBall, hasViewers };
}

module.exports = { createLive };