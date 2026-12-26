// Dashboard layout: side menu, top bar, sign-in popup, jerseys and match stats
const make = (tag, props) => Object.assign(document.createElement(tag), props);
const TITLES = { dashboard: 'Dashboard', live: 'Live Matches', scorecard: 'Scorecard', predict: 'Predictions', leaders: 'Leaderboard', chat: 'Fan Chat', ask: 'Ask the Match', info: 'Match Info' };
const VIEWS = {
  dashboard: { live: 4, star: 2, feed: 4, ask: 2, predict: 3, chat: 3, board: 3, summary: 3 },
  live: { live: 4, star: 2, feed: 6 }, scorecard: { card: 6, summary: 6 }, predict: { predict: 6, board: 6 },
  leaders: { board: 6 }, chat: { chat: 6 }, ask: { ask: 6 }, info: { info: 6 },
};

// Name every panel and place it in one grid
const main = document.querySelector('main');
const panel = (name, node) => { node.dataset.box = name; return node; };
panel('live', $('players').parentElement); panel('star', $('star')); panel('feed', $('feed').parentElement);
panel('ask', $('ask').parentElement); panel('predict', $('predict').parentElement); panel('chat', $('chat').parentElement);
panel('board', $('board').parentElement); panel('card', $('card').parentElement); panel('summary', card);
panel('info', document.querySelector('section[data-tab=info]'));
['live', 'star', 'feed', 'ask', 'predict', 'chat', 'board', 'summary', 'card', 'info']
  .forEach((name) => main.append(document.querySelector(`[data-box=${name}]`)));
document.querySelector('.layout > aside').remove();

// Side menu
const side = make('aside', { id: 'side', innerHTML: '<b>🏏 KRIK<i>BUZZ</i></b><h3>MENU</h3>' });
const menu = document.querySelector('nav');
const icons = { dashboard: '🏠', live: '📡', scorecard: '📋', predict: '🎯', leaders: '🏆', chat: '💬', ask: '🎙️', info: 'ℹ️' };
menu.replaceChildren(...Object.keys(TITLES).map((view) => {
  const button = make('button', { textContent: `${icons[view]}  ${TITLES[view]}`, onclick: () => showTab(view) });
  button.dataset.go = view;
  return button;
}));
const comps = make('div', { id: 'comps' });
comps.append(
  make('button', { textContent: '🏆  International Cricket', onclick: () => say('No international match is live right now.') }),
  make('button', { textContent: '🏏  Domestic League', onclick: () => showTab('live') }));
side.append(menu, make('h3', { textContent: 'COMPETITIONS' }), comps);
document.body.prepend(side);

// Top bar
const crumb = make('div', { id: 'crumb' });
const search = make('input', { id: 'search', type: 'search', placeholder: 'Search player or commentary…', ariaLabel: 'Search commentary' });
search.oninput = () => {
  if (document.body.dataset.view !== 'live') showTab('live');
  showPlayer();
  const q = search.value.toLowerCase();
  [...$('feed').children].forEach((li) => { li.hidden = !li.textContent.toLowerCase().includes(q); });
};
const bell = make('button', { id: 'bell', type: 'button', textContent: '🔔' });
const signIn = make('button', { type: 'button', textContent: 'Sign in →' });
document.querySelector('.top').prepend(crumb);
document.querySelector('.top').append(search, $('status'), bell, $('user'), signIn);

const popup = make('dialog', { id: 'login' });
popup.append($('account'));
document.body.append(popup);
signIn.onclick = () => (popup.open ? popup.close() : popup.show());
addEventListener('keydown', (e) => { if (e.key === 'Escape') popup.close(); });
const paintAccount = showAccount;
showAccount = () => { paintAccount(); signIn.hidden = !!token; if (token) popup.close(); };
showAccount();

// Bell turns wicket alerts on or off
const alertsOn = () => localStorage.getItem('alerts') === 'on';
const paintBell = () => { bell.ariaPressed = alertsOn(); bell.title = alertsOn() ? 'Wicket alerts on' : 'Wicket alerts off'; };
const rawAlert = wicketAlert;
wicketAlert = (text) => { if (alertsOn()) rawAlert(text); };
bell.onclick = async () => {
  if (alertsOn()) { localStorage.setItem('alerts', 'off'); paintBell(); return say('Wicket alerts off.'); }
  const permission = window.Notification ? await Notification.requestPermission() : 'unsupported';
  localStorage.setItem('alerts', 'on');
  paintBell();
  wicketAlert(`Alerts are on. Permission: ${permission}`);
  if (token) [...$('predict').querySelectorAll('button')].find((x) => x.textContent.startsWith('Alert me'))?.click();
};
paintBell();

// Page title, featured match card and small cards
const title = make('div', { id: 'title', innerHTML: '<h2>Cricket never <i>stops.</i></h2><p>Every ball. Every boundary. Only on KRIKBUZZ.</p>' });
const match = document.querySelector('.match');
document.querySelector('header').insertBefore(title, match);
match.prepend(make('div', { className: 'tag', innerHTML: '<span>🏆 DOMESTIC T20 · DEMO MATCH</span><em>LIVE</em>' }));
const stats = make('div', { className: 'stats' });
match.append(stats);
const mini = make('div', { className: 'mini' });
match.after(mini);
const cell = (label, value) => {
  const box = make('div', { textContent: label });
  box.append(make('strong', { textContent: value }));
  return box;
};

showTab = (view) => {
  document.body.dataset.view = view;
  crumb.innerHTML = '<span>Krikbuzz / </span>';
  crumb.append(TITLES[view]);
  title.hidden = view !== 'dashboard';
  mini.hidden = !['dashboard', 'live'].includes(view);
  [...main.children].forEach((section) => {
    const span = VIEWS[view][section.dataset.box];
    section.hidden = !span;
    section.style.gridColumn = span ? `span ${span}` : '';
  });
  menu.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.go === view));
};
showTab('dashboard');

// One-tap predictions and ready-made questions
function chips(formId, labels, run) {
  const box = make('div', { className: 'chips' });
  labels.forEach((label) => box.append(make('button', { type: 'button', textContent: label, onclick: () => run(label) })));
  $(formId).before(box);
}
chips('predict', ['0-5', '6-10', '11+'], (v) => { $('bucket').value = v; $('predict').requestSubmit(); });
chips('ask', ['Who is the top scorer?', 'What is the run rate?', 'Who are the batters?'], (q) => { $('question').value = q; $('ask').requestSubmit(); });

// Players in team jerseys (our own drawings, no animation)
const COLORS = ['#2f6fed', '#e5a50a'];
const person = (shirt, bowler) => `<svg viewBox="0 0 72 84" width="72" height="84" aria-hidden="true">
<rect width="72" height="84" fill="#1b2442"/><circle cx="36" cy="25" r="13" fill="#c98b60"/>
<path d="M22 23q2-18 14-18t14 18q-14-7-28 0z" fill="${shirt}"/><path d="M29 31q7 7 14 0l-1 6q-6 5-12 0z" fill="#3a2418"/>
<path d="M10 84V58q2-14 18-17l8 8 8-8q16 3 18 17v26z" fill="${shirt}"/><path d="M28 41l8 8 8-8" fill="none" stroke="#fff" stroke-width="3"/>
<path d="M14 66h44" stroke="#fff" stroke-width="3" opacity=".7"/>
${bowler ? '<circle cx="58" cy="70" r="8" fill="#c92a2a"/>' : '<path d="M52 80l14-40" stroke="#e8c27a" stroke-width="7" stroke-linecap="round"/>'}</svg>`;

const drawBoard = draw;
draw = () => {
  drawBoard();
  const balls = [...all.values()].sort((a, b) => a.seq - b.seq);
  if (!balls.length) return;
  const inn = balls[balls.length - 1].innings;
  const best = unique(balls.filter((b) => b.innings === inn), 'bowler')
    .map((n) => bowling(balls.filter((b) => b.innings === inn), n))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  $('star').append(playerCard('Best bowler', best.name, `${best.wickets}-${best.runs}`, `(${best.overs})`));
  document.querySelectorAll('.player').forEach((card) => {
    const bowler = card.querySelector('small').textContent .toLowerCase().includes('bowler');
    const team = (inn + (bowler ? 0 : 1)) % 2; // bowlers wear the other team's colour
    card.querySelector('.face').innerHTML = person(COLORS[team], bowler);
  });

  const cur = balls.filter((b) => b.innings === inn);
  const runs = total(cur), bowled = legal(cur);
  const rate = bowled ? (runs * 6) / bowled : 0;
  const perOver = unique(cur, 'over_no').map((n) => [n, total(cur.filter((b) => b.over_no === n))]);
  stats.replaceChildren(
    cell('Run rate', rate.toFixed(2)), cell('Last 5 overs', `${perOver.slice(-5).reduce((t, o) => t + o[1], 0)} runs`),
    cell('Projected (20 overs)', Math.round(runs + (rate * (120 - bowled)) / 6)), cell('Balls left', 120 - bowled));
  const stand = cur.slice(cur.map((b) => b.is_wicket).lastIndexOf(true) + 1);
  mini.replaceChildren(
    cell('Last 6 balls', cur.slice(-6).map(mark).join('  ')), cell('Partnership', `${total(stand)} (${legal(stand)})`),
    cell('Fours / Sixes', `${cur.filter((b) => b.runs === 4).length} / ${cur.filter((b) => b.runs === 6).length}`));

  let chart = $('chart');
  if (!chart) { chart = make('div', { id: 'chart' }); $('overs').after(chart); }
  const top = Math.max(1, ...perOver.map((o) => o[1]));
  chart.replaceChildren(...perOver.map(([n, r]) => {
    const bar = make('i', { title: `Over ${n}: ${r} runs` });
    bar.style.height = `${(r / top) * 100}%`;
    return bar;
  }));
  $('info').textContent = `Match ${Math.ceil(inn / 2)}, ${inn % 2 ? '1st' : '2nd'} innings, ${overs(bowled)} overs`;
};
draw();

// Result / target line and player search
const resultLine = make('div', { id: 'result', role: 'status' });
match.after(resultLine);
const found = make('div', { id: 'found' });
resultLine.after(found);

function resultOf(balls, first) {
  const a = balls.filter((b) => b.innings === first);
  const c = balls.filter((b) => b.innings === first + 1);
  if (!a.length || !c.length) return '';
  const wickets = c.filter((b) => b.is_wicket).length;
  if (total(c) > total(a)) return `${TEAMS[1]} won by ${10 - wickets} wickets`;
  if (wickets < 10 && legal(c) < 120) return '';
  return total(a) === total(c) ? 'Match tied' : `${TEAMS[0]} won by ${total(a) - total(c)} runs`;
}

function showPlayer() {
  const q = search.value.trim().toLowerCase();
  const balls = [...all.values()];
  if (q.length < 2 || !balls.length) return found.replaceChildren();
  const inn = Math.max(...balls.map((b) => b.innings));
  const now = balls.filter((b) => b.innings >= inn - ((inn - 1) % 2)); // this match only
  const names = [...new Set(now.flatMap((b) => [b.batter, b.bowler]))].filter((n) => n.toLowerCase().includes(q));
  if (!names.length) return found.replaceChildren(make('section', { textContent: 'No player with that name has played in this match yet.' }));
  found.replaceChildren(...names.map((name) => {
    const box = make('section', {});
    box.append(make('h2', { textContent: name }));
    const bat = batting(now, name);
    const bowl = bowling(now, name);
    if (now.some((b) => b.batter === name)) {
      box.append(table(['Runs', 'Balls', '4s', '6s', 'Strike rate', 'Status'], [[bat.runs, bat.faced, bat.fours, bat.sixes,
        bat.faced ? Math.round((bat.runs * 100) / bat.faced) : 0, bat.out ? 'Out' : 'Not out']]));
    }
    if (now.some((b) => b.bowler === name)) box.append(table(['Overs', 'Runs given', 'Wickets'], [[bowl.overs, bowl.runs, bowl.wickets]]));
    return box;
  }));
}

const drawStats = draw;
draw = () => {
  drawStats();
  const balls = [...all.values()];
  if (!balls.length) return;
  const inn = Math.max(...balls.map((b) => b.innings));
  if (inn % 2 === 0) {
    const need = total(balls.filter((b) => b.innings === inn - 1)) + 1 - total(balls.filter((b) => b.innings === inn));
    const left = 120 - legal(balls.filter((b) => b.innings === inn));
    resultLine.textContent = resultOf(balls, inn - 1) || `${TEAMS[1]} need ${need} runs from ${left} balls`;
  } else {
    const last = inn > 2 ? resultOf(balls, inn - 2) : '';
    resultLine.textContent = last ? `Last match: ${last}` : '';
  }
  showPlayer();
};
draw();
