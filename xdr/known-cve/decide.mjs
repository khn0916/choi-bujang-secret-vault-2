const PATTERNS = {
  confirmed: 'confirmed_lookup',
  probe: 'vulnerability_probe',
};
const lookupEvidence = /(?:원격|문서용) 조회 구문|CVE-2021-44228 형태|CVE-2021-44228 표기/iu;
const incomplete = /구문은 없|완전한 구문은 아닙|형태가 잘린/iu;

export function decide(alert) {
  const rule = alert?.rule;
  const tags = Array.isArray(rule?.mitre) ? rule.mitre : rule?.mitre?.id;
  const tagged = Array.isArray(tags) && tags.includes('T1190');
  const description = typeof rule?.description === 'string' ? rule.description : '';
  const data = alert?.data;
  const requestEvidence = typeof data?.url === 'string' || typeof data?.useragent === 'string';
  if (tagged && Number(rule.level) >= 10 && requestEvidence
      && lookupEvidence.test(description) && !incomplete.test(description)) {
    return { action: 'block', confidence: 0.94, reason: PATTERNS.confirmed };
  }
  if (tagged && Number(rule.level) >= 5) {
    return { action: 'alert', confidence: 0.57, reason: PATTERNS.probe };
  }
  return { action: 'record', confidence: 0.13, reason: 'no_vulnerability_signal' };
}
