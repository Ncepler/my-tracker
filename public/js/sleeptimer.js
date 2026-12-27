// The sleep button. The tap is saved at once (so it survives closing the app) and takes effect 20 s later.
import { h, icon, toast } from './ui.js';
import * as store from './store.js';
import { dayKey } from './shared/nutrition.js';
import { GRACE, sleepPhase, hoursSlept } from './shared/sleep.js';
import { saveSleep } from './habits.js';

const ID = 'asleep';
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const current = () => store.get(ID);
const put = (at, wakeAt) => store.save({ id: ID, kind: 'asleep', date: dayKey(new Date(at)), ts: at, at, wakeAt, deleted: false });

/** Turns a finished pair of taps into that day's sleep. Safe to call any time. */
export function settleSleep(now = Date.now()) {
  const rec = current();
  if (sleepPhase(rec, now) !== 'done') return;
  const hours = hoursSlept(rec);
  store.remove(ID);
  if (!hours) return toast('That sleep didn’t add up, so nothing was saved.');
  const date = dayKey(new Date(rec.wakeAt));
  const before = store.get(`sleep-${date}`);
  // A second timed sleep the same day is a nap, so it adds on. A typed number is replaced.
  const extra = before && !before.deleted && before.timed && before.end !== rec.wakeAt ? before.hours : 0;
  saveSleep({ date, hours: Math.round((hours + extra) * 100) / 100, quality: before?.quality, timed: true, end: rec.wakeAt });
  toast(`Saved ${hours} h of sleep`);
}

/** One tap: go to sleep, wake up, or undo either within 20 seconds.
 *  `want` is 'bed' or 'wake' when the tap came from the widget, which has a button for each. */
export function tapSleep(now = Date.now(), want = null) {
  settleSleep(now);
  const rec = current();
  const phase = sleepPhase(rec, now);
  const asleep = phase === 'asleep' && now - rec.at < 24 * 3600e3;
  if (want === 'bed' && asleep) return toast('Already counting your sleep.');
  if (want === 'wake' && !asleep && phase !== 'waking') return toast('No bedtime tap to wake from.');
  if (phase === 'dozing') { store.remove(ID); return toast('Undone'); }
  if (phase === 'waking') { put(rec.at, null); return toast('Undone. Still asleep.'); }
  // A tap left over from days ago is forgotten, not counted as one long sleep.
  if (asleep) put(rec.at, now);
  else put(now, null);
  setTimeout(() => { settleSleep(); window.dispatchEvent(new Event('morsel:sleep')); }, GRACE + 100);
}

export function sleepButton() {
  const box = h('div', { style: 'margin-top:8px' });
  let timer;
  const draw = () => {
    clearTimeout(timer);
    const rec = current();
    const now = Date.now();
    const phase = sleepPhase(rec, now);
    if (phase === 'done') return settleSleep();
    const pending = phase === 'dozing' || phase === 'waking';
    const left = pending ? Math.ceil((GRACE - (now - (rec.wakeAt || rec.at))) / 1000) : 0;
    const title = pending ? `Tap to undo (${left}s)` : phase === 'asleep' ? 'I’m awake' : 'Going to sleep';
    const note = phase === 'dozing' ? 'Going to sleep. Counting starts 10 minutes after your tap.'
      : phase === 'waking' ? 'Counting you awake from 5 minutes before your tap.'
      : phase === 'asleep' ? `Asleep since about ${clock(rec.at + 10 * 60e3)}` : '';
    box.replaceChildren(
      h('button', { class: `btn block${phase === 'asleep' ? ' primary' : ''}`, onclick: () => { tapSleep(); draw(); } }, icon('moon'), title),
      note ? h('div', { class: 'small muted', style: 'text-align:center;margin-top:4px', role: 'status' }, note) : '');
    if (pending) timer = setTimeout(() => box.isConnected && draw(), 1000);
  };
  draw();
  return box;
}
