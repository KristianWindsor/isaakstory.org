import * as THREE from 'three';
import { Frame, bounds, clamp, gridAngle, lerp, smooth } from './kit.js';
import { touches, touchesWall } from './traffic.js';
import { wallHeight } from './buildings.js';
import { Neighbors, Burst } from './commotion.js';
import { TownPhysics } from './town-physics.js';
import { FlyingInstance, FlyingMesh } from './loose.js';
import { LIGHT } from './motion.js';
import { Surroundings, balance, setLoose } from './things.js';

const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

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

class FlyingBuilding extends FlyingMesh {
  constructor(town, body) {
    const { index } = body.plan;
    super(town, body, town.ranges[index], town.survey.buildings[index].parts.map(p => p.poly));
    town.site.displaced.add(index);
  }

  restore() {
    this.parent.site.displaced.delete(this.body.plan.index);
    super.restore();
  }
}

/** Does the camera turn to follow it? Signs and saplings fly by the dozen, so only people and larger things do. */
const worthWatching = ({ plan }) => plan.person || plan.mass > LIGHT;

export class Crash {
  constructor(ride) {
    const { life, motion } = ride;
    this.life = life;
    // A phone gets smaller chain reactions.
    this.physics = new TownPhysics(life.survey.buildings.map(collisionPlan), (x, z) => life.h(x, z), motion.car, ride.c.box,
      { land: ride.land, things: new Surroundings(life), most: matchMedia('(pointer: coarse)').matches ? 28 : 56 });
    this.tracking = true; // until the visitor turns it off
    this.cameraYaw = ride.cameraYaw;
    this.hidden = new Set();
    this.houses = [];
    this.models = []; // of everything else
    this.things = new Set();
    this.effects = [];
    this.t = this.nextShadow = this.peak = this.hits = 0;
    this.lastShot = -Infinity;
    this.dustAt = 0;
    this.lastClear = { x: motion.x, z: motion.z, yaw: motion.yaw };
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffcf66, transparent: true, opacity: .93, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    life.add(this.ring);
  }

  /** Follow a body, unless something heavier is still up in the air. */
  watch(body) {
    this.last = body;
    if (!worthWatching(body)) return;
    const old = this.focus;
    if (old && old !== body && old.mass > body.mass * 1.5 && old.velocity.length() > 12) return;
    this.focus = body;
    this.passed = this.asked = false;
  }

  /** Is the camera on what was hit, and not on the road? */
  get following() { return !!this.focus && this.tracking && !this.passed; }

  /** Turn to what was hit last, even if it lies far behind, or back to the road. */
  follow() {
    this.tracking = this.asked = !this.following;
    if (this.asked) this.focus ??= this.last;
    this.passed = false;
  }

  launch(ride) {
    const { motion: m, life, sound } = ride;
    const hit = m.crash;
    const body = this.physics.launch(hit), { mass } = body.plan;
    this.watch(body);
    this.hits++;
    if (hit.thing) {
      if (hit.thing.person) sound.scream();
      else if (mass <= LIGHT) sound.land(2);
      else {
        sound.crash(m.car, mass < .5);
        this.effects.push(new Burst(life, hit.x, life.h(hit.x, hit.z), hit.z, m.car && mass > .25));
      }
      return;
    }
    this.lastShot = this.t;
    // Carry through the open lot. The rebound lifts the car or rears the
    // horse, but the player can steer, brake or pursue the building throughout.
    m.speed = m.impact * .51;
    m.impact = 0;
    m.vy = m.car ? 37 : 18;
    m.lift = 0;
    this.effects.push(new Burst(life, hit.x, life.h(hit.x, hit.z), hit.z, m.car),
      new Neighbors(life, hit.x, hit.z));
    sound.crash(m.car, false);
  }

  jump(m) {
    if (m.lift <= 0) {
      m.vy = m.car ? 50 : 32;
      this.lastShot = -10;
    }
  }

  advance(dt, ride) {
    const { motion: m, sound, life } = ride;
    this.t += dt;
    const elapsed = this.t - this.lastShot;
    // Some browsers issue a zero-time frame on a focus change. It must
    // not consume a jump before the next positive integration step.
    if (dt > 0 && (m.lift > 0 || m.vy > 0)) {
      m.lift = Math.max(0, m.lift + dt * (m.vy - 40 * dt));
      m.vy = m.lift > 0 ? m.vy - 80 * dt : 0;
    }
    this.physics.advance(dt, m);
    for (const event of this.physics.events.splice(0)) {
      const { body, point, speed, type } = event;
      const { person, thing } = body.plan;
      if (type === 'release') {
        if (thing) this.loosen(thing, body);
        else this.houses.push(new FlyingBuilding(life.town, body));
        this.nextShadow = 0;
      } else if (type === 'hit') {
        this.watch(body);
        this.hits++;
        if (person) sound.scream();
        else sound.land(body.mass > LIGHT ? 0 : 2);
      } else if (this.t >= this.dustAt && speed > 16) {
        this.dustAt = this.t + .12;
        sound.land(speed > 45 ? 0 : speed > 28 ? 1 : 2);
        this.effects.push(new Burst(life, point.x, point.y, point.z, false, true));
      }
    }
    let moving = false;
    for (const model of [...this.houses, ...this.models]) {
      model.update();
      if (model.body.velocity.lengthSquared() > .01) moving = true;
    }
    if (this.t >= this.nextShadow && (moving || !this.nextShadow)) {
      ride.invalidateShadow();
      this.nextShadow = this.t + .10;
    }
    this.effects = this.effects.filter(effect => {
      effect.age = (effect.age || 0) + dt;
      if (effect.age < (effect instanceof Burst ? 1.8 : 4.92)) {
        effect.update(effect.age);
        return true;
      }
      // Any launched runner still uses its slot in the crowd mesh.
      if (effect.runners?.some(q => q.flying)) return true;
      effect.dispose();
      return false;
    });
    this.ring.visible = false;
    if (this.focus) {
      const { position: p, plan, boundingRadius } = this.focus, ground = life.h(p.x, p.z);
      this.ring.position.set(p.x, ground + .28, p.z);
      this.ring.scale.setScalar(clamp(boundingRadius * .65, 2.5, 32));
      this.ring.visible = p.y - ground > plan.h * .5 + 4;
      this.peak = Math.max(this.peak, p.y - ground - plan.h / 2);
    }
    this.flip = elapsed < .925 ? elapsed / .925 : 0;
    if (this.canRestore(m)) this.lastClear = { x: m.x, z: m.z, yaw: m.yaw };
  }

  /** Take a piece of something out of the standing town and let it follow its body. */
  loosen(thing, body) {
    const { life } = this, { piece } = body.plan;
    if (!this.things.has(thing)) {
      this.things.add(thing);
      setLoose(life, thing, true);
    }
    this.models.push(piece.model ? piece.model(life, body) : piece.range ? new FlyingMesh(life, body, piece.range, piece.floor) : new FlyingInstance(body));
  }

  // Park clear of returning walls, wagons, trees and pedestrians. People who
  // were walking or running go on their way.
  canRestore(m) {
    if (touchesWall(this.life.site, m.car, m.x, m.z, m.yaw, null, true)) return false;
    for (const thing of this.things) if (!(thing.person && thing.path) && touches(m, thing)) return false;
    return true;
  }

  // Cut away foreground roofs only if they would hide the player.
  // This is a material flag, independent of the collision grid.
  clearView(m, c) {
    const camera = c.camera.position, blocked = new Set();
    const count = Math.ceil(Math.hypot(camera.x - m.x, camera.z - m.z) / 2);
    const ground = this.life.h(m.x, m.z);
    for (let i = 1; i <= count; i++) {
      const u = i / count, x = lerp(m.x, camera.x, u), z = lerp(m.z, camera.z, u);
      const q = this.life.site.at(x, z, true);
      if (q && lerp(ground + 1, camera.y, u) < this.life.h(x, z) + q.top) blocked.add(q.index);
    }
    for (const index of this.hidden) if (!blocked.has(index)) this.life.town.set(index, 'fade', 0);
    for (const index of blocked) if (!this.hidden.has(index)) this.life.town.set(index, 'fade', -1);
    this.hidden = blocked;
    // Something large and loose can pass between the player and the camera too.
    // Test the sight line against its boxes in the rotated body's frame.
    const start = new THREE.Vector3(m.x, ground + m.lift + 3, m.z);
    const end = new THREE.Vector3(), box = new THREE.Box3();
    const ray = new THREE.Ray(), point = new THREE.Vector3(), inverse = new THREE.Quaternion();
    for (const house of [...this.houses, ...this.models]) {
      if (!house.isObject3D || house.body.boundingRadius < 5) continue;
      inverse.copy(house.quaternion).invert();
      const plan = house.body.plan;
      house.visible = true;
      for (const part of plan.boxes) {
        const local = v => v.sub(house.position).applyQuaternion(inverse)
          .sub(point.set(part.x - plan.x, part.y - plan.y, part.z - plan.z))
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, part.angle);
        local(ray.origin.copy(camera));
        local(end.copy(start));
        ray.direction.subVectors(end, ray.origin);
        const distance = ray.direction.length();
        ray.direction.normalize();
        box.max.set(part.w / 2, part.h / 2, part.d / 2);
        box.min.copy(box.max).negate();
        if (box.containsPoint(ray.origin) || (ray.intersectBox(box, point) && point.distanceTo(ray.origin) < distance - 2)) {
          house.visible = false;
          break;
        }
      }
    }
  }

  frame(ride, dt) {
    const { c, model, motion: m } = ride;
    model.position.y += m.lift;
    if (this.flip && m.car && !ride.first) {
      const spin = -Math.PI * 2 * smooth(0, 1, this.flip);
      model.position.y += 3 * (1 - Math.cos(spin));
      model.position.x -= Math.sin(m.yaw) * 3 * Math.sin(spin);
      model.position.z -= Math.cos(m.yaw) * 3 * Math.sin(spin);
      model.rotation.z += spin;
    } else if (!m.car) {
      const rear = clamp(m.lift / 5, 0, 1) * .78;
      model.rotation.z += rear;
      model.rider.rotation.z -= rear * .65;
    }

    // Frame both the driver and the live target. The follow camera can be
    // switched off or overridden by dragging without stopping the simulation.
    const p = this.focus?.position ?? m;
    const distance = Math.hypot(p.x - m.x, p.z - m.z);
    const height = Math.max(0, p.y - this.life.h(m.x, m.z)) || 0;
    const yaw = Math.atan2(m.x - p.x, m.z - p.z);
    // The ride goes on through a tree or a wagon. Once it has left them behind,
    // look at the road again, unless the visitor asked for them.
    const ahead = (m.x - p.x) * Math.sin(m.yaw) + (m.z - p.z) * Math.cos(m.yaw);
    if (this.focus?.plan.thing && !this.asked && m.speed > 8 && ahead < -6) this.passed = true;
    const track = this.following && !c.touches.size;
    this.mix = lerp(this.mix || 0, track ? 1 : 0, 1 - Math.exp(-dt * 5));
    if (this.mix < .001 || !this.focus) {
      this.cameraYaw = ride.cameraYaw;
      this.clearView(m, c);
      return;
    }
    const spin = turn(yaw - this.cameraYaw);
    if (distance > 6) this.cameraYaw += clamp(spin * 5, -3.1, 3.1) * dt;
    // Keep a small figure below the controls at the top of a phone screen.
    // Look just past the driver's shoulder so both silhouettes stay legible.
    const small = this.focus.boundingRadius < 4.5;
    const range = small ? 24 + height * .41 : clamp(31 + height * .53 + this.focus.boundingRadius * .28, 35, 108);
    const side = small ? Math.min(8, range * .2) : 0;
    const cam = c.pose();
    const x = m.x + Math.sin(this.cameraYaw) * range + Math.cos(this.cameraYaw) * side;
    const z = m.z + Math.cos(this.cameraYaw) * range - Math.sin(this.cameraYaw) * side;
    const y = this.life.h(m.x, m.z) + 19 + height * .48 + smooth(45, 175, distance) * 17;
    this.eyeHeight = lerp(this.eyeHeight ?? y, y, 1 - Math.exp(-dt * 7));
    const near = Math.atan2(model.position.y + 3 - this.eyeHeight, range);
    const far = Math.atan2(p.y - this.eyeHeight, range + distance);
    c.camera.fov = lerp(c.camera.fov, innerWidth < innerHeight ? 78 : 69, this.mix);
    const position = [x, this.eyeHeight, z];
    c.set(cam.p.map((v, i) => lerp(v, position[i], this.mix)),
      cam.yaw + turn(this.cameraYaw - cam.yaw) * this.mix, lerp(cam.look, lerp(near, far, small ? .65 : .46), this.mix));
    this.clearView(m, c);
    if (this.mix > .17) {
      model.rider.visible = true;
      if (model.hands) model.hands.visible = false;
    }
  }

  get message() {
    return this.houses.length + this.things.size + ' knocked loose · ' + this.hits + (this.hits === 1 ? ' hit' : ' hits') +
      ' · Peak ' + Math.round(this.peak) + ' ft';
  }

  dispose() {
    for (const i of this.hidden) this.life.town.set(i, 'fade', 0);
    for (const house of this.houses) house.restore();
    for (const model of this.models) model.restore();
    for (const thing of this.things) setLoose(this.life, thing, false);
    for (const effect of this.effects) effect.dispose();
    this.ring.removeFromParent();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }
}
