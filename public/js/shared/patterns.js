// What tends to go with what: one row per day, then compare the higher days with the lower ones.
import { daySummary, dayKey } from './nutrition.js';

export const MIN_PAIRS = 8;
const LB = 2.20462;
const nextDay = (key) => {
  const d = new Date(`${key}T12:00`);
  d.setDate(d.getDate() + 1);
  return dayKey(d);
};
/** Hours since midnight, but only if the time is from that day (not typed in later). */
export const hourOn = (ts, date) => (ts && dayKey(new Date(ts)) === date ? new Date(ts).getHours() + new Date(ts).getMinutes() / 60 : null);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

export function dayTable(records, settings, today = dayKey()) {
  const live = records.filter((r) => !r.deleted);
  const byId = new Map(live.map((r) => [r.id, r]));
  const imperial = settings.units === 'imperial';
  const dates = [...new Set(live.filter((r) => r.date && ['meal', 'weight', 'sleep', 'exercise', 'feel', 'fast'].includes(r.kind)).map((r) => r.date))].sort();
  const weighIn = new Map(); // first of each day
  for (const w of live.filter((r) => r.kind === 'weight').sort((a, b) => a.ts - b.ts)) if (!weighIn.has(w.date)) weighIn.set(w.date, w);
  const answer = (date, key) => live.find((r) => r.kind === 'feel' && r.scope === 'day' && r.date === date && r.answers?.[key])?.answers[key];
  const scaleOf = { Low: 1, Normal: 2, High: 3, Bad: 1, Okay: 2, Good: 3 };

  return dates.map((date) => {
    const day = daySummary(live, date);
    const fasted = byId.has(`fast-${date}`);
    // A day with hardly anything logged was probably only half logged. Today isn't over yet.
    const whole = date < today && (fasted || day.total.kcal >= 800);
    const times = day.meals.map((m) => hourOn(m.ts, date)).filter((t) => t != null);
    const grams = day.meals.reduce((n, m) => n + m.items.reduce((g, i) => g + (i.grams || 0), 0), 0);
    const w = weighIn.get(date), after = weighIn.get(nextDay(date));
    const a = w && hourOn(w.ts, date), b = after && hourOn(after.ts, after.date);
    // Weight swings through the day, so only compare weigh-ins taken at about the same time.
    const change = a != null && b != null && Math.abs(a - b) <= 3 ? (after.kg - w.kg) * (imperial ? LB : 1) : null;
    const next = daySummary(live, nextDay(date));
    return {
      date,
      weight: w ? w.kg * (imperial ? LB : 1) : null,
      weighedAt: a ?? null,
      kcal: whole ? day.total.kcal : null,
      grams: whole ? grams : null,
      protein: whole ? day.total.protein : null,
      carbs: whole ? day.total.carbs : null,
      sugar: whole ? day.total.sugar : null,
      firstMeal: times.length ? Math.min(...times) : null,
      lastMeal: whole && times.length ? Math.max(...times) : null,
      burned: whole ? day.burned : null,
      sleepBefore: byId.get(`sleep-${date}`)?.hours ?? null,
      sleepAfter: byId.get(`sleep-${nextDay(date)}`)?.hours ?? null,
      change,
      nextKcal: nextDay(date) < today && next.total.kcal >= 800 ? next.total.kcal : null,
      energyNext: scaleOf[answer(nextDay(date), 'energy')] ?? null,
      energy: scaleOf[answer(date, 'energy')] ?? null,
      mood: scaleOf[answer(date, 'mood')] ?? null,
    };
  });
}

const DRIVERS = [
  ['kcal', 'you ate more calories', (v) => `${Math.round(v)} kcal`],
  ['grams', 'you ate more food by weight', (v) => `${Math.round(v)} g of food`],
  ['protein', 'you ate more protein', (v) => `${Math.round(v)} g protein`],
  ['carbs', 'you ate more carbs', (v) => `${Math.round(v)} g carbs`],
  ['sugar', 'you ate more sugar', (v) => `${Math.round(v)} g sugar`],
  ['lastMeal', 'you ate later', (v) => `last food at ${clock(v)}`],
  ['burned', 'you exercised more', (v) => `${Math.round(v)} kcal burned`],
  ['sleepBefore', 'you slept longer the night before', (v) => `${v.toFixed(1)} h sleep`],
];
export const clock = (hours) => {
  const minutes = Math.round(hours * 60);
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
const signed = (n, unit) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)} ${unit}`;

/** outcome: what it's called, the smallest gap worth mentioning, and how to say a group's average. */
const outcomes = (unit) => [
  ['change', 'your weight by the next weigh-in', unit === 'lb' ? 0.4 : 0.2, (v) => signed(v, unit)],
  ['sleepAfter', 'your sleep that night', 0.4, (v) => `${v.toFixed(1)} h`],
  ['nextKcal', 'how much you ate the next day', 150, (v) => `${Math.round(v)} kcal`],
  ['energyNext', 'your energy the next day', 0.3, (v) => `${v.toFixed(1)} out of 3`],
  ['energy', 'your energy that day', 0.3, (v) => `${v.toFixed(1)} out of 3`],
  ['mood', 'your mood that day', 0.3, (v) => `${v.toFixed(1)} out of 3`],
];

/** The links strong enough to mention, clearest first, and how close the others are to being checked. */
export function findPatterns(rows, unit = 'lb') {
  const found = [];
  let most = 0;
  for (const [out, outName, smallest, say] of outcomes(unit)) {
    for (const [key, driver, describe] of DRIVERS) {
      const pairs = rows.filter((r) => r[key] != null && r[out] != null).sort((a, b) => a[key] - b[key]);
      most = Math.max(most, pairs.length);
      if (pairs.length < MIN_PAIRS) continue;
      const half = Math.floor(pairs.length / 2);
      const low = pairs.slice(0, half), high = pairs.slice(-half);
      const x = pairs.map((r) => r[key]), y = pairs.map((r) => r[out]);
      const mx = mean(x), my = mean(y);
      const spread = Math.sqrt(x.reduce((n, v) => n + (v - mx) ** 2, 0) * y.reduce((n, v) => n + (v - my) ** 2, 0));
      const r = spread ? x.reduce((n, v, i) => n + (v - mx) * (y[i] - my), 0) / spread : 0;
      const top = mean(high.map((d) => d[out])), bottom = mean(low.map((d) => d[out]));
      // Fewer days need a stronger link, or chance alone would fill the page.
      if (Math.abs(r) < Math.max(0.35, 2 / Math.sqrt(pairs.length)) || Math.abs(top - bottom) < smallest) continue;
      found.push({
        key: `${key}-${out}`,
        out,
        driver,
        title: `When ${driver}, ${outName} was ${top > bottom ? 'higher' : 'lower'}`,
        high: { label: describe(mean(high.map((d) => d[key]))), value: say(top) },
        low: { label: describe(mean(low.map((d) => d[key]))), value: say(bottom) },
        days: pairs.length,
        strength: Math.abs(r),
      });
    }
  }
  // Days with more calories have more carbs, sugar and so on too: one card per outcome, the rest named on it.
  const best = new Map();
  for (const p of found.sort((a, b) => Math.round(b.strength * 100) - Math.round(a.strength * 100))) {
    const first = best.get(p.out);
    if (first) first.also.push(p.driver.replace(/^you /, ''));
    else best.set(p.out, { ...p, also: [] });
  }
  return { found: [...best.values()], most };
}
