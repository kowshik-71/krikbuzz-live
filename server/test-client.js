// Usage: node test-client.js <since>
const WebSocket = require('ws');
const since = process.argv[2] || 0;
const ws = new WebSocket(`ws://localhost:3000/ws?matchId=demo&since=${since}`);

ws.on('open', () => console.log('Connected, asking for balls after', since));
ws.on('message', (data) => {
  const m = JSON.parse(data);
  if (m.type === 'commentary') console.log(`   > ${m.text}`);
  if (m.type === 'chat') console.log(`CHAT ${m.name}: ${m.text}`);
  if (m.type === 'ball') {
    console.log(`seq ${m.seq} | over ${m.over_no}.${m.ball_no} | ${m.batter} | runs ${m.runs + m.extra_runs}${m.is_wicket ? ' | WICKET' : ''}`);
  }
});
ws.on('error', (err) => console.log('Error:', err.message || err.code));
ws.on('close', () => console.log('Disconnected'));