import { h, icon, fmt, niceDay, segmented } from '../ui.js';
import * as store from '../store.js';
import { dayKey } from '../shared/nutrition.js';
import { bar, mealRow, exerciseRow } from './today.js';
import { todosFor } from './extras.js';
import { totalReps } from '../shared/pushups.js';
import { waterText } from '../habits.js';

const METRICS = { kcal: ['Calories', 'var(--accent)', ''], protein: ['Protein', 'var(--protein)', 'g'], carbs: ['Carbs', 'var(--carbs)', 'g'], sugar: ['Sugar', 'var(--sugar)', 'g'] };
let metric = 'kcal';
let month = null;

export function render(view, redraw) {
  const today = dayKey();
  const s = store.settings();
  month ||= store.state.date.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const [label, color, unit] = METRICS[metric];
  const days = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const summaries = new Map(days.map((k) => [k, store.day(k)]));
  const logged = [...summaries].filter(([k, d]) => d.meals.length || store.fasting(k)).map(([, d]) => d);
  const average = (key) => (logged.length ? logged.reduce((n, d) => n + d.total[key], 0) / logged.length : 0);
  const shift = (by) => {
    month = dayKey(new Date(y, m - 1 + by, 1, 12)).slice(0, 7);
    redraw();
  };
  view.replaceChildren(
    h('div', { class: 'head' },
      h('h1', {}, new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })),
      h('div', { class: 'flex' },
        h('button', { class: 'icon-btn', 'aria-label': 'Previous month', onclick: () => shift(-1) }, icon('left')),
        h('button', { class: 'icon-btn', 'aria-label': 'Next month', disabled: month >= today.slice(0, 7), onclick: () => shift(1) }, icon('right')))),
    h('div', { class: 'stack' },
      segmented(Object.entries(METRICS).map(([k, v]) => [k, v[0]]), metric, (v) => { metric = v; redraw(); }, 'Show on calendar'),
      h('div', { class: 'card', style: 'padding:10px' },
        h('div', { class: 'cal' },
          ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('div', { class: 'dow' }, d)),
          Array.from({ length: offset }, () => h('div')),
          days.map((k) => {
            const d = summaries.get(k);
            const value = d.total[metric];
            const has = d.meals.length > 0;
            return h('button', { class: has ? 'has' : '', 'aria-pressed': String(k === store.state.date), disabled: k > today,
              'aria-label': `${niceDay(k)}${has ? `, ${label} ${fmt(value)}${unit}` : ', nothing logged'}`,
              onclick: () => { store.state.date = k; redraw(); } },
              String(Number(k.slice(8))), h('b', { class: 'num' }, has ? fmt(value) : ''), has ? bar(value / s.targets[metric], color) : h('div'));
          }))),
      logged.length > 0 && h('div', { class: 'card' },
        h('div', { class: 'small muted', style: 'margin-bottom:8px' }, `Daily average over ${logged.length} logged day${logged.length > 1 ? 's' : ''}`),
        h('div', { class: 'stats' }, ['kcal', 'protein', 'carbs', 'sugar'].map((k) => h('div', {}, h('b', { class: 'num' }, `${fmt(average(k))}${METRICS[k][2]}`), h('span', { style: `color:${k === 'kcal' ? 'var(--muted)' : METRICS[k][1]}` }, k === 'kcal' ? 'kcal' : k)))))),
    ...summary(store.state.date).flat(2).filter(Boolean),
  );
}

/** The picked day in brief. The whole of it is one tap away on Today. */
function summary(date) {
  const d = store.day(date);
  const get = (kind) => { const r = store.get(`${kind}-${date}`); return r && !r.deleted ? r : null; };
  const todos = todosFor(date), sleep = get('sleep'), water = get('water'), reps = totalReps(get('pushups'));
  const facts = [
    sleep && `${sleep.hours} h sleep`, water && `${waterText(water.ml)} water`, reps > 0 && `${reps} pushups`,
    todos.length > 0 && `${todos.filter((t) => t.done).length} of ${todos.length} to-dos done`,
  ].filter(Boolean);
  return [
    h('h2', {}, niceDay(date, { weekday: 'long', month: 'long', day: 'numeric' })),
    h('div', { class: 'stack' },
      d.meals.length > 0
        ? h('div', { class: 'card' }, h('b', { class: 'num' }, `${fmt(d.total.kcal)} kcal`), h('div', { class: 'small muted num' }, `Protein ${fmt(d.total.protein)} g · Carbs ${fmt(d.total.carbs)} g · Sugar ${fmt(d.total.sugar)} g`))
        : h('div', { class: 'card muted' }, store.fasting(date) ? 'Fasting.' : 'No food logged.'),
      d.meals.map(mealRow),
      d.exercise.map(exerciseRow),
      facts.length > 0 && h('div', { class: 'card small' }, facts.join(' · ')),
      h('button', { class: 'btn block', onclick: () => (location.hash = '#today') }, 'Open this day')),
  ];
}
