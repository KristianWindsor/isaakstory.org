// Rigid bodies live only for the current ride. Distances are feet, time is
// seconds. The masses, launch assistance and springiness are arcade tuning.
import { Body, Box, Heightfield, Plane, SAPBroadphase, Vec3, World } from '../vendor/cannon-es-0.20.0.min.js';

const STEP = 1 / 120;
const STANDING = 1, LOOSE = 2, BUMPER = 4, GROUND = 8;

function landscape(height, { x0, x1, z0, z1 }) {
  // Cannon heightfields use local Z up. Turn the grid so its rows go north.
  // It reaches a little past the ride's limits, which are wider in 2020.
  const spacing = 40, half = Math.max(96, Math.ceil(Math.max(-x0, x1, -z0, z1) / spacing) + 4);
  const rows = Array.from({ length: 2 * half + 1 }, (_, i) =>
    Array.from({ length: 2 * half + 1 }, (_, j) => height((i - half) * spacing, (half - j) * spacing)));
  const ground = new Body({ mass: 0, collisionFilterGroup: GROUND, collisionFilterMask: LOOSE });
  ground.addShape(new Heightfield(rows, { elementSize: spacing }));
  ground.position.set(-half * spacing, 0, half * spacing);
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  return ground;
}

// The actual plan and wall heights determine the collision boxes. Inset
// shared walls a little so touching shops don't launch each other at rest.
function building(plan) {
  const body = new Body({
    mass: 0, position: new Vec3(plan.x, plan.y, plan.z),
    collisionFilterGroup: STANDING, collisionFilterMask: LOOSE,
    linearDamping: .09, angularDamping: .28, sleepSpeedLimit: 1.7, sleepTimeLimit: .65,
  });
  for (const part of plan.boxes) {
    const extents = new Vec3(Math.max(.45, part.w / 2 - .45), part.h / 2, Math.max(.45, part.d / 2 - .45));
    const offset = new Vec3(part.x - plan.x, part.y - plan.y, part.z - plan.z);
    const rotation = body.quaternion.clone();
    rotation.setFromEuler(0, -part.angle, 0);
    body.addShape(new Box(extents), offset, rotation);
  }
  body.plan = plan;
  return body;
}

export class HousePhysics {
  constructor(plans, height, car, bounds) {
    this.height = height;
    this.plans = plans;
    this.bodies = new Map();
    this.loose = new Map();
    this.events = [];
    this.rebounds = new Map();
    this.remainder = 0;
    this.world = new World({ gravity: new Vec3(0, -64, 0), allowSleep: true });
    this.world.broadphase = new SAPBroadphase(this.world);
    this.world.broadphase.useBoundingBoxes = true;
    this.world.solver.iterations = 12;
    Object.assign(this.world.defaultContactMaterial, { friction: .29, restitution: .89 });
    this.world.addBody(landscape(height, bounds));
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
    this.bumper = new Body({ type: Body.KINEMATIC, allowSleep: false, collisionFilterGroup: BUMPER, collisionFilterMask: LOOSE });
    this.bumper.addShape(new Box(car ? new Vec3(car.reach || 5.6, 3.15, car.side ? car.side - .1 : 2.8) : new Vec3(3, 3.65, 1.2)));
    this.world.addBody(this.bumper);
    this.bumper.addEventListener('collide', e => this.deflect(e));
  }

  getBody(index) {
    if (!this.bodies.has(index)) {
      const body = building(this.plans[index]);
      this.bodies.set(index, body);
      this.world.addBody(body);
    }
    return this.bodies.get(index);
  }

  release(body) {
    const { index, mass, person } = body.plan;
    this.loose.set(person ?? index, body);
    this.dirty = true;
    body.collisionFilterGroup = LOOSE;
    body.collisionFilterMask = STANDING | LOOSE | BUMPER | GROUND;
    body.mass = mass;
    body.type = Body.DYNAMIC;
    body.updateMassProperties();
    body.wakeUp();
    body.freedAt = this.world.time;
    body.lastHit = body.lastBounce = -1;
    body.addEventListener('collide', e => this.collide(body, e));
    this.events.push({ type: 'release', body });
  }

  launch(hit) {
    if (hit.person) return this.launchPerson(hit);
    const body = this.getBody(hit.building);
    if (!this.loose.has(hit.building)) this.release(body);
    const { vx, vz } = hit;
    const speed = Math.hypot(vx, vz);
    const power = Math.max(54, speed * (hit.car ? .76 : 1.36)) / Math.sqrt(body.mass);
    // A strike away from the centre of mass produces angular momentum.
    // Apply most of the lift near the centre to keep narrow buildings playable.
    const lever = new Vec3(hit.x - body.position.x, -body.plan.h * .28, hit.z - body.position.z);
    lever.scale(Math.min(.52, 18 / (lever.length() || 1)), lever);
    const carry = hit.car ? .68 : .48;
    const impulse = new Vec3(vx / speed * carry, .98, vz / speed * carry);
    impulse.scale(power * body.mass, impulse);
    body.applyImpulse(impulse, lever);
    body.lastHit = this.world.time;
    // A mapped foundation can start below the terrain or inside a shared
    // wall. Keep the launch clear of those contacts until it lifts free.
    body.lifting = true;
    body.collisionFilterMask = LOOSE;
    const spin = body.angularVelocity.length();
    const limit = .82 * body.velocity.y / body.boundingRadius;
    if (spin > limit) body.angularVelocity.scale(limit / spin, body.angularVelocity);
    this.limit(body);
    return body;
  }

  // A pedestrian tumbles about the waist. Start clear of the bumper,
  // then let the same terrain, walls and moving bumper govern landings.
  launchPerson({ person, vx, vz, car }) {
    const { x, z, lift = 0 } = person;
    const h = person.tall || (person.name === 'child' ? 4 : 5.9);
    const y = this.height(x, z) + lift + h / 2;
    const body = new Body({
      position: new Vec3(x, y, z), shape: new Box(new Vec3(.7, h / 2, .7)),
      linearDamping: .11, angularDamping: .35, sleepSpeedLimit: 1.7, sleepTimeLimit: .65,
    });
    body.plan = { person, x, y, z, h, mass: .06 };
    this.world.addBody(body);
    this.release(body);
    const speed = Math.hypot(vx, vz), dx = vx / speed, dz = vz / speed;
    const carry = 16 + speed * (car ? .67 : .87);
    body.velocity.set(dx * carry, 43 + Math.min(36, speed * (car ? .32 : .58)), dz * carry);
    body.angularVelocity.set(dz * 4.7, 1.6, -dx * 4.7);
    body.lastHit = this.world.time;
    body.lifting = true;
    body.collisionFilterMask = LOOSE;
    return body;
  }

  limit(body) {
    for (const [vector, max] of [[body.velocity, 178], [body.angularVelocity, 5.2]]) {
      const speed = vector.length();
      if (speed > max) vector.scale(max / speed, vector);
    }
  }

  collide(body, { body: other, contact }) {
    if (body.plan.person || other.plan?.person) return;
    const speed = contact.getImpactVelocityAlongNormal();
    if (speed < 10) return;
    const now = this.world.time;
    // Free the other body before the solver distributes the contact impulse.
    // Give the first building a moment to clear any shared walls.
    if (other.collisionFilterGroup === STANDING && speed > 23 && !body.lifting) {
      this.release(other);
      other.velocity.y = Math.min(53, speed * .64);
    }
    // Springy foundations: even a roof or corner landing retains some
    // normal velocity instead of converting all the impact into spin.
    if (body.velocity.y < -19 && Math.abs(contact.ni.y) > .52 && other !== this.bumper) {
      this.rebounds.set(body, -.75 * body.velocity.y);
    }
    if (other === this.bumper || now - body.lastBounce < .13 || now - body.freedAt < .09) return;
    const point = body.position.vadd(contact.bi === body ? contact.ri : contact.rj);
    this.events.push({ type: 'bounce', body, point, speed });
    body.lastBounce = now;
  }

  deflect({ body, contact }) {
    const speed = contact.getImpactVelocityAlongNormal();
    if (speed < 9 || this.world.time - body.lastHit < .25) return;
    body.lastHit = this.world.time;
    body.wakeUp();
    body.velocity.y = Math.max(body.velocity.y, Math.min(95, speed * .94 + 16));
    this.events.push({ type: 'hit', body, speed });
  }

  // Only put buildings near the action into the solver. The rest of the
  // town stays in the existing static batches, even on the largest survey.
  nearby() {
    const wanted = new Set();
    for (const body of this.loose.values()) {
      if (body.sleepState === Body.SLEEPING) continue;
      for (const plan of this.plans) {
        if (this.loose.has(plan.index)) continue;
        const reach = body.boundingRadius + plan.radius + 24;
        if (Math.abs(plan.x - body.position.x) < reach && Math.abs(plan.z - body.position.z) < reach) {
          wanted.add(plan.index);
          this.getBody(plan.index);
        }
      }
    }
    for (const [index, body] of this.bodies) {
      if (this.loose.has(index) || wanted.has(index)) continue;
      this.world.removeBody(body);
      this.bodies.delete(index);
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
    for (let i = 0; i < steps; i++) {
      if (this.world.stepnumber % 8 === 0 || this.dirty) {
        this.nearby();
        this.dirty = false;
      }
      this.world.step(STEP);
      for (const [body, up] of this.rebounds) body.velocity.y = Math.max(body.velocity.y, up);
      this.rebounds.clear();
      for (const body of this.loose.values()) {
        if (body.lifting && (body.position.y > body.plan.y + Math.min(9, body.plan.h * .6) || body.velocity.y <= 0)) {
          body.collisionFilterMask = STANDING | LOOSE | BUMPER | GROUND;
          body.lifting = false;
        }
        this.limit(body);
      }
    }
    bumper.position.set(ride.x, y, ride.z);
  }
}
