export const PUSHUP_GOAL = 100;

export const setsOf = (rec) => (rec && !rec.deleted ? rec.sets : []);
export const totalReps = (rec) => setsOf(rec).reduce((n, reps) => n + reps, 0);
export const bestSet = (rec) => setsOf(rec).reduce((n, reps) => Math.max(n, reps), 0);

/** The timestamp of a wall-clock time on a day in a time zone. */
export function zonedTime(date, hour, minute, timeZone) {
  const [y, m, d] = date.split('-').map(Number);
  const wanted = Date.UTC(y, m - 1, d, hour, minute);
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const shownAs = (ts) => {
    const p = Object.fromEntries(format.formatToParts(ts).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  // Twice, so the offset is the one in force at the result (daylight saving).
  let ts = wanted - (shownAs(wanted) - wanted);
  ts = wanted - (shownAs(ts) - ts);
  return ts;
}
