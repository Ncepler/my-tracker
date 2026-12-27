// Meal builder: one card per item, any number of photos on each, swipe between cards.
import { h, icon, toast, segmented } from './ui.js';
import * as store from './store.js';
import { sendMeal } from './views/chat.js';
import { micButton, join, stopVoice } from './voice.js';
import { MEALS, pickedMeal, chooseMeal } from './editor.js';

const PER_ITEM = 8;
const PER_MEAL = 20;
const blank = () => ({ name: '', weight: '', photos: [] });
const used = (item) => item.photos.length || item.name.trim();

let items = [blank()];
let index = 0;
let root = null;
let back = null; // where Close returns to
try {
  const saved = JSON.parse(localStorage.getItem('morsel.mealDraft'));
  if (saved?.length) items = saved;
} catch { /* start fresh */ }
const keep = () => localStorage.setItem('morsel.mealDraft', JSON.stringify(items));
const count = () => items.reduce((n, i) => n + i.photos.length, 0);

async function addPhotos(item, files) {
  const room = Math.min(PER_ITEM - item.photos.length, PER_MEAL - count());
  if (files.length > room) toast(`Up to ${PER_ITEM} photos an item, ${PER_MEAL} a meal.`);
  try {
    for (const file of files.slice(0, Math.max(0, room))) {
      item.photos.push(await store.preparePhoto(file));
      keep();
      draw();
    }
  } catch {
    toast("Couldn't open that photo.");
  }
}

const photo = (id, props = {}) => {
  const img = h('img', { alt: '', draggable: 'false', ...props });
  store.getPhoto(id).then((p) => (img.src = p?.thumb || ''));
  return img;
};

const picker = (item, label, iconName, capture, cls) => h('label', { class: `btn ${cls || ''}` }, icon(iconName), label,
  h('input', { type: 'file', accept: 'image/*', capture: capture && 'environment', multiple: !capture, class: 'sr',
    onchange: async (e) => { const files = [...e.target.files]; e.target.value = ''; await addPhotos(item, files); } }));

let open = false; // is one item's page showing?

/** What's in it, typed or spoken. */
function noteField(item) {
  const note = h('textarea', { rows: '3', placeholder: 'Describe it or list ingredients (optional)', 'aria-label': 'Name or note', value: item.name, oninput: (e) => { item.name = e.target.value; keep(); } });
  const mic = micButton((said) => {
    item.name = join(item.name, said);
    keep();
    const shown = root?.querySelector('textarea[aria-label="Name or note"]');
    if (shown) shown.value = item.name;
  });
  return h('div', { class: 'flex', style: 'align-items:flex-start' }, h('div', { class: 'grow' }, note), mic);
}

/** The page for one item. The check at the bottom returns to the meal. */
function itemPage(item) {
  return h('div', { class: 'builder-page' },
    h('div', { class: 'builder-head' },
      h('span', { style: 'width:44px' }), h('h3', {}, `Food ${index + 1}`), h('span', { style: 'width:44px' })),
    h('div', { class: 'builder-scroll stack' },
      h('div', { class: 'small muted' }, 'Add the food from a few angles. Ingredient lists, nutrition labels and scale readouts count too.'),
      h('div', { class: 'photo-grid' }, item.photos.map((id, n) => h('div', { class: 'ph' }, photo(id),
        h('button', { 'aria-label': `Remove photo ${n + 1}`, onclick: () => { item.photos.splice(n, 1); keep(); draw(); } }, '×')))),
      h('div', { class: 'two' }, picker(item, 'Take photo', 'camera', true, 'primary'), picker(item, 'Upload', 'image', false)),
      noteField(item),
      h('input', { type: 'text', inputmode: 'text', placeholder: 'Scale weight, like 170 g (optional)', value: item.weight, 'aria-label': 'Scale weight', autocapitalize: 'none', oninput: (e) => { item.weight = e.target.value; keep(); } })),
    h('div', { class: 'builder-foot' }, h('button', { class: 'btn primary block', onclick: () => { stopVoice(); open = false; draw(); } }, icon('check'), 'Done with this food')));
}

function go(by, card) {
  const to = index + by;
  const canMove = to >= 0 && (to < items.length || (by > 0 && used(items[index])));
  if (!canMove) {
    card.style.transform = '';
    if (by > 0) toast('Add a photo or a name to this item first.');
    return;
  }
  card.style.transform = `translateX(${by * 110}%) rotate(${by * 6}deg)`;
  card.style.opacity = '0';
  setTimeout(() => {
    if (to === items.length) items.push(blank());
    index = to;
    keep();
    draw(by);
  }, 180);
}

function deck(from) {
  const item = items[index];
  const card = h('div', { class: `item-card${from ? (from > 0 ? ' from-left' : ' from-right') : ''}`, role: 'button', tabindex: '0', 'aria-label': `Open item ${index + 1}` },
    h('div', { class: 'small muted', style: 'font-weight:700' }, `Food ${index + 1} of ${items.length}`),
    h('b', { class: 'clamp', style: 'font-size:22px' }, item.name || (item.photos.length ? `${item.photos.length} photo${item.photos.length > 1 ? 's' : ''}` : 'Nothing added yet')),
    item.photos.length
      ? h('div', { class: `mosaic n${Math.min(item.photos.length, 4)}` }, item.photos.slice(0, 4).map((id) => photo(id)))
      : h('div', { class: 'card-empty muted' }, icon('camera'), 'Tap to add photos or describe it'),
    h('div', { class: 'small muted' }, item.weight ? `Scale: ${item.weight}` : 'Tap to edit'));

  let drag = null, moved = false;
  card.addEventListener('pointerdown', (e) => {
    if (drag) return;
    drag = { id: e.pointerId, x: e.clientX, t: performance.now(), dx: 0 };
    moved = false;
  });
  card.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.dx = e.clientX - drag.x;
    if (!moved && Math.abs(drag.dx) < 8) return;
    if (!moved) card.setPointerCapture(e.pointerId);
    moved = true;
    card.style.transition = 'none';
    card.style.transform = `translateX(${drag.dx}px) rotate(${drag.dx / 30}deg)`;
  });
  const end = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { dx, t } = drag;
    drag = null;
    card.style.transition = '';
    const flick = Math.abs(dx) > 30 && Math.abs(dx) / (performance.now() - t) > 0.11;
    if (e.type !== 'pointercancel' && moved && (Math.abs(dx) > 90 || flick)) go(Math.sign(dx), card);
    else card.style.transform = '';
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
  const openItem = () => { open = true; draw(); };
  card.addEventListener('click', () => !moved && openItem());
  card.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openItem()));

  const filled = items.filter(used).length;
  return h('div', { class: 'builder-page' },
    h('div', { class: 'builder-head' },
      h('button', { class: 'btn small-btn', onclick: () => { const to = back; closeBuilder(); to?.(); } }, 'Close'),
      h('h3', {}, 'Your meal'),
      h('button', { class: 'btn small-btn', disabled: !filled && items.length === 1, onclick: () => {
        const before = items;
        reset();
        draw();
        toast('Meal cleared', { action: 'Undo', onAction: () => { items = before; keep(); draw(); } });
      } }, 'Reset')),
    h('div', { class: 'deck' }, card),
    h('div', { class: 'builder-foot stack' },
      items.length > 1 && h('div', { class: 'flex between' },
        h('button', { class: 'icon-btn filled', 'aria-label': 'Previous item', disabled: index === 0, onclick: () => go(-1, card) }, icon('left')),
        h('div', { class: 'dots' }, items.map((_, n) => h('i', { class: n === index ? 'on' : '' }))),
        h('button', { class: 'icon-btn filled', 'aria-label': 'Next item', disabled: index === items.length - 1, onclick: () => go(1, card) }, icon('right'))),
      h('button', { class: 'btn block', disabled: !used(items.at(-1)), onclick: () => { items.push(blank()); index = items.length - 1; open = true; keep(); draw(); } }, icon('plus'), 'Add another food'),
      segmented(MEALS, pickedMeal(), chooseMeal, 'Meal'),
      items.length > 1 && h('button', { class: 'btn small-btn danger block', onclick: () => { items.splice(index, 1); index = Math.min(index, items.length - 1); keep(); draw(); } }, 'Remove this food'),
      h('button', { class: 'btn primary block', disabled: !filled, onclick: () => {
        if (sendMeal(items.filter(used))) {
          reset();
          closeBuilder();
          location.hash = '#chat';
        }
      } }, filled > 1 ? `Analyze ${filled} foods` : 'Analyze meal')));
}

function draw(from) {
  if (!root) return;
  const scroll = root.querySelector('.builder-scroll')?.scrollTop;
  root.replaceChildren(open ? itemPage(items[index]) : deck(from));
  if (scroll) root.querySelector('.builder-scroll').scrollTop = scroll;
}

function reset() {
  items = [blank()];
  index = 0;
  open = false;
  keep();
}

export function closeBuilder() {
  if (root) stopVoice();
  root?.remove();
  root = null;
  document.documentElement.classList.remove('locked-scroll');
  document.getElementById('view').inert = false;
  document.getElementById('tabs').inert = false;
}

/** Opens the builder. Photos passed in go straight onto an item. */
export async function openBuilder(files = [], { from } = {}) {
  back = from || null;
  index = Math.min(index, items.length - 1);
  open = false;
  if (!root) {
    root = h('div', { class: 'builder', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Meal builder' });
    document.body.append(root);
    document.documentElement.classList.add('locked-scroll');
    document.getElementById('view').inert = true;
    document.getElementById('tabs').inert = true;
  }
  if (files.length) {
    // New photos from the + menu start a new item if the last one is already filled.
    if (used(items[items.length - 1])) items.push(blank());
    index = items.length - 1;
    open = true;
    draw();
    await addPhotos(items[index], files);
  } else draw();
}
