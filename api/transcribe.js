// Speech to text with Whisper on Groq (free tier).
import { requireAuth } from '../lib/auth.js';

const TYPES = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/mpeg': 'mp3' };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!(await requireAuth(req, res))) return;
  const key = process.env.GROQ_API_KEY || req.headers['x-groq-key'];
  if (!key) return res.status(400).json({ error: 'No Groq key yet. Add one in Settings.' });
  const match = /^data:(audio\/[\w.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.audio || '');
  const ext = match && TYPES[match[1]];
  if (!ext) return res.status(400).json({ error: "That recording didn't come through." });

  const form = new FormData();
  form.append('file', new Blob([Buffer.from(match[2], 'base64')], { type: match[1] }), `note.${ext}`);
  form.append('model', 'whisper-large-v3-turbo');
  form.append('prompt', 'A food and exercise log: grams, ounces, tablespoon, protein, calories, ran a 5K, lifted weights.');
  try {
    const out = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(60000) });
    if (out.status === 401) return res.status(400).json({ error: 'The Groq key was rejected.' });
    if (out.status === 429) return res.status(429).json({ error: "You've hit Groq's free limit for now. Use your keyboard's mic or try later." });
    if (!out.ok) return res.status(502).json({ error: `Groq answered ${out.status}` });
    res.status(200).json({ text: String((await out.json()).text || '').trim() });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Couldn't reach the speech service." });
  }
}
