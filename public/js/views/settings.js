import { h, icon, toggle, toast } from '../ui.js';
import * as store from '../store.js';
import { creds, sendJson } from '../api.js';
import { askClear } from './chat.js';
import { dayKey } from '../shared/nutrition.js';

export function render(view, redraw) {
  const s = store.settings();
  const field = (label, control) => h(control.matches('.seg') ? 'div' : 'label', { class: 'field' }, h('span', {}, label), control);
  const number = (value, onchange) => h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: String(value), onchange: (e) => { const v = Number(e.target.value); if (v > 0) onchange(v); } });
  const ntfy = (patch) => store.saveSettings({ ntfy: { ...store.settings().ntfy, ...patch } });
  const config = store.state.config;

  const topic = h('input', { type: 'text', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', value: s.ntfy.topic, placeholder: 'tracker-something-random', onchange: (e) => ntfy({ topic: e.target.value.trim() }) });
  view.replaceChildren(
    h('div', { class: 'head' }, h('div', { class: 'flex' }, h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => history.back() }, icon('left')), h('h1', {}, 'Settings'))),
    store.state.syncError && h('div', { class: 'card small', style: 'color:var(--danger)' }, `Not backed up yet: ${store.state.syncError}`),
    h('h2', {}, 'Daily targets'),
    h('div', { class: 'card stack' },
      h('div', { class: 'two' }, [['kcal', 'Calories'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['sugar', 'Sugar limit (g)'], ['fat', 'Fat (g)']].map(([k, label]) => field(label, number(s.targets[k], (v) => store.saveSettings({ targets: { ...store.settings().targets, [k]: Math.round(v) } }))))),
      toggle('Add exercise calories to the day', s.addBurned, (v) => store.saveSettings({ addBurned: v }))),
    h('h2', {}, 'Not eating'),
    h('div', { class: 'card stack' },
      toggle('Fasting today', store.fasting(dayKey()), (on) => store.setFasting(dayKey(), on)),
      field('Or mark an earlier day as a fast', h('input', { type: 'date', max: dayKey(), onchange: (e) => { if (e.target.value) { store.setFasting(e.target.value, true); toast('Marked as fasting', { action: 'Undo', onAction: () => store.setFasting(e.target.value || dayKey(), false) }); } } })),
      h('div', { class: 'small muted' }, 'A day with nothing logged is treated as forgotten. Mark a fast so it counts as zero.')),
    h('h2', {}, 'To-do list from Claude'),
    h('div', { class: 'card stack' },
      h('div', { class: 'small muted' }, 'In Claude, add a custom connector with this link, then say “here’s my to-do list for today”. The link can only read and change to-dos. Keep it private.'),
      config.connector
        ? h('button', { class: 'btn block', onclick: async () => { const link = `${location.origin}/api/mcp?key=${config.connector}`; try { await navigator.clipboard.writeText(link); toast('Connector link copied'); } catch { prompt('Copy this link', link); } } }, 'Copy connector link')
        : h('div', { class: 'small' }, 'Go online once to get the link.')),
    h('h2', {}, 'Notifications (ntfy app)'),
    h('div', { class: 'card stack' },
      field('Topic name. Subscribe to the same one in ntfy.', topic),
      h('div', { class: 'two' },
        h('button', { class: 'btn', onclick: () => { topic.value = `tracker-${crypto.randomUUID().slice(0, 12)}`; ntfy({ topic: topic.value }); } }, 'Make one'),
        h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(topic.value); toast('Copied'); } catch { toast('Press and hold the name to copy it.'); } } }, 'Copy')),
      toggle('Send me notifications', s.ntfy.enabled, (v) => ntfy({ enabled: v })),
      toggle('Pushups not done: warn at 11:30pm', s.ntfy.pushups !== false, (v) => ntfy({ pushups: v })),
      toggle('Lunch reminder (about 12:30)', s.ntfy.lunch, (v) => ntfy({ lunch: v })),
      toggle('Dinner reminder (about 6:30)', s.ntfy.dinner, (v) => ntfy({ dinner: v })),
      toggle('Evening recap (about 8:30)', s.ntfy.summary, (v) => ntfy({ summary: v })),
      toggle('After each meal: calories left', s.ntfy.onLog, (v) => ntfy({ onLog: v })),
      h('button', { class: 'btn block', onclick: async () => { try { await sendJson('POST', '/api/notify', { topic: topic.value.trim() }); toast('Sent. Check ntfy.'); } catch (err) { toast(err.message); } } }, 'Send a test'),
      h('div', { class: 'small muted' }, `${config.cron === false ? 'Scheduled reminders need CRON_SECRET set in Vercel. ' : ''}Reminders can arrive up to an hour late on Vercel's free plan; times are Eastern.`)),
    h('h2', {}, 'Data'),
    h('div', { class: 'card stack' },
      h('div', { class: 'small muted' }, `Built in: USDA's ${config.foods ? config.foods.toLocaleString('en-US') : '13,000+'} everyday foods and its full Branded list of packaged products. Open Food Facts fills the gaps.`),
      h('button', { class: 'btn block', onclick: () => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(store.all(), null, 2)], { type: 'application/json' }));
        h('a', { href: url, download: 'my-tracker-export.json' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } }, 'Export my data'),
      h('button', { class: 'btn block', onclick: () => askClear() }, 'Clear chat'),
      h('button', { class: 'btn danger block', onclick: async () => { try { await sendJson('DELETE', '/api/unlock'); } catch { return toast('Go online to lock this phone.'); } creds.passcode = ''; location.reload(); } }, 'Lock app')),
  );
}
