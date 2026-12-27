// Cooking: add ingredients as you go, ask questions, keep the recipe. Cooking is not eating:
// nothing is counted until you say how much of it you had.
import { h, icon, fmt, openSheet, closeSheet, segmented, toast } from '../ui.js';
import * as store from '../store.js';
import { chat } from '../api.js';
import { dayKey, scale, sum } from '../shared/nutrition.js';
import { iconFor } from '../shared/foodicons.js';
import { MEALS, itemList, pickedMeal, statsRow } from '../editor.js';
import { micButton, join, stopVoice } from '../voice.js';
import { thumb } from '../eating.js';
import { fitPhotos } from './chat.js';

const KEY = 'morsel.cooking';
const PER_ITEM = 6;
const TOTAL = 20;
const blankItem = () => ({ photos: [], note: '' });
const blank = () => ({ title: '', items: [blankItem()], asked: [], recipe: null, stale: false, servings: 1, recipeId: null });
const used = (i) => i.photos.length || i.note.trim();
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || blank(); } catch { return blank(); } };

let cook = load();
let root = null;
let busy = ''; // what Claude is doing right now
let question = '';

const keep = () => localStorage.setItem(KEY, JSON.stringify(cook));
export const isCooking = () => cook.items.some(used) || Boolean(cook.recipe);
export const recipes = () => store.all().filter((r) => r.kind === 'recipe' && !r.deleted).sort((a, b) => b.ts - a.ts);

export function openCooking() {
  closeSheet();
  if (!root) {
    root = h('div', { class: 'builder cooking', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Cooking' });
    document.body.append(root);
    document.documentElement.classList.add('locked-scroll');
    document.getElementById('view').inert = true;
    document.getElementById('tabs').inert = true;
  }
  draw();
}

export function closeCooking() {
  if (!root) return;
  stopVoice();
  keep();
  root.remove();
  root = null;
  document.documentElement.classList.remove('locked-scroll');
  document.getElementById('view').inert = false;
  document.getElementById('tabs').inert = false;
  window.dispatchEvent(new Event('morsel:sleep')); // redraws Today
}

const changed = () => { cook.stale = Boolean(cook.recipe); keep(); };

async function addPhotos(item, files) {
  const total = () => cook.items.reduce((n, i) => n + i.photos.length, 0);
  const room = Math.max(0, Math.min(PER_ITEM - item.photos.length, TOTAL - total()));
  if (files.length > room) toast(`Up to ${PER_ITEM} photos an ingredient, ${TOTAL} in all.`);
  try {
    for (const file of files.slice(0, room)) {
      item.photos.push(await store.preparePhoto(file));
      changed();
      draw();
    }
  } catch {
    toast("Couldn't open that photo.");
  }
}

/** Sends everything on the page to Claude with an instruction. */
async function send(text, turns = []) {
  const items = cook.items.filter(used);
  const groups = items.map((i, n) => ({ label: `ingredient ${n + 1}${i.note.trim() ? `: ${i.note.trim()}` : ''}`, count: i.photos.length }));
  const notes = items.map((i, n) => `${n + 1}. ${i.note.trim() || '(see photos)'}`).join('\n');
  const soFar = cook.recipe ? `\nRecipe worked out so far (whole batch): ${cook.recipe.items.map((i) => `${i.name} ${i.grams} g`).join(', ')}.` : '';
  const body = {
    history: [...turns, { role: 'user', text: `${text}\nDish: ${cook.title.trim() || 'not named yet'}\nIngredients added:\n${notes || 'none yet'}${soFar}`, photos: await fitPhotos(items.flatMap((i) => i.photos)), groups }],
    now: new Date().toString(),
    date: dayKey(),
    pending: [...new Map([...store.pending(), store.settings()].map((r) => [r.id, r])).values()],
  };
  const out = { text: '', card: null };
  await chat(body, (event) => {
    if (event.type === 'text') out.text += event.delta;
    else if (event.type === 'card' && event.card.type === 'meal') out.card = event.card;
    else if (event.type === 'error') throw new Error(event.message);
  });
  return out;
}

async function run(label, fn) {
  if (busy) return toast('Still working on the last one.');
  const mine = cook;
  busy = label;
  draw();
  try {
    await fn(mine);
  } catch (err) {
    toast(err.message, { ms: 7000 });
  }
  busy = '';
  if (cook === mine) keep();
  draw();
}

function analyze() {
  if (!cook.items.some(used)) return toast('Add an ingredient first: a photo or a note.');
  run('Working out the recipe', async (mine) => {
    const { card, text } = await send('Cooking: work out the recipe for the whole batch.');
    if (cook !== mine) return;
    if (!card) throw new Error(text || 'Couldn’t work it out. Add a note about what’s in the photos.');
    cook.recipe = { items: card.items, icon: card.icon };
    cook.stale = false;
    cook.title ||= card.name;
  });
}

function ask() {
  const asked = question.trim();
  if (!asked) return;
  run('Thinking', async (mine) => {
    const turns = cook.asked.slice(-4).flatMap((a) => [{ role: 'user', text: a.q }, { role: 'assistant', text: a.a }]);
    const { text } = await send(`Cooking: question: ${asked}`, turns);
    if (cook !== mine) return;
    cook.asked.push({ q: asked, a: text.trim() || 'No answer came back. Try asking again.' });
    question = '';
  });
}

const share = (items, part) => items.map((i) => ({ ...structuredClone(i), grams: Math.round(i.grams * part * 10) / 10 }));

/** "How much did you eat?" for a recipe, then log that much of it. */
export function eatRecipe(recipe, { onLogged, extra } = {}) {
  let ate = 1;
  let mealType = pickedMeal();
  const totals = h('div');
  const show = () => totals.replaceChildren(statsRow(sum(share(recipe.items, ate / recipe.servings).map((i) => scale(i.per100, i.grams)))));
  show();
  const sheet = openSheet(recipe.name, h('div', { class: 'stack' },
    h('label', { class: 'field' }, h('span', {}, `How many servings did you eat? It makes ${recipe.servings}.`),
      h('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: '1', oninput: (e) => { ate = Number(e.target.value) || 0; show(); } })),
    h('div', { class: 'card' }, totals),
    segmented(MEALS, mealType, (v) => (mealType = v), 'Meal'),
    h('button', { class: 'btn primary block', onclick: () => {
      if (!(ate > 0)) return toast('Enter how many servings.');
      const saved = store.save({ id: store.uid('m'), kind: 'meal', date: store.state.date, ts: Date.now(), name: recipe.name, icon: iconFor(recipe), mealType, items: share(recipe.items, ate / recipe.servings), via: 'recipe' });
      sheet.close();
      toast('Logged', { action: 'Undo', onAction: () => store.remove(saved.id) });
      onLogged?.();
    } }, 'Log it'),
    extra?.(() => sheet.close())));
}

const current = () => ({ name: cook.title.trim() || 'My recipe', icon: cook.recipe.icon, items: cook.recipe.items, servings: cook.servings });

function saveRecipe() {
  const saved = store.save({ id: cook.recipeId || store.uid('r'), kind: 'recipe', date: dayKey(), ts: Date.now(), ...structuredClone(current()), notes: cook.items.filter(used).map((i) => i.note.trim()).filter(Boolean), deleted: false });
  cook.recipeId = saved.id;
  keep();
  draw();
  toast('Recipe saved');
}

function startOver() {
  const before = cook;
  cook = blank();
  question = '';
  keep();
  draw();
  toast('Cleared', { action: 'Undo', ms: 7000, onAction: () => { cook = before; keep(); draw(); } });
}

function savedRecipes() {
  const list = recipes();
  if (!list.length) return null;
  return [h('h2', {}, 'My recipes'), list.map((r) => h('button', { class: 'row tappable', onclick: () => eatRecipe(r, {
    extra: (close) => h('div', { class: 'two' },
      h('button', { class: 'btn', onclick: () => {
        close();
        cook = { ...blank(), title: r.name, servings: r.servings, recipeId: r.id, recipe: { items: structuredClone(r.items), icon: r.icon }, items: (r.notes?.length ? r.notes : ['']).map((note) => ({ photos: [], note })) };
        keep();
        draw();
      } }, 'Cook it again'),
      h('button', { class: 'btn danger', onclick: () => { close(); store.remove(r.id); draw(); toast('Recipe deleted', { action: 'Undo', onAction: () => { store.restore(r.id); draw(); } }); } }, 'Delete recipe')),
  }) }, h('div', { class: 'grow' }, h('div', { class: 'title' }, r.name), h('div', { class: 'small muted num' }, `${fmt(sum(r.items.map((i) => scale(i.per100, i.grams))).kcal / r.servings)} kcal a serving · makes ${r.servings}`)), icon('right')))];
}

function ingredient(item, n) {
  const note = h('textarea', { rows: '2', 'aria-label': `Note for ingredient ${n + 1}`, placeholder: 'What is it, how much? (optional)', oninput: (e) => { item.note = e.target.value; changed(); } }, item.note);
  const mic = micButton((said) => { item.note = join(item.note, said); note.value = item.note; changed(); });
  const picker = (label, iconName, capture) => h('label', { class: 'btn small-btn grow' }, icon(iconName), label,
    h('input', { type: 'file', accept: 'image/*', capture: capture && 'environment', multiple: !capture, class: 'sr', onchange: async (e) => { const files = [...e.target.files]; e.target.value = ''; await addPhotos(item, files); } }));
  return h('section', { class: 'card stack' },
    h('div', { class: 'flex between' }, h('b', {}, `Ingredient ${n + 1}`),
      cook.items.length > 1 && h('button', { class: 'icon-btn', 'aria-label': `Remove ingredient ${n + 1}`, onclick: () => {
        cook.items.splice(n, 1);
        changed(); draw();
        toast('Removed', { action: 'Undo', onAction: () => { cook.items.splice(n, 0, item); changed(); draw(); } });
      } }, icon('trash'))),
    item.photos.length > 0 && h('div', { class: 'photo-grid' }, item.photos.map((id, p) => h('div', { class: 'ph' }, thumb(id),
      h('button', { 'aria-label': `Remove photo ${p + 1}`, onclick: () => { item.photos.splice(p, 1); changed(); draw(); } }, '×')))),
    h('div', { class: 'flex' }, picker('Take photo', 'camera', true), picker('Library', 'image', false)),
    h('div', { class: 'flex', style: 'align-items:flex-start' }, h('div', { class: 'grow' }, note), mic));
}

function recipeCard() {
  const per = h('div');
  const showPer = () => per.replaceChildren(statsRow(sum(share(cook.recipe.items, 1 / cook.servings).map((i) => scale(i.per100, i.grams)))));
  const { totals, list } = itemList(cook.recipe.items, { onChange: () => { keep(); showPer(); } });
  showPer();
  return h('div', { class: 'card stack' },
    h('b', {}, 'Whole batch'), list, totals,
    h('label', { class: 'field' }, h('span', {}, 'How many servings does it make?'),
      h('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: String(cook.servings), oninput: (e) => { const n = Number(e.target.value); if (n > 0) { cook.servings = n; keep(); showPer(); } } })),
    h('div', { class: 'small muted' }, 'One serving'), per,
    h('div', { class: 'two' },
      h('button', { class: 'btn', onclick: saveRecipe }, cook.recipeId ? 'Update recipe' : 'Save recipe'),
      h('button', { class: 'btn primary', onclick: () => eatRecipe(current()) }, 'I ate some')));
}

function draw() {
  if (!root) return;
  const at = root.querySelector('.builder-scroll')?.scrollTop || 0;
  const input = h('input', { type: 'text', 'aria-label': 'Ask about this dish', placeholder: 'How much olive oil should I add?', value: question, enterkeyhint: 'send', oninput: (e) => (question = e.target.value) });
  const mic = micButton((said) => { question = join(question, said); input.value = question; });
  const fresh = !isCooking();
  root.replaceChildren(h('div', { class: 'builder-page' },
    h('div', { class: 'builder-head' },
      h('button', { class: 'btn small-btn', onclick: closeCooking }, 'Close'),
      h('h3', {}, 'Cooking'),
      h('button', { class: 'btn small-btn', disabled: fresh && !cook.asked.length && !cook.title, onclick: startOver }, 'Start over')),
    h('div', { class: 'builder-scroll stack' },
      h('input', { type: 'text', 'aria-label': 'Dish name', placeholder: 'What are you making? (optional)', value: cook.title, oninput: (e) => { cook.title = e.target.value; keep(); } }),
      cook.items.map(ingredient),
      h('button', { class: 'btn block', onclick: () => { cook.items.push(blankItem()); keep(); draw(); root.querySelector('.builder-scroll section:last-of-type')?.scrollIntoView({ block: 'nearest' }); } }, icon('plus'), 'Add ingredient'),
      cook.recipe && recipeCard(),
      (!cook.recipe || cook.stale) && h('button', { class: 'btn primary block', disabled: Boolean(busy), onclick: analyze }, cook.recipe ? 'Update the numbers' : 'Count the calories'),
      h('h2', {}, 'Ask while you cook'),
      cook.asked.map((a) => [h('div', { class: 'bubble user' }, a.q), h('div', { class: 'bubble bot' }, a.a)]),
      h('form', { class: 'flex', onsubmit: (e) => { e.preventDefault(); ask(); } }, mic, h('div', { class: 'grow' }, input),
        h('button', { class: 'icon-btn filled', 'aria-label': 'Ask' }, icon('send'))),
      busy && h('div', { class: 'thinking', role: 'status' }, h('span', { class: 'spin' }), busy),
      fresh && savedRecipes())));
  root.querySelector('.builder-scroll').scrollTop = at;
}
