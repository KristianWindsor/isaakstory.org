// Buildings that have left their lots, and those of them that other visitors have knocked loose. Whoever hits a
// building works out where it flies and reports it (others.js). Everyone else only shows it, a moment late, by the
// clock of that ride, so that it goes up just as the car arrives. Whoever hits it next takes over.
import * as THREE from 'three';
import { Frame, bounds, clamp, gridAngle } from './kit.js';
import { wallHeight } from './buildings.js';
import { Burst } from './commotion.js';
import { FlyingMesh } from './loose.js';
import { balance } from './things.js';
import { GRAVITY } from './town-physics.js';

// All times are in milliseconds.
const REPORT = 100;  // about how far apart the reports of something that moves are
const COAST = 150;   // how long it flies on without news

const round = (v, places) => +v.toFixed(places);

// Use a separate oriented collision box for each wing. Include the roof
// in the effective height, but leave small details like steps to the mesh.
export function collisionPlan(b, index) {
  const plan = balance(b.parts.map(part => {
    const angle = gridAngle(part.poly), frame = new Frame(angle);
    const [left, near, right, far] = bounds(frame.poly(part.poly));
    const [x, z] = frame.from((left + right) / 2, (near + far) / 2);
    const h = part.porch ? 9 : wallHeight(b, part) + 2;
    return { x, y: b.spot.y + h / 2, z, w: right - left, d: far - near, h, angle };
  }));
  const mass = clamp(Math.cbrt(plan.volume / 14000), .72, 1.62);
  return Object.assign(plan, { index, mass, h: 2 * (plan.y - b.spot.y) });
}

/** A building off its lot. It follows `body`, which is a rigid body or somebody else's House. */
export class FlyingBuilding extends FlyingMesh {
  constructor(town, body) {
    const { index } = body.plan;
    super(town, body, town.ranges[index], town.survey.buildings[index].parts.map(p => p.poly));
    town.site.displaced.add(index);
    this.quiet = 0;
    this.movingShadow(true);
  }

  movingShadow(moving) {
    const { flying } = this.parent;
    if (flying.has(this) === moving) return false;
    for (const mesh of this.children) mesh.castShadow = !moving;
    if (moving) flying.add(this);
    else flying.delete(this);
    return true;
  }

  /** Follow the pose on this page, whoever owns the building. Return true
   *  only when the fixed shadow needs adding or removing. A short pause
   *  between reports or at the top of a bounce isn't a landing. */
  move(dt) {
    const { position, quaternion } = this.body;
    const still = this.position.equals(position) && turn.copy(quaternion).equals(this.quaternion);
    this.quiet = still ? this.quiet + dt : 0;
    this.update();
    return this.movingShadow(this.quiet < .25);
  }

  restore() {
    this.parent.flying.delete(this);
    this.parent.site.displaced.delete(this.body.plan.index);
    super.restore();
  }
}
const turn = new THREE.Quaternion();

/** What to report of a building: its number, center, rotation and velocity. */
export function stateOf({ plan, position: p, quaternion: q, velocity: v }) {
  return [plan.index, ...[p.x, p.y, p.z].map(n => round(n, 2)), ...[q.x, q.y, q.z, q.w].map(n => round(clamp(n, -1, 1), 4)),
    ...[v.x, v.y, v.z].map(n => round(n, 1))];
}

/**
 * Where something is along one axis, `t` seconds after it was at `p` with the velocity `v` and `span` seconds before it
 * is at `q` with the velocity `w`. It falls with `g`. If the two don't fit together, it has hit something in between,
 * and the two paths tell when. `kink` is that moment, if there is one.
 */
export function between(p, v, q, w, t, span, g = 0) {
  // With the fall taken out, only straight lines remain.
  const end = q + g * span * span / 2, out = w + g * span, meet = (end - p - out * span) / (v - out);
  const kink = Math.abs(v - out) > 3 && meet > 0 && meet < span ? meet : null;
  const line = kink === null ? p + (end - p) * t / span : t < kink ? p + v * t : end - out * (span - t);
  return { at: line - g * t * t / 2, kink, blow: out - v };
}

/** The reports of a building by one rider: [time, x, y, z, qx, qy, qz, qw, vx, vy, vz], by the clock of the ride. */
class Stream {
  constructor(owner) {
    this.owner = owner; // the number of the ride
    this.reports = [];
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.velocity = new THREE.Vector3();
    this.next = new THREE.Quaternion();
  }

  hear(report) {
    const { reports } = this, last = reports.at(-1);
    if (last?.[0] >= report[0]) return;
    reports.push(report);
    if (reports.length > 200) reports.shift(); // nobody shows it
  }

  /** Has the ride come to the point where this begins? */
  begun(time) { return time !== undefined && time >= this.reports[0]?.[0]; }

  /** Work out where the building is, and return how hard it has hit the ground since the last time. */
  seek(time) {
    const { reports, position, quaternion, velocity } = this;
    while (reports[1]?.[0] <= time) reports.shift();
    const [a, b] = reports, [, x, y, z, ...rest] = a, [vx, vy, vz] = rest.slice(4);
    quaternion.fromArray(rest).normalize();
    velocity.set(vx, vy, vz);
    const resting = !vx && !vy && !vz;
    if (!b) {
      const t = Math.min(Math.max(0, time - a[0]), COAST) / 1000, g = Math.abs(vy) > 4 ? GRAVITY : 0;
      position.set(x + vx * t, y + vy * t - g * t * t / 2, z + vz * t);
      this.stale = !resting && time > a[0] + COAST;
      return 0;
    }
    // Nothing is reported while it lies still. It lay there until shortly before the next report.
    const from = resting ? Math.max(a[0], b[0] - REPORT) : a[0], span = (b[0] - from) / 1000, t = Math.max(0, time - from) / 1000;
    const fall = between(y, vy, b[2], b[9], t, span, GRAVITY);
    position.set(between(x, vx, b[1], b[8], t, span).at, fall.at, between(z, vz, b[3], b[10], t, span).at);
    quaternion.slerp(this.next.fromArray(b, 4).normalize(), t / span);
    velocity.lerp({ x: b[8], y: b[9], z: b[10] }, t / span);
    this.stale = false;
    if (fall.kink === null || t < fall.kink || this.felt === b) return 0;
    this.felt = b;
    return fall.blow;
  }
}

/** A building that somebody else has knocked loose. The model and the physics take its place from here. */
class House {
  constructor(plan) {
    this.plan = plan;
    this.model = null; // while the town is calm
    this.mass = plan.mass;
    this.boundingRadius = plan.radius;
    this.position = new THREE.Vector3(plan.x, plan.y, plan.z);
    this.quaternion = new THREE.Quaternion();
    this.velocity = new THREE.Vector3();
    // How far it is shown from where it should be. This wears off.
    this.slip = new THREE.Vector3();
    this.twist = new THREE.Quaternion();
  }

  /** Follow these reports from now on, without a leap unless they are far off. */
  follow(stream, time) {
    this.stream = stream;
    stream.seek(time);
    this.slip.subVectors(this.position, stream.position);
    this.twist.copy(stream.quaternion).invert().premultiply(this.quaternion);
    if (this.slip.length() > 120) this.settle();
  }

  settle() {
    this.slip.set(0, 0, 0);
    this.twist.identity();
  }

  update(dt, time) {
    const { stream, slip, twist, position, quaternion } = this;
    if (time === undefined) return 0; // the ride has gone, and the service is about to say what becomes of this
    const stale = stream.stale;
    let blow = stream.seek(time);
    if (stale && !stream.stale) { this.follow(stream, time); blow = 0; }
    const left = Math.exp(-6 * dt);
    slip.multiplyScalar(slip.lengthSq() > 1e-4 ? left : 0);
    twist.slerp(STRAIGHT, 1 - left);
    position.addVectors(stream.position, slip);
    quaternion.multiplyQuaternions(twist, stream.quaternion);
    this.velocity.copy(stream.velocity);
    return blow;
  }
}
const STRAIGHT = new THREE.Quaternion();

/** All that others have done to a town. The visitor's own crash (crash.js) is `mine` while it lasts. */
export class Wreckage {
  constructor(life) {
    this.life = life;
    this.houses = new Map(); // by building number
    this.next = new Map();   // who has just hit a building, until the moment is there to show it
    this.effects = [];
    this.mine = null;
    this.calm = false;
    this.returned = false;   // has a building come back that somebody may be standing in?
    this.t = this.dustAt = 0;
  }

  get plans() { return this.all ??= this.life.survey.buildings.map(collisionPlan); }

  /** A building has changed hands. The owner is the number of a ride, or 0 if the building goes home. */
  hand(index, owner) {
    if (!this.plans[index]) return;
    this.next.delete(index);
    if (owner) { this.next.set(index, new Stream(owner)); return; }
    const model = this.mine?.give(index) ?? this.houses.get(index)?.model;
    this.houses.delete(index);
    if (model) this.goHome(model);
  }

  goHome(model) {
    model.visible = true;
    model.restore();
    this.returned = this.changed = true;
  }

  hear(index, report) {
    // A building that the visitor has just hit has no stream any more. What its last owner still says is out of date.
    (this.next.get(index) ?? this.houses.get(index)?.stream)?.hear(report);
  }

  /** The visitor has knocked it loose from its lot, whatever the others have done to it. */
  forget(index) {
    this.next.delete(index);
    this.houses.delete(index);
  }

  /** The visitor has hit somebody else's building. Hand over the model, which follows `body` from now on. */
  give(index, body) {
    const { model } = this.houses.get(index);
    this.forget(index);
    model.body = body;
    return model;
  }

  /** Somebody else has it now, and that moment has come. */
  take(index, stream, ride, notice) {
    let house = this.houses.get(index);
    const model = this.mine?.give(index);
    if (!house) {
      this.houses.set(index, house = new House(this.plans[index]));
      if (model) {
        // It has been flying by the visitor's own reckoning.
        house.position.copy(model.body.position);
        house.quaternion.copy(model.body.quaternion);
        house.model = model;
        model.body = house;
      }
    }
    house.follow(stream, ride.time);
    if (house.model || this.calm) return;
    // It stood on its lot until now.
    house.settle();
    this.show(house);
    const { x, z, radius } = house.plan, { motion } = ride;
    if (!stream.velocity.length() || stream.position.distanceTo(house.position) > 25) return;
    // Did the ride hit it, or another building?
    if (Math.hypot(motion.x - x, motion.z - z) > radius + 30) { notice('land', x, z); return; }
    this.effects.push(new Burst(this.life, x, this.life.h(x, z), z, motion.car));
    notice('crash', x, z);
  }

  show(house) {
    house.model = new FlyingBuilding(this.life.town, house);
    this.changed = true;
  }

  /** Once per frame, after the rides. With `calm`, the town stays as it was surveyed. `notice` hears of every blow. */
  update(dt, rides, calm = false, invalidateShadow = () => {}, notice = () => {}) {
    this.t += dt;
    if (calm !== this.calm) {
      this.calm = calm;
      for (const house of this.houses.values()) {
        if (!calm) this.show(house);
        else {
          this.goHome(house.model);
          house.model = null;
        }
      }
    }
    for (const [index, stream] of this.next) {
      const ride = rides.get(stream.owner);
      if (!stream.begun(ride?.time)) continue;
      this.next.delete(index);
      this.take(index, stream, ride, notice);
    }
    for (const house of this.houses.values()) {
      const blow = house.update(dt, rides.get(house.stream.owner)?.time), { position: p, model } = house;
      if (!model) continue;
      if (model.move(dt)) this.changed = true;
      if (blow > 32 && this.t >= this.dustAt) {
        this.dustAt = this.t + .12;
        const ground = this.life.h(p.x, p.z);
        if (p.y - ground < house.boundingRadius * 1.2) this.effects.push(new Burst(this.life, p.x, ground, p.z, false, true));
        notice('land', p.x, p.z);
      }
    }
    if (this.changed) {
      invalidateShadow();
      this.changed = false;
    }
    this.effects = this.effects.filter(effect => {
      effect.age = (effect.age || 0) + dt;
      if (effect.age < 1.8) effect.update(effect.age);
      else effect.dispose();
      return effect.age < 1.8;
    });
  }

  /** The others have gone, or can't be heard any more. Put back what is theirs, and keep what is the visitor's own. */
  clear() {
    for (const { model } of this.houses.values()) if (model) this.goHome(model);
    for (const effect of this.effects) effect.dispose();
    this.houses.clear();
    this.next.clear();
    this.effects = [];
  }
}

/** Every town has one, made when it's first needed. */
export const wreckageOf = life => life.wreckage ??= new Wreckage(life);
