import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';

const fixture = new URL('../fixtures/brute-force.json', import.meta.url);
const sensitive = /(?:password|passwd|비밀번호|token|secret|authorization|api.?key)\s*[:=]|\bBearer\s+|\beyJ[\w-]+\.|-----BEGIN|[\w.%+-]+@[\w.-]+\.[a-z]{2,}/iu;

export async function readAlerts() {
  const data = JSON.parse(await readFile(fixture, 'utf8'));
  if (data.schema !== 'aleph.xdr.fixture.v1' || data.moduleKey !== 'brute-force'
      || !Array.isArray(data.alerts)) throw new TypeError('무차별 로그인 경보 묶음 형식이 아닙니다.');
  return data.alerts.map(alert => {
    const { timestamp, rule, data } = alert;
    const description = typeof rule?.description === 'string' && !sensitive.test(rule.description)
      ? rule.description : '[가림]';
    return {
      timestamp: typeof timestamp === 'string' && Number.isFinite(Date.parse(timestamp))
        ? new Date(timestamp).toISOString() : null,
      sourceIp: typeof data?.srcip === 'string' && isIP(data.srcip) ? data.srcip : null,
      account: /^user\d+$/u.test(data?.srcuser) ? data.srcuser : null,
      level: Number.isInteger(rule?.level) ? rule.level : null,
      description,
    };
  });
}
