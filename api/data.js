import { requireAuth } from '../lib/auth.js';
import { sync, allRecords, settingsFrom } from '../lib/records.js';
import { send, planPushupWarning } from '../lib/notify.js';
import { daySummary, dayKey } from '../public/js/shared/nutrition.js';

export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.status(200).json({ records: await allRecords() });
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST' });
    const changes = Array.isArray(req.body?.changes) ? req.body.changes : [];
    const records = await sync(changes);
    await afterLog(changes, records).catch((err) => console.error('notify failed', err));
    if (changes.some((c) => c.kind === 'pushups' || c.id === 'settings')) {
      await planPushupWarning(records, settingsFrom(records)).catch((err) => console.error('pushup warning failed', err));
    }
    res.status(200).json({ records });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}

/** Optional push right after a new meal: what's left for the day. */
async function afterLog(changes, records) {
  const settings = settingsFrom(records);
  const { ntfy } = settings;
  if (!ntfy?.enabled || !ntfy.onLog) return;
  const today = dayKey(new Date(), settings.timezone);
  const fresh = changes.find((c) => c.kind === 'meal' && !c.deleted && c.date === today && Date.now() - c.ts < 5 * 60e3 && c.updatedAt - c.ts < 5e3);
  if (!fresh) return;
  const day = daySummary(records, today);
  const left = Math.round(settings.targets.kcal + (settings.addBurned ? day.burned : 0) - day.total.kcal);
  await send({ topic: ntfy.topic, title: `Logged ${fresh.name}`, message: left >= 0 ? `${left} kcal left today.` : `${-left} kcal over today's target.`, tags: ['white_check_mark'] });
}
