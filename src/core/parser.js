'use strict';
// Local fast-path parser: obvious commands never wait for a model round-trip.
// Anything it cannot classify with confidence goes to the vision model.
const { isRiskyText } = require('./safety');

const SCROLL = [
  { dir: 'down', re: /\b(scroll down|neeche scroll|neechay scroll|scroll karo neeche)\b/i },
  { dir: 'up', re: /\b(scroll up|upar scroll|scroll karo upar)\b/i },
  { dir: 'down', re: /(نیچے سکرول|नीचे स्क्रॉल)/ },
  { dir: 'up', re: /(اوپر سکرول|ऊपर स्क्रॉल)/ },
];
const KEYS = [
  { key: 'enter', re: /\b(enter dabao|press enter|enter karo)\b/i },
  { key: 'escape', re: /\b(escape dabao|press escape|esc dabao)\b/i },
  { key: 'tab', re: /\b(tab dabao|press tab)\b/i },
];
// Stop phrases in all four languages: exact-ish, so "stopwatch kholo" never cancels.
const STOP = /^(stop|ruk jao|rukjao|bas karo|bas|band karo|roko|रुक जाओ|बस करो|رک جاؤ|بس کرو)[.!]?$/i;
function isStopCommand(instruction) { return STOP.test(String(instruction || '').trim()); }
function parseLocal(instruction) {
  const text = String(instruction || '').trim();
  if (!text) return null;
  for (const s of SCROLL) {
    if (s.re.test(text)) return { action: 'scroll', direction: s.dir, amount: 600, local: true };
  }
  for (const k of KEYS) {
    if (k.re.test(text)) return { action: 'key', key: k.key, local: true, risky: isRiskyText(text) };
  }
  const typeMatch = text.match(/^(?:type karo|likho|type|write)\s*[:\-]?\s+(.+)$/i);
  if (typeMatch) return { action: 'type', text: typeMatch[1].trim(), local: true, risky: isRiskyText(text) };
  return null; // needs eyes: vision model decides where to click
}
module.exports = { parseLocal, isStopCommand };
