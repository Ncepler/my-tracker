import { h, icon, fmt, niceDay, parseDay } from '../ui.js';
import * as store from '../store.js';
import { mealTotals, dayKey, servingReport } from '../shared/nutrition.js';
import { editMeal } from '../editor.js';
import { openAddMenu, openExercise } from '../add.js';
import { recoveryTips } from '../shared/health.js';
import { tipCards } from './health.js';
import { openSleep, openWater, waterText } from '../habits.js';
import { sleepButton } from '../sleeptimer.js';
import { pushupCard, progress } from './progress.js';
import { iconFor, iconSvg } from '../shared/foodicons.js';

function ring(ratio) {
  const r = 46, c = 2 * Math.PI * r;
  const over = ratio > 1.02;
  return h('svg', { class: 'ring', viewBox: '0 0 108 108', 'aria-hidden': 'true' },
    h('circle', { cx: 54, cy: 54, r }),
    ratio > 0 && h('circle', { class: `fill${over ? ' over' : ''}`, cx: 54, cy: 54, r, 'stroke-dasharray': c, 'stroke-dashoffset': c * (1 - Math.min(ratio, 1)) }));
}

export const bar = (ratio, color) => h('div', { class: 'bar' }, h('i', { style: `--c:${color};transform:scaleX(${Math.max(0, Math.min(ratio || 0, 1))})` }));

export function thumb(meal) {
  const box = h('div', { class: 'thumb food-thumb' });
  box.innerHTML = iconSvg(iconFor(meal)); // our own constant drawings
  return box;
}

const times = (n) => `${Math.round(n * 10) / 10}×`;

function servingCard(f) {
  const change = Math.round((f.servings - 1) * 100);
  const versus = Math.abs(change) < 5 ? 'one serving' : `${Math.abs(change)}% ${change < 0 ? 'less' : 'more'} than one serving`;
  const room = f.room == null ? '' : f.room >= 0.25 ? `Room for ${Math.round(f.room * 10) / 10} more` : f.room >= 0 ? `At your ${f.limit} limit` : `${Math.round(-f.room * 10) / 10} serving${-f.room >= 1.05 ? 's' : ''} past your ${f.limit}`;
  const verdict = f.score >= 0.7 ? 'Good' : f.score >= 0.4 ? 'Okay' : 'Go easy';
  return h('div', { class: 'card' },
    h('div', { class: 'flex between' }, h('div', { class: 'grow title' }, f.name), h('b', { class: 'num' }, times(f.servings))),
    h('div', { class: 'small muted num' }, `${versus} (${Math.round(f.serving)} g)${room ? ` · ${room}` : ''}`),
    h('div', { class: 'meter', role: 'img', 'aria-label': `${verdict}: ${f.why}` }, h('i', { style: `left:${f.score * 100}%` })),
    h('div', { class: 'small', style: 'font-weight:600' }, `${verdict} · ${f.why}`));
}

export function dayDetail(date, extra = null) {
  const s = store.settings();
  const d = store.day(date);
  const t = s.targets;
  const servings = servingReport(d, s);
  const tips = recoveryTips(d, s);
  const saved = (kind) => { const r = store.get(`${kind}-${date}`); return r && !r.deleted ? r : null; };
  const sleep = saved('sleep'), water = saved('water');
  const habit = (label, value, open) => h('button', { class: 'card tappable habit', onclick: () => { store.state.date = date; open(); } }, h('div', { class: 'small muted' }, label), h('b', { class: 'num' }, value));
  const budget = t.kcal + (s.addBurned ? d.burned : 0);
  const left = budget - d.total.kcal;
  const macro = (label, key, color) => h('div', { class: 'card macro' },
    h('div', { class: 'small', style: `color:${color};font-weight:700` }, label),
    h('div', { class: 'num' }, h('b', {}, fmt(d.total[key])), h('span', { class: 'muted small' }, ` / ${t[key]} g`)),
    bar(d.total[key] / t[key], color));

  return [
    h('div', { class: 'card hero' },
      h('div', {},
        h('div', { class: 'big num' }, fmt(Math.abs(left))),
        h('div', { style: 'font-weight:600;margin-top:4px' }, left >= 0 ? 'calories left' : 'calories over'),
        h('div', { class: 'small muted num' }, `${fmt(d.total.kcal)} eaten of ${fmt(budget)}${d.burned ? ` · ${fmt(d.burned)} burned` : ''}`)),
      ring(d.total.kcal / budget)),
    h('div', { class: 'macros' }, macro('Protein', 'protein', 'var(--protein)'), macro('Carbs', 'carbs', 'var(--carbs)'), macro('Sugar', 'sugar', 'var(--sugar)'), macro('Fat', 'fat', 'var(--fat)')),
    h('div', { class: 'two', style: 'margin-top:8px' }, habit('Sleep', sleep ? `${sleep.hours} h` : 'Add', openSleep), habit('Water', water ? waterText(water.ml) : 'Add', openWater)),
    date === dayKey() && sleepButton(),
    extra,
    h('h2', {}, 'Food'),
    h('div', { class: 'stack' }, d.meals.length
      ? d.meals.map((m) => {
        const n = mealTotals(m);
        return h('button', { class: 'row tappable', onclick: () => editMeal(m.id) }, thumb(m),
          h('div', { class: 'grow' }, h('div', { class: 'title' }, m.name), h('div', { class: 'small muted num' }, `${m.mealType[0].toUpperCase()}${m.mealType.slice(1)} · P ${fmt(n.protein)} · C ${fmt(n.carbs)} · S ${fmt(n.sugar)}`)),
          h('b', { class: 'num' }, fmt(n.kcal)));
      })
      : h('div', { class: 'card empty' }, date === dayKey() ? 'Nothing logged yet today.' : 'Nothing logged this day.', h('br'), h('button', { class: 'btn small-btn', onclick: openAddMenu }, 'Add food'))),
    servings.length > 0 && [h('h2', {}, 'Servings'), h('div', { class: 'stack' }, servings.map(servingCard))],
    d.exercise.length > 0 && [h('h2', {}, 'Exercise'), h('div', { class: 'stack' }, d.exercise.map((e) => h('button', { class: 'row tappable', onclick: () => openExercise(e) },
      h('div', { class: 'thumb' }, icon('run')), h('div', { class: 'grow' }, h('div', { class: 'title' }, e.name)), h('b', { class: 'num' }, `−${fmt(e.kcal)}`))))],
    tips.length > 0 && [h('h2', {}, 'Recovery food'), tipCards(tips.slice(0, 3)), tips.length > 3 && date === dayKey() && h('button', { class: 'btn block', style: 'margin-top:8px', onclick: () => (location.hash = '#health') }, 'More ideas')],
  ];
}

export function render(view, redraw) {
  const today = dayKey();
  const date = store.state.date;
  const monday = parseDay(date);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return dayKey(d);
  });
  const move = (days) => {
    const d = parseDay(date);
    d.setDate(d.getDate() + days);
    store.state.date = dayKey(d) > today ? today : dayKey(d);
    redraw();
  };
  const streak = store.streak();
  view.replaceChildren(...[
    h('div', { class: 'head' },
      h('h1', {}, date === today ? 'Today' : niceDay(date)),
      h('div', { class: 'flex' },
        streak > 0 && h('span', { class: 'small muted', style: 'font-weight:700' }, `${streak} day streak`),
        h('button', { class: 'icon-btn', 'aria-label': 'Previous week', onclick: () => move(-7) }, icon('left')),
        h('button', { class: 'icon-btn', 'aria-label': 'Next week', disabled: week.includes(today), onclick: () => move(7) }, icon('right')),
        h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => (location.hash = '#settings') }, icon('gear')))),
    h('div', { class: 'week' }, week.map((k) => h('button', { 'aria-pressed': String(k === date), 'aria-label': niceDay(k), disabled: k > today, onclick: () => { store.state.date = k; redraw(); } },
      niceDay(k, { weekday: 'narrow' }), h('b', {}, String(parseDay(k).getDate())), h('i', { class: store.day(k).meals.length ? 'on' : '' })))),
    store.state.syncError && store.pending().length > 0 && h('div', { class: 'card small', role: 'alert', style: 'color:var(--danger);font-weight:600' },
      `${store.pending().length} change${store.pending().length > 1 ? 's are' : ' is'} saved on this phone but not backed up yet. ${store.state.syncError}`),
    ...dayDetail(date, pushupCard(date)).flat(2).filter(Boolean),
    ...progress(),
  ].filter(Boolean));
}
