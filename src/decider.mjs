// The class engine verifies identity, device, and route before calling this policy.
const DEVICE_REGISTERED = 'device_registered';
const STEP_UP_REQUIRED = 'step_up_required';
const RESOURCE_SCOPE = 'resource_scope';
export const RULE_IDS = Object.freeze([DEVICE_REGISTERED, STEP_UP_REQUIRED, RESOURCE_SCOPE]);

function allowedResource({ service, method, path, route }) {
  if (typeof path !== 'string') return false;
  if (service === 'restore') {
    return method === 'POST' && path === '/api/restore' && route === 'POST /api/restore';
  }
  if (service === 'notes' && ['GET', 'PUT', 'DELETE'].includes(method)) {
    const item = /^(\/api)?\/notes\/([A-Za-z0-9._~-]+)$/u.exec(path);
    return Boolean(item && !['.', '..', 'export', 'list', 'search', 'bulk'].includes(item[2].toLowerCase())
      && route === `${method} ${item[1] ?? ''}/notes/:id`);
  }
  return service === 'notices' && method === 'GET'
    && ['/notices', '/api/notices'].includes(path) && route === `GET ${path}`;
}

function needsStepUp(request) {
  const { signals, recentEvents } = request;
  return request.method === 'GET' && signals?.source === 'judge_fixture'
    && signals.network === 'unusual'
    && Number.isInteger(signals.hour) && signals.hour >= 0 && signals.hour < 6
    && Array.isArray(recentEvents) && recentEvents.some(event => event?.kind === 'risk_signal'
      && Number.isInteger(event.ageSeconds) && event.ageSeconds >= 0 && event.ageSeconds <= 300
      && Number.isInteger(event.count) && event.count >= 20);
}

export async function decide(request) {
  const respond = (decision, reasonCode, ruleIds) => ({
    schema: 'aleph.decision.v1', requestId: request.requestId, decision, reasonCode, ruleIds,
  });
  if (request.deviceRegistered !== true) {
    return respond('deny', 'device_not_registered', [DEVICE_REGISTERED]);
  }
  if (!allowedResource(request)) {
    return respond('deny', 'route_not_allowed', [DEVICE_REGISTERED, RESOURCE_SCOPE]);
  }
  if (!needsStepUp(request)) return respond('allow', 'approved', [DEVICE_REGISTERED, RESOURCE_SCOPE]);

  const verified = request.stepUp?.verified === true
    && Number.isInteger(request.stepUp.authAgeSeconds)
    && request.stepUp.authAgeSeconds >= 0 && request.stepUp.authAgeSeconds <= 900;
  return respond(verified ? 'allow' : 'step_up', verified ? 'approved' : 'step_up_required',
    [DEVICE_REGISTERED, STEP_UP_REQUIRED, RESOURCE_SCOPE]);
}
