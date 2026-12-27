// Workout maths shared by the screen and the tests.
export const isPushups = (name) => /^push[ -]?ups?$/i.test(String(name).trim());

/** Weight moved. Bodyweight moves count your own weight plus anything added. */
export function volume(moves, bodyweight, isBodyweight, onlyDone = true) {
  let total = 0;
  for (const m of moves) {
    const base = isBodyweight(m.name) ? bodyweight : 0;
    for (const s of m.sets) if (!onlyDone || s.done) total += (base + (s.weight || 0)) * (s.reps || 0);
  }
  return Math.round(total);
}

/** The sets of this exercise the last time it was done. */
export function previousSets(records, name, skipId) {
  const wanted = name.trim().toLowerCase();
  const past = records.filter((r) => r.kind === 'exercise' && !r.deleted && r.id !== skipId && r.moves).sort((a, b) => b.ts - a.ts);
  for (const r of past) {
    const move = r.moves.find((m) => m.name.toLowerCase() === wanted);
    if (move) return move.sets;
  }
  return [];
}

/** Takes one set out of the day's pushups for each rep count in `remove`, then adds `add`. */
export function swapPushups(sets, remove = [], add = []) {
  const out = [...sets];
  for (const reps of remove) {
    const i = out.lastIndexOf(reps);
    if (i >= 0) out.splice(i, 1);
  }
  return [...out, ...add];
}
