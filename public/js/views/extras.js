// The to-do list, the "How I'm feeling" check-in, and where each macro came from.
import { h, icon, fmt, openSheet, toast, niceDay } from '../ui.js';
import * as store from '../store.js';
import { scale, dayKey } from '../shared/nutrition.js';
import { quality } from '../shared/quality.js';

export const todosFor = (date) => store.all().filter((r) => r.kind === 'todo' && !r.deleted && r.date === date).sort((a, b) => a.ts - b.ts);

export function todoSection(date) {
  const input = h('input', { type: 'text', placeholder: 'Add a to-do', 'aria-label': 'New to-do', enterkeyhint: 'done', class: 'grow' });
  const add = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    input.blur();
    store.save({ id: store.uid('t'), kind: 'todo', date, ts: Date.now(), text: text.slice(0, 200), done: false });
  };
  return [
    h('h2', {}, 'To-do'),
    h('div', { class: 'card todos keep' },
      todosFor(date).map((t) => h('div', { class: 'todo' },
        h('label', { class: 'tappable' },
          h('input', { type: 'checkbox', checked: t.done, onchange: (e) => store.save({ ...t, done: e.target.checked }) }),
          h('span', {}, t.text)),
        h('button', { class: 'icon-btn', 'aria-label': `Delete ${t.text}`, onclick: () => { store.remove(t.id); toast('To-do deleted', { action: 'Undo', onAction: () => store.restore(t.id) }); } }, icon('close')))),
      h('form', { class: 'flex', onsubmit: add }, input, h('button', { class: 'icon-btn filled', 'aria-label': 'Add to-do' }, icon('plus')))),
  ];
}

const QUESTIONS = {
  meal: [
    ['hunger', 'Right now, after that food, are you hungry?', ['Still hungry', 'Satisfied', 'Too full']],
    ['energy', 'Energy since eating it?', ['Low', 'Normal', 'High']],
    ['stomach', 'Stomach?', ['Fine', 'Bloated', 'Upset']],
  ],
  day: [
    ['hunger', 'Over the whole day, how hungry have you been?', ['Hungry most of the day', 'Now and then', 'Hardly at all']],
    ['energy', 'Energy today?', ['Low', 'Normal', 'High']],
    ['mood', 'Mood today?', ['Bad', 'Okay', 'Good']],
  ],
};

/** Tap answers. The first question pins down what they're about: one meal, or the whole day. */
export function openFeel() {
  const date = dayKey();
  const meals = store.day(date).meals.slice().reverse();
  let about = null; // a meal, or 'day'
  let answers = {}, other = false;
  const note = h('textarea', { rows: '3', placeholder: 'Anything else', 'aria-label': 'Note' });
  const body = h('div', { class: 'stack' });
  const option = (label, pressed, onclick) => h('button', { type: 'button', class: 'choice', 'aria-pressed': String(pressed), onclick }, label);
  const draw = () => {
    const scope = about === 'day' ? 'day' : 'meal';
    const pick = (next) => () => { about = next; answers = {}; draw(); };
    body.replaceChildren(...[
      h('b', { class: 'ask' }, 'What is this about?'),
      h('div', { class: 'choices' },
        meals.slice(0, 4).map((m) => option(m.name, about?.id === m.id, pick(m))),
        option('My whole day', about === 'day', pick('day'))),
      ...(about ? QUESTIONS[scope].flatMap(([key, question, options]) => [
        h('b', { class: 'ask' }, question),
        h('div', { class: 'chips' }, options.map((value) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(answers[key] === value), onclick: () => {
          if (answers[key] === value) delete answers[key];
          else answers[key] = value;
          draw();
        } }, value))),
      ]) : []),
      about && h('button', { type: 'button', class: 'chip', 'aria-pressed': String(other), onclick: () => { other = !other; draw(); if (other) note.focus(); } }, 'Other'),
      about && other && note,
      about && h('button', { type: 'button', class: 'btn primary block', onclick: save }, icon('check'), 'Save'),
    ].filter(Boolean));
  };
  const save = () => {
    const text = other ? note.value.trim() : '';
    if (!Object.keys(answers).length && !text) return toast('Tap an answer first.');
    const meal = about === 'day' ? null : about;
    store.save({
      id: store.uid('f'), kind: 'feel', date, ts: Date.now(), scope: meal ? 'meal' : 'day', answers, note: text,
      ...(meal ? { mealId: meal.id, mealName: meal.name, minutesAfter: Math.max(0, Math.round((Date.now() - meal.ts) / 60e3)) } : {}),
    });
    sheet.close();
    toast('Saved. Ask in Chat to look back on it.');
  };
  draw();
  const sheet = openSheet('How I’m feeling', body);
}

const NAMES = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', sugar: 'Sugar', fat: 'Fat' };

/** Which foods a day's number came from, each colored by how good a source it is. */
export function openBreakdown(date, key) {
  const foods = new Map();
  for (const meal of store.day(date).meals) {
    for (const item of meal.items) {
      const name = item.name;
      const seen = foods.get(name) || { name, per100: item.per100, amount: 0 };
      seen.amount += scale(item.per100, item.grams)[key];
      foods.set(name, seen);
    }
  }
  const rows = [...foods.values()].filter((f) => f.amount >= 0.5).sort((a, b) => b.amount - a.amount);
  const total = rows.reduce((n, f) => n + f.amount, 0);
  const unit = key === 'kcal' ? '' : ' g';
  openSheet(`${NAMES[key]}${date === dayKey() ? ' today' : `, ${niceDay(date)}`}`, h('div', { class: 'stack' },
    rows.length
      ? h('div', {}, h('b', {}, `Your biggest source of ${NAMES[key].toLowerCase()} was ${rows[0].name} (${fmt((rows[0].amount / total) * 100)}%).`))
      : h('div', { class: 'card empty' }, `No ${NAMES[key].toLowerCase()} logged.`),
    rows.map((f) => {
      const q = quality(f.name, f.per100);
      return h('div', { class: 'card source', style: `--q:${q.color}` },
        h('div', { class: 'flex between' }, h('b', { class: 'grow' }, f.name), h('b', { class: 'num' }, `${fmt(f.amount)}${unit}`)),
        h('div', { class: 'bar' }, h('i', { style: `--c:${q.color};transform:scaleX(${f.amount / total})` })),
        h('div', { class: 'small' }, h('b', { style: `color:${q.color}` }, q.word), h('span', { class: 'muted' }, ` · ${fmt((f.amount / total) * 100)}%${q.why ? ` · ${q.why}` : ''}`)));
    }),
    rows.length > 0 && h('div', { class: 'small muted' }, 'Green to red is how good a food it is overall, judged from its protein, fiber, sugar, salt and fat.')));
}

