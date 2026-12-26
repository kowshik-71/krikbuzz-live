// India v New Zealand: flags, jerseys, umpire signals. Scores are simulated.
TEAMS[0] = 'India';
TEAMS[1] = 'New Zealand';

const star = (x, y) => `<text x="${x}" y="${y}" font-size="11" text-anchor="middle" fill="#c8102e" stroke="#fff" stroke-width=".5">★</text>`;
const FLAGS = [
  `<svg viewBox="0 0 52 52" width="52" height="52" role="img" aria-label="Flag of India"><rect width="52" height="17.4" fill="#ff9933"/><rect y="17.3" width="52" height="17.4" fill="#fff"/><rect y="34.6" width="52" height="17.4" fill="#138808"/><circle cx="26" cy="26" r="7" fill="none" stroke="#000080" stroke-width="1.5"/><path d="M26 19v14M19 26h14M21 21l10 10M31 21L21 31" stroke="#000080"/></svg>`,
  `<svg viewBox="0 0 52 52" width="52" height="52" role="img" aria-label="Flag of New Zealand"><rect width="52" height="52" fill="#012169"/><path d="M0 0l26 20M26 0L0 20" stroke="#fff" stroke-width="4"/><path d="M13 0v20M0 10h26" stroke="#fff" stroke-width="6"/><path d="M13 0v20M0 10h26" stroke="#c8102e" stroke-width="3"/>${star(39, 14)}${star(31, 28)}${star(46, 27)}${star(39, 45)}</svg>`,
];
document.querySelectorAll('.match .side').forEach((side, i) => {
  side.querySelector('.badge').innerHTML = FLAGS[i];
  side.querySelector('.badge').style.overflow = 'hidden';
  side.querySelector('div').textContent = TEAMS[i];
});
document.querySelector('.tag span').textContent = '🏆 IND v NZ · T20 · SIMULATED MATCH';
document.querySelector('[data-box=info] p').textContent = 'India v New Zealand demo. Player names are real; every score is simulated.';

const paintScore = drawScore;
drawScore = () => { paintScore(); $('team').textContent = `${TEAMS[(s.innings - 1) % 2]} batting`; };

// Cartoon players (not real likenesses): batter has helmet, pads and bat; bowler has cap and ball
function figure(team, bowler, name) {
  const shirt = ['#1769e0', '#111317'][team];
  const n = [...name].reduce((t, c) => t + c.charCodeAt(0), 0);
  const skin = ['#c98b60', '#b9784e', '#e0ac82', '#a86b45'][team ? 2 : [0, 1, 3][n % 3]];
  return `<svg viewBox="0 0 72 84" width="72" height="84" role="img" aria-label="${bowler ? 'Bowler' : 'Batter'}">
<rect width="72" height="84" fill="#26335c"/><circle cx="34" cy="24" r="12" fill="${skin}"/>
${n % 2 ? '<path d="M25 28q9 16 18 0q-9 5-18 0z" fill="#2b1a12"/>' : ''}
<path d="M30 23h1M38 23h1" stroke="#111" stroke-width="3" stroke-linecap="round"/>
<path d="M21 21q1-17 13-17t13 17z" fill="${shirt}" stroke="#fff" stroke-width="1"/>
${bowler ? `<path d="M34 20h20" stroke="${shirt}" stroke-width="4"/>` : '<path d="M23 26h22M25 31h18M34 22v11" stroke="#cfd6e4" stroke-width="1.5"/>'}
<path d="M10 84V54q2-13 18-16l6 6 6-6q16 3 18 16v30z" fill="${shirt}" stroke="#fff" stroke-width="1"/>
<text x="34" y="62" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">${['IND', 'NZ'][team]}</text>
${bowler ? `<path d="M50 48l14-22" stroke="${skin}" stroke-width="6" stroke-linecap="round"/><circle cx="65" cy="22" r="6" fill="#c92a2a"/>`
    : '<path d="M20 70v14M48 70v14" stroke="#f4f4f4" stroke-width="10"/><path d="M54 80l12-40" stroke="#e8c27a" stroke-width="7" stroke-linecap="round"/>'}</svg>`;
}
const drawJerseys = draw;
draw = () => {
  drawJerseys();
  if (!all.size) return;
  const inn = Math.max(...[...all.values()].map((b) => b.innings));
  document.querySelectorAll('.player').forEach((card) => {
    const [label, name] = card.children[1].children;
    const bowler = label.textContent.toLowerCase().includes('bowler');
    card.querySelector('.face').innerHTML = figure((inn + (bowler ? 0 : 1)) % 2, bowler, name.textContent);
  });
};
draw();

// Umpire signals
const SIGNALS = {
  four: ['FOUR!', 'M38 52L24 76', 'M62 52L30 56', 'sweep'],
  six: ['SIX!', 'M38 52L28 8', 'M62 52L72 8', ''],
  wicket: ['OUT! WICKET', 'M38 52L28 78', 'M62 52L70 34L70 12', ''],
  wide: ['WIDE', 'M38 52L4 52', 'M62 52L96 52', ''],
  noball: ['NO BALL', 'M38 52L28 78', 'M62 52L96 52', ''],
};
document.head.append(make('style', { textContent: `.stats{grid-template-columns:1fr 1fr 130px 1fr 1fr!important;align-items:center}
#umpire{height:118px;border-radius:14px;background:#ffffff14;color:#fff;text-align:center;font:700 17px/1.1 "Barlow Condensed",sans-serif}
#umpire svg{display:block;margin:0 auto}#umpire:not(.idle){background:#fff;color:#101633}#umpire.wicket:not(.idle){background:#e0243a;color:#fff}
.match.out{background:#8f1024!important;box-shadow:0 0 0 3px #ff4d5e}
.sweep{transform-origin:62px 52px;animation:sweep .5s ease-in-out infinite alternate}@keyframes sweep{to{transform:rotate(-35deg)}}
@media(max-width:900px){.stats{grid-template-columns:1fr 1fr!important}#umpire{grid-column:1/-1;order:9}}` }));
const umpire = make('div', { id: 'umpire', role: 'status' });
let hideSignal = null;
function pose(kind) {
  const [label, left, right, motion] = SIGNALS[kind] || ['UMPIRE', 'M38 52L28 78', 'M62 52L72 78', ''];
  umpire.className = kind || 'idle';
  umpire.innerHTML = `<svg viewBox="0 0 100 130" width="74" height="96" aria-hidden="true">
<circle cx="50" cy="30" r="13" fill="#c98b60"/><path d="M34 24q16-22 32 0z" fill="#f4f4f4" stroke="#333"/>
<path d="M36 46h28l3 40H33z" fill="#e5a50a" stroke="#333"/>
<text x="50" y="68" font-size="13" font-weight="700" text-anchor="middle" fill="#101633">ICC</text>
<path d="M42 86l-4 40M58 86l4 40" stroke="#222" stroke-width="10"/>
<path d="${left}" fill="none" stroke="#333" stroke-width="7" stroke-linecap="round"/>
<path class="${motion}" d="${right}" fill="none" stroke="#333" stroke-width="7" stroke-linecap="round"/></svg><div>${label}</div>`;
}
function signal(kind) {
  pose(kind);
  match.classList.toggle('out', kind === 'wicket');
  clearTimeout(hideSignal);
  hideSignal = setTimeout(() => { pose(); match.classList.remove('out'); }, 1800);
}

// The stats row is rebuilt on every ball, so put the umpire back in its middle
const placeUmpire = () => { if (stats.children.length) stats.insertBefore(umpire, stats.children[2]); };
const drawStatsRow = draw;
draw = () => { drawStatsRow(); placeUmpire(); };
pose();
placeUmpire();

const paintBall = onBall;
onBall = (b) => {
  const live = b.seq > lastSeq && !b.created_at;
  paintBall(b);
  if (!live) return;
  const kind = b.is_wicket ? 'wicket' : b.extra_type || (b.runs === 4 ? 'four' : b.runs === 6 ? 'six' : null);
  if (kind) signal(kind);
};

// This is an international fixture, so that button opens the match
const [international, domestic] = document.querySelectorAll('#comps button');
international.onclick = () => showTab('live');
domestic.onclick = () => say('No domestic match is live right now.');