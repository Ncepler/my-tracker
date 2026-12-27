// Vercel Blob (private) when deployed, a local .data folder in development.
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const root = () => process.env.DATA_DIR || path.join(process.cwd(), '.data');

function local(key) {
  if (process.env.VERCEL) throw new Error('No Blob store connected. In Vercel open Storage, create a private Blob store and connect it to this project.');
  return path.join(root(), key);
}

// Once a file is big enough to be compressed on the way down, its tag arrives marked weak (W/"…").
// The write check only accepts the strong form, so every save after that would be refused.
export const strongEtag = (etag) => etag?.replace(/^W\//, '');

export async function read(key) {
  if (useBlob()) {
    const { get } = await import('@vercel/blob');
    const res = await get(key, { access: 'private', useCache: false });
    if (!res || !res.stream) return null;
    return { body: Buffer.from(await new Response(res.stream).arrayBuffer()), etag: strongEtag(res.blob.etag) };
  }
  try {
    return { body: await readFile(local(key)), etag: null };
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

export async function write(key, body, { contentType = 'application/json', etag, create = false } = {}) {
  if (useBlob()) {
    const { put } = await import('@vercel/blob');
    await put(key, body, {
      access: 'private',
      contentType,
      addRandomSuffix: false,
      allowOverwrite: !create,
      ...(etag ? { ifMatch: etag } : {}),
    });
    return;
  }
  const file = local(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}

export async function remove(key) {
  if (useBlob()) {
    const { del } = await import('@vercel/blob');
    await del(key);
    return;
  }
  await rm(local(key), { force: true });
}

export async function readJson(key, fallback) {
  const hit = await read(key);
  return hit ? JSON.parse(hit.body.toString('utf8')) : fallback;
}

// Serializes updates inside one server instance; the etag check covers separate instances.
let queue = Promise.resolve();

/** Read, change, write. Retries if someone else wrote in between. */
export function updateJson(key, fallback, change) {
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      const hit = await read(key);
      const current = hit ? JSON.parse(hit.body.toString('utf8')) : structuredClone(fallback);
      const next = change(current);
      if (next === current) return current; // nothing changed, skip the write
      try {
        await write(key, JSON.stringify(next), { etag: hit?.etag, create: !hit });
        return next;
      } catch (err) {
        if (attempt >= 4) throw err;
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
    }
  };
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}
