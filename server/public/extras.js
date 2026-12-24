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
  });
}

// 3. Voice "Ask the match"
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Recognition) {
  addButton('Ask by voice', $('ask'), async () => {
    if (!token) throw new Error('Log in to ask a question.');
    const mic = new Recognition();
    mic.lang = 'en-IN';
    mic.onerror = () => say('Could not hear you. Check the microphone permission.');
    mic.onresult = async (event) => {
      $('question').value = event.results[0][0].transcript;
      try {
        const { answer } = await api(API + '/ask', { question: $('question').value });
        $('answer').textContent = answer;
        speechSynthesis.speak(new SpeechSynthesisUtterance(answer));
      } catch (err) { say(err.message); }
    };
    say('Listening…');
    mic.onend = () => { if ($('msg').textContent === 'Listening…') say(''); };
    mic.start();
  });
}
