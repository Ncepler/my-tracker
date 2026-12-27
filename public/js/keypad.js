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
      await new Promise((r) => setTimeout(r, 90)); // let the sixth dot show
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
  // iPhone web apps get a haptic only when a finger taps a real switch, so every key is one:
  // a label around a hidden switch. The tap lands on the label and the switch buzzes.
  const key = (digit, letters, name, onPress, plain) => {
    const input = h('input', { type: 'checkbox', switch: '', role: 'button', class: 'haptic', 'aria-label': name, onchange: onPress });
    const label = h('label', { class: plain ? 'key plain' : 'key' }, input, h('b', { 'aria-hidden': 'true' }, digit), letters != null && h('small', { 'aria-hidden': 'true' }, letters));
    // Light up the moment the finger lands, not when it lifts.
    label.addEventListener('pointerdown', () => label.classList.add('down'));
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) label.addEventListener(end, () => label.classList.remove('down'));
    return label;
  };
  const LETTERS = ['', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
  const pad = h('div', { class: 'pad' },
    LETTERS.map((letters, i) => key(String(i + 1), letters, String(i + 1), () => press(String(i + 1)))),
    h('span'), key('0', '', '0', () => press('0')), key('Delete', null, 'Delete', erase, true));
  const onKey = (e) => {
    if (!pad.isConnected) return document.removeEventListener('keydown', onKey);
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') erase();
  };
  document.addEventListener('keydown', onKey);
  paint();
  return h('div', { class: 'lock' }, h('h1', {}, 'Morsel'), note, dots, spoken, pad);
}
