/* Local helper: the local test server runs this to answer /api/chat (stdin: JSON {messages}; stdout: JSON). Not used on Vercel. */
const { runAgent, runAgentStream, runTool } = require('./_lib/agent');
const { verifyUser } = require('./_lib/auth');
let buf = '';
process.stdin.on('data', c => (buf += c));
process.stdin.on('end', async () => {
  if (process.argv.includes('--lookup')) {
    try {
      const j = JSON.parse(buf || '{}');
      const o = await require('./_lib/couriers').lookup(j.courier, j.id);
      process.stdout.write(JSON.stringify({ status: o.status, body: o.body }));
    } catch (e) {
      process.stdout.write(
        JSON.stringify({ status: 502, body: { error: 'The courier could not be reached right now.' } })
      );
    }
    return;
  }
  if (process.argv.includes('--tool')) {
    try {
      const j = JSON.parse(buf || '{}');
      process.stdout.write(JSON.stringify({ status: 200, body: await runTool(j.tool, j.args) }));
    } catch (e) {
      process.stdout.write(
        JSON.stringify({ status: 502, body: { error: 'Sorry, something went wrong. Please try again.' } })
      );
    }
    return;
  }
  if (process.argv.includes('--stream')) {
    // one JSON event per line
    const out = o => process.stdout.write(JSON.stringify(o) + '\n');
    const map = {
      not_configured: 'The assistant is not switched on yet. Please try again later.',
      llm_auth: 'The assistant is not available right now. Please try again later.',
      llm_busy: 'The assistant is very busy at the moment. Please try again in a minute.',
      auth_unavailable: 'Sign-in is not available right now. Please try again in a minute.',
      bad_request: 'Please type a message first.',
    };
    try {
      const user = await verifyUser(JSON.parse(buf || '{}').token).catch(() => {
        throw Object.assign(new Error('x'), { code: 'auth_unavailable' });
      });
      if (!user) {
        out({ type: 'error', code: 'auth_required', error: 'Please sign in with Google to use the assistant.' });
        return;
      }
      await runAgentStream(JSON.parse(buf || '{}').messages, out);
    } catch (e) {
      out({
        type: 'error',
        code: (e && e.code) || 'error',
        error: map[e && e.code] || 'Sorry, something went wrong. Please try again.',
      });
    }
    return;
  }
  const send = (status, body) => process.stdout.write(JSON.stringify({ status, body }));
  try {
    const user = await verifyUser(JSON.parse(buf || '{}').token).catch(() => null);
    if (!user) return send(401, { error: 'Please sign in with Google to use the assistant.', code: 'auth_required' });
    send(200, await runAgent(JSON.parse(buf || '{}').messages));
  } catch (e) {
    const map = {
      not_configured: [503, 'The assistant is not switched on yet. Please try again later.'],
      llm_auth: [503, 'The assistant is not available right now. Please try again later.'],
      llm_busy: [503, 'The assistant is very busy at the moment. Please try again in a minute.'],
      bad_request: [400, 'Please type a message first.'],
    };
    const f = map[e && e.code];
    if (f) send(f[0], { error: f[1], code: e.code });
    else send(502, { error: 'Sorry, something went wrong. Please try again.', code: 'error' });
  }
});
