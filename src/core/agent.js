'use strict';
// The loop: screenshot -> model step -> safety gate -> execute -> repeat.
// Every dependency is injected, so the whole loop is unit-testable with mocks
// and dry-run mode never touches the real mouse.
const { parseLocal } = require('./parser');
const { approve } = require('./safety');
const { toPixels } = require('./coords');
const { makeEntry } = require('./journal');
const { detectLoop } = require('./loopguard');

async function runInstruction({
  instruction,
  capture,          // async () => { imageBase64, display:{width,height} }
  ask,              // async ({instruction, history, imageBase64}) => step
  execute,          // async (stepWithPixels) => void
  approver,         // async (step, instruction) => boolean (risky only)
  onEvent = () => {},
  maxSteps = 8,
  dryRun = false,
  onJournal = null, // async (entry) => void, audit record of the run
  signal = null,    // { cancelled: boolean } — flip it to stop mid-task
}) {
  const history = [];
  const finish = async (result) => {
    if (typeof onJournal === 'function') {
      try { await onJournal(makeEntry({ instruction, status: result.status, history, dryRun })); } catch { /* journal never blocks the agent */ }
    }
    return result;
  };
  const cancelled = () => !!(signal && signal.cancelled);
  const stopNow = () => { onEvent({ type: 'cancelled' }); return finish({ status: 'cancelled', history }); };
  if (cancelled()) return stopNow();
  const local = parseLocal(instruction);
  if (local) {
    if (!(await approve(approver, local, instruction))) {
      onEvent({ type: 'denied', step: local });
      return finish({ status: 'denied', history });
    }
    if (cancelled()) return stopNow();
    onEvent({ type: 'step', step: local, dryRun });
    if (!dryRun) await execute(local);
    history.push(local);
    return finish({ status: 'done', history });
  }
  for (let i = 0; i < maxSteps; i += 1) {
    if (cancelled()) return stopNow();
    const shot = await capture();
    if (cancelled()) return stopNow();
    const step = await ask({ instruction, history, imageBase64: shot.imageBase64 });
    if (cancelled()) return stopNow();
    if (step.action === 'done') { onEvent({ type: 'done', step }); return finish({ status: 'done', history }); }
    if (step.action === 'ask') { onEvent({ type: 'ask', step }); return finish({ status: 'ask', question: step.question, history }); }
    if (step.action === 'click' || step.action === 'double_click') {
      const px = toPixels(step, shot.display);
      if (!px) return finish({ status: 'error', error: 'Bad coordinates from model', history });
      step.pixels = px;
    }
    const loop = detectLoop(history, step);
    if (loop.loop) {
      onEvent({ type: 'loop_stopped', step, kind: loop.kind });
      return finish({ status: 'loop_stopped', kind: loop.kind, history });
    }
    if (!(await approve(approver, step, instruction))) {
      onEvent({ type: 'denied', step });
      return finish({ status: 'denied', history });
    }
    if (cancelled()) return stopNow();
    onEvent({ type: 'step', step, dryRun });
    if (!dryRun) await execute(step);
    history.push(step);
  }
  return finish({ status: 'max_steps', history });
}
module.exports = { runInstruction };
