// The phone keeps its own copy of everything, then syncs with the server.
import { mergeSettings, dayKey, daySummary } from './shared/nutrition.js';
import { getJson, sendJson, creds } from './api.js';

const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const records = new Map(load('morsel.records', []).map((r) => [r.id, r]));
const dirty = new Set(load('morsel.dirty', []));
const listeners = new Set();
export const state = { date: dayKey(), syncError: '', config: load('morsel.config', {}) };

export const onChange = (fn) => listeners.add(fn);
const changed = () => listeners.forEach((fn) => fn());

function persist() {
  localStorage.setItem('morsel.records', JSON.stringify([...records.values()]));
  localStorage.setItem('morsel.dirty', JSON.stringify([...dirty]));
}

export const uid = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const all = () => [...records.values()];
export const get = (id) => records.get(id);
export const settings = () => mergeSettings({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...records.get('settings') });
export const fasting = (date) => records.get(`fast-${date}`)?.deleted === false;
export const setFasting = (date, on) => save({ id: `fast-${date}`, kind: 'fast', date, ts: Date.now(), deleted: !on });
export const day = (date) => daySummary(all(), date);
export const pending = () => [...dirty].map((id) => records.get(id)).filter(Boolean);

export function save(record) {
  const full = { ...record, updatedAt: Math.max(Date.now(), (records.get(record.id)?.updatedAt || 0) + 1) };
  records.set(full.id, full);
  dirty.add(full.id);
  persist();
  changed();
  scheduleSync();
  return full;
}

export const saveSettings = (patch) => save({ ...settings(), ...patch });

export function remove(id) {
  const r = records.get(id);
  if (r) save({ ...r, deleted: true });
}
export function restore(id) {
  const r = records.get(id);
  if (r) save({ ...r, deleted: false });
}

export function logWeight(kg, date = dayKey(), time) {
  // Every weigh-in is its own point on the graph. A past day with no time given gets noon.
  const ts = time ? new Date(`${date}T${time}`).getTime() : date === dayKey() ? Date.now() : new Date(`${date}T12:00`).getTime();
  save({ id: uid('weight'), kind: 'weight', date, ts, kg });
  if (date === dayKey()) saveSettings({ profile: { ...settings().profile, weightKg: kg } });
}

export function streak() {
  const days = new Set(all().filter((r) => r.kind === 'meal' && !r.deleted).map((r) => r.date));
  const cursor = new Date();
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(cursor))) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

let timer, running, again = false;
function scheduleSync() {
  clearTimeout(timer);
  timer = setTimeout(sync, 600);
}

export async function sync() {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      const changes = pending();
      const data = changes.length ? await sendJson('POST', '/api/data', { changes }) : await getJson('/api/data');
      let moved = false;
      for (const r of data.records) {
        const mine = records.get(r.id);
        if (!mine || r.updatedAt > mine.updatedAt) {
          records.set(r.id, r);
          moved = true;
        }
      }
      for (const sent of changes) if (records.get(sent.id)?.updatedAt === sent.updatedAt) dirty.delete(sent.id);
      const hadError = state.syncError;
      state.syncError = '';
      persist();
      if (moved || hadError) changed();
    } catch (err) {
      const fresh = state.syncError !== err.message;
      state.syncError = err.message;
      if (fresh) changed();
    }
  })().finally(() => {
    running = null;
    if (again) {
      again = false;
      scheduleSync();
    }
  });
  return running;
}

export async function loadConfig() {
  const { token, ...config } = await getJson('/api/config');
  // Signed in by cookie after the phone forgot: put the token back.
  if (token && !creds.passcode) creds.passcode = token;
  state.config = config;
  localStorage.setItem('morsel.config', JSON.stringify(state.config));
  return state.config;
}

// ---- photos (kept on this phone only, so the chat can show and resend them) ----
const idb = new Promise((resolve, reject) => {
  const open = indexedDB.open('morsel', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('photos');
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
async function tx(mode, fn) {
  const db = await idb;
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction('photos', mode).objectStore('photos'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const putPhoto = (id, photo) => tx('readwrite', (s) => s.put(photo, id));
export const getPhoto = (id) => tx('readonly', (s) => s.get(id)).catch(() => null);

export async function shrink(dataUrl, max, quality) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}

/** Shrinks a camera photo: one copy for Claude, one small one to keep. */
export async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const draw = (max, quality) => {
    const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  };
  const id = uid('p');
  await putPhoto(id, { full: draw(1280, 0.8), thumb: draw(360, 0.7) });
  bitmap.close();
  return id;
}

/** Photos are only needed until the chat is done with them. Everything else is thrown away. */
export async function prunePhotos(keep) {
  const wanted = new Set(keep);
  const keys = await tx('readonly', (s) => s.getAllKeys()).catch(() => []);
  for (const key of keys) if (!wanted.has(key)) await tx('readwrite', (s) => s.delete(key)).catch(() => {});
}
