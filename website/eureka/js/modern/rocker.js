// The woman on the porch and her rocking chair. She is made up, like everyone else in the town of 2020.
// Feet, facing +x, with the floor at y = 0 and the chair's middle at the origin.
import * as THREE from 'three';
import { LAYER, Mesher, rgb, shade } from '../kit.js';
import { Clay, Figures } from './sculpt.js';

const CURVE = 4.2, SEAT = 1.42; // the rockers are part of a circle this large
const CHAIR = 0, CHEST = 1, HEAD = 2, ARMS = [3, 6], LEGS = [9, 11], HIPS = 13, V = (a) => new THREE.Vector3(...a);
const REST = [[0, 0, 0], [-.42, 2.2, 0], [-.55, 3.42, 0], ...[-1, 1].flatMap((s) => [[-.52, 3.14, s * .5], [-.4, 2.32, s * .72], [.32, 2.3, s * .55]]), ...[-1, 1].flatMap((s) => [[1.2, 1.76, s * .28], [1.28, .32, s * .26]]), [0, 0, 0]], rest = REST.map(V);
/** The lap, where a cat can lie. */
export const LAP = [.52, 2.0, 0];

const SKIN = rgb(0xe0aa8a), HAIR = rgb(0xe2d4bc), WOOL = rgb(0xe3d3b4), LENS = rgb(0x3a3230), SLIPPER = rgb(0xa35c6b), LIP = rgb(0xb5625a), SOCK = rgb(0xe6e1d8);
function woman(step) {
  const clay = new Clay(), f = (joint, a, b, r0, r1 = r0, o = {}) => ({ joint, a, b, r: [r0, r1], ...o }), both = (g) => [-1, 1].flatMap((s) => g(s, s < 0 ? 0 : 1));
  // a printed dress over the hips and knees, down to the calves
  clay.mold([
    f(HIPS, [-.3, 1.78, -.16], [-.3, 1.78, .16], .4), f(CHEST, [-.36, 2.1, 0], [-.43, 2.5, 0], .4, .37, { flat: 1.18 }), f(CHEST, [-.43, 2.5, 0], [-.52, 3.0, 0], .37, .3, { flat: 1.3 }), ...both((s) => [f(CHEST, [-.22, 2.72, s * .17], [-.24, 2.7, s * .19], .2)]),
    ...both((s, i) => [f(HIPS, [-.22, 1.72, s * .22], [1.0, 1.74, s * .27], .31, .25), f(LEGS[i], [1.12, 1.68, s * .27], [1.2, .95, s * .27], .26, .27)]), f(HIPS, [.1, 1.72, 0], [1.05, 1.68, 0], .26, .24), f(LEGS[0], [1.12, 1.55, -.05], [1.18, .95, -.05], .24, .25), f(LEGS[1], [1.12, 1.55, .05], [1.18, .95, .05], .24, .25),
  ], { step, melt: .2, soft: .07, kind: 3, cuts: [f(0, [1.2, .2, -.6], [1.2, .2, .6], .68)] });
  // a cardigan, open in front
  clay.mold([
    f(HIPS, [-.38, 1.8, -.2], [-.38, 1.8, .2], .4), f(CHEST, [-.42, 2.1, 0], [-.48, 2.55, 0], .43, .41, { flat: 1.22 }), f(CHEST, [-.48, 2.55, 0], [-.56, 3.0, 0], .41, .3, { flat: 1.4 }), f(CHEST, [-.55, 3.1, -.36], [-.55, 3.1, .36], .2), ...both((s) => [f(CHEST, [-.27, 2.72, s * .22], [-.28, 2.7, s * .22], .2)]),
    ...both((s, i) => [f(ARMS[i], [-.53, 3.1, s * .5], [-.4, 2.36, s * .72], .2, .155), f(ARMS[i] + 1, [-.4, 2.33, s * .72], [.2, 2.3, s * .585], .155, .115)]),
  ], { step, melt: .1, soft: .05, color: WOOL, cuts: [f(0, [.0, 1.7, 0], [.0, 3.1, 0], .37, .3), f(0, [-.4, 3.45, 0], [-.46, 3.5, 0], .26)] });
  // face, neck, hands and shins
  const fine = step * .62, L = [-.55, 3.42, 0], at = (x, y, z) => [L[0] + x, L[1] + y, z];
  clay.mold([
    f(CHEST, [-.54, 3.05, 0], [-.54, 3.3, 0], .2, .17), f(HEAD, at(.0, -.08, 0), at(.04, .12, 0), .165, .18), f(HEAD, at(.05, .5, 0), at(.02, .56, 0), .34, .33, { flat: .86 }), f(HEAD, at(.1, .28, 0), at(.17, .26, 0), .245, .2, { flat: .92 }), f(HEAD, at(.26, .14, 0), at(.29, .14, 0), .1, .085),
    f(HEAD, at(.36, .5, 0), at(.42, .39, 0), .036, .052, { melt: .06 }), ...both((s) => [f(HEAD, at(.26, .33, s * .13), at(.24, .3, s * .15), .1, .1), f(HEAD, at(.06, .42, s * .29), at(.05, .36, s * .28), .055, .04, { melt: .04 }), f(HEAD, at(.33, .565, s * .11), at(.29, .56, s * .18), .035, .03)]),
  ], { step: fine, melt: .1, soft: .04, color: SKIN });
  const spot = (r, tall, c, off) => { for (const s of [-1, 1]) clay.sheet(Array.from({ length: 4 }, (_, i) => Array.from({ length: 13 }, (_, j) => { const a = j / 12 * Math.PI * 2, q = r * i / 3; return clay.press(at(.32, .478 + Math.sin(a) * q * tall, s * .118 - Math.cos(a) * q), [.95, 0, s * .3], off); })), HEAD, c, { flipped: true }); };
  spot(.05, .62, rgb(0x9a6a55), .001); spot(.041, .5, [.9, .88, .84], .003); spot(.021, .95, rgb(0x46616e), .006); spot(.01, 1, [.03, .03, .03], .009); // lashes, the white, iris and pupil
  clay.sheet(Array.from({ length: 3 }, (_, i) => Array.from({ length: 9 }, (_, j) => { const u = j / 4 - 1; return clay.press(at(.4, .225 + .024 * u * u + (i - 1) * .019 * (1 - u * u), -u * .09), [1, 0, 0], .005); })), HEAD, LIP);
  clay.mold([...both((s, i) => { const [x, y, z] = REST[ARMS[i] + 2], c = -s; return [f(ARMS[i] + 1, [.1, 2.3, s * .605], [x - .02, y, z], .085, .075), f(ARMS[i] + 2, [x, y - .005, z], [x + .2, y - .015, z + c * .03], .078, .088, { melt: .05 }), ...[-.06, -.02, .02, .06].map((d, k) => f(ARMS[i] + 2, [x + .24, y - .02, z + c * .03 + d], [x + .42 - .03 * Math.abs(k - 1.4), y - .07, z + c * .03 + d * 1.15], .031, .025, { melt: .012 })), f(ARMS[i] + 2, [x + .08, y - .01, z + c * .07], [x + .24, y - .05, z + c * .15], .034, .027, { melt: .03 })]; })], { step: fine, melt: .05, soft: .03, color: SKIN });
  clay.mold([...both((s, i) => [f(LEGS[i], [1.2, 1.0, s * .27], [1.27, .42, s * .26], .15, .1)])], { step: fine, melt: .02, soft: .02, color: SKIN });
  clay.mold([...both((s, i) => { const [x, , z] = REST[LEGS[i] + 1]; return [f(LEGS[i] + 1, [x, .46, z], [x, .28, z], .105, .11, { color: SOCK }), f(LEGS[i] + 1, [x - .06, .13, z], [x + .24, .12, z + s * .03], .125, .13), f(LEGS[i] + 1, [x + .24, .115, z + s * .03], [x + .5, .1, z + s * .05], .13, .1)]; })], { step: fine, melt: .05, soft: .02, color: SLIPPER });
  // gray hair pinned up in a bun
  clay.mold([f(HEAD, at(-.03, .56, 0), at(-.06, .62, 0), .385, .36, { flat: .87 }), f(HEAD, at(-.12, .4, 0), at(-.12, .2, 0), .28, .2, { flat: .9 }), f(HEAD, at(-.3, .86, 0), at(-.34, .92, 0), .17, .15), ...both((s) => [f(HEAD, at(.16, .8, s * .08), at(.02, .56, s * .29), .11, .07)])],
    { step: fine, melt: .07, soft: .02, color: HAIR, cuts: [f(0, at(.38, .42, 0), at(.33, .1, 0), .34, .36, { flat: .8 })] });
  // glasses
  for (const s of [-1, 1]) {
    const c = at(.415, .475, s * .135), rows = Array.from({ length: 19 }, (_, i) => { const a = i / 18 * Math.PI * 2; return Array.from({ length: 6 }, (_, j) => { const b = j / 5 * Math.PI * 2, q = .1 + Math.cos(b) * .008; return [c[0] + Math.sin(b) * .008 - Math.abs(Math.cos(a) * q + .02) * .1, c[1] + Math.sin(a) * q * .86, c[2] + Math.cos(a) * q]; }); });
    clay.sheet(rows, HEAD, LENS); const rod = (a, b, r = .01) => clay.sheet([a, b].map((p) => Array.from({ length: 6 }, (_, j) => { const t = j / 5 * Math.PI * 2, along = Math.abs(a[0] - b[0]) > .1; return [p[0] + (along ? 0 : Math.cos(t) * r), p[1] + Math.sin(t) * r, p[2] + (along ? Math.cos(t) * r : 0)]; })), HEAD, LENS, { flipped: true });
    rod(at(.4, .5, s * .235), at(.06, .49, s * .315)); if (s > 0) rod(at(.415, .49, -.04), at(.415, .49, .04));
  }
  return clay;
}
/** Small flowers on the cloth, and a crease or two. */
const CLOTH = /* glsl */`
  if ( kind == 3.0 ) {
    c = vec3( 0.36, 0.085, 0.1 ); vec3 w = abs( vForm ); vec2 q = ( w.z > max( w.x, w.y ) ? at.xy : w.y > w.x ? at.xz : at.zy ) * 7.0, i = floor( q ), h = fract( sin( vec2( dot( i, vec2( 127.1, 311.7 ) ), dot( i, vec2( 269.5, 183.3 ) ) ) ) * 43758.5 ), p = fract( q ) - 0.5 - ( h - 0.5 ) * 0.4;
    float a = atan( p.y, p.x ), r = length( p ); c = mix( c, mix( vec3( 0.85, 0.6, 0.5 ), vec3( 0.88, 0.82, 0.68 ), step( 0.5, h.x ) ), smoothstep( 0.03, 0.0, r - 0.17 - 0.06 * cos( a * 5.0 + h.y * 6.0 ) ) ); c = mix( c, vec3( 0.75, 0.5, 0.1 ), smoothstep( 0.02, 0.0, r - 0.06 ) );
  }
  c *= 0.94 + 0.12 * texture2D( uNoise, at.xy * 0.8 + at.z * 0.6 ).r;`;

function chair() {
  const m = new Mesher(6000), wood = rgb(0xf1efe8), dark = shade(wood, .9), P = LAYER.paint, bar = (a, b, w, h = w, c = wood) => m.beam(a, b, w, P, c, h);
  for (const s of [-1, 1]) {
    const z = s * .92, rock = (x) => CURVE - Math.sqrt(CURVE * CURVE - x * x) + .07;
    for (let i = 0; i < 14; i++) { const [a, b] = [i, i + 1].map((k) => -1.75 + k * 3.2 / 14); bar([a, rock(a), z], [b, rock(b), z], .13, .15, dark); }
    bar([.78, rock(.78), z], [.74, 2.2, z], .15); bar([-.78, rock(.78), z], [-1.42, 4.35, z * .94], .15); // front leg, and the back leg with the post
    bar([.95, 2.24, z], [-1.02, 2.18, z], .3, .09); bar([.76, .75, z], [-.86, .75, z], .09);
  }
  bar([.76, .95, -.92], [.76, .95, .92], .09); bar([-.88, .95, -.92], [-.88, .95, .92], .09); bar([.77, SEAT - .12, -.92], [.77, SEAT - .12, .92], .14);
  for (let i = 0; i < 6; i++) { const x = .72 - i * .29; bar([x, SEAT - .06 - (.72 - x) * .06, -.9], [x, SEAT - .06 - (.72 - x) * .06, .9], .26, .07); }
  const back = (y) => -1.0 - (y - 1.5) * .152; bar([back(4.2), 4.2, -.9], [back(4.2), 4.2, .9], .1, .42); bar([back(1.75), 1.75, -.9], [back(1.75), 1.75, .9], .1, .16);
  for (let i = -4; i <= 4; i++) bar([back(1.8), 1.8, i * .19], [back(4.05), 4.05, i * .19], .1, .05);
  return m.geometry();
}

// ---- moving
const E = new THREE.Euler(0, 0, 0, 'YZX'), M = new THREE.Matrix4(), B = new THREE.Matrix4(), ROCK = new THREE.Matrix4(), Q = REST.map(() => new THREE.Quaternion()), O = REST.map(() => new THREE.Vector3()), T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), X = new THREE.Vector3();
const span = (a, b) => rest[a].distanceTo(rest[b]), mix = (a, b, k) => a + (b - a) * k;

export class Rocker extends THREE.Group {
  constructor(material, { small = false } = {}) {
    super(); const m = this.chair = new THREE.Mesh(chair(), material); m.receiveShadow = true; m.matrixAutoUpdate = false;
    this.body = new Figures(woman(small ? .066 : .053), REST.length, 1, { paint: CLOTH, rough: .85, fuzz: .06 });
    this.add(m, this.body); this.t = 1; this.gaze = { yaw: 0, pitch: -.05 }; this.head = { yaw: 0, pitch: -.05 }; this.hold = [0, 0]; this.world = new THREE.Matrix4(); this.rocking = new THREE.Matrix4();
  }
  /** Where the chair stands. */
  stand(x, y, z, yaw) { this.world.makeRotationY(yaw).setPosition(x, y, z); this.body.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y + 2, z), 5); this.pose(); }
  /** A bone from its resting direction to a new one. */
  aim(i, from, to) { Q[i].setFromUnitVectors(U.copy(from).normalize(), W.copy(to).normalize()); }
  limb(a, target, pole, last) { // two bones to a target, the middle joint toward `pole`
    const l1 = span(a, a + 1), l2 = last, s = O[a], u = T.copy(target).sub(s), d = Math.min(l1 + l2 - .01, u.length()); u.normalize(); const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), v = X.copy(pole).addScaledVector(u, -pole.dot(u)).normalize();
    O[a + 1].copy(s).addScaledVector(u, k).addScaledVector(v, Math.sqrt(Math.max(0, l1 * l1 - k * k))); return new THREE.Vector3().copy(s).addScaledVector(u, d);
  }
  /** `cat` is true while one lies in her lap, `see` a point to look at in the chair's own frame. */
  update(dt, cat, see) {
    this.t += dt; this.rest = (this.rest ?? 3) - dt;
    if (this.rest < 0) { const q = Math.random(); this.rest = 2 + Math.random() * 5; this.gaze = see && q < .5 ? { yaw: Math.atan2(-see[2], see[0]), pitch: Math.atan2(see[1] - 3.9, Math.hypot(see[0], see[2])) } : cat && q < .75 ? { yaw: -.12, pitch: -.72 } : { yaw: (Math.random() - .5) * 1.5, pitch: -.12 + Math.random() * .1 }; }
    const k = 1 - Math.exp(-dt * 2.6); this.head.yaw = mix(this.head.yaw, Math.max(-1, Math.min(1, this.gaze.yaw)), k); this.head.pitch = mix(this.head.pitch, Math.max(-.8, Math.min(.3, this.gaze.pitch)), k); this.hold[1] = mix(this.hold[1], cat ? 1 : 0, 1 - Math.exp(-dt * 2));
    this.pose();
  }
  pose() {
    // she pushes off with her feet: forward a little, back a little farther
    const a = -.035 + .115 * Math.sin(this.t * 2.15), stroke = this.t * .42 % 1, pet = this.hold[1];
    ROCK.makeRotationZ(-a).setPosition(CURVE * a - Math.sin(a) * CURVE, CURVE - Math.cos(a) * CURVE, 0); this.rocking.multiplyMatrices(this.world, ROCK); // rolls without slipping
    this.chair.matrix.copy(this.rocking); this.chair.matrixWorldNeedsUpdate = true;
    const seat = new THREE.Quaternion().setFromRotationMatrix(ROCK), put = (i) => O[i].copy(rest[i]).applyMatrix4(ROCK);
    for (const i of [CHAIR, HIPS]) { O[i].copy(rest[i]).applyMatrix4(ROCK); Q[i].copy(seat); }
    put(CHEST); Q[CHEST].copy(seat).multiply(new THREE.Quaternion().setFromEuler(E.set(0, this.head.yaw * .12, a * .5 - .03 + .012 * Math.sin(this.t * 1.7), 'YZX')));
    const from = (i, j) => O[i].copy(rest[i]).sub(rest[j]).applyQuaternion(Q[j]).add(O[j]); from(HEAD, CHEST); Q[HEAD].setFromEuler(E.set(0, this.head.yaw, this.head.pitch - a * .25, 'YZX'));
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const arm = ARMS[i]; from(arm, CHEST);
      // the right hand strokes the cat from its shoulders down its back; without one, both hands lie on the arms of the chair
      const along = stroke < .62 ? stroke / .62 : 1 - (stroke - .62) / .38, high = stroke < .62 ? 0 : Math.sin((stroke - .62) / .38 * Math.PI) * .16, rail = [.42, 2.38, s * .88], lap = i ? [.2, 2.42 + high + .05 * Math.sin(along * Math.PI), mix(-.22, .34, along)] : [.12, 2.18, -.56];
      const hand = V(rail.map((v, q) => mix(v, lap[q], pet))).applyMatrix4(ROCK), wrist = this.limb(arm, hand, X.set(-.55, -.6, s * .9).clone(), span(arm + 1, arm + 2)); O[arm + 2].copy(wrist);
      this.aim(arm, T.copy(rest[arm + 1]).sub(rest[arm]), X.copy(O[arm + 1]).sub(O[arm])); this.aim(arm + 1, T.copy(rest[arm + 2]).sub(rest[arm + 1]), X.copy(O[arm + 2]).sub(O[arm + 1])); Q[arm + 2].setFromEuler(E.set(0, mix(0, i ? 1.0 : -.55, pet), mix(-.02, i ? -.15 : -.1, pet) - a, 'YZX'));
      // her slippers stay on the floor while the knees go with the chair
      const leg = LEGS[i], heel = Math.max(0, -a) * .5; put(leg); O[leg + 1].copy(rest[leg + 1]).add(T.set(0, heel * .6, 0)); T.copy(O[leg + 1]).sub(O[leg]); this.aim(leg, U.copy(rest[leg + 1]).sub(rest[leg]).clone(), X.copy(O[leg + 1]).sub(O[leg])); Q[leg + 1].setFromEuler(E.set(0, 0, -heel, 'YZX'));
    }
    for (let j = 0; j < REST.length; j++) { M.makeRotationFromQuaternion(Q[j]).setPosition(O[j]); B.makeTranslation(-rest[j].x, -rest[j].y, -rest[j].z); this.body.set(0, j, M.multiply(B).premultiply(this.world)); }
    this.body.map.needsUpdate = true;
  }
  dispose() { this.chair.geometry.dispose(); this.body.dispose(); }
}
