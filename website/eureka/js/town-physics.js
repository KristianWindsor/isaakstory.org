// Rigid bodies live only for the current ride. Distances are feet, time is
// seconds. The masses, launch assistance and springiness are arcade tuning.
// Buildings, people and everything else in things.js share one set of rules.
// As in Rocket League, a blow sends something from the middle of the ride
// through its own middle, the ride hardly slows, and all of it bounces.
// What other visitors have knocked loose is a guest here. It moves as they report it,
// and everything of the visitor's own bounces off it. Once the ride hits a guest, it's
// the visitor's own.
import { Body, Box, Heightfield, Plane, Quaternion, SAPBroadphase, Vec3, World } from '../vendor/cannon-es-0.20.0.min.js';
import { LIGHT, keeps } from './motion.js';
import { HEAVY, piecesOf, thingPlan } from './things.js';

const STEP = 1 / 120;
export const GRAVITY = 64;
const FAST = 178; // the top speed of anything loose, in feet a second
const STANDING = 1, LOOSE = 2, BUMPER = 4, GROUND = 8, WALL = 16, GUEST = 32; // a wall belongs to a standing building
const ALL = STANDING | LOOSE | BUMPER | GROUND | WALL | GUEST;

/** The ground within a ride's limits, and a little past them. It takes a moment in 2026, so
 *  Riding prepares it on mounting and every crash of that ride shares it. */
export function landscape(height, { x0, x1, z0, z1 }) {
  // Cannon heightfields use local Z up. Turn the grid so its rows go north. The
  // spacing keeps a hydrant or a car within an inch or two of the drawn ground.
  const spacing = 20, west = Math.floor(x0 / spacing) - 8, south = Math.ceil(z1 / spacing) + 8;
  const across = Math.ceil(x1 / spacing) + 9 - west, deep = south - Math.floor(z0 / spacing) + 9;
  const rows = Array.from({ length: across }, (_, i) =>
    Array.from({ length: deep }, (_, j) => height((west + i) * spacing, (south - j) * spacing)));
  return { shape: new Heightfield(rows, { elementSize: spacing }), x: west * spacing, z: south * spacing };
}

// The actual plan and wall heights determine the collision boxes. Inset
// shared walls a little so touching shops don't launch each other at rest.
function standing(plan) {
  const body = new Body({
    mass: 0, position: new Vec3(plan.x, plan.y, plan.z),
    collisionFilterGroup: plan.thing ? STANDING : WALL, collisionFilterMask: LOOSE,
    linearDamping: .09, angularDamping: .28, sleepSpeedLimit: 1.7, sleepTimeLimit: .65,
  });
  const inset = plan.thing ? 0 : .45;
  for (const part of plan.boxes) {
    const extents = new Vec3(Math.max(inset || .15, part.w / 2 - inset), part.h / 2, Math.max(inset || .15, part.d / 2 - inset));
    const offset = new Vec3(part.x - plan.x, part.y - plan.y, part.z - plan.z);
    const rotation = body.quaternion.clone();
    rotation.setFromEuler(0, -part.angle, 0);
    body.addShape(new Box(extents), offset, rotation);
  }
  body.plan = plan;
  return body;
}

/** Do two bodies share any space? */
function overlap(a, b) {
  const place = (body, i) => [body.position.vadd(body.quaternion.vmult(body.shapeOffsets[i])), body.quaternion.mult(body.shapeOrientations[i])];
  return a.shapes.some((s, i) => {
    const [p, q] = place(a, i);
    return b.shapes.some((t, j) => {
      const [r, u] = place(b, j);
      return p.distanceTo(r) < s.boundingSphereRadius + t.boundingSphereRadius
        && s.convexPolyhedronRepresentation.findSeparatingAxis(t.convexPolyhedronRepresentation, p, q, r, u, new Vec3());
    });
  });
}

/** The widest a blow can send something off the ride's way, as the cosine of the angle: 70°. */
const WIDE = Math.cos(70 * Math.PI / 180);

/** Which way a blow sends what it hits at (x, z), as in Rocket League: along the line from the middle of the ride to
 *  its middle, less a third of that line's share of the ride's heading, so that a glancing blow sends it wider still.
 *  Without the ride's place, it goes the way the ride went. */
export function aim({ vx, vz, from, ahead }, x, z) {
  const speed = Math.hypot(vx, vz) || 1, ux = vx / speed, uz = vz / speed;
  if (!from) return [ux, uz];
  const along = (x - from.x) * ahead.x + (z - from.z) * ahead.z;
  const nx = x - from.x - .35 * along * ahead.x, nz = z - from.z - .35 * along * ahead.z, n = Math.hypot(nx, nz);
  if (n < 1e-6) return [ux, uz];
  if ((nx * ux + nz * uz) / n >= WIDE) return [nx / n, nz / n];
  const side = Math.sign(ux * nz - uz * nx) || 1, sine = Math.sqrt(1 - WIDE * WIDE);
  return [ux * WIDE - uz * sine * side, uz * WIDE + ux * sine * side];
}

/** Has the body moved by more than `feet`, or turned by more than 3°, since this was last true? */
const shifted = (body, feet) => {
  const { position, quaternion: { x, y, z, w }, spot } = body;
  if (spot && spot.position.distanceTo(position) <= feet
    && Math.abs(x * spot.x + y * spot.y + z * spot.z + w * spot.w) > .9997) return false;
  body.spot = { position: position.clone(), x, y, z, w };
  return true;
};

export class TownPhysics {
  /** `things` finds what stands near a place. `most` limits how many bodies may tumble before a chain reaction stops.
   *  `others` holds the buildings that others have knocked loose, each with its plan, position, quaternion and,
   *  while it is shown, a model. */
  constructor(plans, height, car, bounds, { things, others = new Map(), most = 48, land = landscape(height, bounds) } = {}) {
    this.height = height;
    this.plans = plans;
    this.things = things;
    this.others = others;
    this.guests = new Map(); // their bodies, by building number
    this.most = most;
    this.bodies = new Map(); // by building number, or by piece of a thing
    this.loose = new Map();
    this.pieces = new Map();
    this.events = [];
    this.rebounds = new Map();
    this.remainder = this.awake = 0;
    this.world = new World({ gravity: new Vec3(0, -GRAVITY, 0), allowSleep: true });
    this.world.broadphase = new SAPBroadphase(this.world);
    const { broadphase } = this.world, meets = broadphase.needBroadphaseCollision;
    broadphase.useBoundingBoxes = true;
    broadphase.needBroadphaseCollision = (a, b) => meets.call(broadphase, a, b) && !a.within?.has(b) && !b.within?.has(a);
    this.world.solver.iterations = 12;
    Object.assign(this.world.defaultContactMaterial, { friction: .29, restitution: .89 });
    const ground = new Body({ mass: 0, shape: land.shape, collisionFilterGroup: GROUND, collisionFilterMask: LOOSE });
    ground.position.set(land.x, 0, land.z);
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);
    // The ride already has finite travel limits. Keep loose houses in
    // reach by making those same limits elastic for the duration of play.
    const { x0, x1, z0, z1 } = bounds;
    for (const [x, z, yaw] of [[x0, 0, Math.PI / 2], [x1, 0, -Math.PI / 2], [0, z0, 0], [0, z1, Math.PI]]) {
      const side = new Body({ shape: new Plane(), collisionFilterGroup: GROUND, collisionFilterMask: LOOSE });
      side.position.set(x, 0, z);
      side.quaternion.setFromEuler(0, yaw, 0);
      this.world.addBody(side);
    }
    // Let the ride controller steer. The kinematic bumper can redirect
    // tumbling houses, including after they've come to rest.
    this.bumper = new Body({ type: Body.KINEMATIC, allowSleep: false, collisionFilterGroup: BUMPER, collisionFilterMask: LOOSE | GUEST });
    this.bumper.addShape(new Box(car ? new Vec3(car.reach || 5.6, 3.15, car.side ? car.side - .1 : 2.8) : new Vec3(3, 3.65, 1.2)));
    this.world.addBody(this.bumper);
    this.bumper.addEventListener('collide', e => this.deflect(e));
  }

  add(key, plan) {
    const body = standing(plan);
    body.key = key;
    this.bodies.set(key, body);
    this.world.addBody(body);
    return body;
  }

  getBody(index) {
    return this.bodies.get(index) || this.add(index, this.plans[index]);
  }

  /** The bodies of a thing: one, or several for a wagon with its team. */
  getThing(thing, moves) {
    if (!this.pieces.has(thing)) this.pieces.set(thing, piecesOf(thing));
    return this.pieces.get(thing).map(piece => {
      const old = this.bodies.get(piece);
      if (old && !moves) return old;
      if (old) this.world.removeBody(old);
      return this.add(piece, thingPlan(thing, piece, this.height));
    });
  }

  free(body, type = 'release') {
    const { mass } = body.plan;
    this.loose.set(body.key, body);
    this.dirty = true;
    body.collisionFilterGroup = LOOSE;
    body.collisionFilterMask = ALL;
    body.mass = mass;
    body.type = Body.DYNAMIC;
    body.updateMassProperties();
    body.wakeUp();
    body.freedAt = this.world.time;
    body.lastHit = body.lastBounce = -1;
    body.spot = null;
    body.addEventListener('collide', e => this.collide(body, e));
    this.events.push({ type, body });
    return body;
  }

  /** Somebody else has this building now, or it has gone home. */
  drop(index) {
    const body = this.loose.get(index);
    this.loose.delete(index);
    this.bodies.delete(index);
    this.world.removeBody(body);
    this.dirty = true;
  }

  /** What trembles on the same spot has come to rest. A building that lies on somebody else's may do so for good, and
   *  would be reported all that time. */
  settle(body) {
    const { time } = this.world;
    if (body.sleepState === Body.SLEEPING) body.spot = null;
    else if (shifted(body, .75)) body.stoodSince = time;
    else if (time - body.stoodSince > 2.5) body.sleep();
  }

  /** Wake what may have been lying on `body` or leaning against it. */
  rouse({ position, plan }) {
    for (const body of this.loose.values()) {
      if (body.sleepState === Body.SLEEPING && body.position.distanceTo(position) < body.plan.radius + plan.radius) body.wakeUp();
    }
  }

  /** Bring in the guests, and set them on their way to where they will be in `span` seconds. */
  receive(span) {
    const { world, guests, others } = this;
    for (const [index, body] of guests) if (!others.get(index)?.model) {
      world.removeBody(body);
      guests.delete(index);
      this.rouse(body);
    }
    for (const [index, { plan, model, position, quaternion }] of others) {
      if (!model) continue;
      let body = guests.get(index);
      if (!body) {
        body = standing(plan);
        Object.assign(body, { key: index, mass: 0, type: Body.DYNAMIC, allowSleep: false, collisionFilterGroup: GUEST, collisionFilterMask: LOOSE | BUMPER, pace: new Vec3(), spin: new Vec3() });
        body.updateMassProperties();
        body.position.copy(position);
        body.quaternion.copy(quaternion);
        guests.set(index, body);
        world.addBody(body);
        this.dirty = true;
      }
      const { pace, spin } = body;
      new Vec3(position.x, position.y, position.z).vsub(body.position, pace);
      pace.scale(1 / span, pace);
      // The turn from one rotation to the other, as an axis and an angle
      const turn = new Quaternion(quaternion.x, quaternion.y, quaternion.z, quaternion.w).mult(body.quaternion.inverse());
      const side = turn.w < 0 ? -1 : 1, sine = Math.hypot(turn.x, turn.y, turn.z);
      const rate = sine > 1e-5 ? side * 2 * Math.atan2(sine, Math.abs(turn.w)) / sine / span : 0;
      spin.set(turn.x * rate, turn.y * rate, turn.z * rate);
      // In flight it has its real weight, so that what hits it isn't thrown back as if by a rock. When it hardly moves, it
      // is as firm as the ground and passes no motion on. Otherwise it would give way in every step, and two buildings of
      // different owners that lie on each other would keep each other awake from page to page.
      const calm = pace.length() < 3 && spin.length() < .15, mass = calm ? 0 : plan.mass;
      if (body.mass !== mass) {
        body.mass = mass;
        body.updateMassProperties();
      }
      if (calm || pace.length() > 400 || spin.length() > 40) { // or it has leapt there
        body.position.copy(position);
        body.quaternion.copy(quaternion);
        pace.set(0, 0, 0);
        spin.set(0, 0, 0);
      }
      if (shifted(body, .4)) this.rouse(body);
    }
  }

  /** The ride has run into a guest. From here on it flies by the rules of this town. */
  take(body) {
    this.guests.delete(body.key);
    this.bodies.set(body.key, body);
    body.allowSleep = true;
    this.free(body, 'take');
  }

  /** Free a body with whatever is hitched to it. */
  release(body) {
    const { thing } = body.plan;
    const team = thing ? this.getThing(thing).filter(q => q !== body) : [];
    return [body, ...team].map(q => this.free(q));
  }

  launch(hit) {
    if (hit.thing) return this.launchThing(hit);
    const body = this.getBody(hit.building);
    if (!this.loose.has(hit.building)) this.release(body);
    const { vx, vz } = hit;
    const speed = Math.hypot(vx, vz);
    const power = Math.max(54, speed * (hit.car ? hit.car.punch ?? .76 : 1.36)) / Math.sqrt(body.mass); // a horse and a Model T are slow, so their blows count for more
    // A strike away from the centre of mass produces angular momentum.
    // Apply most of the lift near the centre to keep narrow buildings playable.
    const lever = new Vec3(hit.x - body.position.x, -body.plan.h * .28, hit.z - body.position.z);
    lever.scale(Math.min(.52, 18 / (lever.length() || 1)), lever);
    const carry = hit.car ? .68 : .48, [dx, dz] = aim(hit, body.position.x, body.position.z);
    const blow = new Vec3(vx / speed * carry, .98, vz / speed * carry);
    blow.scale(power * body.mass, blow);
    body.applyImpulse(blow, lever);
    // That spins it. As in Rocket League, it then flies the way `aim` sends it, and faster across the ground than the
    // ride goes on, so that the ride doesn't overtake it. Only the fastest cars would send it past the top speed.
    const up = .98 * power, across = Math.max(carry * power, Math.min(1.1 * speed * keeps(body.mass), Math.sqrt(Math.max(0, FAST ** 2 - up ** 2))));
    const aimed = new Vec3(dx * across, up, dz * across);
    aimed.scale(body.mass, aimed);
    body.applyImpulse(aimed.vsub(blow), new Vec3());
    // A mapped foundation can start below the terrain or inside a shared
    // wall. Keep the launch clear of those contacts until it lifts free.
    this.lift(body, LOOSE);
    const spin = body.angularVelocity.length();
    const limit = .82 * body.velocity.y / body.boundingRadius;
    if (spin > limit) body.angularVelocity.scale(limit / spin, body.angularVelocity);
    this.limit(body);
    return body;
  }

  // The ride keeps most of its speed (`keeps`), so what it hits must leave a little
  // faster than that. A tree or pole is struck at the foot and swings its top back.
  // Whatever is no taller than the hood, and anyone on foot, goes head over heels.
  launchThing(hit) {
    const { thing, vx, vz, car, x, z } = hit;
    const near = q => Math.hypot(q.position.x - (x ?? thing.x), q.position.z - (z ?? thing.z));
    const bodies = this.getThing(thing, true).sort((a, b) => near(a) - near(b));
    this.release(bodies[0]);
    const speed = Math.hypot(vx, vz) || 1, [dx, dz] = aim(hit, bodies[0].position.x, bodies[0].position.z);
    bodies.forEach((body, i) => {
      const { mass, h, person } = body.plan, share = i ? .8 : 1, aside = i && (i % 2 ? 11 : -11);
      const carry = (14 + 1.1 * speed * keeps(mass)) * share;
      const up = (41 + Math.min(52, speed * (car ? .37 : .62))) / Math.sqrt(.85 + mass * .5) * (person && i ? 1.25 : share);
      body.velocity.set(dx * carry - dz * aside, up, dz * carry + dx * aside);
      // Hitting it off centre also turns it round.
      const off = i ? aside / 4 : ((x ?? body.position.x) - body.position.x) * -dz + ((z ?? body.position.z) - body.position.z) * dx;
      const tumble = (person || h < 9 ? -1 : .8) * (3.4 + Math.min(5, speed * .038)), yaw = Math.max(-4, Math.min(4, -off * 1.3)) || 1.6;
      body.angularVelocity.set(-dz * tumble, yaw, dx * tumble);
      const spin = body.angularVelocity.length(), limit = person ? 5.2 : Math.min(this.spin(body), 1.1 * up / body.boundingRadius);
      if (spin > limit) body.angularVelocity.scale(limit / spin, body.angularVelocity);
      this.lift(body, bodies.length > 1 ? WALL : WALL | LOOSE);
      this.limit(body);
    });
    return bodies.reduce((a, b) => (b.mass > a.mass ? b : a));
  }

  /** Until a body has risen, it touches only what is `among` these groups. */
  lift(body, among) {
    body.lastHit = this.world.time;
    body.lifting = true;
    body.collisionFilterMask = among;
    body.within = null;
    // A driver starts inside the wagon.
    body.clearance = body.plan.y + (among & LOOSE ? Math.min(9, body.plan.h * .6) : 9);
  }

  // The crown of a tree can reach over a roof, and some people stand on a porch.
  // A thing passes through whatever it starts in, and keeps rising until it is out
  // of the building. Everything else it bounces off from the start.
  enter(body, group) {
    body.within ??= new Set();
    for (const other of this.bodies.values()) {
      if (other.collisionFilterGroup === group && overlap(body, other)) body.within.add(other);
    }
  }

  emerge(body) {
    for (const other of body.within) {
      if (this.bodies.get(other.key) !== other || !overlap(body, other)) body.within.delete(other);
      else if (other.collisionFilterGroup === WALL) body.velocity.y = Math.max(body.velocity.y, 20);
    }
  }

  /** Now and then a hard blow drives something through the ground, and it would fall forever. Bring it back up. */
  surface(body) {
    const { position: p, velocity: v, boundingRadius } = body, ground = this.height(p.x, p.z);
    if (p.y > ground - boundingRadius - 5) return;
    p.y = ground + boundingRadius;
    v.y = Math.abs(v.y) * .3;
  }

  /** Small things may spin faster. */
  spin(body) { return body.plan.thing ? Math.min(10, Math.max(5.2, 60 / body.boundingRadius)) : 5.2; }

  limit(body) {
    for (const [vector, max] of [[body.velocity, FAST], [body.angularVelocity, this.spin(body)]]) {
      const speed = vector.length();
      if (speed > max) vector.scale(max / speed, vector);
    }
  }

  /** Does this blow knock the other, standing body loose? */
  topples(body, other, speed) {
    const { mass, thing } = other.plan;
    if (mass <= LIGHT) return speed > 5 && this.awake < this.most * 1.5;
    if (body.mass <= LIGHT || this.awake >= this.most) return false;
    if (body.mass >= HEAVY) return speed > 23;
    return speed * Math.sqrt(Math.min(1, body.mass / mass)) > (thing ? 34 : 40);
  }

  collide(body, { body: other, contact }) {
    const speed = Math.abs(contact.getImpactVelocityAlongNormal());
    const now = this.world.time;
    // Free the other body before the solver distributes the contact impulse.
    if (other.collisionFilterGroup & (STANDING | WALL) && this.topples(body, other, speed)) {
      const { velocity } = body, { thing } = other.plan;
      const loose = this.release(other);
      loose.forEach((q, i) => {
        q.velocity.set(i ? velocity.x * .4 : 0, Math.min(53, Math.max(q.mass <= LIGHT ? 24 : 0, speed * .64)), i ? velocity.z * .4 : 0);
        // A crown may reach over a roof, and a team stands close to its wagon.
        if (thing) this.lift(q, loose.length > 1 ? WALL : WALL | LOOSE);
      });
    }
    if (body.plan.person || other.plan?.person || speed < 10) return;
    // Springy foundations: even a roof or corner landing retains some
    // normal velocity instead of converting all the impact into spin.
    if (body.velocity.y < -19 && Math.abs(contact.ni.y) > .52 && other !== this.bumper) {
      this.rebounds.set(body, -.75 * body.velocity.y);
    }
    if (body.mass <= LIGHT || other === this.bumper || now - body.lastBounce < .13 || now - body.freedAt < .09) return;
    const point = body.position.vadd(contact.bi === body ? contact.ri : contact.rj);
    this.events.push({ type: 'bounce', body, point, speed });
    body.lastBounce = now;
  }

  deflect({ body, contact }) {
    const speed = contact.getImpactVelocityAlongNormal();
    if (speed > 2 && this.guests.get(body.key) === body) this.take(body);
    if (speed < 9 || this.world.time - body.lastHit < .25) return;
    body.lastHit = this.world.time;
    body.wakeUp();
    body.velocity.y = Math.max(body.velocity.y, Math.min(95, speed * .94 + 16));
    this.events.push({ type: 'hit', body, speed });
  }

  // Only put what is near the action into the solver. The rest of the town
  // stays in the existing static batches, even on the largest survey.
  nearby() {
    const wanted = new Set();
    for (const body of this.loose.values()) {
      if (body.sleepState === Body.SLEEPING) continue;
      const { x, y, z } = body.position, near = body.boundingRadius + 24;
      for (const plan of this.plans) {
        if (this.loose.has(plan.index) || this.guests.has(plan.index)) continue;
        const reach = near + plan.radius;
        if (Math.abs(plan.x - x) < reach && Math.abs(plan.z - z) < reach) {
          wanted.add(plan.index);
          this.getBody(plan.index);
        }
      }
      // Trees and people matter only to what comes down among them.
      if (!this.things) continue;
      const above = y - body.boundingRadius - this.height(x, z);
      for (const [thing, moves] of this.things.near(x, z, near)) {
        if (above > (thing.tall || 9) + 20) continue;
        const known = this.pieces.get(thing);
        if (known && (this.loose.has(known[0]) || wanted.has(known[0]))) continue;
        for (const q of this.getThing(thing, moves)) wanted.add(q.key);
      }
    }
    for (const [key, body] of this.bodies) {
      if (this.loose.has(key) || wanted.has(key)) continue;
      this.world.removeBody(body);
      this.bodies.delete(key);
    }
  }

  advance(dt, ride) {
    this.remainder += dt;
    const steps = Math.floor(this.remainder / STEP);
    if (!steps) return;
    this.remainder -= steps * STEP;
    const bumper = this.bumper;
    const y = this.height(ride.x, ride.z) + 3.5 + (ride.lift || 0);
    bumper.quaternion.setFromEuler(0, ride.yaw + Math.PI / 2, 0);
    const span = steps * STEP;
    if (!this.ready) {
      bumper.position.set(ride.x, y, ride.z);
      this.ready = true;
    }
    // Interpolate between actual ride positions so a fast bumper never
    // tunnels through a house on a slow frame.
    bumper.velocity.set((ride.x - bumper.position.x) / span, (y - bumper.position.y) / span, (ride.z - bumper.position.z) / span);
    this.receive(span);
    for (let i = 0; i < steps; i++) {
      if (this.world.stepnumber % 8 === 0 || this.dirty) {
        this.nearby();
        this.dirty = false;
        for (const body of this.loose.values()) if (body.plan.thing && !body.within) this.enter(body, WALL);
      }
      // Neither gravity nor a blow here moves a guest. Its owner finds out about the blow and reports what comes of it.
      for (const { velocity, angularVelocity, pace, spin } of this.guests.values()) {
        velocity.copy(pace);
        angularVelocity.copy(spin);
      }
      this.world.step(STEP);
      for (const [body, up] of this.rebounds) body.velocity.y = Math.max(body.velocity.y, up);
      this.rebounds.clear();
      this.awake = 0;
      for (const body of this.loose.values()) {
        if (body.sleepState !== Body.SLEEPING) this.awake++;
        if (body.lifting && (body.position.y > body.clearance || body.velocity.y <= 0)) {
          body.collisionFilterMask = ALL;
          body.lifting = false;
          if (body.plan.thing) this.enter(body, STANDING);
        }
        if (body.within?.size) this.emerge(body);
        this.surface(body);
        this.limit(body);
        this.settle(body);
      }
    }
    bumper.position.set(ride.x, y, ride.z);
  }
}
