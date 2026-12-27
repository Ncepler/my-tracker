// Math shared by the phone app and the server, so both always agree.

export const NUTRIENTS = ['kcal', 'protein', 'carbs', 'sugar', 'fat', 'fiber', 'sodium'];

export const zero = () => Object.fromEntries(NUTRIENTS.map((k) => [k, 0]));

export function scale(per100, grams) {
  const out = zero();
  for (const k of NUTRIENTS) out[k] = ((per100?.[k] || 0) * (grams || 0)) / 100;
  return out;
}

export function sum(list) {
  const out = zero();
  for (const n of list) for (const k of NUTRIENTS) out[k] += n[k] || 0;
  return out;
}

export const mealTotals = (meal) => sum((meal.items || []).map((i) => scale(i.per100, i.grams)));

// MET values from the Compendium of Physical Activities (rounded).
export const EXERCISE = {
  run: { label: 'Run', met: { light: 8, medium: 9.8, hard: 11.5 }, kmh: 9.5 },
  walk: { label: 'Walk', met: { light: 2.8, medium: 3.5, hard: 4.8 }, kmh: 4.8 },
  lift: { label: 'Lift weights', met: { light: 3.5, medium: 5, hard: 6 } },
  bike: { label: 'Bike', met: { light: 5.8, medium: 7.5, hard: 10 }, kmh: 19 },
  swim: { label: 'Swim', met: { light: 5.8, medium: 7, hard: 9.8 }, kmh: 3 },
  hiit: { label: 'HIIT', met: { light: 6, medium: 8, hard: 11 } },
  sport: { label: 'Sport', met: { light: 5, medium: 7, hard: 9 } },
  yoga: { label: 'Yoga', met: { light: 2.3, medium: 3, hard: 4 } },
  other: { label: 'Other', met: { light: 3, medium: 5, hard: 7 } },
};

/** Estimate calories burned above resting. Distance beats time for running and walking. */
export function estimateBurn({ type, minutes, distanceKm, intensity = 'medium' }, weightKg = 70) {
  const ex = EXERCISE[type] || EXERCISE.other;
  if (distanceKm > 0 && (type === 'run' || type === 'walk')) {
    const perKgKm = type === 'run' ? 0.98 : 0.6;
    return Math.round(perKgKm * weightKg * distanceKm);
  }
  let mins = minutes > 0 ? minutes : 0;
  if (!mins && distanceKm > 0 && ex.kmh) mins = (distanceKm / ex.kmh) * 60;
  const met = ex.met[intensity] || ex.met.medium;
  return Math.round(((met - 1) * 3.5 * weightKg * mins) / 200);
}

/** Daily targets from Mifflin-St Jeor. Never goes below resting burn. */
export function targetsFor(p) {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'female' ? -161 : 5);
  const tdee = bmr * (p.activity || 1.4);
  const teen = p.age < 18;
  const delta = p.goal === 'lose' ? (teen ? -250 : -450) : p.goal === 'gain' ? 300 : 0;
  const kcal = Math.round(Math.max(tdee + delta, bmr) / 10) * 10;
  const protein = Math.round(p.weightKg * (p.goal === 'maintain' ? 1.4 : 1.7));
  const fat = Math.round((kcal * 0.28) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, sugar: Math.round((kcal * 0.1) / 4), fat };
}

export const DEFAULT_SETTINGS = {
  id: 'settings',
  kind: 'settings',
  updatedAt: 0,
  profile: { sex: 'male', age: 17, heightCm: 175, weightKg: 68, activity: 1.55, goal: 'maintain' },
  targets: { kcal: 2000, protein: 110, carbs: 250, sugar: 50, fat: 65 },
  units: 'imperial', // body measurements
  foodUnit: 'g', // kitchen scale
  addBurned: false,
  timezone: 'America/New_York',
  ntfy: { topic: '', enabled: false, lunch: true, dinner: true, summary: true, onLog: false },
};

/** Saved settings over the defaults. Settings saved before the 2000 calorie target move to it once. */
export function mergeSettings(saved) {
  const out = { ...DEFAULT_SETTINGS, ...saved, v: 2 };
  if (!saved?.v && saved?.targets?.kcal === 2400) out.targets = { ...DEFAULT_SETTINGS.targets };
  return out;
}

export function dayKey(date = new Date(), timeZone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function daySummary(records, date) {
  const meals = [], exercise = [];
  for (const r of records) {
    if (r.deleted || r.date !== date) continue;
    if (r.kind === 'meal') meals.push(r);
    else if (r.kind === 'exercise') exercise.push(r);
  }
  meals.sort((a, b) => a.ts - b.ts);
  exercise.sort((a, b) => a.ts - b.ts);
  return {
    meals,
    exercise,
    total: sum(meals.map(mealTotals)),
    burned: exercise.reduce((n, e) => n + (e.kcal || 0), 0),
  };
}

/** The exact label serving of a logged food, or null. Estimated portions don't count. */
export function servingGrams(item) {
  if (item.servingGrams > 0) return item.servingGrams;
  return (item.portions || []).find((p) => /^1 serving/i.test(p.label))?.grams || null;
}

const SODIUM_LIMIT = 2300; // mg a day, the general adult and teen guideline

/**
 * For each food today with a label serving: how many servings, how many more fit the day,
 * and a 0 (red) to 1 (green) score. These rules are where personal goals get tuned.
 */
export function servingReport(day, settings) {
  const foods = new Map();
  for (const meal of day.meals) {
    for (const item of meal.items) {
      const serving = servingGrams(item);
      if (!serving) continue;
      const key = item.foodId || item.name.toLowerCase();
      const seen = foods.get(key) || { name: item.name, serving, per100: item.per100, grams: 0 };
      seen.grams += item.grams;
      foods.set(key, seen);
    }
  }
  const t = settings.targets;
  const budget = t.kcal + (settings.addBurned ? day.burned : 0);
  const limits = [['kcal', 'calories', budget], ['sugar', 'sugar', t.sugar], ['fat', 'fat', t.fat], ['sodium', 'sodium', SODIUM_LIMIT]];

  return [...foods.values()].map(({ name, serving, per100, grams }) => {
    const one = scale(per100, serving);
    const servings = grams / serving;
    // How many more servings until a daily limit is hit. Trace amounts don't limit anything.
    let room = Infinity, limit = 'calories';
    for (const [key, label, max] of limits) {
      if (one[key] < max * 0.05) continue;
      const fits = (max - day.total[key]) / one[key];
      if (fits < room) [room, limit] = [fits, label];
    }
    const kcal = Math.max(one.kcal, 1);
    const sugary = (one.sugar * 4) / kcal > 0.25 && one.sugar >= 8;
    const salty = one.sodium > 600;
    const filling = (one.protein * 4) / kcal >= 0.2 || one.fiber >= 4;
    let score = 0.65;
    if (filling) score += 0.3;
    if (sugary) score -= 0.25;
    if (salty) score -= 0.2;
    if (sugary || salty) score -= Math.max(0, servings - 1) * 0.2;
    if (room < 0) score = Math.min(score, 0.15);
    else if (room < 1) score = Math.min(score, 0.55);
    score = Math.max(0.05, Math.min(score, 0.95));

    const why = room < 0 ? `over your ${limit}` : sugary ? 'high in sugar' : salty ? 'high in sodium' : filling ? 'good protein or fiber' : 'fits your day';
    return { name, serving, servings, room: room === Infinity ? null : room, limit, score, why };
  });
}
