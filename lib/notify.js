import { daySummary, dayKey } from '../public/js/shared/nutrition.js';
import { PUSHUP_GOAL, totalReps, zonedTime } from '../public/js/shared/pushups.js';

const SERVER = () => (process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/$/, '');

export async function send({ topic, title, message, tags, click, delay, sequence_id }) {
  if (!/^[\w-]{6,64}$/.test(topic || '')) throw new Error('The ntfy topic needs 6 to 64 letters, numbers, dashes or underscores.');
  const res = await fetch(SERVER(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, title, message, tags, click, delay, sequence_id }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`ntfy answered ${res.status}`);
}

/** ntfy holds the 11:30pm pushup warning, so it arrives on time. Sending again replaces it; reaching the goal cancels it. */
export async function planPushupWarning(records, settings, now = new Date()) {
  const { ntfy } = settings;
  if (!/^[\w-]{6,64}$/.test(ntfy?.topic || '')) return;
  const zone = settings.timezone || 'America/New_York';
  const date = dayKey(now, zone);
  const at = zonedTime(date, 23, 30, zone);
  if (at - now.getTime() < 60e3) return; // too late to schedule, or it has already gone out
  const id = `pushups-${date}`;
  const left = PUSHUP_GOAL - totalReps(records.find((r) => r.id === id));
  if (left <= 0 || !ntfy.enabled || ntfy.pushups === false) {
    const res = await fetch(`${SERVER()}/${ntfy.topic}/${id}`, { method: 'DELETE', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`ntfy answered ${res.status}`);
    return;
  }
  await send({ topic: ntfy.topic, sequence_id: id, delay: String(Math.round(at / 1000)), title: '30 minutes left for pushups', message: `You have 30 minutes left to do your pushups. ${left} to go.`, tags: ['muscle'] });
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
