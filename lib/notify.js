import { daySummary, dayKey } from '../public/js/shared/nutrition.js';

const SERVER = () => (process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/$/, '');

export async function send({ topic, title, message, tags, click }) {
  if (!/^[\w-]{6,64}$/.test(topic || '')) throw new Error('The ntfy topic needs 6 to 64 letters, numbers, dashes or underscores.');
  const res = await fetch(SERVER(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, title, message, tags, ...(click ? { click } : {}) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`ntfy answered ${res.status}`);
}

/** The reminder for a time of day, or null when there's nothing worth saying. */
export function reminder(slot, records, settings, now = new Date()) {
  // A late-firing evening job can land after midnight; step back so it reports the right day.
  const date = dayKey(slot === 'summary' ? new Date(now.getTime() - 3 * 3600e3) : now, settings.timezone);
  const day = daySummary(records, date);
  const t = settings.targets;
  const eaten = Math.round(day.total.kcal);
  const budget = t.kcal + (settings.addBurned ? day.burned : 0);
  const has = (type) => day.meals.some((m) => m.mealType === type);
  if (slot === 'lunch') {
    if (has('lunch')) return null;
    return { title: 'Lunch', message: 'Snap your lunch before you eat it.', tags: ['fork_and_knife'] };
  }
  if (slot === 'dinner') {
    if (has('dinner')) return null;
    return { title: 'Dinner', message: `${Math.max(0, budget - eaten)} kcal and ${Math.max(0, Math.round(t.protein - day.total.protein))} g protein to go.`, tags: ['plate_with_cutlery'] };
  }
  if (!day.meals.length && !day.exercise.length) return { title: 'Nothing logged today', message: 'You can still add it from memory.', tags: ['memo'] };
  return {
    title: 'Today',
    message: `${eaten} of ${budget} kcal. Protein ${Math.round(day.total.protein)}/${t.protein} g, carbs ${Math.round(day.total.carbs)} g, sugar ${Math.round(day.total.sugar)} g.${day.burned ? ` Exercise ${day.burned} kcal.` : ''}`,
    tags: ['bar_chart'],
  };
}
