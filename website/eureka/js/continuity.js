// One building, several surveys. The maps agree that much of the town stayed where it was, so what they leave
// open (paint, siding, the roof's shape, the rhythm of windows) belongs to the building and not to the year.
// data/continuity.json says which plans go together. See docs/eureka.md.

/**
 * Marks each building of a survey with what the model carries from year to year: `seed` for its random
 * choices, `form` for the kind of building it is, `since` for the first survey that shows it, `front` for the
 * side it faces and `line` for its entry. A part drawn a little differently keeps its own outline as `traced`.
 */
export function settle(survey, buildings = []) {
  const year = survey.year, lines = new Map();
  for (const line of buildings) if (line.ids[year]) lines.set(line.ids[year], line);
  for (const b of survey.buildings) {
    if (b.seed) continue;
    const line = lines.get(b.id), old = line ? Object.keys(line.ids).filter((y) => y < 2000) : [];
    b.line = line; b.seed = old.length ? line.ids[old.at(-1)] : b.id; b.since = +old[0] || year;
    b.form = line?.kind || b.kind; b.front = line?.faces || b.faces;
    for (const [i, as] of Object.entries(line?.drawn?.[year] || {})) { const p = b.parts[i]; if (as.poly) p.traced = p.poly; Object.assign(p, as); }
  }
  return survey;
}
