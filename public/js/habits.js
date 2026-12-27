// Sleep and water: one record per day each.
import { h, openSheet, segmented, toast, niceDay } from './ui.js';
import * as store from './store.js';
import { dayKey } from './shared/nutrition.js';

const OZ = 29.5735;
export const waterText = (ml) => (store.settings().units === 'imperial' ? `${Math.round(ml / OZ)} oz` : `${Math.round(ml)} ml`);

export function saveSleep({ date, hours, quality, timed = false, end = null }) {
  return store.save({ id: `sleep-${date}`, kind: 'sleep', date, ts: Date.now(), hours, quality: quality || 'okay', timed, end, deleted: false });
}

export function addWater(date, ml) {
  const old = store.get(`water-${date}`);
  const total = Math.max(0, (old && !old.deleted ? old.ml : 0) + ml);
  return store.save({ id: `water-${date}`, kind: 'water', date, ts: Date.now(), ml: Math.round(total), deleted: total === 0 });
}

export function openSleep() {
  const date = store.state.date;
  const old = store.get(`sleep-${date}`);
  const saved = old && !old.deleted ? old : null;
  let quality = saved?.quality || 'okay';
  const hours = h('input', { type: 'number', inputmode: 'decimal', step: '0.25', min: '0', max: '24', value: saved ? String(saved.hours) : '', 'aria-label': 'Hours slept' });
  const sheet = openSheet(date === dayKey() ? 'Last night’s sleep' : `Sleep, night before ${niceDay(date)}`, h('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const value = Number(hours.value);
    if (!(value > 0 && value <= 24)) return toast('Enter the hours you slept.');
    saveSleep({ date, hours: value, quality });
    sheet.close();
    toast('Sleep saved');
  } },
  h('label', { class: 'field' }, h('span', {}, 'Hours slept'), hours),
  segmented([['bad', 'Bad'], ['okay', 'Okay'], ['great', 'Great']], quality, (v) => { quality = v; }, 'How it felt'),
  h('button', { class: 'btn primary block' }, 'Save')));
  hours.focus();
}

export function openWater() {
  const date = store.state.date;
  const imperial = store.settings().units === 'imperial';
  const total = h('div', { class: 'big num' });
  const draw = () => {
    const r = store.get(`water-${date}`);
    total.textContent = waterText(r && !r.deleted ? r.ml : 0);
  };
  const step = (amount, label) => h('button', { type: 'button', class: 'btn', onclick: () => { addWater(date, amount); draw(); } }, label);
  const [cup, bottle] = imperial ? [8 * OZ, 16 * OZ] : [250, 500];
  draw();
  openSheet(date === dayKey() ? 'Water today' : `Water, ${niceDay(date)}`, h('div', { class: 'stack' },
    total,
    h('div', { class: 'two' }, step(cup, imperial ? '+ 8 oz' : '+ 250 ml'), step(bottle, imperial ? '+ 16 oz' : '+ 500 ml')),
    step(-cup, imperial ? 'Take off 8 oz' : 'Take off 250 ml')));
}
