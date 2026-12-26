// Scorecard: one block per team with the full playing XI
(() => {
  const XI = [
    ['Vaibhav Sooryavanshi', 'Abhishek Sharma', 'Ishan Kishan', 'Shreyas Iyer', 'Tilak Varma', 'Shivam Dube',
      'Axar Patel', 'Mohammed Siraj', 'Prince Yadav', 'Varun Chakaravarthy', 'Arshdeep Singh'],
    ['Tim Seifert', 'Finn Allen', 'Daryl Mitchell', 'Glenn Phillips', 'Bevon Jacobs', 'Michael Bracewell',
      'Mitchell Santner', 'Nathan Smith', 'Adam Milne', 'Jacob Duffy', 'Blair Tickner'],
  ];
  let chosen = null; // null follows the batting team

  const style = document.createElement('style');
  style.textContent = `[data-box=card]{order:-1}.picks{display:flex;gap:10px;margin-bottom:12px}
.picks button{flex:1;background:transparent;box-shadow:none;border:1px solid var(--line)}
.picks button[aria-pressed=true]{background:var(--blue)}
#card tr.batting{background:#3d7bff26}#card tr.batting td:first-child{border-left:3px solid var(--gold);padding-left:8px}
#card tr.yet{color:var(--mute)}#card td small{display:block;color:var(--mute)}#card tr.gone td small{color:#ff8a96}`;
  document.head.append(style);

  function render() {
    const balls = [...all.values()].sort((a, b) => a.seq - b.seq);
    if (!balls.length) return;
    const inn = balls[balls.length - 1].innings;
    const first = inn % 2 ? inn : inn - 1; // India bats in odd innings
    const team = chosen ?? (inn - 1) % 2;
    const innings = balls.filter((b) => b.innings === first + team);
    const live = first + team === inn;
    const wickets = innings.filter((b) => b.is_wicket);

    const picks = el('div', '', 'picks');
    TEAMS.forEach((name, i) => {
      const list = balls.filter((b) => b.innings === first + i);
      const score = list.length ? `${total(list)}-${list.filter((b) => b.is_wicket).length} (${overs(legal(list))})` : 'Yet to bat';
      const button = el('button', `${name}  ${score}`);
      button.type = 'button';
      button.setAttribute('aria-pressed', i === team);
      button.onclick = () => { chosen = i; render(); };
      picks.append(button);
    });

    // Batting order is fixed: two openers, then one more for every wicket
    const came = innings.length ? Math.min(11, wickets.length + 2) : 0;
    const rows = table(['Batter', 'R', 'B', '4s', '6s', 'SR'], []);
    XI[team].forEach((name, i) => {
      const tr = el('tr');
      const cell = el('td', name);
      const stats = batting(innings, name);
      const out = wickets.find((b) => b.batter === name);
      let status = 'yet';
      let note = 'Yet to bat';
      if (i < came) {
        status = out ? 'gone' : live ? 'batting' : '';
        note = out ? `OUT  ${out.dismissal || `b ${out.bowler}`}` : live ? 'Batting' : 'Not out';
      }
      tr.className = status;
      cell.append(el('small', note));
      tr.append(cell);
      const values = i < came
        ? [stats.runs, stats.faced, stats.fours, stats.sixes, stats.faced ? Math.round((stats.runs * 100) / stats.faced) : 0]
        : ['-', '-', '-', '-', '-'];
      values.forEach((v) => tr.append(el('td', v)));
      rows.append(tr);
    });

    const parts = [picks, rows];
    if (innings.length) {
      parts.push(el('p', `Extras: ${innings.reduce((t, b) => t + b.extra_runs, 0)}    Total: ${total(innings)}-${wickets.length} (${overs(legal(innings))} overs)`));
      const names = [...new Set(innings.map((b) => b.bowler))];
      parts.push(table([`${TEAMS[1 - team]} bowling`, 'O', 'R', 'W'],
        names.map((n) => bowling(innings, n)).map((p) => [p.name, p.overs, p.runs, p.wickets])));
    }
    $('card').replaceChildren(...parts);
  }

  const drawBefore = draw;
  draw = () => { drawBefore(); render(); };
  render();
})();
