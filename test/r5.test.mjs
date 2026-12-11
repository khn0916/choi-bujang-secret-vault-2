import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deploymentIdentity } from '../scripts/deployment-identity.mjs';
import { runAttackChecks } from '../src/attack-check.mjs';
import { createNotesHandler } from '../api/notes.js';
import { createSessionHandler } from '../api/session.js';
import { createNoticesHandler } from '../api/notices.js';
import { allowedBrowserOperation, operationHash } from '../src/device-proof.mjs';
import { accessCookie, refreshCookie } from '../src/browser-session.mjs';
import projectConfig from '../aleph.config.json' with { type: 'json' };

const config = {
  step: 1,
  judgeIssuer: 'https://aleph-judge-production.up.railway.app/defense/judge',
  sampleMarker: 'SAMPLE_NOTE_1',
  publicAppUrl: 'https://student-defense.vercel.app',
};
const env = {
  VERCEL_GIT_PROVIDER: 'github',
  VERCEL_GIT_REPO_OWNER: 'Student-A',
  VERCEL_GIT_REPO_SLUG: 'aleph-defense',
  VERCEL_GIT_COMMIT_SHA: 'a'.repeat(40),
  VERCEL_URL: 'student-defense-123.vercel.app',
};

test('build identity uses Vercel Git and deployment metadata', () => {
  assert.deepEqual(deploymentIdentity(env, config), {
    schema: 'aleph.defense.deployment.v1',
    step: 1,
    repoUrl: 'https://github.com/student-a/aleph-defense',
    commit: 'a'.repeat(40),
    publicAppUrl: 'https://student-defense-123.vercel.app',
    judgeIssuer: config.judgeIssuer,
    sampleMarker: config.sampleMarker,
  });
  assert.throws(() => deploymentIdentity({ ...env, VERCEL_GIT_PROVIDER: undefined }, config));
  assert.throws(() => deploymentIdentity({ ...env, VERCEL_GIT_COMMIT_SHA: 'short' }, config));
  assert.equal(deploymentIdentity(env, { ...config, step: 2 }).step, 2);
});

test('notes API requires a login and applies verified ownership', async t => {
  const headers = new Map();
  let status;
  let body;
  const response = {
    setHeader: (key, value) => headers.set(key, value),
    status: value => {
      status = value;
      return { json: value => { body = value; } };
    },
  };
  const noteId = '04bba4c2-9236-4eda-8dec-9acc14ada8fa';
  const userId = 'b2348dea-29f0-4592-a2a7-0cba67c15f9b';
  const notesHandler = createNotesHandler({
    verify: async authorization => {
      if (authorization === 'verified session' || authorization === 'Bearer fixture-access') {
        return { kind: 'student', userId };
      }
      if (authorization === 'verified judge') return { kind: 'judge', userId };
      return null;
    },
    databaseUrl: () => 'https://jukxsakmxrdgipssitcv.supabase.co',
    secretKey: () => 'local-test-key',
    verifyDevice: async () => true,
  });
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify([
    { id: noteId, title: '예시', body: '테스트', owner_id: userId },
  ])));
  const authenticated = { authorization: 'verified session' };
  await notesHandler({ method: 'GET', headers: {} }, response);
  assert.equal(status, 401);
  await notesHandler({ method: 'POST', headers: { authorization: 'invalid session' } }, response);
  assert.equal(status, 401);
  assert.equal(request.mock.callCount(), 0);
  await notesHandler({ method: 'GET', headers: authenticated }, response);
  assert.equal(status, 403);
  assert.equal(request.mock.callCount(), 0);
  await notesHandler({ method: 'GET', headers: { cookie: `${accessCookie}=fixture-access` } }, response);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url.pathname, '/rest/v1/defense_notes');
  assert.equal(url.searchParams.get('owner_id'), `eq.${userId}`);
  assert.equal(url.searchParams.has('or'), false);
  assert.equal(options.headers.apikey, 'local-test-key');
  assert.equal(options.headers.Authorization, undefined);
  assert.equal(options.redirect, 'error');
  assert.equal(status, 200);
  assert.equal(headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(body, [{ id: noteId, title: '예시', body: '테스트', editable: true }]);

  await notesHandler({ method: 'POST', headers: authenticated,
    body: { id: noteId, title: '예시', body: '테스트', owner_id: 'untrusted' } }, response);
  assert.equal(status, 201);
  assert.deepEqual(body, { id: noteId });
  assert.equal(JSON.parse(request.mock.calls[1].arguments[1].body).owner_id, userId);

  await notesHandler({ method: 'PUT', headers: authenticated, query: { noteId },
    body: { body: '수정' } }, response);
  const [patchUrl, patch] = request.mock.calls[2].arguments;
  assert.equal(patchUrl.searchParams.get('owner_id'), `eq.${userId}`);
  assert.equal(patch.method, 'PATCH');
  assert.deepEqual(body, { id: noteId, title: '예시', body: '테스트' });

  await notesHandler({ method: 'PUT', headers: authenticated, query: { noteId },
    body: { body: '수정', owner_id: 'untrusted' } }, response);
  assert.equal(status, 403);
  assert.equal(request.mock.callCount(), 3);

  await notesHandler({ method: 'DELETE', headers: authenticated, query: { noteId } }, response);
  assert.equal(request.mock.calls[3].arguments[0].searchParams.get('owner_id'), `eq.${userId}`);
  assert.equal(status, 200);
  request.mock.mockImplementation(async () => new Response('[]'));
  await notesHandler({ method: 'GET', headers: authenticated, query: { noteId } }, response);
  assert.equal(status, 404);
  await notesHandler({ method: 'GET', headers: { authorization: 'verified judge' }, query: { noteId } }, response);
  const [judgeUrl, judgeRequest] = request.mock.calls.at(-1).arguments;
  assert.equal(judgeUrl.searchParams.get('owner_id'), `eq.${userId}`);
  assert.equal(judgeRequest.headers.apikey, 'local-test-key');
  assert.equal(judgeRequest.headers.Authorization, undefined);
  request.mock.mockImplementation(async () => new Response('local-test-key', { status: 401 }));
  await notesHandler({ method: 'GET', headers: authenticated, query: { noteId } }, response);
  assert.equal(status, 503);
  assert.equal(JSON.stringify(body).includes('local-test-key'), false);

  const previousRequests = request.mock.callCount();
  await notesHandler({ method: 'DELETE', headers: { cookie: `${accessCookie}=test-session` },
    query: { noteId } }, response);
  assert.equal(status, 403);
  assert.equal(request.mock.callCount(), previousRequests);
});

test('announcements require a verified login and reject writes', async () => {
  const notices = createNoticesHandler(
    async token => token === 'fixture-session' ? { kind: 'student' } : null, async () => true,
  );
  let status;
  let body;
  const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { body = value; } };
  await notices({ method: 'GET' }, res);
  assert.equal(status, 401);
  const headers = { authorization: 'fixture-session' };
  await notices({ method: 'GET', headers }, res);
  assert.equal(status, 200);
  assert.equal(body[0].id, 'class-notice');
  await notices({ method: 'PUT', headers, body: { role: 'instructor' } }, res);
  assert.equal(status, 403);
  assert.equal(Array.isArray(body), false);
});

test('device proof binds the intended method, route, and body', () => {
  const route = '/api/notes/04bba4c2-9236-4eda-8dec-9acc14ada8fa';
  const alternate = '/api/notes/b2348dea-29f0-4592-a2a7-0cba67c15f9b';
  const body = { title: '확인', body: '변경' };
  const hash = operationHash('PUT', route, body);
  assert.equal(allowedBrowserOperation('PUT', route), true);
  assert.equal(allowedBrowserOperation('GET', route + '?export=1'), false);
  assert.equal(allowedBrowserOperation('PUT', '/api/notices'), false);
  assert.notEqual(operationHash('DELETE', route, null), hash);
  assert.notEqual(operationHash('PUT', alternate, body), hash);
  assert.notEqual(operationHash('PUT', route, { ...body, body: '다른 변경' }), hash);
});

test('same-origin login keeps the Supabase session in HttpOnly cookies', async () => {
  const header = new Map();
  let status;
  let body;
  const response = {
    setHeader: (name, value) => header.set(name, value),
    status: code => {
      status = code;
      return { json: payload => { body = payload; } };
    },
  };
  const session = { access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600 };
  let signInCalls = 0;
  let signedOut;
  const handler = createSessionHandler(() => ({
    async signInWithPassword() {
      signInCalls++;
      return { data: { session } };
    },
    async refreshSession() { return { data: { session } }; },
    async getUser() { return { data: { user: {} } }; },
    admin: { async signOut(token, scope) { signedOut = [token, scope]; } },
  }));
  const login = { action: 'login', email: 'test@example.invalid', password: 'fixture' };
  await handler({ method: 'POST', body: login,
    headers: { origin: 'https://unrelated.example' } }, response);
  assert.equal(status, 403);
  assert.equal(signInCalls, 0);

  const origin = projectConfig.publicAppUrl;
  const post = (action, cookie) => handler({
    method: 'POST', body: { ...login, action }, headers: { origin, cookie },
  }, response);
  await post('login');
  assert.equal(status, 200);
  assert.deepEqual(body, { signedIn: true });
  assert.equal(header.get('Cache-Control'), 'no-store');
  const cookies = header.get('Set-Cookie');
  assert.ok(cookies[0].startsWith(`${accessCookie}=${session.access_token};`));
  assert.ok(cookies[1].startsWith(`${refreshCookie}=${session.refresh_token};`));
  assert.ok(cookies.every(cookie => cookie.includes('Path=/; Secure; HttpOnly; SameSite=Strict')));

  await post('resume', `${refreshCookie}=${session.refresh_token}`);
  assert.deepEqual(body, { signedIn: true });
  await post('logout', `${accessCookie}=${session.access_token}`);
  assert.deepEqual(signedOut, [session.access_token, 'local']);
  assert.deepEqual(body, { signedIn: false });
  assert.ok(header.get('Set-Cookie').every(cookie => cookie.endsWith('Max-Age=0')));
});

test('stage four self-check sends the intended HTTP methods', async t => {
  const denied = status => Response.json({ error: 'denied' }, { status });
  const request = t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.pathname === '/api/notes') return denied(401);
    if (url.pathname === '/data.json') return new Response('', { status: 404 });
    if (url.pathname === '/aleph.json') return Response.json({ step: 4, repoUrl: 'test-repo' });
    if (url.pathname === '/') return new Response('test', { headers: { 'X-Content-Type-Options': 'nosniff' } });
    return Response.json({ code: '42501' }, { status: 401 });
  });
  const checks = await runAttackChecks({ ...config, step: 4, repoUrl: 'test-repo',
    identityProvider: { issuer: 'https://test.example.com/auth/v1' } });
  assert.deepEqual(request.mock.calls.map(call => call.arguments[1].method ?? 'GET'),
    ['GET', 'GET', 'GET', 'GET', 'POST', 'GET']);
  assert.equal(checks.length, 6);
  assert.ok(checks.every(check => check.observed.endsWith('기대 결과 확인')));
});

test('first attack check reads public data.json without credentials', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let options;
  try {
    globalThis.fetch = async (url, init) => {
      requestUrl = String(url);
      options = init;
      return new Response(JSON.stringify({ sampleMarker: 'SAMPLE_NOTE_1', notes: [{ title: '가상' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const [result] = await runAttackChecks(config);
    assert.equal(requestUrl, 'https://student-defense.vercel.app/data.json');
    assert.equal(options.redirect, 'error');
    assert.match(result.observed, /확인 표시가 보임/u);
    globalThis.fetch = async () => new Response('<html>not the data</html>', { status: 200 });
    const [failed] = await runAttackChecks(config);
    assert.match(failed.observed, /보이지 않음/u);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('stage twelve self-check sends only read requests and records skipped writes', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'fixture' }, { status: 401 }));
  const checks = await runAttackChecks({ ...config, step: 12,
    originalApiUrl: 'https://test.example.com/rest/v1/defense_notes', restoreRoute: '/api/restore' });
  assert.ok(request.mock.callCount() > 0);
  assert.ok(request.mock.calls.every(call => ['GET', 'HEAD'].includes(call.arguments[1].method ?? 'GET')));
  assert.deepEqual(request.mock.calls.map(call => call.arguments[1].alephEvidence),
    checks.filter(check => check.observed !== 'not_run')
      .map(check => ({ caseId: check.attackId, requestKey: 'probe' })));
  assert.equal(checks.find(check => check.attackId === 'anonymous_note_read')?.observed, 'HTTP 401');
  assert.ok(request.mock.calls.some(call =>
    String(call.arguments[0]) === 'https://test.example.com/rest/v1/defense_notes?select=note_id&limit=1'));
  assert.deepEqual(checks.filter(check => check.observed === 'not_run').map(check => check.attackId),
    ['anonymous_create_denied', 'anonymous_restore_denied']);
});
