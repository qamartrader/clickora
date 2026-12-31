'use strict';
// Undo last: reverse the most recent finished run when that is honestly
// reversible. Scroll flips direction, typed text is removed by character
// count (the journal never stored the text itself), Tab goes Shift+Tab.
// Clicks are refused plainly — Clickora cannot know what a click changed,
// so it never guesses an inverse for one.
const UNDO = /^(undo( karo)?|wapas karo|wapas lo|peeche karo|वापस करो|वापस लो|واپس کرو|واپس لو)[.!]?$/i;
function isUndoCommand(text) { return UNDO.test(String(text || '').trim()); }
function inverseStep(step) {
  if (!step || typeof step !== 'object') return null;
  if (step.action === 'scroll' && (step.direction === 'down' || step.direction === 'up')) {
    return { action: 'scroll', direction: step.direction === 'down' ? 'up' : 'down', amount: step.amount || 600, local: true };
  }
  if (step.action === 'type') {
    const n = Number(step.typedChars) || String(step.text || '').length;
    if (n > 0) return { action: 'key', key: 'backspace', repeat: n, local: true };
    return null;
  }
  if (step.action === 'key' && String(step.key).toLowerCase() === 'tab') {
    return { action: 'key', key: 'shift_tab', local: true };
  }
  return null; // click / enter / escape: no honest inverse
}
// Only the newest finished, non-dry-run entry is a candidate. If that one
// is not reversible we refuse instead of reaching back to an older run
// whose screen context may be long gone.
function planUndo(entries) {
  const list = Array.isArray(entries) ? entries : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const e = list[i];
    if (!e || e.dryRun || e.status !== 'done') continue;
    const steps = Array.isArray(e.steps) ? e.steps : [];
    if (!steps.length) return { ok: false, reason: 'empty' };
    const inverses = [];
    for (let j = steps.length - 1; j >= 0; j -= 1) {
      const inv = inverseStep(steps[j]);
      if (!inv) return { ok: false, reason: 'not_reversible', action: steps[j].action };
      inverses.push(inv);
    }
    return { ok: true, instruction: e.instruction, steps: inverses };
  }
  return { ok: false, reason: 'nothing' };
}
module.exports = { isUndoCommand, inverseStep, planUndo };
