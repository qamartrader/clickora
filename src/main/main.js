'use strict';
// Clickora main process: tiny always-on-top overlay, global hotkey,
// screenshot only when a command needs eyes, mouse/keyboard via PowerShell
// user32 calls on Windows. No heavy native dependencies.
const { app, BrowserWindow, globalShortcut, ipcMain, desktopCapturer, screen, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const { runInstruction } = require('../core/agent');
const { askVision } = require('../core/providers');
const { downscaleSize } = require('../core/coords');
const { appendEntry, makeEntry } = require('../core/journal');
const { isUndoCommand, planUndo } = require('../core/undo');
const { parseRoutineCommand, saveRoutine, listRoutines, runRoutine } = require('../core/routines');
const { parseScheduleCommand, setSchedule, removeSchedule, listSchedules, dueSchedules, markRun, pad } = require('../core/schedule');
const { parseQueueCommand, enqueue, listQueue, runQueue } = require('../core/queue');

let win = null;
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  try { return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); }
  catch { return { provider: 'gemini', apiKey: '', model: '', privateMode: false, dryRun: false, spokenReplies: false }; }
}
function saveSettings(s) {
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(s, null, 2));
}
function createWindow() {
  win = new BrowserWindow({
    width: 460, height: 560, alwaysOnTop: true, frame: false, resizable: false,
    skipTaskbar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.on('blur', () => win.hide());
}
function toggle() {
  if (!win) return;
  if (win.isVisible()) win.hide();
  else { win.show(); win.focus(); win.webContents.send('focus-input'); }
}
async function capture() {
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.size;
  const sources = await desktopCapturer.getSources({
    types: ['screen'], thumbnailSize: { width, height },
  });
  const shot = sources[0].thumbnail;
  const small = downscaleSize(width, height, 1280);
  const img = shot.resize({ width: small.width, height: small.height });
  return { imageBase64: img.toPNG().toString('base64'), display: { width, height } };
}
function ps(script) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 8000 }, (err) => (err ? reject(err) : resolve()));
  });
}
const MOUSE = `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class M{[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")]public static extern void mouse_event(uint f,int x,int y,int d,int e);}'`;
async function execute(step) {
  if (process.platform !== 'win32') throw new Error('Clickora targets Windows.');
  if (step.action === 'click' || step.action === 'double_click') {
    const times = step.action === 'double_click' ? 2 : 1;
    let clicks = '';
    for (let i = 0; i < times; i += 1) clicks += '[M]::mouse_event(0x0002,0,0,0,0);[M]::mouse_event(0x0004,0,0,0,0);';
    await ps(`${MOUSE};[M]::SetCursorPos(${step.pixels.x},${step.pixels.y});${clicks}`);
  } else if (step.action === 'scroll') {
    const delta = (step.direction === 'up' ? 1 : -1) * (step.amount || 600);
    await ps(`${MOUSE};[M]::mouse_event(0x0800,0,0,${delta},0)`);
  } else if (step.action === 'type') {
    const safe = String(step.text).replace(/'/g, "''").replace(/([+^%~(){}[\]])/g, '{$1}');
    await ps(`Add-Type -AssemblyName System.Windows.Forms;[System.Windows.Forms.SendKeys]::SendWait('${safe}')`);
  } else if (step.action === 'key') {
    const map = { enter: '{ENTER}', escape: '{ESC}', tab: '{TAB}', shift_tab: '+{TAB}', backspace: '{BS}' };
    const k = map[String(step.key).toLowerCase()];
    if (k) { const n = Math.max(1, Math.min(2000, Number(step.repeat) || 1)); await ps(`Add-Type -AssemblyName System.Windows.Forms;for($i=0;$i -lt ${n};$i++){[System.Windows.Forms.SendKeys]::SendWait('${k}')}`); }
  }
}
const journalPath = () => path.join(app.getPath('userData'), 'journal.json');
function loadJournal() { try { const j = JSON.parse(fs.readFileSync(journalPath(), 'utf8')); return Array.isArray(j) ? j : []; } catch { return []; } }
function saveJournalEntry(entry) {
  fs.mkdirSync(path.dirname(journalPath()), { recursive: true });
  fs.writeFileSync(journalPath(), JSON.stringify(appendEntry(loadJournal(), entry), null, 2));
}
const routinesPath = () => path.join(app.getPath('userData'), 'routines.json');
function loadRoutines() { try { const r = JSON.parse(fs.readFileSync(routinesPath(), 'utf8')); return r && typeof r === 'object' ? r : {}; } catch { return {}; } }
function persistRoutines(store) { fs.mkdirSync(path.dirname(routinesPath()), { recursive: true }); fs.writeFileSync(routinesPath(), JSON.stringify(store, null, 2)); }
const schedulesPath = () => path.join(app.getPath('userData'), 'schedules.json');
function loadSchedules() { try { const r = JSON.parse(fs.readFileSync(schedulesPath(), 'utf8')); return Array.isArray(r) ? r : []; } catch { return []; } }
function persistSchedules(store) { fs.mkdirSync(path.dirname(schedulesPath()), { recursive: true }); fs.writeFileSync(schedulesPath(), JSON.stringify(store, null, 2)); }
const queuePath = () => path.join(app.getPath('userData'), 'queue.json');
function loadQueue() { try { const q = JSON.parse(fs.readFileSync(queuePath(), 'utf8')); return Array.isArray(q) ? q : []; } catch { return []; } }
function persistQueue(queue) { fs.mkdirSync(path.dirname(queuePath()), { recursive: true }); fs.writeFileSync(queuePath(), JSON.stringify(queue, null, 2)); }
let scheduledSignal = null;
async function checkSchedules() {
  if (scheduledSignal || currentSignal) return; // never overlap a live task
  const due = dueSchedules(loadSchedules());
  if (!due.length) return;
  const job = due[0];
  persistSchedules(markRun(loadSchedules(), job.name)); // mark first: no double-fire
  const signal = { cancelled: false }; scheduledSignal = signal; currentSignal = signal;
  try {
    const send = (msg) => { if (win) win.webContents.send('event', msg); };
    send({ type: 'routine', text: `Schedule: routine "${job.name}" roz ${pad(job.hour)}:${pad(job.minute)} par chal rahi hai.` });
    await runRoutine(loadRoutines(), job.name, buildRunOne(send, signal, true), signal);
  } catch { /* journal already records the run */ }
  finally { scheduledSignal = null; if (currentSignal === signal) currentSignal = null; }
}
ipcMain.handle('journal:get', () => loadJournal().slice(-20).reverse());
ipcMain.handle('settings:get', () => loadSettings());
ipcMain.handle('settings:save', (_e, s) => { saveSettings(s); return true; });
let currentSignal = null;
ipcMain.handle('run:cancel', () => {
  if (!currentSignal) return { cancelled: false };
  currentSignal.cancelled = true;
  return { cancelled: true };
});
function buildRunOne(send, signal, unattended) {
  const s = loadSettings();
  return (instr) => runInstruction({
      signal,
      instruction: instr,
      capture,
      ask: ({ instruction: i, history, imageBase64 }) => askVision({
        provider: s.provider, apiKey: s.apiKey, model: s.model || undefined,
        instruction: i, history, imageBase64,
      }),
      execute,
      dryRun: s.dryRun === true,
      approver: async (step) => {
        if (unattended) return false; // scheduled runs never approve risky steps
        const { response } = await dialog.showMessageBox(win, {
          type: 'warning', buttons: ['Allow once', 'Deny'], defaultId: 1, cancelId: 1,
          title: 'Clickora approval',
          message: 'Risky action. Allow it once?',
          detail: `${step.action}${step.target ? `: ${step.target}` : ''}${step.text ? `: ${step.text}` : ''}`,
        });
        return response === 0;
      },
      onEvent: send,
      onJournal: async (entry) => saveJournalEntry(entry),
    });
}
ipcMain.handle('run', async (event, instruction) => {
  const s = loadSettings();
  const send = (msg) => event.sender.send('event', msg);
  const signal = { cancelled: false };
  currentSignal = signal;
  const runOne = buildRunOne(send, signal, false);
  try {
    if (isUndoCommand(instruction)) {
      const plan = planUndo(loadJournal());
      if (!plan.ok) {
        const text = plan.reason === 'not_reversible'
          ? 'Aakhri kaam wapas nahi ho sakta (click ka asar maloom nahi) — andaza nahi lagaya.'
          : 'Wapas karne ke liye koi mukammal kaam nahi mila.';
        send({ type: 'routine', text });
        return { status: 'refused', error: text };
      }
      if (s.dryRun !== true) { for (const step of plan.steps) await execute(step); }
      saveJournalEntry(makeEntry({ instruction, status: 'undone', history: plan.steps, dryRun: s.dryRun === true }));
      send({ type: 'routine', text: `Wapas kar diya: ${plan.instruction}` });
      return { status: 'done', undone: plan.instruction };
    }
    const qc = parseQueueCommand(instruction);
    if (qc && qc.type === 'list') { send({ type: 'routine', text: listQueue(loadQueue()) }); return { status: 'done', queue: 'list' }; }
    if (qc && qc.type === 'clear') { persistQueue([]); send({ type: 'routine', text: 'Queue saaf ho gayi.' }); return { status: 'done', queue: 'clear' }; }
    if (qc && qc.type === 'add') {
      const added = enqueue(loadQueue(), qc.items);
      if (!added.ok) return { status: 'refused', error: added.error };
      persistQueue(added.queue);
      send({ type: 'routine', text: `Queue mein ${added.queue.length} kaam hain. Bolo: queue chalao` });
      return { status: 'done', queue: added.queue.length };
    }
    if (qc && (qc.type === 'run' || qc.type === 'run_now')) {
      const jobs = qc.type === 'run' ? loadQueue() : qc.items;
      if (!jobs.length) return { status: 'error', error: 'Queue khaali hai. Pehle bolo: queue mein dalo Chrome kholo' };
      const checked = enqueue([], jobs); // run_now jobs get the same refusal rules
      if (!checked.ok) return { status: 'refused', error: checked.error };
      const r = await runQueue(jobs, runOne, signal,
        ({ index, total, job }) => send({ type: 'routine', text: `Queue kaam ${index + 1}/${total}: ${job}` }));
      if (qc.type === 'run') persistQueue(r.remaining); // unfinished jobs stay queued
      if (r.status === 'done') send({ type: 'routine', text: `Queue mukammal: ${jobs.length} kaam ho gaye.` });
      return r;
    }
    const sc = parseScheduleCommand(instruction);
    if (sc && sc.type === 'invalid') return { status: 'refused', error: 'Waqt ghalat hai. Misal: routine subah roz 9 baje chalao' };
    if (sc && sc.type === 'list') { send({ type: 'routine', text: listSchedules(loadSchedules()) }); return { status: 'done', schedule: 'list' }; }
    if (sc && sc.type === 'off') {
      persistSchedules(removeSchedule(loadSchedules(), sc.name));
      send({ type: 'routine', text: `Routine "${sc.name}" ka schedule band ho gaya.` });
      return { status: 'done', schedule: sc.name };
    }
    if (sc && sc.type === 'set') {
      if (!loadRoutines()[sc.name]) return { status: 'error', error: `Routine "${sc.name}" nahi mili. Pehle banao: routine banao ${sc.name}: Chrome kholo; neeche scroll` };
      persistSchedules(setSchedule(loadSchedules(), sc.name, sc.hour, sc.minute));
      send({ type: 'routine', text: `Ho gaya: routine "${sc.name}" roz ${pad(sc.hour)}:${pad(sc.minute)} par khud chalegi.` });
      return { status: 'done', schedule: sc.name };
    }
    const rc = parseRoutineCommand(instruction);
    if (rc && rc.type === 'list') { send({ type: 'routine', text: listRoutines(loadRoutines()) }); return { status: 'done', routine: 'list' }; }
    if (rc && rc.type === 'save') {
      const saved = saveRoutine(loadRoutines(), rc.name, rc.steps);
      if (!saved.ok) return { status: 'refused', error: saved.error };
      persistRoutines(saved.store);
      send({ type: 'routine', text: `Routine "${rc.name}" save ho gayi (${rc.steps.length} steps).` });
      return { status: 'done', routine: rc.name };
    }
    if (rc && rc.type === 'run') {
      const r = await runRoutine(loadRoutines(), rc.name, runOne, signal);
      return r.status === 'not_found' ? { status: 'error', error: `Routine "${rc.name}" nahi mili.` } : r;
    }
    return await runOne(instruction);
  } catch (err) {
    return { status: 'error', error: String(err.message || err) };
  } finally {
    if (currentSignal === signal) currentSignal = null;
  }
});
app.whenReady().then(() => {
  createWindow();
  globalShortcut.register('Control+Shift+Space', toggle);
  setInterval(checkSchedules, 30000);
  checkSchedules();
  toggle();
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', (e) => e.preventDefault());
