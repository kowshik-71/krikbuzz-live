const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const WebSocket = require('ws');
const { createLive } = require('../live');

async function startHub(t, pool) {
  const hub = createLive(pool);
  const server = http.createServer();
  const wss = hub.attach(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const sockets = [];
  t.after(async () => {
    for (const ws of sockets) ws.terminate();
    await new Promise((resolve) => wss.close(resolve));
    await new Promise((resolve) => server.close(resolve));
  });
  return {
    hub,
    connect(query = '') {
      const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws?matchId=demo${query}`);
      sockets.push(ws);
      return ws;
    },
  };
}

test('a connection without since receives live balls without loading history', { timeout: 5000 }, async (t) => {
  let queries = 0;
  const { hub, connect } = await startHub(t, { query: async () => { queries++; return { rows: [] }; } });
  const ws = connect();
  await once(ws, 'open');
  const received = once(ws, 'message');
  hub.onBall('demo', { seq: 42, runs: 4 });
  const [raw] = await received;
  assert.equal(JSON.parse(raw).seq, 42);
  assert.equal(queries, 0);
});

test('replay precedes buffered live balls and removes duplicates', { timeout: 5000 }, async (t) => {
  let finishReplay, replayStarted;
  const started = new Promise((resolve) => { replayStarted = resolve; });
  const { hub, connect } = await startHub(t, {
    query: async (_sql, args) => {
      assert.deepEqual(args, ['demo', 10]);
      replayStarted();
      return new Promise((resolve) => { finishReplay = resolve; });
    },
  });
  const ws = connect('&since=10');
  const seqs = [];
  const received = new Promise((resolve) => ws.on('message', (raw) => {
    seqs.push(JSON.parse(raw).seq);
    if (seqs.length === 3) resolve();
  }));
  await started;
  hub.onBall('demo', { seq: 12 });
  hub.onBall('demo', { seq: 13 });
  finishReplay({ rows: [{ seq: 11 }, { seq: 12 }] });
  await received;
  assert.deepEqual(seqs, [11, 12, 13]);
});
