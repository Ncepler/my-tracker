// Talk instead of typing. Whisper (through Groq) when a key is set, else the browser's recognizer.
import { h, icon, toast } from './ui.js';
import { sendJson } from './api.js';
import { state } from './store.js';

const MAX_MS = 120_000;
const KEYBOARD = "Voice isn't available here. Use the mic on your keyboard.";
let active = null; // { stop() } while something is listening

export const stopVoice = () => active?.stop();

async function record(onText, setMode) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = async () => {
    clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    active = null;
    setMode('working');
    try {
      const audio = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(new Blob(chunks, { type: (recorder.mimeType || 'audio/mp4').split(';')[0] }));
      });
      const { text } = await sendJson('POST', '/api/transcribe', { audio });
      if (text) onText(text);
      else toast("Didn't catch anything.");
    } catch (err) {
      toast(err.message);
    }
    setMode('idle');
  };
  const timer = setTimeout(() => recorder.state === 'recording' && recorder.stop(), MAX_MS);
  recorder.start();
  active = { stop: () => recorder.state === 'recording' && recorder.stop() };
}

function recognize(onText, setMode) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) throw new Error(KEYBOARD);
  const rec = new Recognition();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = 'en-US';
  let unsaved = '';
  rec.onresult = (e) => {
    unsaved = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const said = e.results[i][0].transcript.trim();
      if (e.results[i].isFinal) onText(said);
      else unsaved = `${unsaved} ${said}`.trim();
    }
  };
  rec.onerror = (e) => e.error !== 'aborted' && e.error !== 'no-speech' && toast(`Voice stopped (${e.error}). Tap the mic again, or use the mic on your keyboard.`, { ms: 6000 });
  rec.onend = () => {
    if (unsaved) onText(unsaved);
    unsaved = '';
    active = null;
    setMode('idle');
  };
  rec.start();
  active = { stop: () => rec.stop() };
}

/** A mic button. Tap to talk, tap again to stop. onText gets what was said. */
export function micButton(onText) {
  const button = h('button', { type: 'button', class: 'icon-btn filled mic' });
  let mode = 'idle';
  const setMode = (next) => {
    mode = next;
    button.classList.toggle('recording', next === 'recording');
    button.setAttribute('aria-label', next === 'recording' ? 'Stop recording' : 'Talk');
    button.disabled = next === 'working';
    button.replaceChildren(next === 'working' ? h('span', { class: 'spin' }) : icon(next === 'recording' ? 'stop' : 'mic'));
  };
  button.addEventListener('click', async () => {
    if (mode === 'recording') return stopVoice();
    stopVoice();
    try {
      setMode('recording');
      if (state.config.transcribe && window.MediaRecorder) await record(onText, setMode);
      else recognize(onText, setMode);
    } catch (err) {
      setMode('idle');
      toast(err.name === 'NotAllowedError' ? 'Allow the microphone to talk.' : err.message || KEYBOARD, { ms: 6000 });
    }
  });
  setMode('idle');
  return button;
}

export const join = (before, said) => (before.trim() ? `${before.trim()} ${said}` : said);
