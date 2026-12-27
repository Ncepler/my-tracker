import { requireAuth } from '../lib/auth.js';
import { read, write } from '../lib/store.js';

export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
  if (!/^[\w-]{1,64}$/.test(id)) return res.status(400).json({ error: 'Bad photo id' });
  const key = `morsel/photos/${id}.jpg`;
  try {
    if (req.method === 'PUT') {
      const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.data || '');
      if (!match || match[1].length > 400_000) return res.status(400).json({ error: 'Bad photo' });
      await write(key, Buffer.from(match[1], 'base64'), { contentType: 'image/jpeg' });
      return res.status(200).json({ ok: true });
    }
    const hit = await read(key);
    if (!hit) return res.status(404).json({ error: 'No photo' });
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' });
    res.end(hit.body);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}
