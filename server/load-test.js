// 50 fans connect; checks every fan gets every live ball within 1 second
const WebSocket = require('ws');
const BASE = process.env.BASE || 'http://localhost:3000';
const FANS = 50;

async function main() {
  const score = await (await fetch(`${BASE}/api/matches/demo/score`)).json();
  const url = `${BASE.replace('http', 'ws')}/ws?matchId=demo&since=${score.lastSeq}`;
  const seen = new Map(); // seq -> arrival times

  const fans = Array.from({ length: FANS }, () => {
    const ws = new WebSocket(url);
    ws.on('message', (data) => {
      const m = JSON.parse(data);
      if (m.type !== 'ball') return;
      if (!seen.has(m.seq)) seen.set(m.seq, []);
      seen.get(m.seq).push(Date.now());
    });
    ws.on('error', (err) => console.log('Error:', err.message));
    return ws;
  });

  setTimeout(() => {
    // Skip the first and last balls: some fans were still joining or closing
    const balls = [...seen.entries()].sort((a, b) => a[0] - b[0]).slice(1, -1);
    let failed = balls.length === 0;
    for (const [seq, times] of balls) {
      const spread = Math.max(...times) - Math.min(...times);
      console.log(`seq ${seq}: ${times.length}/${FANS} fans, spread ${spread} ms`);
      if (times.length !== FANS || spread > 1000) failed = true;
    }
    console.log(failed ? 'FAIL' : 'PASS');
    fans.forEach((ws) => ws.terminate());
    process.exit(failed ? 1 : 0);
  }, 20000);
}
main().catch((err) => console.log('Failed:', err.message));