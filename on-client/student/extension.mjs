// 이 파일은 학생이 같은 프로젝트에서 이어서 구현합니다.
// 제공 UI를 받은 것만으로 단계 완료를 인정하지 않습니다.
const AI_ERROR_HINTS = new Map([
  ['ON_AI_LOGIN_REQUIRED', '포털 계정을 먼저 연결하세요.'],
  ['ON_AI_LOGIN_EXPIRED', '인증이 만료됐습니다. 포털 로그인과 계정 연결을 다시 확인하세요.'],
  ['ON_AI_LOGIN_REJECTED', '인증을 확인할 수 없습니다. 로그인 계정과 프로젝트를 확인하세요.'],
  ['ON_AI_LOGIN_TIMEOUT', '로그인 확인 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.'],
  ['ON_AI_LOGIN_UNAVAILABLE', '포털에 연결할 수 없습니다. 잠시 뒤 직접 다시 점검하세요.'],
  ['ON_AI_PROVISIONING_PENDING', '앱 이용 권한 준비 중입니다. 담당자에게 계정 연결과 앱 권한을 확인하세요.'],
  ['WB_CLCO_AUTH_REQUIRED', 'AI 인증에 실패했습니다. 앱 계정 연결을 확인하세요.'],
  ['WB_CLCO_ACCESS_BLOCKED', 'AI 접근이 제한됐습니다. 담당자에게 이용 권한을 확인하세요.'],
  ['WB_CLCO_COHORT_BUDGET_EXHAUSTED', '반의 AI 사용량이 소진됐습니다. 담당자에게 확인하세요.'],
  ['WB_CLCO_RATE_LIMITED', '요청이 일시 제한됐습니다. 잠시 뒤 직접 다시 점검하세요.'],
  ['WB_CLCO_LIMIT_REACHED', 'AI 이용 한도에 도달했습니다. 담당자에게 확인하세요.'],
  ['WB_CLCO_SESSION_CLOSED', '현재 AI 이용 시간이 아닙니다. 이용 시간을 확인하세요.'],
  ['WB_CLCO_TIMEOUT', 'AI 응답 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.'],
  ['REQUEST_TIMEOUT', '요청 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.'],
  ['ENGINE_TIMEOUT', '서버 확인 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.'],
  ['TIMEOUT', 'AI 응답 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.'],
  ['WB_CLCO_CANCELLED', '요청을 취소했습니다. 이전 응답은 현재 결과에서 제외됩니다.'],
  ['CANCELLED', '요청을 취소했습니다. 이전 응답은 현재 결과에서 제외됩니다.'],
  ['REQUEST_CANCELLED', '요청을 취소했습니다. 이전 응답은 현재 결과에서 제외됩니다.'],
  ['MODEL_NOT_CONFIGURED', '사용할 AI 모델이 설정되지 않았습니다. 담당자에게 확인하세요.'],
  ['ON_AI_MODEL_LIST_EMPTY', '사용할 수 있는 AI 모델이 없습니다. 담당자에게 모델 허용 설정을 확인하세요.'],
  ['ON_AI_AUTHORIZATION_CHANGED', 'AI 이용 권한이 바뀌었습니다. 담당자에게 현재 권한을 확인하세요.'],
  ['SUBJECT_SCOPE_UNVERIFIED', '현재 계정과 사건의 연결을 확인할 수 없습니다.'],
  ['ON_AI_INVALID_INPUT', '설명에 필요한 사건 근거와 규칙을 확인할 수 없습니다.'],
  ['ON_AI_INVALID_OUTPUT', 'AI 설명의 근거 또는 응답 형식을 확인할 수 없습니다.'],
  ['AI_REQUEST_UNVERIFIED', 'AI 연결 또는 응답을 확인할 수 없습니다. 연결 상태를 확인한 뒤 직접 다시 요청하세요.'],
]);

function describeAiError(error) {
  const code = AI_ERROR_HINTS.has(error?.code) ? error.code : 'AI_REQUEST_UNVERIFIED';
  const hint = AI_ERROR_HINTS.get(code);
  // The provided UI projects these codes and messages through safeAiFailure before invoking student views.
  const message = error?.code === code && typeof error.message === 'string' && error.message.length <= 200
    && !/(?:https?:\/\/|[\r\n]|-----BEGIN|\bBearer\s|\b(?:token|secret|password|key)\s*[:=]|\b(?:sk[-_]|sb_secret_|gh[pousr]_|eyJ)[\w-]{8,})/iu.test(error.message)
    ? error.message.trim() : '';
  return `${code} · ${message && message !== hint ? message + ' ' : ''}${hint}`;
}

function appendText(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

export function createStudentView() {
  return {
    renderIdentity({ me, devices, sessions } = {}) {
      const root = document.createElement('div');
      const modes = new Map([
        ['demo', '예제 자료'], ['disconnected', '서버 연결 없음'], ['unknown', '연결 상태 확인 불가'],
      ]);
      const deviceStates = new Map([
        ['compliant', '보안 기준 충족'], ['noncompliant', '보안 기준 미충족'], ['unknown', '확인 불가'],
      ]);
      const sessionStates = new Map([
        ['active', '활성'], ['expired', '만료'], ['revoked', '철회됨'], ['unknown', '확인 불가'],
      ]);

      const addText = (parent, tag, value) => {
        const element = document.createElement(tag);
        element.textContent = value;
        parent.append(element);
        return element;
      };
      const text = value => typeof value === 'string' && value.trim() ? value : '확인 불가';
      const deviceText = device =>
        `${text(device?.label)} (ID ${text(device?.id)}) · ${deviceStates.get(device?.status) ?? '확인 불가'}`;
      const sessionText = session =>
        `ID ${text(session?.id)} · ${sessionStates.get(session?.status) ?? '확인 불가'}`;

      const renderResource = (title, resource, show) => {
        const section = document.createElement('section');
        root.append(section);
        addText(section, 'h4', title);
        const modeLabel = modes.get(resource?.mode);
        if (modeLabel) addText(section, 'p', modeLabel);
        if (resource?.status === 'loading') {
          addText(section, 'p', '불러오는 중입니다.');
        } else if (resource?.status === 'error') {
          const message = resource.error?.message;
          addText(section, 'p', `연결 실패 · ${text(message)}`);
        } else if (resource?.status === 'ok') {
          show(section, resource.data);
        } else {
          addText(section, 'p', '상태를 확인할 수 없습니다.');
        }
      };
      const renderList = (section, items, describe) => {
        if (!Array.isArray(items) || items.length === 0) {
          addText(section, 'p', Array.isArray(items) ? '표시할 항목이 없습니다.' : '목록을 확인할 수 없습니다.');
          return;
        }
        const list = document.createElement('ul');
        section.append(list);
        for (const item of items) addText(list, 'li', describe(item));
      };

      renderResource('현재 로그인', me, (section, data) => {
        addText(section, 'p', `사용자 · ${text(data?.user?.label)} (ID ${text(data?.user?.id)})`);
        addText(section, 'p', `현재 기기 · ${deviceText(data?.device)}`);
        addText(section, 'p', `현재 세션 · ${sessionText(data?.session)}`);
      });
      renderResource('기기 목록', devices, (section, data) => renderList(section, data, deviceText));
      renderResource('세션 목록', sessions, (section, data) => renderList(section, data, sessionText));
      return root;
    },
    renderDecision({ status, mode, data, error, appId } = {}) {
      const root = document.createElement('div');
      const line = text => {
        const paragraph = document.createElement('p');
        paragraph.textContent = text;
        root.append(paragraph);
      };
      if (mode === 'demo') line('예제 자료');
      if (mode === 'disconnected') line('서버 연결 없음');
      if (mode === 'unknown') line('연결 상태 확인 불가');
      if (status === 'idle') {
        line('업무 앱을 골라 접속을 요청하세요.');
      } else if (status === 'loading') {
        if (appId) line(`업무 앱 · ${appId}`);
        line('판정 확인 중입니다.');
      } else if (status === 'error') {
        if (appId) line(`업무 앱 · ${appId}`);
        line(`요청 실패 · ${error?.message || '접속 요청을 확인할 수 없습니다.'}`);
        line('서버의 접근 판정을 받지 못했습니다.');
      } else if (status === 'ok') {
        const decisions = new Map([
          ['allow', '접근 허용(allow)'], ['deny', '접근 거부(deny)'],
          ['challenge', '추가 확인 필요(challenge)'], ['unknown', '판정 확인 불가(unknown)'],
        ]);
        line(`업무 앱 · ${data?.appId || appId || '확인 불가'}`);
        line(decisions.get(data?.decision) ?? decisions.get('unknown'));
        line(`판정 이유 · ${data?.reason || '확인 불가'}`);
        line(`판정 시각 · ${data?.checkedAt || '확인 불가'}`);
        if (data?.decision === 'challenge') line('계속하려면 서버가 안내하는 추가 확인을 완료하세요.');
      } else {
        line('판정 확인 불가(unknown)');
      }
      return root;
    },
    renderEvents({ status, mode, data, error } = {}) {
      const root = document.createElement('div');
      const add = (parent, tag, text) => {
        const element = document.createElement(tag);
        if (text !== undefined) element.textContent = text;
        parent.append(element);
        return element;
      };
      if (mode === 'demo') add(root, 'p', '예제 자료');
      if (mode === 'disconnected') add(root, 'p', '서버 연결 없음');
      if (mode === 'unknown') add(root, 'p', '연결 상태 확인 불가');
      if (status === 'loading') {
        add(root, 'p', '기록을 불러오는 중입니다.');
        return root;
      }
      if (status !== 'ok' || !Array.isArray(data)) {
        const reason = error?.message || '현재 기록을 확인할 수 없습니다.';
        const prefix = error?.code === 'CONTRACT_MISMATCH' ? '기록 확인 불가' : '기록을 불러오지 못했습니다';
        add(root, 'p', `${prefix} · ${reason}`);
        return root;
      }
      if (data.length === 0) {
        add(root, 'p', '표시할 기록이 없습니다.');
        return root;
      }
      const kindLabels = new Map([['access', '접속 기록'], ['xdr', 'XDR 경보']]);
      const accessLabels = new Map([['allowed', '허용'], ['denied', '거부']]);
      const sessionLabels = new Map([['active', '활성'], ['expired', '만료'], ['revoked', '철회됨']]);
      const deviceLabels = new Map([['compliant', '보안 기준 충족'], ['noncompliant', '보안 기준 미충족']]);
      const stateLabel = (labels, value) => labels.has(value)
        ? `${labels.get(value)}(${value})` : '확인 불가(unknown)';
      const appName = appId => appId || '업무 앱 확인 불가';
      const time = event => Date.parse(event.at) || 0;
      const records = [...data].sort((left, right) => time(right) - time(left));
      const inputs = [
        ['기록 종류', event => event.kind, value => kindLabels.get(value) ?? value],
        ['업무 앱', event => event.appId, appName],
        ['접속 상태', event => event.state?.access ?? 'unknown', value => stateLabel(accessLabels, value)],
      ];
      const controls = add(root, 'div');
      const filters = inputs.map(([name, read, label]) => {
        const field = add(controls, 'label', name + ' ');
        const select = add(field, 'select');
        select.setAttribute('aria-label', name);
        const values = new Set(records.map(read).filter(Boolean));
        for (const value of ['all', ...values]) {
          add(select, 'option', value === 'all' ? '전체' : label(value)).value = value;
        }
        select.value = 'all';
        return { select, read };
      });
      const list = add(root, 'div');
      const showDetail = (detail, event) => {
        add(detail, 'p', `사건 ID ${event.id} · 업무 앱 ${appName(event.appId)}`);
        for (const [title, items] of [['근거', event.evidence], ['규칙', event.rules]]) {
          add(detail, 'h5', title);
          if (!Array.isArray(items) || items.length === 0) {
            add(detail, 'p', '제공된 항목이 없습니다.');
            continue;
          }
          const entries = add(detail, 'ul');
          for (const item of items) add(entries, 'li', `${item.id} · ${item.text}`);
        }
        add(detail, 'p', `접속 상태 · ${stateLabel(accessLabels, event.state?.access)}`);
        add(detail, 'p', `세션 상태 · ${stateLabel(sessionLabels, event.state?.session)}`);
        add(detail, 'p', `기기 상태 · ${stateLabel(deviceLabels, event.state?.device)}`);
        if (Array.isArray(event.supportedActions) && event.supportedActions.length > 0) {
          add(detail, 'p', '조치 실행 연결은 준비 중입니다.');
          for (const action of event.supportedActions) {
            if (typeof action !== 'string' || !action) continue;
            const button = add(detail, 'button', `${action} 미지원`);
            button.type = 'button';
            button.disabled = true;
          }
        }
      };
      const renderList = () => {
        list.replaceChildren();
        const visible = records.filter(event => filters.every(({ select, read }) =>
          select.value === 'all' || read(event) === select.value));
        if (visible.length === 0) add(list, 'p', '조건에 맞는 기록이 없습니다.');
        for (const event of visible) {
          const row = add(list, 'article');
          row.setAttribute('data-student-event-id', event.id);
          const kind = kindLabels.get(event.kind) ?? '기록 종류 확인 불가';
          add(row, 'h4', `${kind} · ${event.id}`);
          add(row, 'p', `${event.at || '시각 확인 불가'} · ${appName(event.appId)} · ${event.summary || '요약 없음'}`);
          const button = add(row, 'button', `${event.id} 상세`);
          button.type = 'button';
          button.setAttribute('aria-expanded', 'false');
          const detail = add(row, 'section');
          detail.setAttribute('data-student-event-detail', event.id);
          detail.hidden = true;
          showDetail(detail, event);
          button.addEventListener('click', () => {
            detail.hidden = !detail.hidden;
            button.setAttribute('aria-expanded', String(!detail.hidden));
          });
        }
      };
      for (const { select } of filters) select.addEventListener('change', renderList);
      renderList();
      return root;
    },
    renderStatus({ devices, sessions, notifications, diagnostics, mode } = {}) {
      const root = document.createElement('div');
      const add = (parent, tag, text) => {
        const element = document.createElement(tag);
        if (text !== undefined) element.textContent = text;
        parent.append(element);
        return element;
      };
      const modeLabels = new Map([
        ['demo', '예제 자료'], ['disconnected', '서버 연결 없음'], ['unknown', '연결 상태 확인 불가'],
      ]);
      if (modeLabels.has(mode)) add(root, 'p', modeLabels.get(mode));
      const retry = '다시 시도하려면 위쪽의 다시 불러오기 버튼을 직접 누르세요.';
      const timeout = code => typeof code === 'string' && /timeout|deadline/iu.test(code);
      const describeState = (value, labels) => labels.has(value)
        ? `${labels.get(value)}(${value})` : '확인 불가(unknown)';
      const deviceStates = new Map([['compliant', '보안 기준 충족'], ['noncompliant', '보안 기준 미충족']]);
      const sessionStates = new Map([['active', '활성'], ['expired', '만료'], ['revoked', '철회됨']]);
      const resourceList = (title, resource, emptyLabel, describe, note) => {
        const section = add(root, 'section');
        add(section, 'h4', title);
        if (note) add(section, 'p', note);
        if (modeLabels.has(resource?.mode) && resource.mode !== mode) {
          add(section, 'p', modeLabels.get(resource.mode));
        }
        if (resource?.status === 'loading') {
          add(section, 'p', `${title}를 불러오는 중입니다.`);
        } else if (resource?.status === 'ok' && Array.isArray(resource.data)) {
          if (resource.data.length === 0) {
            add(section, 'p', emptyLabel);
          } else {
            const list = add(section, 'ul');
            for (const item of resource.data) add(list, 'li', describe(item));
          }
        } else if (resource?.status === 'error') {
          const failure = timeout(resource.error?.code) ? '시간 초과' : '조회 실패';
          add(section, 'p', `${title} ${failure} · ${resource.error?.message || '확인 불가'}`);
          add(section, 'p', retry);
        } else {
          add(section, 'p', `${title} 상태를 확인할 수 없습니다.`);
        }
      };
      resourceList('등록 기기', devices, '등록된 기기가 없습니다.',
        item => `${item?.label || item?.id || '기기 확인 불가'} · ${describeState(item?.status, deviceStates)}`);
      resourceList('현재 세션', sessions, '현재 연결된 세션이 없습니다.',
        item => `${item?.id || '세션 확인 불가'} · ${describeState(item?.status, sessionStates)}`,
        '지금 검증된 연결 한 개의 상태를 표시합니다.');

      const notice = add(root, 'section');
      add(notice, 'h4', '알림');
      if (Array.isArray(notifications) && notifications.length > 0) {
        const list = add(notice, 'ul');
        for (const entry of notifications) {
          const code = /^[a-z][a-z0-9_.-]{0,63}$/iu.test(entry?.code ?? '') ? entry.code : '확인 불가';
          add(list, 'li', `${entry?.resource || '자료 확인 불가'} · ${code} · ${entry?.message || '안내 없음'}`);
        }
      } else {
        add(notice, 'p', Array.isArray(notifications) ? '주의할 알림이 없습니다.' : '알림 상태를 확인할 수 없습니다.');
      }

      const help = add(root, 'section');
      add(help, 'h4', '연결 점검 도움정보');
      let copyText = '';
      if (diagnostics?.status === 'ok' && diagnostics.data) {
        const { requestId, component, version, checkedAt, engine } = diagnostics.data;
        const fields = [
          ['요청 ID', requestId, /^[a-z0-9_-]{1,64}$/iu],
          ['구성 요소', component, /^[a-z0-9_-]{1,48}$/iu],
          ['버전', version, /^v?\d+\.\d+\.\d+(?:[-+][a-z0-9.-]{1,24})?$/iu],
          ['확인 시각', checkedAt, /^\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:\d{2})$/u],
          ['엔진 모드', engine?.mode, /^(?:connected|demo|disconnected|unknown)$/u],
          ['엔진 코드', engine?.code, /^[a-z][a-z0-9_.-]{0,63}$/iu],
        ];
        const list = add(help, 'dl');
        copyText = fields.map(([label, value, allowed]) => {
          const safe = typeof value === 'string' && allowed.test(value)
            && !/^(?:sk[-_]|sb_secret_|gh[pousr]_)/iu.test(value) ? value : '확인 불가';
          add(list, 'dt', label);
          add(list, 'dd', safe);
          return `${label} · ${safe}`;
        }).join('\n');
      } else if (diagnostics?.status === 'loading') {
        add(help, 'p', '연결 점검을 불러오는 중입니다.');
      } else if (diagnostics?.status === 'error') {
        add(help, 'p', `${timeout(diagnostics.error?.code) ? '연결 점검 시간 초과' : '연결 점검 실패'} · ${diagnostics.error?.message || '확인 불가'}`);
        add(help, 'p', retry);
      } else {
        add(help, 'p', '연결 점검 정보를 아직 확인하지 못했습니다.');
      }
      add(help, 'p', '지원이 필요하면 이 정보를 복사해 도움 요청에 붙여 넣으세요.');
      const copy = add(help, 'button', '도움정보 복사');
      copy.type = 'button';
      copy.disabled = !copyText;
      const feedback = add(help, 'p');
      feedback.setAttribute('role', 'status');
      copy.addEventListener('click', async () => {
        if (!copyText) return;
        try {
          await navigator.clipboard.writeText(copyText);
          feedback.textContent = '도움정보를 복사했습니다.';
        } catch {
          feedback.textContent = '복사하지 못했습니다. 화면의 도움정보를 선택해 복사할 수 있습니다.';
        }
      });
      return root;
    },
    renderVulnerabilities({ status, mode, data, error } = {}) {
      const root = document.createElement('div');
      const line = text => appendText(root, 'p', text);
      const retry = '다시 확인하려면 위의 설치 패키지 조회 버튼을 직접 누르세요.';
      if (mode === 'demo') line('예제 자료');
      if (mode === 'disconnected') line('서버 연결 없음');
      if (status === 'idle') {
        line('설치 패키지 조회 전입니다.');
        line(retry);
        return root;
      }
      if (status === 'loading') {
        line('설치 패키지를 조회하는 중입니다.');
        return root;
      }
      if (status === 'error') {
        line(`패키지 조회 실패 · ${error?.message || '현재 조회 결과를 확인할 수 없습니다.'}`);
        line(retry);
        return root;
      }
      if (status !== 'ok' || !data) {
        line('패키지 조회 결과를 확인할 수 없습니다.');
        line(retry);
        return root;
      }
      const scanStates = new Map([
        ['complete', '모두 조회(complete)'], ['partial', '일부 조회 실패(partial)'],
        ['not_checked', '아직 조회 안 함(not_checked)'], ['not_configured', '조회 준비 미완료(not_configured)'],
        ['unverifiable', 'lock 파일 확인 불가(unverifiable)'],
      ]);
      line(scanStates.get(data.status) ?? '전체 조회 상태 확인 불가');
      line(`lock 파일 버전 · ${data.lockfileVersion ?? '확인 불가'}`);
      line(`lock 파일 해시 · ${data.lockfileHash ?? '확인 불가'}`);
      line(`조회 시각 · ${data.checkedAt ?? '확인 불가'}`);
      const packages = Array.isArray(data.packages) ? data.packages : [];
      if (packages.length === 0) {
        line(data.status === 'complete' ? '조회 결과에 표시할 패키지가 없습니다.' : '확인된 패키지 결과가 없습니다.');
        line(retry);
        return root;
      }
      const packageStates = new Map([
        ['known_vulnerabilities', '알려진 항목 있음(known_vulnerabilities)'],
        ['none_found', '알려진 항목 없음(none_found)'],
        ['unverifiable', '조회 확인 불가(unverifiable)'],
      ]);
      const table = document.createElement('table');
      root.append(table);
      const head = document.createElement('thead');
      table.append(head);
      const headings = document.createElement('tr');
      head.append(headings);
      for (const title of ['패키지', '설치 버전', '조회 상태', '출처', '확인 시각', '취약점 ID 및 수정 시각']) {
        appendText(headings, 'th', title).scope = 'col';
      }
      const body = document.createElement('tbody');
      table.append(body);
      for (const pkg of packages) {
        const row = document.createElement('tr');
        body.append(row);
        row.setAttribute('data-student-package-name', pkg.name);
        row.setAttribute('data-student-package-version', pkg.version);
        appendText(row, 'th', pkg.name).scope = 'row';
        appendText(row, 'td', pkg.version);
        const findings = Array.isArray(pkg.vulnerabilities) ? pkg.vulnerabilities : [];
        const label = pkg.status === 'unverifiable' && findings.length > 0
          ? '일부 확인 · 전체 조회 확인 불가(unverifiable)'
          : packageStates.get(pkg.status) ?? '조회 확인 불가';
        appendText(row, 'td', label);
        appendText(row, 'td', pkg.source || '출처 확인 불가');
        appendText(row, 'td', pkg.checkedAt || '시각 확인 불가');
        const findingCell = document.createElement('td');
        row.append(findingCell);
        if (findings.length > 0) {
          const list = document.createElement('ul');
          findingCell.append(list);
          for (const finding of findings) {
            appendText(list, 'li', `${finding.id} · 수정 시각 ${finding.modified || '확인 불가'}`);
          }
        } else {
          findingCell.textContent = '표시할 ID 없음';
        }
      }
      line(retry);
      return root;
    },
    renderAiConnection({ status, mode, data, error, checkedAt } = {}) {
      const root = document.createElement('div');
      const line = text => appendText(root, 'p', text);
      if (mode === 'demo') line('예제 자료');
      if (mode === 'disconnected') line('서버 연결 없음');
      if (status === 'idle') {
        line('AI 연결 점검 전입니다.');
      } else if (status === 'loading') {
        line('AI 연결 점검 중입니다.');
      } else if (status === 'ok' && data?.transportChecked === true
        && ['test', 'verified'].includes(data.audienceAuthorization)
        && Number.isInteger(data.modelCount) && data.modelCount >= 0) {
        line(data.audienceAuthorization === 'test' ? '시험 연결 점검(test)' : '앱 권한 확인 후 점검(verified)');
        line(`응답 모델 수 · ${data.modelCount}`);
        line(`점검 시각 · ${checkedAt || '확인 불가'}`);
        if (data.modelCount === 0) line('사용할 수 있는 AI 모델이 없습니다. 담당자에게 설정을 확인하세요.');
        line('사건 설명은 아직 실행하지 않았습니다. 보안 기록에서 별도로 요청할 수 있습니다.');
      } else if (status === 'error') {
        line(`AI 연결 점검 실패 · ${describeAiError(error)}`);
      } else {
        line('AI 연결 점검 결과를 확인할 수 없습니다.');
      }
      if (status !== 'loading') line('점검하려면 위의 AI 연결 점검 버튼을 직접 누르세요.');
      return root;
    },
    renderExplanation({ event, explanation, checkedAt } = {}) {
      const root = document.createElement('div');
      const line = text => appendText(root, 'p', text);
      if (explanation?.status === 'error') {
        line(`AI 설명 실패 · ${describeAiError(explanation.error)}`);
        line('기록은 그대로 유지됩니다.');
      } else if (!event?.id) {
        line('보안 기록에서 설명할 기록을 먼저 고르세요.');
      } else if (explanation?.status === 'loading') {
        line('AI 설명을 요청하는 중입니다.');
      } else if (explanation?.status === 'ok') {
        const data = explanation.data;
        const evidence = new Map((event.evidence ?? []).map(item => [item.id, item.text]));
        const cited = Array.isArray(data?.evidenceIds) ? data.evidenceIds : [];
        const supported = new Set(event.supportedActions ?? []);
        const proposals = data?.proposals;
        const validEvidence = cited.length > 0 && cited.length === evidence.size
          && new Set(cited).size === cited.length && cited.every(id => evidence.has(id));
        const validProposals = Array.isArray(proposals) && proposals.every(proposal =>
          supported.has(proposal?.action) && typeof proposal.reason === 'string'
          && Array.isArray(proposal.evidenceIds) && proposal.evidenceIds.length > 0
          && proposal.evidenceIds.every(id => evidence.has(id)));
        if (!validEvidence || !validProposals || data?.executed !== false
          || data.requiresHumanConfirmation !== true || typeof data.summary !== 'string' || !data.summary.trim()) {
          line('AI 설명 확인 불가 · 이 사건의 근거 또는 제안이 검증되지 않았습니다.');
          line('기록은 그대로 유지됩니다.');
          return root;
        }
        root.setAttribute('data-student-explanation-event', event.id);
        appendText(root, 'h4', 'AI 설명(참고용)');
        line(`사건 ID · ${event.id}`);
        line(data.summary);
        if (checkedAt) line(`설명 확인 시각 · ${checkedAt}`);
        const list = (title, rows, empty) => {
          appendText(root, 'h5', title);
          if (rows.length === 0) {
            line(empty);
            return;
          }
          const items = document.createElement('ul');
          root.append(items);
          for (const row of rows) appendText(items, 'li', row);
        };
        list('인용한 근거', cited.map(id => `${id} · ${evidence.get(id)}`), '제공된 근거가 없습니다.');
        list('적용 규칙', (event.rules ?? []).map(rule => `${rule.id} · ${rule.text}`), '제공된 규칙이 없습니다.');
        const fields = [['접속', 'access'], ['세션', 'session'], ['기기', 'device']];
        const unknownStates = fields.filter(([, key]) => event.state?.[key] === 'unknown')
          .map(([label]) => `${label} · 확인 불가(unknown)`);
        list('확인 불가 상태', unknownStates, '없음');
        list('AI 조치 제안', proposals.map(proposal => `${proposal.action} · ${proposal.reason}`),
          supported.size === 0 ? '원천이 지원하는 조치가 없어 제안이 없습니다.' : 'AI가 제안한 조치가 없습니다.');
        if (proposals.length > 0) line('사람 확인이 필요하며 아직 실행되지 않았습니다.');
      } else {
        line('선택한 보안 기록에서 AI 설명을 요청하세요.');
      }
      return root;
    },
    renderAction({ status, event, actionId, target, receipt, observation, message, confirmationExpiresAt, error } = {}) {
      const root = document.createElement('div');
      const line = text => appendText(root, 'p', text);
      const confirmed = status === 'succeeded' && observation?.effectApplied === true
        && typeof observation.observedAt === 'string' && Number.isFinite(Date.parse(observation.observedAt))
        && typeof receipt?.receiptId === 'string' && receipt.receiptId.length > 0;
      const labels = new Map([
        ['idle', '아직 미실행(idle)'],
        ['loading', '연동 시스템에 확인 중(loading)'],
        ['prepared', '준비됨 · 미실행(prepared)'],
        ['executing', '서버에 전달 중(executing) · 결과 미확인'],
        ['pending', '서버 접수·처리 중(pending) · 실제 효과 미확인'],
        ['denied', '연동 시스템에서 거절(denied)'],
        ['failed', '연동 시스템에서 실패(failed)'],
        ['unknown', '결과 불명(unknown)'],
        ['expired', '사람 확인 기한 만료(expired)'],
        ['error', '요청 처리 안 됨(error)'],
      ]);
      if (status === 'idle' || !status) {
        line(labels.get('idle'));
        return root;
      }
      const mismatched = Boolean((receipt?.eventId && receipt.eventId !== event?.id)
        || (receipt?.actionId && receipt.actionId !== actionId));
      const unknown = mismatched || status === 'unknown' || (status === 'succeeded' && !confirmed)
        || (status !== 'succeeded' && !labels.has(status));
      line(unknown ? labels.get('unknown') : confirmed ? '효과 확인(succeeded)' : labels.get(status));
      if (mismatched) {
        line('응답의 사건 또는 조치가 현재 선택과 일치하지 않습니다. 연동 시스템의 결과만 다시 확인하세요.');
        return root;
      }
      if (event?.id) {
        root.setAttribute('data-student-action-event', event.id);
        line(`사건 ID · ${event.id}`);
      }
      const evidence = (event?.evidence ?? []).map(item => item.id).filter(Boolean);
      if (evidence.length > 0) line(`근거 ID · ${evidence.join(', ')}`);
      if (actionId) line(`조치 · ${actionId}`);
      if (target?.id) line(`실제 대상 · ${target.id}`);
      if (target?.generation != null) line(`대상 세대 · ${target.generation}`);
      if (receipt?.requestId) {
        root.setAttribute('data-student-action-request', receipt.requestId);
        line(`요청 ID · ${receipt.requestId}`);
      }
      if (receipt?.receiptId) line(`접수 ID · ${receipt.receiptId}`);
      if (receipt?.version != null) line(`접수 버전 · ${receipt.version}`);
      if (receipt?.replayed === true) line('기존 요청의 기록이 반환됐습니다.');
      if (status === 'prepared') {
        if (confirmationExpiresAt) line(`사람 확인 기한 · ${confirmationExpiresAt}`);
        line('위 조치 화면에서 실제 대상과 조치를 확인한 뒤 사람 확인 버튼을 사용하세요.');
      } else if (status === 'pending') {
        line('접수 확인(ACK)을 받았습니다. 연동 시스템의 처리 결과를 다시 확인할 수 있습니다.');
      } else if (status === 'expired') {
        line('조치가 필요하면 현재 사건에서 다시 준비하고 실제 대상을 확인하세요.');
      }
      if (unknown) line('성공 여부와 실제 효과를 단정할 수 없습니다. 원천 결과만 재조회하세요.');
      if (confirmed) {
        line(`관측 시각 · ${observation.observedAt}`);
        line('effectApplied: true');
      }
      if (['denied', 'failed'].includes(status) && typeof message === 'string' && message) line(message);
      if (['denied', 'failed', 'error', 'unknown', 'expired'].includes(status) && error) {
        const code = /^(?:ACTION_[A-Z_]+|SUBJECT_SCOPE_UNVERIFIED)$/u.test(error.code ?? '')
          ? error.code : 'ACTION_RESULT_UNVERIFIED';
        line(`${code} · ${error.message || '연동 시스템의 상태를 확인하세요.'}`);
      }
      return root;
    },
  };
}
