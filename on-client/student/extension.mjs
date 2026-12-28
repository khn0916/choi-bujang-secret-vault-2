// 이 파일은 학생이 같은 프로젝트에서 이어서 구현합니다.
// 제공 UI를 받은 것만으로 단계 완료를 인정하지 않습니다.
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
    renderVulnerabilities() { return '학생 구현 대기: 정확한 설치 버전·OSV 출처·조회 시각·부분 결과·조회 실패를 구분하세요.'; },
    renderAiConnection() { return '학생 구현 대기: 모델 응답 점검과 실제 사건 설명을 구분하고 AI 오류·취소·수동 복구를 안내하세요.'; },
    renderExplanation() { return '학생 구현 대기: 선택한 사건의 근거·규칙·현재 상태와 AI 설명을 연결하세요. 제안은 자동 실행하지 않습니다.'; },
    renderAction() { return '학생 구현 대기: 현재 사건·조치·실제 대상·사람 확인·ACK와 원천 효과·unknown을 구분하세요.'; },
  };
}
