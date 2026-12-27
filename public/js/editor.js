// Editing amounts: used by drafts in chat, search results, barcode hits and logged meals.
import { h, icon, fmt, openSheet, segmented, toast, niceDay } from './ui.js';
import * as store from './store.js';
import { scale, sum, dayKey } from './shared/nutrition.js';

export const UNITS = { g: 1, oz: 28.3495, lb: 453.592 };
export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snack']];
export function mealTypeNow() {
  const hour = new Date().getHours();
  return hour < 11 ? 'breakfast' : hour < 15 ? 'lunch' : hour >= 17 && hour < 22 ? 'dinner' : 'snack';
}

// Picked on the + menu, and used by whatever is opened from it.
let chosen = null;
export const chooseMeal = (type) => (chosen = type);
export const pickedMeal = () => chosen || mealTypeNow();

export function statsRow(t) {
  const cell = (label, value, color) => h('div', {}, h('b', { class: 'num' }, value), h('span', { style: `color:${color}` }, label));
  return h('div', { class: 'stats' },
    cell('kcal', fmt(t.kcal), 'var(--muted)'),
    cell('protein', `${fmt(t.protein)}g`, 'var(--protein)'),
    cell('carbs', `${fmt(t.carbs)}g`, 'var(--carbs)'),
    cell('sugar', `${fmt(t.sugar)}g`, 'var(--sugar)'));
}

/** One food: a short line that opens to its numbers and amount. Mutates item.grams and calls onChange. */
export function itemRow(item, { onChange, onRemove, open = false }) {
  let unit = store.settings().foodUnit || 'g';
  const summary = h('span', { class: 'small muted num' });
  const macros = h('div', { class: 'stats five' });
  const input = h('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', 'aria-label': `Amount of ${item.name}` });
  const show = () => {
    input.value = String(unit === 'g' ? Math.round(item.grams) : Math.round((item.grams / UNITS[unit]) * 100) / 100);
  };
  const describe = () => {
    const t = scale(item.per100, item.grams);
    summary.textContent = `${Math.round(item.grams)} g · ${fmt(t.kcal)} kcal`;
    macros.replaceChildren(...[['kcal', t.kcal, ''], ['protein', t.protein, 'g'], ['carbs', t.carbs, 'g'], ['sugar', t.sugar, 'g'], ['fat', t.fat, 'g']]
      .map(([label, value, u]) => h('div', {}, h('b', { class: 'num' }, `${fmt(value)}${u}`), h('span', { class: 'muted' }, label))));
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

  const body = h('div', { class: 'item-body', hidden: !open },
    macros,
    h('div', { class: 'qty' }, input, segmented([['g', 'g'], ['oz', 'oz'], ['lb', 'lb']], unit, (u) => { unit = u; show(); }, 'Unit')),
    item.portions?.length > 0 && h('div', { class: 'portions' },
      item.portions.map((p) => h('button', { class: 'chip', onclick: () => { set(p.grams); show(); } }, p.label))),
    h('div', { class: 'flex between' },
      h('span', { class: 'small muted' }, `From ${item.source || 'USDA'}`),
      onRemove && h('button', { class: 'btn small-btn danger', onclick: onRemove }, 'Remove')));
  const head = h('button', { class: 'item-head', 'aria-expanded': String(open), onclick: () => {
    body.hidden = !body.hidden;
    head.setAttribute('aria-expanded', String(!body.hidden));
  } }, h('span', { class: 'grow' }, h('span', { class: 'item-name' }, item.name), summary), icon('right'));
  return h('div', { class: 'item' }, head, body);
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
      open: items.length === 1,
      onChange: refresh,
      onRemove: items.length > 1 ? () => { items.splice(n, 1); draw(); refresh(); } : null,
    })));
  };
  draw();
  totals.replaceChildren(statsRow(sum(items.map((i) => scale(i.per100, i.grams)))));
  // A single food opens showing its own numbers, so a total would repeat them.
  totals.hidden = items.length === 1;
  return { totals, list };
}

/** Which ingredient each number comes from, biggest first. */
function sources(items) {
  const box = h('div');
  let key = 'kcal';
  const draw = () => {
    const rows = items.map((i) => ({ name: i.name, value: scale(i.per100, i.grams)[key] })).sort((a, b) => b.value - a.value);
    const total = rows.reduce((n, r) => n + r.value, 0);
    box.replaceChildren(...rows.map((r) => h('div', { class: 'share' },
      h('div', { class: 'flex between small' }, h('span', { class: 'grow' }, r.name), h('b', { class: 'num' }, `${fmt(r.value)}${key === 'kcal' ? '' : ' g'}`)),
      h('div', { class: 'bar' }, h('i', { style: `--c:var(--${key === 'kcal' ? 'accent' : key});transform:scaleX(${total ? r.value / total : 0})` })))));
  };
  const picker = segmented([['kcal', 'Calories'], ['protein', 'Protein'], ['carbs', 'Carbs'], ['sugar', 'Sugar'], ['fat', 'Fat']], key, (v) => { key = v; draw(); }, 'Nutrient');
  draw();
  return { node: h('div', { class: 'card stack' }, picker, box), draw };
}

/** Confirm one food from search or a barcode. */
export function addFood(food, { via }) {
  const item = { name: food.name, foodId: food.id, source: food.source, per100: food.per100, portions: food.portions, grams: food.portions?.[0]?.grams || 100 };
  let mealType = pickedMeal();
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
  let from;
  const { totals, list } = itemList(meal.items, { onChange: () => from?.draw() });
  from = meal.items.length > 1 ? sources(meal.items) : null;
  const name = h('input', { type: 'text', value: meal.name, 'aria-label': 'Meal name' });
  const date = h('input', { type: 'date', value: meal.date, 'aria-label': 'Date' });
  const clockOf = (ts) => new Date(ts).toTimeString().slice(0, 5);
  const time = h('input', { type: 'time', value: clockOf(meal.ts), 'aria-label': 'Time eaten' });
  const edited = () => {
    const day = date.value || meal.date;
    const moved = time.value && (time.value !== clockOf(meal.ts) || day !== meal.date);
    return { ...meal, name: name.value.trim() || meal.name, date: day, ts: moved ? new Date(`${day}T${time.value}`).getTime() : meal.ts };
  };
  const original = JSON.stringify(store.get(id));
  let settled = false;
  const onClose = () => {
    const next = edited();
    if (!settled && JSON.stringify(next) !== original) toast('Changes not saved', { action: 'Save', onAction: () => store.save(next), ms: 7000 });
  };
  const sheet = openSheet('Meal', h('div', { class: 'stack' },
    name,
    h('div', { class: 'card stack' }, list, totals),
    from && [h('h2', {}, 'Where it comes from'), from.node],
    h('h2', {}, 'Details'),
    segmented(MEALS, meal.mealType, (v) => (meal.mealType = v), 'Meal'),
    h('div', { class: 'two' }, date, time),
    h('button', { class: 'btn primary block', onclick: () => {
      settled = true;
      store.save(edited());
      sheet.close();
    } }, 'Save'),
    h('button', { class: 'btn block', onclick: () => {
      settled = true;
      store.save({ ...meal, id: store.uid('m'), date: dayKey(), ts: Date.now() });
      sheet.close();
      toast('Logged again for today');
    } }, 'Log again today'),
    h('button', { class: 'btn danger block', onclick: () => {
      settled = true;
      store.remove(id);
      sheet.close();
      toast('Meal deleted', { action: 'Undo', onAction: () => store.restore(id) });
    } }, 'Delete')), { onClose });
}
