import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const START = Date.UTC(2026, 9, 1, 0, 0, 0);
const subject = 'learner_fixture';

function reads(count, { intervalSeconds = 2, owner = subject, start = START } = {}) {
  return Array.from({ length: count }, (_, index) => ({
    at: new Date(start + index * intervalSeconds * 1000).toISOString(),
    method: 'GET', identity: { sub: owner },
  }));
}

const cases = [
  { name: '정상 조회 30건', events: reads(30), expected: { action: 'observe' } },
  { name: '10분 안에 120건', events: reads(120), expected: { action: 'observe' } },
  { name: '10분 안에 121건', events: reads(121), expected: {
    action: 'propose_revocation', reasonCode: 'burst_read', subject } },
  { name: '폭주 조회 200건', events: reads(200), expected: {
    action: 'propose_revocation', reasonCode: 'burst_read', subject } },
  { name: '서로 다른 사용자 각 100건', events: [...reads(100),
    ...reads(100, { owner: 'other_fixture' })].sort((a, b) => a.at.localeCompare(b.at)),
  expected: { action: 'observe' } },
  { name: '10분 밖으로 흩어진 조회 200건', events: reads(200,
    { intervalSeconds: 7 }), expected: { action: 'observe' } },
  { name: '순서가 뒤바뀐 정확히 10분 범위의 조회 121건',
    events: reads(121, { intervalSeconds: 5 }).reverse(), expected: {
      action: 'propose_revocation', reasonCode: 'burst_read', subject } },
  { name: '조회 120건과 수정 한 건', events: [...reads(120),
    { ...reads(1)[0], method: 'PUT' }], expected: { action: 'observe' } },
];

// This is a practice contract, not a live engine assertion or judge score.
export async function checkDetection(detect) {
  if (typeof detect !== 'function') throw new TypeError('src/detect.mjs에서 detect 함수를 내보내야 합니다.');
  const results = [];
  for (const item of cases) {
    const actual = await detect(item.events);
    const expectedFields = Object.entries(item.expected);
    const passed = actual !== null && typeof actual === 'object'
      && Object.getPrototypeOf(actual) === Object.prototype
      && Reflect.ownKeys(actual).filter(key => Object.prototype.propertyIsEnumerable.call(actual, key))
        .length === expectedFields.length
      && expectedFields.every(([key, value]) =>
        Object.prototype.propertyIsEnumerable.call(actual, key) && actual[key] === value);
    results.push({ name: item.name, passed, action: actual?.action,
      reasonCode: actual?.reasonCode });
  }
  return results;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { detect } = await import('../src/detect.mjs');
    const results = await checkDetection(detect);
    for (const item of results) {
      const result = [item.action, item.reasonCode].filter(Boolean).join(' · ');
      process.stdout.write(`${item.passed ? '통과' : '확인 필요'} · ${item.name} · ${result}\n`);
    }
    process.stdout.write('가상 사건 연습이며 실제 접속 회수나 심판 통과 증거가 아닙니다.\n');
    if (results.some(item => !item.passed)) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`탐지 연습 첫 오류: ${error.message}\n`);
    process.exitCode = 1;
  }
}
