import { h, fmt, segmented } from '../ui.js';
import { graphs } from './graphs.js';
import * as store from '../store.js';
import { dayKey } from '../shared/nutrition.js';
import { healthReport, recoveryTips } from '../shared/health.js';
import { openSleep, openWater } from '../habits.js';

export function tipCards(tips) {
  return h('div', { class: 'stack' }, tips.map((tip) => h('div', { class: 'card' },
    h('div', { class: 'flex between' }, h('b', { class: 'grow' }, tip.title), h('span', { class: `tag ${tip.evidence.toLowerCase()}` }, `${tip.evidence} evidence`)),
    h('div', {}, tip.food),
    h('div', { class: 'small muted' }, tip.why))));
}

const factorRow = (f) => h('div', { class: 'card' },
  h('div', { class: 'flex between' }, h('b', {}, f.label), h('span', { class: 'small muted num' }, f.detail)),
  h('div', { class: 'meter', role: 'img', 'aria-label': `${f.score} out of 100` }, h('i', { style: `left:${f.score}%` })));

let tab = 'overview';

export function render(view, redraw) {
  const tabs = segmented([['overview', 'Overview'], ['graphs', 'Graphs']], tab, (v) => { tab = v; redraw(); }, 'Health sections');
  if (tab === 'graphs') return view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Health')), tabs, h('div', { style: 'height:10px' }), ...graphs(redraw));
  const today = dayKey();
  const s = store.settings();
  const r = healthReport(store.all(), s, today);
  const tips = recoveryTips(store.day(today), s);
  const section = (title, list) => list.length > 0 && [h('h2', {}, title), h('div', { class: 'stack' }, list.map(factorRow))];
  const source = (label, x) => x && h('div', {}, h('span', { class: 'muted' }, `${label}: `), `${x.name} (${fmt(x.share)}%)`);

  view.replaceChildren(...[
    h('div', { class: 'head' }, h('h1', {}, 'Health')),
    tabs,
    h('div', { class: 'card', style: 'margin-top:10px' },
      r.score == null
        ? [h('b', {}, 'Not enough logged yet'), h('div', { class: 'small muted' }, 'Log a couple of full days, your sleep and any exercise, and a score shows up here.')]
        : [h('div', { class: 'score num' }, String(r.score)), h('div', { style: 'font-weight:600' }, r.score >= 80 ? 'Doing well' : r.score >= 60 ? 'Pretty good, with gaps' : 'Needs some work'),
          h('div', { class: 'meter' }, h('i', { style: `left:${r.score}%` }))],
      h('div', { class: 'small muted', style: 'margin-top:6px' }, `${r.todayOnly ? 'Based on today so far.' : `Based on the last 7 days (${r.daysLogged} with enough food logged).`} A habit score, not a medical check.`)),
    h('div', { class: 'two', style: 'margin-top:12px' },
      h('button', { class: 'btn', onclick: () => openSleep() }, 'Log sleep'),
      h('button', { class: 'btn', onclick: () => openWater() }, 'Log water')),
    section('Hurting you', r.hurting),
    section('Could be better', r.okay),
    section('Helping you', r.helping),
    (r.topSugar || r.topProtein) && [h('h2', {}, 'Where it comes from'), h('div', { class: 'card small' }, source('Most sugar', r.topSugar), source('Most protein', r.topProtein))],
    tips.length > 0 && [h('h2', {}, 'Recover from today'), tipCards(tips)],
  ].flat().filter(Boolean));
}
