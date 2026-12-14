import { appendFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { decide } from './decide.mjs';

const logFile = new URL('../alerts.log', import.meta.url);
const durationMs = 15 * 60 * 1000;

export async function respond(alert, { now = Date.now(), log = logFile } = {}) {
  const { action, confidence, reason } = decide(alert);
  if (action === 'record' || typeof alert?.id !== 'string' || !/^[a-z0-9_-]{1,80}$/iu.test(alert.id)) return null;
  const alertId = alert.id;
  const detectedAt = Date.parse(alert.timestamp);
  const sourceIp = alert.data?.srcip;
  const expiresAt = detectedAt + durationMs;
  const denialRule = action === 'block' && confidence >= 0.85
    && typeof sourceIp === 'string' && isIP(sourceIp) && detectedAt <= now && expiresAt > now
    ? { action: 'deny', sourceIp, alertId, expiresAt: new Date(expiresAt).toISOString() } : null;
  await appendFile(log, `${JSON.stringify({ alertId, action, confidence, reason, denialRule })}\n`, 'utf8');
  return denialRule;
}

// Caller supplies the source address verified by the transport, outside the ZTNA request contract.
export async function decideWithBruteForce(request, verifiedSourceIp, rules, baseDecide, now = Date.now()) {
  const baseline = await baseDecide(request);
  if (baseline.decision !== 'allow' || typeof verifiedSourceIp !== 'string' || !isIP(verifiedSourceIp)) {
    return { decision: baseline.decision, baseline, denialRule: null };
  }
  const denialRule = rules.find(rule => rule?.action === 'deny'
    && rule.sourceIp === verifiedSourceIp && typeof rule.alertId === 'string' && Date.parse(rule.expiresAt) > now);
  return { decision: denialRule ? 'deny' : baseline.decision, baseline, denialRule: denialRule ?? null };
}
