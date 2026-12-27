// The lock screen: a number pad like the phone's own.
import { h } from './ui.js';
import { sendJson, creds } from './api.js';

const LENGTH = 6;

export function keypad(message, onUnlock) {
  let code = '', busy = false;
  const note = h('p', { class: 'muted', role: 'status' }, message || 'Enter your 6-digit code.');
  const dots = h('div', { class: 'pin', 'aria-hidden': 'true' });
  const spoken = h('span', { class: 'sr', 'aria-live': 'polite' });
  const paint = () => {
    dots.replaceChildren(...Array.from({ length: LENGTH }, (_, i) => h('i', { class: i < code.length ? 'on' : '' })));
    spoken.textContent = `${code.length} digits entered`;
  };
  const press = (digit) => {
    if (busy || code.length >= LENGTH) return;
    code += digit;
    paint();
    if (code.length === LENGTH) submit();
  };
  const erase = () => { if (!busy) { code = code.slice(0, -1); paint(); } };
  const submit = async () => {
    if (busy) return;
    busy = true;
    paint();
    try {
      const { token } = await sendJson('POST', '/api/unlock', { passcode: code });
      creds.passcode = token;
      document.removeEventListener('keydown', onKey);
      return onUnlock();
    } catch (err) {
      note.textContent = err.message;
      code = '';
      dots.classList.remove('shake');
      void dots.offsetWidth; // restart the shake
      dots.classList.add('shake');
    }
    busy = false;
    paint();
  };
  const key = (label, onclick, props = {}) => h('button', { type: 'button', class: 'key', onclick, ...props }, label);
  const pad = h('div', { class: 'pad' },
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => key(d, () => press(d))),
    h('span'), key('0', () => press('0')), key('⌫', erase, { 'aria-label': 'Delete' }));
  const onKey = (e) => {
    if (!pad.isConnected) return document.removeEventListener('keydown', onKey);
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') erase();
  };
  document.addEventListener('keydown', onKey);
  paint();
  return h('div', { class: 'lock' }, h('h1', {}, 'Morsel'), note, dots, spoken, pad);
}
