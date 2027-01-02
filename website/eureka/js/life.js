// People, teams, autos, trains and smoke: the everyday traffic of a prairie market town.
// None of it is on the fire maps. Where each kind belongs is taken from the photographs and noted below.
import * as THREE from 'three';
import { LAYER as L, Cuts, Mesher, rgb, lerp, clamp, bounds, area, seeded, shade, distanceToEdge, inside } from './kit.js';
import { figure, wheelFigure, RIGS, detail } from './figures.js';
import { TownMaterial, darkness, stateTexture, air, HAZE } from './materials.js';
import { Bustle } from './bustle.js';
import { LiveShadow } from './light.js';
import { Players } from './players.js';
import { reserve, stage } from './scenes.js';
import { Signs } from './signs.js';
import { post, tree as standing } from './things.js';

const HORSES = [0x6b4226, 0x5a3620, 0x7d4a28, 0x3a2b22, 0x4c3324, 0xa49a8c, 0x8a5a33, 0x2f2622], COATS = [0x3b3a3f, 0x2f3238, 0x4a3b30, 0x5a4a3a, 0x3f4a50, 0x6b5a45, 0x2b2a2a, 0x57504a], DRESS = [0x5b3f45, 0x44525f, 0x6a5648, 0x3e4a42, 0x7a6a58, 0x4b4354, 0x837262], CARS = [0x7c4636, 0x86503c, 0x6b3f33, 0x8a5a44];
/** How busy each survey month is. Wagons crowd the grain market in the 1892 photograph; autos stand in their own sheds on the maps from 1913. */
const DAYS = {
  1893: { grain: 24, hitched: 9, movers: ['grain', 'empty', 'grain', 'heaped', 'buggy'], parked: ['empty', 'grain', 'buggy', 'heaped'], people: 74, cars: 9, smoke: 0.55, trees: 0 },
  1898: { grain: 30, hitched: 11, movers: ['grain', 'empty', 'heaped', 'grain', 'buggy', 'empty'], parked: ['empty', 'grain', 'buggy', 'empty', 'heaped'], people: 90, cars: 11, smoke: 0.5, trees: 18 },
  1904: { grain: 4, hitched: 8, movers: ['sled', 'sled', 'sled'], parked: ['sled'], people: 40, cars: 7, smoke: 0.92, trees: 18 },
  1913: { grain: 5, hitched: 13, movers: ['auto', 'empty', 'buggy', 'auto', 'grain'], parked: ['auto', 'empty', 'buggy', 'auto', 'grain'], people: 64, cars: 8, smoke: 0.85, trees: 90 },
  1921: { grain: 0, hitched: 26, movers: ['auto', 'auto', 'auto', 'empty', 'auto', 'auto'], parked: ['auto', 'auto', 'auto', 'auto', 'empty'], people: 80, cars: 8, smoke: 0.14, trees: 230 },
};
const dummy = new THREE.Object3D(), M = new THREE.Matrix4(), Q = new THREE.Matrix4(), C = new THREE.Color(), P = new THREE.Box3(), V = new THREE.Vector3();

/** A line `d` feet to the east of a path that runs north or south. */
function east(path, d) {
  return path.map((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, s = nx < 0 ? -1 : 1;
    return [p[0] + nx * s * d, p[1] + nz * s * d];
  });
}

export class Life extends THREE.Group {
  constructor(survey, town, terrain, builtTown, skins, { density = 1, photos = [] } = {}) {
    super(); const day = DAYS[survey.year]; Object.assign(this, { survey, terrain, site: builtTown.site, day, density });
    Object.assign(detail, { coarse: density < 1 ? .7 : 0, year: survey.year }); // fewer sides on phones, and the cars of the year
    this.town = builtTown;
    this.rnd = seeded('life' + survey.year); this.placed = []; this.lists = new Map(); this.movers = []; this.state = stateTexture(0);
    this.signs = new Signs(512); this.material = new TownMaterial(skins, this.state, this.signs.texture, 'gait'); this.plain = new TownMaterial(skins, this.state, this.signs.texture);
    // Whoever poses for a photograph, and the shadows of all that move
    this.acting = new TownMaterial(skins, this.state, this.signs.texture, 'players'); this.lively = []; this.casting = []; this.parties = [];
    this.players = new Players(this); this.bustle = new Bustle(this);
    this.darkGait = darkness('gait'); this.darkPlayers = darkness('players', this.acting.userData.uniforms);
    const scenes = town.scenes.filter(s => s.years.includes(survey.year)); reserve(this, scenes, photos);
    // Leave a ride at the Main Street curb in every survey. Like the rest
    // of the traffic these are illustrative, independent of the traced plans.
    this.put(survey.year >= 1913 ? 'auto' : 'saddle', -64, 31, Math.cos(.105), Math.sin(.105), { color: 0x995435 });
    this.put('saddle', 63, 31, -1, 0, { color: 0x75422c });
    this.market(day); this.streets(day); this.railway(day); this.crowd(day); this.traffic(day);
    const extra = new Mesher(12000), cuts = new Cuts(extra); this.poles(extra, cuts, survey, town); this.trees(extra, cuts, town); if (extra.m) { const mesh = new THREE.Mesh(extra.geometry(), this.plain); mesh.castShadow = mesh.receiveShadow = true; this.add(mesh); cuts.on(mesh); }
    this.rooted = [...cuts.things, ...builtTown.things]; // poles, trees, fences and tanks, which people walk round
    this.signs.texture.needsUpdate = true; for (const s of scenes) this.bustle.rounds(s, this.photographed.get(s.view)); this.bustle.stretches(); this.build(); stage(this, scenes, photos); this.fixtures.push(...builtTown.things, ...cuts.things); this.smoke = new Smoke(this.stacks(builtTown, day)); this.add(this.smoke); this.muster();
  }
  h(x, z) { return this.terrain.height(x, z); }
  /** Is there room for something `long` by `wide` standing here, clear of buildings and of everything already placed? */
  room(x, z, dx, dz, long, wide) {
    for (const a of [-0.5, 0, 0.5]) if (this.clearings.some((poly) => inside(poly, x + dx * long * a, z + dz * long * a))) return false;
    for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) for (const b of [-0.5, 0, 0.5]) if (this.site.at(x + dx * long * a - dz * wide * b, z + dz * long * a + dx * wide * b, true)) return false;
    const r = Math.max(2.5, long / 2); return this.placed.every((p) => { const d = Math.hypot(p.x - x, p.z - z); if (d > r + p.r) return true; const ux = x - p.x, uz = z - p.z, al = Math.abs(ux * p.dx + uz * p.dz), ac = Math.abs(ux * -p.dz + uz * p.dx); return al > (p.long + long) / 2 + 1.5 || ac > (p.wide + wide) / 2 + 1; });
  }
  put(name, x, z, dx, dz, { wide = 6.5, force = false, color = null, lift = 0, photo, along } = {}) {
    const r = RIGS[name], off = r.long > 12 && r.long < 30 ? 3.5 : 0, cx = x + dx * off, cz = z + dz * off; if (!force && !this.room(cx, cz, dx, dz, r.long + 2, wide)) return false;
    this.placed.push({ x: cx, z: cz, dx, dz, long: r.long + 2, wide, r: r.long / 2 + 1 }); if (!this.lists.has(name)) this.lists.set(name, []);
    const pick = (l) => l[Math.floor(this.rnd() * l.length)], own = color ?? pick(name === 'woman' ? DRESS : /man|farmer|child/.test(name) ? COATS : name === 'boxcar' ? CARS : HORSES); this.lists.get(name).push({ x, z, dx, dz, own, lift, photo, along }); return true;
  }
  /** Do the wagons and autos that never stop come by here? Finding places for people asks this tens of thousands of times,
   *  and their paths have thousands of points, so keep the points by the square that they lie in and look only at those nearby. */
  inTraffic(x, z) {
    const near = 6.5, square = (a, b) => Math.floor(a / near) * 10000 + Math.floor(b / near), here = square(x, z);
    if (!this.lanes) { this.lanes = new Map(); for (const q of this.movers) for (const p of q.path) { const key = square(...p); if (!this.lanes.has(key)) this.lanes.set(key, []); this.lanes.get(key).push(p); } }
    for (const east of [-10000, 0, 10000]) for (const south of [-1, 0, 1]) if (this.lanes.get(here + east + south)?.some(([a, b]) => Math.abs(a - x) < near && Math.abs(b - z) < near)) return true;
    return false;
  }
  /** More wagons waiting to sell wheat, beyond the ones that scenes.json places from the photograph. */
  market(day) {
    const a = [360, -225], b = [168, -910], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, rows = [-11, 0.5, 12]; let left = Math.round(day.grain * 0.72 * this.density);
    for (let s = 10; s < l && left > 0; s += 27) for (const o of rows) { if (left <= 0 || this.rnd() < 0.16) continue; const j = this.rnd.range(-4, 4), x = a[0] + ux * (s + j) - uz * o, z = a[1] + uz * (s + j) + ux * o; if (this.put(this.rnd() < 0.24 ? 'heaped' : 'grain', x, z, ux, uz, { wide: 7 })) left--; }
    left = Math.round(day.grain * 0.28 * this.density); const f = [0.2698, 0.9629]; // along the tracks. Wagons wait on the other side of each elevator.
    for (const e of this.survey.buildings.filter((q) => q.tower || q.kind === 'granary')) { if (left <= 0) break; const c = e.spot, d = this.rnd() < 0.5 ? 1 : -1, away = f[1] * (c.x - 663) < f[0] * c.z ? 1 : -1; for (const gap of [24, 32, 40].map((q) => q * away)) if (this.put('grain', c.x - f[1] * gap, c.z + f[0] * gap, f[0] * d, f[1] * d, { wide: 7 })) { left--; break; } }
  }
  /** Rigs and autos standing along the business streets. */
  streets(day) {
    let left = Math.round(day.hitched * Math.max(0.6, this.density)); const spots = [];
    for (let x = -700; x < 330; x += 46) for (const s of [-1, 1]) spots.push([x, s * 31, -s, 0]); for (let z = -170; z < 760; z += 46) for (const s of [-1, 1]) spots.push([366 + s * 19, z, 0, s]);
    const weight = (x, z) => { let n = 0; for (const b of this.survey.buildings) if (/store|saloon|bank|hotel|office|garage|livery|smithy/.test(b.kind) && Math.hypot(b.spot.x - x, b.spot.z - z) < 80) n++; return n; };
    const ranked = spots.map((s) => ({ s, w: weight(s[0], s[1]) + this.rnd() * 3 })).sort((p, q) => q.w - p.w); let i = 0;
    for (const { s, w } of ranked) { if (left <= 0) break; if (w < 2) continue; const [x, z, dx, dz] = s, name = day.parked[i % day.parked.length]; if (this.put(name, x + (dx ? this.rnd.range(-9, 9) : 0), z + (dz ? this.rnd.range(-9, 9) : 0), dx, dz, { wide: 7 })) { left--; i++; } }
  }
  /** Cars on the sidings and a mixed train at the depot. */
  railway(day) {
    const find = (n) => this.survey.tracks.find((t) => t.name === n), on = (line, s) => { for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az); if (s <= l) return [ax + ((bx - ax) * s) / l, az + ((bz - az) * s) / l, (bx - ax) / l, (bz - az) / l]; s -= l; } return null; };
    const length = (line) => line.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0); this.signs.known.clear();
    const main = find('main'), len = length(main.line), stop = len * 0.258, cars = [];
    let s = stop; for (const [name, long] of [['engine', 54], ['boxcar', 40], ['boxcar', 40], ['coach', 54]]) { cars.push([name, on(main.line, s)]); s += long / 2 + (name === 'engine' ? 25 : name === 'boxcar' && this.trainNext ? 27 : 21); this.trainNext = name === 'boxcar'; }
    // A photograph's own train takes the place of the everyday one.
    const engine = this.lists.get('engine')?.find((q) => q.photo);
    if (engine) this.engineAt = [engine.x, engine.z, -engine.dx, -engine.dz];
    else if (!cars.some(([, p]) => p && this.clearings.some((poly) => inside(poly, p[0], p[1])))) {
      for (const [name, p] of cars) if (p) this.put(name, p[0], p[1], -p[2], -p[3], { wide: 9, force: true, lift: 0.75 });
      this.engineAt = on(main.line, stop);
    }
    let left = day.cars;
    for (const n of ['west', 'east']) { const t = find(n); if (!t) continue; const l = length(t.line); let at = l * (n === 'west' ? 0.6 : 0.72); for (let i = 0; i < Math.ceil(day.cars * 0.55) && left > 0; i++) { if (this.rnd() < 0.18) at += this.rnd.range(30, 90); const p = on(t.line, at); if (!p) break; const q = on(main.line, 0); if (q && this.clearOfTrain(p) && !this.clearings.some((poly) => inside(poly, p[0], p[1]))) { this.put('boxcar', p[0], p[1], p[2], p[3], { wide: 9, force: true, lift: 0.75 }); left--; } at += 37.5; } }
  }
  clearOfTrain(p) { return this.placed.every((q) => q.long < 34 || Math.hypot(q.x - p[0], q.z - p[1]) > (q.long + 36) / 2 || Math.abs((p[0] - q.x) * -q.dz + (p[1] - q.z) * q.dx) > 10); }
  /** Townspeople near shop doors, wagons and the depot. */
  crowd(day) {
    let left = Math.round(day.people * this.density); const face = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }, shops = this.survey.buildings.filter((b) => b.faces && /store|saloon|bank|hotel|office|hall|smithy|garage|livery|depot/.test(b.kind)); if (!shops.length) return;
    const kind = () => { const q = this.rnd(); return q < 0.4 ? 'man' : q < 0.66 ? 'farmer' : q < 0.88 ? 'woman' : 'child'; }, drop = (x, z, lift = 0, along) => { const a = this.rnd() * 6.283; return this.put(kind(), x, z, Math.cos(a), Math.sin(a), { wide: 1.6, lift, along }); };
    // Not beside a photographer, where the camera comes in.
    const rigs = this.placed.filter((p) => p.long < 30 && !p.way && !p.tripod); for (const p of rigs) if (left > 0 && this.rnd() < 0.4) { const s = this.rnd() < 0.5 ? 1 : -1; if (drop(p.x - p.dx * this.rnd.range(-2, 8) - p.dz * s * 6.5, p.z - p.dz * this.rnd.range(-2, 8) + p.dx * s * 6.5)) left--; }
    for (let k = 0; k < 900 && left > 0; k++) { const b = shops[Math.floor(this.rnd() * shops.length)], n = face[b.faces], main = b.parts.filter((p) => !p.porch).reduce((a, p) => (!a || Math.abs(area(p.poly)) > Math.abs(area(a.poly)) ? p : a), null), q = bounds(main.poly), t = this.rnd.range(-0.5, 0.5), out = this.rnd.range(2.5, 8.5), x = (q[0] + q[2]) / 2 + (n[0] ? n[0] * ((q[2] - q[0]) / 2 + out) : t * (q[2] - q[0])), z = (q[1] + q[3]) / 2 + (n[1] ? n[1] * ((q[3] - q[1]) / 2 + out) : t * (q[3] - q[1]));
      const along = [Math.abs(n[1]), Math.abs(n[0])]; if (drop(x, z, 0.55, along)) { left--; if (this.rnd() < 0.5 && left > 0 && drop(x + this.rnd.range(-3, 3), z + this.rnd.range(-3, 3), 0.55, along)) left--; } }
  }
  /** Rigs that keep moving, on loops along the main streets. They keep to the right. */
  traffic(day) {
    const loop = (a, b, o) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, P = (p, s) => [p[0] - uz * o * s, p[1] + ux * o * s], pts = [P(a, 1), P(b, 1)]; for (let i = 1; i < 6; i++) { const t = -Math.PI / 2 + (i / 6) * Math.PI; pts.push([b[0] + ux * Math.cos(t) * o + uz * Math.sin(t) * o, b[1] + uz * Math.cos(t) * o - ux * Math.sin(t) * o]); } pts.push(P(b, -1), P(a, -1)); for (let i = 1; i < 6; i++) { const t = -Math.PI / 2 + (i / 6) * Math.PI; pts.push([a[0] - ux * Math.cos(t) * o - uz * Math.sin(t) * o, a[1] - uz * Math.cos(t) * o + ux * Math.sin(t) * o]); } pts.push(pts[0]); return pts; };
    const loops = [loop([-740, 0], [330, 0], 13), loop([366, 820], [366, -150], 9), loop([-640, 0], [550, 0], 21), loop([0, 780], [0, -900], 10), loop([-366, 700], [-366, -625], 9), loop([-340, 383], [340, 383], 9)].map(path => this.skirt(path));
    day.movers.forEach((name, i) => { const path = loops[i % loops.length], ds = [0]; for (let k = 1; k < path.length; k++) ds.push(ds[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1])); this.movers.push({ name, path, ds, total: ds[ds.length - 1], s: this.rnd() * ds[ds.length - 1], speed: name === 'auto' ? 15 : name === 'buggy' ? 8.5 : 5, own: HORSES[Math.floor(this.rnd() * HORSES.length)] }); });
  }
  /** Bend a path around tripods and cars standing in the street. */
  skirt(path) {
    const out = [];
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, n = Math.max(1, Math.ceil(l / 5));
      for (let k = 0; k < n; k++) {
        const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n); let shift = 0;
        if (l > 60) for (const [px, pz] of this.posts) {
          const along = (px - x) * ux + (pz - z) * uz, side = (pz - z) * ux - (px - x) * uz;
          if (Math.abs(side) > 9 || Math.abs(along) > 60) continue;
          const need = (9 - Math.abs(side)) * (side > 0 ? -1 : 1) * (.5 + .5 * Math.cos((along * Math.PI) / 60));
          if (Math.abs(need) > Math.abs(shift)) shift = need;
        }
        out.push([x - uz * shift, z + ux * shift]);
      }
    }
    out.push(out[0]); return out;
  }
  build() {
    this.moving = new THREE.Group(); this.add(this.moving);
    const color = (hex, v) => C.set(hex).multiplyScalar(v), stride = (g, list) => g.setAttribute('stride', new THREE.InstancedBufferAttribute(new Float32Array(list), 2));
    this.people = [];
    const instanced = (name, list, still, moving) => {
      const person = /^(man|farmer|woman|child)$/.test(name);
      const m = figure(name, still), g = m.geometry(), roams = person || list.some(q => q.course);
      g.setAttribute('gait', new THREE.BufferAttribute(m.gaits(), 4));
      stride(g, list.flatMap(q => moving ? [q.name === 'auto' ? 0 : q.name === 'buggy' ? 8 : 5.6, this.rnd() * 6] : [0, 0]));
      const mesh = new THREE.InstancedMesh(g, this.material, list.length);
      if (!moving && m.moves.length) {
        g.setAttribute('stir', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4));
        mesh.userData.list = list;
        this.lively.push(mesh);
      }
      // Whoever may walk or drive off can't leave a shadow in the still map.
      mesh.castShadow = !moving && !roams;
      if (roams) this.casts(mesh, this.darkGait);
      mesh.receiveShadow = true;
      this.parties.push(mesh);
      list.forEach((q, i) => {
        mesh.setColorAt(i, color(q.own, this.rnd.range(0.88, 1.12)));
        Object.assign(q, { name, mesh, index: i, person });
      });
      (moving ? this.moving : this).add(mesh);
      if (person) this.people.push(mesh);
      return mesh;
    };
    for (const [name, all] of this.lists) for (const list of [all.filter(q => !q.course), all.filter(q => q.course)]) if (list.length) {
      const mesh = instanced(name, list, true, false);
      list.forEach((q, i) => {
        q.size = q.person ? this.rnd.range(0.94, 1.05) : 1;
        q.m = this.pose(q.x, q.z, q.dx, q.dz, RIGS[name].long, q.lift, q.size).clone();
        mesh.setMatrixAt(i, q.m);
      });
    }
    const kinds = [...new Set(this.movers.map((q) => q.name))]; this.fleet = kinds.map((name) => { const list = this.movers.filter((q) => q.name === name); return { name, list, mesh: instanced(name, list, false, true), rubber: RIGS[name].rubber }; });
    this.actors = [...this.lists.values()].flat().concat(this.movers);
    this.wheels = [false, true].map((rubber) => { const list = this.movers.filter((q) => !!RIGS[q.name].rubber === rubber && RIGS[q.name].wheels.length); if (!list.length) return null; const m = wheelFigure(rubber), g = m.geometry(); g.setAttribute('gait', new THREE.BufferAttribute(new Float32Array(m.n * 3), 3)); stride(g, new Array(list.length * 8).fill(0)); const mesh = new THREE.InstancedMesh(g, this.material, list.length * 4); for (let i = 0; i < list.length * 4; i++) mesh.setColorAt(i, C.set(0xffffff)); mesh.frustumCulled = false; mesh.receiveShadow = true; this.moving.add(mesh); return { mesh, list }; }).filter(Boolean);
    // soft shadows under whatever moves; standing things are in the shadow map
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.blobs = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 vUv; void main() { vec2 q = abs( vUv ); float d = length( max( q - 0.35, 0.0 ) ) / 0.65; gl_FragColor = vec4( 0.05, 0.05, 0.08, 0.5 * ( 1.0 - smoothstep( 0.0, 1.0, d ) ) ); }' }), this.movers.length); this.blobs.frustumCulled = false; this.moving.add(this.blobs); this.update(0, 0);
  }
  pose(x, z, dx, dz, long, lift = 0, scale = 1) { const a = this.h(x + (dx * long) / 3, z + (dz * long) / 3), b = this.h(x - (dx * long) / 3, z - (dz * long) / 3); dummy.position.set(x, this.h(x, z) + lift, z); dummy.rotation.set(0, Math.atan2(-dz, dx), long > 3 ? Math.atan2(a - b, (long * 2) / 3) : 0, 'YZX'); dummy.scale.setScalar(scale); dummy.updateMatrix(); return dummy.matrix; }
  where(q, s) { s = ((s % q.total) + q.total) % q.total; let i = 1; while (q.ds[i] < s) i++; const t = (s - q.ds[i - 1]) / (q.ds[i] - q.ds[i - 1] || 1), a = q.path[i - 1], b = q.path[i]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
  /** Let three.js leave out whoever is out of sight. They move about, so it has to be told where each mesh of them is by now. */
  muster() {
    for (const mesh of this.parties) {
      const { players, reach, version } = mesh.userData;
      if (players) { // the graphics card moves these, by where they are in the town
        P.makeEmpty(); for (const p of players) P.expandByPoint(V.set(p.x, p.y, p.z));
        P.getBoundingSphere(mesh.geometry.boundingSphere).radius += reach;
      } else if (version !== mesh.instanceMatrix.version) {
        mesh.userData.version = mesh.instanceMatrix.version;
        mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 3; // for swinging legs and heads
      }
    }
  }
  /** This mesh throws a moving shadow. */
  casts(mesh, dark) { mesh.userData.dark = dark; this.casting.push(mesh); }
  /** `due` is the photograph that the camera is at or on its way to, if any, and the seconds it still needs. `ride` is where the visitor rides. */
  update(dt, high, eye, due = null, ride = null) {
    // Were the people of a photograph on the screen until now?
    const seen = scene => this.staged?.children.some(q => q.visible && q.userData.view.id === scene) && high < 1100;
    const visitor = ride || (high < 14 && eye) || null;
    this.bustle.update(dt, due, seen, visitor, !!visitor);
    this.players.update(dt, due, seen, visitor);
    let k = 0;
    for (const f of this.fleet) {
      f.list.forEach((q, i) => {
        if (q.claimed || q.flying) {
          this.blobs.setMatrixAt(k++, q.m);
          return;
        }
        if (!q.waiting) q.s += q.speed * dt;
        const r = RIGS[q.name], front = this.where(q, q.s + r.long * .4), back = this.where(q, q.s - r.long * .25);
        const l = Math.hypot(front[0] - back[0], front[1] - back[1]) || 1;
        const dx = (front[0] - back[0]) / l, dz = (front[1] - back[1]) / l, [x, z] = this.where(q, q.s);
        Object.assign(q, { x, z, dx, dz });
        q.m = this.pose(x, z, dx, dz, r.long).clone();
        f.mesh.setMatrixAt(i, q.m);
        const off = r.long > 12 ? 3.5 : 0;
        dummy.position.set(x + dx * off - air.uSun.value.x * 2.4, this.h(x, z) + .22, z + dz * off - air.uSun.value.z * 2.4);
        dummy.scale.set(r.long + 5, 1, 8.5);
        dummy.updateMatrix();
        this.blobs.setMatrixAt(k++, dummy.matrix);
      });
      f.mesh.instanceMatrix.needsUpdate = true;
    }
    this.blobs.instanceMatrix.needsUpdate = true;
    for (const w of this.wheels) { let i = 0; for (const q of w.list) for (const [x, r] of RIGS[q.name].wheels) for (const s of [-1, 1]) { M.makeRotationZ(-q.s / r).premultiply(Q.makeTranslation(x, r, s * RIGS[q.name].track)).scale(dummy.scale.set(r, r, 1)); w.mesh.setMatrixAt(i++, M.premultiply(q.m)); } w.mesh.instanceMatrix.needsUpdate = true; }
    for (const p of this.people) p.visible = high < 1100;
    // Nobody outside can see into the store. Someone on a roof or stair leaves the view while a crash has carried off the building.
    for (const p of [...(this.staged?.children || []), ...(this.photographers?.children || [])]) p.visible = high < 1100 && !p.userData.view.inside && !this.site.displaced.has(p.userData.perch);
    this.muster();
  }
  /** Can everybody be on their marks in so many seconds? If not, some have to start from nearer by, and the picture has to dissolve. */
  punctual(scene, seconds) { return this.bustle.punctual(scene, seconds) && this.players.punctual(scene, seconds); }
  /** Draw the shadows of all that move, before the picture itself. */
  prepare(renderer, camera, sun, focus) { LiveShadow.prepare(this, renderer, camera, sun, focus); }
  // Illustrative plantings only. The early market photographs show very little
  // foliage. Keep planting to the later park and scattered residential yards.
  /** Trees, poles and lamps placed from photographs. town.json gives the source of each. */
  pictured(m, cuts, town) {
    const { year } = this.survey, trees = [];
    for (const { kind, at: [x, z], height, guard, arm, diameter, wide, lean, forks, bare, head = 1 } of town.pictured) {
      const size = height[year];
      if (!size) continue;
      const y = this.h(x, z);
      if (kind === 'tree') {
        tree(m, 'pictured-' + x + z, x, y, z, size, year, { wide, lean, forks, bare, detailed: true });
        if (guard) for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let h = .5; h < guard; h += .62) {
          m.beam([x + (dx - dz) * .8, y + h, z + (dz + dx) * .8], [x + (dx + dz) * .8, y + h, z + (dz - dx) * .8], .1, L.paint, rgb(0xe9e5da), .3);
        }
        trees.push([x, z]);
        cuts.take(standing(x, z, Math.max(.3, size * .019), size, size * .5));
      } else if (kind === 'pole') {
        const thick = diameter ? diameter / 2 : size * .55 / 32, wood = [.9, .82, .7];
        m.cylinder(x, z, y - 1, y + size, thick, diameter ? thick * .72 : size * .0125, 9, L.weathered, wood);
        if (arm) m.beam([x - arm / 2, y + size - .8, z - thick], [x + arm / 2, y + size - .8, z - thick], .3, L.weathered, wood, .38);
        cuts.take(post(x, z, thick, size, .2, arm && { boxes: [[0, size / 2, 0, 2 * thick, size, 2 * thick], [0, size - .8, 0, arm, .5, .8]] }));
      } else if (kind === 'stack') { // a sheet-iron smokestack
        const iron = rgb(0x3b3835);
        m.cylinder(x, z, y - .5, y + size, .9, .8, 10, L.paint, iron);
        m.cylinder(x, z, y + size - .4, y + size + .3, 1.05, 1.05, 10, L.paint, shade(iron, .8));
        cuts.take(post(x, z, .9, size, .3));
      } else if (kind === 'standard') { // one globe on a tapered iron post
        const iron = rgb(0x4d4a44), glass = rgb(0xf1ecda);
        for (const [a, b, r, s] of [[-.5, .35, .75, .75], [.35, 1.5, .6, .3], [1.5, size - 1.75, .26, .17], [size - 1.75, size - 1.45, .17, .3]]) m.cylinder(x, z, y + a, y + b, r, s, 10, L.paint, iron);
        for (const [a, b, r, s] of [[1.45, 1.25, .24, .42], [1.25, .55, .42, .55], [.55, .4, .55, .45]]) m.cylinder(x, z, y + size - a, y + size - b, r, s, 12, L.paint, glass);
        for (const [a, b, r, s] of [[.4, .22, .62, .15], [.22, 0, .15, .055], [1.75, 1.56, .25, .41], [1.56, 1.42, .41, .41]]) m.cylinder(x, z, y + size - a, y + size - b, r, s, 12, L.paint, iron);
        m.cylinder(x, z, y + .45, y + .78, .64, .56, 12, L.paint, iron);
        cuts.take(post(x, z, .6, size, .12));
      } else {
        const iron = rgb(0x262624), glass = rgb(0x8d938c);
        m.cylinder(x, z, y - 1, y + size - 3 * head, .16, .1, 8, L.paint, iron);
        for (const [a, b, r, s, color] of [[3, 2.6, .2, .42, iron], [2.6, 1.5, .42, .8, glass], [1.5, 1.35, .86, .86, iron], [1.35, .4, .8, .3, iron], [.4, 0, .3, .12, iron]]) {
          m.cylinder(x, z, y + size - a * head, y + size - b * head, r * head, s * head, 6, L.paint, color);
        }
        cuts.take(post(x, z, .4, size, .1));
      }
    }
    return trees;
  }
  trees(m, cuts, town) {
    const { year, buildings, coverage, tracks } = this.survey;
    const planted = this.pictured(m, cuts, town);
    if (!this.day.trees) return;
    const roads = town.streets.filter(s => s.since <= year);
    const yards = buildings.filter(b => b.kind === 'dwelling');
    const plant = (x, z, key, height, curb = false) => {
      const size = curb ? 6 : 17;
      if (!coverage.some(poly => inside(poly, x, z)) ||
          !this.room(x, z, 1, 0, size, size) ||
          (!curb && roads.some(road => road.lines.some(line => distanceToEdge(line, x, z, false) < road.width / 2 + 1))) ||
          tracks.some(t => !t.outer && distanceToEdge(t.line, x, z, false) < 25) ||
          planted.some(([a, b]) => Math.hypot(a - x, b - z) < 20)) return;
      planted.push([x, z]);
      tree(m, key, x, this.h(x, z), z, height, year);
      cuts.take(standing(x, z, Math.max(.3, height * .019), height, height * .5));
    };
    // The 1922 street photograph shows a longer row on Market's west curb.
    const market = seeded('market-trees');
    // Market Street looking south, compared with 1913, has no trees yet in front of the Bazaar.
    if (year >= 1921) for (const z of [-185, -151, -121]) plant(338, z, 'market' + z, market.range(23, 29), true);
    // A sample of the college's 1912 planting (p. 241). Leave the west
    // approach and both flights of steps clear in the postcard view.
    const college = buildings.find(b => b.id === 'g2-school-1');
    if (college) {
      const [x0, z0, x1, z1] = bounds(college.parts[0].poly);
      const sapling = (x, z) => {
        const key = 'campus-' + x + '-' + z, rnd = seeded(key);
        plant(x + rnd.range(-2, 2), z + rnd.range(-2, 2), key, rnd.range(13, 21) * (year === 1913 ? .32 : 1));
      };
      for (const z of [z0 - 28, z1 + 28]) for (let x = x0 - 24; x <= x1 + 32; x += 26) sapling(x, z);
      for (let z = z0; z <= z1; z += 26) sapling(x1 + 24, z);
    }
    if (year >= town.park.since) {
      const rnd = seeded('park'), [x0, z0, x1, z1] = bounds(town.park.poly);
      for (let i = 0; i < 28; i++) {
        const x = rnd.range(x0 + 8, x1 - 8), z = rnd.range(z0 + 8, z1 - 8), tall = rnd.range(17, 28);
        if (x > -610 || z < -109) plant(x, z, 'park' + i, tall);
      }
    }
    for (const b of yards) {
      const rnd = seeded('yard-' + b.id);
      if (rnd() > this.day.trees / yards.length) continue;
      const a = rnd() * Math.PI * 2, d = rnd.range(24, 45);
      plant(b.spot.x + d * Math.cos(a), b.spot.z + d * Math.sin(a), 'yard-' + b.id,
        rnd.range(12, 25) * (year < 1913 ? .62 : 1));
    }
  }
  /** Telegraph line beside the railway; poles on Main from 1913, where the postcard of the store shows them. */
  poles(m, cuts, survey, town) {
    const wood = [0.62, 0.52, 0.42], wires = [];
    const span = (from, ...held) => { const s = { from, to: wires.length, held }; for (const q of held) { (q.spans ??= []).push(s); q.toggle = () => q.spans.forEach(p => this.string(p)); } };
    // `pins` are the insulators on each crossarm, feet from the pole. A single wire rides on a pin at the top, without an arm.
    const pole = (x, z, dx, dz, tall, arms, pins = [-2.4, -1.1, 1.1, 2.4]) => { const y = this.h(x, z), top = pins.length === 1, half = Math.max(...pins.map(Math.abs)) + 0.3; m.cylinder(x, z, y - 1, y + tall, 0.42, 0.3, 7, L.weathered, wood); const ends = []; for (let i = 0; i < arms; i++) { const h = top ? y + tall - 0.18 : y + tall - 1.3 - i * 1.9; if (!top) m.beam([x - dz * half, h, z + dx * half], [x + dz * half, h, z - dx * half], 0.3, L.weathered, wood, 0.35); for (const s of pins) { m.cylinder(x - dz * s, z + dx * s, h + 0.18, h + 0.55, 0.11, 0.07, 5, L.paint, rgb(0x9db5a8)); ends.push([x - dz * s, h + 0.5, z + dx * s]); } } return { ends, pole: cuts.take(post(x, z, .45, tall, .22, { dx, dz, boxes: top ? [[0, tall / 2, 0, .8, tall, .8]] : [[0, tall / 2, 0, .8, tall, .8], [0, tall - .4 - arms * .95, 0, .4, arms * 1.9, half * 2]] })) }; };
    // Poles every `gap` feet along a path, strung to `last` if the line goes on from another run.
    const run = (path, gap, tall, arms, last = null, pins) => { let first = null, left = last ? gap : 0; for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; let s = left; for (; s <= l + 1e-6; s += gap) { let x = a[0] + dx * s, z = a[1] + dz * s; for (const o of [0, 4, -4, 8, -8]) if (!this.site.at(x - dz * o, z + dx * o, true)) { x -= dz * o; z += dx * o; break; } const e = pole(x, z, dx, dz, tall, arms, pins); const from = wires.length; if (last) e.ends.forEach((p, i) => { const q = last.ends[i]; let prev = q; for (let k = 1; k <= 6; k++) { const t = k / 6, w = [lerp(q[0], p[0], t), lerp(q[1], p[1], t) - Math.sin(Math.PI * t) * gap * 0.012, lerp(q[2], p[2], t)]; wires.push(...prev, ...w); prev = w; } }); if (last) span(from, last.pole, e.pole); first ??= e; last = e; } left = s - l; } return { first, last }; };
    // The wires beside the railway, as town.json lists them: the telegraph, and in the 1890s a telephone line as well.
    const strung = (town.railway?.wires || []).filter((w) => w.since <= survey.year && survey.year < w.until).length, pins = strung === 1 ? [0] : strung === 2 ? [-1.2, 1.2] : undefined;
    const rail = (s, d) => [663 + 0.2698 * s + 0.9629 * d, 0.9629 * s - 0.2698 * d], line = run([rail(1500, 74), rail(-1240, 74)], 152, 24, 1, null, pins);
    // Out of town the poles keep to the east side of the track, inside the railway's 100-foot strip.
    for (const t of survey.tracks.filter((t) => t.outer && !t.end && !t.stub)) {
      const north = t.line[t.line.length - 1][1] < 0, from = north ? rail(-1240, 74) : rail(1500, 74), beside = east(t.line, 40).filter(([, z]) => north ? z < from[1] - 300 : z > from[1] + 300);
      run([from, ...beside], 152, 24, 1, north ? line.last : line.first, pins);
    }
    if (survey.year >= 1913) run([[286.6, -36.8], [174.6, -40.4]], 111.9, 26.5, 1);
    if (survey.year > 1913) run([[-860, 44], [345, 44]], 134, 28, 2);
    // The north card has no poles on the east curb south of Main in 1921.
    if (survey.year === 1913) {
      // The first east-side pole in the south view stands beside City Hall.
      const eastPost = pole(389.8, -64, 0, 1, 29, 1);
      run([[388, -74], [388, 800]], 134, 26, 1, eastPost);
      // West curb north of Main, about 100 feet apart.
      const pins = [-3.6, -2.6, -1.6, -.7, .7, 1.6, 2.6, 3.6];
      // The lower arm of the nearest pole is just inside the top edge of the print.
      const first = pole(341, -266, 0, 1, 34.2, 2, pins);
      run([[341, -266], [344, -166], [344.7, -66]], 100, 31, 2, first, pins);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wires), 3)); this.strung = g.attributes.position.array.slice(); this.wires = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2b2a28, transparent: true, opacity: 0.4 })); this.add(this.wires);
  }
  /** The wires between two poles are gone while either pole is loose. */
  string({ from, to, held }) {
    const a = this.wires.geometry.attributes.position;
    if (held.some(q => q.flying)) a.array.fill(0, from, to);
    else a.array.set(this.strung.subarray(from, to), from);
    a.needsUpdate = true;
  }
  stacks(town, day) { const rnd = seeded('smoke' + this.survey.year), out = town.smoke.filter((s) => rnd() < ((s.size || 1) > 1.4 ? 1 : day.smoke)).slice(0, 260); if (this.engineAt) { const [x, z, dx, dz] = this.engineAt; out.push({ x: x - dx * 15, z: z - dz * 15, y: this.h(x, z) + 14.6, size: 2 }); } return out; }
  dispose() { this.traverse((o) => { if (o !== this && o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.material.dispose(); this.plain.dispose(); this.acting.dispose(); this.darkGait.dispose(); this.darkPlayers.dispose(); this.players.dispose(); this.shadow?.dispose(); this.state.dispose(); this.signs.texture.dispose(); this.smoke.material.dispose(); this.wires.material.dispose(); this.blobs.material.dispose(); }
}

/** Chimney smoke: puffs that rise, drift with the wind and thin out. */
class Smoke extends THREE.Mesh {
  constructor(stacks) {
    const puffs = 7, n = stacks.length * puffs, g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4), age = new Float32Array(n * 2); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    stacks.forEach((s, i) => { for (let k = 0; k < puffs; k++) { const j = i * puffs + k; at.set([s.x, s.y, s.z, s.size || 1], j * 4); age.set([k / puffs + ((i * 0.37) % 1) / puffs, (i * 0.618 + k * 0.31) % 1], j * 2); } }); g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('age', new THREE.InstancedBufferAttribute(age, 2)); g.instanceCount = n;
    super(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...air, uWind: { value: new THREE.Vector2(5, -2.2) }, uAlpha: { value: 1 } },
      vertexShader: /* glsl */`attribute vec4 at; attribute vec2 age; uniform float uTime, uAlpha; uniform vec2 uWind; varying vec2 vUv; varying float vA, vS; varying vec3 vWorld;
        void main() { float t = fract( age.x + uTime * 0.055 ), s = at.w; vec3 p = at.xyz + vec3( uWind.x * t * 9.0, ( 1.0 - exp( - t * 2.4 ) ) * 17.0 * sqrt( s ), uWind.y * t * 9.0 ); p.xz += sin( vec2( 3.1, 4.7 ) * t * 3.0 + age.y * 6.28 ) * t * 3.0; float r = ( 0.55 + t * 5.2 ) * s; vec4 v = viewMatrix * vec4( p, 1.0 ); v.xy += position.xy * r; vUv = position.xy; vS = age.y; vWorld = p; vA = uAlpha * smoothstep( 0.0, 0.06, t ) * pow( 1.0 - t, 1.6 ) * 0.36; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying float vA, vS; varying vec3 vWorld; uniform sampler2D uNoise; uniform float uTime; ${HAZE}
        void main() { float n = texture2D( uNoise, vUv * 0.16 + vS * 7.0 ).r, d = length( vUv ) + ( n - 0.5 ) * 0.7, a = vA * smoothstep( 1.0, 0.15, d ); if ( a < 0.004 ) discard; vec3 c = mix( vec3( 0.36, 0.35, 0.35 ), vec3( 0.78, 0.76, 0.74 ), clamp( 0.45 + vUv.y * 0.35 + ( n - 0.5 ), 0.0, 1.0 ) ); gl_FragColor = vec4( haze( c, vWorld ), a );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.frustumCulled = false; this.renderOrder = 8;
  }
}


/** A tree that forks from its trunk outward, with small, uneven clusters of leaves. `key` names it: a tree has the same
 *  limbs in every year, and only its leaves follow the season. `lean` tips it, in feet per foot of height, and `forks`
 *  is how many times its limbs divide. Leaves hide the finer twigs, so those are drawn only on a bare tree. */
function tree(m, key, x, y, z, h, year, { wide = 1, lean = [0, 0], forks = 4, detailed = false, bare = year === 1904 || year === 1913 } = {}) {
  const rnd = seeded('tree-' + key), leaf = seeded('leaf-' + key), kind = Math.floor(leaf() * 5);
  const bark = rgb(rnd.pick([0x715745, 0x544638, 0x766155]));
  const leaves = rgb(year === 1898 ? [0xbc792b, 0xd3a346, 0x9c7438][kind % 3] : [0x697d36, 0x576c37, 0x869044, 0x778446, 0x536635][kind]);
  const spread = Math.sqrt(wide);
  const cluster = ([a, b, c], scale = 1) => {
    const color = shade(leaves, leaf.range(.77, 1.18)), radius = h * leaf.range(.08, .15) * spread * scale, ring = [];
    const turn = detailed ? leaf() * Math.PI : 0;
    for (let i = 0; i < 6; i++) {
      const angle = turn + i * Math.PI / 3, d = radius * leaf.range(.8, 1.2);
      ring.push([a + Math.cos(angle) * d * spread, b + radius * leaf.range(-.4, .4), c + Math.sin(angle) * d * spread]);
    }
    for (let i = 0; i < 6; i++) {
      const p = ring[i], q = ring[(i + 1) % 6], uv = [[0, 0], [3, 0], [1, 3]];
      m.face([q, p, [a, b + radius * 1.3, c]], uv, L.paint, color);
      m.face([p, q, [a, b - radius, c]], uv, L.paint, color, .7);
    }
  };
  let first = 0; for (let i = 0; i < forks; i++) first += .76 ** i; // the limbs add up to the height, however often they divide
  first = h * .8 / first;
  const grow = (p, [a, b, c], long, r, depth) => {
    const bend = () => rnd.range(-.12, .12), half = long / 2; // each limb bends a little on the way
    const q = [p[0] + a * half, p[1] + b * half, p[2] + c * half], end = [q[0] + (a + bend()) * half, q[1] + (b + .1) * half, q[2] + (c + bend()) * half];
    if (depth < 2) {
      m.beam(p, q, r * 2, L.paint, bark);
      m.beam(q, end, r * 1.7, L.paint, bark);
    } else if (bare || depth < 4) m.beam(p, end, r * 1.9, L.paint, bark);
    if (!bare && (depth === 2 || depth === 3)) {
      if (detailed) {
        // Break up the silhouette of the trees closest to the photographic
        // lenses. Leaf randomness stays independent of the branching.
        cluster(end, .8);
        for (let i = 0; i < 5; i++) {
          const a = i * 2.4, r = h * .077 * wide;
          cluster([end[0] + Math.cos(a) * r, end[1] + h * leaf.range(-.105, .07), end[2] + Math.sin(a) * r], .56);
        }
      } else cluster(end);
    }
    if (depth === forks) return;
    const turn = rnd() * Math.PI * 2, n = depth < 2 ? 3 : 2 + (rnd() < .4);
    for (let i = 0; i < n; i++) {
      const s = turn + i * Math.PI * 2 / n, t = rnd.range(.35, .75) * wide, d = [a + Math.cos(s) * t, b * .85 + rnd.range(.05, .4), c + Math.sin(s) * t], l = Math.hypot(...d);
      grow(end, d.map(v => v / l), (depth ? long : first) * rnd.range(.62, .9), r * .58, depth + 1);
    }
  };
  const l = Math.hypot(lean[0], 1, lean[1]);
  grow([x, y - .5, z], [lean[0] / l, 1 / l, lean[1] / l], h * .24, h * .021 * Math.min(1, spread), 0);
}
