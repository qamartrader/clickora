'use strict';
// Scheduled routines: a taught routine runs itself every day at a set time.
// Stored locally only. A schedule can only point at a routine, and routines
// already refuse risky steps, so nothing unattended can send/delete/pay.
function parseScheduleCommand(text) {
  const t = String(text || '').trim();
  let m = t.match(/^(?:routine|روٹین|रूटीन)\s+([\p{L}\p{N}_-]+)\s+(?:roz|daily|हर दिन|روز)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje|बजे|بجے)?\s*(?:chalao|run karo|चलाओ|چلاؤ)?$/iu);
  if (m) {
    let hour = Number(m[2]); const minute = Number(m[3] || 0);
    const ap = (m[4] || '').toLowerCase();
    if (ap === 'pm' && hour < 12) hour += 12;
    if (ap === 'am' && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return { type: 'invalid' };
    return { type: 'set', name: m[1].toLowerCase(), hour, minute };
  }
  m = t.match(/^(?:routine|روٹین|रूटीन)\s+([\p{L}\p{N}_-]+)\s+(?:schedule\s+)?(?:band karo|band|off karo|बंद करो|بند کرو)$/iu);
  if (m) return { type: 'off', name: m[1].toLowerCase() };
  if (/^(?:schedules?|schedule)\s+(?:dikhao|dikha do|show|दिखाओ|دکھاؤ)$/i.test(t)) return { type: 'list' };
  return null;
}
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function setSchedule(store, name, hour, minute) {
  const rest = (store || []).filter((s) => s.name !== String(name).toLowerCase());
  return [...rest, { name: String(name).toLowerCase(), hour, minute, lastRunDate: null }]
    .sort((a, b) => a.hour - b.hour || a.minute - b.minute);
}
function removeSchedule(store, name) {
  return (store || []).filter((s) => s.name !== String(name).toLowerCase());
}
function listSchedules(store) {
  const list = store || [];
  return list.length
    ? list.map((s) => `${s.name}: roz ${pad(s.hour)}:${pad(s.minute)}`).join('\n')
    : 'Abhi koi schedule nahi. Bolo: routine subah roz 9 baje chalao';
}
// Due = today's time has arrived and it has not run today. Marking happens
// before the run, so a crash or restart can never fire it twice in a day.
function dueSchedules(store, now = new Date()) {
  return (store || []).filter((s) => s.lastRunDate !== dayKey(now)
    && (now.getHours() > s.hour || (now.getHours() === s.hour && now.getMinutes() >= s.minute)));
}
function markRun(store, name, now = new Date()) {
  return (store || []).map((s) => (s.name === String(name).toLowerCase() ? { ...s, lastRunDate: dayKey(now) } : s));
}
module.exports = { parseScheduleCommand, setSchedule, removeSchedule, listSchedules, dueSchedules, markRun, pad };
