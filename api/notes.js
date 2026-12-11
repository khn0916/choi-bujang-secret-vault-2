import { randomUUID } from 'node:crypto';
import config from '../aleph.config.json' with { type: 'json' };
import { accessCookie, sameOrigin, sessionCookie } from '../src/browser-session.mjs';
import { verifyApplicationLogin } from '../src/application-login.mjs';
import { callRestoreRpc } from '../src/restore-storage.mjs';
import { verifyDeviceProof } from '../src/device-proof.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const select = 'id:note_id,title,body:content,owner_id';

function noteFields(payload, requireBoth) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const fields = {};
  for (const [input, column, maxLength] of [['title', 'title', 120], ['body', 'content', 4000]]) {
    if (!Object.hasOwn(payload, input) && !requireBoth) continue;
    const value = payload[input];
    if (typeof value !== 'string' || !value.trim() || value.length > maxLength) return null;
    fields[column] = value;
  }
  return Object.keys(fields).length ? fields : null;
}

function serialize({ id, title, body }) {
  return { id, title, body };
}

export function createNotesHandler({
  verify = verifyApplicationLogin,
  verifyDevice = verifyDeviceProof,
  databaseUrl = () => process.env.SUPABASE_URL,
  secretKey = () => process.env.SUPABASE_SECRET_KEY,
} = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = (status, error) => res.status(status).json({ error });
    const explicitAuthorization = req.headers?.authorization;
    const cookieToken = explicitAuthorization ? null : sessionCookie(req, accessCookie);
    const authorization = explicitAuthorization || (cookieToken ? `Bearer ${cookieToken}` : null);
    if (!authorization) return fail(401, '로그인이 필요합니다.');
    if (cookieToken && req.method !== 'GET' && !sameOrigin(req)) {
      return fail(403, '허용되지 않은 요청입니다.');
    }

    try {
      const user = await verify(authorization);
      if (!user || !['student', 'judge'].includes(user.kind) || !uuid.test(user.userId ?? '')) {
        return fail(401, '로그인 토큰이 유효하지 않습니다.');
      }
      const userId = user.userId.toLowerCase();

      const id = req.query?.noteId;
      const isItem = id !== undefined;
      if (!isItem && explicitAuthorization && req.method === 'GET') {
        return fail(403, '메모 한 건을 지정해 주세요.');
      }
      const methods = isItem ? ['GET', 'PUT', 'DELETE'] : ['GET', 'POST'];
      if (!methods.includes(req.method)) {
        res.setHeader('Allow', methods.join(', '));
        return fail(405, '이 경로에서 사용할 수 없는 요청 방식입니다.');
      }
      if (isItem && (typeof id !== 'string' || !uuid.test(id))) {
        return fail(400, '메모 ID는 UUID여야 합니다.');
      }
      if (req.method === 'PUT' && req.body
          && (Object.hasOwn(req.body, 'owner_id') || Object.hasOwn(req.body, 'ownerId'))) {
        return fail(403, '메모 소유자는 변경할 수 없습니다.');
      }
      const path = isItem ? `/api/notes/${id}` : '/api/notes';
      if (!await verifyDevice(req, user, authorization, path)) return fail(403, '승인된 기기의 요청 서명이 필요합니다.');

      const project = new URL(databaseUrl());
      const apiKey = secretKey();
      if (!apiKey || project.origin !== new URL(config.identityProvider.issuer).origin) {
        return fail(503, '자료실을 연결할 수 없습니다.');
      }
      const endpoint = new URL(config.originalApiUrl);
      if (endpoint.origin !== project.origin) return fail(503, '자료실을 연결할 수 없습니다.');
      endpoint.searchParams.set('select', select);
      const headers = { apikey: apiKey, Accept: 'application/json' };
      const request = { method: req.method, headers, redirect: 'error', signal: AbortSignal.timeout(5000) };
      if (isItem) endpoint.searchParams.set('note_id', `eq.${id}`);
      if (req.method !== 'POST') endpoint.searchParams.set('owner_id', `eq.${userId}`);

      if (req.method === 'GET') {
        if (!isItem) endpoint.searchParams.set('order', 'id.asc');
      } else {
        headers.Prefer = 'return=representation';
        if (req.method !== 'DELETE') {
          const fields = noteFields(req.body, req.method === 'POST');
          if (!fields) return fail(400, '제목과 본문을 확인해 주세요.');
          headers['Content-Type'] = 'application/json';
          if (req.method === 'POST') {
            const newId = req.body.id ?? randomUUID();
            if (typeof newId !== 'string' || !uuid.test(newId)) return fail(400, '메모 ID는 UUID여야 합니다.');
            if (user.kind === 'judge' && user.identity === 'b') {
              const response = await callRestoreRpc(project, apiKey, 'defense_create_restore_fixture', {
                p_id: newId, p_owner: userId, p_run: user.runId,
                p_title: fields.title, p_content: fields.content,
              });
              if (response.status === 409) return fail(409, '이미 사용 중인 메모 ID입니다.');
              if (!response.ok) return fail(503, '시험 메모 및 사본을 만들 수 없습니다.');
              const id = await response.json();
              if (id !== newId.toLowerCase()) return fail(503, '시험 메모가 일치하지 않습니다.');
              return res.status(201).json({ id });
            }
            fields.note_id = newId;
            fields.owner_id = userId;
          } else {
            request.method = 'PATCH';
          }
          request.body = JSON.stringify(fields);
        }
      }

      const response = await fetch(endpoint, request);
      if (response.status === 409) return fail(409, '이미 사용 중인 메모 ID입니다.');
      if (!response.ok) return fail(503, '가상 자료에 접근할 수 없습니다.');
      const rows = await response.json();
      if (!Array.isArray(rows) || rows.some(row => row?.owner_id !== userId)) {
        return fail(503, '가상 자료에 접근할 수 없습니다.');
      }
      if (req.method === 'GET' && !isItem) {
        return res.status(200).json(rows.map(row => ({ ...serialize(row), editable: true })));
      }
      const [row] = rows;
      if (!row) return fail(404, '메모를 찾을 수 없습니다.');
      if (req.method === 'POST') return res.status(201).json({ id: row.id });
      if (req.method === 'DELETE') return res.status(200).json({ id: row.id });
      return res.status(200).json(serialize(row));
    } catch {
      return fail(503, '가상 자료에 접근할 수 없습니다.');
    }
  };
}

export default createNotesHandler();
