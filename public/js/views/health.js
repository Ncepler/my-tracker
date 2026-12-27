import { h, fmt, segmented, niceDay } from '../ui.js';
import { graphs } from './graphs.js';
import * as store from '../store.js';
import { dayKey } from '../shared/nutrition.js';
import { healthReport, recoveryTips } from '../shared/health.js';
import { openSleep, openWater } from '../habits.js';
import { dayTable, findPatterns, clock, MIN_PAIRS } from '../shared/patterns.js';
import { openWeight } from '../add.js';

export function tipCards(tips) {
  return h('div', { class: 'stack' }, tips.map((tip) => h('div', { class: 'card' },
    h('div', { class: 'flex between' }, h('b', { class: 'grow' }, tip.title), h('span', { class: `tag ${tip.evidence.toLowerCase()}` }, `${tip.evidence} evidence`)),
    h('div', {}, tip.food),
    h('div', { class: 'small muted' }, tip.why))));
}

const factorRow = (f) => h('div', { class: 'card' },
  h('div', { class: 'flex between' }, h('b', {}, f.label), h('span', { class: 'small muted num' }, f.detail)),
  h('div', { class: 'meter', role: 'img', 'aria-label': `${f.score} out of 100` }, h('i', { style: `left:${f.score}%` })));

/** What goes with what, from your own days. */
function patterns() {
  const s = store.settings();
  const unit = s.units === 'imperial' ? 'lb' : 'kg';
  const rows = dayTable(store.all(), s);
  const { found, most } = findPatterns(rows, unit);
  const recent = rows.filter((r) => r.weight != null || r.kcal != null || r.firstMeal != null).slice(-14).reverse();
  const line = (r) => [
    r.weight != null && `${r.weight.toFixed(1)} ${unit}${r.weighedAt != null ? ` at ${clock(r.weighedAt)}` : ''}`,
    r.kcal != null && `${fmt(r.kcal)} kcal`,
    r.grams ? `${fmt(r.grams)} g food` : null,
    r.lastMeal != null && `last ate ${clock(r.lastMeal)}`,
  ].filter(Boolean).join(' · ') || 'Food only partly logged';
  return [
    h('button', { class: 'btn block', style: 'margin-top:10px', onclick: openWeight }, 'Log weight'),
    h('h2', {}, 'Patterns'),
    found.length
      ? h('div', { class: 'stack' }, found.map((p) => h('div', { class: 'card stack' },
        h('b', {}, p.title),
        [p.high, p.low].map((g) => h('div', { class: 'flex between small' }, h('span', { class: 'muted' }, `Days with about ${g.label}`), h('b', { class: 'num' }, g.value))),
        p.also.length > 0 && h('div', { class: 'small muted' }, `Also true when you ${p.also.join(', ')}. These tend to happen together.`),
        h('div', { class: 'small muted' }, `From ${p.days} days${p.days < 20 ? ', so treat it as an early hint' : ''}`))))
      : h('div', { class: 'card' },
        h('b', {}, most < MIN_PAIRS ? `${MIN_PAIRS - most} more days to go` : 'No clear link yet'),
        h('div', { class: 'small muted' }, most < MIN_PAIRS ? 'Log your food, and weigh in at about the same time each day, ideally right after waking up.' : 'Nothing moves together strongly enough to be worth telling you. More days may change that.')),
    h('div', { class: 'small muted', style: 'margin:8px 4px 0' }, 'These are things that happened together, not proof that one caused the other. Day-to-day weight is mostly water and food still in you.'),
    recent.length > 0 && [h('h2', {}, 'Your days'), h('div', { class: 'card stack' }, recent.map((r) => h('div', {}, h('b', { class: 'small' }, niceDay(r.date)), h('div', { class: 'small muted num' }, line(r)))))],
  ];
}

let tab = 'overview';

export function render(view, redraw) {
  const tabs = segmented([['overview', 'Overview'], ['graphs', 'Graphs'], ['patterns', 'Patterns']], tab, (v) => { tab = v; redraw(); }, 'Health sections');
  if (tab === 'graphs') return view.replaceChildren(h('div', { class: 'head' }, h('h1', {}, 'Health')), tabs, h('div', { style: 'height:10px' }), ...graphs(redraw));
  if (tab === 'patterns') return view.replaceChildren(...[h('div', { class: 'head' }, h('h1', {}, 'Health')), tabs, patterns()].flat(2).filter(Boolean));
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
