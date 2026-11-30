/* SellerOne · AI assistant endpoint (Vercel serverless function). POST { messages: [{role, content}] } -> { reply, cards }.
   Limits per visitor (best effort: they reset when the function instance restarts): 8 messages a minute, 40 a day.
   Messages are not stored or logged. */
const { runAgent, runAgentStream } = require('./_lib/agent');
const { verifyUser } = require('./_lib/auth');
const MIN = new Map(),
  DAY = new Map();
const PER_MIN = 8,
  PER_DAY = 40;

const FRIENDLY = {
  not_configured: [503, 'The assistant is not switched on yet. Please try again later.'],
  llm_auth: [503, 'The assistant is not available right now. Please try again later.'],
  llm_busy: [503, 'The assistant is very busy at the moment. Please try again in a minute.'],
  bad_request: [400, 'Please type a message first.'],
  auth_unavailable: [503, 'Sign-in is not available right now. Please try again in a minute.'],
};

module.exports = async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    // signed-in visitors only: check the Google login first
    const user = await verifyUser(req.headers.authorization);
    if (!user)
      return res.status(401).json({ error: 'Please sign in with Google to use the assistant.', code: 'auth_required' });
  } catch (e) {
    return res.status(503).json({ error: FRIENDLY.auth_unavailable[1], code: 'auth_unavailable' });
  }
  const ip =
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim() || 'x',
    now = Date.now();
  const m = (MIN.get(ip) || []).filter(t => now - t < 60000);
  if (m.length >= PER_MIN)
    return res
      .status(429)
      .json({ error: 'You are sending messages very quickly. Please wait a minute.', code: 'slow_down' });
  let d = DAY.get(ip);
  if (!d || now - d.start > 86400000) d = { start: now, n: 0 };
  if (d.n >= PER_DAY)
    return res
      .status(429)
      .json({ error: "You have reached today's free message limit. Please come back tomorrow.", code: 'daily_limit' });
  m.push(now);
  MIN.set(ip, m);
  d.n++;
  DAY.set(ip, d);
  if (MIN.size > 5000) MIN.clear();
  if (DAY.size > 5000) DAY.clear();
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (body.stream) {
      // live answer: Server-Sent Events
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      const ac = new AbortController();
      res.on('close', () => ac.abort());
      const send = o => {
        if (!res.writableEnded) res.write('data: ' + JSON.stringify(o) + '\n\n');
      };
      try {
        await runAgentStream(body.messages, send, ac.signal);
      } catch (e) {
        const f = FRIENDLY[e && e.code];
        if (!ac.signal.aborted)
          send({
            type: 'error',
            code: (e && e.code) || 'error',
            error: f ? f[1] : 'Sorry, something went wrong. Please try again.',
          });
      }
      return res.end();
    }
    const out = await runAgent(body.messages);
    return res.status(200).json(out);
  } catch (e) {
    const f = FRIENDLY[e && e.code];
    if (f) return res.status(f[0]).json({ error: f[1], code: e.code });
    return res.status(502).json({ error: 'Sorry, something went wrong. Please try again.', code: 'error' });
  }
};
