import { h, icon, fmt, niceDay, segmented } from '../ui.js';
import * as store from '../store.js';
import { dayKey } from '../shared/nutrition.js';
import { bar, dayDetail } from './today.js';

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
  const logged = [...summaries.values()].filter((d) => d.meals.length);
  const average = (key) => (logged.length ? logged.reduce((n, d) => n + d.total[key], 0) / logged.length : 0);
  const shift = (by) => {
    month = dayKey(new Date(y, m - 1 + by, 1, 12)).slice(0, 7);
    redraw();
  };
  const weights = store.all().filter((r) => r.kind === 'weight' && !r.deleted).sort((a, b) => a.date.localeCompare(b.date));
  const toUnit = (kg) => (s.units === 'imperial' ? kg * 2.20462 : kg).toFixed(1);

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
        h('div', { class: 'stats' }, ['kcal', 'protein', 'carbs', 'sugar'].map((k) => h('div', {}, h('b', { class: 'num' }, `${fmt(average(k))}${METRICS[k][2]}`), h('span', { style: `color:${k === 'kcal' ? 'var(--muted)' : METRICS[k][1]}` }, k === 'kcal' ? 'kcal' : k))))),
      weights.length > 0 && h('div', { class: 'card flex between' },
        h('div', {}, h('div', { class: 'small muted' }, 'Body weight'), h('b', { class: 'num' }, `${toUnit(weights.at(-1).kg)} ${s.units === 'imperial' ? 'lb' : 'kg'}`)),
        weights.length > 1 && h('div', { class: 'small muted num' }, `${weights.at(-1).kg >= weights[0].kg ? '+' : '−'}${Math.abs(toUnit(weights.at(-1).kg) - toUnit(weights[0].kg)).toFixed(1)} since ${niceDay(weights[0].date, { month: 'short', day: 'numeric' })}`))),
    h('h2', {}, niceDay(store.state.date, { weekday: 'long', month: 'long', day: 'numeric' })),
    ...dayDetail(store.state.date).flat(2).filter(Boolean),
  );
}
