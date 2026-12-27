import { h, icon, closeSheet } from './ui.js';
import * as store from './store.js';
import { creds } from './api.js';
import { dayKey } from './shared/nutrition.js';
import { openAddMenu } from './add.js';
import { keypad } from './keypad.js';
import { tapSleep, settleSleep } from './sleeptimer.js';
import { closeBuilder } from './meal.js';
import { closeWorkout } from './views/workout.js';
import { closeCooking } from './views/cooking.js';
import { stopVoice } from './voice.js';
import * as today from './views/today.js';
import * as calendar from './views/calendar.js';
import * as chat from './views/chat.js';
import * as settings from './views/settings.js';
import * as health from './views/health.js';

// The Home Screen widget opens /#bed or /#wake. Remember when, in case the code has to be typed first.
let sleepAsked = null;
function noteSleepLink() {
  const want = location.hash.slice(1);
  if (want !== 'bed' && want !== 'wake') return false;
  sleepAsked = { at: Date.now(), want };
  history.replaceState(null, '', '#today');
  return true;
}
noteSleepLink();
const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
const VIEWS = { today, calendar, health, chat, settings };
let locked = false;
const route = () => (VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'today');

function drawTabs() {
  const tab = (name, iconName, label) => h('button', { class: 'tab', 'aria-current': route() === name ? 'page' : null, onclick: () => {
    // The Today tab always means today, even after looking at another day.
    const jumped = name === 'today' && store.state.date !== dayKey();
    if (jumped) store.state.date = dayKey();
    if (route() !== name) location.hash = `#${name}`;
    else if (jumped) draw();
    else window.scrollTo({ top: 0, behavior: 'smooth' });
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
  closeWorkout();
  closeCooking();
  tabs.hidden = true;
  view.replaceChildren(keypad(message, start));
}

function open() {
  locked = false;
  tabs.hidden = false;
  draw();
}

async function start() {
  // A phone that has unlocked before shows its own data at once; the server is checked behind it.
  if (creds.passcode) open();
  try {
    await store.loadConfig();
  } catch (err) {
    if (err.status === 401) return lock();
    // A server error must never open the app on a phone that hasn't unlocked.
    if (err.status === 503 || (err.status && !creds.passcode)) return lock(err.message);
    // Offline: carry on with what's on the phone.
  }
  open();
  await store.sync();
  runSleepLink();
  store.prunePhotos(chat.photosInUse());
}

// After syncing, so the phone knows whether this tap is "good night" or "good morning".
function runSleepLink() {
  if (!sleepAsked || locked) return;
  tapSleep(sleepAsked.at, sleepAsked.want);
  sleepAsked = null;
  draw();
  store.sync();
}

window.addEventListener('hashchange', () => {
  if (noteSleepLink()) store.sync().then(runSleepLink);
  closeSheet();
  closeBuilder();
  closeWorkout();
  closeCooking();
  stopVoice();
  draw();
  window.scrollTo(0, 0);
});
window.addEventListener('morsel:sleep', () => !locked && route() === 'today' && draw());
window.addEventListener('morsel:locked', () => !locked && lock('Enter your code again.'));
// Redraw after data changes, except chat, which repaints itself and must not lose the keyboard.
// A card being typed in (class "keep") updates itself, so it isn't rebuilt under the keyboard.
store.onChange(() => { if (['today', 'calendar', 'health'].includes(route()) && !document.activeElement?.matches('.keep input, .keep textarea')) draw(); });

let lastDay = dayKey();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || locked) return;
  if (dayKey() !== lastDay) {
    lastDay = store.state.date = dayKey();
    draw();
  }
  store.sync().then(() => settleSleep());
});
window.addEventListener('online', () => store.sync());

// Hide the tab bar while typing so the composer sits on the keyboard.
document.addEventListener('focusin', (e) => e.target.matches('textarea, input:not([type=checkbox]):not([type=file])') && document.body.classList.add('kb-open'));
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('textarea, input')) document.body.classList.remove('kb-open'); }, 50));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
navigator.storage?.persist?.();
start();
