import * as THREE from 'three';
import { Frame, bounds, clamp, gridAngle, lerp, smooth } from './kit.js';
import { touchesWall } from './traffic.js';
import { wallHeight } from './buildings.js';
import { Neighbors, Burst } from './commotion.js';
import { HousePhysics } from './house-physics.js';

const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

// Use a separate oriented collision box for each wing. Include the roof
// in the effective height, but leave small details like steps to the mesh.
export function collisionPlan(b, index) {
  let volume = 0, x = 0, y = 0, z = 0;
  const boxes = b.parts.map(part => {
    const angle = gridAngle(part.poly), frame = new Frame(angle);
    const [left, near, right, far] = bounds(frame.poly(part.poly));
    const [cx, cz] = frame.from((left + right) / 2, (near + far) / 2);
    const h = part.porch ? 9 : wallHeight(b, part) + 2;
    const box = { x: cx, y: b.spot.y + h / 2, z: cz, w: right - left, d: far - near, h, angle };
    const weight = Math.max(1, box.w * box.d * h);
    volume += weight;
    x += weight * cx;
    z += weight * cz;
    y += weight * box.y;
    return box;
  });
  x /= volume;
  y /= volume;
  z /= volume;
  const radius = Math.max(...boxes.map(q => Math.hypot(q.x - x, q.z - z) + Math.hypot(q.w, q.d, q.h) / 2));
  const mass = clamp(Math.cbrt(volume / 14000), .72, 1.62);
  return { x, y, z, index, mass, radius, boxes, h: 2 * (y - b.spot.y) };
}

// Detach just this building from its block. Only the index range changes
// in the static mesh. All positions, normals and survey data stay intact.
class FlyingBuilding extends THREE.Group {
  constructor(town, body) {
    super();
    this.body = body;
    const { index, x, y, z } = body.plan;
    const { mesh, start, count, firstIndex, indices } = town.ranges[index];
    const source = mesh.geometry, g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(source.attributes)) {
      const values = a.array.slice(start * a.itemSize, (start + count) * a.itemSize);
      g.setAttribute(name, new THREE.BufferAttribute(values, a.itemSize, a.normalized));
    }
    this.batch = source.index;
    this.offset = firstIndex;
    this.original = this.batch.array.slice(firstIndex, firstIndex + indices);
    g.setIndex(new THREE.BufferAttribute(this.original.map(i => i - start), 1));
    g.translate(-x, -y, -z);
    const walls = new THREE.Mesh(g, mesh.material);
    walls.customDepthMaterial = mesh.customDepthMaterial;
    walls.castShadow = walls.receiveShadow = true;
    this.add(walls);
    const b = town.survey.buildings[index];
    const plans = b.parts.map(p => new THREE.Shape(p.poly.map(([u, v]) => new THREE.Vector2(u, v))));
    const floor = new THREE.ExtrudeGeometry(plans, { depth: .55, bevelEnabled: false });
    floor.rotateX(Math.PI / 2).translate(-x, b.spot.y - y - .16, -z);
    this.base = new THREE.Mesh(floor, new THREE.MeshStandardMaterial({ color: 0x926949 }));
    this.add(this.base);
    this.batch.array.fill(0, firstIndex, firstIndex + indices);
    this.batch.addUpdateRange(firstIndex, indices);
    this.batch.needsUpdate = true;
    town.site.displaced.add(index);
    town.add(this);
    this.update();
  }

  update() {
    this.position.copy(this.body.position);
    this.quaternion.copy(this.body.quaternion);
  }

  restore() {
    this.parent.site.displaced.delete(this.body.plan.index);
    this.removeFromParent();
    this.batch.array.set(this.original, this.offset);
    this.batch.addUpdateRange(this.offset, this.original.length);
    this.batch.needsUpdate = true;
    for (const mesh of this.children) mesh.geometry.dispose();
    this.base.material.dispose();
  }
}

export class Crash {
  constructor(ride) {
    const { life, motion } = ride;
    this.life = life;
    this.physics = new HousePhysics(life.survey.buildings.map(collisionPlan), (x, z) => life.h(x, z), motion.car, ride.c.box);
    this.tracking = true;
    this.cameraYaw = ride.cameraYaw;
    this.hidden = new Set();
    this.houses = [];
    this.effects = [];
    this.t = this.nextShadow = this.peak = this.hits = 0;
    this.dustAt = 0;
    this.lastClear = { x: motion.x, z: motion.z, yaw: motion.yaw };
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffcf66, transparent: true, opacity: .93, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    life.add(this.ring);
  }

  launch(ride) {
    const { motion: m, life, sound } = ride;
    const hit = m.crash;
    this.focus = this.physics.launch(hit);
    this.lastShot = this.t;
    this.hits++;
    // Carry through the open lot. The rebound lifts the car or rears the
    // horse, but the player can steer, brake or pursue the building throughout.
    m.speed = m.impact * .51;
    m.impact = 0;
    m.vy = m.car ? 37 : 18;
    m.lift = 0;
    this.effects.push(new Burst(life, hit.x, life.h(hit.x, hit.z), hit.z, m.car),
      new Neighbors(life, hit.x, hit.z));
    sound.endCrash();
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
      if (type === 'release') {
        this.houses.push(new FlyingBuilding(life.town, body));
        this.nextShadow = 0;
      } else if (type === 'hit') {
        this.focus = body;
        this.hits++;
        sound.land(0);
      } else if (this.t >= this.dustAt && speed > 16) {
        this.dustAt = this.t + .12;
        sound.land(speed > 45 ? 0 : speed > 28 ? 1 : 2);
        this.effects.push(new Burst(life, point.x, point.y, point.z, false, true));
      }
    }
    let moving = false;
    for (const house of this.houses) {
      house.update();
      if (house.body.velocity.lengthSquared() > .01) moving = true;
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
      effect.dispose();
      return false;
    });
    const p = this.focus.position;
    const ground = life.h(p.x, p.z);
    this.ring.position.set(p.x, ground + .28, p.z);
    this.ring.scale.setScalar(clamp(this.focus.boundingRadius * .65, 7, 32));
    this.ring.visible = p.y - ground > this.focus.plan.h * .5 + 4;
    this.peak = Math.max(this.peak, p.y - ground - this.focus.plan.h / 2);
    this.flip = elapsed < .925 ? elapsed / .925 : 0;
    if (this.canRestore(m)) this.lastClear = { x: m.x, z: m.z, yaw: m.yaw };
  }

  // Keep a safe parking position in case the visitor restores the town
  // while driving through what used to be a shop.
  canRestore(m) {
    return !touchesWall(this.life.site, m.car, m.x, m.z, m.yaw, null, true);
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
    // A loose building can pass between the player and the camera too.
    // Test the sight line against its boxes in the rotated body's frame.
    const start = new THREE.Vector3(m.x, ground + m.lift + 3, m.z);
    const end = new THREE.Vector3(), box = new THREE.Box3();
    const ray = new THREE.Ray(), point = new THREE.Vector3(), inverse = new THREE.Quaternion();
    for (const house of this.houses) {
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
    const p = this.focus.position;
    const distance = Math.hypot(p.x - m.x, p.z - m.z);
    const height = Math.max(0, p.y - this.life.h(m.x, m.z));
    const yaw = Math.atan2(m.x - p.x, m.z - p.z);
    const track = this.tracking && !c.touches.size;
    this.mix = lerp(this.mix || 0, track ? 1 : 0, 1 - Math.exp(-dt * 5));
    if (this.mix < .001) {
      this.clearView(m, c);
      return;
    }
    const spin = turn(yaw - this.cameraYaw);
    if (distance > 6) this.cameraYaw += clamp(spin * 5, -3.1, 3.1) * dt;
    const range = clamp(31 + height * .53 + this.focus.boundingRadius * .28, 35, 108);
    const cam = c.pose();
    const x = m.x + Math.sin(this.cameraYaw) * range;
    const z = m.z + Math.cos(this.cameraYaw) * range;
    const y = this.life.h(m.x, m.z) + 19 + height * .48 + smooth(45, 175, distance) * 17;
    this.eyeHeight = lerp(this.eyeHeight ?? y, y, 1 - Math.exp(-dt * 7));
    const near = Math.atan2(model.position.y + 3 - this.eyeHeight, range);
    const far = Math.atan2(p.y - this.eyeHeight, range + distance);
    c.camera.fov = lerp(c.camera.fov, innerWidth < innerHeight ? 78 : 69, this.mix);
    const position = [x, this.eyeHeight, z];
    c.set(cam.p.map((v, i) => lerp(v, position[i], this.mix)),
      cam.yaw + turn(this.cameraYaw - cam.yaw) * this.mix, lerp(cam.look, lerp(near, far, .46), this.mix));
    this.clearView(m, c);
    if (this.mix > .17) {
      model.rider.visible = true;
      if (model.hands) model.hands.visible = false;
    }
  }

  get message() {
    const n = this.houses.length;
    return n + (n === 1 ? ' building' : ' buildings') + ' · ' + this.hits + (this.hits === 1 ? ' hit' : ' hits') +
      ' · Peak ' + Math.round(this.peak) + ' ft';
  }

  dispose() {
    for (const i of this.hidden) this.life.town.set(i, 'fade', 0);
    for (const house of this.houses) house.restore();
    for (const effect of this.effects) effect.dispose();
    this.ring.removeFromParent();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }
}
