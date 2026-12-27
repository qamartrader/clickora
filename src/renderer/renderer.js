'use strict';
const log = document.getElementById('log');
const input = document.getElementById('input');
function line(text, cls) {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  d.textContent = text;
  log.appendChild(d); log.scrollTop = log.scrollHeight;
}
let spokenReplies = false;
function speak(text) {
  if (!spokenReplies || !window.speechSynthesis) return;
  try { const u = new SpeechSynthesisUtterance(text); u.lang = 'ur-PK'; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch { /* voice is optional */ }
}
window.clickora.onFocus(() => input.focus());
window.clickora.onEvent((m) => {
  if (m.type === 'step') line(`→ ${m.step.action}${m.step.target ? `: ${m.step.target}` : ''}${m.dryRun ? ' (dry run)' : ''}`);
  if (m.type === 'denied') { line('Denied. Nothing was clicked.', 'err'); speak('Approval nahi mili, kuch click nahi hua.'); }
  if (m.type === 'done') { line('Done.', 'ok'); speak('Ho gaya.'); }
  if (m.type === 'routine') line(m.text, 'ok');
  if (m.type === 'ask') line(`? ${m.step.question}`);
  if (m.type === 'cancelled') { line('Ruk gaya. Aagay koi click nahi hoga.', 'err'); speak('Ruk gaya.'); }
});
const STOP_RE = /^(stop|ruk jao|rukjao|bas karo|bas|band karo|roko|रुक जाओ|बस करो|رک جاؤ|بس کرو)[.!]?$/i;
let running = false;
async function stopRun() {
  if (!running) { line('Kuch chal hi nahi raha.'); return; }
  await window.clickora.cancel();
  line('Rok raha hoon…');
}
document.getElementById('stop').addEventListener('click', stopRun);
let lastEsc = 0;
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const now = Date.now();
  if (now - lastEsc < 1000) { lastEsc = 0; stopRun(); } else lastEsc = now;
});
document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  line(`You: ${text}`, 'me');
  if (/^(history|journal)( dikhao| dikha do| show)?$/i.test(text) || text === 'تاریخ دکھاؤ') {
    const entries = await window.clickora.getJournal();
    if (!entries.length) line('Journal khaali hai. Pehla command chala kar dekho.');
    for (const e of entries.slice(0, 10)) line(`${e.at.slice(0, 16).replace('T', ' ')} [${e.status}] ${e.instruction}`);
    return;
  }
  if (STOP_RE.test(text)) { await stopRun(); return; }
  if (running) { line('Pehla kaam chal raha hai — "ruk jao" bolo ya khatam honay do.'); return; }
  running = true;
  let r;
  try { r = await window.clickora.run(text); } finally { running = false; }
  if (r.status === 'error') line(r.error, 'err');
  else if (r.status === 'ask') line(`? ${r.question}`);
  else if (r.status === 'denied') line('Stopped: approval denied.', 'err');
  else if (r.status === 'refused') line(r.error, 'err');
  else if (r.status === 'cancelled') line('Cancelled — journal mein record ho gaya.', 'err');
  else line(`Finished (${r.status}).`, 'ok');
});
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
document.getElementById('mic').addEventListener('click', () => {
  if (!SR) { line('Voice is not available in this build; type instead. Text always works.', 'err'); return; }
  const rec = new SR();
  rec.lang = 'ur-PK';
  rec.onresult = (e) => { input.value = e.results[0][0].transcript; document.getElementById('form').requestSubmit(); };
  rec.onerror = () => line('Voice failed; type instead.', 'err');
  rec.start();
});
(async () => {
  const s = await window.clickora.getSettings();
  for (const id of ['provider', 'apiKey', 'model']) document.getElementById(id).value = s[id] || '';
  document.getElementById('privateMode').checked = !!s.privateMode;
  document.getElementById('dryRun').checked = !!s.dryRun;
  document.getElementById('spokenReplies').checked = !!s.spokenReplies;
  spokenReplies = !!s.spokenReplies;
})();
document.getElementById('save').addEventListener('click', async () => {
  await window.clickora.saveSettings({
    provider: document.getElementById('provider').value,
    apiKey: document.getElementById('apiKey').value,
    model: document.getElementById('model').value,
    privateMode: document.getElementById('privateMode').checked,
    dryRun: document.getElementById('dryRun').checked,
    spokenReplies: document.getElementById('spokenReplies').checked,
  });
  spokenReplies = document.getElementById('spokenReplies').checked;
  line('Settings saved on this PC.', 'ok');
});
line('Bolo ya likho. Risky action par pehle approval mangunga.');
