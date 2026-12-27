import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), 'morsel-'));
const n = await import('../public/js/shared/nutrition.js');
const foods = await import('../lib/foods.js');
const { sync } = await import('../lib/records.js');
const { runChat, toMessages } = await import('../lib/claude.js');
const { reminder } = await import('../lib/notify.js');

test('nutrition math', () => {
  assert.equal(n.scale({ kcal: 200, protein: 10 }, 150).kcal, 300);
  assert.equal(n.estimateBurn({ type: 'run', distanceKm: 5 }, 70), 343);
  assert.ok(n.estimateBurn({ type: 'lift', minutes: 45 }, 70) > 150);
  const t = n.targetsFor({ sex: 'female', age: 16, heightCm: 160, weightKg: 45, activity: 1.2, goal: 'lose' });
  assert.ok(t.kcal >= 10 * 45 + 6.25 * 160 - 5 * 16 - 161, 'never below resting burn');
});

test('USDA search and codes', () => {
  assert.equal(foods.searchLocal('banana')[0].name, 'Banana, raw');
  assert.ok(foods.searchLocal('grilled chicken breast').length > 3);
  assert.equal(foods.parseCode('https://id.gs1.org/01/09506000134352/10/ABC'), '09506000134352');
  assert.equal(foods.parseCode('https://example.com/menu'), null);
});

test('USDA branded list', () => {
  const hits = foods.searchBranded('greek yogurt');
  assert.ok(hits.length >= 10);
  assert.ok(hits[0].per100.kcal > 0);
  assert.equal(foods.brandedByCode(`00${hits[0].barcode}`).id, hits[0].id);
});

test('sync keeps the newest edit and remembers deletes', async () => {
  const meal = { id: 'm_1', kind: 'meal', date: '2026-01-01', updatedAt: 2, name: 'new', items: [] };
  await sync([meal]);
  let all = await sync([{ ...meal, name: 'stale', updatedAt: 1 }]);
  assert.equal(all[0].name, 'new');
  all = await sync([{ ...meal, deleted: true, updatedAt: 3 }, { id: '../x', kind: 'meal', updatedAt: 1 }]);
  assert.equal(all.length, 1);
  assert.equal(all[0].deleted, true);
});

test('simultaneous syncs do not overwrite each other', async () => {
  await Promise.all(['a', 'b', 'c'].map((x) => sync([{ id: `m_${x}`, kind: 'meal', updatedAt: 1 }])));
  assert.ok((await sync()).filter((r) => /m_[abc]/.test(r.id)).length === 3);
});

/** Stands in for the Anthropic client: replays scripted replies and records requests. */
function fakeClient(replies) {
  const requests = [];
  return {
    requests,
    beta: { messages: { stream: (params) => {
      requests.push(structuredClone(params));
      const reply = replies.shift();
      let onText = () => {};
      return {
        on: (_, fn) => (onText = fn),
        finalMessage: async () => {
          for (const b of reply.content) if (b.type === 'text') onText(b.text);
          return reply;
        },
      };
    } } },
  };
}
const call = (id, name, input) => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input }] });

test('chat: looks up a food, then the server does the calorie math', async () => {
  const banana = foods.searchLocal('banana')[0];
  const client = fakeClient([
    call('1', 'search_foods', { queries: ['banana'], source: 'basic' }),
    call('2', 'propose_meal', { meal_name: 'Banana', meal_type: 'snack', date: '2026-01-01', replaces: null, items: [{ name: 'Banana', food_id: banana.id, grams: 200, estimate_per_100g: null }] }),
    call('3', 'log_exercise', { type: 'run', name: '5K run', minutes: null, distance_km: 5, intensity: 'medium', stated_calories: null, date: '2026-01-01' }),
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Done.' }] },
  ]);
  const events = [];
  await runChat({ client, history: [{ role: 'user', text: 'a banana, and I ran 5k' }], now: 'now', date: '2026-01-01', settings: n.DEFAULT_SETTINGS, records: [], emit: (e) => events.push(e) });
  const [meal, run] = events.filter((e) => e.type === 'card').map((e) => e.card);
  assert.equal(n.mealTotals(meal).kcal, banana.per100.kcal * 2);
  assert.equal(run.kcal, 333);
  const result = client.requests[2].messages.at(-1).content[0];
  assert.match(result.content, new RegExp(`"total_kcal":${banana.per100.kcal * 2}`));
  assert.equal(client.requests[0].model, 'claude-opus-5-6');
});

test('chat: a made-up food id is sent back to Claude, not shown', async () => {
  const client = fakeClient([
    call('1', 'propose_meal', { meal_name: 'X', meal_type: 'snack', date: '2026-01-01', replaces: null, items: [{ name: 'X', food_id: 'u0', grams: 10, estimate_per_100g: null }] }),
    { stop_reason: 'end_turn', content: [] },
  ]);
  const events = [];
  await runChat({ client, history: [{ role: 'user', text: 'x' }], now: '', date: '2026-01-01', settings: n.DEFAULT_SETTINGS, records: [], emit: (e) => events.push(e) });
  assert.equal(events.filter((e) => e.type === 'card').length, 0);
  assert.equal(client.requests[1].messages.at(-1).content[0].is_error, true);
});

test('chat history: recent photos as images, drafts described', () => {
  const messages = toMessages([
    { role: 'user', text: 'lunch', photos: ['data:image/jpeg;base64,AAAA'] },
    { role: 'assistant', text: 'ok', cards: [{ type: 'meal', id: 'd_1', name: 'Rice', date: 'd', items: [{ name: 'Rice', grams: 100, foodId: 'u1' }] }] },
    { role: 'user', text: 'plus a spoon of peanut butter' },
  ]);
  assert.equal(messages[0].content[0].type, 'image');
  assert.match(messages[1].content[1].text, /d_1.*not logged yet.*Rice 100 g/);
});

test('meal builder photos reach Claude grouped by item', () => {
  const p = (c) => `data:image/jpeg;base64,${c.repeat(4)}`;
  const [m] = toMessages([{ role: 'user', text: 'Log this meal.', photos: [p('A'), p('B'), p('C')], groups: [{ label: 'Item 1', count: 2 }, { label: 'Item 2: sauce', count: 1 }] }]);
  assert.deepEqual(m.content.map((b) => b.text?.slice(0, 16) || b.source.data[0]), ['Photos of Item 1', 'A', 'B', 'Photos of Item 2', 'C', 'Log this meal.']);
});

test('servings: only label servings, with room left and a score', () => {
  const soda = { name: 'Soda', grams: 710, per100: { kcal: 42, sugar: 10.6 }, portions: [{ label: '1 serving (1 can)', grams: 355 }] };
  const rice = { name: 'Rice', grams: 200, per100: { kcal: 130 }, portions: [{ label: '1 cup', grams: 158 }] };
  const day = n.daySummary([{ kind: 'meal', date: 'd', ts: 1, items: [soda, rice] }], 'd');
  const report = n.servingReport(day, n.DEFAULT_SETTINGS);
  assert.equal(report.length, 1);
  assert.equal(report[0].servings, 2);
  assert.ok(report[0].room < 0 && report[0].score < 0.3, 'two cans are past the sugar limit');
});

test('voice: the recording is forwarded to Whisper and the text comes back', async () => {
  const { default: handler } = await import('../api/transcribe.js');
  const real = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, init) => { sent = { url, init }; return Response.json({ text: ' I ran a 5K. ' }); };
  let out;
  const res = { status() { return this; }, json(body) { out = body; return this; } };
  try {
    process.env.GROQ_API_KEY = 'k';
    await handler({ method: 'POST', headers: {}, body: { audio: 'data:audio/mp4;base64,AAAA' } }, res);
  } finally {
    globalThis.fetch = real;
    delete process.env.GROQ_API_KEY;
  }
  assert.equal(out.text, 'I ran a 5K.');
  assert.match(sent.url, /groq.com/);
  assert.equal(sent.init.body.get('file').name, 'note.m4a');
});

test('recovery ideas follow the training, and the health report sorts help from harm', async () => {
  const { recoveryTips, healthReport } = await import('../public/js/shared/health.js');
  const run = { kind: 'exercise', date: '2026-01-09', ts: 1, exercise: 'run', intensity: 'hard', distanceKm: 10, kcal: 650 };
  const soda = { kind: 'meal', date: '2026-01-09', ts: 2, items: [{ name: 'Soda', grams: 2500, per100: { kcal: 42, sugar: 10.6 } }] };
  const sleep = { kind: 'sleep', date: '2026-01-09', hours: 5 };
  const settings = n.DEFAULT_SETTINGS;
  assert.deepEqual(recoveryTips(n.daySummary([], '2026-01-09'), settings), []);
  const titles = recoveryTips(n.daySummary([run], '2026-01-09'), settings).map((t) => t.title).join('|');
  assert.match(titles, /carbs/i);
  assert.match(titles, /cherry/i);
  assert.doesNotMatch(titles, /creatine|caffeine|casein|Cottage/i);
  const report = healthReport([run, soda, sleep], settings, '2026-01-10');
  const hurting = report.hurting.map((f) => f.key);
  assert.ok(hurting.includes('sleep') && hurting.includes('sugar'));
  assert.ok(report.score > 0 && report.score < 80);
  assert.equal(report.topSugar.name, 'Soda');
  assert.equal(healthReport([], settings, '2026-01-10').score, null);
});

test('unlock: the code gets a token, only the token works elsewhere, and guessing is limited', async () => {
  const { unlock, requireAuth } = await import('../lib/auth.js');
  process.env.APP_PASSCODE = '482913';
  const allowed = async (value) => requireAuth({ headers: { 'x-passcode': value } }, { status() { return this; }, json() {} });
  try {
    const { token } = await unlock('482913', 'phone');
    assert.equal(await allowed(token), true);
    assert.equal(await allowed('482913'), false);
    let status;
    process.env.VERCEL = '1'; // a deployment with no storage must still say "locked"
    await requireAuth({ headers: {} }, { status(code) { status = code; return this; }, json() {} });
    delete process.env.VERCEL;
    assert.equal(status, 401);
    const guesses = await Promise.all(Array.from({ length: 30 }, () => unlock('000000', 'attacker')));
    assert.equal(guesses.filter((g) => !g.wait).length, 10);
    assert.ok((await unlock('482913', 'attacker')).wait, 'locked out even with the right code');
    assert.ok((await unlock('482913', 'phone')).token);
    assert.ok((await unlock('482913', 'attacker', Date.now() + 16 * 60e3)).token);
  } finally {
    delete process.env.APP_PASSCODE;
  }
});

test('sleep taps: 8 s to undo, asleep 10 min after, awake 5 min before', async () => {
  const { sleepPhase, hoursSlept } = await import('../public/js/shared/sleep.js');
  const at = 1e12, wakeAt = at + 8 * 3600e3;
  assert.equal(sleepPhase({ at }, at + 7e3), 'dozing');
  assert.equal(sleepPhase({ at }, at + 9e3), 'asleep');
  assert.equal(sleepPhase({ at, wakeAt }, wakeAt + 5e3), 'waking');
  assert.equal(sleepPhase({ at, wakeAt }, wakeAt + 9e3), 'done');
  assert.equal(sleepPhase({ at, deleted: true }, at), 'awake');
  assert.equal(hoursSlept({ at, wakeAt }), 7.75);
  assert.equal(hoursSlept({ at, wakeAt: at + 60e3 }), null);
});

test('food icons: the meal name decides, then the biggest ingredient', async () => {
  const { iconFor } = await import('../public/js/shared/foodicons.js');
  assert.equal(iconFor({ name: 'Cheeseburger and fries' }), 'burger');
  assert.equal(iconFor({ name: 'Watermelon' }), 'watermelon');
  assert.equal(iconFor({ name: 'Dinner', items: [{ name: 'Butter', grams: 10 }, { name: 'Spaghetti, cooked', grams: 200 }] }), 'pasta');
  assert.equal(iconFor({ name: 'Mystery' }), 'meal');
  assert.equal(iconFor({ name: 'Mystery', icon: 'sushi' }), 'sushi');
});

test('pushups: 11:30pm New York in summer and winter, warning booked then cancelled', async () => {
  const { zonedTime } = await import('../public/js/shared/pushups.js');
  const { planPushupWarning } = await import('../lib/notify.js');
  assert.equal(new Date(zonedTime('2026-07-01', 23, 30, 'America/New_York')).toISOString(), '2026-07-02T03:30:00.000Z');
  assert.equal(new Date(zonedTime('2026-12-27', 23, 30, 'America/New_York')).toISOString(), '2026-12-28T04:30:00.000Z');
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { calls.push({ url, method: o.method, body: o.body && JSON.parse(o.body) }); return { ok: true }; };
  try {
    const settings = { timezone: 'America/New_York', ntfy: { enabled: true, topic: 'morsel-test-topic' } };
    const now = new Date('2026-12-27T15:00:00Z');
    await planPushupWarning([{ id: 'pushups-2026-12-27', sets: [30, 30] }], settings, now);
    await planPushupWarning([{ id: 'pushups-2026-12-27', sets: [60, 40] }], settings, now);
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(calls[0].body.sequence_id, 'pushups-2026-12-27');
  assert.match(calls[0].body.message, /40 to go/);
  assert.equal(calls[1].method, 'DELETE');
  assert.match(calls[1].url, /morsel-test-topic\/pushups-2026-12-27$/);
});

test('storage: a weak tag from a compressed download is made usable for the write check', async () => {
  const { strongEtag } = await import('../lib/store.js');
  assert.equal(strongEtag('W/"abc"'), '"abc"');
  assert.equal(strongEtag('"abc"'), '"abc"');
  assert.equal(strongEtag(undefined), undefined);
});

test('reminders skip meals already logged', () => {
  const now = new Date('2026-01-01T17:00:00Z');
  const settings = { ...n.DEFAULT_SETTINGS };
  assert.equal(reminder('lunch', [], settings, now).title, 'Lunch');
  assert.equal(reminder('lunch', [{ kind: 'meal', date: '2026-01-01', mealType: 'lunch', ts: 1, items: [] }], settings, now), null);
});

test('the to-do connector adds once, ticks and removes, and settings move to 2000', async () => {
  const { callTool } = await import('../lib/todos.js');
  const now = new Date('2026-03-02T15:00:00Z');
  const first = JSON.parse(await callTool('add_todos', { items: ['Homework', 'homework', ' Gym '] }, now));
  assert.deepEqual(first.todos.map((t) => t.text), ['Homework', 'Gym']);
  assert.equal(first.date, '2026-03-02');
  const id = first.todos[0].id;
  assert.equal(JSON.parse(await callTool('set_todo_done', { id, done: true }, now)).todos[0].done, true);
  assert.equal(JSON.parse(await callTool('remove_todo', { id }, now)).todos.length, 1);
  await assert.rejects(callTool('remove_todo', { id: 'm_1' }, now));
  assert.equal(n.mergeSettings({ targets: { kcal: 2400 } }).targets.kcal, 2000);
  assert.equal(n.mergeSettings({ v: 2, targets: { kcal: 2400 } }).targets.kcal, 2400);
  const { iconFor } = await import('../public/js/shared/foodicons.js');
  assert.equal(iconFor({ name: 'Caramelized onion chicken with Gruyere cheese', icon: 'cheese' }), 'chicken');
  assert.equal(iconFor({ name: 'Cheeseburger and fries' }), 'burger');
});

test('workout: volume, last time, and pushups kept in step', async () => {
  const { volume, previousSets, swapPushups, isPushups } = await import('../public/js/shared/workout.js');
  const moves = [{ name: 'Push Ups', sets: [{ weight: 0, reps: 23, done: true }, { weight: 0, reps: 5, done: false }] }];
  assert.equal(volume(moves, 175, () => true), 4025);
  const records = [{ id: 'a', kind: 'exercise', ts: 1, moves: [{ name: 'Squat', sets: [{ weight: 100, reps: 5 }] }] }, { id: 'b', kind: 'exercise', ts: 2, moves: [{ name: 'squat', sets: [{ weight: 110, reps: 4 }] }] }];
  assert.equal(previousSets(records, 'Squat')[0].weight, 110);
  assert.equal(previousSets(records, 'Squat', 'b')[0].weight, 100);
  assert.deepEqual(swapPushups([30, 20, 30], [30], [25]), [30, 20, 25]);
  assert.ok(isPushups('Push-ups') && !isPushups('Pike Push Ups'));
});

test('workout screenshots: read into sets, refused when there are none', async () => {
  const { readWorkout } = await import('../lib/liftoff.js');
  const reply = (exercises) => ({ beta: { messages: { stream: (req) => { assert.equal(req.messages[0].content[0].type, 'image'); return { finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ title: null, date: null, duration_minutes: 40, bodyweight: null, exercises }) }] }) }; } } } });
  const images = ['data:image/jpeg;base64,AAAA'];
  const got = await readWorkout({ images, client: reply([{ name: 'Squat', sets: [{ weight: 135, reps: 5 }, { weight: 135, reps: 0 }] }]) });
  assert.deepEqual(got.exercises, [{ name: 'Squat', sets: [{ weight: 135, reps: 5 }] }]);
  await assert.rejects(readWorkout({ images, client: reply([]) }), /No sets found/);
  await assert.rejects(readWorkout({ images: ['nope'], client: reply([]) }), /not a picture/);
});

test('patterns: needs enough days, then finds the link', async () => {
  const { dayTable, findPatterns } = await import('../public/js/shared/patterns.js');
  const records = [];
  const at = (day, hour) => new Date(2026, 0, day, hour).getTime();
  const key = (day) => `2026-01-${String(day).padStart(2, '0')}`;
  let kg = 68;
  for (let day = 1; day <= 14; day++) {
    records.push({ id: `w${day}`, kind: 'weight', date: key(day), ts: at(day, 7), kg });
    const big = day % 2 === 0;
    records.push({ id: `m${day}`, kind: 'meal', date: key(day), ts: at(day, big ? 21 : 18), items: [{ grams: big ? 900 : 400, per100: { kcal: 250, protein: 10 } }] });
    kg += big ? 0.6 : -0.6;
  }
  const rows = dayTable(records, { units: 'imperial' }, key(20));
  const { found } = findPatterns(rows);
  assert.ok(found.some((p) => p.key === 'kcal-change' && /higher/.test(p.title)), 'more food, more weight next morning');
  assert.equal(findPatterns(rows.slice(0, 5)).found.length, 0);
  // Weigh-ins hours apart aren't compared.
  records.find((r) => r.id === 'w2').ts = at(2, 20);
  assert.equal(dayTable(records, { units: 'imperial' }, key(20))[0].change, null);
});
