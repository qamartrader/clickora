'use strict';
const log = document.getElementById('log');
const input = document.getElementById('input');
function line(text, cls) {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  d.textContent = text;
  log.appendChild(d); log.scrollTop = log.scrollHeight;
}
window.clickora.onFocus(() => input.focus());
window.clickora.onEvent((m) => {
  if (m.type === 'step') line(`→ ${m.step.action}${m.step.target ? `: ${m.step.target}` : ''}${m.dryRun ? ' (dry run)' : ''}`);
  if (m.type === 'denied') line('Denied. Nothing was clicked.', 'err');
  if (m.type === 'done') line('Done.', 'ok');
  if (m.type === 'ask') line(`? ${m.step.question}`);
});
document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  line(`You: ${text}`, 'me');
  const r = await window.clickora.run(text);
  if (r.status === 'error') line(r.error, 'err');
  else if (r.status === 'ask') line(`? ${r.question}`);
  else if (r.status === 'denied') line('Stopped: approval denied.', 'err');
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
})();
document.getElementById('save').addEventListener('click', async () => {
  await window.clickora.saveSettings({
    provider: document.getElementById('provider').value,
    apiKey: document.getElementById('apiKey').value,
    model: document.getElementById('model').value,
    privateMode: document.getElementById('privateMode').checked,
    dryRun: document.getElementById('dryRun').checked,
  });
  line('Settings saved on this PC.', 'ok');
});
line('Bolo ya likho. Risky action par pehle approval mangunga.');
