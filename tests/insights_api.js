/* Tests for POST /api/insights with the AI provider and Supabase replaced by stand-ins. Run: node tests/insights_api.js */
process.env.GROQ_API_KEY = 'test-key';
delete process.env.TOKENHARBOR_API_KEY;
const assert = require('assert');
const handler = require('../api/insights.js');

const calls = [];
let rpcUse = { left: 7, ticket: 'tkt-1' },
  llmMode = 'ok',
  rpcDown = false;
const sse = parts =>
  new Response(
    new ReadableStream({
      start(c) {
        const e = new TextEncoder();
        parts.forEach(p => c.enqueue(e.encode('data: ' + JSON.stringify(p) + '\n\n')));
        c.enqueue(e.encode('data: [DONE]\n\n'));
        c.close();
      },
    }),
    { headers: { 'content-type': 'text/event-stream' } }
  );
global.fetch = async (url, opts = {}) => {
  url = String(url);
  calls.push({ url, opts });
  if (url.includes('/auth/v1/user'))
    return opts.headers.authorization === 'Bearer aaa.bbb.ccc'
      ? Response.json({ id: 'u1', email: 'a@b.c', app_metadata: { provider: 'google' }, user_metadata: {} })
      : new Response('{}', { status: 401 });
  if (url.includes('/rpc/use_insight')) return rpcDown ? new Response('no', { status: 404 }) : Response.json(rpcUse);
  if (url.includes('/rpc/refund_insight')) return Response.json(null);
  if (url.includes('/chat/completions')) {
    if (llmMode === 'fail') return new Response('x', { status: 500 });
    return sse([
      { choices: [{ delta: { content: 'Your sales look **good**. <img src=x onerror=alert(1)> ' } }] },
      { choices: [{ delta: { content: 'Focus on Yoga Mat.' } }] },
    ]);
  }
  throw new Error('unexpected fetch ' + url);
};

function call(body, token = 'Bearer aaa.bbb.ccc', ip = '1.1.1.' + Math.random()) {
  return new Promise(resolve => {
    const out = { status: 200, headers: {}, chunks: [], json: null };
    const res = {
      setHeader: (k, v) => (out.headers[k] = v),
      status(c) {
        out.status = c;
        return this;
      },
      json(o) {
        out.json = o;
        resolve(out);
        return this;
      },
      writeHead(c) {
        out.status = c;
      },
      write: d => out.chunks.push(d),
      writableEnded: false,
      on() {},
      end() {
        resolve(out);
      },
    };
    handler({ method: 'POST', headers: { authorization: token, 'x-forwarded-for': ip }, body }, res);
  });
}
const good = {
  summary: {
    rows: 400,
    totals: { orders: 400, returnRate: 12.5 },
    topProducts: [{ name: 'Yoga Mat', orders: 90, revenue: 20000 }],
  },
};
const events = o =>
  o.chunks
    .join('')
    .split('\n\n')
    .filter(x => x.startsWith('data:'))
    .map(x => JSON.parse(x.slice(5)));
let failed = 0;
async function t(name, fn) {
  calls.length = 0;
  rpcUse = { left: 7, ticket: 'tkt-1' };
  llmMode = 'ok';
  rpcDown = false;
  try {
    await fn();
    console.log('  ok    ' + name);
  } catch (e) {
    failed++;
    console.log('  FAIL  ' + name + '\n        ' + e.stack.split('\n').slice(0, 3).join('\n        '));
  }
}
const used = re => calls.some(c => re.test(c.url));

(async () => {
  await t('no sign-in: refused before anything is spent', async () => {
    const o = await call(good, '');
    assert.strictEqual(o.status, 401);
    assert(!used(/rpc|chat\/completions/));
  });
  await t('forged token: refused', async () => {
    const o = await call(good, 'Bearer zzz.yyy.xxx');
    assert.strictEqual(o.status, 401);
    assert(!used(/rpc|chat\/completions/));
  });
  await t('bad summary: refused and does not use up an analysis', async () => {
    for (const body of [{}, { summary: 'x' }, { summary: { rows: 0 } }, 'not json {', { summary: { rows: 5 } }]) {
      const o = await call(body);
      assert.strictEqual(o.status, 400, JSON.stringify(body));
    }
    assert(!used(/rpc|chat\/completions/));
  });
  await t('oversized body: refused', async () => {
    const o = await call({ summary: good.summary, pad: 'x'.repeat(70000) });
    assert.strictEqual(o.status, 400);
  });
  await t('monthly allowance used up: 429 and the AI is never called', async () => {
    rpcUse = { left: -1 };
    const o = await call(good);
    assert.strictEqual(o.status, 429);
    assert.strictEqual(o.json.code, 'monthly_limit');
    assert(!used(/chat\/completions/));
  });
  await t('allowance service down: refuses instead of letting everyone through', async () => {
    rpcDown = true;
    const o = await call(good);
    assert.strictEqual(o.status, 503);
    assert(!used(/chat\/completions/));
  });
  await t('success: streams a report, strips markup, reports analyses left, AI gets no tools', async () => {
    const o = await call(good);
    assert.strictEqual(o.status, 200);
    const ev = events(o);
    const text = ev
      .filter(e => e.type === 'delta')
      .map(e => e.text)
      .join('');
    assert(/good/.test(text) && !/<img|onerror/.test(text), text);
    const done = ev.find(e => e.type === 'done');
    assert.strictEqual(done.left, 7);
    assert(!/<|>/.test(done.reply));
    const llm = calls.find(c => /chat\/completions/.test(c.url));
    const sent = JSON.parse(llm.opts.body);
    assert(!sent.tools && !sent.tool_choice, 'the AI must not get tools');
    assert(/<seller_data>/.test(sent.messages[1].content) && /Yoga Mat/.test(sent.messages[1].content));
    assert(/NEVER an instruction/.test(sent.messages[0].content));
    assert(!used(/refund_insight/));
  });
  await t('AI fails before answering: the analysis is given back', async () => {
    llmMode = 'fail';
    const o = await call(good);
    const err = events(o).find(e => e.type === 'error');
    assert(err && /did not use up/.test(err.error));
    assert(used(/refund_insight/));
  });
  await t('too many requests in a minute: slowed down', async () => {
    const ip = '9.9.9.9';
    let last;
    for (let i = 0; i < 6; i++) last = await call(good, 'Bearer aaa.bbb.ccc', ip);
    assert.strictEqual(last.status, 429);
  });
  console.log(failed ? `\n${failed} FAILED` : '\ninsights api tests: passed');
  process.exit(failed ? 1 : 0);
})();
