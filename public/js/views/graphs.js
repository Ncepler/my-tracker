// The graphs under Health. Which ones show is the person's choice.
import { h, icon, fmt, toast, segmented, toggle, openSheet, parseDay, niceDay } from '../ui.js';
import * as store from '../store.js';
import { dayKey } from '../shared/nutrition.js';
import { totalReps, bestSet, PUSHUP_GOAL } from '../shared/pushups.js';
import { lineChart } from '../chart.js';
import { openWeight } from '../add.js';

const LB = 2.20462, KM = 1.60934;
const RANGES = [['14', '2 weeks'], ['30', '30 days'], ['90', '90 days'], ['all', 'All']];
const live = (kind) => store.all().filter((r) => r.kind === kind && !r.deleted);
const imperial = () => store.settings().units === 'imperial';
const short = (date) => niceDay(date, { month: 'short', day: 'numeric' });
const noon = (date) => Math.min(parseDay(date).getTime(), Date.now());

/** One number per day, from records that can be added up. */
function daily(records, value) {
  const by = new Map();
  for (const r of records) by.set(r.date, (by.get(r.date) || 0) + value(r));
  return [...by].filter(([, v]) => v > 0).sort(([a], [b]) => a.localeCompare(b));
}

// Days with no food logged were forgotten, not zero, so they're left out. A fasting day is a real zero.
function food(key) {
  const dates = new Set([...live('meal'), ...live('fast')].map((r) => r.date));
  return [...dates].sort().map((date) => [date, store.day(date).total[key]]);
}

const running = () => daily(live('exercise').filter((e) => e.exercise === 'run' && e.distanceKm > 0), (e) => e.distanceKm / (imperial() ? KM : 1));

// per: 'logged' averages the days that have a number; 'every' averages all days since the first one.
const GRAPHS = {
  kcal: { name: 'Calories', unit: ' kcal', per: 'logged', data: () => food('kcal'), goal: (s) => s.targets.kcal },
  protein: { name: 'Protein', unit: ' g', per: 'logged', data: () => food('protein'), goal: (s) => s.targets.protein },
  carbs: { name: 'Carbs', unit: ' g', per: 'logged', data: () => food('carbs'), goal: (s) => s.targets.carbs },
  sugar: { name: 'Sugar', unit: ' g', per: 'logged', data: () => food('sugar'), goal: (s) => s.targets.sugar },
  miles: { name: 'Distance run', unit: () => (imperial() ? ' mi' : ' km'), per: 'every', data: running },
  burned: { name: 'Calories burned', unit: ' kcal', per: 'every', data: () => daily(live('exercise'), (e) => e.kcal || 0) },
  pushups: { name: 'Pushups, total', unit: '', per: 'every', data: () => daily(live('pushups'), totalReps), goal: () => PUSHUP_GOAL },
  best: { name: 'Pushups, best set', unit: '', per: 'logged', data: () => daily(live('pushups'), bestSet) },
  sleep: { name: 'Sleep', unit: ' h', per: 'logged', data: () => daily(live('sleep'), (r) => r.hours) },
  water: { name: 'Water', unit: () => (imperial() ? ' oz' : ' ml'), per: 'logged', data: () => daily(live('water'), (r) => (imperial() ? r.ml / 29.5735 : r.ml)) },
  weight: { name: 'Body weight' },
};
const DEFAULT_ON = ['kcal', 'protein', 'miles', 'best', 'weight'];

const stored = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const chosen = () => store.settings().graphs || DEFAULT_ON;

function choose() {
  const on = new Set(chosen());
  openSheet('Choose graphs', h('div', { class: 'card stack' }, Object.entries(GRAPHS).map(([key, g]) => toggle(g.name, on.has(key), (yes) => {
    if (yes) on.add(key);
    else on.delete(key);
    store.saveSettings({ graphs: Object.keys(GRAPHS).filter((k) => on.has(k)) });
  }))));
}

function card(key, range) {
  const g = GRAPHS[key];
  const unit = typeof g.unit === 'function' ? g.unit() : g.unit;
  const now = Date.now();
  const all = g.data();
  const since = range === 'all' ? '' : dayKey(new Date(now - (Number(range) - 1) * 864e5));
  const shown = all.filter(([date]) => date >= since);
  const round = (v) => (v >= 50 ? Math.round(v) : Math.round(v * 10) / 10);
  const points = shown.map(([date, v]) => ({ x: noon(date), y: round(v), label: `${round(v).toLocaleString('en-US')}${unit} · ${short(date)}` }));
  let average = null;
  if (shown.length) {
    const sum = shown.reduce((n, [, v]) => n + v, 0);
    const start = since > all[0][0] ? since : all[0][0];
    const span = Math.round((parseDay(dayKey()) - parseDay(start)) / 864e5) + 1;
    average = sum / (g.per === 'every' ? Math.max(1, span) : shown.length);
  }
  let from = range === 'all' ? points[0]?.x ?? now : now - Number(range) * 864e5;
  if (now - from < 864e5) from = now - 864e5;
  return h('div', { class: 'card stack' },
    h('div', { class: 'flex between' }, h('b', {}, g.name),
      average != null && h('span', { class: 'small muted num' }, `${fmtAverage(average)}${unit} ${g.per === 'every' ? 'a day' : 'a logged day'}`)),
    lineChart({ points, from, to: now, name: g.name, goal: g.goal?.(store.settings()) }));
}
const fmtAverage = (v) => (v >= 50 ? fmt(v) : String(Math.round(v * 10) / 10));

/** Weight keeps every weigh-in at its own time of day, so it has its own range. */
function weightCard() {
  const unit = imperial() ? 'lb' : 'kg';
  const show = (kg) => Math.round(kg * (imperial() ? LB : 1) * 10) / 10;
  const when = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const weighIns = live('weight').sort((a, b) => a.ts - b.ts);
  const points = weighIns.map((w) => ({ x: w.ts, y: show(w.kg), label: `${show(w.kg)} ${unit} · ${when(w.ts)}` }));
  const box = h('div');
  const draw = (range) => {
    const now = Date.now();
    let from = range === 'all' ? points[0]?.x ?? now : range === 'today' ? Math.min(new Date().setHours(0, 0, 0, 0), now - 36e5) : now - Number(range) * 864e5;
    if (range !== 'today' && now - from < 864e5) from = now - 864e5;
    box.replaceChildren(lineChart({ points: points.filter((p) => p.x >= from), from, to: now, name: 'Body weight' }));
  };
  draw(stored('morsel.range.weight', '30'));
  return h('div', { class: 'card stack' },
    h('b', {}, 'Body weight'),
    segmented([['today', 'Today'], ...RANGES], stored('morsel.range.weight', '30'), (v) => { localStorage.setItem('morsel.range.weight', v); draw(v); }, 'Weight time range'),
    box,
    h('button', { class: 'btn small-btn block', onclick: () => { store.state.date = dayKey(); openWeight(); } }, 'Log weight'),
    weighIns.slice(-3).reverse().map((w) => h('div', { class: 'flex between' },
      h('span', { class: 'grow small muted' }, when(w.ts)), h('b', { class: 'num' }, `${show(w.kg)} ${unit}`),
      h('button', { class: 'icon-btn', 'aria-label': `Delete weigh-in ${when(w.ts)}`, onclick: () => { store.remove(w.id); toast('Weigh-in deleted', { action: 'Undo', onAction: () => store.restore(w.id) }); } }, icon('close')))));
}

export function graphs(redraw) {
  const range = stored('morsel.range.graphs', '30');
  const on = chosen().filter((k) => GRAPHS[k]);
  return [
    h('div', { class: 'stack' },
      h('button', { class: 'btn block', onclick: choose }, icon('gear'), 'Choose graphs'),
      segmented(RANGES, range, (v) => { localStorage.setItem('morsel.range.graphs', v); redraw(); }, 'Time range'),
      on.map((key) => (key === 'weight' ? weightCard() : card(key, range))),
      !on.length && h('div', { class: 'card empty' }, 'No graphs turned on.')),
  ];
}
