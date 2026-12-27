// "Eating": photos and a note, uploaded now or kept for later. Nothing counts until it's uploaded.
import { h, icon, openSheet, closeSheet, segmented, toast, niceDay } from './ui.js';
import * as store from './store.js';
import { dayKey } from './shared/nutrition.js';
import { MEALS, pickedMeal } from './editor.js';
import { micButton, join, stopVoice } from './voice.js';
import { sendEating } from './views/chat.js';

const KEY = 'morsel.later';
const MAX = 5;
export const waiting = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const redraw = () => window.dispatchEvent(new Event('morsel:sleep')); // redraws Today

function put(entry) {
  const list = waiting().filter((e) => e.id !== entry.id);
  if (entry.photos.length || entry.note.trim()) list.push(entry);
  localStorage.setItem(KEY, JSON.stringify(list.sort((a, b) => a.ts - b.ts)));
}
const drop = (id) => localStorage.setItem(KEY, JSON.stringify(waiting().filter((e) => e.id !== id)));

export const thumb = (id, props = {}) => {
  const img = h('img', { alt: '', ...props });
  store.getPhoto(id).then((p) => (img.src = p?.thumb || ''));
  return img;
};

/** New photos from the camera or library. */
export async function startEating(files) {
  const date = store.state.date;
  const entry = { id: store.uid('w'), date, ts: Date.now(), mealType: pickedMeal(), photos: [], note: '', weight: '' };
  closeSheet();
  await addPhotos(entry, files);
  if (entry.photos.length) openEating(entry.id);
}

async function addPhotos(entry, files) {
  if (files.length > MAX - entry.photos.length) toast(`Up to ${MAX} photos for one meal.`);
  try {
    for (const file of files.slice(0, MAX - entry.photos.length)) {
      entry.photos.push(await store.preparePhoto(file));
      put(entry); // kept at once, so closing the app loses nothing
    }
  } catch {
    toast("Couldn't open that photo.");
  }
}

export function openEating(id) {
  const entry = waiting().find((e) => e.id === id);
  if (!entry) return;
  let done = false;
  const body = h('div', { class: 'stack' });
  const picker = (label, iconName, capture) => h('label', { class: 'btn grow' }, icon(iconName), label,
    h('input', { type: 'file', accept: 'image/*', capture: capture && 'environment', multiple: !capture, class: 'sr', onchange: async (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      await addPhotos(entry, files);
      draw();
    } }));
  const draw = () => {
    const note = h('textarea', { rows: '3', 'aria-label': 'Note', placeholder: 'Notes (optional): what’s in it, how much…', oninput: (e) => { entry.note = e.target.value; put(entry); } }, entry.note);
    const mic = micButton((said) => { entry.note = join(entry.note, said); note.value = entry.note; put(entry); });
    body.replaceChildren(
      h('div', { class: 'photo-grid' }, entry.photos.map((photo, n) => h('div', { class: 'ph' }, thumb(photo),
        h('button', { 'aria-label': `Remove photo ${n + 1}`, onclick: () => { entry.photos.splice(n, 1); put(entry); draw(); } }, '×')))),
      h('div', { class: 'flex' }, picker('Another angle', 'camera', true), picker('Library', 'image', false)),
      h('div', { class: 'flex', style: 'align-items:flex-start' }, h('div', { class: 'grow' }, note), mic),
      h('input', { type: 'text', 'aria-label': 'Scale weight', placeholder: 'Scale weight, like 170 g (optional)', autocapitalize: 'none', value: entry.weight, oninput: (e) => { entry.weight = e.target.value; put(entry); } }),
      segmented(MEALS, entry.mealType, (v) => { entry.mealType = v; put(entry); }, 'Meal'),
      h('div', { class: 'flex' },
        h('button', { class: 'btn primary grow', onclick: () => {
          if (!entry.photos.length && !entry.note.trim()) return toast('Add a photo or a note first.');
          stopVoice();
          if (!sendEating(entry)) return;
          done = true;
          drop(entry.id);
          sheet.close();
          location.hash = '#chat';
          redraw();
        } }, 'Upload now'),
        h('button', { class: 'btn small-btn', onclick: () => sheet.close() }, 'Upload later')),
      h('button', { class: 'btn small-btn danger block', onclick: () => {
        done = true;
        drop(entry.id);
        sheet.close();
        redraw();
        toast('Removed', { action: 'Undo', onAction: () => { put(entry); redraw(); } });
      } }, 'Delete'));
  };
  draw();
  const when = entry.date === dayKey() ? '' : ` · ${niceDay(entry.date)}`;
  // However it's closed, it stays in the list until uploaded or deleted.
  const sheet = openSheet(`Eating${when}`, body, { onClose: () => {
    stopVoice();
    if (done) return;
    put(entry);
    if (entry.photos.length || entry.note.trim()) toast('Saved. Upload it from Today when you’re ready.');
    redraw();
  } });
}
