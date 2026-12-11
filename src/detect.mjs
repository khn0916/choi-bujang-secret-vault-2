// 반 엔진이 검증한 사건만 전달해야 하며, 브라우저가 보낸 사용자 번호는 받지 않습니다.
const WINDOW_MS = 10 * 60 * 1000;
const READ_LIMIT = 120;

export function detect(events) {
  if (!Array.isArray(events)) throw new TypeError('invalid_detection_events');
  const readsBySubject = new Map();
  for (const event of events) {
    if (event?.method !== 'GET') continue;
    const subject = event.identity?.sub;
    const time = typeof event.at === 'string' ? Date.parse(event.at) : NaN;
    if (typeof subject !== 'string' || !subject || !Number.isFinite(time)) continue;
    if (!readsBySubject.has(subject)) readsBySubject.set(subject, []);
    readsBySubject.get(subject).push(time);
  }

  let firstBurst;
  for (const [subject, times] of readsBySubject) {
    times.sort((left, right) => left - right);
    for (let end = READ_LIMIT; end < times.length; end++) {
      if (times[end] - times[end - READ_LIMIT] <= WINDOW_MS) {
        if (!firstBurst || times[end] < firstBurst.time
            || (times[end] === firstBurst.time && subject < firstBurst.subject)) {
          firstBurst = { time: times[end], subject };
        }
        break;
      }
    }
  }
  if (firstBurst) {
    return { action: 'propose_revocation', reasonCode: 'burst_read', subject: firstBurst.subject };
  }
  return { action: 'observe' };
}
