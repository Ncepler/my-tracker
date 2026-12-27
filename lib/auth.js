import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s) => createHash('sha256').update(String(s)).digest();
export const same = (a, b) => timingSafeEqual(digest(a), digest(b));

/** Returns true if the request may continue; otherwise it has already replied. */
export async function requireAuth(req, res) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) {
    if (!process.env.VERCEL) return true; // local development
    res.status(503).json({ error: 'Set APP_PASSCODE in your Vercel environment variables, then redeploy.' });
    return false;
  }
  if (same(req.headers['x-passcode'] || '', expected)) return true;
  await new Promise((r) => setTimeout(r, 600)); // slows down guessing
  res.status(401).json({ error: 'Wrong passcode' });
  return false;
}
