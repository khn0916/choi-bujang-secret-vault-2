import config from '../aleph.config.json' with { type: 'json' };
import { createLoginVerifier } from './verify-login.mjs';
import { accessCookie, sessionCookie } from './browser-session.mjs';

let verifier;

export function verifyApplicationLogin(authorization) {
  verifier ??= createLoginVerifier({ config, supabaseSecretKey: process.env.SUPABASE_SECRET_KEY });
  return verifier(authorization);
}

export function requestAuthorization(req) {
  if (req.headers?.authorization) return req.headers.authorization;
  const token = sessionCookie(req, accessCookie);
  return token ? `Bearer ${token}` : null;
}
