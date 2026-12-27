// The number code is only ever checked by /api/unlock, which limits wrong tries.
// Everything else needs the long device token that unlocking hands back.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readJson, updateJson } from './store.js';

const KEY = 'morsel/auth.json';
const PER_PHONE = { max: 10, ms: 15 * 60e3 };
const EVERYONE = { max: 100, ms: 60 * 60e3 };

const digest = (s) => createHash('sha256').update(String(s)).digest();
export const same = (a, b) => timingSafeEqual(digest(a), digest(b));

let secret = null; // random, made on the first unlock and kept in storage
const tokenFor = (passcode) => `t_${createHmac('sha256', secret).update(passcode).digest('hex')}`;

function passcodeOr503(res) {
  const expected = process.env.APP_PASSCODE;
  if (!expected && process.env.VERCEL) res.status(503).json({ error: 'Set APP_PASSCODE in your Vercel environment variables, then redeploy.' });
  return expected;
}

/** Returns true if the request may continue; otherwise it has already replied. */
export async function requireAuth(req, res) {
  const expected = passcodeOr503(res);
  if (!expected) return !process.env.VERCEL; // open in local development
  // No token means locked, whatever state storage is in.
  if (!String(req.headers['x-passcode'] || '').startsWith('t_')) {
    res.status(401).json({ error: 'Locked' });
    return false;
  }
  try {
    secret ||= (await readJson(KEY, {})).secret || null;
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
    return false;
  }
  if (secret && same(req.headers['x-passcode'] || '', tokenFor(expected))) return true;
  res.status(401).json({ error: 'Locked' });
  return false;
}

/** Checks a typed code. Every try is counted before it's compared, so parallel guesses count too. */
export async function unlock(passcode, ip, now = Date.now()) {
  let wait = 0;
  const data = await updateJson(KEY, {}, (current) => {
    const tries = (current.tries || []).filter((t) => now - t.at < EVERYONE.ms);
    const mine = tries.filter((t) => t.ip === ip && now - t.at < PER_PHONE.ms);
    wait = mine.length >= PER_PHONE.max ? PER_PHONE.ms - (now - mine[0].at) : tries.length >= EVERYONE.max ? EVERYONE.ms - (now - tries[0].at) : 0;
    if (wait) return current;
    return { secret: current.secret || randomBytes(32).toString('hex'), tries: [...tries, { ip, at: now }] };
  });
  if (wait) return { wait: Math.ceil(wait / 60e3) };
  if (!same(passcode, process.env.APP_PASSCODE || '')) return {};
  secret = data.secret;
  await updateJson(KEY, {}, (current) => ({ ...current, tries: (current.tries || []).filter((t) => t.ip !== ip) }));
  return { token: tokenFor(process.env.APP_PASSCODE) };
}
