const loginForm = document.querySelector('#login');
const vault = document.querySelector('#vault');
const logout = document.querySelector('#logout');
const editor = document.querySelector('#editor');
const save = document.querySelector('#save');
const cancelEdit = document.querySelector('#cancel-edit');
const list = document.querySelector('#notes');
const statusText = document.querySelector('#status');

start();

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

  function send(path, method, body) {
    return fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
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

  async function request(path, method = 'GET', body) {
    if (!signedIn) throw new Error('로그인이 필요합니다.');
    let response = await send(path, method, body);
    if (response.status === 401 && signedIn) {
      const current = await resume();
      if (!current.signedIn) {
        setSignedIn(false);
        statusText.textContent = '로그인이 만료되었습니다. 다시 로그인해 주세요.';
        throw new Error('로그인이 필요합니다.');
      }
      if (signedIn) response = await send(path, method, body);
    }
    return readResponse(response);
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
          await refresh();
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

  async function refresh() {
    const current = ++listRequest;
    try {
      const notes = await request('/api/notes');
      if (current !== listRequest || !signedIn) return;
      if (notes.length) {
        list.replaceChildren(...notes.map(noteItem));
      } else {
        const empty = document.createElement('li');
        empty.textContent = '아직 등록된 내 메모가 없습니다.';
        list.replaceChildren(empty);
      }
    } catch (error) {
      if (current === listRequest && signedIn) statusText.textContent = error.message;
    }
  }

  function setSignedIn(nextState) {
    signedIn = nextState;
    loginForm.hidden = signedIn;
    vault.hidden = !signedIn;
    ++listRequest;
    list.replaceChildren();
    resetEditor();
    statusText.textContent = '';
    if (signedIn) void refresh();
  }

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
      await request(id ? `/api/notes/${id}` : '/api/notes', id ? 'PUT' : 'POST', fields);
      if (!signedIn) return;
      resetEditor();
      await refresh();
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
