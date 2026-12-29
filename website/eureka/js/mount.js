// The ambient figures share instanced meshes. Only the visitor's own ride
// needs separate parts for steering, suspension or the four legs of a horse.
import * as THREE from 'three';
import { Figure, figure, wheelFigure, person, RIGS, loft } from './figures.js';
import { clamp, smooth, LAYER, rgb } from './kit.js';
import { air } from './materials.js';

const brass = rgb(0xb99050), leather = rgb(0x482d1d);
const turn = Math.PI * 2;

function mesh(m, material, color) {
  // Bake the instance tint into vertices marked for a coat or hide.
  if (color) {
    const tint = rgb(color);
    for (let i = 0; i < m.n * 4; i += 4) {
      if (m.col[i + 3] === 255) {
        for (let j = 0; j < 3; j++) m.col[i + j] *= tint[j];
      }
    }
  }
  const model = new THREE.Mesh(m.geometry(), material);
  model.receiveShadow = true;
  return model;
}

function steeringWheel(material) {
  const m = new Figure();
  const rim = angle => [0, .65 * Math.sin(angle), .65 * Math.cos(angle)];
  for (let i = 0; i < 32; i++) {
    const a = rim(i / 32 * turn);
    m.beam(a, rim((i + 1) / 32 * turn), .08, LAYER.paint, leather);
    if (i % 8 === 0) m.beam([0, 0, 0], a, .045, LAYER.paint, brass);
  }
  m.beam([-.07, 0, 0], [.07, 0, 0], .16, LAYER.paint, brass);
  const wheel = mesh(m, material);
  wheel.position.set(1.13, 4.15, -.87);
  return wheel;
}

// Remove only the chosen instance. A second horse can still be taken from
// the same team, and the remaining wagon stays where the team stopped.
export function take(life, { actor, offset }) {
  if (actor.parked) {
    life.remove(actor.parked);
    actor.parked.geometry.dispose();
    actor.parked = null;
  }
  if (!actor.claimed) {
    actor.claimed = true;
    actor.m = new THREE.Matrix4().makeScale(0, 0, 0);
    actor.mesh.setMatrixAt(actor.index, actor.m);
    actor.mesh.instanceMatrix.needsUpdate = true;
  }
  if (offset !== undefined) {
    actor.unhitched ??= new Set();
    actor.unhitched.add(offset);
  }
  if (RIGS[actor.name].horses && actor.name !== 'saddle') {
    park(life, actor);
  }
}

export function park(life, actor) {
  const { name, x, z, dx, dz, own } = actor;
  const model = mesh(figure(name, true, actor.unhitched), life.plain, own);
  model.applyMatrix4(life.pose(x, z, dx, dz, RIGS[name].long));
  model.castShadow = true;
  actor.parked = model;
  life.add(model);
}

/** Take a ride off the ground after its model has been placed there. A car turns somersaults, and a horse rears. */
export function vault(model, { car, yaw, lift, turns }, firstPerson) {
  model.position.y += lift;
  const share = turns % 1;
  if (share && car && !firstPerson) {
    const spin = -turn * smooth(0, 1, share);
    model.position.y += 3 * (1 - Math.cos(spin));
    model.position.x -= Math.sin(yaw) * 3 * Math.sin(spin);
    model.position.z -= Math.cos(yaw) * 3 * Math.sin(spin);
    model.rotation.z += spin;
  } else if (!car) {
    const rear = clamp(lift / 5, 0, 1) * .78;
    model.rotation.z += rear;
    model.rider.rotation.z -= rear * .65;
  }
}

export class Mount extends THREE.Group {
  constructor(life, ride) {
    super();
    this.life = life;
    const material = life.plain, car = ride.car;
    const m = figure(car ? 'auto' : 'saddle', false);
    this.body = mesh(m, material, ride.actor.own);
    this.add(this.body);
    const rider = new Figure();
    person(rider, 0, 0, 0, { seated: true, riding: !car, hat: 1 });
    this.rider = mesh(rider, material, 0x394649);
    this.body.add(this.rider);
    if (car) {
      this.rider.position.set(-.25, 3.08, -.87);
      this.steering = steeringWheel(material);
      this.body.add(this.steering);
      // Driver's sleeves and gloves are only visible from the front seat.
      const hands = new Figure();
      for (const s of [-1, 1]) {
        loft(hands, [[-.84, -.57, .69 * s, .15], [-.24, -.21, .62 * s, .12]],
          8, LAYER.paint, rgb(0x394649));
        loft(hands, [[-.3, -.23, .62 * s, .12], [-.07, -.06, .65 * s, .145],
          [.085, .02, .65 * s, .095]], 8, LAYER.paint, rgb(0x86583d));
      }
      this.hands = mesh(hands, material);
      this.steering.add(this.hands);
      this.wheels = [];
      for (const [x, r] of RIGS.auto.wheels) {
        for (const side of [-1, 1]) {
          const wheel = mesh(wheelFigure(true), material);
          wheel.position.set(x, r, side * RIGS.auto.track);
          wheel.scale.set(r, r, 1);
          this.wheels.push(wheel);
          this.add(wheel);
        }
      }
    } else {
      this.rider.position.set(-.44, 5.18, 0);
      this.parts = m.parts;
      this.rest = this.body.geometry.attributes.position.array.slice();
      const reins = new Figure();
      for (const s of [-1, 1]) reins.beam([.84, 6.07, s * .44], [3.56, 5.29, s * .23], .045, LAYER.paint, leather);
      this.body.add(mesh(reins, material));
    }
    // Project the moving silhouette onto the local slope. This keeps the
    // whole town's cached shadow maps out of the animation loop.
    this.shadow = new THREE.ShaderMaterial({
      uniforms: {
        sun: air.uSun,
        surface: { value: new THREE.Vector3() },
        origin: { value: new THREE.Vector3() },
      },
      transparent: true, depthWrite: false,
      vertexShader: `
        uniform vec3 sun, surface, origin;
        void main() {
          vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
          p -= sun * dot(p - origin, surface) / max(.1, dot(sun, surface));
          p.y += .09;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(.055, .083, .114, .19); }',
    });
    for (const parent of [this.body, this.rider, ...(this.wheels || [])]) {
      const shadow = new THREE.Mesh(parent.geometry, this.shadow);
      shadow.frustumCulled = false;
      parent.add(shadow);
    }
    life.add(this);
  }

  // Each foot travels backwards relative to the body while planted. During
  // recovery the knee folds forward or the hock folds back as the hoof lifts.
  stride(motion) {
    const { speed, phase, gait, steer } = motion;
    const pace = Math.abs(speed), power = smooth(0, 5, pace);
    const attr = this.body.geometry.attributes.position, v = attr.array, rest = this.rest;
    const { neck, tail, legs, ears, back } = this.parts;
    const beat = phase * turn, bob = Math.sin(beat * (pace < 18 ? 2 : 1)) * power;
    const drop = power * smooth(12, 43, pace);
    const height = .13 * bob - drop * .12;
    const reach = Math.min(3.9, gait.length * gait.stance) * power * (speed < 0 ? -1 : 1);
    for (let leg = 0; leg < 4; leg++) {
      const t = (phase + 1 - gait.beats[leg]) % 1;
      const swing = clamp((t - gait.stance) / (1 - gait.stance), 0, 1);
      const flex = Math.sin(swing * Math.PI) * power;
      const stride = reach * (t < gait.stance ? .5 - t / gait.stance : -.5 * Math.cos(swing * Math.PI));
      const lift = flex * (.6 + drop * .72);
      for (let i = legs[leg] * 3; i < (legs[leg + 1] ?? ears) * 3; i += 3) {
        const f = clamp((3.55 - rest[i + 1]) / 3.28, 0, 1);
        const knee = Math.sin(f * Math.PI) * flex;
        v[i] = rest[i] + stride * f + knee * (leg < 2 ? .78 : -.45);
        v[i + 1] = rest[i + 1] + height * (1 - f) + lift * f + knee * .15;
      }
    }
    for (let i = 0; i < v.length; i += 3) {
      const j = i / 3;
      if (j >= legs[0] && j < ears) continue;
      v[i + 1] = rest[i + 1] + height;
      if (j >= tail && j < legs[0]) {
        const loose = clamp((4.75 - rest[i + 1]) / 2.75, 0, 1);
        v[i] = rest[i] - loose * drop * 2;
        v[i + 1] += loose * drop * 1.15;
        v[i + 2] = rest[i + 2] + loose * .37 * Math.sin(beat);
      } else if ((j >= neck && j < tail) || (j >= ears && j < back)) {
        const head = smooth(1.25, 3.1, rest[i]);
        v[i] = rest[i] + head * .22 * drop;
        v[i + 1] += head * (.13 * bob - .27 * drop);
        v[i + 2] = rest[i + 2] - head * steer * .29;
      }
    }
    attr.needsUpdate = true;
    this.rider.position.y = 5.18 + height + .12 * power * Math.abs(Math.cos(beat));
    this.rider.rotation.z = -.13 * drop + bob * .04;
  }

  update(motion, rough, firstPerson, still) {
    const { x, z, yaw, car, speed, roll, pitch, travel, wheelAngle } = motion;
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    const h = (u, v) => this.life.h(x + dx * u - dz * v, z + dz * u + dx * v);
    const half = car ? 4.15 : 1.8;
    const front = h(half, 0), rear = h(-half, 0);
    this.slope = (front - rear) / (half * 2);
    this.position.set(x, (front + rear) / 2, z);
    // Anchor the projected shadow to the ground even during a somersault.
    this.shadow.uniforms.origin.value.copy(this.position);
    this.rotation.set(Math.atan2(h(0, -2) - h(0, 2), 4), yaw + Math.PI / 2, Math.atan(this.slope), 'YZX');
    this.shadow.uniforms.surface.value.set(0, 1, 0).applyQuaternion(this.quaternion);
    this.rider.visible = !firstPerson;
    this.body.rotation.x = still ? 0 : roll;
    if (car) {
      this.hands.visible = firstPerson;
      const bounce = clamp(Math.abs(speed) / 55, 0, 1) * rough;
      this.body.position.y = still ? 0 : bounce * (.065 * Math.sin(travel * .56) + .032 * Math.sin(travel * 1.33));
      this.body.rotation.z = still ? 0 : pitch;
      this.steering.rotation.set(-wheelAngle * 4, 0, -.49, 'ZXY');
      for (const wheel of this.wheels) {
        // The inside tyre follows a smaller circle than the outside tyre.
        const angle = Math.atan(Math.tan(wheelAngle) / (1 + wheel.position.z * Math.tan(wheelAngle) / 8.3));
        wheel.rotation.set(0, wheel.position.x > 0 ? angle : 0, -travel / wheel.scale.x, 'YZX');
      }
    } else this.stride(motion);
  }

  dispose() {
    this.removeFromParent();
    this.shadow.dispose();
    this.traverse(o => { if (o.geometry && o.material !== this.shadow) o.geometry.dispose(); });
  }
}
