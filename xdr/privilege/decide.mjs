const PATTERNS = [
  ['unexpected_admin_membership', /관리자 그룹.{0,30}(추가|들어가|다시 관리자로)/iu],
  ['unexpected_privileged_execution', /관리자 명령.{0,24}실행|관리자 권한으로 바뀌/iu],
];
const inconclusive = /취소|실패|변경은 없|관리자 그룹은 아닙/iu;

export function decide(alert) {
  const rule = alert?.rule;
  const tags = Array.isArray(rule?.mitre) ? rule.mitre : rule?.mitre?.id;
  const tagged = Array.isArray(tags) && tags.some(tag => /^(?:T1068|T1078)(?:\.|$)/u.test(tag));
  const description = typeof rule?.description === 'string' ? rule.description : '';
  const pattern = PATTERNS.find(([, signal]) => signal.test(description));
  if (tagged && Number(rule.level) >= 10 && pattern && !inconclusive.test(description)) {
    return { action: 'block', confidence: 0.93, reason: pattern[0] };
  }
  if (tagged && Number(rule.level) >= 5) {
    return { action: 'alert', confidence: 0.57, reason: pattern?.[0] ?? 'unconfirmed_privilege_change' };
  }
  return { action: 'record', confidence: 0.13, reason: 'no_privilege_pattern' };
}
