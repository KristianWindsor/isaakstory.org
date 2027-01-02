// A car that somebody drives: the body on its springs, turning wheels, and for the visitor's own a cabin to look out of.
import * as THREE from 'three';
import { clamp } from '../kit.js';
import { cemetery, traceRoads } from '../cemetery-plan.js';
import { mph } from '../motion.js';
import { corners } from './cars.js';
import { Shell } from './bodies.js';
import { ModernEngine, VOICES } from './engine.js';
import { bodyMaterial } from './paintwork.js';
import { shadeMaterial, stance } from './fleet.js';

const M = new THREE.Matrix4(), W = new THREE.Matrix4(), C = new THREE.Color();
const countryRoads = cemetery(2026).roads;

/**
 * How each car goes, in feet and seconds. `top` is the top speed in mph that such a car is sold with, and `sixty` the seconds it takes
 * from a standstill to 60 mph with the pedal down, as road tests give them for such cars. `grip` is how hard its tires let it pull away,
 * in g, and `drag` how much the air holds it back: drag × v² feet per second squared at v feet per second. The engine's power follows
 * from these. Without Shift a car cruises up to 55 mph, the supercar 70. `voice` names its recordings (engine.js). The supercar has a
 * seven-speed gearbox that revs to 8,500.
 */
const GOES = {
  k5: { top: 130, sixty: 8.3, drag: 6e-5, voice: 'small' }, sedan: { top: 118, sixty: 8.5, drag: 8.8e-5, voice: 'small' }, suv: { top: 115, sixty: 8.5, drag: 1.05e-4 },
  pickup: { top: 106, sixty: 5.8, grip: .6, drag: 1.25e-4 }, van: { top: 112, sixty: 7.8, drag: 1.05e-4 },
  supercar: { top: 204, sixty: 2.8, grip: 1, drag: 6e-5, cruise: 103, brake: 62, dial: 220, idle: 1000, span: 6400, redline: 8500, tops: [62, 96, 132, 170, 212, 258, 999], voice: 'super' },
};
const ROLL = .45; // the tires' rolling resistance, in feet per second squared

/** Acceleration at full throttle and speed v: as much as the tires allow at first, then as much as the power gives, less the air and the tires. */
const pulling = (grip, power, drag) => (v) => Math.min(grip, power / Math.max(v, .1)) - drag * v * v - ROLL;

/** The power that brings a car from 0 to 60 mph in `sixty` seconds, at the 120 steps a second in which motion.js moves a ride. */
function powered({ top, sixty, grip = .45, drag }) {
  const A = grip * 32.17, T = top * 22 / 15, time = (P) => { const a = pulling(A, P, drag); let v = 0, t = 0; while (v < 88 && t < 60) { v = Math.min(T, v + Math.max(2, a(v)) / 120); t += 1 / 120; } return t; };
  let lo = 50, hi = 20000;
  for (let i = 0; i < 40; i++) { const P = (lo + hi) / 2; if (time(P) > sixty) lo = P; else hi = P; }
  return pulling(A, (lo + hi) / 2, drag);
}
for (const g of Object.values(GOES)) g.pull = powered(g);

/** What the riding code needs to know about a car: the room it takes, how it handles and where the driver's eyes are. */
export function form(s) {
  const reach = Math.max(-s.long[0], s.long[1]) + .1, side = s.across / 2 + .1, radius = side - .1, tall = s.tall > 5, g = GOES[s.name] ?? GOES.sedan;
  return {
    modern: true, engine: ModernEngine, voice: VOICES[g.voice ?? 'pickup'], reach, side, radius, step: [reach - .1, side - .1], discs: [-(reach - radius), 0, reach - radius], base: s.axles[0] - s.axles[1], rear: -s.axles[1], track: s.track, sway: tall ? .8 : .5,
    cruise: g.cruise ?? 81, flat: g.top * 22 / 15, pull: g.pull, hit: 132, back: 17, brake: g.brake ?? 50, dial: g.dial ?? 160, tops: g.tops ?? [24, 41, 62, 88, 118, 152, 190, 999],
    idle: g.idle ?? 760, span: g.span ?? 2500, redline: g.redline ?? 6500, range: s.long[1] - s.long[0] + 9.5,
    seat: { left: s.cab.side, forward: s.cab.eye[0], height: s.cab.eye[1], pitch: -.085 },
  };
}

const one = (g, material, own, n = 1) => { const m = new THREE.InstancedMesh(g, material, n); for (let i = 0; i < n; i++) { m.setMatrixAt(i, M.identity()); m.setColorAt(i, C.set(own)); } m.receiveShadow = true; m.frustumCulled = false; return m; };

/** Another visitor's car, seen from outside. */
export class Car extends THREE.Group {
  constructor(life, { actor }) {
    super();
    const kind = life.fleet.kind(actor.name), s = kind.spec;
    Object.assign(this, { life, actor: actor.name, spec: s, slope: 0 });
    this.body = new THREE.Group(); this.add(this.body);
    this.rider = one(kind.body, kind.material, actor.own); this.body.add(this.rider);
    this.wheels = one(kind.wheel, kind.material, 0xffffff, 4); this.add(this.wheels);
    this.places = corners(s);
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shadeMaterial(), 1);
    this.shade.geometry.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array([s.long[1], s.across / 2, s.tall]), 3)); this.shade.frustumCulled = false; this.shade.renderOrder = 2;
    life.moving.add(this, this.shade);
  }

  update(motion, rough, first, still) {
    const { x, z, yaw, speed, roll, pitch, travel, wheelAngle = 0 } = motion, s = this.spec, dx = -Math.sin(yaw), dz = -Math.cos(yaw), h = (u, v) => this.life.h(x + dx * u - dz * v, z + dz * u + dx * v), [a, b] = s.axles;
    const front = h(a, 0), rear = h(b, 0), left = (h(a, -s.track) + h(b, -s.track)) / 2, right = (h(a, s.track) + h(b, s.track)) / 2;
    this.slope = (front - rear) / (a - b);
    this.position.set(x, (left + right) / 2, z); this.rotation.set(Math.atan2(left - right, s.track * 2), yaw + Math.PI / 2, Math.atan(this.slope), 'YZX');
    const jolt = clamp(Math.abs(speed) / 70, 0, 1) * rough * .5;
    this.body.position.y = still ? 0 : jolt * (.05 * Math.sin(travel * .41) + .022 * Math.sin(travel * 1.07)); this.body.rotation.x = still ? 0 : roll; this.body.rotation.z = still ? 0 : pitch;
    this.places.forEach((c, i) => {
      const angle = c.x > 0 ? Math.atan(Math.tan(wheelAngle) / (1 + c.z * Math.tan(wheelAngle) / (a - b))) : 0;
      M.makeRotationY(angle + (c.side < 0 ? Math.PI : 0)).setPosition(c.x, c.y, c.z).multiply(W.makeRotationZ(-travel / s.wheel.radius * c.side)); this.wheels.setMatrixAt(i, M);
    });
    this.wheels.instanceMatrix.needsUpdate = true;
    this.shade.setMatrixAt(0, stance((p, q) => this.life.h(p, q), s, x, z, dx, dz)); this.shade.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.removeFromParent(); this.shade.removeFromParent();
    this.shade.geometry.dispose(); this.shade.material.dispose();
    for (const m of [this.rider, this.wheels, this.shade]) m.dispose();
  }
}

/** The visitor's own car. */
export class Driver extends Car {
  constructor(life, { actor }) {
    super(life, { actor });
    const kind = life.fleet.kind(actor.name), s = kind.spec;
    this.hands = new THREE.Group(); // seen from the driver's seat: the hood through the windshield, and the cabin
    this.front = bodyMaterial(kind.maps, { hood: s.cab.cowl[0] - .12, mirrors: s.across / 2 - .04 });
    this.hands.add(one(kind.body, this.front, actor.own), this.cabin(kind));
    this.body.add(this.hands);
    life.add(this, this.shade);
  }

  /** Dashboard, screens, steering wheel, pillars, doors and seats, sized to the car's own windshield. */
  cabin({ spec: s, swatch, maps }) {
    const material = this.lining = bodyMaterial(maps, { inside: true });
    const g = new THREE.Group(), c = s.cab, [ex, ey] = c.eye, [cx, cy] = c.cowl, [hx, hy] = c.head, half = s.across / 2, shell = new Shell(), inner = half - .42, top = half - .98, dash = cy - .1, face = ex + 1.72;
    const slab = (list, uv) => shell.tube(list, uv, { closed: false, caps: false }), strip = (profile, z0, z1, uv, n = 1) => slab(Array.from({ length: n + 1 }, (_, i) => profile.map(([x, y]) => [x, y, z0 + (z1 - z0) * i / n])), uv);
    const beam = (a, b, w, h, uv) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(0, 0, 1).cross(d).normalize(), v = d.clone().cross(u), ring = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map((k) => p[k] + u.getComponent(k) * i * h + v.getComponent(k) * j * w)); shell.tube([ring(a), ring(b)], uv); };
    const black = swatch('black'), trim = swatch('trim'), gray = swatch('cloth'), satin = swatch('satin'), roof = swatch('headliner'), dark = swatch('dark');
    // dashboard: a long shelf under the glass, a soft brow and a face that drops away to the knees
    const brow = [[cx + .1, dash - .02], [cx - .7, dash + .05], [face + .28, dash + .04], [face + .06, dash - .03], [face, dash - .16]], low = [[face, dash - .16], [face + .05, dash - .42], [face + .12, dash - .52]], knee = [[face + .12, dash - .52], [face + .26, dash - .95], [face + .55, dash - 1.5]];
    strip(brow, inner, -inner, trim); strip(low, inner, -inner, black); strip(knee, inner, -inner, trim);
    for (const z of [-inner + .3, inner - .3, .26, .72]) shell.box([face + .03, dash - .3, z], [.02, .07, .17], dark); strip([[face - .012, dash - .43], [face - .012, dash - .455]], inner, -inner, satin);
    // one long panel holds the gauges and the screen
    shell.box([face + .02, dash + .03, -c.side + .56], [.05, .235, 1.18], black);
    shell.box([(cx + face) / 2 - .5, dash - 1.05, .02], [1.1, .3, .38], trim); shell.box([ex + .3, dash - 1.32, .02], [1.6, .16, .4], gray); shell.box([ex + 1.0, dash - 1.08, .02], [.1, .16, .08], black);
    for (const side of [-1, 1]) {
      const z = side * inner, sill = cy - .02;
      strip([[ex - 4.6, sill], [cx, sill]].map(([x, y]) => [x, y]), z * .985, z + side * .22, trim); // window sill
      const q = [gray, gray, gray, gray], panel = [[ex - 4.6, sill - 2, z], [cx, sill - 2, z], [cx, sill, z], [ex - 4.6, sill, z]]; shell.quad(...(side > 0 ? panel.slice().reverse() : panel), q); shell.box([ex + .15, sill - .62, z - side * .12], [1.1, .06, .16], trim);
      beam([cx + .05, cy - .1, side * (inner + .1)], [hx, hy - .04, side * top], .085, .075, roof); beam([ex - .62, sill - .1, side * (inner + .02)], [ex - .75, hy + .02, side * (top + .04)], .1, .17, roof); beam([hx, hy - .05, side * top], [ex - 4.2, hy, side * top], .07, .05, roof);
    }
    strip([[hx + .04, hy - .02], [ex - .5, hy + .12], [ex - 4.4, hy + .06]], -top, top, roof, 1); strip([[hx + .05, hy - .06], [hx - .02, hy - .02]], -top, top, dark);
    for (const z of [-c.side, c.side]) shell.box([hx - .17, hy - .06, z], [.22, .018, .62], roof); // sun visors
    beam([hx + .06, hy - .02, .02], [hx + .05, hy - .24, .02], .03, .03, black); shell.box([hx + .04, hy - .3, .02], [.03, .085, .34], black); shell.box([hx + .005, hy - .3, .02], [.006, .068, .315], swatch('chrome'));
    // seats, front and back
    for (const z of [-c.side, c.side]) { shell.box([ex - .1, ey - 2.35, z], [.85, .2, .78], gray); shell.box([ex - 1.12, ey - 1.45, z], [.2, .95, .74], gray); shell.box([ex - 1.22, ey - .22, z], [.12, .24, .36], gray); }
    shell.box([ex - 3.3, ey - 2.3, 0], [.8, .24, inner - .1], gray); shell.box([ex - 4.2, ey - 1.35, 0], [.2, .9, inner - .15], gray); shell.box([ex, ey - 2.95, 0], [4.6, .05, inner], dark);
    g.add(new THREE.Mesh(shell.finish(40), material));
    // screens
    this.canvas = document.createElement('canvas'); this.canvas.width = 1024; this.canvas.height = 208; this.screen = new THREE.CanvasTexture(this.canvas); this.screen.colorSpace = THREE.SRGBColorSpace; this.screen.anisotropy = 4;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.26, .42), new THREE.MeshBasicMaterial({ map: this.screen, fog: false, toneMapped: false })); glass.rotation.y = -Math.PI / 2; glass.position.set(face - .034, dash + .03, -c.side + .56); g.add(glass);
    // the wheel, with the driver's hands on it
    const rim = new Shell(), ring = (a, r, k) => Array.from({ length: 8 }, (_, i) => { const t = i / 8 * Math.PI * 2; return [Math.sin(t) * k, Math.cos(a) * (r + Math.cos(t) * k), Math.sin(a) * (r + Math.cos(t) * k)]; }), R = .62;
    rim.tube(Array.from({ length: 41 }, (_, i) => ring(-i / 40 * Math.PI * 2, R, .058)), black, { caps: false });
    for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) { const y = Math.cos(a), z = Math.sin(a), w = .085, P = (r, o, x) => [x, y * r - z * o, z * r + y * o], quad = (x, flip) => { const q = [P(.1, -w, x), P(R, -w * .6, x * .6), P(R, w * .6, x * .6), P(.1, w, x)]; rim.quad(...(flip ? q.reverse() : q), [satin, satin, satin, satin]); }; quad(-.05, true); quad(-.05, false); }
    const disc = (r, x, n = 20) => Array.from({ length: n }, (_, i) => [x, Math.cos(-i / n * Math.PI * 2) * r * .82, Math.sin(-i / n * Math.PI * 2) * r]); rim.tube([disc(.22, .06), disc(.215, -.05), disc(.16, -.09)], trim);
    const grip = new Shell(), skin = swatch('skin'), sleeve = swatch('gray');
    for (const side of [-1, 1]) {
      const knuckle = (x, y, z, r) => { const rings = []; for (let i = 0; i <= 6; i++) { const p = (i / 6 - .5) * Math.PI, q = Math.max(.02, Math.cos(p)) * r; rings.push(Array.from({ length: 10 }, (_, j) => { const t = -j / 10 * Math.PI * 2; return [x + Math.cos(t) * q * .8, y + Math.sin(p) * r * 1.25, z + Math.sin(t) * q]; })); } grip.tube(rings, skin); };
      for (const [dx, dy, dz, r] of [[-.06, .02, 0, .11], [.05, .06, .02, .085], [-.05, .11, .02, .06], [-.1, -.06, .05, .09]]) knuckle(dx, dy + .06, side * (R + dz), r);
      const arm = [[-.13, -.08, side * (R + .06), .075], [-.5, -.38, side * (R + .12), .1], [-.95, -.66, side * (R + .1), .13]], tube = (list, uv) => grip.tube(list.map(([x, y, z, r]) => Array.from({ length: 10 }, (_, i) => { const t = i / 10 * Math.PI * 2; return [x + Math.sin(t) * r * .6, y + Math.sin(t) * r * .8, z + Math.cos(t) * r]; })), uv, { caps: true });
      tube(arm.slice(0, 2).concat([[-.72, -.52, side * (R + .11), .115]]), skin); tube([[-.68, -.49, side * (R + .11), .14], [-1.25, -.85, side * (R + .02), .19]], sleeve);
    }
    this.steering = new THREE.Mesh(rim.finish(40), material); this.steering.position.set(face - .3, dash - .33, -c.side); this.grip = new THREE.Mesh(grip.finish(50), material); this.grip.position.copy(this.steering.position); g.add(this.steering, this.grip);
    return g;
  }

  /** Speed, gear and a small street map on the panel. */
  gauges(motion) {
    const speed = Math.round(mph(motion.speed)), gear = motion.speed < -.1 ? 'R' : speed ? 'D' : 'P', key = [speed, gear, Math.round(motion.x / 5), Math.round(motion.z / 5), Math.round(motion.yaw * 30)].join(); if (key === this.shown) return; this.shown = key;
    const g = this.canvas.getContext('2d'), arc = (x, share, name) => { g.lineWidth = 13; g.strokeStyle = '#26313d'; g.beginPath(); g.arc(x, 112, 78, Math.PI * .8, Math.PI * 2.2); g.stroke(); g.strokeStyle = '#d9e6f2'; g.beginPath(); g.arc(x, 112, 78, Math.PI * .8, Math.PI * (.8 + 1.4 * clamp(share, .01, 1))); g.stroke(); g.fillStyle = '#7f93a6'; g.font = '500 20px "Helvetica Neue", Arial, sans-serif'; g.fillText(name, x, 178); };
    g.fillStyle = '#080b0f'; g.fillRect(0, 0, 1024, 208); g.textAlign = 'center'; g.textBaseline = 'middle';
    arc(130, speed / motion.form.dial, 'MPH'); arc(420, (motion.revs || 750) / motion.form.redline, 'RPM');
    g.fillStyle = '#f3f7fa'; g.font = '600 66px "Helvetica Neue", Arial, sans-serif'; g.fillText(String(speed), 130, 112); g.font = '600 58px "Helvetica Neue", Arial, sans-serif'; g.fillText(gear, 420, 112);
    g.fillStyle = '#9fb0bf'; g.font = '500 21px "Helvetica Neue", Arial, sans-serif'; g.fillText('86°F', 275, 40); g.fillText('5:20', 275, 178); // when the sun stands where season.js has it
    g.save(); g.beginPath(); g.rect(560, 10, 454, 188); g.clip(); g.fillStyle = '#1b2430'; g.fillRect(560, 10, 454, 188); g.translate(787, 116); g.scale(.17, .17); g.rotate(motion.yaw); g.translate(-motion.x, -motion.z); g.lineCap = 'round';
    for (const s of this.life.streets.list) { g.strokeStyle = s.curb ? '#6f8296' : '#46566a'; g.lineWidth = Math.max(26, s.width * .8); g.beginPath(); s.line.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
    g.strokeStyle = '#96866e'; g.lineWidth = 22;
    traceRoads(g, countryRoads, () => g.stroke());
    g.restore(); g.fillStyle = '#ff5a4d'; g.beginPath(); g.moveTo(787, 98); g.lineTo(800, 130); g.lineTo(787, 122); g.lineTo(774, 130); g.fill();
    this.screen.needsUpdate = true;
  }

  update(motion, rough, first, still) {
    super.update(motion, rough, first, still);
    const { x, z, yaw, wheelAngle = 0 } = motion;
    this.rider.visible = !first; this.hands.visible = first;
    this.steering.rotation.set(-wheelAngle * 5.5, 0, -.42, 'ZXY'); this.grip.rotation.set(clamp(-wheelAngle * 2.4, -.5, .5), 0, -.42, 'ZXY');
    this.life.fleet.ride = { name: this.actor, x, z, dx: -Math.sin(yaw), dz: -Math.cos(yaw) }; // the traffic stops for it
    if (first) this.gauges(motion);
  }

  dispose() {
    super.dispose();
    this.life.fleet.ride = null; this.front.dispose(); this.lining.dispose(); this.screen.dispose();
    for (const m of this.hands.children[1].children) { m.geometry.dispose(); if (m.material.map === this.screen) m.material.dispose(); }
    this.hands.children[0].dispose();
  }
}
