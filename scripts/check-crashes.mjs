// Knocks over everything in every town, then puts it back. Runs without a browser: the
// towns are real, but nothing is drawn, and a stand-in takes whatever is painted on a canvas.
import process from 'node:process';
import { data, withScripts } from './town-scripts.mjs';

const canvas = () => {
  const painter = new Proxy({}, {
    get: (own, key) => own[key] ?? (key === 'measureText' ? (s) => ({ width: String(s).length * 10 })
      : /ImageData$/.test(key) ? (...size) => { const [w, h] = size.slice(-2); return { data: new Uint8ClampedArray(w * h * 4 || 4), width: w, height: h }; }
      : () => ({ addColorStop() {} })),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  return { width: 1, height: 1, getContext: () => painter };
};
Object.assign(globalThis, { document: { createElement: canvas, getElementById: () => null }, matchMedia: () => ({ matches: false }) });

function check(pass, message) {
  if (!pass) throw new Error(message);
}

await withScripts(async (load) => {
  const [{ Town }, { Life }, { Terrain }, { Crash }, { TownPhysics, landscape }, { massOf }, { addPhotographers }, { inside }, { Vector3 }] = await Promise.all(
    ['town.js', 'life.js', 'ground.js', 'crash.js', 'town-physics.js', 'things.js', 'photographs.js', 'kit.js', 'three.js'].map(load));
  const [{ Life: ModernLife }, { Streets }, { ModernBuilder }, { ModernSigns }, { works }, { MATTER }] = await Promise.all(
    ['life', 'streets', 'buildings', 'signs', 'works', 'looks'].map((name) => load(`modern/${name}.js`)));
  const { cemetery, couple, david, family, pole, richards, rose, stump, walter, SOUTH, X, Z } = await load('cemetery-plan.js');
  const { evergreens } = await load('cemetery.js');
  const { obstacles, rides, roadAt } = await load('traffic.js');
  const skins = { color: null, relief: null, mean: [] }, { views } = data('views');
  const { datedScenes } = await load('scenes.js');
  const place = { ...data('town'), looks: data('looks').buildings, continuity: data('continuity').buildings, scenes: datedScenes(data('scenes').scenes, views) };

  function open(year) {
    const survey = data(year), terrain = new Terrain(data('terrain'));
    if (year !== 2026) {
      const photos = views.filter((v) => v.years.includes(year)), town = new Town(survey, place, terrain, skins), life = new Life(survey, place, terrain, town, skins, { density: 1, photos });
      addPhotographers(life, photos);
      return { survey, town, life };
    }
    const streets = terrain.own = new Streets(survey, data('terrain').far), modern = { ...place, streets: [], alleys: [], scenes: [] };
    // Town catches drawing errors to keep the map usable. Fail the test even
    // if a drawing managed to add a few vertices before throwing.
    const failures = [];
    class CheckedBuilder extends ModernBuilder {
      constructor(...rest) { super(...rest); this.hard = () => 1; }
      raise(b, shared) {
        try { super.raise(b, shared); }
        catch (error) { failures.push(b.id + ' ' + error); }
      }
    }
    const trades = { Builder: CheckedBuilder, works: (m, y, ground, site, looks, signs) => works(m, y, ground, signs, streets), Signs: ModernSigns, skins, matter: MATTER };
    const town = new Town(survey, modern, terrain, skins, trades), ground = { textures: [{ image: { data: new Uint8Array(4).fill(255), width: 1, height: 1 } }] };
    check(!failures.length, failures.join('\n'));
    return { survey, town, life: new ModernLife({ streets, ground, small: false }, survey, modern, terrain, town, skins, { density: .15 }) };
  }

  /** Follow the southbound lane from the church, the jog to the west and
   * every drive at Zion. Test the open gateway as well as the two posts. */
  function checkCemetery(life, year, box) {
    const plan = cemetery(year), outside = life.town.things.filter(t => t.z > 4200);
    if (year === 1893) {
      check(!plan && !outside.length, 'Zion appears before Harr gave the land');
      return;
    }
    const modern = year === 2026, gate = outside.find(t => t.feet);
    check(outside.length && !!gate === modern, `Wrong cemetery or gateway in ${year}`);
    const ride = modern && rides(life).find(r => r.actor === life.churchCar);
    check(!modern || ride?.car, 'No car to drive from Zion Lutheran Church');
    const roads = modern ? life.streets.list.map(s => ({ ...s, lines: [s.line] })) : place.streets.filter(s => s.since <= year);
    roads.push(...plan.roads);
    // Leave moving traffic out. Keep the parked cars, walls, trees and other fixtures.
    const fixed = { site: life.site, fixtures: life.fixtures, actors: modern ? life.fleet.parked.filter(q => q !== life.churchCar) : [] };
    const car = modern ? ride.car : year >= 1913;
    const lines = [modern ? [[-740, 176], [-740, 1244], [-899, 1244], [-900, 1648], [-905.5, 2600]]
      : [[-732, 120], [-732, 1254], [-895, 1254]], ...plan.roads.flatMap(s => s.lines)];
    for (const line of lines) for (let j = 1; j < line.length; j++) {
      const [a, b] = line[j - 1], dx = line[j][0] - a, dz = line[j][1] - b, steps = Math.ceil(Math.hypot(dx, dz) / 3);
      for (let i = 1; i <= steps; i++) {
        const x = a + dx * i / steps, z = b + dz * i / steps;
        if (z > Z + 400) break; // 10th continues past the south entrance, beyond the playable area.
        const yaw = Math.atan2(-dx, -dz);
        const clear = obstacles(fixed, { x: x - dx / steps, z: z - dz / steps, yaw, car, lift: 0 }, box);
        check(roadAt(roads, x, z) && clear(x, z, yaw), `Road to Zion missing or blocked at ${x}, ${z} in ${year}`);
      }
    }
    if (!modern) {
      const [west, north, width, depth] = plan.lawn;
      check(width * depth === 43560, 'The early cemetery should cover one acre');
      for (const [x, z] of [family, david, walter, rose, richards, couple]) {
        check(x > west && x < west + width && z > north && z < north + depth, `The family area falls outside the acre in ${year}`);
      }
      return;
    }
    for (const { x, z } of gate.feet) {
      const clear = obstacles(fixed, { x: x + 12, z, yaw: Math.PI / 2, car, lift: 0 }, box);
      check(!clear(x + 5, z, Math.PI / 2), 'Missing gatepost');
    }
    check(life.h(X - 275, Z) > life.h(X - 145, Z), 'Zion has lost its rise to the west');
    const fixture = ([x, z]) => outside.find(t => t.x === x && t.z === z);
    check(fixture(stump)?.tall < 1 && fixture(pole)?.tall > 15, 'Missing stump or pole in Block 2');
    check(evergreens().filter(t => t[4] === 'pine').length >= 5, 'Missing pines along the west fence');
    const central = life.trees.spots.filter(t => Math.hypot(t.x - (X - 205), t.z - (Z + 215)) < 20);
    check(central.length === 2 && central.every(t => t.tall >= 35), 'Missing the two tall spruces by the family plot');
    check(fixture([X - 85, Z + 210])?.tall > 8, 'Missing the white shed');
    const monument = fixture([X - 223, Z + 252]);
    check(monument?.width >= 3 && monument.tall >= 3.5, 'The main Isaak monument moved or shrank');
    // The individual rows are illustrative, but the family plot shouldn't
    // clear out a whole section of the cemetery.
    const around = outside.filter(t => t.x > X - 238 && t.x < X - 150 && t.z > Z + 183 && t.z < Z + 300 && t.tall > 1 && t.tall < 9);
    check(around.length >= 45, 'Too few markers around the family plot');
    const directory = fixture([X - 66, Z - 13]);
    for (const item of [gate, directory, ...[family, rose, richards, walter].map(fixture)]) {
      check(item, 'Missing gateway, directory or family stone');
      const { start, count, mesh } = item.range;
      check(Array.from({ length: count }, (_, i) => mesh.geometry.attributes.meta.getX(start + i)).includes(16), 'Missing lettering at Zion');
    }
    const { position, meta } = gate.range.mesh.geometry.attributes;
    for (let i = directory.range.start; i < directory.range.start + directory.range.count; i++) {
      check(Math.abs(position.getZ(i) - directory.z) < .5, 'Directory case crosses the face of its sheets');
    }
    for (const [x, z] of [david, couple]) {
      let found = false;
      for (let i = 0; i < position.count; i++) {
        if (meta.getX(i) === 16 && Math.abs(position.getX(i) - x) < 1 && Math.abs(position.getZ(i) - z) < 2.1) found = true;
      }
      check(found, 'Missing inscribed flat marker');
    }
  }

  /** Everything that a crash may change. */
  function record(...roots) {
    const all = [];
    for (const root of roots) root.traverse((o) => {
      const g = o.geometry;
      if (g) all.push([o.visible, o.count, ...o.position, g.index?.array.slice(), o.isInstancedMesh ? o.instanceMatrix.array.slice(0, o.count * 16) : g.attributes.position.array.slice(), o.instanceColor?.array.slice(0, o.count * 3)]);
    });
    return all;
  }
  const same = (a, b) => a === b || (a?.length >= 0 && a.length === b?.length && a.every((v, i) => same(v, b[i])));

  /** How far the lowest point of a drawing is from the underside of its body. */
  function gap({ children, base, body }) {
    let low = Infinity;
    const v = new Vector3(), m = children[0].matrix.clone();
    for (const mesh of children) if (mesh !== base) for (let i = 0; i < (mesh.count ?? 1); i++) {
      if (mesh.isInstancedMesh) mesh.getMatrixAt(i, m); else m.identity();
      for (const k of mesh.geometry.index.array) low = Math.min(low, v.fromBufferAttribute(mesh.geometry.attributes.position, k).applyMatrix4(m).y);
    }
    return Math.abs(low - Math.min(...body.plan.boxes.map((b) => b.y - b.h / 2 - body.plan.y)));
  }

  // Compare the actual vertices in the two towns. Heights are relative to
  // local grade since the older ground is smoothed and the modern lots raised.
  const { mapSite } = await load('atlas.js');
  const houses = new Map();
  function checkHouses(survey, town) {
    if (![1921, 2026].includes(survey.year)) return;
    if (survey.year === 1921) {
      const atlas = mapSite(survey);
      const atDavid = (site, z) => survey.buildings[site.at(-320, z, true)?.index]?.id === 'pfeffer-501';
      check(atDavid(atlas, 307) && !atDavid(atlas, 343), 'The atlas should pick the original survey outline');
      check(!atDavid(town.site, 307) && atDavid(town.site, 343), 'Walking should use the aligned walls');
    } else {
      const atBank = (site) => survey.buildings[site.at(256, 51)?.index]?.id === 'market-229';
      check(atBank(town.site) && !atBank(mapSite(survey)), 'Walking should stop at the straight wall of the bank, and the map should keep the laser outline');
    }
    for (const id of ['main-401-b', 'pfeffer-501']) {
      const i = survey.buildings.findIndex(b => survey.year === 1921 ? b.id === id : b.match_1921?.[0][0] === id);
      check(i >= 0, `Missing comparison house ${id} in ${survey.year}`);
      const b = survey.buildings[i], { start, count, mesh } = town.ranges[i];
      const { position, meta } = mesh.geometry.attributes;
      const ref = place.looks[id].stands;
      check(b.spot.view === ref.view && ref.view, `Missing shared viewpoint for ${id} in ${survey.year}`);
      if (survey.year === 1921) {
        const original = data('1921').buildings[i];
        check(b.parts.every((p, j) => JSON.stringify(p.traced) === JSON.stringify(original.parts[j].poly)), `Lost the fire map tracing for ${id}`);
      }
      const roof = [], stack = [];
      for (let j = start; j < start + count; j++) {
        const layer = meta.getX(j), y = position.getY(j) - b.spot.y;
        // Both atlases use 5 for brick and 8 for shingles.
        if (layer === 8 || layer === 5 && y > 12) {
          (layer === 8 ? roof : stack).push([position.getX(j), y, position.getZ(j)]);
        }
      }
      const top = points => Math.max(...points.map(p => p[1]));
      const center = (points, axis) => {
        const coords = points.map(p => p[axis]);
        return (Math.max(...coords) + Math.min(...coords)) / 2;
      };
      const ridge = top(roof), peak = roof.filter(p => p[1] > ridge - .1);
      const [x, z, , height] = ref.chimney;
      check(Math.hypot(center(stack, 0) - x, center(stack, 2) - z) < .1 && Math.abs(top(stack) - height) < .65, `Misplaced chimney at ${id} in ${survey.year}`);
      const shape = [center(peak, 0), ridge, center(peak, 2)];
      const other = houses.get(id);
      if (other) check(shape.every((value, axis) => Math.abs(value - other[axis]) < (axis === 2 ? 2 : .65)), `Roof moved at ${id}`);
      houses.set(id, shape);
    }
  }

  // Use the standing town before any walls come down. Both Next and Back
  // fly through the destination survey, even when the year changes.
  const { Viewfinder } = await load('viewfinder.js');
  const { Controls, startView } = await load('controls.js');
  const { Euler, Quaternion } = await load('three.js');
  const { stops, crossings } = data('tour');
  Object.assign(globalThis, { innerWidth: 1200, innerHeight: 800 });
  function checkFlights(town, terrain) {
    const controls = { site: town.site, terrain, el: { clientWidth: 1200, clientHeight: 800 } };
    const finder = new Viewfinder({ terrain, controls, crossings });
    finder.town = town;
    finder.rect = { left: 400, top: 50, width: 750, height: 550 };
    if (town.year === stops[0].year) {
      const first = views.find(v => v.id === stops[0].photo), end = finder.pose(first);
      for (const [width, height] of [[390, 844], [1200, 800]]) {
        Object.assign(globalThis, { innerWidth: width, innerHeight: height });
        const { p, yaw, look } = Controls.prototype.orbit.call(controls, startView(town.year));
        const from = { p: new Vector3(...p), q: new Quaternion().setFromEuler(new Euler(look, yaw, 0, 'YXZ')) };
        const move = finder.flight(from, end, [first, null]);
        check(move && from.p.distanceTo(end.p) < 360 && from.q.angleTo(end.q) < .5, `Lost the approach to the tracks at ${width}×${height}`);
      }
    }
    for (const [i, stop] of stops.entries()) {
      if (stop.year !== town.year) continue;
      const to = views.find(v => v.id === stop.photo);
      for (const neighbor of [stops[i - 1], stops[i + 1]]) {
        if (!neighbor) continue;
        const from = views.find(v => v.id === neighbor.photo);
        const start = finder.pose(from), end = finder.pose(to), move = finder.flight(start, end, [to, from]);
        const leg = `${from.id} to ${to.id} in ${town.year}`;
        check(move, `No clear flight from ${leg}`);
        move.to = end; // normally set by look() when it takes the path
        const departure = finder.advance(move, 0);
        check(departure.p.distanceTo(start.p) < .001 && departure.q.angleTo(start.q) < .00001, `Jumped before leaving ${leg}`);
        const middle = finder.advance(move, move.seconds / 2);
        check(Number.isFinite(middle.focal + middle.cy + middle.q.w), `Invalid camera during ${leg}`);
        const landmark = crossings.find(({ between }) => between.every(id => id === from.id || id === to.id));
        if (landmark) {
          const { pitch, bearing, midpoint, rise, seconds } = landmark, direction = new Vector3(0, 0, -1).applyQuaternion(middle.q);
          if (seconds) check(move.seconds === seconds, `Wrong duration from ${leg}`);
          if (rise != null) check(Math.abs(middle.p.y - (start.p.y + end.p.y) / 2 - rise) < .001, `Wrong height from ${leg}`);
          if (midpoint) check(Math.hypot(middle.p.x - midpoint[0], middle.p.z - midpoint[1]) < .001, `Missed the midpoint from ${leg}`);
          const target = new Vector3().setFromSphericalCoords(1, (90 - pitch) * Math.PI / 180, (180 - bearing) * Math.PI / 180);
          check(direction.angleTo(target) < .00001, `Lost the landmark from ${leg}`);
        }
        const landed = finder.advance(move, move.seconds / 2);
        check(landed.p.distanceTo(end.p) < .001 && landed.q.angleTo(end.q) < .00001, `Missed the lens from ${leg}`);
      }
    }
  }

  const kinds = new Set(), sound = { scream() {}, crash() {}, land() {} };
  let flown = 0, launched = 0;
  const asked = process.argv.slice(2).map(Number), years = asked.length ? asked : [1893, 1898, 1904, 1913, 1921, 2026];
  for (const year of years) {
    const { survey, town, life } = open(year), eye = new Vector3(0, 10, 0), height = (x, z) => life.h(x, z), box = { x0: -4000, x1: 4500, z0: -2800, z1: SOUTH }, land = landscape(height, box);
    checkCemetery(life, year, box);
    checkHouses(survey, town);
    checkFlights(town, life.terrain);
    if (year === 2026) {
      const origin = new Vector3(-124, height(-124, -60) + 5.6, -60);
      const roof = town.pick({ origin, direction: new Vector3(0, 1, 0) });
      check(roof?.part.open && survey.buildings[roof.index].id === 'g-808', 'Missing passage roof at 808 G Avenue');
      check(!town.pick({ origin, direction: new Vector3(0, -1, 0) }), 'The passage roof blocks a tap on the ground');
      const checkStand = (at, name) => {
        const [x, z] = at;
        check(at.length >= 3 && at.every(Number.isFinite) && !town.site.at(x, z), `Bad street view for ${name}`);
      };
      for (const { id, modernWalks } of data('places').places) {
        for (const [label, at] of Object.entries(modernWalks || {})) checkStand(at, id + ' ' + label);
      }
      survey.buildings.forEach((b, i) => {
        if (!b.records?.includes('visit')) return;
        const { start, count, mesh } = town.ranges[i];
        const positions = mesh.geometry.attributes.position.array.subarray(3 * start, 3 * (start + count));
        check(count && positions.every(Number.isFinite), `Missing or invalid geometry for ${b.id}`);
        if (b.spot.view?.stand) checkStand(b.spot.view.stand, b.id);
      });
    }
    const still = () => { life.update(0, 5, eye); life.update(0, 5, eye); }, things = [...new Set([...life.actors, ...life.fixtures])];

    // each feature of an old survey by itself; check-modern-town.mjs compares those of 2026
    if (year !== 2026) for (const f of survey.features) if (!['platform', 'ramp', 'turntable'].includes(f.type)) {
      const [x, z] = f.at || (f.poly || f.line)[0], near = f.poly ? (q) => inside(f.poly, q.x, q.z) : (q) => Math.hypot(q.x - x, q.z - z) < (f.at ? 1 : 10);
      check(life.fixtures.some((q) => q.range && near(q)), `The ${f.type} at ${x}, ${z} of ${year} can't be knocked loose`);
    }

    still();
    const before = record(town, life), chosen = year === 2026 ? things.filter((q, i) => !q.model || i % 7 === 0) : things;
    for (let i = 0; i < chosen.length; i += 60) {
      const motion = { x: 9e3, z: 9e3, yaw: 0, car: true, lift: 0, vy: 0, speed: 0 }, crash = new Crash({ life, motion, land, c: { box }, cameraYaw: 0 });
      const ride = { life, motion, sound, invalidateShadow() {} };
      crash.canRestore = () => true;
      for (const thing of chosen.slice(i, i + 60)) if (!thing.flying && !thing.claimed) {
        const name = `${thing.name || (thing.person ? 'person' : `${Math.round(thing.tall)}-ft thing`)} at ${thing.x}, ${thing.z} of ${year}`, known = crash.models.length;
        motion.crash = { thing, mass: massOf(thing), car: true, vx: 90, vz: 40, x: thing.x - 3, z: thing.z - 2 };
        crash.launch(ride);
        crash.advance(1e-6, ride);
        check(thing.flying && crash.models.length > known, `The ${name} stays put`);
        const roots = year === 2026 && thing.toggle && !thing.name; // drawn below the ground
        for (const model of crash.models.slice(known)) if (model.isObject3D && !roots) check(gap(model) < 2, `The ${name} is drawn ${gap(model).toFixed(1)} ft from its body`);
        launched++;
      }
      for (let k = 0; k < 12; k++) crash.advance(1 / 60, ride);
      still();
      crash.dispose();
    }
    still();
    check(same(before, record(town, life)), `The town of ${year} isn't as it was before the crash`);
    check(!things.some((q) => q.flying), `Something of ${year} is still loose`);

    // One of each kind must fly up, keep bouncing, and come to rest on the ground with every piece of it loose.
    for (const thing of things) {
      const mass = massOf(thing), kind = [thing.name || (thing.person ? 'person' : `${Math.round(thing.tall / 8) * 8} ft`), mass.toFixed(1), thing.pieces?.length].join();
      if (kinds.has(kind) || thing.claimed) continue;
      kinds.add(kind);
      const car = kinds.size % 2 === 0, speed = car ? 130 : 62, { x, z } = thing, name = `${kind} of ${year}`;
      const physics = new TownPhysics([], height, car, box, { land }), first = physics.launch({ thing, car, vx: speed * .8, vz: speed * .6, x: x - 3, z: z - 2 });
      const bodies = [...physics.loose.values()], foot = first.position.y, pieces = { grain: 4, heaped: 4, empty: 4, sled: 5, buggy: 2, saddle: 1, auto: 1, boxcar: 1 }[thing.name];
      let top = 0, bounces = 0;
      check(!pieces || thing.unhitched || bodies.length === pieces, `The ${name} comes apart in ${bodies.length} pieces`);
      for (let i = 0; i < 60 * 40; i++) {
        physics.advance(1 / 60, { x: 4300, z: 3100, yaw: 0 });
        top = Math.max(top, first.position.y - foot);
        bounces += physics.events.splice(0).filter((e) => e.type === 'bounce' && e.body === first).length;
        for (const { position: p } of bodies) check(p.y > height(p.x, p.z) - 1.5, `${name} sinks into the ground`);
      }
      check(top > 8, `${name} only rises ${top.toFixed(1)} ft`);
      check(mass <= .1 || bounces > 1, `${name} doesn't bounce`);
      check(bodies.every((b) => b.velocity.length() < 3), `${name} never comes to rest`);
      check(first.position.distanceTo({ x, y: foot, z }) > 15, `${name} hardly moves`);
      flown += bodies.length;
    }
  }
  console.log(`Knocked over ${launched} things of ${years.length} towns and put them back. Followed ${flown} pieces of ${kinds.size} kinds until they came to rest.`);
});
