import Anthropic from '@anthropic-ai/sdk';
import { requireAuth } from '../lib/auth.js';
import { readWorkout } from '../lib/liftoff.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!(await requireAuth(req, res))) return;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(400).json({ error: 'Set ANTHROPIC_API_KEY in Vercel, then redeploy.' });
  const { images, today = '', unit = 'lbs' } = req.body || {};
  if (!Array.isArray(images) || !images.length || images.length > 8) return res.status(400).json({ error: 'Send 1 to 8 screenshots.' });
  try {
    res.status(200).json(await readWorkout({ apiKey, images, today: String(today).slice(0, 10), unit }));
  } catch (err) {
    console.error(err);
    const message = err instanceof Anthropic.APIError ? `Claude error ${err.status || ''}. Try again.` : err.message;
    res.status(502).json({ error: message });
  }
}
