import { generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions } from '@simplewebauthn/server';
import { requestAuthorization, verifyApplicationLogin } from '../src/application-login.mjs';
import { sameOrigin } from '../src/browser-session.mjs';
import { allowedBrowserOperation, deviceOrigin, deviceSession, enrollmentRequest,
  operationHash } from '../src/device-proof.mjs';

const expires = () => new Date(Date.now() + 120000).toISOString();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, error) => res.status(status).json({ error });
  if (req.method !== 'POST' || !sameOrigin(req)) return fail(403, '허용되지 않은 요청입니다.');
  const authorization = requestAuthorization(req);
  if (!authorization) return fail(401, '로그인이 필요합니다.');
  try {
    const user = await verifyApplicationLogin(authorization);
    const session = user && deviceSession(user, authorization);
    if (!session) return fail(401, '현재 로그인 세션을 확인할 수 없습니다.');
    const { action, assertion, method, path, body } = req.body ?? {};
    let enrolled = await enrollmentRequest(session);
    if (action === 'status') {
      const state = !enrolled?.credential_id ? 'unregistered' : enrolled.approved_at ? 'approved' : 'pending';
      return res.status(200).json({ state, requestId: enrolled?.enrollment_id });
    }
    if (action === 'enroll') {
      if (enrolled?.credential_id) return fail(409, '이미 등록을 요청한 기기입니다.');
      if (!enrolled) enrolled = await enrollmentRequest(session, 'POST');
      const options = await generateRegistrationOptions({
        rpName: 'BYTE BACK 자료실', rpID: deviceOrigin.hostname,
        userName: user.userId, userID: new TextEncoder().encode(user.userId),
        attestationType: 'none',
        preferredAuthenticatorType: 'localDevice',
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      });
      const saved = await enrollmentRequest(session, 'PATCH', {
        challenge: options.challenge, challenge_binding: 'register', challenge_expires: expires(),
      }, { credential_id: 'is.null' });
      if (!saved) return fail(409, '기기 상태가 변경되었습니다.');
      return res.status(200).json({ options });
    }
    if (action === 'register') {
      if (!enrolled?.challenge || enrolled.challenge_binding !== 'register'
          || !(Date.parse(enrolled.challenge_expires) > Date.now())) return fail(409, '등록 요청이 만료됐습니다.');
      let result;
      try {
        result = await verifyRegistrationResponse({
          response: assertion, expectedChallenge: enrolled.challenge,
          expectedOrigin: deviceOrigin.origin, expectedRPID: deviceOrigin.hostname,
          requireUserVerification: true,
        });
      } catch {
        return fail(403, '기기 확인에 실패했습니다.');
      }
      if (!result.verified) return fail(403, '기기 확인에 실패했습니다.');
      const credential = result.registrationInfo.credential;
      const saved = await enrollmentRequest(session, 'PATCH', {
        credential_id: credential.id, credential_public_key: Buffer.from(credential.publicKey).toString('base64url'),
        sign_count: credential.counter, challenge: null, challenge_binding: null, challenge_expires: null,
      }, { challenge: `eq.${enrolled.challenge}`, credential_id: 'is.null' });
      if (!saved) return fail(409, '기기 등록 상태가 변경되었습니다.');
      return res.status(200).json({ state: 'pending', requestId: saved.enrollment_id });
    }
    if (action === 'challenge' && allowedBrowserOperation(method, path)) {
      if (!enrolled?.approved_at || !enrolled.credential_id) return fail(403, '기기 승인이 필요합니다.');
      const options = await generateAuthenticationOptions({
        rpID: deviceOrigin.hostname, userVerification: 'required',
        allowCredentials: [{ id: enrolled.credential_id }],
      });
      const saved = await enrollmentRequest(session, 'PATCH', {
        challenge: options.challenge, challenge_binding: operationHash(method, path, body), challenge_expires: expires(),
      }, { approved_at: 'not.is.null' });
      if (!saved) return fail(403, '기기 승인이 필요합니다.');
      return res.status(200).json({ options });
    }
    return fail(400, '지원하지 않는 요청입니다.');
  } catch {
    return fail(503, '기기 상태를 확인할 수 없습니다.');
  }
}
