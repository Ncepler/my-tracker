// Model Context Protocol endpoint (streamable HTTP, no sessions) for the to-do list.
import { connectorKey, same } from '../lib/auth.js';
import { TOOLS, callTool } from '../lib/todos.js';

async function allowed(req) {
  if (!process.env.APP_PASSCODE && !process.env.VERCEL) return true; // local development
  const given = new URL(req.url, 'http://x').searchParams.get('key') || '';
  const key = await connectorKey();
  return Boolean(key) && same(given, key);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!(await allowed(req))) return res.status(404).json({ error: 'Not found' });
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    const { id, method, params = {} } = req.body || {};
    const reply = (result) => res.status(200).json({ jsonrpc: '2.0', id, result });
    if (id === undefined) return res.status(202).end(); // a notification
    if (method === 'initialize') return reply({ protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'to-do list', version: '1.0.0' } });
    if (method === 'ping') return reply({});
    if (method === 'tools/list') return reply({ tools: TOOLS });
    if (method === 'tools/call') {
      try {
        return reply({ content: [{ type: 'text', text: await callTool(params.name, params.arguments) }] });
      } catch (err) {
        return reply({ content: [{ type: 'text', text: err.message }], isError: true });
      }
    }
    res.status(200).json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  }
}
