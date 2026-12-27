// The phone keeps its own copy of everything, then syncs with the server.
import { DEFAULT_SETTINGS, dayKey, daySummary } from './shared/nutrition.js';
import { getJson, sendJson, getBlob } from './api.js';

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
export const settings = () => ({ ...DEFAULT_SETTINGS, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...records.get('settings') });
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

export function logWeight(kg, date = dayKey()) {
  save({ id: `weight_${date}`, kind: 'weight', date, ts: Date.now(), kg });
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
      // After the log itself, so a photo problem never holds up the backup.
      await uploadPhotos().catch((err) => console.warn('photo upload will retry', err));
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
  state.config = await getJson('/api/config');
  localStorage.setItem('morsel.config', JSON.stringify(state.config));
  return state.config;
}

// ---- photos (IndexedDB, mirrored to Blob) ----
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

/** Marks a photo as worth keeping: it belongs to a logged meal. */
export function queuePhoto(id) {
  localStorage.setItem('morsel.uploads', JSON.stringify([...new Set([...load('morsel.uploads', []), id])]));
}
async function uploadPhotos() {
  for (const id of load('morsel.uploads', [])) {
    const photo = await getPhoto(id);
    if (photo?.thumb) await sendJson('PUT', `/api/photo?id=${id}`, { data: photo.thumb });
    localStorage.setItem('morsel.uploads', JSON.stringify(load('morsel.uploads', []).filter((x) => x !== id)));
  }
}

export async function thumbFor(id) {
  const local = await getPhoto(id);
  if (local?.thumb) return local.thumb;
  try {
    const blob = await getBlob(`/api/photo?id=${id}`);
    const thumb = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
    await putPhoto(id, { thumb });
    return thumb;
  } catch {
    return null;
  }
}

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
