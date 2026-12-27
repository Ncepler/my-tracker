// Recovery ideas and the health report. Plain rules, so they're easy to tune to personal goals.
import { daySummary, EXERCISE, servingGrams, scale } from './nutrition.js';

/** Minutes a logged exercise took, worked out from distance or calories if not given. */
export function activeMinutes(e) {
  if (e.minutes > 0) return e.minutes;
  const kmh = EXERCISE[e.exercise]?.kmh;
  if (e.distanceKm > 0 && kmh) return (e.distanceKm / kmh) * 60;
  return (e.kcal || 0) / 7;
}

const ENDURANCE = new Set(['run', 'bike', 'swim', 'hiit', 'sport']);

/**
 * What to eat for the day's training. Evidence is labelled Strong, Some or Early.
 * Nothing here is a supplement a teenager shouldn't take on their own.
 */
export function recoveryTips(day, settings) {
  if (!day.exercise.length) return [];
  const kg = settings.profile.weightKg;
  const lifted = day.exercise.some((e) => e.exercise === 'lift' || e.exercise === 'hiit');
  const cardio = day.exercise.filter((e) => ENDURANCE.has(e.exercise));
  const cardioMin = cardio.reduce((n, e) => n + activeMinutes(e), 0);
  const hard = day.exercise.some((e) => e.intensity === 'hard');
  const long = cardioMin >= 60 || (hard && cardioMin >= 30);
  const proteinLeft = Math.max(0, Math.round(settings.targets.protein - day.total.protein));
  const tips = [];
  const add = (title, food, why, evidence) => tips.push({ title, food, why, evidence });

  add(`About ${Math.round(kg * 0.3)} g protein soon`, 'Greek yogurt, chocolate milk, eggs or chicken',
    `Muscle repair.${proteinLeft ? ` You have ${proteinLeft} g left today.` : ' You already hit today’s protein.'}`, 'Strong');
  if (cardioMin >= 30) add(`Refill carbs: about ${Math.round(kg * (long ? 1 : 0.6))} g`, 'Rice, a bagel, potatoes, fruit', 'Restores the fuel your muscles just used.', 'Strong');
  if (long || (hard && cardioMin >= 20)) add('Salt and fluids', 'Water plus something salty: pretzels, broth, salted rice', 'Replaces what you sweated out.', 'Strong');
  if (long || (hard && lifted)) add('Tart cherry juice', 'About 8 oz (240 ml) today and tomorrow', 'May ease soreness after hard sessions. It adds sugar, so count it.', 'Some');
  if (lifted) add('Cottage cheese before bed', 'About 1 cup, or a casein shake', 'Slow protein that keeps repair going overnight.', 'Some');
  if (cardioMin >= 20) add('Beets or arugula before your next run', 'Beet juice or roasted beets 2–3 hours ahead', 'Natural nitrates can make steady effort feel a bit easier.', 'Some');
  if (cardio.some((e) => e.exercise === 'run' || e.exercise === 'sport')) add('Gelatin with orange before impact work', '10–15 g gelatin plus vitamin C, 45 minutes before', 'May support tendons. Research is still early.', 'Early');
  return tips;
}

const clamp = (n) => Math.round(Math.max(0, Math.min(n, 100)));
const avg = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const shift = (date, by) => new Date(Date.parse(`${date}T12:00:00Z`) + by * 864e5).toISOString().slice(0, 10);

/** The last 7 days: what helps, what hurts, and one score from whatever has been logged. */
export function healthReport(records, settings, today) {
  const live = records.filter((r) => !r.deleted);
  const t = settings.targets;
  const teen = settings.profile.age < 18;
  // Today is still in progress, so it only counts when it's all there is.
  let dates = Array.from({ length: 7 }, (_, i) => shift(today, -i - 1));
  if (!live.some((r) => dates.includes(r.date) && r.kind !== 'settings')) dates = [today];
  const days = dates.map((date) => ({ date, ...daySummary(live, date) }));
  // A day with one snack logged says nothing about how much was really eaten.
  const fed = days.filter((d) => d.meals.length >= 2 || d.total.kcal >= 1000 || live.some((r) => r.id === `fast-${d.date}`));
  const factors = [];
  const add = (key, label, score, detail, weight) => factors.push({ key, label, score: clamp(score), detail, weight });

  const nights = live.filter((r) => r.kind === 'sleep' && (dates.includes(r.date) || r.date === today));
  if (nights.length) {
    const hours = avg(nights.map((n) => n.hours));
    const [low, high] = teen ? [8, 10] : [7, 9];
    add('sleep', 'Sleep', hours < low ? 100 - (low - hours) * 30 : hours > high + 1 ? 75 : 100,
      `${hours.toFixed(1)} h a night (aim ${low}–${high})`, 3);
  }
  if (fed.length) {
    const mean = (k) => avg(fed.map((d) => d.total[k]));
    const budget = avg(fed.map((d) => t.kcal + (settings.addBurned ? d.burned : 0)));
    const ratio = mean('kcal') / budget;
    add('kcal', ratio < 0.85 ? 'Eating too little' : ratio > 1.15 ? 'Eating over' : 'Calories', 100 - Math.max(0, Math.abs(ratio - 1) - 0.1) * 300,
      `${Math.round(mean('kcal'))} a day of ${Math.round(budget)}`, 2);
    add('protein', 'Protein', (mean('protein') / t.protein) * 110, `${Math.round(mean('protein'))} g of ${t.protein} g`, 2);
    add('sugar', 'Sugar', 100 - Math.max(0, mean('sugar') / t.sugar - 1) * 120, `${Math.round(mean('sugar'))} g, limit ${t.sugar} g`, 2);
    const fiber = Math.round((t.kcal / 1000) * 14);
    add('fiber', 'Fiber', (mean('fiber') / fiber) * 100, `${Math.round(mean('fiber'))} g of about ${fiber} g`, 1);
    add('sodium', 'Sodium', 100 - Math.max(0, mean('sodium') / 2300 - 1) * 120, `${Math.round(mean('sodium'))} mg, limit 2300 mg`, 1);
  }
  const sessions = live.filter((r) => r.kind === 'exercise');
  if (sessions.length) {
    // Count from the first thing ever logged, so a new user isn't marked down for days before that.
    const first = live.filter((r) => r.date).map((r) => r.date).sort()[0];
    const span = dates.filter((d) => d >= first);
    if (span.length) {
      const minutes = sessions.filter((e) => span.includes(e.date)).reduce((n, e) => n + activeMinutes(e), 0) / span.length;
      const goal = teen ? 60 : 22;
      add('activity', 'Exercise', (minutes / goal) * 100, `${Math.round(minutes)} active min a day (aim ${goal})`, 3);
    }
  }
  const water = live.filter((r) => r.kind === 'water' && dates.includes(r.date));
  if (water.length) add('water', 'Water', (avg(water.map((w) => w.ml)) / 2000) * 100, `${(avg(water.map((w) => w.ml)) / 1000).toFixed(1)} L of drinks a day (aim 2 L)`, 1);

  // Which single food brought the most sugar and the most protein.
  const top = (key) => {
    const by = new Map();
    for (const d of days) for (const m of d.meals) for (const i of m.items) by.set(i.name, (by.get(i.name) || 0) + scale(i.per100, i.grams)[key]);
    const all = [...by.values()].reduce((a, b) => a + b, 0);
    const [name, amount] = [...by].sort((a, b) => b[1] - a[1])[0] || [];
    return amount >= 5 ? { name, share: Math.round((amount / all) * 100) } : null;
  };

  const weight = factors.reduce((n, f) => n + f.weight, 0);
  return {
    score: factors.length >= 3 ? Math.round(factors.reduce((n, f) => n + f.score * f.weight, 0) / weight) : null,
    factors,
    helping: factors.filter((f) => f.score >= 80),
    okay: factors.filter((f) => f.score >= 60 && f.score < 80),
    hurting: factors.filter((f) => f.score < 60).sort((a, b) => a.score - b.score),
    topSugar: top('sugar'),
    topProtein: top('protein'),
    daysLogged: fed.length,
    todayOnly: dates[0] === today,
  };
}
