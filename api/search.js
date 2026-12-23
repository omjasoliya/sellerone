/* SellerOne · Competitor Analyzer entry point (sellerone.vercel.app/api/search).
   Visitors only ever talk to this address. It passes their Google login and search on to the private search server,
   adding a secret key that only this function and that server know; the server refuses everything else. */
const ORIGIN = (process.env.ANALYZER_ORIGIN || '').replace(/\/+$/, ''); // the private search server's address (Vercel environment variable)

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end('{"error":"Method not allowed"}');
  }
  const q = (req.url || '').split('?')[1] || '';
  if (new URLSearchParams(q).get('health') === '1') {
    // whether each marketplace search passed the server's last self-test; needs no sign-in and reveals nothing else
    res.setHeader('Content-Type', 'application/json');
    try {
      const h = await (await fetch(ORIGIN + '/api/health', { signal: AbortSignal.timeout(8000) })).json();
      res.setHeader('Cache-Control', 'public, s-maxage=600');
      return res.end(JSON.stringify({ search: h.search || {} }));
    } catch (e) {
      res.statusCode = 502;
      return res.end('{"error":"The search server could not be reached."}');
    }
  }
  const key = process.env.PROXY_KEY;
  if (!ORIGIN) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end('{"error":"The Analyzer is not available right now. Please try again later."}');
  }
  if (!key) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end('{"error":"The Analyzer is not available right now. Please try again later."}');
  }
  const ctl = new AbortController();
  req.on('close', () => ctl.abort()); // the visitor left: stop the search
  let r;
  try {
    r = await fetch(ORIGIN + '/api/search?' + q, {
      headers: { authorization: req.headers.authorization || '', 'x-proxy-key': key },
      signal: ctl.signal,
    });
  } catch (e) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json');
    return res.end('{"error":"The search server could not be reached. Please try again in a moment."}');
  }
  res.statusCode = r.status;
  res.setHeader('Content-Type', r.headers.get('content-type') || 'application/json');
  try {
    for await (const c of r.body) res.write(c);
  } catch (e) {
    /* visitor left or the stream ended early */
  }
  res.end();
};
