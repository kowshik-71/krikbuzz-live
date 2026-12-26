// "Ask the match": understands many phrasings; every number is calculated here
const HELP = 'You can ask: score, run rate, batters, bowler, top scorer, most wickets, sixes, fours, boundaries, extras, dot balls, last ball, this over, last over, last wicket, teams, or a player name.';

const clean = (q) => ` ${q.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()} `
  .replace(/ (batsman|batsmen|batters|batting|batter|bats|batsmans) /g, ' bat ')
  .replace(/ (bowlers|bowling|bowler) /g, ' bowl ')
  .replace(/ (sixers|sixer|sixes|6s) /g, ' six ')
  .replace(/ (fours|4s) /g, ' four ')
  .replace(/ (wickets|wkts|wkt) /g, ' wicket ').trim();

function smallTalk(question) {
  const q = clean(question);
  if (/^(hi|hii|hello|hey|namaste|namaskaram|good (morning|afternoon|evening))\b/.test(q) && q.split(' ').length <= 4) return `Hello! ${HELP}`;
  if (/how (are|r) (you|u)/.test(q)) return `I am fine and watching the match. ${HELP}`;
  if (/^(ok )?(thanks|thank you)/.test(q)) return 'You are welcome. Enjoy the match!';
  if (/^(bye|goodbye|see you)/.test(q)) return 'Bye! Come back soon.';
  if (/^(help|who are you|what can you do|what can i ask)/.test(q)) return `I am the match assistant. ${HELP}`;
  if (/how.*(predict|points|play)/.test(q)) return 'Predict the next over before it starts: 10 points for the right bucket, 3 for the next one.';
  return null;
}

// Order matters: specific patterns come before general ones
const RULES = [
  ['unsupported', /yesterday|previous|last (match|innings)|next|will|predict|win|winner|weather|over \d|innings \d/],
  ['last_over', /last over|previous over/],
  ['this_over', /(this|current) over/],
  ['last_wicket', /last wicket|who.*(got|is) out|fell|dismissed/],
  ['last_ball', /last ball|just happened|latest ball/],
  ['run_rate', /run ?rate|scoring rate/],
  ['top_scorer', /top ?scor|highest scor|most runs|best bat|leading scor/],
  ['top_wicket_taker', /(most|top).*wicket|best bowl|top bowl|wicket taker/],
  ['most_sixes', /(most|top|maximum).*six/],
  ['most_fours', /(most|top|maximum).*four/],
  ['boundaries', /boundar/],
  ['sixes', /six/],
  ['fours', /four/],
  ['extras', /extra|wide|no ?ball/],
  ['dots', /dot/],
  ['teams', /team|who.*playing|which match/],
  ['bowler', /bowl/],
  ['batters', /bat|crease|striker|who.*playing/],
  ['wickets', /wicket/],
  ['overs', /how many overs|overs? (done|completed|bowled)|balls? (left|remaining)/],
  ['score', /score|total|runs|status|update/],
];

function guessIntent(question) {
  const q = clean(question);
  const rule = RULES.find(([, pattern]) => pattern.test(q));
  return rule ? rule[0] : 'unsupported';
}

const sum = (list, f) => list.reduce((total, b) => total + f(b), 0);
const total = (list) => sum(list, (b) => b.runs + b.extra_runs);
const what = (b) => (b.is_wicket ? 'wicket' : b.extra_type || `${b.runs} run(s)`);

function answerFrom(balls, intent, player, teams) {
  const inn = balls[0].innings;
  const last = balls[balls.length - 1];
  const legal = balls.filter((b) => !b.extra_type);
  const wickets = balls.filter((b) => b.is_wicket);
  const count = (runs) => balls.filter((b) => b.runs === runs).length;
  const overs = `${Math.floor(legal.length / 6)}.${legal.length % 6}`;
  const overText = (n) => {
    const over = balls.filter((b) => b.over_no === n);
    return over.length ? `Over ${n}: ${total(over)} run(s) (${over.map(what).join(', ')}).` : 'That over has not been bowled yet.';
  };
  const leader = (key, value, label) => {
    const totals = {};
    balls.forEach((b) => { totals[b[key]] = (totals[b[key]] || 0) + value(b); });
    const max = Math.max(...Object.values(totals));
    const names = Object.keys(totals).filter((n) => totals[n] === max).join(', ');
    return max ? `${names} with ${max} ${label} (innings ${inn}).` : `No ${label} yet in innings ${inn}.`;
  };

  switch (intent) {
    case 'score': return `Innings ${inn}: ${total(balls)}/${wickets.length} in ${overs} overs.`;
    case 'run_rate': return `Innings ${inn} run rate: ${legal.length ? ((total(balls) * 6) / legal.length).toFixed(2) : 0}.`;
    case 'overs': return `${overs} overs bowled, ${120 - legal.length} balls left.`;
    case 'top_scorer': return leader('batter', (b) => b.runs, 'runs');
    case 'top_wicket_taker': return leader('bowler', (b) => (b.is_wicket ? 1 : 0), 'wicket(s)');
    case 'most_sixes': return leader('batter', (b) => (b.runs === 6 ? 1 : 0), 'six(es)');
    case 'most_fours': return leader('batter', (b) => (b.runs === 4 ? 1 : 0), 'four(s)');
    case 'sixes': return `${count(6)} six(es) in innings ${inn}.`;
    case 'fours': return `${count(4)} four(s) in innings ${inn}.`;
    case 'boundaries': return `${count(4)} four(s) and ${count(6)} six(es) in innings ${inn}.`;
    case 'extras': return `${sum(balls, (b) => b.extra_runs)} extra run(s) in innings ${inn}.`;
    case 'dots': return `${legal.filter((b) => !b.runs && !b.is_wicket).length} dot ball(s) in innings ${inn}.`;
    case 'wickets': return `${wickets.length} wicket(s) down in innings ${inn}.`;
    case 'last_wicket': {
      const w = wickets[wickets.length - 1];
      if (!w) return 'No wicket yet in this innings.';
      return w.dismissal ? `${w.batter} was out: ${w.dismissal}.` : `${w.batter} was out, bowled by ${w.bowler}.`;
    }
    case 'last_ball': return `${last.bowler} to ${last.batter}: ${what(last)}.`;
    case 'this_over': return overText(last.over_no);
    case 'last_over': return overText(last.over_no - 1);
    case 'bowler': return `${last.bowler} bowled the latest over (over ${last.over_no}).`;
    case 'batters': {
      const out = new Set(wickets.map((b) => b.batter));
      const names = [...new Set([...balls].reverse().map((b) => b.batter))].filter((n) => !out.has(n)).slice(0, 2);
      return names.length ? `Batting now: ${names.join(' and ')}.` : 'A new batter is coming in.';
    }
    case 'teams': return teams ? `${teams.team_a} against ${teams.team_b}. ${inn % 2 ? teams.team_a : teams.team_b} are batting.` : HELP;
    case 'player': {
      const name = String(player).toLowerCase();
      const bat = balls.filter((b) => b.batter.toLowerCase() === name);
      const bowl = balls.filter((b) => b.bowler.toLowerCase() === name);
      if (bat.length) {
        return `${bat[0].batter}: ${sum(bat, (b) => b.runs)} runs off ${bat.filter((b) => b.extra_type !== 'wide').length} balls${bat.some((b) => b.is_wicket) ? ', out' : ', not out'}.`;
      }
      if (bowl.length) return `${bowl[0].bowler}: ${bowl.filter((b) => b.is_wicket).length} wicket(s), ${total(bowl)} run(s) given.`;
      return `No data for that player in innings ${inn}.`;
    }
    default: return `Sorry, I can't answer that from this match's data. ${HELP}`;
  }
}

module.exports = { HELP, smallTalk, guessIntent, answerFrom };