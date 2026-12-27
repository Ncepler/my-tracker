import { readJson, updateJson } from './store.js';
import { mergeSettings } from '../public/js/shared/nutrition.js';

const KEY = 'morsel/data.json';
const EMPTY = { records: {} };
const KINDS = new Set(['meal', 'exercise', 'weight', 'settings', 'food', 'sleep', 'water', 'asleep', 'pushups', 'todo', 'feel', 'fast', 'recipe']);

export const valid = (r) =>
  r && typeof r.id === 'string' && /^[\w:-]{1,64}$/.test(r.id) && KINDS.has(r.kind) && Number.isFinite(r.updatedAt);

/** Newest edit wins, record by record. Deletes are records with deleted: true. */
export async function sync(changes = []) {
  const incoming = changes.filter(valid);
  const data = await updateJson(KEY, EMPTY, (current) => {
    let dirty = false;
    const records = { ...current.records };
    for (const r of incoming) {
      if (!records[r.id] || r.updatedAt > records[r.id].updatedAt) {
        records[r.id] = r;
        dirty = true;
      }
    }
    return dirty ? { ...current, records } : current;
  });
  return Object.values(data.records);
}

export async function allRecords() {
  return Object.values((await readJson(KEY, EMPTY)).records);
}

export const settingsFrom = (records) => mergeSettings(records.find((r) => r.id === 'settings'));
