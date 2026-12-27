// Sets and reps inside a lifting session, with what you did last time.
import { h, icon } from './ui.js';
import * as store from './store.js';

const COMMON = ['Bench press', 'Incline bench press', 'Dumbbell press', 'Overhead press', 'Squat', 'Deadlift', 'Romanian deadlift', 'Leg press', 'Leg extension', 'Leg curl', 'Calf raise', 'Pull-up', 'Chin-up', 'Lat pulldown', 'Barbell row', 'Cable row', 'Bicep curl', 'Hammer curl', 'Tricep pushdown', 'Skull crusher', 'Lateral raise', 'Rear delt fly', 'Chest fly', 'Dip', 'Hip thrust', 'Lunge', 'Plank', 'Crunch'];

/** The last time this lift was logged, as "135×8, 135×6". */
function lastTime(name, skipId) {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return '';
  const past = store.all().filter((r) => r.kind === 'exercise' && !r.deleted && r.id !== skipId && r.moves).sort((a, b) => b.ts - a.ts);
  for (const r of past) {
    const move = r.moves.find((m) => m.name.toLowerCase() === wanted);
    if (move) return move.sets.map((s) => (s.weight ? `${s.weight}×${s.reps}` : `${s.reps} reps`)).join(', ');
  }
  return '';
}

export function openLifts(draft, onChange) {
  const moves = structuredClone(draft.moves || []);
  const node = h('div', { class: 'stack' });
  const unit = store.settings().units === 'imperial' ? 'lb' : 'kg';
  const known = [...new Set([...store.all().flatMap((r) => r.moves?.map((m) => m.name) || []), ...COMMON])];
  const field = (set, key, label) => h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: '0', value: set[key] ? String(set[key]) : '', placeholder: label, 'aria-label': label,
    oninput: (e) => { set[key] = Number(e.target.value) || 0; onChange(); } });
  const draw = () => {
    node.replaceChildren(
      h('datalist', { id: 'lift-names' }, known.map((name) => h('option', { value: name }))),
      ...moves.map((move, m) => {
        const before = h('div', { class: 'small muted num' });
        const show = () => { const text = lastTime(move.name, draft.id); before.textContent = text ? `Last time: ${text}` : ''; };
        show();
        return h('div', { class: 'card stack' },
          h('div', { class: 'flex' },
            h('input', { type: 'text', list: 'lift-names', value: move.name, placeholder: 'Which lift?', 'aria-label': 'Lift name', class: 'grow', oninput: (e) => { move.name = e.target.value; show(); } }),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Delete lift', onclick: () => { moves.splice(m, 1); draw(); onChange(); } }, icon('trash'))),
          before,
          move.sets.map((set, n) => h('div', { class: 'set-row lift' },
            h('b', {}, `Set ${n + 1}`), field(set, 'weight', unit), field(set, 'reps', 'reps'),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete set ${n + 1}`, onclick: () => { move.sets.splice(n, 1); draw(); onChange(); } }, icon('close')))),
          h('button', { type: 'button', class: 'btn small-btn block', onclick: () => { move.sets.push({ ...(move.sets.at(-1) || { weight: 0, reps: 0 }) }); draw(); onChange(); } }, 'Add set'));
      }),
      h('button', { type: 'button', class: 'btn block', onclick: () => { moves.push({ name: '', sets: [{ weight: 0, reps: 0 }] }); draw(); onChange(); } }, icon('plus'), 'Add a lift (sets and reps)'));
  };
  draw();
  const done = () => moves.map((m) => ({ name: m.name.trim(), sets: m.sets.filter((s) => s.reps > 0) })).filter((m) => m.name && m.sets.length);
  return { node, moves: done, count: () => moves.reduce((n, m) => n + m.sets.filter((s) => s.reps > 0).length, 0) };
}
