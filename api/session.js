import { createClient } from '@supabase/supabase-js';
import config from '../aleph.config.json' with { type: 'json' };
import { supabasePublishableKey } from '../src/auth-config.mjs';
import {
  accessCookie, refreshCookie, sameOrigin, sessionCookie, storeSession, clearSession,
} from '../src/browser-session.mjs';

const supabaseOrigin = new URL(config.identityProvider.issuer).origin;

function createAuth() {
  return createClient(supabaseOrigin, supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, options) => fetch(url, {
      ...options, redirect: 'error', signal: AbortSignal.timeout(6000),
    }) },
  }).auth;
}

export function createSessionHandler(authForRequest = createAuth) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = (status, error) => res.status(status).json({ error });
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return fail(405, 'POST 요청만 허용합니다.');
    }
    if (!sameOrigin(req)) return fail(403, '허용되지 않은 요청입니다.');

    const { action, email, password } = req.body ?? {};
    try {
      if (action === 'login') {
        if (typeof email !== 'string' || !email.trim() || email.length > 254
            || typeof password !== 'string' || !password || password.length > 1024) {
          return fail(400, '이메일과 비밀번호를 확인해 주세요.');
        }
        const auth = authForRequest();
        const { data, error } = await auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          if (error.status === 429) return fail(429, '잠시 후 다시 로그인해 주세요.');
          if (error.status >= 500 || !error.status) return fail(503, '로그인 서버에 연결할 수 없습니다.');
          return fail(401, '이메일을 확인했는지, 이메일과 비밀번호가 맞는지 확인해 주세요.');
        }
        if (!data?.session || !storeSession(res, data.session)) {
          return fail(503, '로그인 세션을 만들 수 없습니다.');
        }
        return res.status(200).json({ signedIn: true });
      }

      if (action !== 'resume' && action !== 'logout') return fail(400, '지원하지 않는 작업입니다.');
      const access = sessionCookie(req, accessCookie);
      const refresh = sessionCookie(req, refreshCookie);
      if (!access && !refresh) return res.status(200).json({ signedIn: false });
      const auth = authForRequest();
      if (action === 'logout') {
        try {
          const token = access || (await auth.refreshSession({ refresh_token: refresh })).data?.session?.access_token;
          if (token) await auth.admin.signOut(token, 'local');
        } finally {
          clearSession(res);
        }
        return res.status(200).json({ signedIn: false });
      }
      if (access) {
        const { data, error } = await auth.getUser(access);
        if (!error && data?.user) return res.status(200).json({ signedIn: true });
        if (error && (error.status >= 500 || !error.status)) {
          return fail(503, '로그인 서버에 연결할 수 없습니다.');
        }
      }
      if (refresh) {
        const { data, error } = await auth.refreshSession({ refresh_token: refresh });
        if (!error && data?.session && storeSession(res, data.session)) {
          return res.status(200).json({ signedIn: true });
        }
        if (error && (error.status >= 500 || error.status === 429 || !error.status)) {
          return fail(503, '로그인 서버에 연결할 수 없습니다.');
        }
      }
      clearSession(res);
      return res.status(200).json({ signedIn: false });
    } catch {
      return fail(503, '로그인 요청을 처리할 수 없습니다.');
    }
  };
}

export default createSessionHandler();
