// Everything besides buildings that can be knocked loose: people, horses, wagons,
// cars, trees, poles, fences and tanks. They all follow the rules in this file.
//
// A thing has a place (x, z), a direction (dx, dz) and a `mass`, where an average
// building is 1. `half` and `width` are its footprint for a ride, `circle` is its
// radius if it is round, and `tall` is what a jump must clear. `feet` lists several
// footprints. Traffic and people take theirs from RIGS.
// `boxes` are what it collides with: [along, up, across, length, height, width],
// each centre first, in feet from its foot. Without them the drawing is measured.
// `lift` is how far above the ground it stands.
// `toggle(loose)` takes it out of the standing town and puts it back.
// `pieces` come apart in a crash. Without them the thing stays whole.
// A piece is drawn from a `range` of a batch, an instance (`mesh`, `index`), or
// by its own `model(life, body)`. `floor` is the outline of an open underside.
import * as THREE from 'three';
import { figure, RIGS, detail } from './figures.js';
import { clamp, rgb } from './kit.js';

/** What is as heavy as a house also hits like one. */
export const HEAVY = .7;
const PERSON = .06, WAGON = .35;
/** Rigs by the names of RIGS. The cars of 2026 weigh as much as a wagon. */
const MASS = { person: PERSON, horse: .17, ox: .22, saddle: .17, buggy: .2, auto: .3, boxcar: .8, coach: 1, engine: 1.5 };

export const massOf = thing => thing.mass ?? (thing.person ? PERSON : MASS[thing.name] ?? WAGON);
/** The mass of a solid block. Tanks and stacks of lumber count like the walls of a building. */
export const bulk = (long, tall, wide) => clamp(Math.cbrt(long * tall * wide / 14000), .15, 1.5);

/** A post, a pole or anything else on one foot. `r` is what a ride runs into. */
export const post = (x, z, r, tall, mass, more) => ({
  x, z, dx: 1, dz: 0, half: r, width: r, tall, mass, boxes: [[0, tall / 2, 0, r * 2, tall, r * 2]], ...more,
});
/** A tree `tall` feet high, with a crown `wide` feet across. A sapling is as light as a sign. */
export const tree = (x, z, r, tall, wide) => post(x, z, r, tall, clamp(.55 * (tall / 60) ** 1.3, .05, .9), {
  boxes: [[0, tall * .2, 0, r * 2, tall * .4, r * 2], [0, tall * .66, 0, wide, tall * .56, wide]],
});
/** A round tank. */
export const drum = (x, z, across, tall) => post(x, z, across / 2, tall, bulk(across, tall, across), {
  circle: across / 2, boxes: [[0, tall / 2, 0, across * .9, tall, across * .9]],
  floor: [Array.from({ length: 28 }, (_, i) => [x + Math.cos(i * Math.PI / 14) * across * .49, z + Math.sin(i * Math.PI / 14) * across * .49])],
});
/** Does it move about by itself? */
const roams = thing => !!(thing.path || thing.round || thing.course);

/** One part of a rig: the wagon, a horse or whoever holds the reins. It goes where the rig goes. */
class Piece {
  constructor(rig, part) {
    Object.assign(this, { rig, part, u: part.u, v: part.v, boxes: part.boxes, person: part.what === 'person' });
    this.mass = part.what === 'rig' ? massOf(rig) : MASS[part.what];
  }
  get x() { return this.rig.x + this.rig.dx * this.u - this.rig.dz * this.v; }
  get z() { return this.rig.z + this.rig.dz * this.u + this.rig.dx * this.v; }
  get dx() { return this.rig.dx; }
  get dz() { return this.rig.dz; }
  get lift() { return this.rig.lift; }
  /** The whole rig is posed once, where it was hit. Every piece takes its share. */
  get range() { return { ...this.part, mesh: this.rig.posed }; }
}

const cast = new Map();
/** Where one kind of rig comes apart, with a box round each part. A Model T of 1913 isn't one of 1921, and a phone draws fewer sides. */
function partsOf(name) {
  const key = [name, detail.year, detail.coarse].join();
  if (!cast.has(key)) {
    const parts = [{ what: 'rig', u: 0, v: 0, start: 0, firstIndex: 0 }], m = figure(name, true, undefined, parts);
    parts.forEach((p, i) => {
      p.count = (parts[i + 1]?.start ?? m.n) - p.start;
      p.indices = (parts[i + 1]?.firstIndex ?? m.m) - p.firstIndex;
      const box = new THREE.Box3(), v = new THREE.Vector3();
      for (let k = p.start; k < p.start + p.count; k++) {
        v.fromArray(m.pos, k * 3);
        // The pole of a wagon or sled reaches out between the horses. Leave it out of the box.
        if (p.what !== 'rig' || !(parts.length > 1 || RIGS[name].wheels.length) || Math.abs(v.x) < 6.3) box.expandByPoint(v);
      }
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(v);
      p.boxes = [[c.x - p.u, c.y, c.z - p.v, s.x, s.y, s.z]];
    });
    cast.set(key, parts.filter(p => p.count));
  }
  return cast.get(key);
}

const isRig = thing => !thing.person && !!RIGS[thing.name]?.build;
/** What comes apart when this is hit. */
export function piecesOf(thing) {
  if (!isRig(thing)) return thing.pieces || [thing];
  return partsOf(thing.name).filter(p => !(p.what === 'horse' && thing.unhitched?.has(p.v))).map(p => new Piece(thing, p));
}

/** Take a thing out of the standing town, or put it back. */
export function setLoose(life, thing, loose) {
  thing.flying = loose;
  if (isRig(thing)) unhitch(life, thing, loose);
  thing.toggle?.(loose);
}

/** Draw a rig by itself in the town's own feet, and take the shared instance or parked model out of sight. */
function unhitch(life, rig, loose) {
  const { mesh, index, parked } = rig;
  if (loose) {
    rig.posed = new THREE.Mesh(figure(rig.name, true).geometry(), life.plain);
    rig.posed.geometry.applyMatrix4(life.pose(rig.x, rig.z, rig.dx, rig.dz, RIGS[rig.name].long, rig.lift));
    tint(rig.posed.geometry, rig);
  } else rig.posed = null;
  if (parked) parked.visible = !loose;
  else if (loose) {
    rig.stood = new THREE.Matrix4();
    mesh.getMatrixAt(index, rig.stood);
    rig.m = new THREE.Matrix4().makeScale(0, 0, 0);
    mesh.setMatrixAt(index, rig.m);
  } else {
    rig.m = rig.stood;
    mesh.setMatrixAt(index, rig.stood);
  }
  if (!parked) mesh.instanceMatrix.needsUpdate = true;
}

/** Bake the color of one instance into the vertices that take it. */
function tint(geometry, { mesh, index, parked, own }) {
  const c = new THREE.Color();
  let color = rgb(own);
  if (!parked) {
    mesh.getColorAt(index, c);
    color = [c.r, c.g, c.b].map(v => v ** (1 / 2.2)); // the shader raises the vertex color to 2.2
  }
  const a = geometry.attributes.tint.array;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] === 255) for (let j = 0; j < 3; j++) a[i + j] = Math.min(255, a[i + j] * color[j]);
  }
}

/** Boxes that share one place, with their common centre. */
export function balance(boxes) {
  let volume = 0, x = 0, y = 0, z = 0;
  for (const q of boxes) {
    const weight = Math.max(1, q.w * q.d * q.h);
    volume += weight;
    x += weight * q.x;
    y += weight * q.y;
    z += weight * q.z;
  }
  x /= volume;
  y /= volume;
  z /= volume;
  const radius = Math.max(...boxes.map(q => Math.hypot(q.x - x, q.z - z) + Math.hypot(q.w, q.d, q.h) / 2));
  return { x, y, z, volume, radius, boxes };
}

/** A box round the drawing of a thing, along its own direction. */
function measure(range, x, z, dx, dz, base) {
  const p = range.mesh.geometry.attributes.position, box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = range.start; i < range.start + range.count; i++) {
    const a = p.getX(i) - x, b = p.getZ(i) - z;
    box.expandByPoint(v.set(a * dx + b * dz, Math.max(0, p.getY(i) - base), b * dx - a * dz));
  }
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(v);
  return [[c.x, c.y, c.z, Math.max(.4, s.x), Math.max(.4, s.y), Math.max(.4, s.z)]];
}

/** The collision plan of one piece of a thing, like the one of a building. */
export function thingPlan(thing, piece, height) {
  const { x, z, dx = 1, dz = 0, lift = 0, person } = piece, base = height(x, z) + lift, angle = Math.atan2(dz, dx);
  const tall = piece.tall || (piece.name === 'child' ? 4 : 5.9);
  const list = piece.boxes ?? (person ? [[0, tall / 2, 0, 1.4, tall, 1.4]] : measure(piece.range, x, z, dx, dz, base));
  const plan = balance(list.map(([u, y, v, w, h, d]) => ({ x: x + u * dx - v * dz, y: base + y, z: z + u * dz + v * dx, w, h, d, angle })));
  return Object.assign(plan, { thing, piece, person, mass: massOf(piece), h: 2 * (plan.y - base) });
}

/** Finds what stands near a flying body. */
export class Surroundings {
  constructor(life) {
    this.life = life;
    this.cells = new Map();
    this.roamers = [];
    this.known = life.fixtures.length; // neighbors who run out later come after these
    for (const thing of [...life.actors, ...life.fixtures]) {
      if (roams(thing)) { this.roamers.push(thing); continue; }
      const key = this.key(thing.x, thing.z);
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(thing);
    }
  }
  key(x, z) { return Math.floor(x / 64) * 4096 + Math.floor(z / 64); }
  *near(x, z, reach) {
    const wide = reach + 30, close = q => !q.flying && !(q.claimed && !q.parked)
      && Math.abs(q.x - x) < reach + (q.half || 8) && Math.abs(q.z - z) < reach + (q.half || 8);
    for (let a = x - wide; a < x + wide + 64; a += 64) for (let b = z - wide; b < z + wide + 64; b += 64) {
      for (const q of this.cells.get(this.key(a, b)) || []) if (close(q)) yield [q, false];
    }
    for (const q of this.roamers) if (close(q)) yield [q, true];
    const { fixtures } = this.life;
    for (let i = this.known; i < fixtures.length; i++) if (close(fixtures[i])) yield [fixtures[i], true];
  }
}
