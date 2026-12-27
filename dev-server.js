// Local development only. Vercel serves public/ and api/ itself.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PUBLIC = path.resolve('public');

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => (res.setHeader('Content-Type', 'application/json'), res.end(JSON.stringify(body)));
  try {
    if (pathname.startsWith('/api/')) {
      const name = pathname.slice(5).replace(/[^a-z]/g, '');
      const chunks = [];
      for await (const c of req) chunks.push(c);
      req.body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : undefined;
      const { default: handler } = await import(`./api/${name}.js`);
      return await handler(req, res);
    }
    const file = path.join(PUBLIC, pathname === '/' ? 'index.html' : path.normalize(pathname));
    if (!file.startsWith(PUBLIC)) return res.status(403).end();
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch (err) {
    if (!res.headersSent) res.statusCode = 404;
    res.end(err.message);
  }
}).listen(process.env.PORT || 3000, () => console.log(`Tracker on http://localhost:${process.env.PORT || 3000}`));
