import { requireAuth } from '../lib/auth.js';
import { searchLocal, searchPackaged, lookupBarcode, parseCode } from '../lib/foods.js';

export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  const url = new URL(req.url, 'http://x');
  const q = (url.searchParams.get('q') || '').slice(0, 100);
  const barcode = url.searchParams.get('barcode');
  try {
    if (barcode !== null) {
      if (!parseCode(barcode)) return res.status(400).json({ error: "That code doesn't contain a product number." });
      return res.status(200).json({ food: await lookupBarcode(barcode) });
    }
    const foods = url.searchParams.get('source') === 'packaged' ? await searchPackaged(q) : searchLocal(q, 30);
    res.status(200).json({ foods });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: err.message });
  }
}
