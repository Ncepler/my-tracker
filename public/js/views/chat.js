import { h, icon, fmt, niceDay, toast, segmented, openSheet } from '../ui.js';
import * as store from '../store.js';
import { chat } from '../api.js';
import { dayKey } from '../shared/nutrition.js';
import { itemList, MEALS } from '../editor.js';
import { iconFor } from '../shared/foodicons.js';
import { micButton, join } from '../voice.js';
import { saveSleep, addWater, waterText } from '../habits.js';
import { openBuilder, closeBuilder } from '../meal.js';

export const MAX_PHOTOS = 5;
let turns = [];
try { turns = JSON.parse(localStorage.getItem('morsel.chat')) || []; } catch { /* start fresh */ }
let attached = [];
let weight = '';
let weightUnit = null;
let text = '';
let busy = false;
let status = '';
let paint = () => {};
let logDay = null; // set when the + menu was opened on an earlier day
export const setLogDay = (date) => (logDay = date === dayKey() ? null : date);
const dayNote = () => (logDay ? `\nThis was on ${logDay}.` : '');

const keep = () => localStorage.setItem('morsel.chat', JSON.stringify(turns.slice(-60)));
/** Empties the conversation only. Returns a way to bring it back. */
function clearChat() {
  const before = turns;
  turns = [];
  keep();
  return () => {
    turns = before;
    keep();
  };
}

/** Clears, after asking if any draft hasn't been logged. */
export function askClear(after = () => {}) {
  if (busy) return toast('Still working on the last one.');
  const clear = () => {
    const undo = clearChat();
    after();
    toast('Chat cleared. Your logs are kept.', { action: 'Undo', onAction: () => { undo(); after(); }, ms: 8000 });
  };
  const waiting = turns.flatMap((t) => t.cards || []).filter((c) => c.state === 'draft');
  if (!waiting.length) return clear();
  const sheet = openSheet('Not logged yet', h('div', { class: 'stack' },
    h('div', {}, `${waiting.length === 1 ? 'This is' : 'These are'} still waiting for “Log it”: ${waiting.map((c) => c.name || c.type).join(', ')}.`),
    h('button', { class: 'btn primary block', onclick: () => sheet.close() }, 'Keep the chat'),
    h('button', { class: 'btn danger block', onclick: () => { sheet.close(); clear(); } }, 'Clear anyway')));
}

/** Photos the chat or the meal builder could still need. */
export function photosInUse() {
  let draft = [];
  try { draft = JSON.parse(localStorage.getItem('morsel.mealDraft')) || []; } catch { /* none */ }
  const stored = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const waiting = (stored('morsel.later') || []).flatMap((e) => e.photos);
  const cooking = (stored('morsel.cooking')?.items || []).flatMap((i) => i.photos);
  return [...turns.filter((t) => t.photos?.length).slice(-2).flatMap((t) => t.photos), ...draft.flatMap((i) => i.photos || []), ...waiting, ...cooking, ...attached];
}

export async function attach(files) {
  try {
    if (files.length > MAX_PHOTOS - attached.length) toast(`Up to ${MAX_PHOTOS} photos at a time.`);
    for (const file of files.slice(0, MAX_PHOTOS - attached.length)) {
      attached.push(await store.preparePhoto(file));
      paint();
    }
  } catch {
    toast("Couldn't open that photo.");
  }
  paint();
}

function findCard(id) {
  for (const t of turns) for (const c of t.cards || []) if (c.id === id) return c;
}

function logCard(card) {
  if (card.type === 'sleep') {
    saveSleep(card);
  } else if (card.type === 'water') {
    addWater(card.date, card.ml);
  } else if (card.type === 'exercise') {
    const saved = store.save({ id: card.recordId || store.uid('e'), kind: 'exercise', date: card.date, ts: Date.now(), exercise: card.exercise, name: card.name, minutes: card.minutes, distanceKm: card.distanceKm, intensity: card.intensity, kcal: card.kcal });
    card.recordId = saved.id;
  } else {
    const old = card.recordId && store.get(card.recordId);
    const saved = store.save({ id: card.recordId || store.uid('m'), kind: 'meal', date: card.date, ts: old?.ts || card.eatenAt || Date.now(), name: card.name, icon: iconFor(card), mealType: card.mealType, items: structuredClone(card.items), via: 'chat' });
    card.recordId = saved.id;
  }
  card.state = 'logged';
  keep();
  paint();
}

function draftView(card) {
  if (card.state === 'replaced') return h('div', { class: 'card draft replaced small' }, `${card.name}: updated below`);
  const logged = card.state === 'logged';
  const when = card.date === dayKey() ? '' : ` · ${niceDay(card.date)}`;
  const action = h('button', { class: `btn block${logged ? '' : ' primary'}`, disabled: logged, onclick: () => logCard(card) },
    logged ? 'Logged ✓' : card.recordId ? 'Update log' : 'Log it');
  if (card.type === 'sleep' || card.type === 'water') {
    const title = card.type === 'sleep' ? `${card.hours} h of sleep` : `${waterText(card.ml)} of water`;
    return h('div', { class: 'card draft stack' }, h('div', {}, h('b', {}, title), h('div', { class: 'small muted' }, `${card.type === 'sleep' ? 'Sleep' : 'Water'}${when}`)), action);
  }
  if (card.type === 'exercise') {
    return h('div', { class: 'card draft stack' },
      h('div', { class: 'flex between' }, h('div', {}, h('b', {}, card.name), h('div', { class: 'small muted' }, `Exercise${when}`)), h('b', { class: 'num' }, `−${fmt(card.kcal)} kcal`)),
      action);
  }
  // Changing an amount after logging turns the button back into "Update log".
  const { totals, list } = itemList(card.items, { onChange: () => {
    if (card.state === 'logged') {
      card.state = 'draft';
      action.disabled = false;
      action.textContent = 'Update log';
      action.classList.add('primary');
    }
    keep();
  } });
  const type = segmented(MEALS, card.mealType, (v) => {
    card.mealType = v;
    if (card.state === 'logged') logCard(card);
    else keep();
  }, 'Which meal');
  return h('div', { class: 'card draft stack' },
    h('div', {}, h('b', {}, card.name), h('div', { class: 'small muted' }, `Tap a food to change it${when}`)),
    list, totals, type, action);
}

const ROOM = 3_600_000;
/** The stored photos, shrunk to fit rather than dropped. */
export async function fitPhotos(ids, room = ROOM) {
  let full = (await Promise.all(ids.map(async (id) => (await store.getPhoto(id))?.full))).filter(Boolean);
  const size = () => full.reduce((n, data) => n + data.length, 0);
  for (const [max, quality] of [[1200, 0.7], [1024, 0.65], [800, 0.6], [640, 0.55]]) {
    if (size() <= room) break;
    full = await Promise.all(full.map((data) => store.shrink(data, max, quality)));
  }
  return full;
}

/** What the server needs to know about the conversation so far. */
async function history() {
  const recent = turns.filter((t) => !t.error || t.cards?.length).slice(-16);
  // Newest photos first, within what one request can carry (Vercel stops at 4.5 MB).
  const images = new Map();
  let room = ROOM;
  for (const t of recent.filter((t) => t.photos?.length).slice(-2).reverse()) {
    const full = await fitPhotos(t.photos, room);
    const size = full.reduce((n, data) => n + data.length, 0);
    if (size > room && images.size) break;
    room -= size;
    images.set(t, full);
  }
  return recent.map((t) => ({
    role: t.role,
    text: t.text,
    cards: t.cards?.map((c) => ({ ...c, items: c.items?.map(({ name, grams, foodId, per100, servingGrams }) => ({ name, grams, foodId, servingGrams, per100: foodId ? undefined : per100 })) })),
    photos: images.get(t) || t.photos?.map(() => 'earlier'),
    groups: images.has(t) ? t.groups : undefined,
  }));
}

async function ask() {
  if (busy) return;
  busy = true;
  status = 'Looking';
  const reply = { role: 'assistant', text: '', cards: [] };
  const photoId = turns.at(-1)?.photos?.[0];
  const takenAt = turns.at(-1)?.takenAt;
  turns.push(reply);
  paint(true);
  try {
    const body = {
      history: await history(),
      now: new Date().toString(),
      date: dayKey(),
      pending: [...new Map([...store.pending(), store.settings()].map((r) => [r.id, r])).values()],
    };
    await chat(body, (event) => {
      if (event.type === 'status') status = event.text;
      else if (event.type === 'text') { reply.text += event.delta; status = ''; }
      else if (event.type === 'card') {
        const card = { ...event.card, state: 'draft' };
        const old = card.replaces && findCard(card.replaces);
        if (old) {
          card.recordId = old.recordId;
          card.photoId = old.photoId;
          old.state = 'replaced';
        }
        card.photoId ||= photoId;
        card.eatenAt = old?.eatenAt || takenAt;
        reply.cards.push(card);
      } else if (event.type === 'error') reply.error = event.message;
      paint(true);
    });
  } catch (err) {
    reply.error = err.message;
  }
  busy = false;
  status = '';
  keep();
  paint(true);
}

function ready() {
  if (busy) return toast('Still working on the last one.');
  return true;
}

/** A meal from the builder: photos stay grouped by the item they belong to. */
export function sendMeal(items) {
  if (!ready()) return false;
  const groups = items.map((item, n) => ({
    label: `Item ${n + 1}${item.name.trim() ? `: ${item.name.trim()}` : ''}${item.weight.trim() ? ` (kitchen scale: ${item.weight.trim()}${/^[\d.]+$/.test(item.weight.trim()) ? ` ${store.settings().foodUnit || 'g'}` : ''})` : ''}`,
    count: item.photos.length,
  }));
  turns.push({ role: 'user', text: `Log this meal.\n${groups.map((g) => g.label).join('\n')}${dayNote()}`, photos: items.flatMap((i) => i.photos), groups });
  logDay = null;
  keep();
  ask();
  return true;
}

/** From the "Eating" sheet. Dated when the photos were taken, even if uploaded later. */
export function sendEating(entry) {
  if (!ready()) return false;
  const at = new Date(entry.ts).toTimeString().slice(0, 5);
  const weight = entry.weight.trim();
  const scaleNote = weight ? `\nKitchen scale shows ${weight}${/^[\d.]+$/.test(weight) ? ` ${store.settings().foodUnit || 'g'}` : ''}.` : '';
  turns.push({ role: 'user', text: `${entry.note.trim() || 'Log this.'}${scaleNote}\nThis was ${entry.mealType}, eaten on ${entry.date}${entry.date === dayKey(new Date(entry.ts)) ? ` around ${at}` : ''}.`, photos: entry.photos, takenAt: entry.ts });
  logDay = null;
  keep();
  ask();
  return true;
}

function send() {
  if (busy || (!text.trim() && !attached.length) || !ready()) return;
  const scaleNote = Number(weight) > 0 ? `\nKitchen scale shows ${weight} ${weightUnit}.` : '';
  turns.push({ role: 'user', text: (text.trim() || 'Log this.') + scaleNote + dayNote(), photos: attached });
  logDay = null;
  text = '';
  weight = '';
  attached = [];
  keep();
  ask();
}

function retry() {
  turns.pop();
  ask();
}

export function render(view) {
  weightUnit ||= store.settings().foodUnit || 'g';
  const log = h('div', { class: 'chat' });
  const tray = h('div');
  const input = h('textarea', { rows: '1', placeholder: 'Add a note', value: text, enterkeyhint: 'send', 'aria-label': 'Message',
    oninput: (e) => { text = e.target.value; sendButton.disabled = busy || (!text.trim() && !attached.length); },
    onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); input.value = text; } } });
  const sendButton = h('button', { class: 'icon-btn', style: 'background:var(--accent);color:var(--accent-ink)', 'aria-label': 'Send', onclick: () => { send(); input.value = text; } }, icon('send'));
  const picker = (name, label, capture) => h('label', { class: 'icon-btn filled tappable', 'aria-label': label }, icon(name),
    h('input', { type: 'file', accept: 'image/*', capture: capture && 'environment', multiple: !capture, class: 'sr', onchange: async (e) => { const files = [...e.target.files]; e.target.value = ''; await attach(files); } }));
  const composer = h('div', { class: 'composer' }, tray,
    h('div', { class: 'flex' }, picker('camera', 'Take photo', true), picker('image', 'Choose photo', false),
      micButton((said) => {
        text = join(text, said);
        input.value = text;
        sendButton.disabled = busy;
      }),
      h('div', { class: 'grow' }, input), sendButton));

  const drawTray = () => {
    const chip = logDay && h('button', { class: 'chip logging', 'aria-label': 'Log to today instead', onclick: () => { logDay = null; paint(); } }, `Logging to ${niceDay(logDay)} ×`);
    if (!attached.length) return tray.replaceChildren(...(chip ? [chip] : []));
    const grams = h('input', { type: 'number', inputmode: 'decimal', step: 'any', placeholder: 'On a scale?', value: weight, 'aria-label': 'Scale weight', oninput: (e) => (weight = e.target.value), style: 'width:130px;min-height:44px' });
    const unit = h('button', { class: 'chip', 'aria-label': 'Switch weight unit', onclick: () => { weightUnit = weightUnit === 'g' ? 'oz' : 'g'; unit.textContent = weightUnit; } }, weightUnit);
    tray.replaceChildren(...(chip ? [chip] : []), h('div', { class: 'attached' },
      attached.map((id) => {
        const img = h('img', { alt: 'Attached photo' });
        store.getPhoto(id).then((p) => (img.src = p?.thumb || ''));
        return h('div', { class: 'ph' }, img, h('button', { 'aria-label': 'Remove photo', onclick: () => { attached = attached.filter((x) => x !== id); paint(); } }, '×'));
      }),
      attached.length < MAX_PHOTOS && h('label', { class: 'chip tappable', style: 'display:inline-flex;align-items:center' }, '+ angle',
        h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'sr', onchange: async (e) => { const files = [...e.target.files]; e.target.value = ''; await attach(files); } })),
      grams, unit));
  };

  const drawLog = () => {
    const nodes = [];
    turns.forEach((turn, i) => {
      if (turn.role === 'user') {
        if (turn.photos?.length) nodes.push(h('div', { class: 'shots' }, turn.photos.map((id) => {
          const img = h('img', { alt: 'Your food photo' });
          store.getPhoto(id).then((p) => (p ? (img.src = p.thumb) : img.remove()));
          return img;
        })));
        nodes.push(h('div', { class: 'bubble user' }, turn.text));
        return;
      }
      for (const card of turn.cards || []) nodes.push(draftView(card));
      if (turn.text) nodes.push(h('div', { class: 'bubble bot' }, turn.text));
      if (turn.error) nodes.push(h('div', { class: 'bubble bot error' }, turn.error, i === turns.length - 1 && !turn.cards?.length && h('div', {}, h('button', { class: 'btn small-btn', style: 'margin-top:8px', onclick: retry }, 'Try again'))));
    });
    if (busy && status) nodes.push(h('div', { class: 'thinking', role: 'status' }, h('span', { class: 'spin' }), status));
    if (!turns.length) nodes.push(h('div', { class: 'card empty' }, h('b', { style: 'color:var(--ink)' }, 'Send a photo of your plate.'), h('br'), 'Or tap the mic or type what you had. Add anything the camera can\'t see, like "plus a spoonful of peanut butter". "Ran 2 miles" works too.'));
    log.replaceChildren(...nodes);
  };

  paint = (scroll) => {
    if (!log.isConnected) return;
    drawLog();
    drawTray();
    sendButton.disabled = busy || (!text.trim() && !attached.length);
    if (scroll || attached.length) window.scrollTo({ top: document.body.scrollHeight });
  };
  view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Chat'),
    h('div', { class: 'flex' }, h('button', { class: 'btn small-btn', onclick: () => openBuilder() }, 'Meal builder'),
      turns.length > 0 && h('button', { class: 'btn small-btn', onclick: () => askClear(() => location.hash === '#chat' && render(view)) }, 'Clear'))), log, composer);
  paint(true);
}
