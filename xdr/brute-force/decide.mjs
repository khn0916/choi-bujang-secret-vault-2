const PATTERNS = {
  repeated: { name: 'repeated_login_failures', minimumFailures: 30 },
  spray: { name: 'password_spraying', minimumAccounts: 5 },
};
const failureSignal = /실패|failed|failure/iu;
const spraySignal = /같은 비밀번호|계정.{0,12}같은 간격|password spray/iu;

export function decide(alert) {
  const rule = alert?.rule;
  const level = Number(rule?.level);
  const tags = Array.isArray(rule?.mitre) ? rule.mitre : rule?.mitre?.id;
  const tagged = Array.isArray(tags) && tags.some(tag => /^T1110(?:\.\d{3})?$/u.test(tag));
  const description = typeof rule?.description === 'string' ? rule.description : '';
  const { srcip, srcuser, count, accounts } = alert?.data ?? {};
  const failures = Number(count);
  const accountCount = typeof accounts === 'string'
    ? new Set(accounts.split(',').map(item => item.trim()).filter(Boolean)).size : 0;
  const spray = spraySignal.test(description) && (accountCount >= PATTERNS.spray.minimumAccounts
    || (/계정\s*\d+개|여러 계정|password spray/iu.test(description) && failures >= PATTERNS.spray.minimumAccounts));
  const repeated = failureSignal.test(description) && Number.isInteger(failures)
    && failures >= PATTERNS.repeated.minimumFailures && typeof srcuser === 'string' && srcuser.length > 0;
  const sourceKnown = typeof srcip === 'string' && srcip.trim().length > 0;
  const name = spray ? PATTERNS.spray.name : PATTERNS.repeated.name;

  if (tagged && level >= 10 && sourceKnown && (spray || repeated)) {
    return { action: 'block', confidence: spray ? 0.95 : 0.91, reason: name };
  }
  if ((tagged || spray || repeated) && (failureSignal.test(description) || spray)) {
    return { action: 'alert', confidence: 0.62, reason: name };
  }
  return { action: 'record', confidence: 0.15, reason: 'no_brute_force_pattern' };
}
