'use strict';
// Safety gate: anything that sends, deletes, pays, installs, or shuts down
// needs explicit approval. Deny by default. Works across the four supported
// languages (English, Roman Urdu, Urdu script, Hindi script).
const RISKY = [
  /\b(send|submit|post|publish|pay|payment|buy|order|checkout|delete|remove|erase|format|install|uninstall|shutdown|restart|log ?out|sign ?out|transfer|withdraw|confirm purchase)\b/i,
  /\b(bhejo|bhej do|delete karo|mitao|khatam karo|kharido|order karo|payment karo|band karo pc|pc band|install karo)\b/i,
  /(بھیجو|حذف|مٹاؤ|خریدو|ادائیگی|بند کرو)/,
  /(भेजो|हटाओ|मिटाओ|खरीदो|भुगतान|बंद करो)/,
];
const RISKY_ACTION_TYPES = new Set(['send', 'delete', 'pay', 'shutdown']);
function isRiskyText(text) {
  const t = String(text || '');
  return RISKY.some((re) => re.test(t));
}
function needsApproval(step, instruction) {
  if (!step) return true;
  if (RISKY_ACTION_TYPES.has(step.action)) return true;
  if (step.risky === true) return true;
  if (isRiskyText(instruction)) return true;
  if (step.action === 'type' && isRiskyText(step.text)) return true;
  if (step.action === 'key' && /^(enter|return)$/i.test(String(step.key || '')) && isRiskyText(instruction)) return true;
  return false;
}
// Approval callback must resolve true explicitly; anything else denies.
async function approve(approver, step, instruction) {
  if (!needsApproval(step, instruction)) return true;
  if (typeof approver !== 'function') return false;
  try { return (await approver(step, instruction)) === true; } catch { return false; }
}
module.exports = { isRiskyText, needsApproval, approve };
