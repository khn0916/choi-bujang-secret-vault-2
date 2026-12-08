import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deploymentIdentity } from '../scripts/deployment-identity.mjs';
import { runAttackChecks } from '../src/attack-check.mjs';
import { createNotesHandler } from '../api/notes.js';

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

test('notes API requires a login and uses the verified owner for notes', async t => {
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
    verify: async authorization => authorization === 'verified session' ? { userId } : null,
    databaseUrl: () => 'https://jukxsakmxrdgipssitcv.supabase.co',
    secretKey: () => 'local-test-key',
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
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url.pathname, '/rest/v1/defense_notes');
  assert.equal(url.searchParams.get('or'), `(owner_id.eq.${userId},owner_id.is.null)`);
  assert.equal(options.headers.apikey, 'local-test-key');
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

  await notesHandler({ method: 'DELETE', headers: authenticated, query: { noteId } }, response);
  assert.equal(request.mock.calls[3].arguments[0].searchParams.get('owner_id'), `eq.${userId}`);
  assert.equal(status, 200);
  request.mock.mockImplementation(async () => new Response('[]'));
  await notesHandler({ method: 'GET', headers: authenticated, query: { noteId } }, response);
  assert.equal(status, 404);
  request.mock.mockImplementation(async () => new Response('local-test-key', { status: 401 }));
  await notesHandler({ method: 'GET', headers: authenticated }, response);
  assert.equal(status, 503);
  assert.equal(JSON.stringify(body).includes('local-test-key'), false);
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
