import config from '../aleph.config.json' with { type: 'json' };

export const accessCookie = '__Host-vault-access';
export const refreshCookie = '__Host-vault-refresh';
const appOrigin = new URL(config.publicAppUrl).origin;
const cookieOptions = 'Path=/; Secure; HttpOnly; SameSite=Strict';

export function sameOrigin(req) {
  return req.headers?.origin === appOrigin;
}

export function sessionCookie(req, name) {
  const header = req.headers?.cookie;
  if (typeof header !== 'string') return null;
  for (const entry of header.split(';')) {
    const cookie = entry.trim();
    if (!cookie.startsWith(`${name}=`)) continue;
    const value = cookie.slice(name.length + 1);
    return /^[A-Za-z0-9_.-]{1,3800}$/u.test(value) ? value : null;
  }
  return null;
}

export function storeSession(res, session) {
  const { access_token: access, refresh_token: refresh, expires_in: expires } = session;
  if (![access, refresh].every(token => typeof token === 'string'
      && /^[A-Za-z0-9_.-]{1,3800}$/u.test(token))
      || !Number.isSafeInteger(expires) || expires <= 0) return false;
  res.setHeader('Set-Cookie', [
    `${accessCookie}=${access}; ${cookieOptions}; Max-Age=${expires}`,
    `${refreshCookie}=${refresh}; ${cookieOptions}; Max-Age=604800`,
  ]);
  return true;
}

export function clearSession(res) {
  res.setHeader('Set-Cookie', [accessCookie, refreshCookie].map(
    name => `${name}=; ${cookieOptions}; Max-Age=0`,
  ));
}
