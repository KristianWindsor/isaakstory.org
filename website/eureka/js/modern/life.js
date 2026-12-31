// What moves and stands about in 2026: cars, trees, people and street signs. The trees are measured; the rest is made up.
import * as THREE from 'three';
import { LiveShadow } from '../light.js';
import { Figure, RIGS, detail } from '../figures.js';
import { LAYER as L, Cuts, Mesher, Wall, clamp, distanceToEdge, inside, rgb, seeded } from '../kit.js';
import { TownMaterial, stateTexture } from '../materials.js';
import { MODELS } from './cars.js';
import { Fleet } from './fleet.js';
import { Household } from './household.js';
import { Trees } from './trees.js';
import { ModernSigns } from './signs.js';
import { OUTFITS, resident } from './people.js';
import { Car, Driver, form } from './drive.js';
import { post as upright } from '../things.js';
import { apart, crossings, curbside, drives, hardness, rounds, stalls } from './routes.js';
import { evergreens } from '../cemetery.js';

const E = new THREE.Object3D(), C = new THREE.Color();
for (const [name, spec] of Object.entries(MODELS)) RIGS[name] = { long: spec.long[1] - spec.long[0], wheels: [], car: form(spec) };
for (const name of Object.keys(OUTFITS)) RIGS['resident-' + name] = { long: 1, wheels: [], build: (m) => resident(m, { outfit: name }) };

const PAINT = [[0xe9eaea, 24], [0x121417, 17], [0x54585d, 17], [0xaeb3b7, 13], [0x7a1218, 9], [0x1f3a5f, 9], [0x3a2c26, 3], [0x8a7c66, 4], [0x24402f, 3], [0x33506e, 3]];
/** Where people walk: both sides of G Avenue, clear of the two fronts that stand forward, and 7th Street. */
const STROLLS = [[125, -46, -330, -46], [-135, 46, 320, 46], [338, 60, 338, 360]].map((p) => { const l = Math.hypot(p[2] - p[0], p[3] - p[1]); return { p, x: (p[0] + p[2]) / 2, z: (p[1] + p[3]) / 2, dx: (p[2] - p[0]) / l, dz: (p[3] - p[1]) / l, long: l + 4, wide: 3 }; });
const SHIRTS = [0xb23b34, 0x2f5d8a, 0xe8e6df, 0x4d6b45, 0xd9a441, 0x6b4a7d, 0x2c3440, 0x7fa9c4, 0xc7634a];

export class Life extends THREE.Group {
  constructor({ streets, ground, small }, survey, town, terrain, built, skins, { density = 1 } = {}) {
    super();
    Object.assign(this, { survey, terrain, streets, site: built.site, town: built, density, small, actors: [], movers: [], fixtures: [], people: [], placed: [], posts: [], clearings: [], walkers: [], staged: new THREE.Group(), photographers: new THREE.Group(), moving: new THREE.Group(), dress: resident });
    Object.assign(detail, { coarse: density < 1 ? .7 : 0, year: 2026 }); // fewer sides on phones
    this.rnd = seeded('life2026'); this.state = stateTexture(0); this.signs = new ModernSigns(1024);
    this.material = new TownMaterial(skins, this.state, this.signs.texture, 'gait'); this.plain = new TownMaterial(skins, this.state, this.signs.texture);
    this.hard = hardness(ground.textures[0]); this.loose = hardness(ground.textures[0], 1);
    this.trees = new Trees((x, z) => this.h(x, z), [...survey.trees.map((t) => this.root(t)), ...evergreens()], { small, free: (x, z) => !built.site.at(x, z) });
    this.fleet = new Fleet((x, z) => this.h(x, z), { small });
    this.add(this.trees, this.moving, this.staged);
    // cars park clear of tanks, poles and grown trees; a bush gives way to anyone
    this.fixtures.push(...built.things, ...this.trees.spots.filter((q) => q.tall > 14));
    this.park(); this.drive(); const signs = this.furnish(); this.crowd();
    this.fixtures.push(...this.trees.spots.filter((q) => q.tall <= 14), ...signs);
    this.fleet.build(); this.moving.add(this.fleet);
    this.actors.push(...this.fleet.parked, ...this.fleet.moving, ...this.walkers);
    this.signs.texture.needsUpdate = true;
    const porch = survey.buildings.findIndex((b) => b._porch); if (porch >= 0) this.add(this.household = new Household(this, porch));
  }
  h(x, z) { return this.terrain.height(x, z); }
  /** The survey gives the top of a crown. A trunk that would stand in the street moves back behind the curb. */
  root([x, z, ...rest]) { return [...this.streets.aside(x, z, 5), ...rest]; }
  paint() { let n = this.rnd() * PAINT.reduce((s, p) => s + p[1], 0); for (const [c, w] of PAINT) if ((n -= w) < 0) return c; return PAINT[0][0]; }
  /** What people in the county drive: many pickups, hardly a new Kia. */
  make() { const q = this.rnd(); return q < .38 ? 'pickup' : q < .69 ? 'suv' : q < .9 ? 'sedan' : q < .99 ? 'van' : 'k5'; }

  /** A new K5 by the store, five of the cars that the photograph shows on G Avenue, a hidden supercar and some at the houses. */
  park() {
    const put = ({ x, z, dx, dz }, name = this.make(), own = this.paint()) => {
      const spec = MODELS[name], long = spec.long[1] - spec.long[0], car = { x, z, dx, dz, long, wide: spec.across, r: long / 2 };
      if (STROLLS.some((q) => !apart(q, car, 1)) || !this.vacant(car)) return false;
      // a visitor can drive away in it, backward or forward
      car.way = [-1, 1].map((k) => ({ x: x + dx * k * (long / 2 + 7), z: z + dz * k * (long / 2 + 7), dx, dz, long: 14, wide: spec.across })).find((w) => this.vacant(w) && this.placed.every((p) => apart(p, w, .5)));
      if (!car.way || this.placed.some((p) => !apart(p.way, car, .5))) return false;
      // along the curb a stall stays free ahead and behind
      if (this.placed.some((p) => { const u = p.x - x, v = p.z - z; return !apart(p, car, 1) || Math.abs(u * dx + v * dz) < 37 && Math.abs(v * dx - u * dz) < 4 && Math.abs(p.dx * dx + p.dz * dz) > .9; })) return false;
      this.placed.push(car); this.fleet.parked.push({ name, x, z, dx, dz, own }); return true;
    };
    const painted = stalls(this.survey), { rnd, density } = this, far = (q, x, z) => Math.hypot(q.x - x, q.z - z), by = (x, z, name, own) => put(painted.reduce((m, q) => (far(q, x, z) < far(m, x, z) ? q : m)), name, own);
    put({ x: -69.5, z: 34.2, dx: 1, dz: 0 }, 'k5', 0x8c0f18); // the new seal covers the lines west of 8th Street
    // A southbound car alongside Zion, also available through the cemetery panel.
    if (put({ x: -748, z: 176, dx: 0, dz: 1 }, 'sedan', 0x33506e)) this.churchCar = this.fleet.parked.at(-1);
    // A supercar waits on the gravel by the lakeside shelter, far out in the park west of town. It is made up, for visitors to find.
    if (put({ x: -2530, z: -690, dx: 1, dz: 0 }, 'supercar', 0xf26a10)) this.supercar = this.fleet.parked.at(-1);
    by(159, -36, 'pickup', 0xe9eaea); by(250, -36, 'suv', 0x121417); by(261, 5, 'pickup', 0x8a1a1f); by(427, -5, 'suv', 0x54585d); by(488, -35, 'sedan', 0x9a1c22);
    for (const q of drives(this.survey, this.streets, this.site, this.hard)) if (rnd() < (q.garage ? .31 : .26) * density) put(rnd() < .15 ? { ...q, dx: -q.dx, dz: -q.dz } : q);
    for (const q of curbside(this.survey, this.streets)) if (rnd() < .025 * density) put(q);
  }

  /** Whether a box on the ground touches no wall, pole or tree. */
  vacant({ x, z, dx, dz, long, wide }) {
    const box = { x, z, dx, dz, long, wide }, n = Math.ceil(long / 2.2);
    for (let i = 0; i <= n; i++) for (const b of [-.5, -.25, 0, .25, .5]) { const a = (i / n - .5) * (long + 1), c = b * (wide + 1); if (this.site.at(x + dx * a - dz * c, z + dz * a + dx * c, true)) return false; }
    return this.fixtures.every((f) => Math.abs(f.x - x) > 20 || Math.abs(f.z - z) > 20 || apart({ ...f, long: f.half * 2, wide: f.width * 2 }, box, .5));
  }

  /** The little traffic there is, on its rounds. */
  drive() {
    const names = ['k5', 'pickup', 'suv', 'pickup'], paints = [0xe4e6e7, 0x7a1218, 0x54585d, 0xaeb3b7];
    rounds(this.streets.list).forEach((round, i) => this.fleet.moving.push({ name: names[i], own: paints[i], round, s: this.rnd() * round.total, v: 20, roll: 0, order: i }));
  }

  /** Street-name signs on the corners, and stop signs where a street meets a busier one. */
  furnish() {
    const m = new Mesher(20000), cuts = new Cuts(m), sign = (x, z, tall) => cuts.take(upright(x, z, .3, tall, .05, { boxes: [[0, tall / 2, 0, .4, tall, .4], [0, tall - 1, 0, 1.8, 2, 1.8]] })), steel = rgb(0x8d9294), busy = (s) => /^(J|G) Avenue$|^7th|Highway/.test(s.name);
    const post = (x, z, tall) => { const y = this.h(x, z); m.beam([x, y - .6, z], [x, y + tall, z], .17, L.paint, steel); return y; };
    const blade = (x, z, u, v, wide, y0, y1, uv, behind = uv) => { const n = [-v * .06, u * .06], face = (k) => { const w = new Wall([x + u * wide / 2 * k + n[0] * k, z + v * wide / 2 * k + n[1] * k], [x - u * wide / 2 * k + n[0] * k, z - v * wide / 2 * k + n[1] * k]); return w; }; for (const k of [1, -1]) { const w = face(k); this.signs.put(m, w, 0, w.len, y0, y1, .03, k === 1 ? uv : behind); } };
    for (const { x, z, a, b } of crossings(this.streets.list)) {
      // The August film shows both street names above the westbound stop
      // on the northeast corner, where H ends at the school.
      if (a.name === 'H Avenue' && b.name === '9th Street') {
        const p = [-335.5, 353.6], y = post(...p, 10.6);
        blade(...p, 0, -1, 2.5, y + 6.5, y + 9, this.signs.stop(), this.signs.stop(true));
        blade(...p, 0, 1, 2.85, y + 9.1, y + 9.8, this.signs.street(b.name));
        blade(...p, 1, 0, 2.85, y + 9.9, y + 10.6, this.signs.street(a.name));
        sign(...p, 10.6);
        continue;
      }
      const loose = a.surface === 'gravel' && b.surface === 'gravel', spot = [5, 7, 9, 12].flatMap((off) => [[1, 1], [-1, -1], [1, -1], [-1, 1]].map(([i, j]) => [x + i * (b.width / 2 + off), z + j * (a.width / 2 + off)])).find(([p, q]) => this.streets.edge(p, q) > 1.5 && (loose || this.streets.edge(p, q) < 14) && !this.site.at(p, q, true));
      if (spot) { const y = post(...spot, 9.4); blade(...spot, 1, 0, 2.6, y + 8.0, y + 8.6, this.signs.street(a.name)); blade(...spot, 0, 1, 2.6, y + 8.7, y + 9.3, this.signs.street(b.name)); sign(...spot, 9.4); }
      if (busy(a) === busy(b)) continue;
      // whoever comes along the quieter street stops
      const side = busy(a), wide = side ? b.width / 2 + 4.6 : a.width / 2 + 4.6, off = side ? a.width / 2 + 9 : b.width / 2 + 9;
      for (const k of [1, -1]) {
        const p = side ? [x + k * wide, z + k * off] : [x - k * -off, z - k * wide];
        if (!(this.streets.edge(...p) > 1.5 && this.streets.edge(...p) < 16) || this.site.at(...p, true)) continue;
        const y = post(...p, 9.6), [u, v] = side ? [k, 0] : [0, -k]; m.id = 0; blade(p[0] + (side ? 0 : k * .12), p[1] + (side ? k * .12 : 0), u, v, 2.5, y + 7, y + 9.5, this.signs.stop(), this.signs.stop(true)); sign(...p, 9.6);
      }
    }
    if (!m.m) return [];
    const mesh = new THREE.Mesh(m.geometry(), this.plain); mesh.castShadow = mesh.receiveShadow = true; this.add(mesh); this.furniture = mesh;
    return cuts.on(mesh);
  }

  /** The few people out: some walk along G Avenue and 7th Street, some stand by the shops. */
  crowd() {
    const kinds = Object.keys(OUTFITS), { rnd } = this, lists = new Map(), put = (name, x, z, dx, dz, path) => { const q = { name: 'resident-' + name, x, z, dx, dz, own: rnd.pick(SHIRTS), person: true, size: rnd.range(.95, 1.04), path, s: rnd() * 400, way: 1 }; if (!lists.has(name)) lists.set(name, []); lists.get(name).push(q); this.walkers.push(q); };
    STROLLS.slice(0, Math.ceil(3 * this.density)).forEach(({ p, dx, dz }, i) => put(['jeans', 'summer', 'elder'][i], p[0], p[1], dx, dz, p));
    let left = Math.round(2 * this.density); const shops = this.survey.buildings.filter((b) => b.faces && /store|bank|office|hall|hotel/.test(b.kind) && Math.abs(b.spot.x) < 420 && Math.abs(b.spot.z) < 420), face = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
    for (let i = 0; i < 300 && left > 0; i++) { const b = rnd.pick(shops), n = face[b.faces], x = b.spot.x + n[0] * 60 + rnd.range(-26, 26), z = b.spot.z + n[1] * 60 + rnd.range(-8, 8), e = this.streets.edge(x, z), spot = { x, z, dx: 1, dz: 0, long: 2, wide: 2 }; if (e < 2 || e > 11 || !this.vacant(spot) || [...this.placed, ...STROLLS].some((p) => !apart(p, spot, 1))) continue; const a = rnd() * 6.283; put(rnd.pick(kinds), x, z, Math.cos(a), Math.sin(a)); left--; }
    for (const [name, list] of lists) {
      const f = new Figure(); f.coarse = detail.coarse; resident(f, { outfit: name }); f.fill(); const g = f.geometry(); g.setAttribute('gait', new THREE.BufferAttribute(new Float32Array(f.gait.slice(0, f.n * 3)), 3));
      g.setAttribute('stride', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => (q.path ? [5.6, rnd() * 6] : [0, 0]))), 2));
      const mesh = new THREE.InstancedMesh(g, this.material, list.length); mesh.castShadow = !list.some((q) => q.path); mesh.receiveShadow = true; mesh.frustumCulled = false;
      list.forEach((q, i) => { mesh.setColorAt(i, C.set(q.own)); Object.assign(q, { mesh, index: i }); this.stand(q); }); this.people.push(mesh); this.add(mesh);
    }
  }
  stand(q) { E.position.set(q.x, this.h(q.x, q.z), q.z); E.rotation.set(0, Math.atan2(-q.dz, q.dx), 0); E.scale.setScalar(q.size); E.updateMatrix(); q.mesh.setMatrixAt(q.index, E.matrix); q.mesh.instanceMatrix.needsUpdate = true; }

  update(dt, high, eye) {
    for (const q of this.walkers) {
      if (!q.path || q.flying || !dt) continue;
      const [ax, az, bx, bz] = q.path, l = Math.hypot(bx - ax, bz - az); q.s += dt * 4.5 * q.way;
      if (q.s > l || q.s < 0) { q.way *= -1; q.s = clamp(q.s, 0, l); q.dx *= -1; q.dz *= -1; }
      q.x = ax + (bx - ax) * q.s / l; q.z = az + (bz - az) * q.s / l; this.stand(q);
    }
    for (const p of this.people) p.visible = high < 900;
    const at = eye || this.fleet.seen, ahead = high < 14 ? [at, ...this.walkers.filter((q) => !q.flying)] : [];
    this.trees.update(at); this.fleet.update(dt, at, ahead); this.household?.update(dt, high, at);
  }

  /** What has to be drawn before the picture itself. */
  prepare(renderer, camera, sun, focus) {
    this.household?.prepare(renderer, camera, sun);
    LiveShadow.prepare(this, renderer, camera, sun, focus);
  }

  /** Is this spot paved, so that tires raise no dust? Gravel is hard but loose, and the highways run on past the ground picture. */
  paved(x, z) { return this.streets.edge(x, z) < 0 || (this.hard(x, z) > .6 && this.loose(x, z) < .5) || this.streets.list.some((s) => s.highway && distanceToEdge(s.line, x, z, false) < s.width / 2); }
  // the visitor's own car, and another visitor's
  mount(ride) { return new Driver(this, ride); }
  meet(ride) { return new Car(this, ride); }
  take({ actor }) { actor.claimed = true; this.fleet.remove(actor); }
  leave(actor) { actor.claimed = false; this.fleet.leave(actor); }
  room(x, z) { return !this.site.at(x, z, true) && !this.clearings.some((p) => inside(p, x, z)); }

  dispose() {
    this.trees.dispose(); this.fleet.dispose(); this.household?.dispose(); this.shadow?.dispose();
    for (const p of this.people) { p.geometry.dispose(); p.dispose(); }
    this.furniture?.geometry.dispose(); this.material.dispose(); this.plain.dispose(); this.state.dispose(); this.signs.texture.dispose();
  }
}
