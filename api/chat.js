import Anthropic from '@anthropic-ai/sdk';
import { requireAuth } from '../lib/auth.js';
import { runChat } from '../lib/claude.js';
import { allRecords, settingsFrom } from '../lib/records.js';

function friendly(err) {
  if (err instanceof Anthropic.AuthenticationError) return 'The Claude API key was rejected. Check it in Settings or in Vercel.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'This API key is not allowed to use that model.';
  if (err instanceof Anthropic.RateLimitError) return 'Claude is rate limiting this key. Wait a minute and try again.';
  if (err instanceof Anthropic.APIError && /credit balance/i.test(err.message)) return 'Your Claude API account is out of credit. Add some at platform.claude.com.';
  if (err instanceof Anthropic.APIError) return `Claude error ${err.status || ''}: ${err.message}`.slice(0, 300);
  return err.message || 'Something went wrong.';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!(await requireAuth(req, res))) return;
  const apiKey = process.env.ANTHROPIC_API_KEY || req.headers['x-claude-key'];
  if (!apiKey) return res.status(400).json({ error: 'No Claude API key yet. Paste one in Settings.' });

  const { history = [], now = '', date = '', pending = [] } = req.body || {};
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
  const emit = (event) => res.write(`${JSON.stringify(event)}\n`);
  try {
    let records = [];
    try {
      records = await allRecords();
    } catch (err) {
      console.error('storage unavailable', err);
    }
    // Edits the phone hasn't synced yet.
    const merged = new Map([...records, ...pending].map((r) => [r.id, r]));
    records = [...merged.values()];
    await runChat({ apiKey, history, now, date, settings: settingsFrom(records), records, emit });
    emit({ type: 'done' });
  } catch (err) {
    console.error(err);
    emit({ type: 'error', message: friendly(err) });
  }
  res.end();
}
