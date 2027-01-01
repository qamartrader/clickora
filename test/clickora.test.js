'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { toPixels, downscaleSize } = require('../src/core/coords');
const { isRiskyText, needsApproval, approve } = require('../src/core/safety');
const { parseLocal, isStopCommand } = require('../src/core/parser');
const { parseStep, buildPrompt } = require('../src/core/prompt');
const { askVision } = require('../src/core/providers');
const { runInstruction } = require('../src/core/agent');
const { makeEntry, appendEntry, summarize, redactStep } = require('../src/core/journal');
const { parseRoutineCommand, saveRoutine, listRoutines, runRoutine } = require('../src/core/routines');
const { parseScheduleCommand, setSchedule, removeSchedule, listSchedules, dueSchedules, markRun } = require('../src/core/schedule');

test('coords: 0-1000 grid maps to pixels and clamps', () => {
  assert.deepEqual(toPixels({ x: 500, y: 500 }, { width: 1920, height: 1080 }), { x: 960, y: 540 });
  assert.deepEqual(toPixels({ x: 5000, y: -5 }, { width: 1000, height: 1000 }), { x: 999, y: 0 });
  assert.equal(toPixels({ x: 'no', y: 1 }, { width: 100, height: 100 }), null);
});
test('coords: downscale keeps aspect, never upscales', () => {
  assert.deepEqual(downscaleSize(2560, 1440, 1280), { width: 1280, height: 720, scale: 0.5 });
  assert.equal(downscaleSize(800, 600, 1280).scale, 1);
});
test('safety: risky words in four languages', () => {
  for (const t of ['send this email', 'ye message bhejo', 'delete karo file', 'payment karo', 'پیغام بھیجو', 'संदेश भेजो']) {
    assert.equal(isRiskyText(t), true, t);
  }
  assert.equal(isRiskyText('Chrome mein YouTube kholo'), false);
});
test('safety: approval denies by default', async () => {
  assert.equal(needsApproval({ action: 'click' }, 'send it'), true);
  assert.equal(needsApproval({ action: 'click' }, 'open YouTube'), false);
  assert.equal(await approve(null, { action: 'click', risky: true }, 'x'), false);
  assert.equal(await approve(async () => 'yes', { action: 'click', risky: true }, 'x'), false);
  assert.equal(await approve(async () => true, { action: 'click', risky: true }, 'x'), true);
});
test('parser: local fast path, vision for clicks', () => {
  assert.equal(parseLocal('neeche scroll').action, 'scroll');
  assert.equal(parseLocal('likho: Assalam o Alaikum').text, 'Assalam o Alaikum');
  assert.equal(parseLocal('Chrome mein YouTube kholo'), null);
});
test('prompt: parseStep is strict and clamps', () => {
  assert.equal(parseStep('{"action":"click","x":1500,"y":20}').x, 1000);
  assert.equal(parseStep('```json\n{"action":"done"}\n```').action, 'done');
  assert.equal(parseStep('{"action":"hack"}'), null);
  assert.equal(parseStep('no json'), null);
  assert.match(buildPrompt('kholo'), /Roman Urdu/);
});
test('providers: gemini request shape + mock fetch', async () => {
  let seen;
  const step = await askVision({
    provider: 'gemini', apiKey: 'test-key', instruction: 'YouTube kholo', imageBase64: 'AA==',
    fetchImpl: async (url, opts) => {
      seen = { url, opts };
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"action":"click","x":100,"y":200,"target":"YouTube"}' }] } }] }) };
    },
  });
  assert.equal(step.action, 'click');
  assert.match(seen.url, /gemini-2.0-flash/);
  assert.equal(seen.opts.headers['x-goog-api-key'], 'test-key');
});
test('providers: missing key is a clear error, ollama needs none', async () => {
  await assert.rejects(() => askVision({ provider: 'openai', instruction: 'x', imageBase64: 'AA==' }), /No openai API key/);
  const step = await askVision({
    provider: 'ollama', instruction: 'x', imageBase64: 'AA==',
    fetchImpl: async () => ({ ok: true, json: async () => ({ message: { content: '{"action":"done"}' } }) }),
  });
  assert.equal(step.action, 'done');
});
test('agent: mock loop clicks with pixels, dry-run does not execute', async () => {
  const executed = [];
  const base = {
    instruction: 'YouTube kholo',
    capture: async () => ({ imageBase64: 'AA==', display: { width: 1920, height: 1080 } }),
    ask: async ({ history }) => (history.length
      ? { action: 'done' }
      : { action: 'click', x: 500, y: 500, target: 'YouTube' }),
    execute: async (s) => executed.push(s),
  };
  const r = await runInstruction(base);
  assert.equal(r.status, 'done');
  assert.deepEqual(executed[0].pixels, { x: 960, y: 540 });
  executed.length = 0;
  await runInstruction({ ...base, dryRun: true });
  assert.equal(executed.length, 0);
});
test('agent: risky step denied stops before execute', async () => {
  let ran = false;
  const r = await runInstruction({
    instruction: 'ye message bhejo',
    capture: async () => ({ imageBase64: 'AA==', display: { width: 800, height: 600 } }),
    ask: async () => ({ action: 'click', x: 10, y: 10, target: 'Send', risky: true }),
    execute: async () => { ran = true; },
    approver: async () => false,
  });
  assert.equal(r.status, 'denied');
  assert.equal(ran, false);
});

test('journal: typed text is never stored, only its length', () => {
  const e = makeEntry({ instruction: 'likho secret', status: 'done', history: [{ action: 'type', text: 'my password' }, { action: 'click', target: 'Send', risky: true }] });
  assert.equal(JSON.stringify(e).includes('my password'), false);
  assert.equal(e.steps[0].typedChars, 11);
  assert.match(summarize(e), /click: Send/);
  assert.deepEqual(redactStep(null), { action: 'unknown' });
});
test('journal: append caps history and agent records every run', async () => {
  let list = [];
  for (let i = 0; i < 5; i += 1) list = appendEntry(list, makeEntry({ instruction: `cmd ${i}`, status: 'done' }), 3);
  assert.equal(list.length, 3);
  assert.equal(list[0].instruction, 'cmd 2');
  const seen = [];
  const r = await runInstruction({
    instruction: 'neeche scroll',
    capture: async () => { throw new Error('local path must not capture'); },
    ask: async () => ({ action: 'done' }),
    execute: async () => {},
    onJournal: async (entry) => seen.push(entry),
  });
  assert.equal(r.status, 'done');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].steps[0].action, 'scroll');
});

test('stop: phrases in four languages, lookalikes never cancel', () => {
  for (const t of ['ruk jao', 'Stop', 'bas karo', 'रुक जाओ', 'رک جاؤ']) assert.equal(isStopCommand(t), true, t);
  for (const t of ['stopwatch kholo', 'basement kholo', 'Chrome mein YouTube kholo']) assert.equal(isStopCommand(t), false, t);
});
test('agent: cancel mid-task stops before the next click and journals it', async () => {
  const signal = { cancelled: false };
  const executed = []; const seen = [];
  const r = await runInstruction({
    instruction: 'YouTube kholo', signal,
    capture: async () => ({ imageBase64: 'AA==', display: { width: 800, height: 600 } }),
    ask: async () => { signal.cancelled = true; return { action: 'click', x: 10, y: 10, target: 'YouTube' }; },
    execute: async (s) => executed.push(s),
    onJournal: async (entry) => seen.push(entry),
  });
  assert.equal(r.status, 'cancelled');
  assert.equal(executed.length, 0);
  assert.equal(seen[0].status, 'cancelled');
});

test('routines: save, list and run by name in four-language commands', async () => {
  assert.deepEqual(parseRoutineCommand('routine banao subah: Chrome kholo; neeche scroll'),
    { type: 'save', name: 'subah', steps: ['Chrome kholo', 'neeche scroll'] });
  assert.equal(parseRoutineCommand('routine subah chalao').type, 'run');
  assert.equal(parseRoutineCommand('routines dikhao').type, 'list');
  const saved = saveRoutine({}, 'subah', ['Chrome kholo', 'neeche scroll']);
  assert.equal(saved.ok, true);
  assert.match(listRoutines(saved.store), /subah: Chrome kholo/);
  const ran = [];
  const r = await runRoutine(saved.store, 'subah', async (step) => { ran.push(step); return { status: 'done' }; });
  assert.equal(r.status, 'done'); assert.deepEqual(ran, ['Chrome kholo', 'neeche scroll']);
});
test('routines: risky, nested and oversized routines are refused, cancel stops chain', async () => {
  assert.equal(saveRoutine({}, 'x', ['ye message bhejo']).ok, false);
  assert.equal(saveRoutine({}, 'x', ['routine subah chalao']).ok, false);
  assert.equal(saveRoutine({}, 'x', Array(9).fill('neeche scroll')).ok, false);
  const signal = { cancelled: false };
  const r = await runRoutine({ a: ['neeche scroll', 'upar scroll'] }, 'a',
    async () => { signal.cancelled = true; return { status: 'done' }; }, signal);
  assert.equal(r.status, 'cancelled'); assert.equal(r.results.length, 1);
  assert.equal((await runRoutine({}, 'nope', async () => ({ status: 'done' }))).status, 'not_found');
});

test('schedule: parse daily time in Roman Urdu and English, reject bad times', () => {
  assert.deepEqual(parseScheduleCommand('routine subah roz 9 baje chalao'), { type: 'set', name: 'subah', hour: 9, minute: 0 });
  assert.deepEqual(parseScheduleCommand('routine report roz 9:30 pm chalao'), { type: 'set', name: 'report', hour: 21, minute: 30 });
  assert.equal(parseScheduleCommand('routine subah roz 25 baje chalao').type, 'invalid');
  assert.equal(parseScheduleCommand('routine subah band karo').type, 'off');
  assert.equal(parseScheduleCommand('schedules dikhao').type, 'list');
  assert.equal(parseScheduleCommand('routine subah chalao'), null); // plain run stays a routine
});
test('schedule: due once a day, mark-before-run prevents double fire', () => {
  let store = setSchedule([], 'subah', 9, 0);
  store = setSchedule(store, 'subah', 10, 15); // re-set replaces, never duplicates
  assert.equal(store.length, 1);
  assert.match(listSchedules(store), /subah: roz 10:15/);
  const before = new Date(2026, 11, 28, 10, 14);
  const at = new Date(2026, 11, 28, 10, 15);
  assert.equal(dueSchedules(store, before).length, 0);
  assert.equal(dueSchedules(store, at).length, 1);
  store = markRun(store, 'subah', at);
  assert.equal(dueSchedules(store, new Date(2026, 11, 28, 23, 59)).length, 0);
  assert.equal(dueSchedules(store, new Date(2026, 11, 29, 10, 15)).length, 1);
  assert.equal(removeSchedule(store, 'subah').length, 0);
});

const { signature, detectLoop } = require('../src/core/loopguard');
test('loop guard: third identical click and A-B-A-B ping-pong are stopped', () => {
  const a = { action: 'click', x: 500, y: 500, target: 'Play' };
  const near = { action: 'click', x: 512, y: 498, target: 'play' };
  const b = { action: 'click', x: 100, y: 100, target: 'Back' };
  assert.equal(signature(a), signature(near)); // coarse bucket, case-insensitive
  assert.equal(detectLoop([a], near).loop, false); // one retry is allowed
  assert.equal(detectLoop([a, near], a).kind, 'repeat');
  assert.equal(detectLoop([a, b, a], b).kind, 'pingpong');
  assert.equal(detectLoop([a, b], { action: 'scroll', direction: 'down' }).loop, false);
  assert.equal(signature({ action: 'type', text: 'secret' }).includes('secret'), false);
});
test('agent: loop guard stops before the stuck click and journals it', async () => {
  const executed = []; const seen = [];
  const r = await runInstruction({
    instruction: 'video chalao',
    capture: async () => ({ imageBase64: 'AA==', display: { width: 800, height: 600 } }),
    ask: async () => ({ action: 'click', x: 500, y: 500, target: 'Play' }),
    execute: async (s) => executed.push(s),
    onJournal: async (entry) => seen.push(entry),
  });
  assert.equal(r.status, 'loop_stopped'); assert.equal(r.kind, 'repeat');
  assert.equal(executed.length, 2); // third identical click never ran
  assert.equal(seen[0].status, 'loop_stopped');
});

const { isUndoCommand, inverseStep, planUndo } = require('../src/core/undo');
test('undo: phrases in four languages, lookalikes refused', () => {
  for (const t of ['undo karo', 'wapas karo', 'undo', 'वापस करो', 'واپس کرو']) assert.equal(isUndoCommand(t), true, t);
  assert.equal(isUndoCommand('wapas Chrome kholo'), false);
  assert.equal(saveRoutine({}, 'x', ['undo karo']).ok, false);
});
test('undo: scroll/type/tab reverse honestly, clicks refused', () => {
  assert.deepEqual(inverseStep({ action: 'scroll', direction: 'down', amount: 600 }),
    { action: 'scroll', direction: 'up', amount: 600, local: true });
  assert.deepEqual(inverseStep({ action: 'type', typedChars: 5 }),
    { action: 'key', key: 'backspace', repeat: 5, local: true });
  assert.equal(inverseStep({ action: 'click', target: 'Send' }), null);
  const journal = [
    { status: 'done', dryRun: false, instruction: 'neeche scroll', steps: [{ action: 'scroll', direction: 'down', amount: 600 }] },
    { status: 'done', dryRun: true, instruction: 'dry', steps: [{ action: 'scroll', direction: 'down' }] },
  ];
  assert.equal(planUndo(journal).ok, true); // dry-run entry skipped
  journal.push({ status: 'done', dryRun: false, instruction: 'Play dabao', steps: [{ action: 'click', target: 'Play' }] });
  const refused = planUndo(journal);
  assert.equal(refused.ok, false); assert.equal(refused.reason, 'not_reversible'); // never reaches back past a click
  assert.equal(planUndo([]).reason, 'nothing');
});

const { parseQueueCommand, enqueue, listQueue, runQueue } = require('../src/core/queue');
test('queue: parse add/run/list/clear in Roman Urdu, refuse smuggled steps', () => {
  assert.deepEqual(parseQueueCommand('queue mein dalo Chrome kholo; neeche scroll'),
    { type: 'add', items: ['Chrome kholo', 'neeche scroll'] });
  assert.deepEqual(parseQueueCommand('queue chalao: Chrome kholo; upar scroll'),
    { type: 'run_now', items: ['Chrome kholo', 'upar scroll'] });
  assert.equal(parseQueueCommand('queue chalao').type, 'run');
  assert.equal(parseQueueCommand('queue dikhao').type, 'list');
  assert.equal(parseQueueCommand('queue saaf karo').type, 'clear');
  assert.equal(enqueue([], ['ye message bhejo']).ok, false); // risky refused
  assert.equal(enqueue([], ['routine subah chalao']).ok, false);
  assert.equal(enqueue([], ['queue chalao']).ok, false); // nested refused
  assert.equal(enqueue([], Array(11).fill('neeche scroll')).ok, false);
  assert.equal(saveRoutine({}, 'x', ['queue chalao']).ok, false);
  assert.match(listQueue(['Chrome kholo']), /1\. Chrome kholo/);
});
test('queue: runs in order with progress, failure keeps the rest queued', async () => {
  const seen = []; const progress = [];
  const ok = await runQueue(['a kaam', 'b kaam'], async (job) => { seen.push(job); return { status: 'done' }; },
    null, ({ index, total }) => progress.push(`${index + 1}/${total}`));
  assert.equal(ok.status, 'done'); assert.deepEqual(seen, ['a kaam', 'b kaam']);
  assert.deepEqual(progress, ['1/2', '2/2']); assert.deepEqual(ok.remaining, []);
  const fail = await runQueue(['a kaam', 'b kaam', 'c kaam'],
    async (job) => ({ status: job === 'b kaam' ? 'denied' : 'done' }));
  assert.equal(fail.status, 'denied'); assert.deepEqual(fail.remaining, ['c kaam']);
  const signal = { cancelled: false };
  const cut = await runQueue(['a kaam', 'b kaam'],
    async () => { signal.cancelled = true; return { status: 'done' }; }, signal);
  assert.equal(cut.status, 'cancelled'); assert.deepEqual(cut.remaining, ['b kaam']);
});
