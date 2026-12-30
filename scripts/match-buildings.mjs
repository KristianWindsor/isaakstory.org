// Finds the buildings that the fire maps show more than once and writes website/eureka/data/continuity.json,
// so that the 3D town draws them alike. It only reads the survey files. Run it after editing one of them:
//   deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/match-buildings.mjs
// With --check it writes nothing and fails if the file is out of date. See docs/eureka.md.
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { data, withScripts } from './town-scripts.mjs';

const YEARS = [1893, 1898, 1904, 1913, 1921], NOW = 2026;
const DRAFTING = 4; // feet by which two sheets can draw one wall apart, or 2 mm on paper. The store alone measures 22 to 25 feet wide.
const file = new URL('../website/eureka/data/continuity.json', import.meta.url);

const FLOOR = 1.5; // feet from the ground to the floor of a house, as js/buildings.js builds it

const masonry = (part) => ['brick', 'tile', 'concrete', 'stone'].includes(part.wall);

await withScripts(async (load) => {
  const { area, bounds, clockwise, distanceToEdge, inside } = await load('kit.js');
  const { dressed } = await load('landmarks.js'), { wallHeight } = await load('buildings.js'), { family, idle } = await load('continuity.js');
  const { SEEN } = await load('modern/seen.js'), { HAND } = await load('modern/looks.js'), hex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const surveys = Object.fromEntries([...YEARS, NOW].map((y) => [y, data(y)])), looks = data('looks').buildings;
  const size = (p) => Math.abs(area(p.poly)), solid = (b) => { const s = b.parts.filter((p) => !p.porch); return s.length ? s : b.parts; };
  const main = (b) => solid(b).reduce((a, p) => (size(p) * (p.storeys || 1) > size(a) * (a.storeys || 1) ? p : a));

  /** Square feet under some outlines, as a set of cells. */
  function cells(polys) {
    const set = new Set();
    for (const poly of polys) {
      const [x0, z0, x1, z1] = bounds(poly);
      for (let i = Math.floor(x0); i <= x1; i++) for (let j = Math.floor(z0); j <= z1; j++) if (inside(poly, i + .5, j + .5)) set.add((i + 5000) * 10000 + j + 5000);
    }
    return set;
  }
  const common = (a, b) => { let n = 0; for (const c of a) if (b.has(c)) n++; return n; };
  const alike = (a, b) => { const n = common(a, b); return n / (a.size + b.size - n || 1); };
  const known = new Map(), under = (b) => { if (!known.has(b)) known.set(b, { all: cells(solid(b).map((p) => p.poly)), main: cells([main(b).poly]) }); return known.get(b); };

  /** How well two outlines agree, or 0 where the records speak against one building. */
  function fit(a, b) {
    const p = main(a), q = main(b), [f, g] = [family(a.kind), family(b.kind)], all = alike(under(a).all, under(b).all);
    const score = Math.max(all, alike(under(a).main, under(b).main));
    if (masonry(p) !== masonry(q)) return 0; // rebuilt in brick, or the other way round
    if ((p.wall === 'iron') !== (q.wall === 'iron') && score < .8) return 0; // clad in iron, if nothing else changed
    if (f !== g && (score < (f === 'house' || g === 'house' ? (f === 'trade' || g === 'trade' ? .6 : 1.1) : .75) || [f, g].some((k) => k === 'church' || k === 'school' || k === 'depot'))) return 0;
    if (Math.abs((p.storeys || 1) - (q.storeys || 1)) >= 1 && score < .8) return 0;
    return score >= .5 || a.id === b.id && score >= .35 && common(under(a).all, under(b).all) >= .8 * Math.min(under(a).all.size, under(b).all.size) ? score : 0;
  }

  // Follow each building from survey to survey, over a survey that didn't reach it
  const lines = [], line = new Map(), covers = (s, b) => { const [x0, z0, x1, z1] = bounds(main(b).poly); return s.coverage.some((c) => inside(c, (x0 + x1) / 2, (z0 + z1) / 2)); };
  YEARS.forEach((year, n) => {
    for (let k = n - 1; k >= 0; k--) {
      const pairs = [];
      for (const b of surveys[year].buildings) if (!line.has(b)) for (const a of surveys[YEARS[k]].buildings) {
        if (line.get(a)?.[year]) continue;
        const [p, q] = [a, b].map((o) => bounds(solid(o).flatMap((s) => s.poly)));
        if (p[0] > q[2] || q[0] > p[2] || p[1] > q[3] || q[1] > p[3]) continue;
        if (YEARS.slice(k + 1, n).some((y) => covers(surveys[y], a))) continue; // gone in between
        const score = fit(a, b); if (score) pairs.push([score + (a.id === b.id ? .1 : 0), a, b]);
      }
      for (const [, a, b] of pairs.sort((p, q) => q[0] - p[0])) if (!line.has(b) && !line.get(a)?.[year]) {
        const l = line.get(a) || { [YEARS[k]]: a }; if (!line.has(a)) { line.set(a, l); lines.push(l); }
        l[year] = b; line.set(b, l);
      }
    }
  });
  // The links from 1921 to 2026 were scored and checked for the dossier
  for (const b of surveys[NOW].buildings) for (const [id, score] of b.match_1921 || []) {
    if (score < .7 || id !== b.id) continue;
    const a = surveys[1921].buildings.find((q) => q.id === id), l = line.get(a) || { 1921: a };
    if (!line.has(a)) { line.set(a, l); lines.push(l); }
    l[NOW] = b;
  }

  const out = lines.map((l) => {
    const years = YEARS.filter((y) => l[y]), all = years.map((y) => l[y]), drawn = {};
    const note = (year, part, what) => { const i = l[year].parts.indexOf(part); Object.assign((drawn[year] ||= {})[i] ||= {}, what); };
    const hand = all.some((b) => dressed(looks, b)), kinds = new Set(all.map((b) => b.kind)); // drawn from a photograph or by its own code, at fixed places

    // The kind of building it mostly was. A vacant or unfinished one says nothing. Between two, a shop beats a barn, then the first.
    const votes = new Map(); for (const b of all) if (!idle(b) && b.kind !== 'construction') votes.set(b.kind, (votes.get(b.kind) || 0) + 1);
    const most = Math.max(...votes.values()), tied = [...votes].filter(([, n]) => n === most).map(([k]) => k), kind = tied.find((k) => family(k) !== 'farm') || tied[0] || all[0].kind;
    const special = hand || kinds.has('elevator') && kinds.size > 1; // drawn differently in some year, whatever the maps leave open
    const faces = [...all.reduce((m, b) => (b.faces ? m.set(b.faces, (m.get(b.faces) || 0) + 1) : m), new Map())].sort((a, b) => b[1] - a[1])[0]?.[0];

    // The same part in other surveys: nearly the same outline, and the main part with the main part
    const twins = (year, p) => years.filter((y) => y !== year).flatMap((y) => { const b = l[y], q = p === main(l[year]) ? main(b) : solid(b).filter((o) => o !== main(b)).map((o) => [alike(cells([o.poly]), cells([p.poly])), o]).filter(([s]) => s >= .6).sort((a, c) => c[0] - a[0])[0]?.[1]; return q && !p.porch ? [[y, q]] : []; });
    for (const y of years) for (const p of l[y].parts) {
      const others = twins(y, p); if (!others.length) continue;
      // A height printed on another map, if this one gives none and counts as many storeys
      if (!p.height && !p.height_from && !p.height_photo) {
        const from = others.filter(([, q]) => q.height && (q.storeys || 1) === (p.storeys || 1)).sort((a, b) => Math.abs(a[0] - y) - Math.abs(b[0] - y) || a[0] - b[0])[0];
        if (from && !l[y].tower && !l[from[0]].tower) note(y, p, { height_from: [from[0], from[1].height] });
      }
      // Shingles need a slope, so a roof that ever had them keeps its slope under tin or tar paper
      const covers = [...others, [y, p]].sort((a, b) => a[0] - b[0]).map(([, q]) => q.roof || 'shingle'), laid = covers.includes('shingle') ? 'shingle' : covers[0];
      if (laid !== (p.roof || 'shingle')) note(y, p, { laid });
    }

    // What still stands: the shape of the roof, the height where no map prints one, and paint that a record or picture of today describes
    const now = l[NOW], roof = {}, paint = {};
    if (now && !hand && kind === 'dwelling' && now.kind === 'dwelling' && !main(l[1921]).wall && !all.some((b) => /stucco/.test(b.notes))) {
      const { wall, color, trim } = SEEN[now.id]?.hand || HAND[now.id] || {};
      if (color && ['lap', 'wide'].includes(wall)) Object.assign(paint, { paint: hex(color), ...(trim && { trim: hex(trim) }) });
    }
    if (now && !hand && kind === 'dwelling') {
      const q = now.parts.filter((p) => !p.open).reduce((a, p) => (size(p) > size(a) ? p : a)), last = main(l[1921]);
      if (['gable', 'hip'].includes(q.roof_shape) && q.top && (last.storeys || 1) === (q.storeys || 1) && !last.roof) {
        const [x0, z0, x1, z1] = bounds(q.poly), [c, d] = q.ridge || [], along = q.ridge && (Math.abs(d[0] - c[0]) > Math.abs(d[1] - c[1]) ? 'ew' : 'ns');
        const half = (along === 'ew' ? z1 - z0 : along === 'ns' ? x1 - x0 : Math.min(x1 - x0, z1 - z0)) / 2, pitch = Math.round((q.top - q.height) / half * 100) / 100;
        if (pitch > .3 && pitch < 1.3) Object.assign(roof, { shape: q.roof_shape, ...(along && { ridge: along }), pitch });
        // Floor to eaves at the wall. The survey measures from the ground to the edge of the roof, about 1.35 feet farther out.
        const tall = Math.round((q.height + 1.35 * pitch - FLOOR) * 10) / 10, usual = wallHeight({ ...l[1921], mostly: kind }, { storeys: q.storeys });
        if (roof.shape && now.match_1921[0][1] >= .85 && Math.abs(tall / usual - 1) <= .25) for (const y of years) {
          const p = main(l[y]), i = l[y].parts.indexOf(p); if (!p.height && !p.height_from && !p.height_photo && !drawn[y]?.[i]?.height_from && (p.storeys || 1) === (q.storeys || 1)) note(y, p, { height_from: [NOW, tall] });
        }
      }
    }
    return { l, years, all, hand, special, kind, faces, roof, paint, drawn, note };
  });

  // One outline where the sheets differ by no more than their own drafting
  const placed = new Map(); // building -> its outlines as drawn
  const polys = (b) => placed.get(b) || b.parts.map((p) => clockwise(p.poly));
  const start = (poly) => { const c = clockwise(poly); let k = 0; c.forEach((p, i) => { if (p[0] + p[1] < c[k][0] + c[k][1] - .01) k = i; }); return [...c.slice(k), ...c.slice(0, k)]; };
  const spread = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  /** Feet between two outlines at the worst corner, or between their outer limits if one has a corner more. */
  const apart = (a, b) => { const c = alike(cells([a]), cells([b])); return a.length === b.length ? (c < .75 ? Infinity : Math.max(...a.map((p, i) => spread(p, b[i])))) : c < .8 ? Infinity : Math.max(.1, spread(bounds(a), bounds(b))); };
  const sides = (poly) => poly.map((a, i) => { const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, len, n: [(b[1] - a[1]) / len, (a[0] - b[0]) / len] }; });
  const off = ({ a, n }, p) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1];
  const round = (v) => Math.round(v * 10) / 10;
  for (const o of out) {
    if (o.hand || o.years.length < 2) continue;
    const shape = Object.fromEntries(o.years.map((y) => [y, start(main(o.l[y]).poly)])), cost = (y) => o.years.reduce((s, q) => s + Math.min(apart(shape[y], shape[q]), 9), 0) + shape[y].length * .01;
    const best = o.years.reduce((a, y) => (cost(y) < cost(a) - .001 ? y : a)), model = shape[best];
    for (const y of o.years) {
      const b = o.l[y]; if (y === best || JSON.stringify(shape[y]) === JSON.stringify(model) || apart(shape[y], model) > DRAFTING) continue;
      // How far each wall moves: to the nearest wall of the model that runs the same way
      const from = sides(shape[y]).map((s) => ({ ...s, move: sides(model).filter((q) => q.n[0] * s.n[0] + q.n[1] * s.n[1] > .99).map((q) => (off(s, q.a) + off(s, q.b)) / 2).sort((u, v) => Math.abs(u) - Math.abs(v))[0] ?? 0 }));
      const m = main(b), next = b.parts.map((p) => (p === m ? model : clockwise(p.poly).map((c) => {
        const move = [0, 0]; // a wing goes along with the wall it stands against or lines up with
        for (const s of from) if (Math.abs(off(s, c)) < (p.porch ? 1 : .45) && Math.abs(move[0] * s.n[0] + move[1] * s.n[1]) < .01) { move[0] += s.n[0] * s.move; move[1] += s.n[1] * s.move; }
        return [round(c[0] + move[0]), round(c[1] + move[1])];
      })));
      if (next.some((poly, i) => { const was = area(clockwise(b.parts[i].poly)); return poly !== model && (area(poly) < was * .75 || area(poly) > was * 1.33); })) continue; // a wing squeezed or stretched
      // Leave it alone if it would run into a neighbor or part from one it touches
      const [x0, z0, x1, z1] = bounds([...next, ...b.parts.map((p) => p.poly)].flat()), before = cells(b.parts.map((p) => p.poly)), after = cells(next), rim = (set) => { const r = new Set(); for (const c of set) for (const d of [1, -1, 10000, -10000]) if (!set.has(c + d)) r.add(c + d); return r; };
      const clash = surveys[y].buildings.some((n) => {
        if (n === b) return false; const list = polys(n), box = bounds(list.flat()); if (box[0] > x1 + 2 || box[2] < x0 - 2 || box[1] > z1 + 2 || box[3] < z0 - 2) return false;
        const own = cells(list), touch = common(rim(before), own); return common(after, own) > common(before, own) + 1 || touch > 4 && common(rim(after), own) < touch * .7;
      });
      if (clash) continue;
      placed.set(b, next); next.forEach((poly, i) => { if (JSON.stringify(poly) !== JSON.stringify(clockwise(b.parts[i].poly))) o.note(y, b.parts[i], { poly }); });
    }
  }

  // The two comparison houses have a measured wall or a porch corner
  // to register against. Only the 3D plans change. Keep the same tolerance
  // as for automatic matches and leave the original tracing in the atlas.
  for (const o of out) {
    const b = o.l[1921], plan = looks[b?.id]?.stands?.align1921;
    if (!plan) continue;
    if (plan.length !== b.parts.length) throw new Error('Check the 1921 parts of ' + b.id);
    plan.forEach((poly, i) => {
      const p = b.parts[i];
      if (poly.length !== p.poly.length || poly.some((point, j) => spread(point, p.poly[j]) > DRAFTING))
        throw new Error('Check the 1921 alignment of ' + b.id);
      o.note(1921, p, { poly });
    });
  }

  // Photographs show a straight wall where the laser survey of today notched it.
  const strays = (a, b) => a.some(([x, z]) => distanceToEdge(b, x, z) > DRAFTING);
  for (const o of out) looks[o.l[NOW]?.id]?.align2026?.forEach((poly, i) => {
    const p = o.l[NOW].parts[i];
    if (strays(poly, p.poly) || strays(p.poly, poly)) throw new Error('Check the 2026 alignment of ' + o.l[NOW].id);
    o.note(NOW, p, { poly });
  });

  const list = out.filter((o) => o.years.length > 1 || o.l[NOW]).map(({ l, years, special, kind, faces, roof, paint, drawn }) => ({
    ids: Object.fromEntries([...years, ...(l[NOW] ? [NOW] : [])].map((y) => [y, l[y].id])), kind, ...(special && { special }), ...(faces && { faces }), ...(roof.shape && { roof }), ...paint, ...(Object.keys(drawn).length && { drawn }),
  })).sort((a, b) => { const [p, q] = [a, b].map((o) => Object.entries(o.ids)[0]); return p[0] - q[0] || (p[1] < q[1] ? -1 : p[1] > q[1] ? 1 : 0); });
  const about = 'Buildings that stand on more than one survey, matched by scripts/match-buildings.mjs from their outlines, walls and uses. The 3D town gives each of them one paint, roof and set of windows. Change the survey files or looks.json and run the script again to update this file. ids gives the building in each year. kind is the use it had in most surveys. special marks one that the model draws by hand in some year. faces is the side it faces where a map does not say. roof is measured on the roof of 2026. paint and trim are the colors of a frame house as a record or picture of today has them. drawn lists, by year and part, what the model takes from another year: a height (2026 stands for the measured house), the covering that decides the slope of a roof (laid), or an outline adjusted by at most 4 feet along either axis. The survey files keep what each map shows.';
  const text = `{\n "about": ${JSON.stringify(about)},\n "buildings": [\n${list.map((o) => '  ' + JSON.stringify(o)).join(',\n')}\n ]\n}\n`;
  // What settle() writes on a building must not hide something that a survey records under the same name
  const own = ['line', 'seed', 'since', 'mostly', 'form', 'front'], taken = Object.entries(surveys).flatMap(([y, s]) => s.buildings.flatMap((b) => [...own.filter((k) => k in b), ...b.parts.flatMap((p) => ['traced', 'laid'].filter((k) => k in p))].map((k) => `${y} ${b.id} ${k}`)));
  if (taken.length) throw new Error('js/continuity.js would overwrite: ' + taken.join(', '));
  const count = (f) => list.reduce((n, o) => n + Object.values(o.drawn || {}).filter((d) => Object.values(d).some(f)).length, 0);
  console.log(`${list.length} buildings on two or more surveys. Borrowed: ${count((d) => d.height_from)} heights, ${count((d) => d.laid)} roof slopes, ${count((d) => d.poly)} outlines, ${list.filter((o) => o.roof).length} measured roofs, ${list.filter((o) => o.paint).length} colors.`);
  if (process.argv.includes('--check')) { if (readFileSync(file, 'utf8') !== text) throw new Error('continuity.json is out of date: run scripts/match-buildings.mjs'); } else writeFileSync(file, text);
});
