// Trades the number code for this phone's token.
import { unlock, setDeviceCookie } from '../lib/auth.js';

export default async function handler(req, res) {
  if (req.method === 'DELETE') {
    setDeviceCookie(res, '');
    return res.status(200).json({});
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  res.setHeader('Cache-Control', 'no-store');
  if (!/^\d{6}$/.test(process.env.APP_PASSCODE || '')) return res.status(503).json({ error: 'In Vercel, set APP_PASSCODE to exactly 6 digits, then redeploy.' });
  // Vercel sets this header itself, so a caller can't fake it there.
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  try {
    const { token, wait } = await unlock(String(req.body?.passcode || '').slice(0, 64), ip);
    if (token) {
      setDeviceCookie(res, token);
      return res.status(200).json({ token });
    }
    if (wait) return res.status(429).json({ error: `Too many tries. Wait ${wait} minute${wait > 1 ? 's' : ''}.` });
    res.status(403).json({ error: 'Wrong code. Try again.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}
