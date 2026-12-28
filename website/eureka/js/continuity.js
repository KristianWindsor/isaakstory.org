// One building, several surveys. The maps agree that much of the town stayed where it was, so what they leave
// open (paint, siding, the roof's shape, the rhythm of windows) belongs to the building and not to the year.
// data/continuity.json says which plans go together. See docs/eureka.md.

const FARM = new Set(['stable', 'shed', 'autohouse', 'livery', 'ice', 'coal', 'granary', 'warehouse', 'elevator', 'lumber']);

/** Homes, shops, and buildings for animals, cars and goods. Those of one family can share doors and windows. */
export const family = (kind) => (kind === 'dwelling' ? 'house' : FARM.has(kind) ? 'farm' : kind === 'church' || kind === 'school' || kind === 'depot' ? kind : 'trade');
/** The maps file every building marked only "Vacant" as a store, which says nothing about it. */
export const idle = (b) => /^vacant$/i.test(b.use);

/**
 * Marks each building of a survey with what the model carries from year to year: `seed` for its random
 * choices, `mostly` for the kind that sets its paint and height, `since` for the first survey that shows it and
 * `line` for its entry. `form` decides its doors and windows. It follows the year when a shop becomes a home or
 * a barn. `front` is the side it faces. A part drawn a little differently keeps its own outline as `traced`.
 */
export function settle(survey, buildings = []) {
  const year = survey.year, lines = new Map();
  for (const line of buildings) if (line.ids[year]) lines.set(line.ids[year], line);
  for (const b of survey.buildings) {
    if (b.seed) continue;
    const line = lines.get(b.id), old = line ? Object.keys(line.ids).filter((y) => y < 2000) : [];
    b.line = line; b.seed = old.length ? line.ids[old.at(-1)] : b.id; b.since = +old[0] || year;
    b.mostly = line?.kind || b.kind; b.form = family(b.mostly) === family(b.kind) || idle(b) ? b.mostly : b.kind; b.front = b.faces || line?.faces;
    for (const [i, as] of Object.entries(line?.drawn?.[year] || {})) { const p = b.parts[i]; if (as.poly) p.traced = p.poly; Object.assign(p, as); }
  }
  return survey;
}
