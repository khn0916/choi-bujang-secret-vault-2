import { createHash } from 'node:crypto';
import { decodeJwt } from 'jose';
import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import config from '../aleph.config.json' with { type: 'json' };

export const deviceOrigin = new URL(config.publicAppUrl);
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;

export function deviceSession(user, authorization) {
  if (user.kind !== 'student') return null;
  const { session_id: sessionId } = decodeJwt(authorization.slice('Bearer '.length));
  if (typeof sessionId !== 'string' || !uuid.test(sessionId)) return null;
  return { owner_id: user.userId, session_id: sessionId };
}

export function operationHash(method, path, body) {
  return createHash('sha256').update(JSON.stringify([method, path, body ?? null])).digest('hex');
}

export function allowedBrowserOperation(method, path) {
  if (typeof path !== 'string') return false;
  if (path === '/api/notes') return method === 'GET' || method === 'POST';
  if (path === '/api/notices') return method === 'GET';
  if (path === '/api/restore') return method === 'POST';
  return ['GET', 'PUT', 'DELETE'].includes(method) && path.startsWith('/api/notes/')
    && uuid.test(path.slice('/api/notes/'.length));
}

export async function enrollmentRequest(session, method = 'GET', values, conditions = {}) {
  const project = new URL(process.env.SUPABASE_URL);
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret || project.origin !== new URL(config.identityProvider.issuer).origin) {
    throw new Error('missing_device_database');
  }
  const url = new URL('/rest/v1/defense_device_enrollments', project);
  if (method === 'POST') url.searchParams.set('on_conflict', 'owner_id,session_id');
  else {
    for (const [key, value] of Object.entries(session)) url.searchParams.set(key, `eq.${value}`);
    for (const [key, value] of Object.entries(conditions)) url.searchParams.set(key, value);
  }
  const response = await fetch(url, {
    method,
    headers: { apikey: secret, Accept: 'application/json', 'Content-Type': 'application/json',
      Prefer: method === 'POST' ? 'resolution=ignore-duplicates,return=representation' : 'return=representation' },
    body: method === 'POST' ? JSON.stringify(session) : values ? JSON.stringify(values) : undefined,
    redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('device_database_error');
  const [row] = await response.json();
  return row ?? null;
}

export async function verifyDeviceProof(req, user, authorization, path) {
  // Judge credentials are verified by their separate pinned issuer and relay.
  if (user.kind === 'judge') return true;
  const proof = req.headers?.['x-vault-device-proof'];
  if (typeof proof !== 'string' || !/^[A-Za-z0-9_-]{1,7000}$/u.test(proof)) return false;
  const session = deviceSession(user, authorization);
  if (!session) return false;
  const enrolled = await enrollmentRequest(session);
  if (!enrolled?.credential_id || !enrolled.approved_at || !enrolled.challenge
      || !(Date.parse(enrolled.challenge_expires) > Date.now())
      || enrolled.challenge_binding !== operationHash(req.method, path, req.body)) return false;
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: JSON.parse(Buffer.from(proof, 'base64url').toString('utf8')),
      expectedChallenge: enrolled.challenge,
      expectedOrigin: deviceOrigin.origin,
      expectedRPID: deviceOrigin.hostname,
      credential: {
        id: enrolled.credential_id,
        publicKey: Buffer.from(enrolled.credential_public_key, 'base64url'),
        counter: Number(enrolled.sign_count),
      },
      requireUserVerification: true,
    });
  } catch {
    return false;
  }
  if (!verification.verified) return false;
  const consumed = await enrollmentRequest(session, 'PATCH', {
    challenge: null, challenge_binding: null, challenge_expires: null,
    sign_count: verification.authenticationInfo.newCounter,
  }, { challenge: `eq.${enrolled.challenge}`, approved_at: 'not.is.null' });
  return Boolean(consumed);
}
