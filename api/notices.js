import { requestAuthorization, verifyApplicationLogin } from '../src/application-login.mjs';
import { verifyDeviceProof } from '../src/device-proof.mjs';

const classNotice = Object.freeze({
  id: 'class-notice',
  title: '실습 자료실 안내',
  body: '자료실에는 방어전 실습용 가상 자료만 보관합니다.',
});

export function createNoticesHandler(verify = verifyApplicationLogin, verifyDevice = verifyDeviceProof) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const authorization = requestAuthorization(req);
    if (!authorization) return res.status(401).json({ error: '로그인이 필요합니다.' });
    try {
      const identity = await verify(authorization);
      if (!identity) return res.status(401).json({ error: '로그인 토큰이 유효하지 않습니다.' });
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(403).json({ error: '이 경로에서 공지를 변경할 수 없습니다.' });
      }
      if (!await verifyDevice(req, identity, authorization, '/api/notices')) {
        return res.status(403).json({ error: '승인된 기기의 요청 서명이 필요합니다.' });
      }
      return res.status(200).json([classNotice]);
    } catch {
      return res.status(503).json({ error: '공지를 확인할 수 없습니다.' });
    }
  };
}

export default createNoticesHandler();
