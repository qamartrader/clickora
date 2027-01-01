'use strict';
// Routines: teach Clickora a multi-step job once, run it by name forever.
// Stored locally only. Risky, nested or stop steps are refused at save AND
// run time, so a routine can never smuggle a send/delete/pay past approval.
const { isRiskyText } = require('./safety');
const { isStopCommand } = require('./parser');
const { isUndoCommand } = require('./undo');
const MAX_STEPS = 8;
function parseRoutineCommand(text) {
  const t = String(text || '').trim();
  let m = t.match(/^(?:routine|روٹین|रूटीन)\s+(?:banao|bana do|save karo|बनाओ)\s+([\p{L}\p{N}_-]+)\s*[:\-]\s*(.+)$/iu);
  if (m) return { type: 'save', name: m[1].toLowerCase(), steps: m[2].split(';').map((s) => s.trim()).filter(Boolean) };
  m = t.match(/^(?:routine|روٹین|रूटीन)\s+([\p{L}\p{N}_-]+)\s+(?:chalao|run karo|चलाओ|چلاؤ)$/iu);
  if (m) return { type: 'run', name: m[1].toLowerCase() };
  if (/^(?:routines?|روٹینز|रूटीन)\s+(?:dikhao|dikha do|show|दिखाओ|دکھاؤ)$/i.test(t)) return { type: 'list' };
  return null;
}
function validateRoutine(steps) {
  if (!Array.isArray(steps) || !steps.length) return 'Routine khaali hai.';
  if (steps.length > MAX_STEPS) return `Routine mein zyada se zyada ${MAX_STEPS} steps.`;
  for (const step of steps) {
    if (parseRoutineCommand(step)) return 'Routine ke andar routine nahi chal sakti.';
    if (/^(?:queue|قطار|कतार)\b/iu.test(step)) return 'Queue wala step routine mein nahi.';
    if (isStopCommand(step)) return 'Stop wala step routine mein nahi.';
    if (isUndoCommand(step)) return 'Undo wala step routine mein nahi.';
    if (isRiskyText(step)) return `Risky step routine mein save nahi hota: ${step}`;
  }
  return null;
}
function saveRoutine(store, name, steps) {
  const err = validateRoutine(steps);
  if (err) return { ok: false, error: err };
  return { ok: true, store: { ...(store || {}), [String(name).toLowerCase()]: steps } };
}
function listRoutines(store) {
  const names = Object.keys(store || {}).sort();
  return names.length ? names.map((n) => `${n}: ${store[n].join(' → ')}`).join('\n') : 'Abhi koi routine nahi. Bolo: routine banao subah: Chrome kholo; neeche scroll';
}
async function runRoutine(store, name, runStep, signal = null) {
  const steps = (store || {})[String(name).toLowerCase()];
  if (!steps) return { status: 'not_found', name };
  const err = validateRoutine(steps); // re-check: file may have been hand-edited
  if (err) return { status: 'refused', error: err };
  const results = [];
  for (const step of steps) {
    if (signal && signal.cancelled) return { status: 'cancelled', results };
    const r = await runStep(step);
    results.push({ step, status: r && r.status });
    if (!r || r.status !== 'done') return { status: (r && r.status) || 'error', results };
  }
  return { status: 'done', results };
}
module.exports = { parseRoutineCommand, validateRoutine, saveRoutine, listRoutines, runRoutine, MAX_STEPS };
