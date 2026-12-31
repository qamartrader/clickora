'use strict';
// Audit journal: every run is recorded locally so the user can see exactly
// what Clickora did, what was denied, and replay the story later.
// Privacy: typed text and API keys are never stored — only action names,
// targets and outcomes.
const MAX_ENTRIES = 200;
function redactStep(step) {
  if (!step || typeof step !== 'object') return { action: 'unknown' };
  const out = { action: String(step.action || 'unknown') };
  if (step.target) out.target = String(step.target).slice(0, 120);
  if (step.direction) out.direction = String(step.direction);
  if (step.amount) out.amount = Number(step.amount) || 600;
  if (step.key) out.key = String(step.key);
  if (step.action === 'type') out.typedChars = String(step.text || '').length; // never the text itself
  if (step.risky) out.risky = true;
  if (step.local) out.local = true;
  return out;
}
function makeEntry({ instruction, status, history = [], dryRun = false, at = new Date().toISOString() }) {
  return {
    at,
    instruction: String(instruction || '').slice(0, 200),
    status: String(status || 'unknown'),
    dryRun: dryRun === true,
    steps: history.map(redactStep),
  };
}
function appendEntry(entries, entry, max = MAX_ENTRIES) {
  const list = Array.isArray(entries) ? entries.slice() : [];
  list.push(entry);
  return list.slice(-Math.max(1, max));
}
function summarize(entry) {
  if (!entry) return '';
  const steps = (entry.steps || []).map((s) => s.action + (s.target ? `: ${s.target}` : '')).join(' -> ');
  return `${entry.at} [${entry.status}] ${entry.instruction}${steps ? ` (${steps})` : ''}${entry.dryRun ? ' [dry run]' : ''}`;
}
module.exports = { MAX_ENTRIES, redactStep, makeEntry, appendEntry, summarize };
