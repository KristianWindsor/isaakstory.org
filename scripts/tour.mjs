// The guided tour of the 3D town, measured without a browser, so that stops can be
// reordered, added or dropped in a few minutes. See “Change the tour” in docs/eureka.md.
//
//   deno run --allow-read --allow-write --allow-env --allow-run scripts/tour.mjs [command] [options]
//
//   report               Every move between stops, both ways: how far the camera travels and how
//                        much it pans in all, how fast it turns at most, how much of the screen
//                        changes when the year does, and how long it shows no town. Moves that are
//                        the same as in the --since version are marked approved. Then the text
//                        that may need rewording.
//   diff                 The same, with the --since version's figures beside every move that
//                        changed, and totals for both.
//   order STOPS          Put the stops in this order: stop IDs, or present numbers such as 3 or
//                        8-20, separated by commas or spaces. Then choose the years and crossings,
//                        as below, and report. Every stop must be named, unless --drop is given.
//   years                Choose years with the fewest visible changes on leaving a stop.
//                        Only a named lookBackFrom transition goes back in time.
//   crossings            Add a crossing to each move without one that shows no town for long, if
//                        one helps without panning or spinning more, and drop crossings between
//                        stops that are no longer neighbors.
//   check                Fail if a stop, year, look back or crossing is invalid,
//                        or a flight would fail scripts/check-crashes.mjs.
//
//   --write              Save tour.json, if it passes the check. Without it nothing is changed.
//   --drop               Let order drop the stops it doesn't name.
//   --keep-years         Let order keep each stop's year.
//   --replace            Let crossings try new ones where crossings are set by hand too. They keep
//                        that crossing's midpoint, rise, seconds and cruise.
//   --since REF          The approved version to compare with (default origin/main).
//   --all                List the notes on approved moves too.
//   --tour FILE          Read and write another copy of tour.json.
//
// An option's value may follow it after a space or an =. Any other option is refused.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { data, withScripts } from './town-scripts.mjs';
import { canonical, readArgs, tourAt, untouched, viewsAt } from './tour-moves.mjs';

const SCREEN = { width: 1200, height: 800 };                  // a desktop window
const ROOM = { left: 400, top: 50, width: 750, height: 550 }; // where the print goes in it
const CARD = .33;     // the tour's card covers the left third of the screen
const LOOK = 3000;    // feet: what is farther off barely changes on the screen
const SEEN = .006;    // a building shorter than this part of the screen is too small to notice
const FEW = 3;        // a frame shows town with this many buildings to notice,
const LANDMARK = .03; // or one this tall on the screen
const JUMP = .08;     // more than this much of the screen changing with the year is a visible jump
const DULL = .6;      // seconds without town that call for a crossing
const SPIN = 60;      // degrees a second: turning faster than this looks like a spin
const DETOUR = 90;    // degrees of panning beyond the turn from one lens to the next
const radians = Math.PI / 180;

let cli;
try { cli = readArgs(process.argv.slice(2), { flags: ['--write', '--drop', '--keep-years', '--replace', '--all'], valued: ['--since', '--tour'] }); }
catch (error) { console.error(error.message); process.exit(2); }
const { words, flag, option } = cli, command = words[0] || 'report';
const FILE = option('--tour') ? pathToFileURL(resolve(option('--tour'))) : new URL('../website/eureka/data/tour.json', import.meta.url);
if (!['report', 'diff', 'order', 'years', 'crossings', 'check'].includes(command)) {
  console.error(`Unknown command ${command}. Use report, diff, order, years, crossings or check.`);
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
  const text = readFileSync(FILE, 'utf8');
  return { tour: JSON.parse(text), text };
}

/**
 * Save the stops in this order with these years, and these crossings, keeping the file's layout: one crossing a
 * line, each stop a block as written. The new text must parse to exactly the intended tour, or nothing is saved.
 */
function writeTour({ tour, text }, stops, crossings) {
  const fail = () => new Error(`${FILE.pathname} would not come out as intended, so nothing is saved. The script needs its usual layout: "stops" last, each stop indented four spaces, one crossing a line.`);
  const open = '  "stops": [\n', close = '\n  ]\n}', at = text.indexOf(open), cut = text.lastIndexOf(close);
  if (at < 0 || cut < at) throw fail();
  const block = new Map();
  try { for (const b of text.slice(at + open.length, cut).split(/(?<=\n {4}\}),\n(?= {4}\{)/)) block.set(JSON.parse(b).id, b); }
  catch { throw fail(); }
  const line = (c) => '    ' + JSON.stringify(c).replace(/^\{/, '{ ').replace(/\}$/, ' }').replace(/,"/g, ', "').replace(/":/g, '": ').replace(/,(?=[-\d])/g, ', ');
  const list = crossings.length ? `[\n${crossings.map(line).join(',\n')}\n  ]` : '[]';
  const head = text.slice(0, at).replace(/ {2}"crossings"\s*:\s*(\[\]|\[[\s\S]*?\n {2}\]),\n/, `  "crossings": ${list},\n`);
  if (stops.some((s) => !block.has(s.id))) throw fail();
  const body = stops.map((s) => block.get(s.id).replace(/"year"\s*:\s*\d+/, `"year": ${s.year}`)).join(',\n');
  const result = head + open + body + close + text.slice(cut + close.length);
  let saved;
  try { saved = JSON.parse(result); } catch { throw fail(); }
  if (canonical(saved) !== canonical({ ...tour, stops, crossings })) throw fail();
  writeFileSync(FILE, result);
}

/** The stops named on the command line: IDs, or present numbers and ranges of them. */
function chosen(stops, list) {
  const ids = list.flatMap((w) => w.split(',')).filter(Boolean).flatMap((w) => {
    const range = /^(\d+)-(\d+)$/.exec(w);
    if (range && +range[2] < +range[1]) throw new Error(`${w} counts down. Write ranges from low to high, such as ${range[2]}-${range[1]}, and name stops one by one to reverse them.`);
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
  const [{ Town }, { Terrain }, { Viewfinder }, { fitPrint }, { datedScenes }, { Controls, startView }, THREE] = await Promise.all(['town.js', 'ground.js', 'viewfinder.js', 'lens.js', 'scenes.js', 'controls.js', 'three.js'].map(load));
  const { views } = data('views'), skins = { color: null, relief: null, mean: [] }, terrain = new Terrain(data('terrain')), start = data('surveys').start;
  const place = { ...data('town'), looks: data('looks').buildings, continuity: data('continuity').buildings, scenes: datedScenes(data('scenes').scenes, views) };
  // A stop measured with another version's camera carries it here. The rest use the photograph's camera now.
  const CAMERA = Symbol('camera'), view = (stop) => stop[CAMERA] ?? views.find((v) => v.id === stop.photo);
  /** A short name for a camera, the same for cameras with the same settings, for the caches. */
  const tags = new WeakMap(), settings = new Map(), tag = (v) => {
    if (!tags.has(v)) { const c = canonical(v); if (!settings.has(c)) settings.set(c, settings.size); tags.set(v, settings.get(c)); }
    return tags.get(v);
  };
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
  /** The lens of a photograph in the finder's survey, with its print fitted into the room as the page fits it. */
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
    const key = `${tag(v)}:${from}:${to}`;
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

  /**
   * The flight from one stop to the next through the destination's survey, as the page flies it: whether it is
   * clear, how far it travels and how fast at most, how much it pans in all and how fast it turns at most, and
   * how long it shows no town.
   */
  const facing = new THREE.Vector3(), bearingOf = (q) => { facing.set(0, 0, -1).applyQuaternion(q); return Math.atan2(facing.x, -facing.z) / radians; };
  const wrap = (d) => ((d % 360) + 540) % 360 - 180;
  const flights = new Map();
  function fly(a, b, crossings, samples = 48) {
    const key = `${a.id}:${a.year}:${tag(view(a))}>${b.id}:${b.year}:${tag(view(b))}:${samples}:${JSON.stringify(crossings.filter((c) => c.between.includes(a.photo) && c.between.includes(b.photo)))}`;
    if (flights.has(key)) return flights.get(key);
    const f = finder(b.year, crossings), from = lens(f, view(a)), to = lens(f, view(b)); // the destination's print stays fitted, as on the page
    const move = f.flight(from, to, [view(b), view(a)]);
    let result = null;
    if (move) {
      move.to = to;
      const dt = move.seconds / samples;
      let last = f.advance(move, 0), empty = 0, pan = 0, travel = 0, spin = 0, speed = 0;
      for (let i = 1; i <= samples; i++) {
        const pose = f.advance(move, dt), turned = pose.q.angleTo(last.q) / radians, moved = pose.p.distanceTo(last.p);
        pan += Math.abs(wrap(bearingOf(pose.q) - bearingOf(last.q)));
        spin = Math.max(spin, turned / dt);
        speed = Math.max(speed, moved / dt);
        travel += moved;
        if (i < samples && !shows(town(b.year), pose)) empty++;
        last = pose;
      }
      result = {
        seconds: move.seconds, dull: empty / samples * move.seconds, pan, spin, speed, travel,
        feet: from.p.distanceTo(to.p), turn: Math.abs(wrap(bearingOf(to.q) - bearingOf(from.q))),
      };
    }
    flights.set(key, result);
    return result;
  }
  const both = (a, b, crossings, samples) => ({ go: fly(a, b, crossings, samples), back: fly(b, a, crossings, samples) });

  // A look back belongs to one pair of neighboring stops. Moving either
  // one must not give another pair permission to run backward.
  function yearError(previous, stop, from = previous?.year, to = stop.year) {
    if (stop.lookBackFrom != null) {
      if (stop.lookBackFrom !== previous?.id) return `${stop.id} must follow ${stop.lookBackFrom}. Check its lookBackFrom field.`;
      if (to >= from) return `${stop.id} must return to an earlier year than ${previous.id}. Check its lookBackFrom field.`;
    } else if (to < from) {
      return `The tour goes back in time at ${stop.id}, from ${from} to ${to}.`;
    }
  }

  /** Keep the direction of each move and minimize visible changes and year changes. */
  function bestYears(stops) {
    const options = stops.map((s, i) => !i && view(s).years.includes(start) ? [start] : view(s).years);
    const step = (i, y, z) => y === z ? 0 : change(view(stops[i]), y, z).share + .5 * change(view(stops[i + 1]), z, y).share + .01;
    let costs = options[0].map((y) => ({ cost: 0, path: [y] }));
    let low = Math.min(...options[0]), cause = stops[0];
    for (let i = 1; i < stops.length; i++) {
      const stop = stops[i], previous = stops[i - 1];
      const next = options[i].map((z) => costs
        .filter(({ path }) => !yearError(previous, stop, path.at(-1), z))
        .map(({ cost, path }) => ({ cost: cost + step(i - 1, path.at(-1), z), path: [...path, z] }))
        .sort((p, q) => p.cost - q.cost)[0]).filter(Boolean);
      if (!next.length) {
        if (stop.lookBackFrom != null) throw new Error(yearError(previous, stop, costs[0].path.at(-1), options[i][0]));
        throw new Error(`The tour would go back in time: ${stop.id} shows only ${options[i].join(', ')}, but comes after ${cause.id}, which can't be earlier than ${low}. Move one of them.`);
      }
      costs = next;
      // After a look back, the earlier year is the new lower bound.
      const earliest = Math.min(...costs.map(({ path }) => path.at(-1)));
      if (earliest !== low) { low = earliest; cause = stop; }
    }
    return costs.sort((p, q) => p.cost - q.cost)[0].path;
  }

  /**
   * A direction to face halfway through a move that loses sight of town. It may pan only a little more and turn
   * only a little faster than the flight as it is. It keeps a midpoint, rise, seconds and cruise set by hand.
   */
  function crossingFor(a, b, crossings, base) {
    const ids = [view(a).id, view(b).id], same = (c) => c.between.includes(ids[0]) && c.between.includes(ids[1]);
    const others = crossings.filter((c) => !same(c)), { between, bearing: _, pitch: __, ...kept } = crossings.find(same) || {};
    // No more than a little extra panning, and no faster turning than a quarter above the flight as it is.
    const limit = { pan: Math.max(base.go?.pan ?? 0, base.back?.pan ?? 0) + 20, spin: Math.min(SPIN, 1.25 * Math.max(24, base.go?.spin ?? 0, base.back?.spin ?? 0)) };
    let best = null;
    for (const pitch of [-6, -12, -18]) for (let bearing = 0; bearing < 360; bearing += 15) {
      const c = { between: ids, bearing, pitch, ...kept }, go = fly(a, b, [...others, c]), back = fly(b, a, [...others, c]);
      if (!go || !back || Math.max(go.pan, back.pan) > limit.pan || Math.max(go.spin, back.spin) > limit.spin) continue;
      const score = go.dull + back.dull, pan = go.pan + back.pan;
      if (!best || score < best.score - .05 || Math.abs(score - best.score) <= .05 && pan < best.pan) best = { crossing: c, score, pan };
    }
    return best;
  }

  /** What would keep this tour from working on the site. */
  function problems(stops, crossings) {
    const list = [], neighbor = (c) => stops.some((s, i) => i && [s.photo, stops[i - 1].photo].every((id) => c.between.includes(id)));
    stops.forEach((s, i) => {
      if (!view(s).years.includes(s.year)) list.push(`Stop ${s.id} is in ${s.year}, which its photograph doesn't show.`);
      const error = yearError(stops[i - 1], s);
      if (error) list.push(error);
    });
    if (stops[0].year !== start) list.push(`The town opens in ${start}, but the first stop is in ${stops[0].year}. Change start in surveys.json.`);
    for (const c of crossings) if (!neighbor(c)) list.push(`The crossing between ${c.between.join(' and ')} joins stops that aren't neighbors.`);
    for (let i = 1; i < stops.length; i++) for (const [a, b] of [[stops[i - 1], stops[i]], [stops[i], stops[i - 1]]]) list.push(...flown(a, b, crossings));
    list.push(...opening(stops[0], crossings));
    return list;
  }

  /** What scripts/check-crashes.mjs tests of a flight: that it leaves without a jump, keeps its crossing's timing, height, midpoint and direction, and lands on the lens. */
  function flown(a, b, crossings) {
    const f = finder(b.year, crossings);
    f.rect = ROOM;
    const start = f.pose(view(a)), end = f.pose(view(b)), move = f.flight(start, end, [view(b), view(a)]), name = `${a.id} to ${b.id}`, list = [];
    if (!move) return [`No clear flight from ${name}. The camera would dissolve there instead of flying.`];
    move.to = end;
    const departure = f.advance(move, 0);
    if (departure.p.distanceTo(start.p) >= .001 || departure.q.angleTo(start.q) >= .00001) list.push(`The camera jumps as it leaves for ${name}.`);
    const middle = f.advance(move, move.seconds / 2), c = crossings.find((x) => x.between.includes(a.photo) && x.between.includes(b.photo));
    if (c) {
      if (c.seconds && move.seconds !== c.seconds) list.push(`From ${name} the flight takes ${move.seconds.toFixed(1)} s, not the crossing's ${c.seconds}.`);
      if (c.rise != null && Math.abs(middle.p.y - (start.p.y + end.p.y) / 2 - c.rise) >= .001) list.push(`From ${name} the flight can't keep the crossing's rise of ${c.rise}: it has to climb higher to clear the town. Raise the rise or move the midpoint.`);
      if (c.midpoint && Math.hypot(middle.p.x - c.midpoint[0], middle.p.z - c.midpoint[1]) >= .001) list.push(`From ${name} the flight misses the crossing's midpoint.`);
      const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(middle.q), target = new THREE.Vector3().setFromSphericalCoords(1, (90 - c.pitch) * radians, (180 - c.bearing) * radians);
      if (direction.angleTo(target) >= .00001) list.push(`From ${name} the camera doesn't face the crossing's direction halfway.`);
    }
    const landed = f.advance(move, move.seconds / 2);
    if (landed.p.distanceTo(end.p) >= .001 || landed.q.angleTo(end.q) >= .00001) list.push(`From ${name} the camera misses the lens.`);
    return list;
  }

  /** The first click flies from the town's opening view down to the first photograph, on a phone and on a computer. */
  function opening(first, crossings) {
    const f = finder(first.year, crossings), list = [], { innerWidth: w0, innerHeight: h0 } = globalThis;
    f.rect = ROOM;
    const end = f.pose(view(first));
    for (const [width, height] of [[390, 844], [1200, 800]]) {
      Object.assign(globalThis, { innerWidth: width, innerHeight: height });
      const { p, yaw, look } = Controls.prototype.orbit.call(f.controls, startView(first.year));
      const from = { p: new THREE.Vector3(...p), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(look, yaw, 0, 'YXZ')) };
      if (!f.flight(from, end, [view(first), null]) || from.p.distanceTo(end.p) >= 360 || from.q.angleTo(end.q) >= .5)
        list.push(`The opening view of ${first.year} is too far from ${first.id} at ${width}×${height}. The town opens looking at the first stop: see startView in controls.js.`);
    }
    Object.assign(globalThis, { innerWidth: w0, innerHeight: h0 });
    return list;
  }

  // ---- The commands -------------------------------------------------------------

  const file = readTour(), { tour } = file, notes = [], since = option('--since', 'origin/main');
  let stops = tour.stops.map((s) => ({ ...s })), crossings = tour.crossings.map((c) => ({ ...c }));
  if (command === 'order') {
    if (words.length < 2) { console.error('Name the stops in their new order, such as: order 1-4,6-7,5,8-26'); process.exitCode = 2; return; }
    try { stops = chosen(stops, words.slice(1)); }
    catch (error) { console.error(error.message); process.exitCode = 2; return; }
    for (const s of tour.stops.filter((s) => !stops.some((q) => q.id === s.id))) notes.push(`Dropped ${s.id}. Take its photograph ${s.photo} out of views.json too, or the check fails.`);
  }
  const missing = stops.filter((s) => !view(s)).map((s) => `Stop ${s.id} has no photograph ${s.photo}.`);
  if (missing.length) { console.error(missing.join('\n')); process.exitCode = 1; return; }

  const pair = (a, b) => (c) => c.between.includes(a.photo) && c.between.includes(b.photo);
  if (command === 'years' || command === 'order' && !flag('--keep-years')) {
    try {
      const years = bestYears(stops);
      stops.forEach((s, i) => { if (s.year !== years[i]) console.log(`${s.id}: ${s.year} → ${years[i]}`); s.year = years[i]; });
    } catch (error) { console.error(error.message); process.exitCode = 1; return; }
  }
  if (command === 'order' || command === 'crossings') {
    const neighbor = (c) => stops.some((s, i) => i && pair(stops[i - 1], s)(c));
    for (const c of crossings.filter((c) => !neighbor(c))) console.log(`Dropped the crossing between ${c.between.join(' and ')}, no longer neighbors.`);
    crossings = crossings.filter(neighbor);
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [stops[i - 1], stops[i]], set = crossings.some(pair(a, b));
      if (set && !flag('--replace')) continue;
      const now = both(a, b, crossings), dull = now.go && now.back ? Math.max(now.go.dull, now.back.dull) : Infinity;
      if (dull <= DULL) continue;
      const base = set ? now : both(a, b, crossings.filter((c) => !pair(a, b)(c))), best = crossingFor(a, b, crossings, base);
      const was = now.go && now.back ? now.go.dull + now.back.dull : Infinity;
      if (!best || best.score > Math.min(was - .5, was * .6)) {
        console.log(`No crossing keeps the town in view between ${a.id} and ${b.id} without more panning. Try one with a midpoint by hand.`);
        continue;
      }
      crossings = [...crossings.filter((c) => !pair(a, b)(c)), best.crossing];
      console.log(`Crossing between ${best.crossing.between.join(' and ')}: bearing ${best.crossing.bearing}, pitch ${best.crossing.pitch}.`);
    }
  }
  const found = problems(stops, crossings);
  if (command === 'check') {
    if (found.length) { console.error(found.join('\n')); process.exitCode = 1; return; }
    console.log(`Checked ${stops.length} tour stops, their years and ${crossings.length} crossings, and flew every move both ways.`);
    return;
  }
  // Only now ask git for the approved version: the check must not need permission to run programs.
  const before = tourAt(since), then = viewsAt(since), lenses = [views, then];
  if (flag('--write') && command !== 'report' && command !== 'diff') {
    if (found.length) { console.error('Not saved, because the tour would not work:\n' + found.map((p) => '- ' + p).join('\n')); process.exitCode = 1; }
    else try { writeTour(file, stops, crossings); } catch (error) { console.error(error.message); process.exitCode = 1; }
  }

  // ---- The report ---------------------------------------------------------------

  const proposed = { stops, crossings }, pad = (s, n) => String(s).padEnd(n), left = (s, n) => String(s).padStart(n), pct = (x) => Math.round(x * 100) + '%';
  const measure = (t) => t.stops.slice(1).map((b, k) => {
    const a = t.stops[k], legs = both(a, b, t.crossings);
    return { a, b, legs, out: change(view(a), a.year, b.year), home: change(view(b), b.year, a.year), via: t.crossings.find(pair(a, b)) };
  });
  // The approved tour is flown with its own cameras, in the town and with the flight code as they are now.
  const camera = (s) => then?.find((v) => v.id === s.photo) ?? views.find((v) => v.id === s.photo);
  const moves = measure(proposed), old = command === 'diff' && before ? measure({ ...before, stops: before.stops.filter(camera).map((s) => ({ ...s, [CAMERA]: camera(s) })) }) : null;
  const leg = (m, ch) => m ? `${left(Math.round(m.pan) + '°', 5)} ${left(Math.round(m.spin), 4)}°/s ${left(pct(ch.share), 4)} ${left(m.dull.toFixed(1), 4)} s` : 'no clear flight';
  console.log(`\n${pad('', 4)}${pad('Move', 34)}${pad('Years', 11)}${left('Feet', 6)}${left('Turn', 6)}   ${pad('Next: pan, turning, change, no town', 37)}${pad('Back', 30)}Crossing`);
  const warnings = [], approved = [];
  moves.forEach(({ a, b, legs: { go, back }, out, home, via }, k) => {
    const same = untouched(proposed, before, k, lenses), years = a.year === b.year ? String(a.year) : `${a.year}→${b.year}`;
    const crossing = via ? `${via.bearing}°, ${via.pitch}°${via.midpoint ? ' via ' + via.midpoint.join(', ') : ''}${via.rise != null ? ` up ${via.rise}` : ''}${via.seconds ? ` ${via.seconds} s` : ''}${via.cruise ? ' cruise' : ''}` : '';
    console.log(`${pad(same ? '  ✓' : '  •', 4)}${pad(`${k + 1}. ${a.id} → ${b.id}`, 34)}${pad(years, 11)}${left(go ? Math.round(go.feet) : '', 6)}${left(go ? Math.round(go.turn) + '°' : '', 6)}   ${pad(leg(go, out), 37)}${pad(leg(back, home), 30)}${crossing}`);
    if (old && !same) {
      const was = old.find((o) => o.a.id === a.id && o.b.id === b.id || o.a.id === b.id && o.b.id === a.id);
      const flip = was && was.a.id === b.id, wgo = was && (flip ? was.legs.back : was.legs.go), wback = was && (flip ? was.legs.go : was.legs.back);
      const wy = was && (flip ? [was.b.year, was.a.year] : [was.a.year, was.b.year]);
      console.log(`${pad('', 8)}${pad(was ? `was (${wy[0] === wy[1] ? wy[0] : `${wy[0]}→${wy[1]}`})` : 'new move', 51)}${was ? pad(leg(wgo, flip ? was.home : was.out), 37) + leg(wback, flip ? was.out : was.home) : ''}`);
    }
    const list = same ? approved : warnings, note = (text) => list.push(text);
    for (const [m, ch, name, y0, y1] of [[go, out, `${a.id} → ${b.id}`, a.year, b.year], [back, home, `${b.id} → ${a.id}`, b.year, a.year]]) {
      if (!m) { note(`${name}: no clear flight, so the camera dissolves. Move a stop's place or give the crossing a midpoint.`); continue; }
      if (ch.share > JUMP) note(`${name}: ${pct(ch.share)} of the screen changes as the town goes from ${y0} to ${y1}: ${ch.most.join('; ')}.`);
      if (m.spin > SPIN) note(`${name}: turns at up to ${Math.round(m.spin)}° a second.`);
      if (m.pan > m.turn + DETOUR) note(`${name}: pans ${Math.round(m.pan)}° in all to turn ${Math.round(m.turn)}°.`);
      if (m.dull > DULL) note(`${name}: shows no town for ${m.dull.toFixed(1)} s. ${via ? 'Change its crossing, or run crossings --replace.' : 'Run the crossings command.'}`);
    }
  });
  console.log(warnings.length ? '\nTo look at:\n' + warnings.map((w) => '- ' + w).join('\n') : '\nNothing to look at in the moves that changed.');
  if (approved.length) console.log(`\n${approved.length} more on moves unchanged since ${since} (✓), seen and approved there.${flag('--all') ? '\n' + approved.map((w) => '- ' + w).join('\n') : ' Add --all to list them.'}`);
  if (old) {
    const total = (list) => list.reduce((t, { legs: { go, back }, out, home }) => ({
      pan: t.pan + (go?.pan || 0) + (back?.pan || 0), travel: t.travel + (go?.travel || 0), dull: t.dull + (go?.dull || 0) + (back?.dull || 0),
      seconds: t.seconds + (go?.seconds || 0), jumps: t.jumps + (out.share > JUMP) + (home.share > JUMP),
      spin: Math.max(t.spin, go?.spin || 0, back?.spin || 0), speed: Math.max(t.speed, go?.speed || 0, back?.speed || 0),
    }), { pan: 0, travel: 0, dull: 0, seconds: 0, jumps: 0, spin: 0, speed: 0 });
    const [n, o] = [total(moves), total(old)], kept = moves.filter((m, k) => untouched(proposed, before, k, lenses)).length;
    console.log(`\nCompared with ${since}: ${kept} of ${moves.length} moves unchanged.`);
    console.log(`  flying time ${o.seconds.toFixed(0)} → ${n.seconds.toFixed(0)} s, travel ${(o.travel / 5280).toFixed(1)} → ${(n.travel / 5280).toFixed(1)} miles, panning both ways ${Math.round(o.pan)}° → ${Math.round(n.pan)}°, no town ${o.dull.toFixed(1)} → ${n.dull.toFixed(1)} s, visible year jumps ${o.jumps} → ${n.jumps}`);
    console.log(`  fastest turn ${Math.round(o.spin)} → ${Math.round(n.spin)}°/s, fastest flight ${Math.round(o.speed)} → ${Math.round(n.speed)} ft/s`);
  }
  if (found.length) console.log('\nThe tour would not work on the site:\n' + found.map((p) => '- ' + p).join('\n'));
  if (notes.length) console.log('\n' + notes.join('\n'));

  // Text that refers to the stops around it or to its year, where those have changed since the text was written
  if (!before) console.log(`\n(Could not read tour.json at ${since}, so nothing is compared.)`);
  else {
    const sentences = (t) => (t || '').split(/(?<=[.?!”])\s+(?=[A-Z“[])/).filter(Boolean);
    const recall = /\b(Remember|remember|We’ll|we’ll|again)\b/, dated = /\b1[89]\d\d\b|\bnow\b/, leads = /\b(Remember|remember|We’ll|we’ll|Let’s|again|same|back|still|now|next|Watch|Keep)\b/;
    const list = [], was = before.stops;
    stops.forEach((s, i) => {
      const j = was.findIndex((q) => q.id === s.id), old = was[j], prev = stops[i - 1], next = stops[i + 1];
      if (!old) { list.push(`${i + 1}. ${s.id}\n   - new stop: check its text, and the button of the stop before it`); return; }
      const lines = [], shown = new Set(), say = (why, t) => { if (t && !shown.has(t)) { shown.add(t); lines.push(`${why}: “${t}”`); } };
      // Only what is still worded as it was at that version, so that rewording clears the list.
      const unchanged = (q, t) => { const o = was.find((x) => x.id === q.id); return !!o && [o.text, o.try, o.found, o.next].some((w) => (w || '').includes(t)); };
      const prevWas = was[j - 1]?.id, nextWas = was[j + 1]?.id, opening = sentences(s.text)[0];
      if (prev?.id !== prevWas && opening && unchanged(s, opening)) say(`opens after ${prev?.id || 'nothing'}, not ${prevWas || 'nothing'}`, opening);
      if (next?.id !== nextWas && unchanged(s, s.next)) say(`leads to ${next?.id || 'the end'}, not ${nextWas || 'the end'}: button`, s.next);
      if (next?.id !== nextWas) for (const t of sentences(s.found).slice(-1).filter((t) => leads.test(t) && unchanged(s, t))) say('and its answer ends', t);
      const earlier = stops.slice(0, i).map((q) => q.id).sort().join(), earlierWas = was.slice(0, j).map((q) => q.id).filter((id) => stops.some((q) => q.id === id)).sort().join();
      if (earlier !== earlierWas) for (const t of [s.text, s.try, s.found].flatMap(sentences).filter((t) => recall.test(t) && unchanged(s, t))) say('other stops come before it now', t);
      if (s.year !== old.year) {
        for (const t of [s.text, s.try, s.found].flatMap(sentences).filter((t) => dated.test(t) && unchanged(s, t))) say(`in ${s.year} now, not ${old.year}`, t);
        if (prev && dated.test(prev.next) && unchanged(prev, prev.next)) say(`in ${s.year} now, and the button of ${prev.id} reads`, prev.next);
      }
      if (!next && s.next !== 'Back to the first stop') say('the last button should read “Back to the first stop”, not', s.next);
      if (next && s.next === 'Back to the first stop') lines.push('no longer the last stop: give its button a destination');
      if (lines.length) list.push(`${i + 1}. ${s.id}\n` + lines.map((l) => '   - ' + l).join('\n'));
    });
    console.log(list.length ? `\nText to check, compared with ${since}:\n` + list.join('\n') : `\nNo text refers to a neighbor or a year that has changed since ${since}.`);
  }
  if (!flag('--write') && !['report', 'diff'].includes(command)) console.log('\nNothing saved. Add --write to save tour.json.');
});
