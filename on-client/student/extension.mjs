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
    renderEvents() { return '학생 구현 대기: 본인 접속·XDR 기록을 연결하세요.'; },
    renderStatus() { return '학생 구현 대기: 기기·세션·알림과 연결 점검 상태를 구분하세요.'; },
    renderVulnerabilities() { return '학생 구현 대기: 정확한 설치 버전·OSV 출처·조회 시각·부분 결과·조회 실패를 구분하세요.'; },
    renderAiConnection() { return '학생 구현 대기: 모델 응답 점검과 실제 사건 설명을 구분하고 AI 오류·취소·수동 복구를 안내하세요.'; },
    renderExplanation() { return '학생 구현 대기: 선택한 사건의 근거·규칙·현재 상태와 AI 설명을 연결하세요. 제안은 자동 실행하지 않습니다.'; },
    renderAction() { return '학생 구현 대기: 현재 사건·조치·실제 대상·사람 확인·ACK와 원천 효과·unknown을 구분하세요.'; },
  };
}
