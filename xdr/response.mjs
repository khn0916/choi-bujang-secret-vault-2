import { appendFile, readFile } from 'node:fs/promises';
import { isIP } from 'node:net';

const logFile = new URL('./alerts.log', import.meta.url);
const durationMs = 15 * 60 * 1000;
const sensitive = /(?:password|passwd|비밀번호|token|secret|authorization|api.?key)\s*[:=]|\bBearer\s+|\beyJ[\w-]+\.|-----BEGIN|[\w.%+-]+@[\w.-]+\.[a-z]{2,}/iu;

export async function readFixtureAlerts(moduleKey) {
  const fixture = new URL('./fixtures/' + moduleKey + '.json', import.meta.url);
  const batch = JSON.parse(await readFile(fixture, 'utf8'));
  if (batch.schema !== 'aleph.xdr.fixture.v1' || batch.moduleKey !== moduleKey
      || !Array.isArray(batch.alerts)) throw new TypeError('경보 묶음 형식이 아닙니다.');
  return batch.alerts.map(({ timestamp, rule, data }) => ({
    timestamp: typeof timestamp === 'string' && Number.isFinite(Date.parse(timestamp))
      ? new Date(timestamp).toISOString() : null,
    sourceIp: typeof data?.srcip === 'string' && isIP(data.srcip) ? data.srcip : null,
    account: /^(?:user|admin)\d+$|^svc-lab$/u.test(data?.srcuser) ? data.srcuser : null,
    level: Number.isInteger(rule?.level) ? rule.level : null,
    description: typeof rule?.description === 'string' && !sensitive.test(rule.description)
      ? rule.description : '[가림]',
  }));
}

export async function respondToAlert(moduleKey, decide, alert, { now = Date.now(), log = logFile } = {}) {
  const { action, confidence, reason } = decide(alert);
  if (action === 'record' || typeof alert?.id !== 'string' || !/^[a-z0-9_-]{1,80}$/iu.test(alert.id)) return null;
  const alertId = alert.id;
  const sourceIp = alert.data?.srcip;
  const detectedAt = Date.parse(alert.timestamp);
  const expiresAt = detectedAt + durationMs;
  const denialRule = action === 'block' && confidence >= 0.85
    && typeof sourceIp === 'string' && isIP(sourceIp) && detectedAt <= now && expiresAt > now
    ? { action: 'deny', sourceIp, alertId, expiresAt: new Date(expiresAt).toISOString() } : null;
  await appendFile(log, JSON.stringify({ moduleKey, alertId, action, confidence, reason, denialRule }) + '\n', 'utf8');
  return denialRule;
}

export async function decideWithXdr(request, verifiedSourceIp, rules, baseDecide, now = Date.now()) {
  const baseline = await baseDecide(request);
  if (baseline.decision !== 'allow' || typeof verifiedSourceIp !== 'string' || !isIP(verifiedSourceIp)) {
    return { decision: baseline.decision, baseline, denialRule: null };
  }
  const denialRule = rules.find(rule => rule?.action === 'deny'
    && rule.sourceIp === verifiedSourceIp && typeof rule.alertId === 'string' && Date.parse(rule.expiresAt) > now);
  return { decision: denialRule ? 'deny' : baseline.decision, baseline, denialRule: denialRule ?? null };
}
