import * as THREE from 'three';
import { clamp, smooth, lerp } from './kit.js';
import { Neighbors, Burst } from './commotion.js';

const TAU = 2 * Math.PI;
const launch = .14, flight = 1.94;
const landings = [launch + flight, launch + flight * 1.5, launch + flight * 1.75];
const duration = 4.85;

// Sample three ballistic arcs. Halving the rebound velocity quarters the
// height at each landing. Always start from the original vertex positions.
function bounce(t) {
  let start = launch, height = 1;
  for (const end of landings) {
    if (t <= end) {
      const f = clamp((t - start) / (end - start), 0, 1);
      return height * 4 * f * (1 - f);
    }
    start = end;
    height *= .25;
  }
  return 0;
}

class FlyingBuilding {
  constructor(town, index) {
    const { mesh, start, count } = town.ranges[index];
    this.mesh = mesh;
    this.start = start;
    this.culling = mesh.frustumCulled;
    mesh.frustumCulled = false;
    this.attributes = ['position', 'normal'].map(name => {
      const attribute = mesh.geometry.getAttribute(name);
      const begin = start * attribute.itemSize, length = count * attribute.itemSize;
      const original = new THREE.BufferAttribute(attribute.array.slice(begin, begin + length),
        attribute.itemSize, attribute.normalized);
      return { attribute, begin, length, original };
    });
    const box = new THREE.Box3().setFromBufferAttribute(this.attributes[0].original);
    this.center = box.getCenter(new THREE.Vector3());
    this.size = box.getSize(new THREE.Vector3());
    this.scale = Math.max(this.size.x, this.size.z);
    const building = town.survey.buildings[index];
    this.floor = building.spot.y;
    this.peak = clamp(33 + this.scale * .27, 40, 65);
    // The street models are open underneath. Close the actual plans of
    // the main building and its wings while the foundations are exposed.
    const plans = building.parts.map(part => new THREE.Shape(part.poly.map(([x, z]) => new THREE.Vector2(x, z))));
    const joists = new THREE.ExtrudeGeometry(plans, { depth: .55, bevelEnabled: false });
    joists.rotateX(Math.PI / 2).translate(0, this.floor - .16, 0);
    this.base = new THREE.Mesh(joists, new THREE.MeshStandardMaterial({ color: 0x926949 }));
    this.base.matrixAutoUpdate = false;
    mesh.parent.add(this.base);
  }

  move(t, dx, dz) {
    const arc = bounce(t);
    const squash = .32 * Math.sin(Math.PI * clamp(t / launch, 0, 1)) +
      landings.reduce((sum, time, i) => sum + .24 * (1 - smooth(0, .13, Math.abs(t - time))) / (1 + i), 0);
    const yaw = this.scale < 76 ? TAU * smooth(launch, landings[0], t) : arc * .36;
    const tilt = Math.min(.47, 24 / this.scale) * Math.sin((t - launch) * 3.8) * arc;
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-dz * tilt, yaw, dx * tilt, 'XZY'));
    matrix.scale(new THREE.Vector3(1 + squash * .48, 1 - squash, 1 + squash * .48));
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const { x, z } = this.center;
    const base = new THREE.Vector3(x, this.floor, z);
    const moved = new THREE.Vector3(x + dx * arc * 6, this.floor + this.peak * arc, z + dz * arc * 6);
    this.base.matrix.copy(matrix).setPosition(moved.clone().sub(base.clone().applyMatrix4(matrix)));
    this.base.matrixWorldNeedsUpdate = true;
    const v = new THREE.Vector3();
    for (const { attribute, begin, length, original } of this.attributes) {
      for (let i = 0; i < original.count; i++) {
        v.fromBufferAttribute(original, i);
        if (attribute.normalized) v.applyNormalMatrix(normalMatrix);
        else v.sub(base).applyMatrix4(matrix).add(moved);
        attribute.setXYZ(this.start + i, v.x, v.y, v.z);
      }
      attribute.addUpdateRange(begin, length);
      attribute.needsUpdate = true;
    }
  }

  restore() {
    for (const { attribute, begin, length, original } of this.attributes) {
      attribute.array.set(original.array, begin);
      attribute.addUpdateRange(begin, length);
      attribute.needsUpdate = true;
    }
    this.mesh.frustumCulled = this.culling;
    this.base.removeFromParent();
    this.base.geometry.dispose();
    this.base.material.dispose();
  }
}

export class Crash {
  constructor(ride, clear) {
    const { motion: m, life, c, sound } = ride;
    const hit = m.crash;
    this.t = 0;
    this.dx = -Math.sin(m.yaw);
    this.dz = -Math.cos(m.yaw);
    this.x = m.x;
    this.z = m.z;
    this.back = 0;
    this.landed = 0;
    this.nextShadow = 0;
    this.short = c.still;
    sound.crash(m.car, this.short);
    if (this.short) return;

    this.house = new FlyingBuilding(life.town, hit.building);
    this.burst = new Burst(life, hit.x, hit.z, m.car, landings[0]);
    // Recoil along the road we came in on. Never bounce through another wall.
    while (this.back < 13) {
      const d = this.back + 1;
      if (!clear(this.x - d * this.dx, this.z - d * this.dz, m.yaw)) break;
      this.back = d;
    }
    this.crowd = new Neighbors(life, this.x - this.dx * this.back, this.z - this.dz * this.back);
    const home = this.house.center;
    this.focus = new THREE.Vector3(lerp(hit.x, home.x, .65), this.house.floor, lerp(hit.z, home.z, .65));
    // The view follows the line of approach, looking over any intervening roofs.
    const far = clamp(65 + this.house.scale * .36 + this.house.size.y * .45, 78, 160);
    this.eye = new THREE.Vector3(this.x - this.dx * far, this.focus.y + 27, this.z - this.dz * far);
    this.close = new THREE.Vector3(this.x - this.dx * 49, this.focus.y + 12, this.z - this.dz * 49);
    for (let d = 16; d <= far; d += 3) {
      const part = life.site.at(this.x - d * this.dx, this.z - d * this.dz);
      if (part) this.eye.y = Math.max(this.eye.y, this.focus.y + Math.min(115, (part.top + 5) * far / d));
      if (part && d <= 49) this.close.y = Math.max(this.close.y, this.focus.y + (part.top + 4) * 49 / d);
    }
    this.shot = c.pose();
    this.fov = c.camera.fov;
  }

  advance(dt, ride) {
    this.t += dt;
    if (this.short) return;
    const { motion: m, sound } = ride, t = this.t;
    const recoil = 1 - (1 - clamp(t / .91, 0, 1)) ** 2;
    m.x = this.x - this.dx * this.back * recoil;
    m.z = this.z - this.dz * this.back * recoil;
    this.house.move(t, this.dx, this.dz);
    this.crowd.update(t);
    this.burst.update(t);
    if (this.landed < landings.length && t >= landings[this.landed]) {
      sound.land(this.landed++);
    }
    if (t >= this.nextShadow && t < landings[2] + .32) {
      ride.invalidateShadow();
      this.nextShadow = t + .10;
    }
  }

  // Apply after the normal suspension and camera. Both are recomputed from
  // scratch next frame, so changing view or leaving early can't strand them.
  frame(ride) {
    if (this.short) return;
    const { c, model, motion: m } = ride, t = this.t;
    const f = clamp(t / 1.03, 0, 1);
    if (m.car) {
      const spin = -TAU * smooth(0, 1, f);
      model.position.y += 4 * f * (1 - f) * 8 + 3 * (1 - Math.cos(spin));
      model.position.x += this.dx * 3 * Math.sin(spin);
      model.position.z += this.dz * 3 * Math.sin(spin);
      model.rotation.z += spin;
    } else {
      // Rear around the hind hooves, then put all four feet back down.
      const rear = Math.sin(Math.PI * f) * .79;
      model.position.y += 1.85 * Math.sin(rear);
      model.rotation.z += rear;
      model.rider.rotation.z -= rear * .65;
    }

    const enter = smooth(0, .52, t), exit = smooth(3.84, duration, t);
    const lift = bounce(t);
    const target = this.focus;
    const camera = c.pose();
    const close = smooth(1.85, 2.84, t);
    const eye = this.eye.clone().lerp(this.close, close);
    eye.y += lift * 12;
    const lookY = target.y + 5 + this.house.size.y * (.37 - .25 * close) + lift * this.house.peak * .62;
    const pitch = Math.atan2(lookY - eye.y, Math.hypot(target.x - eye.x, target.z - eye.z));
    const yaw = Math.atan2(eye.x - target.x, eye.z - target.z);
    const from = exit ? camera : this.shot;
    const amount = enter * (1 - exit);
    const twist = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    const position = from.p.map((v, i) => lerp(v, eye.getComponent(i), amount));
    c.camera.fov = lerp(exit ? c.camera.fov : this.fov, innerWidth < innerHeight ? 74 : 60, amount);
    c.set(position, from.yaw + twist * amount, lerp(from.look, pitch, amount));
    model.rider.visible = !ride.first || amount > .18;
    if (model.hands) model.hands.visible = ride.first && amount <= .18;
  }

  get message() {
    if (this.short) return 'The building has filed a complaint.';
    if (this.t < .75) return '';
    if (this.t < 2.4) return 'Property values are up ' + Math.round(this.house.peak) + ' feet.';
    return this.t > 3.55 && this.t < 4.7 ? 'The matter has settled.' : '';
  }

  get done() { return this.t >= (this.short ? 1.5 : duration); }

  dispose() {
    this.house?.restore();
    this.burst?.dispose();
    this.crowd?.dispose();
  }
}
