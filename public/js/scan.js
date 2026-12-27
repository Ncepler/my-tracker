// Live barcode / QR scanning with ZXing (works on iPhone, which has no built-in detector).
import { h, openSheet, toast } from './ui.js';
import { getJson } from './api.js';
import { addFood } from './editor.js';

let library;
function loadZxing() {
  const script = (src) => new Promise((resolve, reject) => {
    const el = h('script', { src });
    el.onload = resolve;
    el.onerror = () => { library = null; reject(new Error('Could not load the scanner.')); };
    document.head.append(el);
  });
  library ||= script('/js/vendor/zxing-library.min.js').then(() => script('/js/vendor/zxing-browser.min.js'));
  return library;
}

export function openScanner(onFood = (food) => addFood(food, { via: 'barcode' })) {
  let controls, done = false;
  const video = h('video', { muted: true, playsinline: true, autoplay: true });
  const status = h('div', { class: 'small muted', role: 'status' }, 'Point at the barcode or QR code on the package.');
  const manual = h('input', { type: 'text', inputmode: 'numeric', enterkeyhint: 'search', placeholder: 'Or type the number', 'aria-label': 'Barcode number' });

  async function lookup(code) {
    status.textContent = `Looking up ${code.slice(0, 40)}…`;
    try {
      const { food } = await getJson(`/api/foods?barcode=${encodeURIComponent(code)}`);
      if (!food) {
        status.textContent = "That product isn't in the database. Take a photo of its nutrition label in Chat instead.";
        done = false;
        return;
      }
      controls?.stop();
      onFood(food);
    } catch (err) {
      status.textContent = err.message;
      done = false;
    }
  }

  const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'sr', onchange: async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      await loadZxing();
      const result = await new window.ZXingBrowser.BrowserMultiFormatReader().decodeFromImageUrl(url);
      done = true;
      await lookup(result.getText());
    } catch {
      status.textContent = "Couldn't read a code in that photo. Get closer and keep it flat.";
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  } });

  openSheet('Scan food', h('div', { class: 'stack' },
    h('div', { class: 'viewfinder' }, video),
    status,
    h('form', { class: 'flex', onsubmit: (e) => { e.preventDefault(); if (manual.value.trim()) { done = true; lookup(manual.value.trim()); } } },
      h('div', { class: 'grow' }, manual), h('button', { class: 'btn' }, 'Find')),
    h('label', { class: 'btn block' }, 'Read a code from a photo', photo)),
  { onClose: () => { done = true; controls?.stop(); controls = null; } });

  (async () => {
    try {
      await loadZxing();
      const reader = new window.ZXingBrowser.BrowserMultiFormatReader();
      const running = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (result) => {
        if (!result || done) return;
        done = true;
        navigator.vibrate?.(30);
        lookup(result.getText());
      });
      if (!video.isConnected) running.stop();
      else controls = running;
    } catch (err) {
      console.warn(err);
      if (video.isConnected) video.parentElement.hidden = true;
      if (video.isConnected) status.textContent = "Camera isn't available. Allow camera access, or use a photo or the number below.";
    }
  })().catch((err) => toast(err.message));
}
