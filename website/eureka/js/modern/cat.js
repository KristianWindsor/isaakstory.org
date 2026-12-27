// The body of a cat: its shape, its coat, the joints that move it and the poses it takes. Feet, facing +x, standing on y = 0.
// What the cats do with it is in cats.js.
import * as THREE from 'three';
import { Clay, Figures } from './sculpt.js';

const TAIL = [[-.52, .72], [-.68, .7], [-.84, .68], [-1, .66], [-1.15, .64], [-1.29, .62], [-1.42, .605]];
/** Resting place of each joint. The left legs are at z < 0. */
const REST = [[-.36, .66, 0], [-.1, .66, 0], [.16, .66, 0], [.42, .72, 0], [.6, .88, 0], ...TAIL.slice(0, 6).map(([x, y]) => [x, y, 0]),
  ...[-1, 1].flatMap((s) => [[.33, .64, s * .1], [.29, .43, s * .115], [.345, .085, s * .115]]), ...[-1, 1].flatMap((s) => [[-.38, .6, s * .09], [-.27, .4, s * .13], [-.49, .22, s * .13], [-.44, .06, s * .13]]), [.65, 1.03, -.08], [.65, 1.03, .08]];
const PELVIS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, TAIL0 = 5, FRONT = [11, 14], HIND = [17, 21], EARS = [25, 26];
const V = (a) => new THREE.Vector3(...a), rest = REST.map(V);

function body(step) {
  const clay = new Clay(), f = (joint, a, b, r0, r1 = r0, o = {}) => ({ joint, a, b, r: [r0, r1], ...o }), shapes = [
    f(PELVIS, [-.42, .635, 0], [-.24, .635, 0], .158, .178, { flat: .9 }), f(SPINE, [-.24, .625, 0], [.06, .61, 0], .18, .182, { flat: .92 }), f(CHEST, [.06, .615, 0], [.32, .635, 0], .18, .172, { flat: .86 }), f(CHEST, [.32, .62, 0], [.45, .68, 0], .155, .12, { flat: .9 }),
    f(NECK, [.38, .71, 0], [.58, .865, 0], .14, .118), f(HEAD, [.65, .925, 0], [.68, .925, 0], .135, .13, { flat: 1.08 }), f(HEAD, [.77, .893, 0], [.795, .89, 0], .05, .036), f(HEAD, [.75, .858, 0], [.777, .856, 0], .036, .027),
    ...TAIL.slice(1).map(([x, y], i) => f(TAIL0 + i, [...TAIL[i], 0], [x, y, 0], [.056, .052, .05, .048, .045, .04][i], [.052, .05, .048, .045, .04, .026][i], i ? { melt: .004 } : {})),
  ];
  for (const s of [-1, 1]) {
    const [a, b, c] = [0, 1, 2].map((i) => FRONT[s < 0 ? 0 : 1] + i), [h, k, m, p] = [0, 1, 2, 3].map((i) => HIND[s < 0 ? 0 : 1] + i);
    shapes.push(f(HEAD, [.70, .885, s * .062], [.735, .885, s * .05], .066, .055), f(HEAD, [.788, .876, s * .022], [.798, .874, s * .024], .032, .027));
    shapes.push(f(a, [.33, .64, s * .085], [.29, .44, s * .108], .118, .066, { flat: .72 }), f(b, [.29, .43, s * .115], [.345, .12, s * .115], .058, .037), f(c, [.345, .085, s * .115], [.352, .048, s * .115], .038, .042), f(c, [.355, .04, s * .115], [.405, .036, s * .115], .042, .037));
    shapes.push(f(h, [-.38, .61, s * .08], [-.29, .43, s * .115], .15, .084, { flat: .72 }), f(k, [-.29, .41, s * .125], [-.485, .23, s * .13], .072, .038), f(m, [-.49, .22, s * .13], [-.445, .07, s * .13], .036, .034), f(p, [-.44, .042, s * .13], [-.355, .036, s * .13], .04, .037));
  }
  clay.mold(shapes, { step, melt: .055, soft: .02, kind: 1, bare: [HEAD] });
  for (const s of [-1, 1]) {
    // ears: a curved shell, pink inside
    const turn = s * .55, ear = (k, sink) => Array.from({ length: 6 }, (_, i) => { const t = i / 5, w = .072 * (1 - t) ** .7 * k, x = .66 - .03 * t + sink, y = 1.0 + .15 * t * k + sink, z = s * (.086 + .046 * t); return Array.from({ length: 7 }, (_, j) => { const a = (j / 6 - .5) * 2.7, u = Math.sin(a) * w, v = -Math.cos(a) * w * .5; return [x + v * Math.cos(turn) - u * Math.sin(turn) * .6, y, z + u * Math.cos(turn) + v * Math.sin(turn)]; }); });
    clay.sheet(ear(1, 0), EARS[s < 0 ? 0 : 1], [1, 1, 1], { kind: 1 }).sheet(ear(1, 0), EARS[s < 0 ? 0 : 1], [1, 1, 1], { kind: 1, flipped: true }).sheet(ear(.74, .006), EARS[s < 0 ? 0 : 1], [.78, .56, .52], { flipped: true });
    // eyes: `kind` carries the place on the eye for the pupil and the lids
    const n = V([.88, .2, s * .42]).normalize(), side = V([0, 1, 0]).cross(n).normalize(), up = n.clone().cross(side), at = V([.76, .948, s * .06]), disc = (i, j) => { const r = i / 4, a = j / 16 * Math.PI * 2; return [r * Math.cos(a), r * Math.sin(a)]; };
    clay.sheet(Array.from({ length: 5 }, (_, i) => Array.from({ length: 17 }, (_, j) => { const [u, v] = disc(i, j); return clay.press(at.clone().addScaledVector(side, u * .043).addScaledVector(up, v * .037).toArray(), n.toArray(), .002 + .008 * (1 - (i / 4) ** 2)); })), HEAD, [1, 1, 1], { kind: 2, uv: disc, flipped: true });
  }
  const nose = Array.from({ length: 4 }, (_, i) => Array.from({ length: 13 }, (_, j) => { const r = i / 3, a = j / 12 * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r; return clay.press([.82, .904 + v * .015, -u * .023 * (v < 0 ? 1 + v * .6 : 1)], [1, 0, 0], .001 + .006 * (1 - r * r)); }));
  clay.sheet(nose, HEAD, [.7, .4, .38], { flipped: true });
  return clay;
}

/** look0: base color and pattern. look1: second color and thickness of the coat. look2: height of the white, a seed, eye color, and how far the eyes are shut. */
const COAT = /* glsl */`
  if ( kind == 1.0 ) {
    vec3 base = v_look0.rgb, dark = v_look1.rgb; float type = v_look0.w, white = v_look2.x, seed = v_look2.y;
    vec4 n = texture2D( uNoise, at.xy * vec2( 0.52, 0.62 ) + vec2( seed, at.z * 0.55 ) ), n2 = texture2D( uNoise, at.xz * 0.9 + seed * 1.7 ), hair = texture2D( uNoise, vec2( at.x * 1.7 + at.z, at.y * 5.0 + at.z * 6.0 ) );
    float wobble = n.r - 0.5, side = abs( at.z ), head = step( 0.56, at.x ) * step( 0.74, at.y ), tail = step( at.x, -0.6 ), leg = 1.0 - smoothstep( 0.36, 0.48, at.y ), m = 0.0;
    if ( type == 1.0 ) { // tabby
      float flank = smoothstep( 0.1, 0.8, sin( 58.0 * ( at.x + wobble * 0.13 + side * 0.3 ) ) + 1.1 * ( n2.b - 0.5 ) ) * smoothstep( 0.48, 0.66, at.y ), bars = smoothstep( 0.2, 0.7, sin( 62.0 * ( at.y + wobble * 0.04 ) ) ) * 0.75, rings = smoothstep( 0.0, 0.5, sin( 40.0 * at.x ) );
      float brow = smoothstep( 0.1, 0.8, cos( side * 118.0 ) ) * smoothstep( 0.975, 1.0, at.y ) * smoothstep( 1.09, 1.05, at.y ) * 0.8, cheek = smoothstep( 0.3, 0.7, sin( 105.0 * at.y + side * 30.0 ) ) * smoothstep( 0.08, 0.11, side ) * smoothstep( 0.74, 0.7, at.x ) * 0.7;
      m = mix( max( flank, smoothstep( 0.035, 0.012, side ) * step( 0.74, at.y ) ), bars, leg ); m = mix( m, rings, tail ); m = mix( m, max( brow, cheek ), head );
      base = mix( base * 1.22, base, smoothstep( 0.46, 0.6, at.y + tail ) );
    } else if ( type == 2.0 ) m = smoothstep( 0.49, 0.53, n.r * 0.55 + n2.g * 0.45 ); // patches
    else if ( type == 3.0 ) m = clamp( smoothstep( 0.12, 0.03, distance( at, vec3( 0.8, 0.9, 0.0 ) ) - 0.03 ) + smoothstep( 0.4, 0.08, at.y ) + smoothstep( -0.5, -0.72, at.x ) + smoothstep( 1.03, 1.08, at.y ), 0.0, 1.0 ); // dark points
    c = mix( base, dark, m * ( type == 1.0 ? 0.72 : 1.0 ) );
    float edge = at.y + 0.13 * ( n.g - 0.5 ), pale = smoothstep( 0.012, -0.012, edge - white ) * ( 1.0 - head ) * step( 0.05, white );
    if ( type == 4.0 ) { float a = n.r * 0.6 + n2.r * 0.4, b = n2.b * 0.6 + n.b * 0.4; c = vec3( 0.86, 0.83, 0.77 ); c = mix( c, base, smoothstep( 0.5, 0.52, a ) ); c = mix( c, dark, smoothstep( 0.56, 0.58, b ) ); }
    if ( white > 0.05 ) pale = max( pale, head * smoothstep( 0.012, -0.012, distance( at, vec3( 0.82, 0.862, 0.0 ) ) - 0.075 + 0.05 * wobble ) );
    if ( white > 0.3 ) pale = max( pale, smoothstep( 0.0, 0.02, at.x - 0.4 + 0.1 * wobble ) * smoothstep( 0.86, 0.82, at.y ) * step( side, 0.13 ) );
    c = mix( c, vec3( 0.86, 0.83, 0.77 ), pale ); c *= 0.8 + 0.4 * hair.r;
    float lips = max( smoothstep( 0.004, 0.002, side ) * step( 0.87, at.y ), smoothstep( 0.004, 0.002, abs( at.y - 0.87 + 0.35 * side ) ) * step( side, 0.036 ) ) * step( 0.785, at.x ) * step( at.y, 0.9 ); c *= 1.0 - 0.55 * lips;
    c *= mix( 0.72, 1.0, smoothstep( 0.44, 0.58, at.y + step( 0.09, side ) + tail ) );
  } else if ( kind == 2.0 ) {
    vec2 e = vKind.yz; float open = 1.0 - v_look2.w, tint = v_look2.z; vec3 iris = tint < 0.5 ? vec3( 0.72, 0.5, 0.06 ) : tint < 1.5 ? vec3( 0.36, 0.52, 0.12 ) : vec3( 0.16, 0.38, 0.72 );
    c = iris * ( 0.65 + 0.6 * dot( e, e ) ); c = mix( c, vec3( 0.006 ), smoothstep( 0.04, -0.04, abs( e.x ) - 0.3 * sqrt( max( 0.0, 1.0 - e.y * e.y ) ) ) ); gloss = 1.0;
    c += smoothstep( 0.16, 0.08, distance( e, vec2( 0.3, 0.38 ) ) ) * 0.8;
    float lid = max( length( e ) - 0.86, abs( e.y ) - open * 0.95 ); vec3 rim = min( v_look0.rgb, v_look1.rgb ) * 0.4; c = mix( c, rim, smoothstep( -0.03, 0.05, lid ) ); if ( lid > 0.0 ) gloss = 0.0;
  }`;

const G = 0xe08a3c, coat = (base, dark, type, white, eye, girth, size) => ({ base, dark, type, white, eye, girth, size });
/** Twelve cats. Base and second color, pattern (0 plain, 1 tabby, 2 patches, 3 dark points, 4 calico), height of the white, eyes (0 amber, 1 green, 2 blue), coat and size. */
export const COATS = [
  coat(0xc9803f, 0x8f4a1c, 1, 0, 0, .012, 1.08), coat(0x7d7468, 0x2f2a26, 1, 0, 1, .006, 1), coat(0x201f20, 0x141314, 0, 0, 0, .004, .98), coat(0x1d1c1e, 0x111112, 0, .5, 1, .01, 1.06),
  coat(G, 0x2a2422, 4, 0, 1, .008, .95), coat(0x767b83, 0x5d626a, 0, 0, 0, .016, 1.04), coat(0xe2d3b8, 0x4d3a2e, 3, 0, 2, .004, .97), coat(0x8d8476, 0x3a332d, 1, .46, 1, .01, 1.02),
  coat(0xe6e1d6, 0x2b292b, 2, .2, 0, .008, 1), coat(0xd9a263, 0xa8662f, 1, .5, 1, .02, 1.1), coat(0x3c302a, 0xa35f2a, 2, 0, 0, .006, .93), coat(0xeeebe4, 0xe6e1d8, 0, 0, 2, .014, .99),
];
export function cats(coats, small) {
  const c = new THREE.Color(), rgb = (hex) => c.set(hex).toArray();
  return new Figures(body(small ? .034 : .025), REST.length, coats.length, { paint: COAT, rough: .92, fuzz: .22, looks: [coats.flatMap((q) => [...rgb(q.base), q.type]), coats.flatMap((q) => [...rgb(q.dark), q.girth]), coats.flatMap((q, i) => [q.white, i * .37, q.eye, 0])] });
}

// ---- poses. Angles are in radians: pitch lifts the nose, yaw turns to the left and roll tips the back toward the right.
const STAND = {
  px: -.36, py: .665, pz: 0, pp: 0, pw: 0, pr: 0, sp: 0, sw: 0, cp: 0, cw: 0, np: 0, nw: 0, hp: 0, hw: 0, hr: 0, // pelvis, spine, chest, neck, and the head, which keeps its own balance
  tp: .5, tc: -.13, tw: 0, tk: 0, shut: 0, ears: 0, limp: 0, heel: 0, lift: 0, // tail pitch and curl, up and sideways; `limp` lets the paws trail
  flx: .345, fly: 0, flz: -.1, frx: .345, fry: 0, frz: .1, hlx: -.46, hly: 0, hlz: -.115, hrx: -.46, hry: 0, hrz: .115,
};
export const KEYS = Object.keys(STAND);
const pose = (o, from = STAND) => ({ ...from, ...o }), SIT = pose({ px: -.2, py: .225, pp: .62, sp: .2, np: -.3, tp: .22, tc: 0, tw: .35, tk: .42, heel: 1, flx: .305, flz: -.062, frx: .305, frz: .062, hlx: .07, hlz: -.15, hrx: .07, hrz: .15 });
const LOAF = pose({ px: -.3, py: .19, sp: .1, cp: -.02, np: -.2, tp: .25, tw: .45, tk: .5, tc: 0, heel: 1, flx: .47, flz: -.05, frx: .47, frz: .05, hlx: -.15, hlz: -.15, hrx: -.15, hrz: .15 });
export const POSES = {
  stand: STAND, sit: SIT, loaf: LOAF,
  walk: pose({ tp: -.95, tc: .1, py: .655 }), run: pose({ tp: .1, tc: .02, py: .6, np: -.25, hp: -.05, ears: .3 }),
  sniff: pose({ py: .62, pp: -.12, np: -1.15, hp: -.55, tp: .4 }),
  rest: pose({ flx: .62, flz: -.075, frx: .6, frz: .08, np: .2, shut: .25 }, LOAF),
  doze: pose({ np: -.25, hp: -.1, shut: .92, py: .19 }, LOAF),
  curl: pose({ px: -.18, py: .175, pz: -.04, pw: .85, pr: -.25, sw: -.95, cw: -.95, np: -.5, nw: -.75, hp: -.25, hw: -2.55, hr: -.25, tp: .12, tc: 0, tw: 1.25, tk: .3, shut: 1, heel: 1, limp: .8, flx: .2, flz: .2, frx: .12, frz: .24, hlx: .02, hlz: .14, hrx: .06, hrz: .2 }),
  side: pose({ px: -.34, py: .14, pr: 1.3, np: .1, nw: .5, hp: .05, hw: .25, hr: .35, tp: .1, tw: -.35, tk: -.12, tc: 0, limp: 1, shut: .55, flx: .52, fly: .0, flz: -.42, frx: .38, fry: .07, frz: -.5, hlx: -.42, hly: 0, hlz: -.5, hrx: -.62, hry: .07, hrz: -.46 }),
  stretch: pose({ py: .67, pp: -.4, sp: -.14, cp: .34, np: .3, hp: .3, tp: -.9, tc: -.12, shut: .8, flx: .7, frx: .7 }),
  crouch: pose({ px: -.34, py: .36, pp: -.02, np: -.55, hp: 0, tp: .35, tc: .03, heel: .55, flx: .4, frx: .34, hlx: -.24, hrx: -.3, ears: .15 }),
  wash: pose({ frx: .47, fry: .62, frz: .03, np: -.45, hp: -.55, hw: -.1, shut: .75, limp: .45 }, SIT),
  lick: pose({ px: -.22, pr: -.12, np: -1.2, nw: -.5, hp: -1.05, hw: -.75, shut: .7, hrx: .2, hry: .52, hrz: .3, limp: .5, heel: .4 }, SIT),
  scratch: pose({ pr: -.16, np: -.2, hp: -.1, hw: -.35, hr: .45, shut: .85, hrx: .33, hry: .62, hrz: .13, limp: .6, heel: .1, ears: .5 }, SIT),
  leap: pose({ py: .56, pp: .1, np: .1, tp: .1, tc: -.05, limp: .8, flx: .62, fly: .26, frx: .58, fry: .22, hlx: -.78, hly: .12, hrx: -.74, hry: .16, heel: -.4, ears: .3 }),
  land: pose({ py: .5, pp: -.42, np: .3, tp: -.5, limp: .5, flx: .55, fly: 0, frx: .5, fry: .02, hlx: -.4, hly: .3, hrx: -.36, hry: .32 }),
};
export { STAND };

// ---- from a pose to the joints
const E = new THREE.Euler(0, 0, 0, 'YZX'), O = Array.from({ length: 27 }, () => new THREE.Vector3()), Q = Array.from({ length: 27 }, () => new THREE.Quaternion()), T = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), B = new THREE.Matrix4(), POLE = new THREE.Vector3(), F = new THREE.Vector3(), H = new THREE.Vector3(), LEVEL = new THREE.Quaternion();
const turned = (yaw, pitch, roll = 0) => LEVEL.setFromEuler(E.set(roll, yaw, pitch, 'YZX')), length = (a, b) => rest[a].distanceTo(rest[b]);
/** Turns the resting direction of a limb to a new one, bending in the plane whose normal is `n`. */
function aim(out, from, to, n) {
  const frame = (m, d, s) => { X.copy(d).normalize(); Z.copy(s).addScaledVector(X, -s.dot(X)).normalize(); Y.crossVectors(Z, X); return m.makeBasis(X, Y, Z); };
  frame(B, from, U.set(0, 0, 1)).transpose(); frame(M, to, n).multiply(B); return out.setFromRotationMatrix(M);
}
const dir = REST.map(() => new THREE.Vector3());
for (const [a, b] of [...FRONT.flatMap((i) => [[i, i + 1], [i + 1, i + 2]]), ...HIND.flatMap((i) => [[i, i + 1], [i + 1, i + 2], [i + 2, i + 3]])]) dir[a].copy(rest[b]).sub(rest[a]);
/** Two bones from `a` to the point `t`, the joint between them pushed toward POLE. */
function reach(a, t, sign) {
  const l1 = length(a, a + 1), l2 = length(a + 1, a + 2), s = O[a], u = F.copy(t).sub(s), d = Math.min(l1 + l2 - .003, Math.max(Math.abs(l1 - l2) + .01, u.length())); u.normalize();
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), v = H.copy(POLE).addScaledVector(u, -POLE.dot(u)).normalize(); N.crossVectors(u, v).multiplyScalar(sign);
  O[a + 1].copy(s).addScaledVector(u, k).addScaledVector(v, Math.sqrt(Math.max(0, l1 * l1 - k * k))); O[a + 2].copy(s).addScaledVector(u, d);
  aim(Q[a], dir[a], T.copy(O[a + 1]).sub(s), N); aim(Q[a + 1], dir[a + 1], T.copy(O[a + 2]).sub(O[a + 1]), N);
}
const next = (i, from) => O[i].copy(rest[i]).sub(rest[from]).applyQuaternion(Q[from]).add(O[from]);

/** Move one cat. `p` is its pose, `world` where it stands, `feet` the soles in its own frame (left and right front, left and right hind) and `floor` how high the ground is under a point of its tail. */
export function posed(figures, copy, p, world, feet, floor) {
  O[PELVIS].set(p.px, p.py + p.lift, p.pz); Q[PELVIS].copy(turned(p.pw, p.pp, p.pr)); next(SPINE, PELVIS); Q[SPINE].copy(Q[PELVIS]).multiply(turned(p.sw, p.sp)); next(CHEST, SPINE); Q[CHEST].copy(Q[SPINE]).multiply(turned(p.cw, p.cp)); next(NECK, CHEST); Q[NECK].copy(Q[CHEST]).multiply(turned(p.nw, p.np)); next(HEAD, NECK); Q[HEAD].copy(turned(p.hw, p.hp, p.hr));
  for (const [i, s] of [[0, -1], [1, 1]]) { next(EARS[i], HEAD); Q[EARS[i]].copy(Q[HEAD]).multiply(turned(s * (p.ears * .9 + (i ? p.earR || 0 : p.earL || 0)), p.ears * .55, s * p.ears * .5)); }
  // the tail leaves the pelvis and settles on whatever is below it
  next(TAIL0, PELVIS); let pitch = p.tp, yaw = p.tw;
  for (let i = 0; i < 6; i++) {
    const a = TAIL0 + i, l = i < 5 ? length(a, a + 1) : .13; let down = pitch;
    if (floor) { const bottom = floor(O[a].x - Math.cos(yaw) * l, O[a].z + Math.sin(yaw) * l) + .042; down = Math.min(pitch, Math.asin(Math.min(1, Math.max(-1, (O[a].y - bottom) / l)))); }
    Q[a].copy(turned(yaw, down + .125)); if (i < 5) O[a + 1].set(-l, 0, 0).applyQuaternion(turned(yaw, down)).add(O[a]);
    pitch = down + p.tc; yaw += p.tk;
  }
  for (const i of [0, 1]) {
    const a = FRONT[i]; next(a, CHEST); const [x, y, z] = feet[i]; POLE.set(-1, -.1, (i ? 1 : -1) * .25).applyQuaternion(Q[CHEST]); T.set(x, y + .085, z); reach(a, H.copy(T).clone(), -1);
    Q[a + 2].copy(Q[a + 1]).slerp(turned(0, feet[i][3] || 0), 1 - p.limp);
  }
  for (const i of [0, 1]) {
    const a = HIND[i], bent = 1.87 + 1.12 * p.heel + (feet[i + 2][3] || 0); next(a, PELVIS); const [x, y, z] = feet[i + 2], paw = new THREE.Vector3(x, y + .06, z), l = length(a + 2, a + 3), hock = new THREE.Vector3(Math.cos(bent), Math.sin(bent), 0).lerp(T.copy(O[a]).sub(paw).normalize(), p.limp).normalize().multiplyScalar(l).add(paw);
    POLE.set(1, .25 - .3 * Math.max(0, p.heel), (i ? 1 : -1) * .3).applyQuaternion(Q[PELVIS]); reach(a, hock, 1);
    const off = O[a + 2].clone().sub(hock); O[a + 3].copy(paw).add(off); aim(Q[a + 2], dir[a + 2], T.copy(O[a + 3]).sub(O[a + 2]), N.set(0, 0, 1)); Q[a + 3].copy(Q[a + 2]).slerp(turned(0, 0), 1 - p.limp);
  }
  for (let j = 0; j < 27; j++) { M.makeRotationFromQuaternion(Q[j]).setPosition(O[j]); B.makeTranslation(-rest[j].x, -rest[j].y, -rest[j].z); figures.set(copy, j, M.multiply(B).premultiply(world)); }
}
