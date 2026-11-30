/* Stand-in for Supabase's "who is this token?" endpoint, for local tests only. Token "good.good.good" is a signed-in visitor. */
require('http')
  .createServer((req, res) => {
    const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    res.setHeader('content-type', 'application/json');
    if (req.url.startsWith('/auth/v1/user') && t === 'good.good.good')
      return res.end(
        JSON.stringify({
          id: 'u-123',
          app_metadata: { provider: 'google' },
          email: 'test@example.com',
          email_confirmed_at: '2026-01-01',
          user_metadata: { full_name: 'Test Seller' },
        })
      );
    if (req.url.startsWith('/auth/v1/user') && t === 'email.pw.user')
      return res.end(
        JSON.stringify({
          id: 'u-999',
          email: 'x@example.com',
          email_confirmed_at: '2026-01-01',
          app_metadata: { provider: 'email' },
          identities: [{ provider: 'email' }],
        })
      );
    res.statusCode = 401;
    res.end(JSON.stringify({ msg: 'invalid JWT' }));
  })
  .listen(9199, () => console.log('mock supabase on 9199'));
