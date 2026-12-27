import { hourOn, clock } from '../shared/patterns.js';
import { openCooking, isCooking } from './cooking.js';
import { waiting, openEating, thumb as photoThumb } from '../eating.js';
import { hasWorkout, resumeWorkout } from './workout.js';
import { h, icon, fmt, niceDay, parseDay } from '../ui.js';
import * as store from '../store.js';
import { mealTotals, dayKey, servingReport } from '../shared/nutrition.js';
import { editMeal, MEALS } from '../editor.js';
import { openAddMenu, openExercise } from '../add.js';
import { recoveryTips } from '../shared/health.js';
import { tipCards } from './health.js';
import { openSleep, openWater, openPushups, waterText } from '../habits.js';
import { sleepButton } from '../sleeptimer.js';
import { todoSection, openFeel, openBreakdown } from './extras.js';
import { PUSHUP_GOAL, totalReps } from '../shared/pushups.js';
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

export function mealRow(m) {
  const n = mealTotals(m);
  return h('button', { class: 'row tappable', onclick: () => editMeal(m.id) }, thumb(m),
    h('div', { class: 'grow' }, h('div', { class: 'title' }, m.name), h('div', { class: 'small muted num' }, `${hourOn(m.ts, m.date) != null ? `${clock(hourOn(m.ts, m.date))} · ` : ''}P ${fmt(n.protein)} · C ${fmt(n.carbs)} · S ${fmt(n.sugar)}`)),
    h('b', { class: 'num' }, fmt(n.kcal)));
}

function dayDetail(date) {
  const s = store.settings();
  const d = store.day(date);
  const t = s.targets;
  const servings = servingReport(d, s);
  const tips = recoveryTips(d, s);
  const saved = (kind) => { const r = store.get(`${kind}-${date}`); return r && !r.deleted ? r : null; };
  const sleep = saved('sleep'), water = saved('water');
  const done = totalReps(store.get(`pushups-${date}`));
  const habit = (label, value, open) => h('button', { class: 'card tappable habit', onclick: () => { store.state.date = date; open(); } }, h('div', { class: 'small muted' }, label), h('b', { class: 'num' }, value));
  const budget = t.kcal + (s.addBurned ? d.burned : 0);
  const left = budget - d.total.kcal;
  const fasting = store.fasting(date);
  // A past day with nothing on it was forgotten. It isn't a day of eating nothing.
  const missed = !d.meals.length && !fasting && date < dayKey();
  const macro = (label, key, color) => h('button', { class: 'card macro tappable', onclick: () => openBreakdown(date, key) },
    h('div', { class: 'small flex between', style: `color:${color};font-weight:700` }, label, icon('right')),
    h('div', { class: 'num' }, h('b', {}, missed ? '–' : fmt(d.total[key])), h('span', { class: 'muted small' }, ` / ${t[key]} g`)),
    bar(d.total[key] / t[key], color));
  const hero = missed || fasting
    ? h('div', {}, h('div', { class: 'word' }, fasting ? 'Fasting' : 'Not logged'), h('div', { class: 'small muted' }, fasting ? 'Counted as not eating.' : 'Left out of your averages.'))
    : h('div', {},
      h('div', { class: 'big num' }, fmt(Math.abs(left))),
      h('div', { style: 'font-weight:600;margin-top:4px' }, left >= 0 ? 'calories left' : 'calories over'),
      h('div', { class: 'small muted num' }, `${fmt(d.total.kcal)} eaten of ${fmt(budget)}${d.burned ? ` · ${fmt(d.burned)} burned` : ''}`));

  return [
    h('button', { class: 'card hero tappable', onclick: () => openBreakdown(date, 'kcal') }, hero, ring(missed ? 0 : d.total.kcal / budget)),
    h('div', { class: 'macros' }, macro('Protein', 'protein', 'var(--protein)'), macro('Carbs', 'carbs', 'var(--carbs)'), macro('Sugar', 'sugar', 'var(--sugar)'), macro('Fat', 'fat', 'var(--fat)')),
    h('div', { class: 'three', style: 'margin-top:8px' },
      habit('Sleep', sleep ? `${sleep.hours} h` : 'Add', openSleep),
      habit('Water', water ? waterText(water.ml) : 'Add', openWater),
      habit('Pushups', done >= PUSHUP_GOAL ? `${done} ✓` : done ? `${PUSHUP_GOAL - done} left` : 'Add', () => openPushups(date))),
    date === dayKey() && isCooking() && h('button', { class: 'btn block', style: 'margin-top:8px', onclick: openCooking }, icon('food'), 'Cooking in progress · Open'),
    date === dayKey() && waiting().length > 0 && [h('h2', {}, 'Waiting to upload'), h('div', { class: 'stack' }, waiting().map((e) => h('button', { class: 'row tappable', onclick: () => openEating(e.id) },
      e.photos[0] ? photoThumb(e.photos[0], { class: 'thumb' }) : h('div', { class: 'thumb' }, icon('food')),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, e.note.trim() || `${e.photos.length} photo${e.photos.length === 1 ? '' : 's'}`), h('div', { class: 'small muted' }, `${e.date === dayKey() ? '' : `${niceDay(e.date)} · `}Not counted yet`)),
      icon('right'))))],
    date === dayKey() && hasWorkout() && h('button', { class: 'btn primary block', style: 'margin-top:8px', onclick: resumeWorkout }, icon('weight'), 'Workout in progress · Resume'),
    date === dayKey() && sleepButton(),
    date === dayKey() && h('button', { class: 'btn block', style: 'margin-top:8px', onclick: openFeel }, 'How I’m feeling'),
    todoSection(date),
    h('h2', {}, 'Food'),
    h('div', { class: 'stack' }, d.meals.length
      ? MEALS.map(([type, label]) => {
        const group = d.meals.filter((m) => m.mealType === type);
        return group.length > 0 && [h('div', { class: 'meal-head small' }, h('b', {}, label), h('span', { class: 'muted num' }, `${fmt(group.reduce((n, m) => n + mealTotals(m).kcal, 0))} kcal`)), group.map(mealRow)];
      }).filter(Boolean)
      : h('div', { class: 'card empty' }, fasting ? 'Fasting this day.' : date === dayKey() ? 'Nothing logged yet today.' : 'Nothing logged this day.', h('br'), h('button', { class: 'btn small-btn', onclick: openAddMenu }, 'Add food'))),
    servings.length > 0 && [h('h2', {}, 'Servings'), h('div', { class: 'stack' }, servings.map(servingCard))],
    d.exercise.length > 0 && [h('h2', {}, 'Exercise'), h('div', { class: 'stack' }, d.exercise.map(exerciseRow))],
    tips.length > 0 && [h('h2', {}, 'Recovery food'), tipCards(tips.slice(0, 3)), tips.length > 3 && date === dayKey() && h('button', { class: 'btn block', style: 'margin-top:8px', onclick: () => (location.hash = '#health') }, 'More ideas')],
  ];
}

export const exerciseRow = (e) => h('button', { class: 'row tappable', onclick: () => openExercise(e) },
  h('div', { class: 'thumb' }, icon('run')), h('div', { class: 'grow' }, h('div', { class: 'title' }, e.name)), h('b', { class: 'num' }, `−${fmt(e.kcal)}`));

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
        date === today && streak > 0 && h('span', { class: 'small muted', style: 'font-weight:700' }, `${streak} day streak`),
        h('button', { class: 'icon-btn', 'aria-label': 'Previous week', onclick: () => move(-7) }, icon('left')),
        h('button', { class: 'icon-btn', 'aria-label': 'Next week', disabled: week.includes(today), onclick: () => move(7) }, icon('right')),
        h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => (location.hash = '#settings') }, icon('gear')))),
    h('div', { class: 'week' }, week.map((k) => h('button', { 'aria-pressed': String(k === date), 'aria-label': niceDay(k), disabled: k > today, onclick: () => { store.state.date = k; redraw(); } },
      niceDay(k, { weekday: 'narrow' }), h('b', {}, String(parseDay(k).getDate())), h('i', { class: store.day(k).meals.length ? 'on' : '' })))),
    store.state.syncError && store.pending().length > 0 && h('div', { class: 'card small', role: 'alert', style: 'color:var(--danger);font-weight:600' },
      `${store.pending().length} change${store.pending().length > 1 ? 's are' : ' is'} saved on this phone but not backed up yet. ${store.state.syncError}`),
    ...dayDetail(date).flat(3).filter(Boolean),
  ].filter(Boolean));
}
