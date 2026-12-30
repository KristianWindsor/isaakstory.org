// What scripts/tour.mjs and scripts/record-tour.mjs share: another version of tour.json,
// and which moves of the tour are the same as in it.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = fileURLToPath(new URL('..', import.meta.url));

/** tour.json as it was at a git version, or null if git can't show it. */
export function tourAt(ref) {
  try {
    return JSON.parse(execFileSync('git', ['show', `${ref}:website/eureka/data/tour.json`], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    return null;
  }
}

const key = (value) => JSON.stringify(value, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
/** The crossing between two stops' photographs, without regard to the order they are named in. */
export const crossingOf = (tour, a, b) => {
  const c = tour.crossings.find(({ between }) => between.includes(a.photo) && between.includes(b.photo));
  return c ? key({ ...c, between: [...c.between].sort() }) : null;
};

/**
 * Whether the move from stop i to the next is the same in the other version: the same two stops
 * next to each other, either way round, in the same years, flown with the same crossing. The tour
 * flies every move both ways, so such a move was seen and approved there and needs no filming.
 */
export function untouched(tour, before, i) {
  if (!before) return false;
  const [a, b] = [tour.stops[i], tour.stops[i + 1]], j = before.stops.findIndex((s) => s.id === a.id), was = before.stops[j];
  const other = [before.stops[j - 1], before.stops[j + 1]].find((s) => s?.id === b.id);
  return !!other && was.year === a.year && other.year === b.year && crossingOf(tour, a, b) === crossingOf(before, was, other);
}
