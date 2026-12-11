export function callRestoreRpc(project, secret, procedure, fields) {
  return fetch(new URL(`/rest/v1/rpc/${procedure}`, project), {
    method: 'POST',
    headers: { apikey: secret, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
}
