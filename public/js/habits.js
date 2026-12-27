// Sleep and water: one record per day each.
import { h, icon, openSheet, segmented, toast, niceDay, parseDay } from './ui.js';
import * as store from './store.js';
import { dayKey } from './shared/nutrition.js';
import { PUSHUP_GOAL, setsOf } from './shared/pushups.js';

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

export function openWater(otherDrink) {
  const date = store.state.date;
  const imperial = store.settings().units === 'imperial';
  const total = h('div', { class: 'estimate num' });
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
    step(-cup, imperial ? 'Take off 8 oz' : 'Take off 250 ml'),
    typeof otherDrink === 'function' && h('button', { type: 'button', class: 'btn block', onclick: otherDrink }, 'Something else: soda, milk, coffee…')));
}

/** Today's sets: add one, fix one, delete one. Saves as you type. */
export function openPushups(date = store.state.date) {
  const id = `pushups-${date}`;
  const sets = [...setsOf(store.get(id))];
  if (!sets.length) sets.push(0);
  const title = h('div', { class: 'estimate num', role: 'status' });
  const list = h('div', { class: 'stack' });
  const summary = () => {
    const done = sets.reduce((a, b) => a + b, 0);
    title.textContent = done >= PUSHUP_GOAL ? `Done: ${done} pushups` : `${PUSHUP_GOAL - done} left of ${PUSHUP_GOAL}`;
    title.classList.toggle('done', done >= PUSHUP_GOAL);
  };
  const save = () => {
    store.save({ id, kind: 'pushups', date, ts: parseDay(date).getTime(), sets: sets.filter((n) => n > 0), deleted: false });
    summary();
  };
  const draw = () => {
    list.replaceChildren(...sets.map((reps, n) => h('div', { class: 'set-row' },
      h('b', {}, `Set ${n + 1}`),
      h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', value: reps ? String(reps) : '', placeholder: 'reps', 'aria-label': `Set ${n + 1} reps`,
        oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, ''); sets[n] = Math.min(1000, Number(e.target.value)); save(); } }),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete set ${n + 1}`, onclick: () => { sets.splice(n, 1); save(); draw(); } }, icon('trash')))));
    summary();
  };
  draw();
  const sheet = openSheet(date === dayKey() ? 'Pushups today' : `Pushups, ${niceDay(date)}`, h('div', { class: 'stack' },
    title, list,
    h('button', { type: 'button', class: 'btn block', onclick: () => { sets.push(0); draw(); list.lastElementChild.querySelector('input').focus(); } }, icon('plus'), 'Add set'),
    h('button', { type: 'button', class: 'btn primary block', onclick: () => sheet.close() }, icon('check'), 'Done')));
}
