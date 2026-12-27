// Sleep by two taps. A tap only counts after 20 seconds, so an accidental one can be undone.
export const GRACE = 20e3;
const FALL_ASLEEP = 10 * 60e3; // you doze off this long after the night tap
const AWAKE_BEFORE = 5 * 60e3; // and woke this long before the morning tap
const MAX_HOURS = 20;

/** Where things stand, from the one "asleep" record (or none). */
export function sleepPhase(rec, now) {
  if (!rec || rec.deleted) return 'awake';
  if (rec.wakeAt) return now - rec.wakeAt < GRACE ? 'waking' : 'done';
  return now - rec.at < GRACE ? 'dozing' : 'asleep';
}

/** Hours slept between the two taps, or null if that can't be a real night. */
export function hoursSlept(rec) {
  const hours = (rec.wakeAt - AWAKE_BEFORE - (rec.at + FALL_ASLEEP)) / 3600e3;
  return hours > 0 && hours <= MAX_HOURS ? Math.round(hours * 100) / 100 : null;
}
