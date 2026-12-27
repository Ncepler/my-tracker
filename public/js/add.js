// The + menu and everything it opens.
import { h, icon, fmt, openSheet, closeSheet, segmented, toast, niceDay, backTo } from './ui.js';
import * as store from './store.js';
import { getJson } from './api.js';
import { addFood, editMeal, MEALS, chooseMeal, pickedMeal } from './editor.js';
import { openScanner } from './scan.js';
import { openCalculator } from './calc.js';
import { openBuilder } from './meal.js';
import { setLogDay } from './views/chat.js';
import { openSleep, openWater, openPushups } from './habits.js';
import { openLifts } from './lifts.js';
import { EXERCISE, estimateBurn, mealTotals, dayKey } from './shared/nutrition.js';

export function openAddMenu() {
  chooseMeal(null);
  showMenu();
}

function showMenu() {
  const pick = (capture) => h('input', { type: 'file', accept: 'image/*', capture: capture && 'environment', multiple: !capture, class: 'sr', onchange: async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    closeSheet();
    await openBuilder(files, { from: showMenu });
  } });
  const go = (fn) => () => { backTo(showMenu); fn(); };
  const tile = (name, label, onclick) => h('button', { class: 'press', onclick }, icon(name), label);
  // Photos and chat are dated by Claude, so say which day when it isn't today.
  const dated = () => setLogDay(store.state.date);
  openSheet(store.state.date === dayKey() ? 'Add' : `Add to ${niceDay(store.state.date)}`, h('div', { class: 'stack' },
    segmented(MEALS, pickedMeal(), chooseMeal, 'Which meal'),
    h('div', { class: 'menu' },
      h('label', { class: 'btn primary', style: 'grid-column:1/-1;min-height:64px', onclick: dated }, icon('camera'), 'Snap my food', pick(true)),
      h('label', { class: 'btn', style: 'border-radius:18px;min-height:88px', onclick: dated }, icon('image'), 'From library', pick(false)),
      tile('chat', 'Describe it', () => { dated(); closeSheet(); location.hash = '#chat'; }),
      tile('food', 'Meal, food by food', () => { dated(); closeSheet(); openBuilder([], { from: showMenu }); }),
      tile('barcode', 'Scan barcode', go(() => openScanner())),
      tile('search', 'Search foods', go(() => openSearch())),
      tile('scale', 'Scale calculator', go(() => openCalculator()))),
    h('h2', {}, 'Not food'),
    h('div', { class: 'menu' },
      tile('drop', 'Drinks', go(() => openWater(() => openSearch({ title: 'What did you drink?' })))),
      tile('run', 'Exercise', go(() => openExercise())),
      tile('check', 'Pushups', go(() => openPushups(store.state.date))),
      tile('moon', 'Sleep', go(openSleep)),
      tile('weight', 'Body weight', go(openWeight)))));
}

export function openSearch({ title = 'Search foods', onPick } = {}) {
  const pick = onPick || ((f) => addFood(f, { via: 'search' }));
  let source = 'basic', ticket = 0, timer;
  const results = h('div', { class: 'stack' });
  const input = h('input', { type: 'search', placeholder: 'Search foods', enterkeyhint: 'search', autocorrect: 'off', 'aria-label': 'Search foods' });
  const foodRow = (f) => h('button', { class: 'row tappable', onclick: () => pick(f) },
    h('div', { class: 'grow' }, h('div', { style: 'font-weight:600' }, f.name), h('div', { class: 'small muted num' }, `${fmt(f.per100.kcal)} kcal per 100 g · P ${fmt(f.per100.protein)} · C ${fmt(f.per100.carbs)} · ${f.source}`)), icon('plus'));
  const recent = () => {
    const seen = new Set();
    const meals = store.all().filter((r) => r.kind === 'meal' && !r.deleted).sort((a, b) => b.ts - a.ts).filter((m) => !seen.has(m.name.toLowerCase()) && seen.add(m.name.toLowerCase())).slice(0, 12);
    results.replaceChildren(...(meals.length && !onPick ? [h('h2', {}, 'Log again'), ...meals.map((m) => h('button', { class: 'row tappable', onclick: () => {
      const saved = store.save({ ...structuredClone(m), id: store.uid('m'), date: store.state.date, ts: Date.now(), mealType: pickedMeal() });
      toast(`Logged ${m.name}`, { action: 'Edit', onAction: () => editMeal(saved.id) });
      closeSheet();
    } }, h('div', { class: 'grow' }, h('div', { class: 'title' }, m.name), h('div', { class: 'small muted' }, `${fmt(mealTotals(m).kcal)} kcal`)), icon('plus')))] : [h('div', { class: 'empty' }, 'Type a food, like "greek yogurt".')]));
  };
  const run = async () => {
    const q = input.value.trim();
    const mine = ++ticket;
    if (q.length < 2) return recent();
    results.replaceChildren(h('div', { class: 'thinking' }, h('span', { class: 'spin' }), 'Searching'));
    try {
      const { foods } = await getJson(`/api/foods?q=${encodeURIComponent(q)}&source=${source}`);
      if (mine !== ticket) return;
      results.replaceChildren(...(foods.length ? foods.map(foodRow) : [h('div', { class: 'empty' }, source === 'basic' ? 'Nothing found. Try the Packaged tab or fewer words.' : 'Nothing found. Try scanning the barcode.')]));
    } catch (err) {
      if (mine === ticket) results.replaceChildren(h('div', { class: 'empty' }, err.message));
    }
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, source === 'basic' ? 250 : 500); });
  openSheet(title, h('form', { class: 'stack', style: 'min-height:60dvh', onsubmit: (e) => { e.preventDefault(); clearTimeout(timer); run(); input.blur(); } },
    input,
    segmented([['basic', 'Everyday food'], ['packaged', 'Packaged']], source, (v) => { source = v; run(); }, 'Database'),
    results));
  recent();
  input.focus();
}

export function openExercise(existing) {
  const s = store.settings();
  const imperial = s.units === 'imperial';
  const KM = 1.60934;
  const draft = existing ? structuredClone(existing) : { id: store.uid('e'), kind: 'exercise', date: store.state.date, exercise: 'run', intensity: 'medium', minutes: null, distanceKm: null };
  const number = (value, label) => h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: '0', value: value ? String(value) : '', 'aria-label': label });
  const chips = h('div', { class: 'chips' });
  const distance = number(draft.distanceKm && Math.round((imperial ? draft.distanceKm / KM : draft.distanceKm) * 100) / 100, 'Distance');
  const minutes = number(draft.minutes, 'Minutes');
  const kcal = number(existing?.ownKcal ? existing.kcal : null, 'Calories, if you know them');
  const result = h('div', { class: 'estimate num', role: 'status' });
  const quick = imperial ? [['1 mi', 1], ['2 mi', 2], ['5K', 3.11], ['5 mi', 5]] : [['2 km', 2], ['5 km', 5], ['8 km', 8], ['10 km', 10]];
  const distanceField = h('div', { class: 'stack' },
    h('label', { class: 'field' }, h('span', {}, `How far? (${imperial ? 'miles' : 'km'})`), distance),
    h('div', { class: 'chips' }, quick.map(([label, v]) => h('button', { type: 'button', class: 'chip', onclick: () => { distance.value = String(v); estimate(); } }, label))));
  const lifts = openLifts(draft, () => estimate());
  const estimate = () => {
    draft.distanceKm = distanceField.hidden ? null : (Number(distance.value) || 0) * (imperial ? KM : 1) || null;
    draft.minutes = Number(minutes.value) || null;
    const burned = Math.round(Number(kcal.value) || guessed());
    result.classList.toggle('prompt', !(burned > 0));
    result.textContent = burned > 0 ? `${Number(kcal.value) ? '' : 'About '}${fmt(burned)} calories` : draft.exercise === 'lift' ? 'Add your sets or the minutes' : distanceField.hidden ? 'Add the minutes' : 'Add a distance or the minutes';
  };
  // With no time given, lifting is counted as about three minutes a set, rest included.
  const guessed = () => estimateBurn({ type: draft.exercise, minutes: draft.minutes || (draft.exercise === 'lift' ? lifts.count() * 3 : null), distanceKm: draft.distanceKm, intensity: draft.intensity }, s.profile.weightKg);
  const draw = () => {
    chips.replaceChildren(...Object.entries(EXERCISE).map(([key, v]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(key === draft.exercise), onclick: () => { draft.exercise = key; draw(); estimate(); } }, v.label)));
    distanceField.hidden = !EXERCISE[draft.exercise].kmh;
    lifts.node.hidden = draft.exercise !== 'lift';
  };
  for (const field of [distance, minutes, kcal]) field.addEventListener('input', estimate);
  draw();
  estimate();
  const sheet = openSheet(existing ? 'Edit exercise' : 'Log exercise', h('div', { class: 'stack' },
    chips,
    distanceField,
    lifts.node,
    h('label', { class: 'field' }, h('span', {}, 'How long? (minutes, optional)'), minutes),
    segmented([['light', 'Easy'], ['medium', 'Moderate'], ['hard', 'Hard']], draft.intensity, (v) => { draft.intensity = v; estimate(); }, 'Effort'),
    h('details', { open: Boolean(existing?.ownKcal) }, h('summary', { class: 'small muted' }, 'I know the calories (from a watch)'), kcal),
    result,
    h('button', { class: 'btn primary block', onclick: () => {
      estimate();
      const burned = Math.round(Number(kcal.value) || guessed());
      if (!(burned > 0)) return toast(result.textContent);
      const label = EXERCISE[draft.exercise].label;
      const moves = draft.exercise === 'lift' ? lifts.moves() : [];
      const extra = draft.distanceKm ? ` ${distance.value} ${imperial ? 'mi' : 'km'}` : moves.length ? `: ${moves.map((m) => m.name).join(', ')}` : draft.minutes ? ` ${draft.minutes} min` : '';
      store.save({ ...draft, moves, ownKcal: Boolean(Number(kcal.value)), ts: draft.ts || Date.now(), name: label + extra, kcal: burned });
      sheet.close();
      if (!existing) toast('Exercise logged');
    } }, existing ? 'Save' : 'Log it'),
    existing && h('button', { class: 'btn danger block', onclick: () => {
      store.remove(existing.id);
      sheet.close();
      toast('Exercise deleted', { action: 'Undo', onAction: () => store.restore(existing.id) });
    } }, 'Delete')));
}

export function openWeight() {
  const s = store.settings();
  const imperial = s.units === 'imperial';
  const LB = 2.20462;
  const input = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', value: String(Math.round(s.profile.weightKg * (imperial ? LB : 1) * 10) / 10), 'aria-label': 'Body weight' });
  const sheet = openSheet('Body weight', h('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const value = Number(input.value);
    if (!(value > 40 && value < 700)) return toast('Check that number.');
    store.logWeight(Math.round((value / (imperial ? LB : 1)) * 10) / 10, store.state.date);
    sheet.close();
    toast('Weight saved');
  } }, h('label', { class: 'field' }, h('span', {}, imperial ? 'Pounds' : 'Kilograms'), input), h('button', { class: 'btn primary block' }, 'Save')));
  input.focus();
  input.select();
}
