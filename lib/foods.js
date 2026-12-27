// Food lookup: USDA's databases are bundled with the app. Open Food Facts fills the gaps.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let cache;

function db() {
  if (cache) return cache;
  const rows = JSON.parse(gunzipSync(readFileSync(path.join(here, '..', 'data', 'foods.json.gz'))));
  const list = rows.map(([id, name, kcal, protein, carbs, sugar, fat, fiber, sodium, portions, src]) => ({
    food: {
      id,
      name,
      source: 'USDA',
      per100: { kcal, protein, carbs, sugar, fat, fiber, sodium },
      portions: portions.map(([label, grams]) => ({ label, grams })),
    },
    words: tokens(name),
    src,
  }));
  cache = { list, byId: new Map(list.map((x) => [x.food.id, x.food])) };
  return cache;
}

const stem = (w) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/(oes)$/, 'o').replace(/([^s])s$/, '$1') : w);
const STOP = new Set(['a', 'an', 'the', 'of', 'with', 'and', 'or', 'in', 'on']);

export function tokens(text) {
  return String(text).toLowerCase().split(/[^a-z0-9%]+/).filter((w) => w && !STOP.has(w)).map(stem);
}

export function searchLocal(query, limit = 20) {
  const q = tokens(query);
  if (!q.length) return [];
  const scored = [];
  for (const item of db().list) {
    let score = 0, matched = 0;
    for (const term of q) {
      const at = item.words.indexOf(term);
      if (at >= 0) score += 10 - Math.min(at, 6);
      else if (term.length >= 3 && item.words.some((w) => w.startsWith(term))) score += 3;
      else continue;
      matched++;
    }
    if (matched < q.length) continue;
    if (item.words[0] === q[0]) score += 8;
    if (item.src === 'd') score += 4; // "foods as eaten" survey data suits logging best
    if (item.words.includes('nfs') || item.words.includes('raw')) score += 1.5;
    if (item.words.some((w) => w.startsWith('glutinou')) && !q.some((w) => w.startsWith('glutinou'))) score -= 6; // sticky rice is rarely meant
    if (item.words.includes('no') && item.words.includes('added')) score += 2; // the plain version first
    score -= item.words.length * 0.6;
    scored.push([score, item.food]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}

const UA = { 'User-Agent': 'Morsel/1.0 (personal calorie tracker)' };

async function getJson(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(9000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Food service answered ${res.status}`);
  return res.json();
}

const n = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : 0);
const OFF_FIELDS = 'code,product_name,brands,nutriments,serving_quantity,serving_size,product_quantity';

export function fromOff(p) {
  const x = p?.nutriments || {};
  const kcal = x['energy-kcal_100g'] ?? (x.energy_100g != null ? x.energy_100g / 4.184 : null);
  if (kcal == null || !p.code) return null;
  const portions = [];
  if (Number(p.serving_quantity) > 0) portions.push({ label: `1 serving${p.serving_size ? ` (${p.serving_size})` : ''}`.slice(0, 40), grams: n(p.serving_quantity) });
  if (Number(p.product_quantity) > 0 && Number(p.product_quantity) < 2000) portions.push({ label: 'whole package', grams: n(p.product_quantity) });
  return {
    id: `off${p.code}`,
    name: [p.product_name || 'Unnamed product', p.brands?.split(',')[0]].filter(Boolean).join(', '),
    source: 'Open Food Facts',
    barcode: p.code,
    per100: {
      kcal: n(kcal), protein: n(x.proteins_100g), carbs: n(x.carbohydrates_100g), sugar: n(x.sugars_100g),
      fat: n(x.fat_100g), fiber: n(x.fiber_100g), sodium: Math.round((Number(x.sodium_100g) || 0) * 1000),
    },
    portions,
  };
}

// USDA Branded Foods: one tab-separated line per barcode, kept in memory as text and scanned.
let branded;
function brandedText() {
  if (branded === undefined) {
    try {
      const text = `\n${gunzipSync(readFileSync(path.join(here, '..', 'data', 'branded.tsv.gz'))).toString('latin1')}`;
      branded = { text, lower: text.toLowerCase() };
      if (branded.lower.length !== text.length) branded.lower = text.replace(/[A-Z]+/g, (m) => m.toLowerCase());
    } catch (err) {
      console.error('branded foods unavailable', err.message);
      branded = null;
    }
  }
  return branded;
}

const lineAt = (start) => {
  const end = branded.text.indexOf('\n', start);
  return branded.text.slice(start, end < 0 ? undefined : end);
};

// USDA writes most product names in capitals.
const titled = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : s);

function fromBranded(line) {
  const [code, , name, brand, kcal, protein, carbs, sugar, fat, fiber, sodium, grams, serving] = line.split('\t');
  return {
    id: `b${code}`,
    name: brand ? `${titled(name)}, ${titled(brand)}` : titled(name),
    source: 'USDA Branded',
    barcode: code,
    per100: { kcal: +kcal, protein: +protein, carbs: +carbs, sugar: +sugar, fat: +fat, fiber: +fiber, sodium: Math.round(+sodium) },
    portions: +grams > 0 ? [{ label: `1 serving${serving ? ` (${serving})` : ''}`.slice(0, 40), grams: +grams }] : [],
  };
}

export function brandedByCode(code) {
  const bare = String(code).replace(/^0+/, '');
  if (!/^\d{6,14}$/.test(bare) || !brandedText()) return null;
  const at = branded.text.indexOf(`\n${bare}\t`);
  return at < 0 ? null : fromBranded(lineAt(at + 1));
}

export function searchBranded(query, limit = 20) {
  const terms = tokens(query);
  if (!terms.length || !brandedText()) return [];
  const { lower } = branded;
  const anchor = terms.reduce((a, b) => (b.length > a.length ? b : a));
  const found = [];
  for (let at = lower.indexOf(anchor); at >= 0 && found.length < 4000; ) {
    const start = lower.lastIndexOf('\n', at) + 1;
    let end = lower.indexOf('\n', at);
    if (end < 0) end = lower.length;
    const [, , name, brand] = lower.slice(start, end).split('\t');
    const words = `${name} ${brand || ''}`;
    if (brand !== undefined && terms.every((t) => words.includes(t))) {
      const own = tokens(words);
      const exact = terms.filter((t) => own.includes(t)).length;
      found.push([exact * 10 - own.length, start]);
    }
    at = lower.indexOf(anchor, end);
  }
  const seen = new Set();
  const out = [];
  for (const [, start] of found.sort((a, b) => b[0] - a[0])) {
    const food = fromBranded(lineAt(start));
    const key = `${food.name.toLowerCase()}|${food.per100.kcal}`;
    if (seen.has(key)) continue; // same product in another package size
    seen.add(key);
    out.push(food);
    if (out.length >= limit) break;
  }
  return out;
}

async function searchOff(query, limit) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=${limit}&sort_by=unique_scans_n&fields=${OFF_FIELDS}&search_terms=${encodeURIComponent(query)}`;
  return ((await getJson(url))?.products || []).map(fromOff).filter(Boolean);
}

/** USDA's branded list first (instant), Open Food Facts when that comes up short. */
export async function searchPackaged(query, limit = 20) {
  const local = searchBranded(query, limit);
  if (local.length >= 5) return local;
  try {
    return [...local, ...(await searchOff(query, limit))];
  } catch {
    if (local.length) return local;
    throw new Error('Nothing in the built-in list, and the online search is busy. Try again in a minute, or scan the barcode.');
  }
}

/** Accepts plain digits, or the text inside a QR code that carries a product number. */
export function parseCode(text) {
  const s = String(text || '').trim();
  const link = s.match(/\/(?:01|gtin)\/(\d{8,14})(?:\D|$)/i) || s.match(/\(01\)(\d{14})/);
  const digits = link ? link[1] : /^[\d\s-]+$/.test(s) ? s.replace(/\D/g, '') : '';
  return digits.length >= 6 && digits.length <= 14 ? digits : null;
}

export async function lookupBarcode(text) {
  const code = parseCode(text);
  if (!code) return null;
  const local = brandedByCode(code);
  if (local) return local;
  const bare = code.replace(/^0+/, '');
  const variants = [...new Set([code, bare.padStart(12, '0'), bare.padStart(13, '0')])];
  let failure;
  for (const v of variants) {
    try {
      const data = await getJson(`https://world.openfoodfacts.org/api/v2/product/${v}.json?fields=${OFF_FIELDS}`);
      const food = data?.status === 1 ? fromOff({ ...data.product, code: data.product.code || v }) : null;
      if (food) return food;
    } catch (err) {
      failure = err;
    }
  }
  if (failure) throw failure;
  return null;
}

export async function getFood(id) {
  if (!id) return null;
  if (id.startsWith('u')) return db().byId.get(id) || null;
  if (id.startsWith('off')) return lookupBarcode(id.slice(3));
  if (id.startsWith('b')) return brandedByCode(id.slice(1));
  return null;
}

export const foodCount = () => db().list.length;
