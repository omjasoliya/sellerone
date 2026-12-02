/* SellerOne · product listing writer. POST { market, lang, product, ... } -> { titles, bullets, description, keywords }.
   Needs a Google sign-in. The AI gets no tools; its reply is cleaned before it is returned. */
const { callLLM } = require('./_lib/agent');
const { verifyUser } = require('./_lib/auth');
const { cleanInput, messagesFor, cleanOutput } = require('./_lib/listing');

const MIN = new Map(),
  DAY = new Map();
const PER_MIN = 4,
  PER_DAY = 25;
const FRIENDLY = {
  not_configured: [503, 'The writer is not switched on yet. Please try again later.'],
  llm_auth: [503, 'The writer is not available right now. Please try again later.'],
  llm_busy: [503, 'The writer is very busy at the moment. Please try again in a minute.'],
  bad_input: [400, 'Please choose a marketplace and tell us what the product is.'],
  bad_reply: [502, 'We could not write that one. Please try again, or add a few more details.'],
  auth_unavailable: [503, 'Sign-in is not available right now. Please try again in a minute.'],
};

module.exports = async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const fail = code => {
    const f = FRIENDLY[code];
    return res.status(f ? f[0] : 400).json({ error: f ? f[1] : 'Something went wrong.', code });
  };
  let user;
  try {
    user = await verifyUser(req.headers.authorization);
  } catch (e) {
    return fail('auth_unavailable');
  }
  if (!user)
    return res
      .status(401)
      .json({ error: 'Please sign in with Google to use the listing writer.', code: 'auth_required' });

  const ip =
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim() || 'x',
    now = Date.now();
  const m = (MIN.get(ip) || []).filter(t => now - t < 60000);
  if (m.length >= PER_MIN)
    return res.status(429).json({ error: 'Please wait a minute before writing another listing.', code: 'slow_down' });
  let d = DAY.get(user.id);
  if (!d || now - d.start > 86400000) d = { start: now, n: 0 };
  if (d.n >= PER_DAY)
    return res
      .status(429)
      .json({ error: "You have reached today's free limit. Please come back tomorrow.", code: 'daily_limit' });

  let inp;
  try {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (raw.length > 8000) return fail('bad_input');
    inp = cleanInput(typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body);
  } catch (e) {
    return fail('bad_input');
  }

  m.push(now);
  MIN.set(ip, m);
  d.n++;
  DAY.set(user.id, d);
  if (MIN.size > 5000) MIN.clear();
  if (DAY.size > 5000) DAY.clear();

  try {
    const out = await callLLM(messagesFor(inp), false);
    const result = cleanOutput(out && out.content, inp.market);
    if (!result) {
      d.n--; // a failed write does not use up the visitor's allowance
      return fail('bad_reply');
    }
    return res.status(200).json({ ok: true, ...result, left: Math.max(0, PER_DAY - d.n) });
  } catch (e) {
    d.n--;
    return fail(FRIENDLY[e && e.code] ? e.code : 'bad_reply');
  }
};
