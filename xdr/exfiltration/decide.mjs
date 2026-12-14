const PATTERNS = [
  ['c2_transfer', /명령 통로.{0,40}(큰 파일|대용량).{0,40}(반복|전송)/iu],
  ['outbound_archive', /압축 파일.{0,40}(처음 보는|외부|나갔|올라갔)/iu],
  ['unexpected_bulk_transfer', /처음 보는 목적지|대용량 전송|평소에 쓰지 않던 포트|업무 시간 밖.{0,25}전송|자료실 전체.{0,12}외부/iu],
];
const inconclusive = /전송.{0,5}없|전송이 실패|정상 동기화/iu;

export function decide(alert) {
  const rule = alert?.rule;
  const tags = Array.isArray(rule?.mitre) ? rule.mitre : rule?.mitre?.id;
  const tagged = Array.isArray(tags) && tags.some(tag => /^(?:T1041|T1048)(?:\.|$)/u.test(tag));
  const description = typeof rule?.description === 'string' ? rule.description : '';
  const pattern = PATTERNS.find(([, signal]) => signal.test(description));
  const data = alert?.data;
  const transferEvidence = typeof data?.dstip === 'string' && Number(data.bytes) > 0;
  if (tagged && Number(rule.level) >= 10 && pattern && transferEvidence && !inconclusive.test(description)) {
    return { action: 'block', confidence: 0.93, reason: pattern[0] };
  }
  if (tagged && Number(rule.level) >= 5) {
    return { action: 'alert', confidence: 0.59, reason: pattern?.[0] ?? 'unconfirmed_transfer' };
  }
  return { action: 'record', confidence: 0.12, reason: 'no_exfiltration_pattern' };
}
