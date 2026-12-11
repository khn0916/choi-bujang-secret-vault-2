import { randomUUID } from 'node:crypto';
import { decide, RULE_IDS } from '../src/decider.mjs';
import { detect } from '../src/detect.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET 요청만 허용합니다.' });
  }

  const requestId = randomUUID();
  const request = { requestId, service: 'notices', method: 'GET',
    path: '/api/notices', route: 'GET /api/notices' };
  const [approved, unregistered] = await Promise.all([
    decide({ ...request, deviceRegistered: true }),
    decide({ ...request, deviceRegistered: false }),
  ]);
  const event = { at: '2026-01-01T00:00:00Z', method: 'GET', identity: { sub: 'operations_fixture' } };
  const normal = detect(Array.from({ length: 120 }, () => event));
  const burst = detect(Array.from({ length: 121 }, () => event));

  res.setHeader('X-Request-Id', requestId);
  return res.status(200).json({
    checkedAt: new Date().toISOString(),
    policy: { rules: RULE_IDS, approved: approved.decision, unregistered: unregistered.decision },
    detection: { normal: normal.action, burst: burst.action },
  });
}
