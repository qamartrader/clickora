'use strict';
// Loop Guard: a vision model can get stuck clicking the same spot, or
// ping-pong between two spots (A-B-A-B), burning steps and API calls.
// Clickora spots both patterns BEFORE the next click and stops cleanly,
// journaling it as loop_stopped instead of running to max steps.
// Privacy: signatures never include typed text — only action, target,
// a coarse coordinate bucket, direction and key name.
function signature(step) {
  if (!step || typeof step !== 'object') return 'unknown';
  const bucket = (v) => (Number.isFinite(Number(v)) ? Math.floor(Number(v) / 40) : '');
  return [
    String(step.action || 'unknown'),
    String(step.target || '').trim().toLowerCase().slice(0, 60),
    bucket(step.x), bucket(step.y),
    String(step.direction || ''), String(step.key || ''),
  ].join('|');
}
function detectLoop(history, step) {
  const sig = signature(step);
  const past = (Array.isArray(history) ? history : []).map(signature);
  const repeats = past.filter((s) => s === sig).length;
  if (repeats >= 2) return { loop: true, kind: 'repeat', signature: sig, repeats: repeats + 1 };
  const n = past.length;
  if (n >= 3) {
    const [a, b, c] = [past[n - 3], past[n - 2], past[n - 1]];
    if (a === c && a !== b && sig === b) return { loop: true, kind: 'pingpong', signature: sig, repeats: 2 };
  }
  return { loop: false, kind: null, signature: sig, repeats: repeats + 1 };
}
module.exports = { signature, detectLoop };
