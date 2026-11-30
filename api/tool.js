/* SellerOne · small endpoint used by the interactive widgets inside the AI chat (no AI involved, so no daily message limit).
   POST { tool: "parcel" | "profit" | "price", args } -> JSON. Per visitor: 40 requests a minute. Nothing is stored or logged. */
const { runTool } = require('./_lib/agent');
const HITS = new Map();
module.exports = async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const ip =
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim() || 'x',
    now = Date.now();
  const h = (HITS.get(ip) || []).filter(t => now - t < 60000);
  if (h.length >= 40) return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
  h.push(now);
  HITS.set(ip, h);
  if (HITS.size > 5000) HITS.clear();
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (!['parcel', 'profit', 'price'].includes(b.tool)) return res.status(400).json({ error: 'Unknown tool.' });
    return res.status(200).json(await runTool(b.tool, b.args));
  } catch (e) {
    return res.status(502).json({ error: 'Sorry, something went wrong. Please try again.' });
  }
};
