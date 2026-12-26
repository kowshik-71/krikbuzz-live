// PWA offline scorecard, wicket alerts, voice questions.
// Uses $, api, say and token from index.html.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');

// 1. Offline scorecard: keep a snapshot of what is on screen
setInterval(() => {
  if ($('score').textContent === '–' || !navigator.onLine) return;
  localStorage.setItem('snapshot', JSON.stringify({
    score: $('score').textContent,
    info: $('info').textContent,
    balls: [...$('feed').children].slice(0, 30).map((li) => li.textContent),
  }));
}, 3000);

if (!navigator.onLine) {
  const saved = JSON.parse(localStorage.getItem('snapshot') || 'null');
  if (saved) {
    $('score').textContent = saved.score;
    $('info').textContent = saved.info + ' (offline copy)';
    $('feed').replaceChildren(...saved.balls.map((text) =>
      Object.assign(document.createElement('li'), { textContent: text })));
  }
  addEventListener('online', () => location.reload());
}

const addButton = (label, parent, onClick) => {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  button.addEventListener('click', () => onClick(button).catch((err) => say(err.message)));
  parent.append(button);
};

// 2. Push notifications for wickets
if ('PushManager' in window) {
  addButton('Alert me on wickets', $('predict'), async (button) => {
    if (!token) throw new Error('Log in to get wicket alerts.');
    const { key } = await api('/api/push/key');
    if (!key) throw new Error('Alerts are not set up on this server.');
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Allow notifications in your browser.');
    const registration = await navigator.serviceWorker.ready;
    const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('/api/push/subscribe', sub.toJSON());
    button.textContent = 'Wicket alerts on';
    await registration.showNotification('Alerts are on', { body: 'This is a test notification.' });
  });
}

// 3. Voice "Ask the match": one click = one question = one answer
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Recognition) {
  let mic = null;
  let timer = null;
  const stopAll = () => {
    clearTimeout(timer);
    if (mic) { mic.onresult = null; mic.onend = null; mic.abort(); mic = null; }
    speechSynthesis.cancel();
  };

  // Keeps listening until 2 seconds of silence, then asks once
  addButton('Ask by voice', $('ask'), async () => {
    if (!token) throw new Error('Log in to ask a question.');
    stopAll();
    let heard = '';
    mic = new Recognition();
    mic.lang = 'en-IN';
    mic.continuous = true;
    mic.interimResults = true;
    const waitFor = (ms) => { clearTimeout(timer); timer = setTimeout(() => mic && mic.stop(), ms); };
    mic.onresult = (event) => {
      heard = [...event.results].map((r) => r[0].transcript).join(' ').trim();
      $('question').value = heard;
      waitFor(2000);
    };
    mic.onerror = (e) => { if (e.error !== 'aborted') say('Could not hear you: ' + e.error); };
    mic.onend = async () => {
      clearTimeout(timer);
      mic = null;
      if (!heard) return;
      say('');
      try {
        const { answer } = await api(API + '/ask', { question: heard });
        $('answer').textContent = answer;
        speechSynthesis.cancel();
        speechSynthesis.speak(new SpeechSynthesisUtterance(answer));
      } catch (err) { say(err.message); }
    };
    say('Listening… speak your full question');
    mic.start();
    waitFor(8000);
  });
  addButton('Stop voice', $('ask'), async () => { stopAll(); say(''); });
  addEventListener('pagehide', stopAll);
}

// 4. Wicket alerts: banner + blinking tab title (no permission needed) + system notification
const banner = document.createElement('div');
banner.setAttribute('role', 'alert');
banner.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;background:#c92a2a;color:#fff;padding:14px;border-radius:8px;text-align:center;font-weight:600;z-index:9';
banner.hidden = true;
document.body.append(banner);
let blink = null;

function wicketAlert(text) {
  banner.textContent = 'WICKET! ' + text;
  banner.hidden = false;
  clearInterval(blink);
  let on = false;
  blink = setInterval(() => { on = !on; document.title = on ? '🔴 WICKET!' : 'Krikbuzz Live'; }, 800);
  setTimeout(() => { banner.hidden = true; clearInterval(blink); document.title = 'Krikbuzz Live'; }, 8000);
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker.ready.then((reg) => reg.showNotification('Wicket!', {
      body: text, icon: '/icon.svg', tag: 'wicket', renotify: true,
    })).catch((err) => say('Notification failed: ' + err.message));
  }
}
addButton('Test alert', $('predict'), async () => {
  if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  wicketAlert(`This is a test. Notification permission: ${window.Notification?.permission || 'not supported'}`);
});

const showBall = onBall;
onBall = (b) => {
  const fresh = b.seq > lastSeq;
  showBall(b);
  // Replayed balls carry a timestamp, live ones do not
  if (fresh && b.is_wicket && !b.created_at) wicketAlert(`${b.batter} is out: ${b.dismissal || `b ${b.bowler}`}`);
};

// 5. Innings summary card
const card = document.createElement('section');
card.innerHTML = '<h2>Last innings summary</h2><p>Shown when an innings ends.</p><ul></ul>';
document.querySelector('main').append(card);
async function loadSummary() {
  const { latest } = await api(API + '/summary');
  if (!latest) return;
  card.querySelector('p').textContent = `Innings ${latest.innings}: ${latest.summary}`;
  card.querySelector('ul').replaceChildren(...latest.highlights.map((text) =>
    Object.assign(document.createElement('li'), { textContent: text })));
}
loadSummary().catch(() => {});
setInterval(() => loadSummary().catch(() => {}), 30000);