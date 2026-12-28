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
  const skins = { color: null, relief: null, mean: [] }, { views } = data('views');
  const place = { ...data('town'), looks: data('looks').buildings, continuity: data('continuity').buildings, scenes: data('scenes').scenes.map((s) => ({ ...s, years: views.find((v) => v.id === s.view).years })) };

  function open(year) {
    const survey = data(year), terrain = new Terrain(data('terrain'));
    if (year !== 2026) {
      const photos = views.filter((v) => v.years.includes(year)), town = new Town(survey, place, terrain, skins), life = new Life(survey, place, terrain, town, skins, { density: 1, photos });
      addPhotographers(life, photos);
      return { survey, town, life };
    }
    const streets = terrain.own = new Streets(survey, data('terrain').far), modern = { ...place, streets: [], alleys: [], scenes: [] };
    const trades = { Builder: class extends ModernBuilder { constructor(...rest) { super(...rest); this.hard = () => 1; } }, works: (m, y, ground, site, looks, signs) => works(m, y, ground, signs, streets), Signs: ModernSigns, skins, matter: MATTER };
    const town = new Town(survey, modern, terrain, skins, trades), ground = { textures: [{ image: { data: new Uint8Array(4).fill(255), width: 1, height: 1 } }] };
    return { survey, town, life: new ModernLife({ streets, ground, small: false }, survey, modern, terrain, town, skins, { density: .15 }) };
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

  const kinds = new Set(), sound = { scream() {}, crash() {}, land() {} };
  let flown = 0, launched = 0;
  const asked = process.argv.slice(2).map(Number), years = asked.length ? asked : [1893, 1898, 1904, 1913, 1921, 2026];
  for (const year of years) {
    const { survey, town, life } = open(year), eye = new Vector3(0, 10, 0), height = (x, z) => life.h(x, z), box = { x0: -4000, x1: 4500, z0: -2800, z1: 3200 }, land = landscape(height, box);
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
