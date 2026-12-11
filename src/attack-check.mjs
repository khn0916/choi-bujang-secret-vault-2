// The student changes this check as each stage adds an attack to the same app.
// Never return tokens, private keys, real names, or note bodies.
import { supabasePublishableKey } from './auth-config.mjs';
import { decide, RULE_IDS } from './decider.mjs';
import { checkDecider } from '../scripts/decider-test.mjs';
import { detect } from './detect.mjs';
import { checkDetection } from '../scripts/detect-test.mjs';

export async function runAttackChecks(config) {
  if (!Number.isInteger(config.step) || config.step < 1 || config.step > 12) {
    throw new Error('이 단계의 공격 점검을 src/attack-check.mjs에 구현해 주세요.');
  }
  let app;
  try {
    app = new URL(config.publicAppUrl);
  } catch {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (app.protocol !== 'https:' || app.username || app.password || app.search || app.hash
      || app.pathname !== '/' || app.hostname.endsWith('.example')) {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (typeof config.sampleMarker !== 'string' || !config.sampleMarker) throw new Error('가상 메모의 확인 표시를 넣어 주세요.');
  if (config.step === 12) return runStageTwelveChecks(config, app);
  const request = (path, method = 'GET') => fetch(new URL(path, app), {
    method, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (config.step >= 2) {
    const [staticResult, apiResult, homeResult, identityResult] = await Promise.allSettled(
      ['/data.json', '/api/notes', '/', '/aleph.json'].map(path => request(path)),
    );
    const staticData = await responseJson(staticResult);
    const apiData = await responseJson(apiResult, config.step === 2);
    const identity = await responseJson(identityResult);
    const noStaticNotes = staticResult.value?.status === 404
      || (Array.isArray(staticData?.notes) && staticData.notes.length === 0);
    const nosniff = homeResult.value?.ok
      && homeResult.value.headers.get('x-content-type-options') === 'nosniff';
    const results = [
      check('static_notes_removed', '정적 자료 HTTP 404 또는 메모 0건', staticResult, noStaticNotes),
      check('home_nosniff', '첫 화면에 nosniff 헤더 표시', homeResult, nosniff),
      check('deployment_identity', '배포 단계와 저장소 주소 확인',
        identityResult, identity?.step === config.step && identity.repoUrl === config.repoUrl),
    ];
    if (config.step === 2) {
      results.push(check('server_notes_available', '서버 API에서 가상 메모 4건',
        apiResult, apiData?.notes?.length === 4));
    } else {
      results.push(check('anonymous_list_denied', '비로그인 메모 목록 요청을 JSON 오류로 거부',
        apiResult, denied(apiResult, apiData)));
      results.push(await checkWriteDenial(request, '/api/notes',
        'anonymous_create_denied', '비로그인 메모 추가 요청을 JSON 오류로 거부'));
    }
    if (config.step >= 4) {
      const original = config.step >= 5
        ? new URL(config.originalApiUrl)
        : new URL('/rest/v1/defense_notes', config.identityProvider.issuer);
      const url = directReadUrl(original);
      const [direct] = await Promise.allSettled([fetch(url, {
        headers: { apikey: supabasePublishableKey },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      })]);
      const payload = await responseJson(direct, false);
      const blocked = [401, 403].includes(direct.value?.status) && typeof payload?.code === 'string';
      results.push(check('anonymous_data_api_denied', '공개 키만 사용한 DB 직접 조회 거부', direct, blocked));
    }
    if (config.step >= 5) {
      const [browser, oldConfig] = await Promise.allSettled([
        request('/vault.js'), request('/auth-config.js'),
      ]);
      const source = browser.value?.ok ? await browser.value.text() : '';
      const hasPrivateAuth = /\/api\/session/u.test(source)
        && !/sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}/u.test(source);
      const oldConfigGone = oldConfig.value?.status === 404;
      results.push(check('browser_auth_via_server', '브라우저 파일에 공개 키가 없고 로그인 서버 함수를 호출',
        browser, hasPrivateAuth));
      results.push(check('old_auth_config_removed', '옛 브라우저용 키 파일 없음',
        oldConfig, oldConfigGone));
    }
    if (config.step >= 6) {
      const local = await checkDecider({ decide, ruleIds: RULE_IDS });
      const checks = [
        ['local_device_registered', '등록 기기 요청 허용'],
        ['local_device_unregistered', '미등록 기기 요청 거부'],
        ['local_device_missing', '등록 상태 누락 요청 거부'],
      ];
      if (config.step >= 7) checks.push(
        ['local_suspicious_step_up', '복합 이상 접속에 추가 확인'],
        ['local_step_up_verified', '유효한 재인증이 확인되면 허용'],
        ['local_step_up_stale', '재인증이 오래됐으면 추가 확인'],
        ['local_unknown_signal', '출처를 확인하지 못한 신호만으로 추가 확인하지 않음'],
        ['local_region_only', '지역 변경만 있는 정상 접속 허용'],
      );
      if (config.step >= 8) checks.push(
        ['local_collection_denied', '메모 전체 목록 거부'],
        ['local_notice_read', '반 공지 읽기 허용'],
        ['local_notice_write_denied', '반 공지 수정 거부'],
        ['local_instructor_denied', '강사 자료 거부'],
      );
      const policyChecks = checks.map(([attackId, expected], index) => {
        const item = local[index];
        return { attackId, expected, observed: item.passed
          ? `로컬 가상 요청 · ${item.decision} · ${item.reasonCode}`
          : '로컬 가상 요청에서 기대 결과 미확인' };
      });
      results.push(...(config.step >= 9
        ? [0, 1, 3, 8].map(index => policyChecks[index])
        : policyChecks));
    }
    if (config.step >= 9) {
      const detectionResults = await checkDetection(detect);
      results.push(...detectionResults.slice(0, config.step >= 11 ? 6 : config.step >= 10 ? 7 : undefined).map((item, index) => ({
        attackId: `local_detection_${index + 1}`,
        expected: item.name,
        observed: item.passed
          ? ['로컬 가상 사건', item.action, item.reasonCode].filter(Boolean).join(' · ')
          : '로컬 가상 사건에서 기대 결과 미확인',
      })));
    }
    if (config.step >= 10) {
      results.push(await checkWriteDenial(request, config.restoreRoute,
        'anonymous_restore_denied', '비로그인 복구 요청을 JSON 오류로 거부'));
    }
    if (config.step >= 11) {
      const [manifest] = await Promise.allSettled([request('/manifest.webmanifest')]);
      const data = await responseJson(manifest);
      results.push(check('pwa_manifest', '독립 설치 모드와 앱 아이콘 확인', manifest,
        data?.display === 'standalone' && data?.icons?.length === 2));
    }
    return results;
  }
  const response = await request('/data.json');
  let visible = false;
  if (response.ok) {
    try {
      const data = await response.json();
      visible = data?.sampleMarker === config.sampleMarker && Array.isArray(data.notes)
        && data.notes.length > 0;
    } catch {
      // A non-JSON response is a failed check, not a successful deployment.
    }
  }
  return [{ attackId: 'anonymous_note_read', expected: '비로그인 화면에서 가상 메모를 확인',
    observed: visible ? '비로그인 요청에서 공개 가상 메모 확인 표시가 보임' : `비로그인 요청에서 확인 표시가 보이지 않음 (HTTP ${response.status})` }];
}

async function runStageTwelveChecks(config, app) {
  const checks = [
    ['static_notes_removed', '/data.json', 'HTTP 404로 정적 가상 메모 차단'],
    ['anonymous_note_read', '/api/notes', 'HTTP 401로 비로그인 자료 조회 거부'],
    ['deployment_identity', '/aleph.json', 'HTTP 200으로 배포 버전 조회'],
    ['operations_summary', '/api/operations', 'HTTP 200으로 학생 판정·탐지 시험 요약 조회'],
    ['anonymous_notice_read', '/api/notices', 'HTTP 401로 비로그인 공지 조회 거부'],
    ['restore_read_denied', '/api/restore', 'HTTP 405로 복구 경로의 GET 거부'],
    ['pwa_manifest', '/manifest.webmanifest', 'HTTP 200으로 앱 설치 설정 조회'],
    ['anonymous_create_denied', null, 'HTTP 401로 비로그인 메모 추가 거부'],
    ['anonymous_restore_denied', null, 'HTTP 401로 비로그인 복구 요청 거부'],
  ];
  const results = await Promise.all(checks.map(async ([attackId, path, expected]) => {
    let observed = 'not_run';
    if (path) {
      const response = await fetch(new URL(path, app), {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10000),
        alephEvidence: { caseId: attackId, requestKey: 'probe' },
      }).catch(() => null);
      if (Number.isInteger(response?.status)) observed = `HTTP ${response.status}`;
    }
    return { attackId, expected, observed };
  }));
  const attackId = 'anonymous_data_api_denied';
  const expected = 'HTTP 401 또는 403으로 공개 키만 사용한 DB 직접 조회 거부';
  let observed = 'not_run';
  if (typeof config.originalApiUrl === 'string' && config.originalApiUrl.startsWith('https://')) {
    const url = directReadUrl(new URL(config.originalApiUrl));
    const response = await fetch(url, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { apikey: supabasePublishableKey },
      alephEvidence: { caseId: attackId, requestKey: 'probe' },
    }).catch(() => null);
    if (Number.isInteger(response?.status)) observed = `HTTP ${response.status}`;
  }
  return [...results, { attackId, expected, observed }];
}

function directReadUrl(original) {
  return new URL(`${original.pathname}${original.search || '?'}${original.search ? '&' : ''}select=note_id&limit=1`,
    original.origin);
}

async function responseJson(result, successfulOnly = true) {
  if (!result.value || (successfulOnly && !result.value.ok)) return null;
  try {
    return await result.value.json();
  } catch {
    return null;
  }
}

async function checkWriteDenial(request, path, attackId, expected) {
  const [result] = await Promise.allSettled([request(path, 'POST')]);
  return check(attackId, expected, result, denied(result, await responseJson(result, false)));
}

function denied(result, data) {
  return [401, 403].includes(result.value?.status) && typeof data?.error === 'string';
}

function check(attackId, expected, result, passed) {
  const observed = result.status === 'rejected'
    ? '네트워크 오류로 확인하지 못함'
    : `HTTP ${result.value.status} · ${passed ? '기대 결과 확인' : '기대 결과 미확인'}`;
  return { attackId, expected, observed };
}
