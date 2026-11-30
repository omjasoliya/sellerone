/* SellerOne · courier tracking relay (Vercel serverless function) for Delhivery, Valmo, Shadowfax, Shiprocket and India Post.
   Browsers cannot call these tracking APIs directly (they do not allow other websites),
   so this function asks the courier on the visitor's behalf and passes the answer back. Tracking numbers are not stored or logged. */
const { COURIERS, lookup } = require('./_lib/couriers');
const HITS = new Map(); // best-effort per-IP limit (resets when the function instance recycles)
const LIMIT = 120,
  WINDOW_MS = 60000;

module.exports = async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const ip =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() || 'x';
  const now = Date.now(),
    h = (HITS.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (h.length >= LIMIT) return res.status(429).json({ error: 'Too many checks. Please wait a minute and try again.' });
  h.push(now);
  HITS.set(ip, h);
  if (HITS.size > 5000) HITS.clear();

  const id = String((req.query && req.query.id) || '').trim();
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id))
    return res.status(400).json({ error: 'Please enter a valid tracking number.' });
  const courier = String((req.query && req.query.courier) || 'delhivery').toLowerCase();
  if (!COURIERS.includes(courier)) return res.status(400).json({ error: 'Unknown courier.' });
  const out = await lookup(courier, id);
  if (out.status === 200 && out.body.success !== false)
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
  return res.status(out.status).json(out.body);
};
