// What moves and stands about in 2020: cars, trees, people and street signs. The trees are measured; the rest is made up.
import * as THREE from 'three';
import { Figure, RIGS } from '../figures.js';
import { LAYER as L, Mesher, Wall, clamp, inside, rgb, seeded } from '../kit.js';
import { TownMaterial, stateTexture } from '../materials.js';
import { MODELS } from './cars.js';
import { Fleet } from './fleet.js';
import { Trees } from './trees.js';
import { ModernSigns } from './signs.js';
import { OUTFITS, resident } from './people.js';
import { Driver, form } from './drive.js';
import { crossings, curbside, drives, hardness, rounds, stalls } from './routes.js';

const E = new THREE.Object3D(), C = new THREE.Color();
for (const [name, spec] of Object.entries(MODELS)) RIGS[name] = { long: spec.long[1] - spec.long[0], wheels: [], car: form(spec) };
for (const name of Object.keys(OUTFITS)) RIGS['resident-' + name] = { long: 1, wheels: [], build: (m) => resident(m, { outfit: name }) };

const PAINT = [[0xe9eaea, 24], [0x121417, 17], [0x54585d, 17], [0xaeb3b7, 13], [0x7a1218, 9], [0x1f3a5f, 9], [0x3a2c26, 3], [0x8a7c66, 4], [0x24402f, 3], [0x33506e, 3]];
const SHIRTS = [0xb23b34, 0x2f5d8a, 0xe8e6df, 0x4d6b45, 0xd9a441, 0x6b4a7d, 0x2c3440, 0x7fa9c4, 0xc7634a];

export class Life extends THREE.Group {
  constructor({ streets, ground, small }, survey, town, terrain, built, skins, { density = 1 } = {}) {
    super();
    Object.assign(this, { survey, terrain, streets, site: built.site, town: built, density, small, actors: [], fixtures: [], people: [], placed: [], posts: [], clearings: [], walkers: [], staged: new THREE.Group(), photographers: new THREE.Group(), moving: new THREE.Group(), dress: resident });
    this.rnd = seeded('life2020'); this.state = stateTexture(0); this.signs = new ModernSigns(1024);
    this.material = new TownMaterial(skins, this.state, this.signs.texture, true); this.plain = new TownMaterial(skins, this.state, this.signs.texture);
    this.hard = hardness(ground.textures[0]);
    this.trees = new Trees((x, z) => this.h(x, z), survey.trees.map((t) => this.root(t)), { small, free: (x, z) => !built.site.at(x, z) });
    this.fleet = new Fleet((x, z) => this.h(x, z), { small });
    this.add(this.trees, this.moving, this.staged);
    this.park(); this.drive(); this.furnish(); this.crowd();
    this.fleet.build(); this.moving.add(this.fleet);
    this.movers = this.fleet.moving;
    this.actors.push(...this.fleet.parked, ...this.fleet.moving, ...this.walkers);
    this.fixtures.push(...this.trees.spots.filter((q) => q.tall > 14).map((q) => ({ x: q.x, z: q.z, dx: 1, dz: 0, half: .6, width: .6 })));
    this.signs.texture.needsUpdate = true;
  }
  h(x, z) { return this.terrain.height(x, z); }
  /** The survey gives the top of a crown. A trunk that would stand in the street moves back behind the curb. */
  root([x, z, ...rest]) {
    const { streets } = this, far = (a, b) => streets.edge(a, b);
    for (let i = 0; i < 14 && far(x, z) < 5; i++) { const u = far(x + 2, z) - far(x - 2, z), v = far(x, z + 2) - far(x, z - 2), l = Math.hypot(u, v); if (l < .2) break; x += u / l * 3; z += v / l * 3; }
    return [x, z, ...rest];
  }
  paint() { let n = this.rnd() * PAINT.reduce((s, p) => s + p[1], 0); for (const [c, w] of PAINT) if ((n -= w) < 0) return c; return PAINT[0][0]; }
  /** What people in the county drive: many pickups, few new Kias. */
  make() { const q = this.rnd(); return q < .37 ? 'pickup' : q < .68 ? 'suv' : q < .88 ? 'sedan' : q < .97 ? 'van' : 'k5'; }

  /** A new K5 by the store, and cars in painted stalls, in driveways and along the curbs. */
  park() {
    const put = ({ x, z, dx, dz }, name = this.make(), own = this.paint()) => {
      const spec = MODELS[name], long = spec.long[1] - spec.long[0];
      if (this.placed.some((p) => Math.hypot(p.x - x, p.z - z) < 7.6)) return false;
      this.placed.push({ x, z, dx, dz, long, wide: spec.across, r: long / 2 }); this.fleet.parked.push({ name, x, z, dx, dz, own }); return true;
    };
    const painted = stalls(this.survey, this.streets), at = (x, z) => painted.reduce((m, q) => { const d = Math.hypot(q.x - x, q.z - z); return !m || d < m.d ? { d, q } : m; }, null)?.q, { rnd, density } = this;
    const by = (x, z, name, own) => { const q = at(x, z); if (q) put(q, name, own); };
    by(-69, 34, 'k5', 0x8c0f18); by(-89, 34, 'pickup', 0xe9eaea); by(-49, -34, 'suv', 0x54585d); by(102, 34, 'sedan', 0xaeb3b7); by(80, -34, 'pickup', 0x1f3a5f);
    for (const q of painted) {
      const busy = Math.abs(q.z) < 60 && q.x > -310 && q.x < 330 ? (/middle/.test(q.what) ? .2 : .4) : /school/.test(q.what) ? .07 : .2;
      if (rnd() < busy * (.5 + density / 2)) { const flip = /lot/.test(q.what) && rnd() < .3 ? -1 : 1, j = rnd.range(-.7, .7); put({ x: q.x + q.dx * j, z: q.z + q.dz * j, dx: q.dx * flip, dz: q.dz * flip }); }
    }
    for (const q of drives(this.survey, this.streets, this.site, this.hard)) if (rnd() < (q.garage ? .5 : .42) * density) put(rnd() < .15 ? { ...q, dx: -q.dx, dz: -q.dz } : q);
    for (const q of curbside(this.survey, this.streets)) if (rnd() < .045 * density) put(q);
  }

  /** Traffic on its rounds. */
  drive() {
    const all = rounds(this.streets.list), names = ['k5', 'pickup', 'suv', 'sedan', 'pickup', 'van', 'suv', 'pickup', 'sedan', 'pickup'], paints = [0xe4e6e7, 0x7a1218, 0x121417, 0x33506e, 0xaeb3b7, 0x54585d, 0xe9eaea, 0x24402f, 0x8a7c66, 0x1f3a5f];
    all.forEach((round, i) => { if (i < 10 * Math.max(.6, this.density)) this.fleet.moving.push({ name: names[i], own: paints[i], round, s: this.rnd() * round.total, v: 20, roll: 0, order: i }); });
  }

  /** Street-name signs on the corners, and stop signs where a street meets a busier one. */
  furnish() {
    const m = new Mesher(20000), steel = rgb(0x8d9294), back = rgb(0xa9adae), busy = (s) => /^(J|G) Avenue$|^7th|Highway/.test(s.name);
    const post = (x, z, tall) => { const y = this.h(x, z); m.beam([x, y - .6, z], [x, y + tall, z], .17, L.paint, steel); return y; };
    const blade = (x, z, u, v, wide, y0, y1, uv, both) => { const n = [-v * .06, u * .06], face = (k) => { const w = new Wall([x + u * wide / 2 * k + n[0] * k, z + v * wide / 2 * k + n[1] * k], [x - u * wide / 2 * k + n[0] * k, z - v * wide / 2 * k + n[1] * k]); return w; }; for (const k of [1, -1]) { const w = face(k); if (k === 1 || both) this.signs.put(m, w, 0, w.len, y0, y1, .03, uv); else w.quad(m, 0, w.len, y0, y1, .03, L.paint, back); } };
    for (const { x, z, a, b } of crossings(this.streets.list)) {
      const ax = a.width / 2 + 5, bx = b.width / 2 + 5, spot = [[1, 1], [-1, -1], [1, -1], [-1, 1]].map(([i, j]) => [x + i * bx, z + j * ax]).find(([p, q]) => this.streets.edge(p, q) > 1.5 && this.streets.edge(p, q) < 14 && !this.site.at(p, q, true));
      if (spot) { const y = post(...spot, 9.4); blade(...spot, 1, 0, 2.6, y + 8.0, y + 8.6, this.signs.street(a.name), true); blade(...spot, 0, 1, 2.6, y + 8.7, y + 9.3, this.signs.street(b.name), true); }
      if (busy(a) === busy(b)) continue;
      // whoever comes along the quieter street stops
      const side = busy(a), wide = side ? b.width / 2 + 4.6 : a.width / 2 + 4.6, off = side ? a.width / 2 + 9 : b.width / 2 + 9;
      for (const k of [1, -1]) {
        const p = side ? [x + k * wide, z + k * off] : [x - k * -off, z - k * wide];
        if (!(this.streets.edge(...p) > 1.5 && this.streets.edge(...p) < 16) || this.site.at(...p, true)) continue;
        const y = post(...p, 9.6), [u, v] = side ? [k, 0] : [0, -k]; m.id = 0; blade(p[0] + (side ? 0 : k * .12), p[1] + (side ? k * .12 : 0), u, v, 2.5, y + 7, y + 9.5, this.signs.stop(), false);
      }
    }
    if (!m.m) return;
    const mesh = new THREE.Mesh(m.geometry(), this.plain); mesh.castShadow = mesh.receiveShadow = true; this.add(mesh); this.furniture = mesh;
  }

  /** People walking along G Avenue, standing by the shops or out in the park. */
  crowd() {
    const kinds = Object.keys(OUTFITS), { rnd } = this, lists = new Map(), put = (name, x, z, dx, dz, path) => { const q = { name: 'resident-' + name, x, z, dx, dz, own: rnd.pick(SHIRTS), person: true, size: rnd.range(.95, 1.04), path, s: rnd() * 400, way: 1 }; if (!lists.has(name)) lists.set(name, []); lists.get(name).push(q); this.walkers.push(q); };
    const strolls = [[-330, 46, 320, 46], [330, -46, -330, -46], [-330, 47.5, 320, 47.5], [27, 330, 27, 60], [340, 60, 340, 360], [-27, -60, -27, -340]];
    strolls.slice(0, Math.ceil(6 * this.density)).forEach((p, i) => { const l = Math.hypot(p[2] - p[0], p[3] - p[1]); put(['jeans', 'summer', 'blouse', 'work', 'elder', 'shorts'][i], p[0], p[1], (p[2] - p[0]) / l, (p[3] - p[1]) / l, p); });
    let left = Math.round(12 * this.density); const shops = this.survey.buildings.filter((b) => b.faces && /store|bank|office|hall|hotel/.test(b.kind) && Math.abs(b.spot.x) < 420 && Math.abs(b.spot.z) < 420), face = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
    for (let i = 0; i < 300 && left > 0; i++) { const b = rnd.pick(shops), n = face[b.faces], x = b.spot.x + n[0] * 60 + rnd.range(-26, 26), z = b.spot.z + n[1] * 60 + rnd.range(-8, 8), e = this.streets.edge(x, z); if (e < 2 || e > 11 || this.site.at(x, z) || this.placed.some((p) => Math.hypot(p.x - x, p.z - z) < 7)) continue; const a = rnd() * 6.283; put(rnd.pick(kinds), x, z, Math.cos(a), Math.sin(a)); left--; }
    for (const [name, list] of lists) {
      const f = new Figure(); resident(f, { outfit: name }); f.fill(); const g = f.geometry(); g.setAttribute('gait', new THREE.BufferAttribute(new Float32Array(f.gait.slice(0, f.n * 3)), 3));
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
    this.trees.update(at); this.fleet.update(dt, at, ahead);
  }

  /** Is this spot paved, so that tires raise no dust? */
  paved(x, z) { return this.streets.edge(x, z) < 0 ? this.streets.list.some((s) => s.surface === 'asphalt') : this.hard(x, z) > .6; }
  // the visitor's own car
  mount(ride) { return new Driver(this, ride); }
  take({ actor }) { actor.claimed = true; this.fleet.remove(actor); }
  leave(actor) { actor.claimed = false; this.fleet.leave(actor); }
  room(x, z) { return !this.site.at(x, z, true) && !this.clearings.some((p) => inside(p, x, z)); }

  dispose() {
    this.trees.dispose(); this.fleet.dispose();
    for (const p of this.people) { p.geometry.dispose(); p.dispose(); }
    this.furniture?.geometry.dispose(); this.material.dispose(); this.plain.dispose(); this.state.dispose(); this.signs.texture.dispose();
  }
}
