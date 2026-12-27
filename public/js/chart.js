// A small single-line chart over time. Tap or drag to read a point.
import { h } from './ui.js';

const W = 340, H = 200, LEFT = 42, RIGHT = 14, TOP = 14, BOTTOM = 26;
const svg = (tag, attrs, ...children) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
};

const shortDate = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** points: [{ x: ms, y, label }] in time order. from/to set the x axis. */
export function lineChart({ points, from, to, name, goal }) {
  if (!points.length) return h('div', { class: 'small muted', style: 'padding:24px 0;text-align:center' }, 'Nothing in this range yet.');
  const ys = points.map((p) => p.y);
  let low = Math.min(...ys), high = Math.max(...ys);
  if (goal) high = Math.max(high, goal);
  const pad = (high - low) * 0.15 || Math.max(1, high * 0.05);
  low = Math.max(0, Math.floor(low - pad));
  high = Math.ceil(high + pad);
  const span = to - from || 1;
  const px = (x) => LEFT + ((x - from) / span) * (W - LEFT - RIGHT);
  const py = (y) => TOP + (1 - (y - low) / (high - low || 1)) * (H - TOP - BOTTOM);

  const grid = [low, (low + high) / 2, high].flatMap((v) => [
    svg('line', { x1: LEFT, x2: W - RIGHT, y1: py(v), y2: py(v), class: 'grid' }),
    svg('text', { x: LEFT - 6, y: py(v) + 4, 'text-anchor': 'end' }, String(Math.round(v * 10) / 10)),
  ]);
  // Within two days, the times of day are what tell the points apart.
  const tick = span <= 864e5 ? clock : shortDate;
  const ticks = [[from, 'start'], [from + span / 2, 'middle'], [to, 'end']]
    .map(([x, anchor]) => svg('text', { x: px(x), y: H - 5, 'text-anchor': anchor }, tick(x)));
  const line = svg('polyline', { class: 'series', points: points.map((p) => `${px(p.x)},${py(p.y)}`).join(' ') });
  const dots = points.length > 31 ? [points.at(-1)] : points;
  const cross = svg('line', { class: 'cross', y1: TOP, y2: H - BOTTOM });
  const focus = svg('circle', { class: 'focus', r: 6 });
  const readout = h('div', { class: 'small num', style: 'font-weight:700;min-height:20px', role: 'status' });
  const pick = (p) => {
    cross.setAttribute('x1', px(p.x));
    cross.setAttribute('x2', px(p.x));
    focus.setAttribute('cx', px(p.x));
    focus.setAttribute('cy', py(p.y));
    readout.textContent = p.label;
  };
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `${name}. ${points.length} points, latest ${points.at(-1).label}` },
    ...grid, ...ticks,
    ...(goal ? [svg('line', { x1: LEFT, x2: W - RIGHT, y1: py(goal), y2: py(goal), class: 'goal' })] : []),
    cross, line, ...dots.map((p) => svg('circle', { class: 'dot', cx: px(p.x), cy: py(p.y), r: 4 })), focus);
  const at = (e) => {
    const box = chart.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    pick(points.reduce((best, p) => (Math.abs(px(p.x) - x) < Math.abs(px(best.x) - x) ? p : best)));
  };
  chart.addEventListener('pointerdown', at);
  chart.addEventListener('pointermove', at);
  pick(points.at(-1));
  return h('div', {}, readout, chart);
}
