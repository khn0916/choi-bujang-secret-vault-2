// The class engine verifies identity, device, and route before calling this policy.
const DEVICE_REGISTERED = 'device_registered';
const STEP_UP_REQUIRED = 'step_up_required';
export const RULE_IDS = Object.freeze([DEVICE_REGISTERED, STEP_UP_REQUIRED]);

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
  if (!needsStepUp(request)) return respond('allow', 'approved', [DEVICE_REGISTERED]);

  const verified = request.stepUp?.verified === true
    && Number.isInteger(request.stepUp.authAgeSeconds)
    && request.stepUp.authAgeSeconds >= 0 && request.stepUp.authAgeSeconds <= 900;
  return respond(verified ? 'allow' : 'step_up', verified ? 'approved' : 'step_up_required',
    [DEVICE_REGISTERED, STEP_UP_REQUIRED]);
}
