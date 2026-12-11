const checks = [
  { name: '배포 버전 조회', path: '/aleph.json', status: 200, detail: '12단계 배포 정보' },
  { name: '학생 판정·탐지 가상 시험', path: '/api/operations', status: 200, detail: '등록 허용 · 미등록 거부 · 121건 회수 제안' },
  { name: '비로그인 메모 목록', path: '/api/notes', status: 401, detail: '로그인 요구' },
  { name: '비로그인 공지 조회', path: '/api/notices', status: 401, detail: '로그인 요구' },
  { name: '읽기 방식의 복구 요청', path: '/api/restore', status: 405, detail: 'POST만 허용' },
  { name: '본인 메모 요청', detail: '서명한 승인 기기의 본인 요청 허용' },
  { name: '타인 메모 요청', detail: '다른 소유자의 메모 거부' },
  { name: '회수된 신원 요청', detail: '운영 엔진에서 거부' },
  { name: '지정 시험 메모 복구', detail: '승인된 복구와 사본 해시 일치' },
  { name: '공식 총공세 41종', detail: 'ALEPH 심판에서 시험별 판정 확인' },
];

const run = document.querySelector('#run');
const status = document.querySelector('#status');
const policy = document.querySelector('#policy');
const detection = document.querySelector('#detection');
const results = document.querySelector('#results');
const time = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'medium',
});
const display = new Map([
  ['allow', '허용'], ['deny', '거부'], ['observe', '관찰'], ['propose_revocation', '회수 제안'],
]);

for (const check of checks) {
  const row = results.insertRow();
  const name = document.createElement('th');
  name.scope = 'row';
  name.textContent = check.name;
  row.append(name);
  row.insertCell().textContent = check.status ? `HTTP ${check.status} · ${check.detail}` : check.detail;
  check.result = row.insertCell();
  check.result.textContent = check.path ? '미실행' : '이 화면에서 미실행';
  check.requestId = row.insertCell();
  check.requestId.textContent = '—';
  check.checkedAt = row.insertCell();
  check.checkedAt.textContent = '—';
}

async function runCheck(check) {
  try {
    const response = await fetch(check.path, {
      credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    const data = await response.json().catch(() => null);
    let expected = response.status === check.status;
    let summary = '';
    if (check.path === '/aleph.json') {
      expected &&= data?.step === 12 && /^[a-f0-9]{40}$/u.test(data?.commit);
      if (expected) summary = ` · 커밋 ${data.commit.slice(0, 12)}`;
    } else if (check.path === '/api/operations') {
      const rules = data?.policy?.rules;
      const decisions = [data?.policy?.approved, data?.policy?.unregistered];
      const actions = [data?.detection?.normal, data?.detection?.burst];
      if (response.ok && Array.isArray(rules) && rules.every(rule => typeof rule === 'string')
          && [...decisions, ...actions].every(value => display.has(value))) {
        policy.textContent = `${rules.join(', ')} · 등록 ${display.get(decisions[0])}, 미등록 ${display.get(decisions[1])}`;
        detection.textContent = `가상 사건 120건 ${display.get(actions[0])} · 121건 ${display.get(actions[1])}`;
      }
      expected &&= Array.isArray(rules) && rules.length > 0 && decisions[0] === 'allow'
        && decisions[1] === 'deny' && actions[0] === 'observe' && actions[1] === 'propose_revocation';
    } else {
      expected &&= typeof data?.error === 'string';
    }
    check.result.textContent = `HTTP ${response.status} · ${expected ? '기대와 일치' : '기대와 다름'}${summary}`;
    check.requestId.textContent = response.headers.get('x-request-id')
      ?? response.headers.get('x-vercel-id') ?? '응답에 없음';
    return expected;
  } catch {
    check.result.textContent = '응답 확인 실패';
    check.requestId.textContent = '—';
    return false;
  } finally {
    check.checkedAt.textContent = time.format(new Date());
  }
}

run.addEventListener('click', async () => {
  run.disabled = true;
  policy.textContent = '응답 미확인';
  detection.textContent = '응답 미확인';
  status.textContent = '응답을 확인하는 중입니다.';
  const outcomes = await Promise.all(checks.filter(check => check.path).map(runCheck));
  status.textContent = `학생 점검 ${outcomes.length}건 중 ${outcomes.filter(Boolean).length}건이 기대와 일치합니다.`;
  run.disabled = false;
});
