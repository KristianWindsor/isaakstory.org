// What scripts/tour.mjs and scripts/record-tour.mjs share: their command line, another version of the
// tour and its photographs, and which moves of the tour are the same as in it.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = fileURLToPath(new URL('..', import.meta.url));

/**
 * The command line: plain words, and only the options named, a value after a space or an =. An unknown
 * option, one without its value or a value given twice is an error, so that a typo never falls back to
 * the real tour.json or another default.
 */
export function readArgs(argv, { flags = [], valued = [] }) {
  const words = [], given = new Map();
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (!word.startsWith('-')) { words.push(word); continue; }
    const at = word.indexOf('='), name = at < 0 ? word : word.slice(0, at);
    if (flags.includes(name)) {
      if (at >= 0) throw new Error(`${name} takes no value.`);
      given.set(name, true);
    } else if (valued.includes(name)) {
      const value = at >= 0 ? word.slice(at + 1) : argv[++i];
      if (!value || value.startsWith('-')) throw new Error(`${name} needs a value after it.`);
      if (given.has(name)) throw new Error(`${name} is given twice.`);
      given.set(name, value);
    } else throw new Error(`Unknown option ${word}. The options are ${[...flags, ...valued].join(', ')}.`);
  }
  return { words, flag: (name) => given.has(name), option: (name, fallback) => given.get(name) ?? fallback };
}

/** A data file of the town as it was at a git version, or null if git can't show it. */
function dataAt(ref, name) {
  try {
    return JSON.parse(execFileSync('git', ['show', `${ref}:website/eureka/data/${name}.json`], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    return null;
  }
}
export const tourAt = (ref) => dataAt(ref, 'tour');
export const viewsAt = (ref) => dataAt(ref, 'views')?.views ?? null;

// What a photograph's camera is made of. If any of it changed, so did every flight to and from it.
const LENS = ['position', 'bearing', 'pitch', 'roll', 'fov', 'center', 'shift', 'print', 'size', 'cameras', 'stand', 'stand_on', 'elevated', 'inside'];
const lensOf = (views, id) => { const v = views?.find((q) => q.id === id); return v ? canonical(Object.fromEntries(LENS.map((k) => [k, v[k] ?? null]))) : null; };

/** JSON with every object's keys sorted, so that two values compare equal however their keys are ordered. */
export const canonical = (value) => JSON.stringify(value, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
/** The crossing between two stops' photographs, without regard to the order they are named in. */
export const crossingOf = (tour, a, b) => {
  const c = tour.crossings.find(({ between }) => between.includes(a.photo) && between.includes(b.photo));
  return c ? canonical({ ...c, between: [...c.between].sort() }) : null;
};

/**
 * Whether the move from stop i to the next is the same in the other version: the same two stops next to
 * each other, either way round, with the same photographs in the same years, flown with the same crossing.
 * With `lenses`, the views now and then, the photographs' cameras must be the same too. The tour flies every
 * move both ways, so such a move was seen and approved there. Changes to the scenes, the surveys or the
 * flight code itself don't show here: after those, film the moves they touch.
 */
export function untouched(tour, before, i, lenses) {
  if (!before) return false;
  const [a, b] = [tour.stops[i], tour.stops[i + 1]], j = before.stops.findIndex((s) => s.id === a.id);
  if (j < 0) return false;
  const was = before.stops[j], other = [before.stops[j - 1], before.stops[j + 1]].find((s) => s?.id === b.id);
  if (!other || was.photo !== a.photo || other.photo !== b.photo || was.year !== a.year || other.year !== b.year) return false;
  if (lenses && [a, b].some((s) => lensOf(lenses[0], s.photo) !== lensOf(lenses[1], s.photo))) return false;
  return crossingOf(tour, a, b) === crossingOf(before, was, other);
}
