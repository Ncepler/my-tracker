// Pushups on the home page, and the two line graphs under it.
import { h, icon, toast, segmented, parseDay, niceDay } from '../ui.js';
import * as store from '../store.js';
import { dayKey } from '../shared/nutrition.js';
import { PUSHUP_GOAL, setsOf, totalReps, bestSet } from '../shared/pushups.js';
import { lineChart } from '../chart.js';
import { openWeight } from '../add.js';

const LB = 2.20462;
const RANGES = [['14', '2 weeks'], ['30', '30 days'], ['90', '90 days'], ['all', 'All']];
const rows = new Map(); // empty rows added by "Add set", per day; only typed reps are saved
const live = (kind) => store.all().filter((r) => r.kind === kind && !r.deleted);

export function pushupCard(date) {
  const id = `pushups-${date}`;
  const saved = setsOf(store.get(id));
  const before = live('pushups').filter((r) => r.date < date && r.sets.length).sort((a, b) => b.date.localeCompare(a.date))[0];
  const prev = setsOf(before);
  let count = Math.max(rows.get(date) || 0, saved.length, prev.length, 3);
  const title = h('div', { class: 'push-title', role: 'status' });
  const inputs = [];
  const table = h('div', { class: 'push-table' }, ['SET', 'PREV', 'REPS'].map((t) => h('div', { class: 'push-head' }, t)));

  const summary = () => {
    const done = inputs.reduce((n, i) => n + (Number(i.value) || 0), 0);
    const left = PUSHUP_GOAL - done;
    title.textContent = left > 0 ? `${left} pushups left ${date === dayKey() ? 'today' : ''}`.trim() : `Done: ${done} pushups`;
    title.classList.toggle('done', left <= 0);
  };
  const save = () => {
    const sets = inputs.map((i) => Math.min(1000, Math.round(Number(i.value)))).filter((n) => n > 0);
    store.save({ id, kind: 'pushups', date, ts: parseDay(date).getTime(), sets, deleted: false });
    summary();
  };
  const addRow = () => {
    const n = inputs.length;
    const input = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', value: saved[n] ? String(saved[n]) : '', 'aria-label': `Set ${n + 1} reps`,
      oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, ''); save(); } });
    inputs.push(input);
    table.append(h('div', { class: 'push-cell set' }, String(n + 1)), h('div', { class: 'push-cell prev' }, prev[n] ? String(prev[n]) : '–'), h('div', { class: 'push-cell' }, input));
  };
  for (let i = 0; i < count; i++) addRow();
  summary();
  return h('div', { class: 'pushups keep' }, title, table,
    h('button', { class: 'push-add', onclick: () => { addRow(); rows.set(date, ++count); inputs.at(-1).focus(); } }, icon('plus'), 'ADD SET'));
}

const rangeOf = (key) => { try { return localStorage.getItem(`morsel.range.${key}`) || '30'; } catch { return '30'; } };

/** A card with a range picker over a line chart. */
function graph(key, title, points, extra = {}) {
  const box = h('div');
  const draw = (range) => {
    const now = Date.now();
    let from = range === 'all' ? points[0]?.x ?? now : now - Number(range) * 864e5;
    if (now - from < 864e5) from = now - 864e5;
    // "Today" runs from midnight, so each weigh-in sits at its time of day.
    if (range === 'today') from = Math.min(new Date().setHours(0, 0, 0, 0), now - 36e5);
    box.replaceChildren(lineChart({ points: points.filter((p) => p.x >= from), from, to: now, name: title, ...extra }));
  };
  draw(rangeOf(key));
  return h('div', { class: 'card stack' },
    segmented(extra.today ? [['today', 'Today'], ...RANGES] : RANGES, rangeOf(key), (v) => { localStorage.setItem(`morsel.range.${key}`, v); draw(v); }, `${title} time range`),
    box);
}

export function progress() {
  const best = live('pushups').filter((r) => bestSet(r) > 0).sort((a, b) => a.date.localeCompare(b.date)).map((r) => {
    const noon = parseDay(r.date).setHours(12, 0, 0, 0);
    return { x: Math.min(noon, Date.now()), y: bestSet(r), label: `${bestSet(r)} best set · ${niceDay(r.date, { month: 'short', day: 'numeric' })} (${totalReps(r)} total)` };
  });

  const imperial = store.settings().units === 'imperial';
  const unit = imperial ? 'lb' : 'kg';
  const show = (kg) => Math.round(kg * (imperial ? LB : 1) * 10) / 10;
  const when = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const weighIns = live('weight').sort((a, b) => a.ts - b.ts);

  return [
    h('h2', {}, 'Best pushup set each day'),
    graph('pushups', 'Best pushup set', best),
    h('h2', {}, 'Weight'),
    graph('weight', 'Body weight', weighIns.map((w) => ({ x: w.ts, y: show(w.kg), label: `${show(w.kg)} ${unit} · ${when(w.ts)}` })), { today: true }),
    h('button', { class: 'btn block', style: 'margin-top:8px', onclick: openWeight }, 'Log weight'),
    weighIns.length > 0 && h('div', { class: 'stack', style: 'margin-top:8px' }, weighIns.slice(-3).reverse().map((w) => h('div', { class: 'row' },
      h('div', { class: 'grow small muted' }, when(w.ts)), h('b', { class: 'num' }, `${show(w.kg)} ${unit}`),
      h('button', { class: 'icon-btn', 'aria-label': `Delete weigh-in ${when(w.ts)}`, onclick: () => { store.remove(w.id); toast('Weigh-in deleted', { action: 'Undo', onAction: () => store.restore(w.id) }); } }, icon('x'))))),
  ];
}
