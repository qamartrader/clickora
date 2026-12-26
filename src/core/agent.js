'use strict';
// The loop: screenshot -> model step -> safety gate -> execute -> repeat.
// Every dependency is injected, so the whole loop is unit-testable with mocks
// and dry-run mode never touches the real mouse.
const { parseLocal } = require('./parser');
const { approve } = require('./safety');
const { toPixels } = require('./coords');

async function runInstruction({
  instruction,
  capture,          // async () => { imageBase64, display:{width,height} }
  ask,              // async ({instruction, history, imageBase64}) => step
  execute,          // async (stepWithPixels) => void
  approver,         // async (step, instruction) => boolean (risky only)
  onEvent = () => {},
  maxSteps = 8,
  dryRun = false,
}) {
  const history = [];
  const local = parseLocal(instruction);
  if (local) {
    if (!(await approve(approver, local, instruction))) {
      onEvent({ type: 'denied', step: local });
      return { status: 'denied', history };
    }
    onEvent({ type: 'step', step: local, dryRun });
    if (!dryRun) await execute(local);
    history.push(local);
    return { status: 'done', history };
  }
  for (let i = 0; i < maxSteps; i += 1) {
    const shot = await capture();
    const step = await ask({ instruction, history, imageBase64: shot.imageBase64 });
    if (step.action === 'done') { onEvent({ type: 'done', step }); return { status: 'done', history }; }
    if (step.action === 'ask') { onEvent({ type: 'ask', step }); return { status: 'ask', question: step.question, history }; }
    if (step.action === 'click' || step.action === 'double_click') {
      const px = toPixels(step, shot.display);
      if (!px) return { status: 'error', error: 'Bad coordinates from model', history };
      step.pixels = px;
    }
    if (!(await approve(approver, step, instruction))) {
      onEvent({ type: 'denied', step });
      return { status: 'denied', history };
    }
    onEvent({ type: 'step', step, dryRun });
    if (!dryRun) await execute(step);
    history.push(step);
  }
  return { status: 'max_steps', history };
}
module.exports = { runInstruction };
