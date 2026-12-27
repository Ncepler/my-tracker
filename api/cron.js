import { same } from '../lib/auth.js';
import { allRecords, settingsFrom } from '../lib/records.js';
import { send, reminder, planPushupWarning } from '../lib/notify.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(req.headers.authorization || '', `Bearer ${secret}`)) return res.status(401).json({ error: 'Not allowed' });
  const slot = new URL(req.url, 'http://x').searchParams.get('slot');
  if (!['lunch', 'dinner', 'summary'].includes(slot)) return res.status(400).json({ error: 'Unknown slot' });
  try {
    const records = await allRecords();
    const settings = settingsFrom(records);
    // Every daily run (re)books tonight's pushup warning, so it exists even if nothing was logged.
    await planPushupWarning(records, settings).catch((err) => console.error('pushup warning failed', err));
    const note = settings.ntfy.enabled && settings.ntfy[slot] ? reminder(slot, records, settings) : null;
    if (note) await send({ topic: settings.ntfy.topic, ...note });
    res.status(200).json({ sent: Boolean(note) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}
