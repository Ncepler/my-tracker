import { requireAuth } from '../lib/auth.js';
import { send } from '../lib/notify.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!(await requireAuth(req, res))) return;
  try {
    await send({ topic: req.body?.topic, title: 'Notifications are on', message: 'Reminders will show up here.', tags: ['wave'] });
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}
