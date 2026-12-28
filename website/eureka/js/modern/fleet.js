// Every car in the town, parked or moving. Near cars are drawn in full and the rest as plain shells.
import * as THREE from 'three';
import { air } from '../materials.js';
import { build, corners } from './cars.js';
import { at } from './routes.js';
import { FlyingCopy } from '../loose.js';

const M = new THREE.Matrix4(), W = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), C = new THREE.Color(), NONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Stand a car on the ground under its four wheels. */
export function stance(h, spec, x, z, dx, dz, out = new THREE.Matrix4()) {
  const [a, b] = spec.axles, t = spec.track, w = (l, s) => h(x + dx * l - dz * s, z + dz * l + dx * s), fr = w(a, t), fl = w(a, -t), rr = w(b, t), rl = w(b, -t);
  X.set(dx * (a - b), (fr + fl - rr - rl) / 2, dz * (a - b)).normalize(); Z.set(-dz * t * 2, (fr + rr - fl - rl) / 2, dx * t * 2).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
  return out.makeBasis(X, Y, Z).setPosition(x, (fr + fl + rr + rl) / 4 - (a + b) / 2 * X.y, z);
}

export class Fleet extends THREE.Group {
  constructor(h, { small = false } = {}) {
    super();
    Object.assign(this, { h, small, parked: [], moving: [], kinds: new Map(), near: small ? 100 : 175, seen: new THREE.Vector3(1e9, 0, 0) });
  }
  kind(name) {
    if (!this.kinds.has(name)) this.kinds.set(name, build(name, { small: this.small, aniso: this.small ? 4 : 8 }));
    return this.kinds.get(name);
  }
  /** What a crash needs to know about a car. */
  equip(q) {
    const { spec } = this.kind(q.name), [back, front] = spec.long, { across, tall } = spec, long = front - back, mid = (front + back) / 2;
    Object.assign(q, {
      tall, boxes: [[mid, tall * .33, 0, long, tall * .52, across], [mid - long * .06, tall * .78, 0, long * .52, tall * .42, across * .84]],
      toggle: () => this.sort(),
      model: (life, body) => {
        const { k, wheels } = this.groups.find((g) => g.name === q.name);
        return new FlyingCopy(life, body, [{ geometry: k.body, material: k.material, at: [q.m], color: q.own }, { geometry: k.wheel, material: k.material, at: wheels.map((w) => q.m.clone().multiply(w)), color: 0xffffff }]);
      },
    });
  }
  /** Give every parked and moving car its place in the shared meshes. */
  build() {
    this.meshes?.forEach((m) => { m.removeFromParent(); m.dispose(); });
    this.meshes = []; this.groups = [];
    const make = (g, material, n, shadow) => { const m = new THREE.InstancedMesh(g, material, n); m.setColorAt(0, C.set(0xffffff)); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.add(m); this.meshes.push(m); return m; };
    for (const name of new Set([...this.parked, ...this.moving].map((q) => q.name))) {
      const k = this.kind(name), n = this.parked.filter((q) => q.name === name).length + 24, moving = this.moving.filter((q) => q.name === name), wheels = corners(k.spec).map((c) => W.clone().makeRotationY(c.side < 0 ? Math.PI : 0).setPosition(c.x, c.y, c.z));
      const g = { name, k, wheels, body: make(k.body, k.material, n, true), rims: make(k.wheel, k.material, n * 4, true), low: make(k.low, k.material, n, true), moving };
      if (moving.length) { g.running = make(k.body, k.material, moving.length, false); g.turning = make(k.wheel, k.material, moving.length * 4, false); g.passing = make(k.low, k.material, moving.length, false); for (let i = 0; i < moving.length * 4; i++) g.turning.setColorAt(i, C.set(0xffffff)); }
      this.groups.push(g);
    }
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shadeMaterial(), this.parked.length + this.moving.length + 24);
    this.shade.geometry.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array(this.shade.count * 3), 3));
    this.shade.frustumCulled = false; this.shade.renderOrder = 2; this.add(this.shade); this.meshes.push(this.shade);
    for (const q of this.moving) this.place(q);
    for (const q of [...this.parked, ...this.moving]) this.equip(q);
    this.sort();
  }
  place(q) {
    const r = q.round, k = this.kind(q.name).spec, [x, z] = at(r, q.s), f = at(r, q.s, 4.6), b = at(r, q.s, -4.6), l = Math.hypot(f[0] - b[0], f[1] - b[1]) || 1;
    Object.assign(q, { x, z, dx: (f[0] - b[0]) / l, dz: (f[1] - b[1]) / l });
    q.m = stance(this.h, k, q.x, q.z, q.dx, q.dz, q.m);
  }
  /** Choose which cars to draw in full, from where the visitor is. */
  sort(eye = this.seen) {
    this.seen.copy(eye); let shade = 0;
    const size = this.shade.geometry.attributes.size;
    for (const g of this.groups) {
      let full = 0, plain = 0;
      for (const q of this.parked) {
        if (q.name !== g.name || q.flying) continue;
        q.m ??= stance(this.h, g.k.spec, q.x, q.z, q.dx, q.dz);
        if (Math.hypot(q.x - eye.x, q.z - eye.z, eye.y - this.ground(q)) < this.near) { g.body.setMatrixAt(full, q.m); g.body.setColorAt(full, C.set(q.own)); g.wheels.forEach((w, i) => g.rims.setMatrixAt(full * 4 + i, M.multiplyMatrices(q.m, w))); full++; }
        else { g.low.setMatrixAt(plain, q.m); g.low.setColorAt(plain, C.set(q.own)); plain++; }
        this.shade.setMatrixAt(shade, q.m); size.setXYZ(shade++, g.k.spec.long[1], g.k.spec.across / 2, 0);
      }
      g.body.count = full; g.rims.count = full * 4; g.low.count = plain;
      for (const m of [g.body, g.rims, g.low]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    this.still = shade; this.shade.count = shade + this.moving.length;
    for (const g of this.groups) g.moving.forEach((q) => { q.shade = shade; size.setXYZ(shade++, g.k.spec.long[1], g.k.spec.across / 2, g.k.spec.tall); });
    size.needsUpdate = this.shade.instanceMatrix.needsUpdate = true;
  }
  ground(q) { return q.m.elements[13]; }

  /** Drive on. `ahead` lists the people the traffic must stop for. `ride` is the car the visitor drives, if any. */
  update(dt, eye, ahead = []) {
    if (eye && this.seen.distanceTo(eye) > this.near * .16) this.sort(eye);
    for (const q of this.moving) {
      if (q.claimed || q.flying) continue;
      const front = this.kind(q.name).spec.long[1]; let want = at(q.round, q.s)[2];
      // brake evenly, at 17 feet per second squared, to stop 4 feet short of whatever is in the way
      const stop = (p, along, across) => { const x = p.x - q.x, z = p.z - q.z, a = x * q.dx + z * q.dz; if (a > 0 && Math.abs(z * q.dx - x * q.dz) < across + 3.2) want = Math.min(want, Math.sqrt(34 * Math.max(0, a - front - along - 4))); };
      const car = (p) => { const s = this.kind(p.name).spec, l = Math.max(-s.long[0], s.long[1]), w = s.across / 2, c = Math.abs(p.dx * q.dx + p.dz * q.dz), t = Math.abs(p.dx * q.dz - p.dz * q.dx); stop(p, c * l + t * w, t * l + c * w); };
      for (const p of ahead) stop(p, 5, 1.8);
      if (this.ride) car(this.ride);
      for (const p of this.parked) if (p.left && !p.flying) car(p); // where the visitor got out
      for (const o of this.moving) if (o !== q && !o.claimed && !o.flying && (o.dx * q.dx + o.dz * q.dz > .4 || o.order < q.order)) car(o);
      if (q.waiting) want = 0;
      q.v += Math.max(-26 * dt, Math.min(8 * dt, want - q.v)); q.v = Math.max(0, q.v); q.s += q.v * dt; q.roll += q.v * dt;
      this.place(q);
    }
    for (const g of this.groups) {
      if (!g.running) continue;
      let full = 0, plain = 0;
      for (const q of g.moving) {
        const gone = q.claimed || q.flying;
        this.shade.setMatrixAt(q.shade, gone ? NONE : q.m);
        if (gone) continue;
        if (Math.hypot(q.x - this.seen.x, q.z - this.seen.z, this.seen.y - this.ground(q)) > this.near * 1.3) { g.passing.setMatrixAt(plain, q.m); g.passing.setColorAt(plain++, C.set(q.own)); continue; }
        g.running.setMatrixAt(full, q.m); g.running.setColorAt(full, C.set(q.own));
        g.wheels.forEach((w, j) => { M.multiplyMatrices(q.m, w); W.makeRotationZ(-q.roll / g.k.spec.wheel.radius * (j % 2 ? -1 : 1)); g.turning.setMatrixAt(full * 4 + j, M.multiply(W)); });
        full++;
      }
      g.running.count = full; g.turning.count = full * 4; g.passing.count = plain;
      for (const m of [g.running, g.turning, g.passing]) m.instanceMatrix.needsUpdate = true;
      for (const m of [g.running, g.passing]) m.instanceColor.needsUpdate = true;
    }
    this.shade.instanceMatrix.needsUpdate = true;
  }
  /** Take one car out, or put one in, without disturbing the rest. */
  remove(q) { if (q.round) q.claimed = true; this.parked = this.parked.filter((o) => o !== q); this.sort(); }
  leave(q) { q.m = null; q.claimed = false; q.left = true; if (!this.groups.some((g) => g.name === q.name)) { this.parked.push(q); this.build(); } else { this.parked.push(q); this.equip(q); this.sort(); } }
  dispose() { this.meshes.forEach((m) => m.dispose()); this.shade.geometry.dispose(); this.shade.material.dispose(); for (const k of this.kinds.values()) k.dispose(); }
}

/** The dark under a car, and for one that moves the shadow it throws, which the still shadow maps can't show. */
export function shadeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uSun: air.uSun },
    vertexShader: /* glsl */`attribute vec3 size; uniform vec3 uSun; varying vec2 vAt; varying vec3 vSize; varying vec2 vLean;
      void main() {
        vec3 along = instanceMatrix[ 0 ].xyz, side = instanceMatrix[ 2 ].xyz; vLean = - vec2( dot( uSun, along ), dot( uSun, side ) ) / max( uSun.y, 0.2 ) * size.z;
        vec2 room = size.xy + 1.6 + abs( vLean ); vAt = position.xz * room; vSize = size; vec4 at = instanceMatrix * vec4( vAt.x, 0.07, vAt.y, 1.0 ); gl_Position = projectionMatrix * modelViewMatrix * at;
      }`,
    fragmentShader: /* glsl */`varying vec2 vAt; varying vec3 vSize; varying vec2 vLean;
      float box( vec2 p, vec2 b, float r ) { vec2 q = abs( p ) - b + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
      void main() {
        float under = 1.0 - smoothstep( -1.0, 1.1, box( vAt, vSize.xy - vec2( 0.35, 0.2 ), 1.0 ) ), thrown = 0.0;
        if ( vSize.z > 0.0 ) { float d = 1e3; for ( int i = 0; i < 7; i++ ) { float t = float( i ) / 6.0, up = smoothstep( 0.5, 0.62, t ); d = min( d, box( vAt - vLean * t, mix( vSize.xy, vec2( vSize.x * 0.5, vSize.y * 0.78 ), up ), 0.9 ) ); } thrown = 1.0 - smoothstep( -0.25, 0.3, d ); }
        gl_FragColor = vec4( 0.03, 0.035, 0.05, max( under * 0.72, thrown * 0.52 ) );
      }`,
  });
}
