// The workout screen: exercises, sets, a rest timer and its own number pad.
import { h, icon, fmt, openSheet, closeSheet, toast, niceDay, parseDay, toggle } from '../ui.js';
import * as store from '../store.js';
import { sendJson } from '../api.js';
import { EXERCISES } from '../shared/exercises.js';
import { estimateBurn, dayKey } from '../shared/nutrition.js';
import { setsOf } from '../shared/pushups.js';
import { isPushups, volume, previousSets, swapPushups } from '../shared/workout.js';

const KEY = 'morsel.workout';
const REST = 180;
const LB = 2.20462;
const imperial = () => store.settings().units === 'imperial';
const unit = () => (imperial() ? 'lbs' : 'kg');
const bodyNow = () => Math.round(store.settings().profile.weightKg * (imperial() ? LB : 1));
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const hasWorkout = () => Boolean(read());

let session = null; // the workout on screen
let root = null;
let pad = null; // { m, s, key, fresh } while the number pad is up
let page = 'log'; // or 'save'
let ticker;

const custom = () => store.settings().customExercises || [];
const library = () => {
  const known = new Map([...EXERCISES, ...custom()].map((e) => [e.name.toLowerCase(), e]));
  for (const r of store.all()) for (const m of (!r.deleted && r.moves) || []) if (!known.has(m.name.toLowerCase())) known.set(m.name.toLowerCase(), { name: m.name, muscle: 'Other', equipment: 'Other' });
  return [...known.values()];
};
const info = (name) => library().find((e) => e.name.toLowerCase() === name.toLowerCase());
const isBodyweight = (name) => info(name)?.equipment === 'Bodyweight';

/** A live or imported workout survives closing the app. Editing a saved one does not touch it. */
const keep = () => { if (session && !session.editing) localStorage.setItem(KEY, JSON.stringify(session)); };

const defaultTitle = () => {
  const hour = new Date().getHours();
  return `${hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'} Workout`;
};
const blank = (extra) => ({ id: store.uid('e'), date: store.state.date, startedAt: Date.now(), title: defaultTitle(), notes: '', moves: [], restUntil: 0, ...extra });
const emptySet = () => ({ weight: 0, reps: 0, done: false });
const moveFrom = (name, count = 1, rest) => {
  const before = previousSets(store.all(), name);
  return { name, rest: rest ?? store.settings().rest?.[name] ?? REST, sets: Array.from({ length: count }, (_, i) => (before[i] ? { weight: before[i].weight || 0, reps: before[i].reps || 0, done: false } : emptySet())) };
};

function show() {
  if (!root) {
    root = h('div', { class: 'builder workout', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Workout' });
    document.body.append(root);
    document.documentElement.classList.add('locked-scroll');
    document.getElementById('view').inert = true;
    document.getElementById('tabs').inert = true;
  }
  clearInterval(ticker);
  ticker = setInterval(tick, 500);
  draw();
}

export function closeWorkout() {
  if (!root) return;
  keep();
  clearInterval(ticker);
  root.remove();
  root = null;
  session = null;
  pad = null;
  page = 'log';
  document.documentElement.classList.remove('locked-scroll');
  document.getElementById('view').inert = false;
  document.getElementById('tabs').inert = false;
  window.dispatchEvent(new Event('morsel:sleep')); // redraws Today, for the resume bar
}

export function resumeWorkout() {
  session = read();
  if (!session) return openStart();
  closeSheet();
  page = 'log';
  show();
}

function begin(extra) {
  closeSheet();
  session = blank(extra);
  page = 'log';
  keep();
  show();
}

export function editWorkout(record) {
  closeSheet();
  session = {
    id: record.id, editing: true, date: record.date, startedAt: record.ts, title: record.name || 'Workout', notes: record.notes || '', restUntil: 0,
    minutes: record.minutes, bodyweight: record.bodyweight, pushups: record.pushups,
    moves: record.moves.map((m) => ({ name: m.name, rest: store.settings().rest?.[m.name] ?? REST, sets: m.sets.map((s) => ({ ...s, done: true })) })),
  };
  page = 'log';
  show();
}

// ---- starting ----

export function openStart() {
  if (read()) return resumeWorkout();
  const routines = store.settings().routines || [];
  const recent = store.all().filter((r) => r.kind === 'exercise' && !r.deleted && r.moves?.length).sort((a, b) => b.ts - a.ts).slice(0, 3);
  const row = (title, sub, onStart, onRemove) => h('div', { class: 'row' },
    h('div', { class: 'grow' }, h('div', { class: 'title' }, title), h('div', { class: 'small muted title', style: 'font-weight:400' }, sub)),
    onRemove && h('button', { class: 'icon-btn', 'aria-label': `Remove routine ${title}`, onclick: onRemove }, icon('trash')),
    h('button', { class: 'btn small-btn primary', onclick: onStart }, 'Start'));
  const summary = (moves) => moves.map((m) => m.name).join(', ');
  openSheet('Start a workout', h('div', { class: 'stack' },
    h('button', { class: 'btn primary block', onclick: () => begin() }, icon('plus'), 'Empty workout'),
    screenshotButton(),
    routines.length > 0 && [h('h2', {}, 'Routines'), routines.map((r) => row(r.name, summary(r.moves),
      () => begin({ title: r.name, moves: r.moves.map((m) => moveFrom(m.name, m.sets, m.rest)) }),
      () => { store.saveSettings({ routines: routines.filter((x) => x !== r) }); openStart(); toast('Routine removed', { action: 'Undo', onAction: () => { store.saveSettings({ routines }); openStart(); } }); }))],
    recent.length > 0 && [h('h2', {}, 'Do again'), recent.map((r) => row(r.name, `${niceDay(r.date)} · ${summary(r.moves)}`,
      () => begin({ moves: r.moves.map((m) => moveFrom(m.name, m.sets.length)) })))]));
}

// ---- screenshots of another app ----

async function smaller(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}

/** Claude reads the screenshots, then they open like a finished workout to check and save. */
async function importShots(files) {
  if (read()) {
    toast('Finish or discard the workout in progress first.');
    return resumeWorkout();
  }
  if (files.length > 8) return toast('Up to 8 screenshots at a time.');
  // Closing this sheet cancels: the result is then ignored.
  let cancelled = false;
  openSheet('Reading your screenshots', h('div', { class: 'thinking' }, h('span', { class: 'spin' }), 'This takes a few seconds. They aren’t stored.'), { onClose: () => (cancelled = true) });
  try {
    const images = await Promise.all(files.map(smaller));
    const got = await sendJson('POST', '/api/liftoff', { images, today: dayKey(), unit: unit() });
    if (cancelled) return;
    const date = /^\d{4}-\d\d-\d\d$/.test(got.date || '') ? got.date : store.state.date;
    begin({
      imported: true, date, startedAt: date === dayKey() ? Date.now() : parseDay(date).getTime(),
      title: got.title || 'Workout', minutes: got.duration_minutes || null, bodyweight: got.bodyweight || null,
      moves: got.exercises.map((e) => ({ name: info(e.name)?.name || e.name, rest: REST, sets: e.sets.map((s) => ({ weight: s.weight || 0, reps: s.reps || 0, done: true })) })),
    });
    toast('Check the numbers, then tap Finish.', { ms: 5000 });
  } catch (err) {
    if (cancelled) return;
    closeSheet();
    toast(err.message, { ms: 7000 });
  }
}

export function screenshotButton() {
  return h('label', { class: 'btn block' }, icon('image'), 'Upload Liftoff screenshots',
    h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr', onchange: (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) importShots(files); } }));
}

// ---- the number pad ----

const setOf = (p) => session.moves[p.m].sets[p.s];

function focus(m, s, key) {
  pad = { m, s, key, fresh: true };
  draw();
  root.querySelector('.cell.on')?.scrollIntoView({ block: 'nearest' });
}

function type(char) {
  const set = setOf(pad);
  let text = pad.fresh ? '' : pad.text ?? String(set[pad.key] || '');
  if (char === 'back') text = text.slice(0, -1);
  else if (char !== '.' || (pad.key === 'weight' && !text.includes('.'))) text = (text + char).slice(0, 6);
  pad.fresh = false;
  pad.text = text;
  set[pad.key] = Number(text) || 0;
  keep();
  draw();
}

function step(delta) {
  const set = setOf(pad);
  set[pad.key] = Math.max(0, (set[pad.key] || 0) + delta);
  pad.text = String(set[pad.key]);
  pad.fresh = false;
  keep();
  draw();
}

function next() {
  const { m, s, key } = pad;
  if (key === 'weight') return focus(m, s, 'reps');
  pad = null;
  if (!setOf({ m, s }).done) check(m, s);
  else draw();
}

/** Ticks a set off. Empty boxes are filled from last time, or the set above. */
function check(m, s) {
  const move = session.moves[m];
  const set = move.sets[s];
  if (set.done) {
    set.done = false;
  } else {
    const from = previousSets(store.all(), move.name, session.id)[s] || move.sets[s - 1];
    if (!set.reps && from) Object.assign(set, { weight: set.weight || from.weight || 0, reps: from.reps || 0 });
    if (!set.reps) return toast('Add the reps first.');
    set.done = true;
    if (!session.editing && !session.imported && move.rest) session.restUntil = Date.now() + move.rest * 1000;
    navigator.vibrate?.(15);
  }
  pad = null;
  keep();
  draw();
}

function numberPad() {
  const weight = pad.key === 'weight';
  const jump = weight ? (imperial() ? 2.5 : 1.25) : 1;
  const key = (label, fn, cls = '', aria) => h('button', { type: 'button', class: `pk ${cls}`, 'aria-label': aria, onclick: fn }, label);
  const digit = (d) => key(d, () => type(d));
  return h('div', { class: 'pad', role: 'group', 'aria-label': 'Number pad' },
    key(`+${jump}`, () => step(jump)), digit('1'), digit('2'), digit('3'),
    key('Above', () => {
      const above = session.moves[pad.m].sets[pad.s - 1];
      if (above) { setOf(pad)[pad.key] = above[pad.key]; pad.fresh = true; keep(); draw(); }
    }, 'word', 'Copy the set above'),
    key(`−${jump}`, () => step(-jump)), digit('4'), digit('5'), digit('6'),
    key('Next', next, 'go'),
    key('Hide', () => { pad = null; draw(); }, 'word'), digit('7'), digit('8'), digit('9'),
    weight ? digit('.') : h('span'), digit('0'), key(icon('left'), () => type('back'), '', 'Delete a digit'));
}

// ---- drawing ----

const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${String(Math.floor(s / 3600)).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
};

function tick() {
  const el = root?.querySelector('.wk-time');
  if (!el || !session) return;
  const left = Math.ceil((session.restUntil - Date.now()) / 1000);
  if (session.restUntil && left <= 0) {
    session.restUntil = 0;
    keep();
    navigator.vibrate?.([200, 100, 200]);
    toast('Rest over. Next set.');
  }
  el.classList.toggle('resting', left > 0);
  el.textContent = left > 0 ? `Rest ${clock(left)}` : session.editing || session.imported ? niceDay(session.date) : clock((Date.now() - session.startedAt) / 1000);
}

function moveMenu(m) {
  const move = session.moves[m];
  openSheet(move.name, h('div', { class: 'stack' },
    h('h2', {}, 'Rest after each set'),
    h('div', { class: 'chips' }, [[0, 'Off'], [60, '1:00'], [90, '1:30'], [120, '2:00'], [180, '3:00'], [300, '5:00']].map(([sec, label]) =>
      h('button', { class: 'chip', 'aria-pressed': String(move.rest === sec), onclick: () => {
        move.rest = sec;
        store.saveSettings({ rest: { ...store.settings().rest, [move.name]: sec } });
        keep(); closeSheet(); draw();
      } }, label))),
    h('button', { class: 'btn danger block', onclick: () => {
      session.moves.splice(m, 1);
      pad = null;
      keep(); closeSheet(); draw();
      toast(`Removed ${move.name}`, { action: 'Undo', onAction: () => { session?.moves.splice(m, 0, move); keep(); root && draw(); } });
    } }, 'Remove this exercise')));
}

function moveCard(move, m) {
  const before = previousSets(store.all(), move.name, session.id);
  const own = isBodyweight(move.name);
  const cell = (set, s, key, label) => {
    const on = pad && pad.m === m && pad.s === s && pad.key === key;
    return h('button', { type: 'button', class: `cell num${on ? ' on' : ''}`, 'aria-label': `${label}, set ${s + 1}`, onclick: () => focus(m, s, key) }, set[key] ? String(set[key]) : '');
  };
  return h('section', { class: 'card wk-move' },
    h('div', { class: 'flex' },
      h('div', { class: 'grow' }, h('div', { class: 'title' }, move.name), h('div', { class: 'small muted' }, info(move.name)?.muscle || '')),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Options for ${move.name}`, onclick: () => moveMenu(m) }, h('b', {}, '⋮'))),
    h('div', { class: 'wk-row wk-labels' }, h('span', {}, 'SET'), h('span', {}, 'PREV'), h('span', {}, `${own ? '+' : ''}${unit().toUpperCase()}`), h('span', {}, 'REPS'), h('span')),
    move.sets.map((set, s) => {
      const p = before[s];
      return h('div', { class: `wk-row${set.done ? ' done' : ''}` },
        h('button', { type: 'button', class: 'setno', 'aria-label': `Remove set ${s + 1}`, onclick: () => {
          move.sets.splice(s, 1);
          pad = null;
          keep(); draw();
          toast(`Set ${s + 1} removed`, { action: 'Undo', onAction: () => { move.sets.splice(s, 0, set); keep(); root && draw(); } });
        } }, String(s + 1), h('i', {}, '×')),
        h('button', { type: 'button', class: 'prev num', disabled: !p, 'aria-label': p ? `Use last time, set ${s + 1}` : 'No earlier set', onclick: () => { Object.assign(set, { weight: p.weight || 0, reps: p.reps || 0 }); pad = null; keep(); draw(); } },
          !p ? '–' : p.weight ? `${p.weight} × ${p.reps}` : String(p.reps)),
        cell(set, s, 'weight', 'Weight'), cell(set, s, 'reps', 'Reps'),
        h('button', { type: 'button', class: 'tick', 'aria-pressed': String(Boolean(set.done)), 'aria-label': `Set ${s + 1} done`, onclick: () => check(m, s) }, icon('check')));
    }),
    h('button', { type: 'button', class: 'btn small-btn block', onclick: () => {
      const last = move.sets.at(-1);
      move.sets.push(last ? { weight: last.weight, reps: last.reps, done: false } : emptySet());
      keep(); draw();
    } }, icon('plus'), 'Add set'));
}

function openPicker() {
  const picked = new Set();
  let query = '', muscle = '', equipment = '';
  const list = h('div', { class: 'stack' });
  const add = h('button', { class: 'btn primary block pick-add', hidden: true, onclick: () => {
    session.moves.push(...[...picked].map((name) => moveFrom(name)));
    keep(); closeSheet(); draw();
    root.querySelector('.builder-scroll').scrollTop = 1e6;
  } });
  const row = (e) => h('button', { class: 'row tappable pick', 'aria-pressed': String(picked.has(e.name)), onclick: (ev) => {
    if (!picked.delete(e.name)) picked.add(e.name);
    ev.currentTarget.setAttribute('aria-pressed', String(picked.has(e.name)));
    add.hidden = !picked.size;
    add.textContent = `Add ${picked.size} exercise${picked.size === 1 ? '' : 's'}`;
  } }, h('div', { class: 'grow' }, h('div', { style: 'font-weight:600' }, e.name), h('div', { class: 'small muted' }, e.muscle)), icon('check'));
  const all = library().sort((a, b) => a.name.localeCompare(b.name));
  const used = store.all().filter((r) => r.kind === 'exercise' && !r.deleted && r.moves).sort((a, b) => b.ts - a.ts).flatMap((r) => r.moves.map((m) => m.name.toLowerCase()));
  const recent = [...new Set(used)].slice(0, 6).map((n) => all.find((e) => e.name.toLowerCase() === n)).filter(Boolean);
  const fill = () => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const found = all.filter((e) => words.every((w) => `${e.name} ${e.muscle}`.toLowerCase().includes(w)) && (!muscle || e.muscle === muscle) && (!equipment || e.equipment === equipment));
    const plain = !query && !muscle && !equipment;
    const exact = all.some((e) => e.name.toLowerCase() === query.trim().toLowerCase());
    list.replaceChildren(...[
      plain && recent.length > 0 && [h('h2', {}, 'Recent'), recent.map(row), h('h2', {}, 'All exercises')],
      found.map(row),
      query.trim() && !exact && h('button', { class: 'btn block', onclick: () => {
        const name = query.trim().slice(0, 60);
        store.saveSettings({ customExercises: [...custom(), { name, muscle: muscle || 'Other', equipment: equipment || 'Other' }] });
        session.moves.push(moveFrom(name));
        keep(); closeSheet(); draw();
      } }, icon('plus'), `Create “${query.trim()}”`),
    ].flat(3).filter(Boolean));
  };
  const filter = (label, key, onPick) => h('select', { class: 'grow', 'aria-label': label, onchange: (e) => { onPick(e.target.value); fill(); } },
    h('option', { value: '' }, label), [...new Set(all.map((e) => e[key]))].sort().map((v) => h('option', { value: v }, v)));
  openSheet('Add exercise', h('div', { class: 'stack', style: 'min-height:70dvh' },
    h('input', { type: 'search', placeholder: 'Search exercise', 'aria-label': 'Search exercise', autocorrect: 'off', oninput: (e) => { query = e.target.value; fill(); } }),
    h('div', { class: 'flex' }, filter('Equipment', 'equipment', (v) => (equipment = v)), filter('Muscle', 'muscle', (v) => (muscle = v))),
    list, add));
  fill();
}

function discard() {
  const gone = session;
  localStorage.removeItem(KEY);
  session = null;
  closeWorkout();
  toast('Workout discarded', { action: 'Undo', ms: 7000, onAction: () => { session = gone; page = 'log'; keep(); show(); } });
}

function finish() {
  const count = session.moves.reduce((n, m) => n + m.sets.filter((s) => s.done).length, 0);
  if (!count) return toast('Check off at least one set first.');
  pad = null;
  session.restUntil = 0;
  session.minutes ??= session.imported ? null : Math.min(240, Math.max(1, Math.round((Date.now() - session.startedAt) / 60000)));
  session.bodyweight ||= bodyNow();
  page = 'save';
  keep();
  draw();
}

/** Keeps the day's pushup count in step with what this workout added to it. */
function movePushups(date, remove, add) {
  if (!remove?.length && !add.length) return;
  const id = `pushups-${date}`;
  store.save({ id, kind: 'pushups', date, ts: parseDay(date).getTime(), sets: swapPushups(setsOf(store.get(id)), remove, add), deleted: false });
}

export function removeWorkout(record) {
  store.remove(record.id);
  movePushups(record.date, record.pushups, []);
  toast('Workout deleted', { action: 'Undo', onAction: () => { store.restore(record.id); movePushups(record.date, [], record.pushups || []); } });
}

function save(asRoutine) {
  const moves = session.moves.map((m) => ({ name: m.name, sets: m.sets.filter((s) => s.done).map((s) => ({ weight: s.weight || 0, reps: s.reps })) })).filter((m) => m.sets.length);
  const sets = moves.reduce((n, m) => n + m.sets.length, 0);
  const minutes = session.minutes || null;
  const pushups = moves.filter((m) => isPushups(m.name)).flatMap((m) => m.sets.map((s) => s.reps));
  const old = store.get(session.id);
  const kg = session.bodyweight / (imperial() ? LB : 1);
  store.save({
    ...old, id: session.id, kind: 'exercise', exercise: 'lift', date: session.date, ts: old?.ts || session.startedAt, intensity: old?.intensity || 'medium',
    name: session.title.trim() || defaultTitle(), notes: session.notes.trim(), minutes, moves, pushups, bodyweight: session.bodyweight, distanceKm: null,
    kcal: Math.round(estimateBurn({ type: 'lift', minutes: minutes || sets * 3 }, kg)), ownKcal: false, deleted: false,
  });
  movePushups(session.date, old?.pushups, pushups);
  if (asRoutine) {
    const routine = { name: session.title.trim() || 'Routine', moves: session.moves.map((m) => ({ name: m.name, sets: m.sets.length, rest: m.rest })) };
    store.saveSettings({ routines: [...(store.settings().routines || []).filter((r) => r.name !== routine.name), routine] });
  }
  if (!session.editing) localStorage.removeItem(KEY);
  const added = pushups.reduce((a, b) => a + b, 0);
  session = null;
  closeWorkout();
  toast(added ? `Workout saved. ${added} pushups counted.` : 'Workout saved');
}

function savePage() {
  let asRoutine = false;
  const text = (label, value, set, props = {}) => h('label', { class: 'field' }, h('span', {}, label), h('input', { type: 'text', value: value || '', oninput: (e) => { set(e.target.value); keep(); }, ...props }));
  const number = { type: 'number', inputmode: 'decimal', min: '0', step: 'any' };
  return h('div', { class: 'builder-page' },
    h('div', { class: 'builder-head' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back to sets', onclick: () => { page = 'log'; draw(); } }, icon('left')),
      h('h3', {}, 'Save workout'), h('span', { style: 'width:44px' })),
    h('div', { class: 'builder-scroll stack' },
      text('Name', session.title, (v) => (session.title = v)),
      h('label', { class: 'field' }, h('span', {}, 'How did it go?'), h('textarea', { rows: '3', oninput: (e) => { session.notes = e.target.value; keep(); } }, session.notes || '')),
      text('Date', session.date, (v) => v && (session.date = v), { type: 'date' }),
      text('Minutes', session.minutes, (v) => (session.minutes = Number(v) || null), number),
      text(`Body weight (${unit()})`, session.bodyweight, (v) => (session.bodyweight = Number(v) || bodyNow()), number),
      h('div', { class: 'card' }, toggle('Save as a routine', false, (on) => (asRoutine = on)))),
    h('div', { class: 'builder-foot' }, h('button', { class: 'btn primary block', onclick: () => save(asRoutine) }, 'Save workout')));
}

function logPage() {
  const sets = session.moves.flatMap((m) => m.sets);
  return h('div', { class: 'builder-page' },
    h('div', { class: 'builder-head' },
      h('button', { class: 'btn small-btn', onclick: closeWorkout }, session.editing ? 'Close' : 'Minimize'),
      h('button', { class: 'wk-time num', 'aria-label': 'Timer. Tap to skip rest', onclick: () => { session.restUntil = 0; keep(); tick(); } }),
      h('button', { class: 'btn small-btn primary', onclick: finish }, 'Finish')),
    h('div', { class: 'builder-scroll stack' },
      h('div', { class: 'card wk-stats' },
        h('div', {}, h('span', { class: 'small muted' }, 'Volume'), h('b', { class: 'num' }, `${fmt(volume(session.moves, session.bodyweight || bodyNow(), isBodyweight))} ${unit()}`)),
        h('div', {}, h('span', { class: 'small muted' }, 'Sets'), h('b', { class: 'num' }, `${sets.filter((s) => s.done).length} / ${sets.length}`))),
      h('input', { type: 'text', placeholder: 'Your workout notes…', 'aria-label': 'Workout notes', value: session.notes, oninput: (e) => { session.notes = e.target.value; keep(); }, onfocus: () => { if (pad) { pad = null; root.querySelector('.pad')?.remove(); } } }),
      session.moves.map(moveCard),
      h('button', { type: 'button', class: 'btn primary block', onclick: () => { pad = null; draw(); openPicker(); } }, icon('plus'), 'Exercises'),
      session.editing
        ? h('button', { type: 'button', class: 'btn danger block', onclick: () => { const record = store.get(session.id); session = null; closeWorkout(); removeWorkout(record); } }, 'Delete workout')
        : h('button', { type: 'button', class: 'btn danger block', onclick: discard }, 'Discard workout')),
    pad && numberPad());
}

function draw() {
  if (!root || !session) return;
  const at = root.querySelector('.builder-scroll')?.scrollTop || 0;
  root.replaceChildren(page === 'save' ? savePage() : logPage());
  root.querySelector('.builder-scroll').scrollTop = at;
  tick();
}
