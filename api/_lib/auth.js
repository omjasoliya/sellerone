/* SellerOne · checks a visitor's Google sign-in (a Supabase login token) before the AI assistant spends any credit.
   We ask Supabase "whose token is this?"; a forged, expired or missing token is refused. The publishable key below is public by design (it is also in config.js). */
const SB_URL = (process.env.SUPABASE_URL || 'https://gigccgfamgkujeirwgol.supabase.co').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_WTVwYxT6PODQOgRcIH8-2Q_BTmogms1';
const SEEN = new Map(); // token -> { user, until }: a recent good answer is reused for 5 minutes

function fail(code) {
  const e = new Error(code);
  e.code = code;
  return e;
}

async function verifyUser(token) {
  token = String(token || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || token.length > 4000) return null;
  const hit = SEEN.get(token),
    now = Date.now();
  if (hit && hit.until > now) return hit.user;
  let r;
  try {
    r = await fetch(SB_URL + '/auth/v1/user', {
      headers: { apikey: SB_KEY, authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(6000),
    });
  } catch (e) {
    throw fail('auth_unavailable');
  }
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw fail('auth_unavailable');
  const j = await r.json().catch(() => null);
  if (!j || !j.id) return null;
  const viaGoogle =
    (j.app_metadata && j.app_metadata.provider === 'google') ||
    (j.identities || []).some(i => i && i.provider === 'google');
  if (!viaGoogle) return null; // only Google sign-in counts: an account made another way (for example email and password) is refused
  const m = j.user_metadata || {};
  const user = { id: j.id, email: j.email || '', name: m.full_name || m.name || '', verified: !!j.email_confirmed_at };
  if (SEEN.size > 2000) SEEN.clear();
  SEEN.set(token, { user, until: now + 300000 });
  return user;
}

module.exports = { verifyUser };
