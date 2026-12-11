import config from '../aleph.config.json' with { type: 'json' };
import { requestAuthorization, verifyApplicationLogin } from '../src/application-login.mjs';
import { sameOrigin } from '../src/browser-session.mjs';
import { callRestoreRpc } from '../src/restore-storage.mjs';
import { verifyDeviceProof } from '../src/device-proof.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const fail = (status, error) => res.status(status).json({ error });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(405, 'POST 요청만 허용합니다.');
  }
  const authorization = requestAuthorization(req);
  if (!authorization) return fail(401, '로그인이 필요합니다.');
  if (!req.headers?.authorization && !sameOrigin(req)) return fail(403, '허용되지 않은 요청입니다.');

  try {
    const user = await verifyApplicationLogin(authorization);
    if (!user) return fail(401, '로그인 토큰이 유효하지 않습니다.');
    const judgeB = user.kind === 'judge' && user.identity === 'b';
    if (user.kind !== 'student' && !judgeB) return fail(403, '시험 복구 권한이 없습니다.');
    const id = req.body?.id ?? req.body?.noteId ?? null;
    if (!(id === null && judgeB) && (typeof id !== 'string' || !uuid.test(id))) {
      return fail(400, '복구할 시험 메모의 UUID를 입력해 주세요.');
    }
    if (!await verifyDeviceProof(req, user, authorization, '/api/restore')) {
      return fail(403, '승인된 기기의 요청 서명이 필요합니다.');
    }

    const project = new URL(process.env.SUPABASE_URL);
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!secret || project.origin !== new URL(config.identityProvider.issuer).origin) {
      return fail(503, '복구 저장소에 연결할 수 없습니다.');
    }
    const response = await callRestoreRpc(project, secret, 'defense_restore_fixture', {
      p_id: id, p_owner: user.userId, p_run: judgeB ? user.runId : null,
    });
    if (!response.ok) return fail(409, '사본의 무결성 또는 복구 대상이 일치하지 않습니다.');
    const restored = await response.json();
    if (!restored) return fail(404, '이 계정의 복구 가능한 시험 메모가 없습니다.');
    return res.status(200).json({ restored: true, id: restored.id, contentHash: restored.contentHash });
  } catch {
    return fail(503, '시험 메모를 복구할 수 없습니다.');
  }
}
