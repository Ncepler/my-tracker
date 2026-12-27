// Small DOM helpers. Text always goes in as text nodes, never HTML.
export function h(tag, props = {}, ...children) {
  const svg = tag === 'svg' || tag === 'path' || tag === 'circle';
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', v);
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c != null && c !== false));
  return el;
}

const ICONS = {
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  chat: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4z',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.500 15.4 12 20 12 20z',
  moon: 'M20 14.5A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z',
  drop: 'M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6',
  plus: 'M12 5v14M5 12h14',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
  image: 'M5 5h14v14H5zM5 16l4.5-4.5L14 16l2-2 3 3M15 9h.01',
  barcode: 'M4 6v12M7 6v12M11 6v12M14 6v12M17 6v12M20 6v12',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  run: 'M14 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM6 12l3-4 4 1 2 4 3 1M13 9l-2 6 4 3-1 4M11 15l-3 4H4',
  scale: 'M5 4h14v16H5zM8 9a5 5 0 0 1 8 0zM12 9l1.5-2',
  send: 'M12 19V5M6 11l6-6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  food: 'M7 3v8a2 2 0 0 0 4 0V3M9 3v18M17 3c-2 1-3 4-3 7 0 2 1 3 3 3v8',
  weight: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM7.5 9h9l2.5 11H5z',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM5 11a7 7 0 0 0 14 0M12 18v3',
  stop: 'M7 7h10v10H7z',
  check: 'M4 12.5l5 5L20 6.5',
  trash: 'M5 7h14M10 4h4M7 7l1 13h8l1-13',
};

export const icon = (name) => h('svg', { class: 'i', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: ICONS[name] }));

export const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');

export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export const niceDay = (key, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => parseDay(key).toLocaleDateString('en-US', opts);

export function toast(message, { action, onAction, ms = 3500 } = {}) {
  const el = h('div', { class: 'toast' }, h('span', {}, message));
  const close = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 200);
  };
  if (action) el.append(h('button', { onclick: () => { close(); onAction(); } }, action));
  const box = document.getElementById('toasts');
  box.replaceChildren(el);
  setTimeout(close, ms);
}

let current;

/** Bottom sheet. Drag the header down (or flick it) to dismiss. */
// Set by a menu, so the sheet it opens can go back to it.
let nextBack = null;
export const backTo = (fn) => (nextBack = fn);

export function openSheet(title, body, { onClose } = {}) {
  // A sheet that replaces another (search, then the food) keeps the same way back.
  const back = nextBack || current?.back;
  current?.close(true);
  nextBack = null;
  const returnFocus = document.activeElement;
  const bodyEl = h('div', { class: 'sheet-body' }, body);
  const head = h('div', { class: 'sheet-head' }, h('div', { class: 'grab' }),
    h('div', { class: 'flex between' }, back && h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => dismiss() }, icon('left')), h('h3', { class: 'grow' }, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => dismiss() }, icon('close'))));
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, head, bodyEl);
  const scrim = h('div', { class: 'scrim', onclick: () => dismiss() });
  const behind = [document.getElementById('view'), document.getElementById('tabs')];

  let closed = false;
  function close(instant) {
    if (closed) return;
    closed = true;
    current = null;
    behind.forEach((el) => (el.inert = false));
    document.removeEventListener('keydown', onKey);
    onClose?.();
    if (instant === true) {
      sheet.remove();
      scrim.remove();
      return;
    }
    sheet.style.transform = '';
    sheet.style.transition = '';
    sheet.classList.add('closing');
    scrim.classList.add('closing');
    setTimeout(() => { sheet.remove(); scrim.remove(); }, 230);
    returnFocus?.focus?.({ preventScroll: true });
  }
  // Closed by the person (not by saving): go back to wherever this was opened from.
  function dismiss() {
    close();
    back?.();
  }
  const onKey = (e) => e.key === 'Escape' && dismiss();

  let drag = null;
  head.addEventListener('pointerdown', (e) => {
    if (drag || e.target.closest('button')) return;
    drag = { id: e.pointerId, y: e.clientY, t: performance.now(), dy: 0 };
    head.setPointerCapture(e.pointerId);
    sheet.style.transition = 'none';
  });
  head.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const dy = e.clientY - drag.y;
    drag.dy = dy > 0 ? dy : dy / 6; // resists being pulled up
    sheet.style.transform = `translateY(${drag.dy}px)`;
  });
  const end = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { dy, t } = drag;
    drag = null;
    sheet.style.transition = '';
    if (dy > sheet.offsetHeight * 0.35 || (dy > 20 && dy / (performance.now() - t) > 0.11)) dismiss();
    else sheet.style.transform = '';
  };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);

  document.body.append(scrim, sheet);
  behind.forEach((el) => (el.inert = true));
  document.addEventListener('keydown', onKey);
  sheet.focus({ preventScroll: true });
  current = { close, body: bodyEl, back };
  return current;
}

export const closeSheet = () => current?.close();

export function segmented(options, value, onPick, label) {
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const draw = (v) => el.replaceChildren(...options.map(([key, text]) => h('button', { type: 'button', 'aria-pressed': String(key === v), onclick: () => { draw(key); onPick(key); } }, text)));
  draw(value);
  return el;
}

export function toggle(label, checked, onChange) {
  return h('label', { class: 'switch tappable' }, h('span', {}, label), h('input', { type: 'checkbox', checked, onchange: (e) => onChange(e.target.checked) }));
}
