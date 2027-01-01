'use strict';
// Task queue: line up several jobs in one breath, Clickora runs them one by
// one with visible progress ("Kaam 2/3"). Stored locally only. Risky, stop,
// undo, routine or nested queue steps are refused, so a queue can never
// smuggle a send/delete/pay past approval. If one job does not finish, the
// rest stay queued instead of running blind on a changed screen.
const { isRiskyText } = require('./safety');
const { isStopCommand } = require('./parser');
const { isUndoCommand } = require('./undo');
const { parseRoutineCommand } = require('./routines');
const MAX_QUEUE = 10;
function splitJobs(text) {
  return String(text || '').split(';').map((s) => s.trim()).filter(Boolean);
}
function parseQueueCommand(text) {
  const t = String(text || '').trim();
  let m = t.match(/^(?:queue|قطار|कतार)\s+(?:mein\s+)?(?:dalo|add karo|डालो|ڈالو)\s*[:\-]?\s+(.+)$/iu);
  if (m) return { type: 'add', items: splitJobs(m[1]) };
  m = t.match(/^(?:queue|قطار|कतार)\s+(?:chalao|run karo|चलाओ|چلاؤ)\s*[:\-]\s*(.+)$/iu);
  if (m) return { type: 'run_now', items: splitJobs(m[1]) };
  if (/^(?:queue|قطار|कतार)\s+(?:chalao|run karo|चलाओ|چلاؤ)$/iu.test(t)) return { type: 'run' };
  if (/^(?:queue|قطار|कतार)\s+(?:dikhao|dikha do|show|दिखाओ|دکھاؤ)$/iu.test(t)) return { type: 'list' };
  if (/^(?:queue|قطار|कतार)\s+(?:saaf karo|clear karo|clear|साफ करो|صاف کرو)$/iu.test(t)) return { type: 'clear' };
  return null;
}
function validateJob(job) {
  if (parseQueueCommand(job)) return 'Queue ke andar queue nahi chal sakti.';
  if (parseRoutineCommand(job)) return 'Queue mein routine wala step nahi.';
  if (isStopCommand(job)) return 'Stop wala step queue mein nahi.';
  if (isUndoCommand(job)) return 'Undo wala step queue mein nahi.';
  if (isRiskyText(job)) return `Risky step queue mein nahi hota: ${job}`;
  return null;
}
function enqueue(queue, items) {
  const current = Array.isArray(queue) ? queue : [];
  if (!Array.isArray(items) || !items.length) return { ok: false, error: 'Queue khaali hai.' };
  if (current.length + items.length > MAX_QUEUE) {
    return { ok: false, error: `Queue mein zyada se zyada ${MAX_QUEUE} kaam.` };
  }
  for (const job of items) {
    const err = validateJob(job); // re-checked again at run time
    if (err) return { ok: false, error: err };
  }
  return { ok: true, queue: [...current, ...items] };
}
function listQueue(queue) {
  const items = Array.isArray(queue) ? queue : [];
  return items.length
    ? items.map((job, i) => `${i + 1}. ${job}`).join('\n')
    : 'Queue khaali hai. Bolo: queue mein dalo Chrome kholo; neeche scroll';
}
async function runQueue(items, runStep, signal = null, onProgress = () => {}) {
  const jobs = Array.isArray(items) ? items : [];
  const results = [];
  for (let i = 0; i < jobs.length; i += 1) {
    if (signal && signal.cancelled) return { status: 'cancelled', results, remaining: jobs.slice(i) };
    const err = validateJob(jobs[i]); // file may have been hand-edited
    if (err) return { status: 'refused', error: err, results, remaining: jobs.slice(i) };
    onProgress({ index: i, total: jobs.length, job: jobs[i] });
    const r = await runStep(jobs[i]);
    results.push({ job: jobs[i], status: r && r.status });
    if (!r || r.status !== 'done') {
      return { status: (r && r.status) || 'error', results, remaining: jobs.slice(i + 1) };
    }
  }
  return { status: 'done', results, remaining: [] };
}
module.exports = { parseQueueCommand, validateJob, enqueue, listQueue, runQueue, MAX_QUEUE };
