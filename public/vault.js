const loginForm = document.querySelector('#login');
const vault = document.querySelector('#vault');
const logout = document.querySelector('#logout');
const editor = document.querySelector('#editor');
const save = document.querySelector('#save');
const cancelEdit = document.querySelector('#cancel-edit');
const list = document.querySelector('#notes');
const statusText = document.querySelector('#status');
const account = document.querySelector('#account');
const deviceStatus = document.querySelector('#device-status');
const enroll = document.querySelector('#enroll');
const checkDevice = document.querySelector('#check-device');
const openVault = document.querySelector('#open-vault');
const offline = document.querySelector('#offline');

start();
if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/offline-worker.js').catch(() => {});

function start() {
  try {
    localStorage.removeItem('sb-jukxsakmxrdgipssitcv-auth-token');
  } catch {
    // Some browsers disable local storage. Server sessions still work.
  }
  let signedIn = false;
  let resuming;
  let editing = null;
  let listRequest = 0;
  let notes = [];

  function resetEditor() {
    editing = null;
    editor.reset();
    save.textContent = '메모 추가';
    cancelEdit.hidden = true;
  }

  async function readResponse(response) {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '자료 요청을 처리할 수 없습니다.');
    return data;
  }

  function send(path, method, body, extraHeaders) {
    return fetch(path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error',
    });
  }

  async function sessionAction(action, fields) {
    const response = await send('/api/session', 'POST', { action, ...fields });
    return readResponse(response);
  }

  function resume() {
    resuming ??= sessionAction('resume').finally(() => { resuming = undefined; });
    return resuming;
  }

  async function deviceAction(action, fields, retry = true) {
    const response = await send('/api/device', 'POST', { action, ...fields });
    if (retry && response.status === 401 && signedIn) {
      const current = await resume();
      if (!current.signedIn) {
        setSignedIn(false);
        statusText.textContent = '로그인이 만료되었습니다. 다시 로그인해 주세요.';
        throw new Error('로그인이 필요합니다.');
      }
      return deviceAction(action, fields, false);
    }
    return readResponse(response);
  }

  function requireAuthenticator() {
    if (!window.PublicKeyCredential?.parseRequestOptionsFromJSON
        || !window.PublicKeyCredential?.parseCreationOptionsFromJSON) {
      throw new Error('패스키를 지원하는 브라우저에서 시도해 주세요.');
    }
    return window.PublicKeyCredential;
  }

  async function request(path, method = 'GET', body) {
    if (!signedIn) throw new Error('로그인이 필요합니다.');
    const Authenticator = requireAuthenticator();
    const { options } = await deviceAction('challenge', { path, method, body });
    const assertion = await navigator.credentials.get({
      publicKey: Authenticator.parseRequestOptionsFromJSON(options),
    });
    if (!assertion || !signedIn) throw new Error('기기 확인이 취소됐습니다.');
    const proof = btoa(JSON.stringify(assertion.toJSON())).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
    return readResponse(await send(path, method, body, { 'X-Vault-Device-Proof': proof }));
  }

  function noteItem(note) {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    const body = document.createElement('span');
    title.textContent = note.title;
    body.textContent = note.body;
    item.append(title, body);
    if (note.editable) {
      const actions = document.createElement('div');
      actions.className = 'actions';
      const edit = document.createElement('button');
      edit.textContent = '수정';
      edit.addEventListener('click', () => {
        editing = note.id;
        editor.elements.title.value = note.title;
        editor.elements.body.value = note.body;
        save.textContent = '수정 저장';
        cancelEdit.hidden = false;
        editor.elements.title.focus();
      });
      const remove = document.createElement('button');
      remove.textContent = '삭제';
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        try {
          await request(`/api/notes/${note.id}`, 'DELETE');
          if (editing === note.id) resetEditor();
          notes = notes.filter(entry => entry.id !== note.id);
          renderNotes();
          if (signedIn) statusText.textContent = '메모를 삭제했습니다.';
        } catch (error) {
          if (signedIn) statusText.textContent = error.message;
        } finally {
          remove.disabled = false;
        }
      });
      actions.append(edit, remove);
      item.append(actions);
    }
    return item;
  }

  function renderNotes() {
    if (notes.length) {
      list.replaceChildren(...notes.map(noteItem));
    } else {
      const empty = document.createElement('li');
      empty.textContent = '아직 등록된 내 메모가 없습니다.';
      list.replaceChildren(empty);
    }
  }

  async function refresh() {
    const current = ++listRequest;
    try {
      const entries = await request('/api/notes');
      if (current !== listRequest || !signedIn) return;
      notes = entries;
      renderNotes();
      vault.hidden = false;
    } catch (error) {
      if (current === listRequest && signedIn) statusText.textContent = error.message;
    }
  }

  function setSignedIn(nextState) {
    signedIn = nextState;
    loginForm.hidden = signedIn;
    account.hidden = !signedIn;
    vault.hidden = true;
    notes = [];
    ++listRequest;
    list.replaceChildren();
    resetEditor();
    statusText.textContent = '';
    if (signedIn) void updateDeviceStatus();
  }

  async function updateDeviceStatus() {
    enroll.hidden = true;
    openVault.hidden = true;
    try {
      const result = await deviceAction('status');
      if (!signedIn) return;
      if (result.state === 'approved') {
        deviceStatus.textContent = '승인된 기기입니다. 패스키로 확인한 뒤 자료실을 열 수 있습니다.';
        openVault.hidden = false;
      } else {
        vault.hidden = true;
        notes = [];
        list.replaceChildren();
        if (result.state === 'pending') {
          deviceStatus.textContent = `관리자 승인 대기 중입니다. 요청 번호 ${result.requestId}`;
        } else {
          deviceStatus.textContent = '이 로그인 세션에 등록된 기기가 없습니다.';
          enroll.hidden = false;
        }
      }
    } catch (error) {
      deviceStatus.textContent = error.message;
    }
  }

  enroll.addEventListener('click', async () => {
    enroll.disabled = true;
    try {
      const Authenticator = requireAuthenticator();
      const { options } = await deviceAction('enroll');
      const credential = await navigator.credentials.create({
        publicKey: Authenticator.parseCreationOptionsFromJSON(options),
      });
      if (!credential || !signedIn) throw new Error('기기 등록이 취소됐습니다.');
      await deviceAction('register', { assertion: credential.toJSON() });
      await updateDeviceStatus();
    } catch (error) {
      deviceStatus.textContent = error.name === 'NotAllowedError' ? '기기 등록이 취소됐습니다.' : error.message;
    } finally {
      enroll.disabled = false;
    }
  });
  checkDevice.addEventListener('click', updateDeviceStatus);
  openVault.addEventListener('click', async () => {
    openVault.disabled = true;
    try { await refresh(); } finally { openVault.disabled = false; }
  });
  const connectivity = () => {
    offline.hidden = navigator.onLine;
    if (!navigator.onLine) {
      vault.hidden = true;
      notes = [];
      list.replaceChildren();
    }
  };
  window.addEventListener('online', connectivity);
  window.addEventListener('offline', connectivity);
  connectivity();

  const loginButton = loginForm.querySelector('button');
  loginButton.disabled = true;
  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const email = loginForm.elements.email.value.trim();
    const password = loginForm.elements.password.value;
    loginButton.disabled = true;
    statusText.textContent = '';
    try {
      const result = await sessionAction('login', { email, password });
      setSignedIn(result.signedIn);
    } catch (error) {
      statusText.textContent = `로그인 실패: ${error.message}`;
    } finally {
      loginForm.elements.password.value = '';
      loginButton.disabled = false;
    }
  });

  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      if (resuming) await resuming.catch(() => {});
      await sessionAction('logout');
      setSignedIn(false);
    } catch (error) {
      statusText.textContent = `로그아웃 실패: ${error.message}`;
    } finally {
      logout.disabled = false;
    }
  });

  cancelEdit.addEventListener('click', resetEditor);
  editor.addEventListener('submit', async event => {
    event.preventDefault();
    const id = editing;
    const fields = { title: editor.elements.title.value, body: editor.elements.body.value };
    save.disabled = true;
    try {
      const result = await request(id ? `/api/notes/${id}` : '/api/notes', id ? 'PUT' : 'POST', fields);
      if (!signedIn) return;
      const updated = { ...fields, id: result.id, editable: true };
      notes = id ? notes.map(note => note.id === id ? updated : note) : [...notes, updated];
      resetEditor();
      renderNotes();
      if (signedIn) statusText.textContent = id ? '메모를 수정했습니다.' : '메모를 추가했습니다.';
    } catch (error) {
      if (signedIn) statusText.textContent = error.message;
    } finally {
      save.disabled = false;
    }
  });
  void resume().then(result => setSignedIn(result.signedIn)).catch(() => {
    statusText.textContent = '로그인 상태를 확인할 수 없습니다.';
  }).finally(() => { loginButton.disabled = false; });
}
