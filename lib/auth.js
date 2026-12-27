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

/** The key inside the to-do connector link. It can only reach to-dos, and changes with the passcode. */
export const connectorKey = async () => {
  secret ||= (await readJson(KEY, {})).secret || null;
  return secret ? createHmac('sha256', secret).update(`connector:${process.env.APP_PASSCODE || ''}`).digest('hex').slice(0, 40) : null;
};

// A cookie set by the server outlives the phone clearing a web app's local storage.
const COOKIE = 'device';
export const setDeviceCookie = (res, token) =>
  res.setHeader?.('Set-Cookie', `${COOKIE}=${token}; Path=/api; Max-Age=${token ? 34560000 : 0}; HttpOnly; SameSite=Strict${process.env.VERCEL ? '; Secure' : ''}`);
const cookieToken = (req) => new RegExp(`(?:^|;\\s*)${COOKIE}=(t_[a-f0-9]+)`).exec(req.headers.cookie || '')?.[1] || '';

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
  const header = String(req.headers['x-passcode'] || '');
  const tokens = [header, cookieToken(req)].filter((t) => t.startsWith('t_'));
  if (!tokens.length) {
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
  const good = secret && tokens.find((t) => same(t, tokenFor(expected)));
  if (good) {
    req.deviceToken = good;
    return true;
  }
  res.status(401).json({ error: 'Locked' });
  return false;
}

/** Checks a typed code. A wrong try is counted in the same write that reads the count, so parallel guesses count too. */
export async function unlock(passcode, ip, now = Date.now()) {
  let wait = 0, right = false;
  const data = await updateJson(KEY, {}, (current) => {
    const tries = (current.tries || []).filter((t) => now - t.at < EVERYONE.ms);
    const mine = tries.filter((t) => t.ip === ip && now - t.at < PER_PHONE.ms);
    wait = mine.length >= PER_PHONE.max ? PER_PHONE.ms - (now - mine[0].at) : tries.length >= EVERYONE.max ? EVERYONE.ms - (now - tries[0].at) : 0;
    if (wait) return current;
    right = same(passcode, process.env.APP_PASSCODE || '');
    if (!right) return { secret: current.secret || randomBytes(32).toString('hex'), tries: [...tries, { ip, at: now }] };
    if (current.secret && !mine.length) return current; // nothing to write
    return { secret: current.secret || randomBytes(32).toString('hex'), tries: tries.filter((t) => t.ip !== ip) };
  });
  if (wait) return { wait: Math.ceil(wait / 60e3) };
  if (!right) return {};
  secret = data.secret;
  return { token: tokenFor(process.env.APP_PASSCODE) };
}
