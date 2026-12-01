/* SellerOne · "analyse my sales file" endpoint. POST { summary } -> live answer (Server-Sent Events).
   Receives only a summary made in the visitor's browser (never the file), checks it strictly, counts it against the visitor's
   monthly allowance (10), and asks the AI with no tools at all, so nothing in the data can make the AI do anything but write text. */
const { callLLMStream } = require('./_lib/agent');
const { verifyUser } = require('./_lib/auth');
const { cleanSummary, messagesFor, reserve, refund, PER_MONTH } = require('./_lib/insights');

const MIN = new Map();
const FRIENDLY = {
  not_configured: [503, 'The assistant is not switched on yet. Please try again later.'],
  llm_auth: [503, 'The assistant is not available right now. Please try again later.'],
  llm_busy: [503, 'The assistant is very busy at the moment. Please try again in a minute.'],
  bad_summary: [400, 'We could not understand that file. Please check it has your orders in rows and try again.'],
  auth_unavailable: [503, 'Sign-in is not available right now. Please try again in a minute.'],
  unavailable: [503, 'File analysis is not available right now. Please try again later.'],
};

function tidy(s) {
  return String(s || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\/?think>/gi, '')
    .replace(/<[^>]{0,200}>/g, '') // never pass markup through
    .trim()
    .slice(0, 3500);
}

module.exports = async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const fail = (code, status) => {
    const f = FRIENDLY[code];
    return res.status(status || (f && f[0]) || 400).json({ error: f ? f[1] : 'Something went wrong.', code });
  };
  const header = req.headers.authorization;
  let user;
  try {
    user = await verifyUser(header);
  } catch (e) {
    return fail('auth_unavailable');
  }
  if (!user)
    return res.status(401).json({ error: 'Please sign in with Google to use the assistant.', code: 'auth_required' });

  const ip =
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim() || 'x',
    now = Date.now();
  const m = (MIN.get(ip) || []).filter(t => now - t < 60000);
  if (m.length >= 4)
    return res.status(429).json({ error: 'Please wait a minute before analysing another file.', code: 'slow_down' });
  m.push(now);
  MIN.set(ip, m);
  if (MIN.size > 5000) MIN.clear();

  let summary;
  try {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (raw.length > 60000) return fail('bad_summary');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    summary = cleanSummary(body.summary);
  } catch (e) {
    return fail('bad_summary');
  }

  const slot = await reserve(header);
  if (!slot) return fail('unavailable');
  if (slot.left < 0)
    return res.status(429).json({
      error: `You have used all ${PER_MONTH} file analyses for this month. They come back on the 1st.`,
      code: 'monthly_limit',
    });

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
  let spoke = false;
  try {
    send({ type: 'status', text: 'Reading your numbers…' });
    const out = await callLLMStream(
      messagesFor(summary),
      false,
      t => {
        spoke = true;
        send({ type: 'delta', text: t.replace(/<[^>]{0,200}>/g, '') });
      },
      ac.signal
    );
    const reply = tidy(out && out.content);
    if (!reply) throw Object.assign(new Error('empty'), { code: 'llm_error' });
    send({ type: 'done', reply, left: slot.left, tools: [] });
  } catch (e) {
    if (!spoke) await refund(header, slot.ticket); // nothing was delivered, so it does not count
    const f = FRIENDLY[e && e.code];
    if (!ac.signal.aborted)
      send({
        type: 'error',
        code: (e && e.code) || 'error',
        error:
          (f ? f[1] : 'Sorry, something went wrong. Please try again.') +
          (spoke ? '' : ' This did not use up one of your analyses.'),
      });
  }
  res.end();
};
