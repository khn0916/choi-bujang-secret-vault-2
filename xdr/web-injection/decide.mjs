const PATTERNS = [
  ['path_traversal', /경로.{0,20}(거슬러|이탈)|path traversal/iu],
  ['command_injection', /명령 구분자|command injection/iu],
  ['script_injection', /스크립트.{0,9}(삽입|표식)|script injection/iu],
  ['sql_injection', /SQL.{0,9}(구문|표식)|데이터베이스 조회를 이어|sql injection/iu],
];

export function decide(alert) {
  const rule = alert?.rule;
  const tags = Array.isArray(rule?.mitre) ? rule.mitre : rule?.mitre?.id;
  const tagged = Array.isArray(tags) && tags.includes('T1190');
  const description = typeof rule?.description === 'string' ? rule.description : '';
  const pattern = PATTERNS.find(([, signal]) => signal.test(description));
  const count = Number(alert?.data?.count);
  if (tagged && Number(rule.level) >= 10 && count >= 5 && pattern) {
    return { action: 'block', confidence: 0.92, reason: pattern[0] };
  }
  if (tagged && Number(rule.level) >= 5) {
    return { action: 'alert', confidence: 0.59, reason: pattern?.[0] ?? 'weak_injection_signal' };
  }
  return { action: 'record', confidence: 0.14, reason: 'no_injection_pattern' };
}
