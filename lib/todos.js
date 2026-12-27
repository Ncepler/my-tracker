// The to-do list as an MCP server sees it. It can read and change to-dos and nothing else.
import { sync, allRecords, settingsFrom } from './records.js';
import { dayKey } from '../public/js/shared/nutrition.js';

const DATE = { type: 'string', description: 'YYYY-MM-DD. Leave out for today.' };
export const TOOLS = [
  { name: 'add_todos', description: "Add items to the user's to-do list for a day. Items already on that day's list are not added twice.", inputSchema: { type: 'object', properties: { items: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 }, date: DATE }, required: ['items'] } },
  { name: 'list_todos', description: "Read the user's to-do list for a day, with ids and whether each is done.", inputSchema: { type: 'object', properties: { date: DATE } } },
  { name: 'set_todo_done', description: 'Tick or untick one to-do, by id from list_todos.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, done: { type: 'boolean' } }, required: ['id', 'done'] } },
  { name: 'remove_todo', description: 'Delete one to-do, by id from list_todos.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
];

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

export async function callTool(name, args = {}, now = new Date()) {
  const records = await allRecords();
  const today = dayKey(now, settingsFrom(records).timezone || 'America/New_York');
  const date = args.date ?? today;
  if (!isDate(date)) throw new Error('date must be YYYY-MM-DD.');
  const list = (all) => all.filter((r) => r.kind === 'todo' && !r.deleted && r.date === date).sort((a, b) => a.ts - b.ts);
  const show = (all) => JSON.stringify({ date, todos: list(all).map((t) => ({ id: t.id, text: t.text, done: t.done })) });

  if (name === 'list_todos') return show(records);
  if (name === 'add_todos') {
    if (!Array.isArray(args.items)) throw new Error('items must be a list of strings.');
    const seen = new Set(list(records).map((t) => t.text.toLowerCase()));
    const fresh = args.items.slice(0, 40).map((t) => String(t).trim().slice(0, 200)).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
    const stamp = now.getTime();
    const added = fresh.map((text, i) => ({ id: `t_${stamp.toString(36)}${i}${Math.random().toString(36).slice(2, 7)}`, kind: 'todo', date, ts: stamp + i, updatedAt: stamp, text, done: false }));
    return show(added.length ? await sync(added) : records);
  }
  if (name === 'set_todo_done' || name === 'remove_todo') {
    const todo = records.find((r) => r.id === args.id && r.kind === 'todo' && !r.deleted);
    if (!todo) throw new Error('No to-do has that id. Call list_todos first.');
    const change = name === 'remove_todo' ? { deleted: true } : { done: Boolean(args.done) };
    const all = await sync([{ ...todo, ...change, updatedAt: Math.max(now.getTime(), todo.updatedAt + 1) }]);
    return JSON.stringify({ date: todo.date, todos: all.filter((r) => r.kind === 'todo' && !r.deleted && r.date === todo.date).map((t) => ({ id: t.id, text: t.text, done: t.done })) });
  }
  throw new Error(`Unknown tool ${name}`);
}
