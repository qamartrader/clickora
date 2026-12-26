'use strict';
// One strict JSON contract for every vision provider. Coordinates are on a
// 0-1000 grid so the answer is resolution independent.
function buildPrompt(instruction, history = []) {
  const done = history.length
    ? `\nSteps already done: ${history.map((h) => h.action).join(', ')}. If the goal is complete, answer {"action":"done","reason":"..."}.`
    : '';
  return [
    'You are Clickora, a careful computer-use agent. Look at the screenshot.',
    `User instruction (may be Hindi, Roman Urdu, Urdu or English): "${instruction}"${done}`,
    'Reply with ONE JSON object only, no markdown, one of:',
    '{"action":"click","x":0-1000,"y":0-1000,"target":"what you will click","risky":false}',
    '{"action":"double_click","x":0-1000,"y":0-1000,"target":"...","risky":false}',
    '{"action":"type","text":"text to type","risky":false}',
    '{"action":"key","key":"enter|escape|tab|backspace","risky":false}',
    '{"action":"scroll","direction":"up|down","amount":600}',
    '{"action":"done","reason":"goal complete"}',
    '{"action":"ask","question":"what you need from the user"}',
    'Set "risky":true if the step sends, deletes, pays, installs, posts or shuts anything down.',
    'Click the centre of the target. Never invent elements that are not visible.',
  ].join('\n');
}
const ACTIONS = new Set(['click', 'double_click', 'type', 'key', 'scroll', 'done', 'ask']);
function parseStep(raw) {
  if (!raw) return null;
  let text = String(raw).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = text.indexOf('{'); const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let obj;
  try { obj = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  if (!obj || !ACTIONS.has(obj.action)) return null;
  if ((obj.action === 'click' || obj.action === 'double_click')) {
    if (!Number.isFinite(Number(obj.x)) || !Number.isFinite(Number(obj.y))) return null;
    obj.x = Math.min(1000, Math.max(0, Number(obj.x)));
    obj.y = Math.min(1000, Math.max(0, Number(obj.y)));
  }
  if (obj.action === 'type' && typeof obj.text !== 'string') return null;
  if (obj.action === 'scroll') {
    obj.direction = obj.direction === 'up' ? 'up' : 'down';
    obj.amount = Math.min(3000, Math.max(100, Number(obj.amount) || 600));
  }
  obj.risky = obj.risky === true;
  return obj;
}
module.exports = { buildPrompt, parseStep };
