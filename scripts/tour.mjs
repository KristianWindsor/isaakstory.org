// The guided tour of the 3D town, measured without a browser, so that stops can be
// reordered, added or dropped in a minute. See “Change the tour” in docs/eureka.md.
//
//   deno run --allow-read --allow-write --allow-env --allow-run scripts/tour.mjs [command] [options]
//
//   report               Every move between stops, both ways: how far and how much the camera
//                        turns, how much of the screen changes when the year does, and how long
//                        the camera shows no town on the way. Then the text that may need rewording.
//   order STOPS          Put the stops in this order: stop IDs, or present numbers such as 3 or
//                        8-20, separated by commas or spaces. Then choose the years and crossings,
//                        as below, and report. Every stop must be named, unless --drop is given.
//   years                Choose each stop's year among its photograph's years, for the fewest
//                        visible changes on leaving a stop.
//   crossings            Add a crossing to each move without one that shows no town for long,
//                        and drop crossings between stops that are no longer neighbors.
//   check                Fail if a stop, year or crossing is invalid or a move has no clear flight.
//
//   --write              Save tour.json. Without it nothing is changed.
//   --drop               Let order drop the stops it doesn't name.
//   --keep-years         Let order keep each stop's year.
//   --replace            Let crossings try new ones where crossings are set by hand too.
//   --since REF          The git version to compare the text with (default origin/main).
//   --tour FILE          Read and write another copy of tour.json.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { data, withScripts } from './town-scripts.mjs';

const SCREEN = { width: 1200, height: 800 };             // a desktop window
const ROOM = { left: 400, top: 50, width: 750, height: 550 }; // where the print goes in it
const CARD = .33;     // the tour's card covers the left third of the screen
const LOOK = 3000;    // feet: what is farther off barely changes on the screen
const SEEN = .006;    // a building shorter than this part of the screen is too small to notice
const FEW = 3;        // a frame shows town with this many buildings to notice,
const LANDMARK = .03; // or one this tall on the screen
const JUMP = .08;     // more than this much of the screen changing with the year is a visible jump
const DULL = .6;      // seconds without town that call for a crossing
const radians = Math.PI / 180;

const args = process.argv.slice(2), flag = (name) => args.includes(name);
const valued = ['--since', '--tour'], option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const words = args.filter((a, i) => !a.startsWith('--') && !(i && valued.includes(args[i - 1])));
const command = words[0] || 'report';
const REPO = fileURLToPath(new URL('..', import.meta.url));
const FILE = option('--tour') ? new URL(option('--tour'), `file://${process.cwd()}/`) : new URL('../website/eureka/data/tour.json', import.meta.url);
if (!['report', 'order', 'years', 'crossings', 'check'].includes(command)) {
  console.error(`Unknown command ${command}. Use report, order, years, crossings or check.`);
  process.exit(2);
}

// The scripts paint labels on canvases. Here nothing is drawn.
const canvas = () => {
  const painter = new Proxy({}, {
    get: (own, key) => own[key] ?? (key === 'measureText' ? (s) => ({ width: String(s).length * 10 })
      : /ImageData$/.test(key) ? (...size) => { const [w, h] = size.slice(-2); return { data: new Uint8ClampedArray(w * h * 4 || 4), width: w, height: h }; }
      : () => ({ addColorStop() {} })),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  return { width: 1, height: 1, getContext: () => painter };
};
Object.assign(globalThis, { document: { createElement: canvas, getElementById: () => null }, matchMedia: () => ({ matches: false }), innerWidth: SCREEN.width, innerHeight: SCREEN.height });

// ---- tour.json as text, so that a rewrite keeps its layout --------------------

function readTour() {
  const text = readFileSync(FILE, 'utf8'), tour = JSON.parse(text);
  const [head, rest] = text.split('  "stops": [\n');
  const cut = rest.lastIndexOf('\n  ]\n}'), blocks = rest.slice(0, cut).split(/(?<=\n {4}\}),\n(?= {4}\{)/);
  const block = new Map(blocks.map((b) => [JSON.parse(b).id, b]));
  if (block.size !== tour.stops.length) throw new Error(`Could not split ${FILE.pathname} into its stops.`);
  return { tour, head, block, tail: rest.slice(cut + '\n  ]\n}'.length) };
}

function writeTour({ head, block, tail }, stops, crossings) {
  const line = (c) => '    ' + JSON.stringify(c).replace(/^\{/, '{ ').replace(/\}$/, ' }').replace(/,"/g, ', "').replace(/":/g, '": ').replace(/,(?=[-\d])/g, ', ');
  const list = crossings.length ? `[\n${crossings.map(line).join(',\n')}\n  ]` : '[]';
  const start = head.replace(/ {2}"crossings": (\[\]|\[[\s\S]*?\n {2}\]),\n/, `  "crossings": ${list},\n`);
  const body = stops.map((s) => block.get(s.id).replace(/"year": \d{4}/, `"year": ${s.year}`)).join(',\n');
  const text = start + '  "stops": [\n' + body + '\n  ]\n}' + tail, saved = JSON.parse(text);
  if (JSON.stringify(saved.crossings) !== JSON.stringify(crossings) || saved.stops.length !== stops.length) throw new Error('tour.json would not come out as intended. Nothing saved.');
  writeFileSync(FILE, text);
}

/** The stops named on the command line: IDs, or present numbers and ranges of them. */
function chosen(stops, list) {
  const ids = list.flatMap((w) => w.split(',')).filter(Boolean).flatMap((w) => {
    const range = /^(\d+)-(\d+)$/.exec(w);
    if (range) return Array.from({ length: Math.max(0, range[2] - range[1] + 1) }, (_, k) => stops[+range[1] + k - 1]?.id ?? `${+range[1] + k}`);
    return [/^\d+$/.test(w) ? stops[+w - 1]?.id ?? w : w];
  });
  const unknown = ids.filter((id) => !stops.some((s) => s.id === id));
  if (unknown.length) throw new Error(`Unknown stop ${unknown.join(', ')}. The stops are ${stops.map((s, i) => `${i + 1} ${s.id}`).join(', ')}.`);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (twice.length) throw new Error(`Named twice: ${[...new Set(twice)].join(', ')}.`);
  const left = stops.filter((s) => !ids.includes(s.id)).map((s) => s.id);
  if (left.length && !flag('--drop')) throw new Error(`Not named: ${left.join(', ')}. Name them too, or add --drop to leave them out of the tour.`);
  return ids.map((id) => ({ ...stops.find((s) => s.id === id) }));
}

// ---- Measuring ----------------------------------------------------------------

await withScripts(async (load) => {
  const [{ Town }, { Terrain }, { Viewfinder }, { fitPrint }, THREE] = await Promise.all(['town.js', 'ground.js', 'viewfinder.js', 'lens.js', 'three.js'].map(load));
  const { views } = data('views'), skins = { color: null, relief: null, mean: [] }, terrain = new Terrain(data('terrain')), start = data('surveys').start;
  const place = { ...data('town'), looks: data('looks').buildings, continuity: data('continuity').buildings, scenes: data('scenes').scenes.map((s) => ({ ...s, years: views.find((v) => v.id === s.view).years })) };
  const view = (stop) => views.find((v) => v.id === stop.photo);
  const towns = new Map(), finders = new Map();
  const town = (year) => {
    if (!towns.has(year)) towns.set(year, new Town(data(year), place, terrain, skins));
    return towns.get(year);
  };
  /** A viewfinder that flies through one survey, with these crossings. */
  const finder = (year, crossings) => {
    const key = year + JSON.stringify(crossings);
    if (!finders.has(key)) {
      const t = town(year), f = new Viewfinder({ terrain, controls: { site: t.site, terrain, el: { clientWidth: SCREEN.width, clientHeight: SCREEN.height } }, crossings });
      f.town = t;
      finders.set(key, f);
    }
    return finders.get(key);
  };
  /** The lens of a photograph, with its print fitted into the room as the page fits it. */
  const lens = (f, v) => {
    f.rect = fitPrint(v, ROOM);
    return f.pose(v);
  };

  /** What rays across the screen beside the card hit from a camera pose: a building's index and distance, or nothing. */
  const ray = { origin: new THREE.Vector3(), direction: new THREE.Vector3() };
  function look(t, pose, across, down) {
    const hits = [], { width, height } = SCREEN;
    ray.origin.copy(pose.p);
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
      const u = CARD + (1 - CARD) * (i + .5) / across, v = (j + .5) / down;
      ray.direction.set((u - pose.cx) * width / height / pose.focal, -(v - pose.cy) / pose.focal, -1).normalize().applyQuaternion(pose.q);
      const hit = t.pick(ray);
      hits.push(hit && hit.t < LOOK ? hit : null);
    }
    return hits;
  }
  /** Two hits look alike if they strike at nearly the same distance a building of nearly the same height. */
  const alike = (p, q, a, b) => !p && !q || !!p && !!q && Math.abs(p.t - q.t) <= Math.max(2, p.t * .03)
    && Math.abs(a.survey.buildings[p.index].spot.top - b.survey.buildings[q.index].spot.top) < 3;

  /** Whether a camera shows a few buildings, or one big one, at a size anyone would notice beside the card. */
  const boxes = new Map();
  function shows(t, pose) {
    if (!boxes.has(t)) boxes.set(t, t.survey.buildings.map((b) => {
      const xs = b.parts.flatMap((p) => p.poly.map(([x]) => x)), zs = b.parts.flatMap((p) => p.poly.map(([, z]) => z));
      return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), b.spot.y, b.spot.y + b.spot.top];
    }));
    const back = pose.q.clone().invert(), w = new THREE.Vector3(), { width, height } = SCREEN;
    let count = 0;
    for (const [x0, x1, z0, z1, y0, y1] of boxes.get(t)) {
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, behind = false;
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
        w.set(x, y, z).sub(pose.p).applyQuaternion(back);
        if (w.z > -1) { behind = true; break; }
        const u = pose.cx + w.x / -w.z * pose.focal * height / width, v = pose.cy - w.y / -w.z * pose.focal;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      const tall = Math.min(v1, 1) - Math.max(v0, 0);
      if (!behind && u1 > CARD && u0 < 1 && v1 > 0 && v0 < 1 && tall >= SEEN && (++count >= FEW || tall >= LANDMARK)) return true;
    }
    return false;
  }

  /**
   * How much of the screen changes when the survey does, and which buildings change most. The camera stands
   * at the lens while the old frame, photograph and all, dissolves into the new town, so the town behind the
   * print counts too.
   */
  const changes = new Map();
  function change(v, from, to) {
    if (from === to) return { share: 0, most: [] };
    const key = `${v.id}:${from}:${to}`;
    if (changes.has(key)) return changes.get(key);
    const pose = lens(finder(to, []), v), a = look(town(from), pose, 40, 26), b = look(town(to), pose, 40, 26), count = new Map();
    let changed = 0;
    a.forEach((p, i) => {
      const q = b[i];
      if (alike(p, q, town(from), town(to))) return;
      changed++;
      for (const [hit, year] of [[p, from], [q, to]]) if (hit) {
        const id = town(year).survey.buildings[hit.index].id;
        count.set(id, (count.get(id) || 0) + 1);
      }
    });
    const name = (id) => { for (const y of [from, to]) { const b = town(y).survey.buildings.find((q) => q.id === id); if (b) return `${b.use || b.kind} (${id})`; } };
    const result = { share: a.length ? changed / a.length : 0, most: [...count].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([id]) => name(id)) };
    changes.set(key, result);
    return result;
  }

  /** The flight from one stop to the next through the destination's survey: whether it is clear, how long, and how long it shows no town. */
  function fly(a, b, crossings, samples = 24) {
    const f = finder(b.year, crossings), from = lens(f, view(a)), to = lens(f, view(b)); // the destination's print stays fitted, as on the page
    const move = f.flight(from, to, [view(b), view(a)]);
    if (!move) return null;
    move.to = to;
    let empty = 0;
    for (let i = 1; i < samples; i++) if (!shows(town(b.year), f.advance(move, move.seconds / samples))) empty++;
    return { seconds: move.seconds, dull: empty / samples * move.seconds, feet: from.p.distanceTo(to.p), turn: from.q.angleTo(to.q) / radians };
  }
  const there = (a, b, crossings) => ({ go: fly(a, b, crossings), back: fly(b, a, crossings) });
  const worst = ({ go, back }) => go && back ? Math.max(go.dull, back.dull) : Infinity;

  /** The cheapest years along the route: few visible changes, fewer year changes, and the old before the new. The town opens in the first stop's year. */
  function bestYears(stops) {
    const options = stops.map((s, i) => !i && view(s).years.includes(start) ? [start] : view(s).years);
    const step = (i, y, z) => y === z ? 0 : change(view(stops[i]), y, z).share + .5 * change(view(stops[i + 1]), z, y).share + .01 + (z < y ? .02 : 0);
    let costs = options[0].map((y) => ({ cost: 0, path: [y] }));
    for (let i = 1; i < stops.length; i++) {
      costs = options[i].map((z) => costs.map(({ cost, path }) => ({ cost: cost + step(i - 1, path.at(-1), z), path: [...path, z] })).sort((p, q) => p.cost - q.cost)[0]);
    }
    return costs.sort((p, q) => p.cost - q.cost)[0].path;
  }

  /** A direction to face halfway through a move that loses sight of town. Of the best, take the one that turns least. */
  function crossingFor(a, b, crossings) {
    const ids = [view(a).id, view(b).id], same = (c) => c.between.includes(ids[0]) && c.between.includes(ids[1]);
    const others = crossings.filter((c) => !same(c)), midpoint = crossings.find(same)?.midpoint;
    const gap = (x, y) => Math.abs(((x - y + 540) % 360) - 180);
    let best = null;
    for (const pitch of [-6, -12, -18]) for (let bearing = 0; bearing < 360; bearing += 15) {
      const c = { between: ids, bearing, pitch, ...(midpoint ? { midpoint } : {}) }, go = fly(a, b, [...others, c], 16), back = fly(b, a, [...others, c], 16);
      if (!go || !back) continue;
      const score = go.dull + back.dull, turn = gap(bearing, view(a).bearing) + gap(bearing, view(b).bearing);
      if (!best || score < best.score - .05 || Math.abs(score - best.score) <= .05 && turn < best.turn) best = { crossing: c, score, turn };
    }
    return best;
  }

  // ---- The commands -------------------------------------------------------------

  const file = readTour(), { tour } = file, notes = [];
  let stops = tour.stops.map((s) => ({ ...s })), crossings = tour.crossings.map((c) => ({ ...c }));
  if (command === 'order') {
    if (words.length < 2) { console.error('Name the stops in their new order, such as: order 1,2,5,3,4,6-20'); process.exitCode = 2; return; }
    try { stops = chosen(stops, words.slice(1)); }
    catch (error) { console.error(error.message); process.exitCode = 2; return; }
    for (const s of tour.stops.filter((s) => !stops.some((q) => q.id === s.id))) notes.push(`Dropped ${s.id}. Take its photograph ${s.photo} out of views.json too, or the check fails.`);
  }
  const missing = stops.filter((s) => !view(s)).map((s) => `Stop ${s.id} has no photograph ${s.photo}.`);
  if (missing.length) { console.error(missing.join('\n')); process.exitCode = 1; return; }

  const pair = (a, b) => (c) => c.between.includes(view(a).id) && c.between.includes(view(b).id);
  const neighbors = (c) => stops.some((s, i) => i && pair(stops[i - 1], s)(c));
  if (command === 'years' || command === 'order' && !flag('--keep-years')) {
    const years = bestYears(stops);
    stops.forEach((s, i) => { if (s.year !== years[i]) console.log(`${s.id}: ${s.year} → ${years[i]}`); s.year = years[i]; });
  }
  if (!view(stops[0]).years.includes(start)) notes.push(`The town opens in ${start}, which the first photograph doesn't show. Change start in surveys.json to ${stops[0].year}.`);
  if (command === 'order' || command === 'crossings') {
    for (const c of crossings.filter((c) => !neighbors(c))) console.log(`Dropped the crossing between ${c.between.join(' and ')}, no longer neighbors.`);
    crossings = crossings.filter(neighbors);
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [stops[i - 1], stops[i]], now = there(a, b, crossings), set = crossings.some(pair(a, b));
      if (set && !flag('--replace') || worst(now) <= DULL) continue;
      const best = crossingFor(a, b, crossings), was = now.go && now.back ? now.go.dull + now.back.dull : Infinity;
      if (!best || best.score > was - .3) {
        console.log(`No crossing helps between ${a.id} and ${b.id}. Try one with a midpoint by hand.`);
        continue;
      }
      crossings = [...crossings.filter((c) => !pair(a, b)(c)), best.crossing];
      console.log(`Crossing between ${best.crossing.between.join(' and ')}: bearing ${best.crossing.bearing}, pitch ${best.crossing.pitch}.`);
    }
  }
  if (command === 'check') {
    const problems = [];
    for (const s of stops) if (!view(s).years.includes(s.year)) problems.push(`Stop ${s.id} is in ${s.year}, which its photograph doesn't allow.`);
    if (stops[0].year !== start) problems.push(`The town opens in ${start}, but the first stop is in ${stops[0].year}. Change start in surveys.json.`);
    for (const c of crossings) if (!neighbors(c)) problems.push(`The crossing between ${c.between.join(' and ')} joins stops that aren't neighbors.`);
    for (let i = 1; i < stops.length; i++) {
      if (!fly(stops[i - 1], stops[i], crossings, 1)) problems.push(`No clear flight from ${stops[i - 1].id} to ${stops[i].id}.`);
      if (!fly(stops[i], stops[i - 1], crossings, 1)) problems.push(`No clear flight from ${stops[i].id} back to ${stops[i - 1].id}.`);
    }
    if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; return; }
    console.log(`Checked ${stops.length} tour stops, their years and ${crossings.length} crossings, and flew every move both ways.`);
    return;
  }
  if (flag('--write') && command !== 'report') writeTour(file, stops, crossings);

  // The report
  const pad = (s, n) => String(s).padEnd(n), left = (s, n) => String(s).padStart(n), pct = (x) => left(Math.round(x * 100) + '%', 4);
  console.log(`\n${pad('Move', 34)}${pad('Years', 12)}${left('Feet', 6)}${left('Turn', 6)}  ${pad('Next: change / no town', 24)}${pad('Back: change / no town', 24)}Crossing`);
  const warnings = [];
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]], { go, back } = there(a, b, crossings);
    const out = change(view(a), a.year, b.year), home = change(view(b), b.year, a.year), via = crossings.find(pair(a, b));
    const years = a.year === b.year ? String(a.year) : `${a.year}→${b.year}`, leg = (move, ch) => move ? `${pct(ch.share)} / ${move.dull.toFixed(1)} s` : 'no clear flight';
    console.log(`${pad(`${i}. ${a.id} → ${b.id}`, 34)}${pad(years, 12)}${left(go ? Math.round(go.feet) : '', 6)}${left(go ? Math.round(go.turn) + '°' : '', 6)}  ${pad(leg(go, out), 24)}${pad(leg(back, home), 24)}${via ? `${via.bearing}°, ${via.pitch}°${via.midpoint ? ' via ' + via.midpoint.join(', ') : ''}` : ''}`);
    if (!go || !back) warnings.push(`${a.id} ↔ ${b.id}: no clear flight ${go ? 'back' : 'there'}. Move a stop's place or give the crossing a midpoint.`);
    if (out.share > JUMP) warnings.push(`Leaving ${a.id} (${a.year} → ${b.year}), ${Math.round(out.share * 100)}% of the screen changes: ${out.most.join('; ')}.`);
    if (home.share > JUMP) warnings.push(`Going back from ${b.id} (${b.year} → ${a.year}), ${Math.round(home.share * 100)}% of the screen changes: ${home.most.join('; ')}.`);
    for (const [move, name] of [[go, `${a.id} → ${b.id}`], [back, `${b.id} → ${a.id}`]]) if (move && move.dull > DULL)
      warnings.push(`${name} shows no town for ${move.dull.toFixed(1)} s. ${via ? 'Its crossing doesn’t keep the town in view: change it, or run crossings --replace.' : 'Run the crossings command.'}`);
  }
  console.log(warnings.length ? '\nTo look at:\n' + warnings.map((w) => '- ' + w).join('\n') : '\nNo visible year jumps, and every move keeps the town in view.');
  if (notes.length) console.log('\n' + notes.join('\n'));

  // Text that refers to the stops around it or to its year, where those have changed since the text was written
  const since = option('--since', 'origin/main');
  let before = null;
  try { before = JSON.parse(execFileSync('git', ['show', `${since}:website/eureka/data/tour.json`], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).stops; }
  catch { console.log(`\n(Could not read tour.json at ${since}, so the text isn't compared.)`); }
  if (before) {
    const sentences = (t) => (t || '').split(/(?<=[.?!”])\s+(?=[A-Z“[])/).filter(Boolean);
    const recall = /\b(Remember|remember|We’ll|we’ll|again)\b/, dated = /\b1[89]\d\d\b|\bnow\b/, leads = /\b(Remember|remember|We’ll|we’ll|Let’s|again|same|back|still|now|next|Watch|Keep)\b/;
    const list = [];
    stops.forEach((s, i) => {
      const j = before.findIndex((q) => q.id === s.id), old = before[j], prev = stops[i - 1], next = stops[i + 1];
      if (!old) { list.push(`${i + 1}. ${s.id}\n   - new stop: check its text, and the button of the stop before it`); return; }
      const lines = [], shown = new Set(), say = (why, t) => { if (t && !shown.has(t)) { shown.add(t); lines.push(`${why}: “${t}”`); } };
      // Only what is still worded as it was at that version, so that rewording clears the list.
      const unchanged = (q, t) => { const o = before.find((x) => x.id === q.id); return !!o && [o.text, o.try, o.found, o.next].some((w) => (w || '').includes(t)); };
      const prevWas = before[j - 1]?.id, nextWas = before[j + 1]?.id, opening = sentences(s.text)[0];
      if (prev?.id !== prevWas && opening && unchanged(s, opening)) say(`opens after ${prev?.id || 'nothing'}, not ${prevWas || 'nothing'}`, opening);
      if (next?.id !== nextWas && unchanged(s, s.next)) say(`leads to ${next?.id || 'the end'}, not ${nextWas || 'the end'}: button`, s.next);
      if (next?.id !== nextWas) for (const t of sentences(s.found).slice(-1).filter((t) => leads.test(t) && unchanged(s, t))) say('and its answer ends', t);
      const earlier = stops.slice(0, i).map((q) => q.id).sort().join(), earlierWas = before.slice(0, j).map((q) => q.id).filter((id) => stops.some((q) => q.id === id)).sort().join();
      if (earlier !== earlierWas) for (const t of [s.text, s.try, s.found].flatMap(sentences).filter((t) => recall.test(t) && unchanged(s, t))) say('other stops come before it now', t);
      if (s.year !== old.year) {
        for (const t of [s.text, s.try, s.found].flatMap(sentences).filter((t) => dated.test(t) && unchanged(s, t))) say(`in ${s.year} now, not ${old.year}`, t);
        if (prev && dated.test(prev.next) && unchanged(prev, prev.next)) say(`in ${s.year} now, and the button of ${prev.id} reads`, prev.next);
      }
      if (!next && s.next !== 'Explore on your own') say('the last button should read “Explore on your own”, not', s.next);
      if (next && s.next === 'Explore on your own') lines.push('no longer the last stop: give its button a destination');
      if (lines.length) list.push(`${i + 1}. ${s.id}\n` + lines.map((l) => '   - ' + l).join('\n'));
    });
    console.log(list.length ? `\nText to check, compared with ${since}:\n` + list.join('\n') : `\nNo text refers to a neighbor or a year that has changed since ${since}.`);
  }
  if (!flag('--write') && command !== 'report') console.log('\nNothing saved. Add --write to save tour.json.');
});
