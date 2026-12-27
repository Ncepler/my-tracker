import { h, segmented, toggle, toast } from '../ui.js';
import * as store from '../store.js';
import { creds, sendJson } from '../api.js';
import { targetsFor } from '../shared/nutrition.js';
import { clearChat } from './chat.js';

const LB = 2.20462, IN = 0.393701;

export function render(view, redraw) {
  const s = store.settings();
  const imperial = s.units === 'imperial';
  const p = s.profile;
  const field = (label, control) => h(control.matches('.seg') ? 'div' : 'label', { class: 'field' }, h('span', {}, label), control);
  const number = (value, onchange) => h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: String(value), onchange: (e) => { const v = Number(e.target.value); if (v > 0) onchange(v); } });
  const profile = (patch) => store.saveSettings({ profile: { ...store.settings().profile, ...patch } });
  const ntfy = (patch) => store.saveSettings({ ntfy: { ...store.settings().ntfy, ...patch } });
  const config = store.state.config;

  const topic = h('input', { type: 'text', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', value: s.ntfy.topic, placeholder: 'morsel-something-random', onchange: (e) => ntfy({ topic: e.target.value.trim() }) });
  const key = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'none', value: creds.claudeKey, placeholder: config.serverKey ? 'Set on the server' : 'sk-ant-…', onchange: (e) => { creds.claudeKey = e.target.value.trim(); toast('Key saved on this phone'); } });

  const groq = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'none', value: creds.groqKey, placeholder: config.transcribe ? 'Set on the server' : 'gsk_…', onchange: (e) => { creds.groqKey = e.target.value.trim(); toast('Key saved on this phone'); } });

  view.replaceChildren(
    h('div', { class: 'head' }, h('h1', {}, 'Settings')),
    store.state.syncError && h('div', { class: 'card small', style: 'color:var(--danger)' }, `Not backed up yet: ${store.state.syncError}`),
    h('h2', {}, 'Claude API key'),
    h('div', { class: 'card stack' }, key, h('div', { class: 'small muted' }, config.serverKey ? 'The server already has a key, so you can leave this empty.' : 'Get one at platform.claude.com. It stays on this phone and is sent only to your own app.')),
    h('h2', {}, 'Voice (optional)'),
    h('div', { class: 'card stack' }, groq, h('div', { class: 'small muted' }, 'A free key from console.groq.com turns the mic button into Whisper speech-to-text. Your recordings are sent to Groq. Without a key, the browser\'s own recognition is tried.')),
    h('h2', {}, 'About you'),
    h('div', { class: 'card stack' },
      segmented([['imperial', 'lb, inches, miles'], ['metric', 'kg, cm, km']], s.units, (v) => { store.saveSettings({ units: v }); redraw(); }, 'Body units'),
      field('Food scale', segmented([['g', 'grams'], ['oz', 'ounces'], ['lb', 'pounds']], s.foodUnit || 'g', (v) => store.saveSettings({ foodUnit: v }), 'Food scale unit')),
      h('div', { class: 'two' },
        field(`Weight (${imperial ? 'lb' : 'kg'})`, number(Math.round(p.weightKg * (imperial ? LB : 1)), (v) => profile({ weightKg: Math.round((v / (imperial ? LB : 1)) * 10) / 10 }))),
        field(`Height (${imperial ? 'inches' : 'cm'})`, number(Math.round(p.heightCm * (imperial ? IN : 1)), (v) => profile({ heightCm: Math.round(v / (imperial ? IN : 1)) }))),
        field('Age', number(p.age, (v) => profile({ age: Math.round(v) }))),
        field('Sex', h('select', { onchange: (e) => profile({ sex: e.target.value }) }, ['male', 'female'].map((v) => h('option', { value: v, selected: p.sex === v }, v === 'male' ? 'Male' : 'Female'))))),
      field('Activity', h('select', { onchange: (e) => profile({ activity: Number(e.target.value) }) },
        [[1.2, 'Mostly sitting'], [1.375, 'Light: 1–3 workouts a week'], [1.55, 'Active: 3–5 workouts a week'], [1.725, 'Very active: daily training']].map(([v, t]) => h('option', { value: v, selected: p.activity === v }, t)))),
      segmented([['lose', 'Lose'], ['maintain', 'Maintain'], ['gain', 'Gain']], p.goal, (v) => profile({ goal: v }), 'Goal'),
      h('button', { class: 'btn block', onclick: () => { store.saveSettings({ targets: targetsFor(store.settings().profile) }); redraw(); toast('Targets updated'); } }, 'Calculate my targets')),
    h('h2', {}, 'Daily targets'),
    h('div', { class: 'card stack' },
      h('div', { class: 'two' }, [['kcal', 'Calories'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['sugar', 'Sugar limit (g)'], ['fat', 'Fat (g)']].map(([k, label]) => field(label, number(s.targets[k], (v) => store.saveSettings({ targets: { ...store.settings().targets, [k]: Math.round(v) } }))))),
      toggle('Add exercise calories to the day', s.addBurned, (v) => store.saveSettings({ addBurned: v }))),
    h('h2', {}, 'Notifications (ntfy app)'),
    h('div', { class: 'card stack' },
      field('Topic name. Subscribe to the same one in ntfy.', topic),
      h('div', { class: 'two' },
        h('button', { class: 'btn', onclick: () => { topic.value = `morsel-${crypto.randomUUID().slice(0, 12)}`; ntfy({ topic: topic.value }); } }, 'Make one'),
        h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(topic.value); toast('Copied'); } catch { toast('Press and hold the name to copy it.'); } } }, 'Copy')),
      toggle('Send me notifications', s.ntfy.enabled, (v) => ntfy({ enabled: v })),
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
        h('a', { href: url, download: 'morsel-export.json' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } }, 'Export my data'),
      h('button', { class: 'btn block', onclick: () => { clearChat(); toast('Chat cleared'); } }, 'Clear chat'),
      h('button', { class: 'btn danger block', onclick: () => { creds.passcode = ''; location.reload(); } }, 'Lock app')),
  );
}
