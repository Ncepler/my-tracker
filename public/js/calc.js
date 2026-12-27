// While cooking: weight → calories, or calories → weight.
import { h, fmt, openSheet, segmented, toast } from './ui.js';
import * as store from './store.js';
import { openSearch } from './add.js';
import { openScanner } from './scan.js';
import { addFood, statsRow, UNITS } from './editor.js';
import { scale } from './shared/nutrition.js';

const round = (n, places = 1) => String(Math.round(n * 10 ** places) / 10 ** places);

export function openCalculator(food) {
  if (!food) {
    return openSearch({ title: 'What are you cooking?', onPick: openCalculator });
  }
  let unit = store.settings().foodUnit || 'g';
  let grams = food.portions?.[0]?.grams || 100;
  const kcalPerGram = food.per100.kcal / 100;
  const totals = h('div');
  const number = (label) => h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: '0', 'aria-label': label, onfocus: (e) => e.target.select() });
  const weight = number('Weight');
  const kcal = number('Calories');
  const show = (skip) => {
    if (skip !== weight) weight.value = round(grams / UNITS[unit], unit === 'g' ? 0 : 2);
    if (skip !== kcal) kcal.value = kcalPerGram ? round(grams * kcalPerGram, 0) : '0';
    totals.replaceChildren(statsRow(scale(food.per100, grams)));
  };
  weight.addEventListener('input', () => { grams = (Number(weight.value) || 0) * UNITS[unit]; show(weight); });
  kcal.addEventListener('input', () => { grams = kcalPerGram ? (Number(kcal.value) || 0) / kcalPerGram : 0; show(kcal); });
  show();
  openSheet('Scale calculator', h('div', { class: 'stack' },
    h('div', { class: 'card stack' },
      h('b', {}, food.name),
      h('div', { class: 'small muted num' }, `${fmt(food.per100.kcal)} kcal per 100 g · ${food.source}`),
      h('div', { class: 'two' },
        h('label', { class: 'field' }, h('span', {}, 'Weight'), weight),
        h('label', { class: 'field' }, h('span', {}, 'Calories'), kcal)),
      segmented(Object.keys(UNITS).map((u) => [u, u]), unit, (u) => { unit = u; show(); }, 'Weight unit'),
      food.portions?.length > 0 && h('div', { class: 'portions' }, food.portions.map((p) => h('button', { class: 'chip', onclick: () => { grams = p.grams; show(); } }, p.label))),
      totals),
    h('div', { class: 'small muted' }, 'Match raw or cooked to what is on your scale. They differ a lot.'),
    h('button', { class: 'btn primary block', onclick: () => {
      if (!(grams > 0)) return toast('Enter a weight or calories first.');
      addFood({ ...food, portions: [{ label: `${round(grams, 0)} g`, grams }, ...(food.portions || [])] }, { via: 'calculator' });
    } }, 'I ate this much'),
    h('div', { class: 'two' },
      h('button', { class: 'btn', onclick: () => openCalculator() }, 'Other food'),
      h('button', { class: 'btn', onclick: () => openScanner(openCalculator) }, 'Scan it'))));
}
