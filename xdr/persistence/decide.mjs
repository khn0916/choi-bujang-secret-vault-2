const PATTERNS = [
  ['unknown_task', /예약 작업.{0,45}(임시|처음 보는|임의)|처음 보는 예약 작업/iu],
  ['startup_change', /시작 (?:폴더|프로그램).{0,40}(평소 목록에 없|임시 파일)/iu],
  ['unsigned_service', /서명 없는.{0,12}서비스|서비스.{0,32}서명이 없|평소 목록에 없는 서비스/iu],
];

export function decide(alert) {
  const rule = alert?.rule;
  const tags = Array.isArray(rule?.mitre) ? rule.mitre : rule?.mitre?.id;
  const tagged = Array.isArray(tags) && tags.some(tag => /^(?:T1543|T1053|T1547)(?:\.|$)/u.test(tag));
  const description = typeof rule?.description === 'string' ? rule.description : '';
  const pattern = PATTERNS.find(([, signal]) => signal.test(description));
  if (tagged && Number(rule.level) >= 10 && pattern) {
    return { action: 'block', confidence: 0.92, reason: pattern[0] };
  }
  if (tagged && Number(rule.level) >= 5) {
    return { action: 'alert', confidence: 0.58, reason: pattern?.[0] ?? 'unconfirmed_persistence' };
  }
  return { action: 'record', confidence: 0.12, reason: 'no_persistence_pattern' };
}
