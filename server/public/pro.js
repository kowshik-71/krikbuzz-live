// Icons, chase tracker, innings comparison and small accessibility fixes
(() => {
  const icon = (path) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  const PATHS = {
    dashboard: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', live: 'M12 12h.01M8 8a6 6 0 000 8M16 8a6 6 0 010 8M5 5a10 10 0 000 14M19 5a10 10 0 010 14',
    scorecard: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4', predict: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
    leaders: 'M8 4h8v5a4 4 0 01-8 0zM8 6H4c0 3 2 4 4 4M16 6h4c0 3-2 4-4 4M12 13v5M8 21h8', chat: 'M4 5h16v11H9l-5 4z',
    ask: 'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3', info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7h.01',
    globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', bat: 'M14 4l6 6-9 9-6-6zM5 19l-2 2M19 18h.01',
  };
  const label = (button, key) => {
    const text = button.textContent.replace(/^[^A-Za-z]+/, '');
    button.innerHTML = icon(PATHS[key]);
    button.append(text);
  };
  document.querySelectorAll('#side nav button').forEach((b) => label(b, b.dataset.go));
  document.querySelectorAll('#comps button').forEach((b, i) => label(b, i ? 'bat' : 'globe'));
  document.querySelector('#side>b').innerHTML = '<span aria-hidden="true">🏏</span><span>Krik<i>buzz</i></span>';
  document.querySelector('#title p').textContent = 'Every ball. Every boundary. All on Krikbuzz.';
  $('bell').setAttribute('aria-label', 'Wicket alerts');

  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) $('ask').after(el('p', 'Voice questions are not supported in this browser. You can type instead.', 'note'));
  if (!('PushManager' in window)) $('predict').after(el('p', 'Wicket push notifications are not supported in this browser.', 'note'));

  const chase = el('div');
  chase.id = 'chase';
  resultLine.after(chase);

  const panel = el('section');
  panel.dataset.box = 'compare';
  panel.innerHTML = '<h2>Innings comparison</h2><div></div><details><summary>Runs per over as a table</summary><div></div></details>';
  const [, chart, details] = panel.children;
  document.querySelector('main').append(panel);
  ['dashboard', 'live', 'scorecard'].forEach((view) => { VIEWS[view].compare = 6; });
  showTab(document.body.dataset.view);

  // Cumulative runs and wickets after each over
  const byOver = (list) => unique(list, 'over_no').reduce((out, n) => {
    const over = list.filter((b) => b.over_no === n);
    const before = out.length ? out[out.length - 1].sum : 0;
    out.push({ n, runs: total(over), sum: before + total(over), wickets: over.filter((b) => b.is_wicket).length });
    return out;
  }, []);

  function update() {
    const balls = [...all.values()].sort((a, b) => a.seq - b.seq);
    if (!balls.length) return;
    const inn = balls[balls.length - 1].innings;
    const first = inn % 2 ? inn : inn - 1;
    const innings = [0, 1].map((i) => balls.filter((b) => b.innings === first + i));

    const chasing = inn % 2 === 0 && innings[0].length > 0;
    chase.hidden = !chasing;
    resultLine.hidden = chasing && !resultOf(balls, first);
    if (chasing) {
      const target = total(innings[0]) + 1;
      const score = total(innings[1]);
      const need = Math.max(0, target - score);
      const left = Math.max(0, 120 - legal(innings[1]));
      const cells = [['Target', target], ['Score', `${score}-${innings[1].filter((b) => b.is_wicket).length}`],
        ['Runs needed', need], ['Balls left', left], ['Required rate', need && left ? ((need * 6) / left).toFixed(2) : '–']];
      chase.innerHTML = `<div class="row">${cells.map(([k, v]) => `<div>${k}<strong>${v}</strong></div>`).join('')}</div>
        <progress max="${target}" value="${Math.min(score, target)}" aria-label="Chase progress"></progress>`;
    }

    if (!innings[1].length || !innings[0].length) {
      chart.textContent = 'The comparison appears when the second innings begins.';
      details.hidden = true;
      panel.querySelector('details').hidden = true;
      return;
    }
    panel.querySelector('details').hidden = false;
    details.hidden = false;
    const data = innings.map(byOver);
    const top = Math.max(10, ...data.map((d) => d[d.length - 1].sum));
    const x = (n) => 34 + (n / 20) * 556;
    const y = (v) => 190 - (v / top) * 170;
    const line = (d, color) => `<polyline fill="none" stroke="${color}" stroke-width="3" points="${x(0)},${y(0)} ${d.map((o) => `${x(o.n)},${y(o.sum)}`).join(' ')}"/>`
      + d.filter((o) => o.wickets).map((o) => `<circle cx="${x(o.n)}" cy="${y(o.sum)}" r="4" fill="#ff4d5e"/>`).join('');
    const summary = TEAMS.map((t, i) => `${t} ${data[i][data[i].length - 1].sum} after ${data[i].length} overs`).join(', ');
    chart.innerHTML = `<p class="note"><b style="color:#5b9bff">■ India</b> &nbsp; <b style="color:#d5d9e6">■ New Zealand</b> &nbsp; Red dot: wicket in that over</p>
      <svg viewBox="0 0 600 212" role="img" aria-label="Cumulative runs. ${summary}">
      ${[0, 0.5, 1].map((f) => `<path d="M34 ${y(top * f)}H590" stroke="#ffffff22"/><text x="0" y="${y(top * f) + 4}">${Math.round(top * f)}</text>`).join('')}
      ${[0, 5, 10, 15, 20].map((n) => `<text x="${x(n) - 5}" y="208">${n}</text>`).join('')}
      ${line(data[0], '#5b9bff')}${line(data[1], '#d5d9e6')}</svg>`;
    const rows = Array.from({ length: Math.max(data[0].length, data[1].length) }, (_, i) =>
      [i + 1, data[0][i]?.runs ?? '-', data[1][i]?.runs ?? '-']);
    details.replaceChildren(table(['Over', 'India', 'New Zealand'], rows));
  }

  const before = draw;
  draw = () => {
    // Keep keyboard focus on the scorecard team buttons while they are redrawn
    const picked = [...document.querySelectorAll('.picks button')].indexOf(document.activeElement);
    before();
    if (picked >= 0) document.querySelectorAll('.picks button')[picked]?.focus({ preventScroll: true });
    const inn = Math.max(...[...all.values()].map((b) => b.innings));
    const current = [...all.values()].filter((b) => b.innings === inn);
    document.querySelectorAll('#players .player').forEach((card) => {
      const [kind, name] = card.children[1].children;
      if (kind.textContent !== 'Batter') return;
      const p = batting(current, name.textContent);
      card.children[1].append(el('span', `SR ${p.faced ? Math.round((p.runs * 100) / p.faced) : 0} · 4s ${p.fours} · 6s ${p.sixes}`, 'extra'));
    });
    const chartBars = $('chart');
    if (chartBars) {
      chartBars.setAttribute('role', 'img');
      chartBars.setAttribute('aria-label', `Runs by over: ${[...chartBars.children].map((c) => c.title).join(', ')}`);
    }
    update();
  };
  draw();

  // Offline copy: show it whenever the server cannot be reached,
  // because navigator.onLine can stay true without a working connection
  fetch(API + '/score').catch(() => {
    const saved = JSON.parse(localStorage.getItem('snapshot') || 'null');
    if (!saved) return say('You are offline and no score has been saved yet.');
    $('score').textContent = saved.score;
    $('info').textContent = saved.info.replace(/ \(offline copy\)/g, '') + ' (offline copy)';
    $('feed').replaceChildren(...saved.balls.map((text) => el('li', text)));
    say('You are offline. Showing the last saved score.');
    const retry = setInterval(() => fetch(API + '/score').then(() => { clearInterval(retry); location.reload(); }).catch(() => {}), 4000);
  });
})();