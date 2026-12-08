import { supabaseUrl, supabasePublishableKey } from './auth-config.js';

const loginForm = document.querySelector('#login');
const vault = document.querySelector('#vault');
const logout = document.querySelector('#logout');
const editor = document.querySelector('#editor');
const save = document.querySelector('#save');
const cancelEdit = document.querySelector('#cancel-edit');
const list = document.querySelector('#notes');
const statusText = document.querySelector('#status');

if (window.supabase) start();
else statusText.textContent = '로그인 도구를 불러올 수 없습니다. 페이지를 새로고침해 주세요.';

function start() {
  const supabase = window.supabase.createClient(
    supabaseUrl,
    supabasePublishableKey,
    { auth: { detectSessionInUrl: false } },
  );
  let session = null;
  let editing = null;
  let listRequest = 0;

  function resetEditor() {
    editing = null;
    editor.reset();
    save.textContent = '메모 추가';
    cancelEdit.hidden = true;
  }

  async function request(path, method = 'GET', body) {
    if (!session) throw new Error('로그인이 필요합니다.');
    const headers = { Authorization: `Bearer ${session.access_token}` };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(path, {
      method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store',
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '자료 요청을 처리할 수 없습니다.');
    return data;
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
          if (session) statusText.textContent = '메모를 삭제했습니다.';
        } catch (error) {
          if (session) statusText.textContent = error.message;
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
      if (current !== listRequest || !session) return;
      if (notes.length) {
        list.replaceChildren(...notes.map(noteItem));
      } else {
        const empty = document.createElement('li');
        empty.textContent = '아직 등록된 내 메모가 없습니다.';
        list.replaceChildren(empty);
      }
    } catch (error) {
      if (current === listRequest && session) statusText.textContent = error.message;
    }
  }

  supabase.auth.onAuthStateChange((event, nextSession) => {
    const previousUser = session?.user.id;
    session = nextSession;
    const nextUser = session?.user.id;
    loginForm.hidden = Boolean(session);
    vault.hidden = !session;
    if (previousUser !== nextUser || !session) {
      ++listRequest;
      list.replaceChildren();
      resetEditor();
      statusText.textContent = '';
    }
    if (session && (previousUser !== nextUser || event === 'INITIAL_SESSION')) void refresh();
  });

  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = loginForm.querySelector('button');
    const email = loginForm.elements.email.value.trim();
    const password = loginForm.elements.password.value;
    submit.disabled = true;
    statusText.textContent = '';
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (error) {
      statusText.textContent = `로그인 실패: ${error.message}`;
    } finally {
      loginForm.elements.password.value = '';
      submit.disabled = false;
    }
  });

  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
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
      if (!session) return;
      resetEditor();
      await refresh();
      if (session) statusText.textContent = id ? '메모를 수정했습니다.' : '메모를 추가했습니다.';
    } catch (error) {
      if (session) statusText.textContent = error.message;
    } finally {
      save.disabled = false;
    }
  });
}
