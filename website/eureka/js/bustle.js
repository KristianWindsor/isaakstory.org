// The everyday town on its feet: people who walk along the shops, teams that nod, stamp and move up, and the
// wagons in the photographs, which are back on their marks whenever the camera gets there.
import * as THREE from 'three';
import { distanceToEdge, inside, lerp, seeded, smooth } from './kit.js';
import { RIGS } from './figures.js';
import { hits, turning } from './players.js';

const PULL = 4.2, HURRY = 9; // feet per second: a team at a walk and at a trot
const around = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * The way round for a wagon: straight on, a half turn, back alongside and another half turn to where it stood.
 * `on` and `back` are how far it goes past its mark either way, and `wide` is the width of the turn.
 */
export function circuit({ x, z, dx, dz }, { left = false, wide = 34, on = 12, back = 0 }) {
  const r = wide / 2, side = left ? -1 : 1, out = [], at = (u, v) => out.push([x + dx * u - dz * v * side, z + dz * u + dx * v * side]);
  at(0, 0);
  if (on) at(on, 0);
  for (let i = 1; i <= 12; i++) { const a = Math.PI * i / 12; at(on + r * Math.sin(a), r - r * Math.cos(a)); }
  at(-back, wide);
  for (let i = 1; i <= 12; i++) { const a = Math.PI * i / 12; at(-back - r * Math.sin(a), r + r * Math.cos(a)); }
  if (back) at(0, 0);
  const path = out, run = [0];
  for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return { path, ds: run, total: run.at(-1) };
}

/** The ground that a wagon and its team pass over, as places with a direction. */
export function sweep(q, round) {
  const out = [], both = (x, z, dx, dz) => out.push([x - dx * .5, z - dz * .5, dx, dz], [x + dx * 8, z + dz * 8, dx, dz]);
  if (round.up) for (let u = 0; u < round.up + 4; u += 4) both(q.x - q.dx * Math.min(u, round.up), q.z - q.dz * Math.min(u, round.up), q.dx, q.dz);
  else {
    const { path } = circuit(q, round);
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = path[i], [c, d] = path[i + 1], l = Math.hypot(c - a, d - b);
      if (l < .01) continue;
      for (let s = 0; s < l; s += 6) both(a + (c - a) * s / l, b + (d - b) * s / l, (c - a) / l, (d - b) / l);
    }
  }
  return out;
}

export class Bustle {
  constructor(life) {
    this.life = life;
    this.random = seeded('bustle' + life.survey.year);
    this.calm = 0;     // 0 while a photograph is open, 1 when the town is about its business
    this.rigs = [];
    this.walkers = [];
  }

  /** Wagons of a photograph that drive a round, or back up a little and pull forward again. */
  rounds(scene, rigs) {
    for (const round of scene.rounds || []) {
      const q = rigs[round.rig];
      if (q) Object.assign(q, { mark: { x: q.x, z: q.z, dx: q.dx, dz: q.dz }, course: round.up ? { up: round.up, total: 2 * round.up } : circuit(q, round), s: 0, speed: 0, wait: this.random.range(0, 14) });
    }
    for (const q of rigs) if (q.course) this.rigs.push(q);
  }

  /** Find each of the everyday people a stretch to walk up and down. */
  stretches() {
    const { life, random } = this, crowd = ['man', 'farmer', 'woman', 'child'].flatMap(name => (life.lists.get(name) || []).map(q => ({ q, name }))), taken = [];
    const rigs = life.placed.filter(p => p.long > 4), free = (x, z) => ![[0, 0], [.9, 0], [-.9, 0], [0, .9], [0, -.9]].some(([a, b]) => life.site.at(x + a, z + b, true))
      && !life.clearings.some(poly => inside(poly, x, z)) && !life.inTraffic(x, z) && life.posts.every(([a, b]) => Math.hypot(a - x, b - z) > 4) && !life.rooted.some(q => Math.abs(q.x - x) < 40 && Math.abs(q.z - z) < 40 && hits(q, x, z, .8))
      && rigs.every(p => { const a = x - p.x, b = z - p.z; return Math.abs(a * p.dx + b * p.dz) > p.long / 2 + 1 || Math.abs(b * p.dx - a * p.dz) > p.wide / 2 + .4; });
    const far = (a, b, me) => crowd.every(({ q }) => q === me || distanceToEdge([a, b], q.x, q.z, false) > 1.5) && taken.every(([c, d]) => Math.min(distanceToEdge([a, b], ...c, false), distanceToEdge([a, b], ...d, false), distanceToEdge([c, d], ...a, false), distanceToEdge([c, d], ...b, false)) > 1.5);
    for (const { q } of crowd) {
      if (random() < .22) continue;
      const most = q.along ? 26 : 9;
      let best = null;
      for (let i = 0; i < (q.along ? 1 : 5); i++) {
        const [dx, dz] = q.along || [Math.cos(i * 1.9 + q.x), Math.sin(i * 1.9 + q.x)], ends = [-1, 1].map(s => { let d = 0; while (d < most && free(q.x + dx * s * (d + 1.2), q.z + dz * s * (d + 1.2))) d += 1.2; return s * d; });
        while (ends[1] - ends[0] > 5) {
          const [a, b] = ends.map(d => [q.x + dx * d, q.z + dz * d]);
          if (far(a, b, q)) { if (!best || ends[1] - ends[0] > best.long) best = { path: [a, b], long: ends[1] - ends[0], s: -ends[0] }; break; }
          ends[0] *= .8; ends[1] *= .8;
        }
      }
      if (!best) continue;
      taken.push(best.path);
      Object.assign(q, best, { goal: best.s, yaw: Math.atan2(q.dz, q.dx), speed: 0, gait: random.range(2.5, 4), wait: random.range(0, 7), phase: random() * 6 });
      this.walkers.push(q);
    }
  }

  /** The seconds that everybody has to get to the picture, once it is known which one. */
  away(q) { return q.course ? q.course.up ? Math.min(q.s, q.course.total - q.s) : q.s ? q.course.total - q.s : 0 : 0; }
  punctual(scene, seconds) { return this.rigs.every(q => q.photo !== scene || q.flying || q.claimed || this.away(q) * 1.2 <= HURRY * Math.max(0, seconds - .2)); }

  update(dt, due, seen, eye, low) {
    const calm = due ? smooth(0, .8, due.left) : 1, was = this.calm;
    if (due && !due.left) this.calm = 0;
    else if (dt) this.calm = Math.min(calm, this.calm + dt * 1.6);
    const fresh = due && due.scene !== this.due?.scene, before = fresh || !this.due ? due?.left : this.due.left;
    if (dt && !this.begun) { this.begun = true; for (const q of this.rigs) if (this.random() < .7) q.s = this.random() * q.course.total; }
    for (const q of this.rigs) {
      if (q.flying || q.claimed) continue;
      const from = q.s, mine = due?.scene === q.photo;
      if (mine) {
        if (!due.left) q.s = 0;
        else {
          const hidden = fresh && !seen(due.scene), togo = this.away(q);
          if (fresh && (hidden || togo * 1.2 > HURRY * Math.max(0, due.left - .2))) q.s = (q.course.total - Math.min(PULL * Math.max(0, due.left - .2) / 1.2, q.course.total * .8) * (q.course.up ? Math.min(1, q.course.up / 12) : 1)) % q.course.total;
          else if (togo && before > due.left) {
            const part = Math.min(1, 1.2 * (before - due.left) / Math.max(before - due.left, before - .15)), back = q.course.up && q.s < q.course.up;
            q.s = back ? q.s * (1 - part) : q.course.total - togo * (1 - part);
          }
        }
      } else if (dt && !(due && !due.left) && (q.s || !due || q.course.up)) this.drive(q, dt, eye, low); // nobody sets out on a long round while the camera flies off, as it may turn back
      this.place(q, fresh && mine ? 0 : q.s - from, dt);
    }
    if (dt && this.calm) for (const q of this.walkers) if (!q.flying) this.walk(q, dt, eye, low);
    if (this.calm !== was || this.rigs.length || dt && this.walkers.length) this.stir();
    this.due = due;
  }

  /** A wagon on its round. It rests at its mark, and pulls up for whoever stands in the way. */
  drive(q, dt, eye, low) {
    if ((q.wait -= dt) > 0) { q.speed = 0; return; }
    const { course } = q, a = low ? (eye.x - q.x) * q.dx + (eye.z - q.z) * q.dz : 99, b = low ? (eye.z - q.z) * q.dx - (eye.x - q.x) * q.dz : 0;
    const blocked = a > -8 && a < 24 && Math.abs(b) < 6, stop = course.up && q.s < course.up ? course.up : course.total;
    q.speed = Math.max(0, Math.min(q.speed + dt * 1.8, course.up ? 1.9 : PULL, Math.sqrt(Math.max(0, stop - q.s) * 2.4) + .12, blocked ? q.speed - dt * 7 : 99));
    q.s += q.speed * dt;
    if (stop - q.s > .05) return;
    q.s = stop % course.total;
    q.speed = 0;
    q.wait = this.random.range(4, stop === course.total ? 16 : 9);
  }

  place(q, moved, dt) {
    const { life } = this, { mark, course } = q, long = RIGS[q.name].long;
    if (!q.s) Object.assign(q, mark);
    else if (course.up) { const u = q.s < course.up ? q.s : course.total - q.s; Object.assign(q, mark, { x: mark.x - mark.dx * u, z: mark.z - mark.dz * u }); }
    else {
      const [x, z] = life.where(course, q.s), a = life.where(course, q.s + long * .4), b = life.where(course, q.s - long * .25), l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      // Straight at the mark, however the round bends there
      const near = smooth(9, 0, Math.min(q.s, course.total - q.s)), yaw = Math.atan2(a[1] - b[1], a[0] - b[0]), turn = yaw + around(yaw, Math.atan2(mark.dz, mark.dx)) * near;
      Object.assign(q, { x, z, dx: Math.cos(turn), dz: Math.sin(turn) });
    }
    const ahead = q.s < course.up ? -moved : moved;
    q.rolled = (q.rolled || 0) + (Math.abs(moved) < 30 ? ahead : 0);
    q.stepping = lerp(q.stepping || 0, dt ? Math.min(1, Math.abs(moved) / dt / 2.2) : 0, dt ? Math.min(1, dt * 7) : 1);
    q.m = life.pose(q.x, q.z, q.dx, q.dz, long, q.lift).clone();
    q.mesh.setMatrixAt(q.index, q.m);
    q.mesh.instanceMatrix.needsUpdate = true;
  }

  walk(q, dt, eye, low) {
    const { life, random } = this, [a, b] = q.path, togo = q.goal - q.s, way = Math.sign(togo) || 1, ux = (b[0] - a[0]) / q.long, uz = (b[1] - a[1]) / q.long;
    const heading = Math.atan2(uz * way, ux * way), blocked = low && Math.hypot(q.x + ux * way * 2 - eye.x, q.z + uz * way * 2 - eye.z) < 3.4;
    if ((q.wait -= dt) > 0 || blocked) q.speed *= Math.exp(-dt * 8);
    else if (Math.abs(togo) < .1) {
      q.wait = random.range(1.5, 9);
      q.rest = random() < .6 ? heading + random.pick([-1, 1]) * random.range(1, 2) : null; // turn to the window or the street
      do q.goal = random() * q.long; while (Math.abs(q.goal - q.s) < Math.min(4, q.long * .4));
    } else {
      const turn = around(q.yaw, heading);
      q.yaw += turning(turn, dt, 6);
      q.speed = Math.min(q.speed + dt * 5, q.gait, Math.sqrt(Math.abs(togo) * 5) + .1) * (Math.abs(turn) > 1.2 ? 0 : 1);
    }
    if (q.wait > 0 && q.rest != null) q.yaw += turning(around(q.yaw, q.rest), dt, 2.5);
    const moved = Math.min(Math.abs(togo), q.speed * dt * this.calm);
    q.s += moved * way;
    q.phase += moved * 1.9;
    q.stepping = lerp(q.stepping || 0, Math.min(1, q.speed / 2.4), Math.min(1, dt * 9));
    Object.assign(q, { x: a[0] + ux * q.s, z: a[1] + uz * q.s, dx: Math.cos(q.yaw), dz: Math.sin(q.yaw) });
    q.mesh.setMatrixAt(q.index, life.pose(q.x, q.z, q.dx, q.dz, 1, q.lift, q.size));
    q.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Tell the graphics card how each of them moves: how far the legs swing and where in the step, how far the wheels have rolled, and how restless it is. */
  stir() {
    for (const mesh of this.life.lively) {
      const a = mesh.geometry.attributes.stir;
      mesh.userData.list.forEach((q, i) => a.setXYZW(i, (q.stepping || 0) * this.calm, q.phase ?? (q.rolled || 0) * 1.28, q.rolled || 0, this.calm));
      a.needsUpdate = true;
    }
  }
}

