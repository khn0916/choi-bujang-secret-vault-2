// The class engine verifies identity, device, and route before calling this policy.
const DEVICE_REGISTERED = 'device_registered';
export const RULE_IDS = Object.freeze([DEVICE_REGISTERED]);

export async function decide(request) {
  const registered = request.deviceRegistered === true;
  return {
    schema: 'aleph.decision.v1',
    requestId: request.requestId,
    decision: registered ? 'allow' : 'deny',
    reasonCode: registered ? 'approved' : 'device_not_registered',
    ruleIds: [DEVICE_REGISTERED],
  };
}
