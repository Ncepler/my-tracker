// Editing amounts: used by drafts in chat, search results, barcode hits and logged meals.
import { h, icon, fmt, openSheet, segmented, toast, niceDay } from './ui.js';
import * as store from './store.js';
import { scale, sum, mealTotals, dayKey } from './shared/nutrition.js';

export const UNITS = { g: 1, oz: 28.3495, lb: 453.592 };
export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snack']];
export function mealTypeNow() {
  const hour = new Date().getHours();
  return hour < 11 ? 'breakfast' : hour < 15 ? 'lunch' : hour >= 17 && hour < 22 ? 'dinner' : 'snack';
}

export function statsRow(t) {
  const cell = (label, value, color) => h('div', {}, h('b', { class: 'num' }, value), h('span', { style: `color:${color}` }, label));
  return h('div', { class: 'stats' },
    cell('kcal', fmt(t.kcal), 'var(--muted)'),
    cell('protein', `${fmt(t.protein)}g`, 'var(--protein)'),
    cell('carbs', `${fmt(t.carbs)}g`, 'var(--carbs)'),
    cell('sugar', `${fmt(t.sugar)}g`, 'var(--sugar)'));
}

/** One food with its amount. Mutates item.grams and calls onChange. */
export function itemRow(item, { onChange, onRemove }) {
  let unit = store.settings().foodUnit || 'g';
  const line = h('div', { class: 'small muted num' });
  const input = h('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', 'aria-label': `Amount of ${item.name}` });
  const show = () => {
    input.value = String(unit === 'g' ? Math.round(item.grams) : Math.round((item.grams / UNITS[unit]) * 100) / 100);
  };
  const describe = () => {
    const t = scale(item.per100, item.grams);
    line.textContent = `${fmt(t.kcal)} kcal · P ${fmt(t.protein)} · C ${fmt(t.carbs)} · S ${fmt(t.sugar)} · ${item.source || 'USDA'}`;
  };
  const set = (grams) => {
    item.grams = Math.max(0, Math.round(grams * 10) / 10);
    describe();
    onChange?.();
  };
  input.addEventListener('input', () => set((Number(input.value) || 0) * UNITS[unit]));
  input.addEventListener('focus', () => input.select());
  show();
  describe();
  return h('div', { class: 'item' },
    h('div', { class: 'flex between' },
      h('div', { class: 'grow' }, h('div', { style: 'font-weight:600' }, item.name), line),
      onRemove && h('button', { class: 'icon-btn', 'aria-label': `Remove ${item.name}`, onclick: onRemove }, icon('trash'))),
    h('div', { class: 'qty', style: 'margin-top:8px' }, input,
      segmented([['g', 'g'], ['oz', 'oz'], ['lb', 'lb']], unit, (u) => { unit = u; show(); }, 'Unit')),
    item.portions?.length > 0 && h('div', { class: 'portions' },
      item.portions.map((p) => h('button', { class: 'chip', onclick: () => { set(p.grams); show(); } }, p.label))));
}

/** Items list plus live totals. */
export function itemList(items, { onChange } = {}) {
  const totals = h('div');
  const list = h('div');
  const refresh = () => {
    totals.replaceChildren(statsRow(sum(items.map((i) => scale(i.per100, i.grams)))));
    onChange?.();
  };
  const draw = () => {
    list.replaceChildren(...items.map((item, n) => itemRow(item, {
      onChange: refresh,
      onRemove: items.length > 1 ? () => { items.splice(n, 1); draw(); refresh(); } : null,
    })));
  };
  draw();
  totals.replaceChildren(statsRow(sum(items.map((i) => scale(i.per100, i.grams)))));
  return { totals, list };
}

/** Confirm one food from search or a barcode. */
export function addFood(food, { via }) {
  const item = { name: food.name, foodId: food.id, source: food.source, per100: food.per100, portions: food.portions, grams: food.portions?.[0]?.grams || 100 };
  let mealType = mealTypeNow();
  const { totals, list } = itemList([item]);
  const date = store.state.date;
  const sheet = openSheet(date === dayKey() ? 'Add food' : `Add to ${niceDay(date)}`, h('div', { class: 'stack' },
    h('div', { class: 'card stack' }, list, totals),
    segmented(MEALS, mealType, (v) => (mealType = v), 'Meal'),
    h('button', { class: 'btn primary block', onclick: () => {
      if (!item.grams) return toast('Enter an amount first.');
      const saved = store.save({ id: store.uid('m'), kind: 'meal', date, ts: Date.now(), name: item.name, mealType, items: [item], via });
      sheet.close();
      toast('Logged', { action: 'Undo', onAction: () => store.remove(saved.id) });
    } }, 'Log it')));
}

export function editMeal(id) {
  const meal = structuredClone(store.get(id));
  const { totals, list } = itemList(meal.items);
  const name = h('input', { type: 'text', value: meal.name, 'aria-label': 'Meal name' });
  const date = h('input', { type: 'date', value: meal.date, 'aria-label': 'Date' });
  const sheet = openSheet('Edit meal', h('div', { class: 'stack' },
    name,
    h('div', { class: 'card stack' }, list, totals),
    h('div', { class: 'small muted' }, `Fat ${fmt(mealTotals(meal).fat)} g · Fiber ${fmt(mealTotals(meal).fiber)} g · Sodium ${fmt(mealTotals(meal).sodium)} mg`),
    segmented(MEALS, meal.mealType, (v) => (meal.mealType = v), 'Meal'),
    date,
    h('button', { class: 'btn primary block', onclick: () => {
      store.save({ ...meal, name: name.value.trim() || meal.name, date: date.value || meal.date });
      sheet.close();
    } }, 'Save'),
    h('button', { class: 'btn block', onclick: () => {
      store.save({ ...meal, id: store.uid('m'), date: dayKey(), ts: Date.now() });
      sheet.close();
      toast('Logged again for today');
    } }, 'Log again today'),
    h('button', { class: 'btn danger block', onclick: () => {
      store.remove(id);
      sheet.close();
      toast('Meal deleted', { action: 'Undo', onAction: () => store.restore(id) });
    } }, 'Delete')));
}
