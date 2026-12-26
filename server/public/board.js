// Match header, batter cards, over strips and scorecard, all built from stored balls
const TEAMS = ['Mumbai Strikers', 'Chennai Riders'];
const all = new Map();
const keep = (b) => all.set(b.seq, b);
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: cls || '' });
const total = (list) => list.reduce((t, b) => t + b.runs + b.extra_runs, 0);
const legal = (list) => list.filter((b) => !b.extra_type).length;
const overs = (n) => `${Math.floor(n / 6)}.${n % 6}`;
const mark = (b) => (b.is_wicket ? 'W' : b.extra_type ? (b.extra_type === 'wide' ? 'wd' : 'nb') : b.runs);

function batting(balls, name) {
  const mine = balls.filter((b) => b.batter === name);
  return {
    name, out: mine.some((b) => b.is_wicket),
    runs: mine.reduce((t, b) => t + b.runs, 0),
    faced: mine.filter((b) => b.extra_type !== 'wide').length,
    fours: mine.filter((b) => b.runs === 4).length, sixes: mine.filter((b) => b.runs === 6).length,
  };
}
function bowling(balls, name) {
  const mine = balls.filter((b) => b.bowler === name);
  return { name, overs: overs(legal(mine)), runs: total(mine), wickets: mine.filter((b) => b.is_wicket).length };
}
const unique = (list, key) => [...new Set(list.map((b) => b[key]))];

function playerCard(label, name, big, small) {
  const card = el('div', '', 'player');
  card.append(el('span', name.slice(0, 2).toUpperCase(), 'face'));
  const text = el('div');
  text.append(el('small', label), el('div', name), el('strong', big), el('small', ' ' + small));
  card.append(text);
  return card;
}
function table(head, rows) {
  const t = el('table');
  [head, ...rows].forEach((cells, i) => {
    const tr = el('tr');
    cells.forEach((c) => tr.append(el(i ? 'td' : 'th', c)));
    t.append(tr);
  });
  return t;
}

function draw() {
  const balls = [...all.values()].sort((a, b) => a.seq - b.seq);
  if (!balls.length) return;
  const last = balls[balls.length - 1];
  const inn = last.innings;
  const cur = balls.filter((b) => b.innings === inn);

  // Innings 1+2 make one match, 3+4 the next, and so on
  TEAMS.forEach((team, i) => {
    const number = inn % 2 ? inn + i : inn - 1 + i;
    const list = balls.filter((b) => b.innings === number);
    $('t' + i).textContent = list.length ? `${total(list)}-${list.filter((b) => b.is_wicket).length} (${overs(legal(list))})` : 'Yet to bat';
    $('t' + i).parentElement.classList.toggle('on', number === inn);
  });

  const order = unique([...cur].reverse(), 'batter').map((n) => batting(cur, n));
  const crease = order.filter((p) => !p.out).slice(0, 2);
  const bowler = bowling(cur, last.bowler);
  $('players').replaceChildren(
    ...crease.map((p) => playerCard('Batter', p.name, p.runs, `(${p.faced})`)),
    playerCard('Bowler', bowler.name, `${bowler.wickets}-${bowler.runs}`, `(${bowler.overs})`));

  const wicketAt = cur.map((b) => b.is_wicket).lastIndexOf(true);
  const stand = cur.slice(wicketAt + 1);
  const gone = wicketAt < 0 ? null : batting(cur, cur[wicketAt].batter);
  $('ship').textContent = `Partnership: ${total(stand)} (${legal(stand)})` + (gone ? `   Last wicket: ${gone.name} ${gone.runs} (${gone.faced})` : '');

  $('overs').replaceChildren(...unique(cur, 'over_no').slice(-3).reverse().map((n) => {
    const list = cur.filter((b) => b.over_no === n);
    const row = el('div', '', 'overrow');
    row.append(el('span', `Over ${n}`));
    list.forEach((b) => row.append(el('b', mark(b), b.is_wicket ? 'w' : b.runs >= 4 ? 'big' : '')));
    row.append(el('strong', `= ${total(list)}`));
    return row;
  }));

  $('card').replaceChildren(
    table(['Batter', 'R', 'B', '4s', '6s', 'SR'], [...order].reverse().map((p) =>
      [p.name + (p.out ? '' : ' *'), p.runs, p.faced, p.fours, p.sixes, p.faced ? Math.round((p.runs * 100) / p.faced) : 0])),
    table(['Bowler', 'O', 'R', 'W'], unique(cur, 'bowler').map((n) => bowling(cur, n)).map((p) => [p.name, p.overs, p.runs, p.wickets])));

  const star = [...order].sort((a, b) => b.runs - a.runs)[0];
  $('star').replaceChildren(playerCard('Top scorer', star.name, star.runs, `(${star.faced})`));
}

const paint = onBall;
onBall = (b) => { keep(b); paint(b); draw(); };

// Load enough older balls to cover this innings and the one before it
(async function history() {
  if (!s) return setTimeout(history, 500);
  try {
    const { balls } = await api(`${API}/balls?since=${Math.max(0, s.lastSeq - 400)}`);
    balls.forEach(keep);
    draw();
  } catch (e) { setTimeout(history, 3000); }
})();
