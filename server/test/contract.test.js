// Needs the server running. Set BASE to test a live link.
const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const BASE = process.env.BASE || 'http://localhost:3000';

async function call(path, body, token) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

test('API contract', async (t) => {
  const user = { email: `t${Date.now()}@test.com`, password: 'secret123', name: 'Tester' };
  let token;

  await t.test('health', async () => {
    assert.deepStrictEqual((await call('/api/health')).data, { status: 'ok' });
  });
  await t.test('signup and login', async () => {
    assert.ok((await call('/api/auth/signup', user)).data.token);
    token = (await call('/api/auth/login', user)).data.token;
    assert.ok(token);
  });
  await t.test('fan cannot simulate', async () => {
    assert.strictEqual((await call('/api/matches/demo/simulate', {}, token)).status, 403);
  });
  await t.test('balls since seq', async () => {
    const { data } = await call('/api/matches/demo/balls?since=1');
    assert.ok(data.balls.every((b) => b.seq > 1));
  });
  await t.test('no double prediction', async () => {
    const next = (await call('/api/matches/demo/next-over')).data;
    const body = { innings: next.innings + 1, over: 1, bucket: '6-10' };
    const path = '/api/matches/demo/predictions';
    assert.strictEqual((await call(path, body, token)).status, 201);
    assert.strictEqual((await call(path, body, token)).status, 409);
  });
  await t.test('abuse is blocked', async () => {
    const res = await call('/api/matches/demo/chat', { text: 'you idiot' }, token);
    assert.strictEqual(res.status, 422);
  });
  await t.test('websocket replays in order', async () => {
    const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws?matchId=demo&since=1`);
    const seqs = [];
    await new Promise((resolve, reject) => {
      ws.on('error', reject);
      ws.on('message', (data) => {
        const m = JSON.parse(data);
        if (m.type === 'ball') seqs.push(m.seq);
      });
      setTimeout(resolve, 4000);
    });
    ws.close();
    assert.ok(seqs.length > 0);
    seqs.forEach((seq, i) => assert.strictEqual(seq, i + 2));
  });
});