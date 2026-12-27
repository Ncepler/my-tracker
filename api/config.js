import { requireAuth } from '../lib/auth.js';
import { foodCount } from '../lib/foods.js';

export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  res.status(200).json({
    serverKey: Boolean(process.env.ANTHROPIC_API_KEY),
    storage: Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) || !process.env.VERCEL,
    cron: Boolean(process.env.CRON_SECRET),
    transcribe: Boolean(process.env.GROQ_API_KEY),
    foods: foodCount(),
  });
}
