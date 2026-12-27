import { h, icon, closeSheet } from './ui.js';
import * as store from './store.js';
import { creds } from './api.js';
import { dayKey } from './shared/nutrition.js';
import { openAddMenu } from './add.js';
import { closeBuilder } from './meal.js';
import { stopVoice } from './voice.js';
import * as today from './views/today.js';
import * as calendar from './views/calendar.js';
import * as chat from './views/chat.js';
import * as settings from './views/settings.js';
import * as health from './views/health.js';

const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
const VIEWS = { today, calendar, health, chat, settings };
let locked = false;
const route = () => (VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'today');

function drawTabs() {
  const tab = (name, iconName, label) => h('button', { class: 'tab', 'aria-current': route() === name ? 'page' : null, onclick: () => {
    if (route() === name) window.scrollTo({ top: 0, behavior: 'smooth' });
    else location.hash = `#${name}`;
  } }, icon(iconName), label);
  tabs.replaceChildren(
    tab('today', 'home', 'Today'), tab('calendar', 'calendar', 'Calendar'),
    h('button', { class: 'tab plus', 'aria-label': 'Add', onclick: openAddMenu }, h('span', {}, icon('plus'))),
    tab('health', 'heart', 'Health'), tab('chat', 'chat', 'Chat'));
}

function draw() {
  if (locked) return;
  drawTabs();
  VIEWS[route()].render(view, draw);
}

function lock(message) {
  locked = true;
  closeSheet();
  tabs.hidden = true;
  const input = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Passcode', 'aria-label': 'Passcode' });
  view.replaceChildren(h('form', { class: 'stack', style: 'padding-top:18dvh', onsubmit: (e) => {
    e.preventDefault();
    creds.passcode = input.value.trim();
    start();
  } }, h('h1', {}, 'Morsel'), h('p', { class: 'muted' }, message || 'Enter the passcode you set in Vercel.'), input, h('button', { class: 'btn primary block' }, 'Unlock')));
}

async function start() {
  try {
    await store.loadConfig();
  } catch (err) {
    if (err.status === 401) return lock(creds.passcode ? 'Wrong passcode. Try again.' : null);
    if (err.status === 503) return lock(err.message);
    // Offline: carry on with what's on the phone.
  }
  locked = false;
  tabs.hidden = false;
  draw();
  await store.sync();
}

window.addEventListener('hashchange', () => {
  closeSheet();
  closeBuilder();
  stopVoice();
  draw();
  window.scrollTo(0, 0);
});
window.addEventListener('morsel:locked', () => !locked && lock('Enter your passcode again.'));
// Redraw after data changes, except chat, which repaints itself and must not lose the keyboard.
store.onChange(() => { if (['today', 'calendar', 'health'].includes(route())) draw(); });

let lastDay = dayKey();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || locked) return;
  if (dayKey() !== lastDay) {
    lastDay = store.state.date = dayKey();
    draw();
  }
  store.sync();
});
window.addEventListener('online', () => store.sync());

// Hide the tab bar while typing so the composer sits on the keyboard.
document.addEventListener('focusin', (e) => e.target.matches('textarea, input:not([type=checkbox]):not([type=file])') && document.body.classList.add('kb-open'));
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('textarea, input')) document.body.classList.remove('kb-open'); }, 50));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
navigator.storage?.persist?.();
start();
