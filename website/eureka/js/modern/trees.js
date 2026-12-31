// The trees of 2026. Place, height, spread and whether a tree is an evergreen are read from the air; branches and leaves are made up.
import * as THREE from 'three';
import { air, CLOUDED, HAZE } from '../materials.js';
import { AROUND, bounced } from '../bounce.js';
import { twig } from '../foliage.js';
import { clamp, lerp, seeded } from '../kit.js';
import { FlyingCopy } from '../loose.js';
import { tree } from '../things.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

/** A picture of leaves with gaps between them: broad leaves on the left half, needles on the right, bark along the top. */
function leaves(size) {
  const c = document.createElement('canvas'); c.width = size * 2; c.height = size; const g = c.getContext('2d'), rnd = seeded('leaves');
  const s = size;
  twig(g, 0, s, rnd, { leaves: 640, long: .029, color: [200, 226, 150] });
  // a bough of needles reaching out from the trunk at the left
  g.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const t = rnd() ** .8, side = rnd() < .5 ? -1 : 1, out = rnd() * .30 * (1 - t * .75) * (.35 + .65 * Math.min(1, t * 5)), x = s + (.04 + t * .9) * s + out * s * .42, y = (.5 + side * out) * s, l = lerp(.5, 1.1, rnd()) * (.8 + t * .3);
    g.strokeStyle = `rgb(${176 * l | 0},${205 * l | 0},${178 * l | 0})`; g.lineWidth = s * .0085; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * .045, y + side * s * lerp(.005, .05, rnd())); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

/** Collects bark and leaf cards. Leaf normals point away from the middle of the crown, so the light falls on it as on one body. */
class Growth {
  constructor() { this.p = []; this.n = []; this.uv = []; this.k = []; this.i = []; }
  vertex(p, n, uv, k) { this.p.push(...p); this.n.push(...n); this.uv.push(...uv); this.k.push(k); return this.p.length / 3 - 1; }
  limb(a, b, ra, rb, sides, tone = 1) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(...(Math.abs(d.y) > .9 ? [1, 0, 0] : [0, 1, 0])).cross(d).normalize(), u = d.clone().cross(s), first = this.p.length / 3;
    for (let i = 0; i <= sides; i++) { const t = i / sides * 6.2832, n = [0, 1, 2].map((j) => s.getComponent(j) * Math.cos(t) + u.getComponent(j) * Math.sin(t)); this.vertex(a.map((v, j) => v + n[j] * ra), n, [-1, tone], 0); this.vertex(b.map((v, j) => v + n[j] * rb), n, [-1, tone], 0); }
    for (let i = 0; i < sides; i++) { const q = first + i * 2; this.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  /** One card: centre, half sizes, its two directions, and how deep in the crown it lies. */
  card(c, a, b, n, [u0, u1], deep) {
    const at = (s, t) => c.map((v, j) => v + a[j] * s + b[j] * t), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => { const p = at(s, t), m = n(p); return this.vertex(p, m, [s < 0 ? u0 : u1, t < 0 ? .02 : .98], deep); });
    this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('deep', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); return g;
  }
}
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

/** A broad-leaved tree `h` feet tall and `r` from trunk to tip, with its crown starting at `low`. */
function broad(seed, h, r, low, near) {
  const g = new Growth(), rnd = seeded(seed), mid = [0, lerp(low, h, .52), 0], tall = (h - low) / 2, sides = near ? 7 : 4, trunk = h * .017 + .22, fork = low + (h - low) * .28;
  const normal = (p) => unit([p[0] / r, (p[1] - mid[1]) / tall * .9 + .28, p[2] / r]);
  g.limb([0, -1.5, 0], [0, near ? 1.4 : fork, 0], trunk * 1.35, trunk, sides); if (near) g.limb([0, 1.4, 0], [rnd.range(-.3, .3), fork, rnd.range(-.3, .3)], trunk, trunk * .74, sides);
  const limbs = near ? 7 : 3;
  for (let i = 0; i < limbs; i++) { const a = i * 2.4 + rnd() * .6, e = rnd.range(.5, .8), tip = [Math.cos(a) * r * e, lerp(fork, h, rnd.range(.38, .82)), Math.sin(a) * r * e], half = [tip[0] * .45, lerp(fork * .92, tip[1], .55), tip[2] * .45]; g.limb([0, fork * rnd.range(.8, 1), 0], half, trunk * .5, trunk * .3, near ? 5 : 3); if (near) g.limb(half, tip, trunk * .3, trunk * .08, 4); }
  const n = near ? 92 : 20, size = near ? r * .34 : r * .62;
  for (let i = 0; i < n; i++) {
    // spread evenly over the crown, a few of them inside it
    const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + rnd() * .5, ring = Math.sqrt(1 - y * y), k = (i % 5 === 4 ? .5 : 1) * rnd.range(.74, .92) * (near ? 1 : .8), bump = 1 + .16 * Math.sin(a * 3 + y * 5 + seed.length), c = [Math.cos(a) * ring * r * k * bump, mid[1] + y * tall * k * (y > 0 ? 1 : .86), Math.sin(a) * ring * r * k * bump];
    const s = size * rnd.range(.8, 1.2), out = normal(c), tilt = unit([out[0] + rnd.range(-.7, .7), out[1] + rnd.range(-.5, .7), out[2] + rnd.range(-.7, .7)]), side = unit([tilt[2], 0, -tilt[0]]), up = [tilt[1] * side[2] - tilt[2] * side[1], tilt[2] * side[0] - tilt[0] * side[2], tilt[0] * side[1] - tilt[1] * side[0]], w = rnd() * 6.28, cs = Math.cos(w), sn = Math.sin(w);
    g.card(c, side.map((v, j) => (v * cs + up[j] * sn) * s), up.map((v, j) => (v * cs - side[j] * sn) * s), normal, [.01, .49], clamp(1 - k, 0, .6) + (y < 0 ? -y * .22 : 0));
  }
  return g.geometry();
}
/** A spruce: whorls of boughs on one straight trunk. */
function spruce(seed, h, r, near) {
  const g = new Growth(), rnd = seeded(seed), normal = (p) => unit([p[0], Math.hypot(p[0], p[2]) * .7 + .4, p[2]]); g.limb([0, -1.5, 0], [0, h * .96, 0], h * .016 + .15, .05, near ? 6 : 3);
  const rows = near ? Math.round(h / 1.9) : 13, least = near ? 0 : h * .86 / (rows - 1) * .66; // from afar the boughs hang low enough to hide the trunk
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1), y = lerp(h * .07, h * .93, t), reach = r * (1 - t) ** .86 * (i % 2 ? .92 : 1.05) + .35, n = near ? Math.round(lerp(9, 4, t)) : 5;
    for (let j = 0; j < n; j++) { const a = (j + (i % 2) / 2 + rnd() * .35) / n * 6.2832, c = Math.cos(a), s = Math.sin(a), drop = Math.max(least, reach * rnd.range(.22, .36)), w = reach * (near ? .52 : .8) + .25; g.card([c * reach * .5, y - drop * .4, s * reach * .5], [c * reach * .52, -drop, s * reach * .52], [-s * w, w * .12, c * w], normal, [.52, .99], .3 * (1 - t)); }
  }
  g.card([0, h * .95, 0], [0, h * .06, 0], [r * .12, 0, 0], normal, [.52, .99], 0);
  return g.geometry();
}
/** The pines at Zion have long bare trunks, visible limbs and open crowns. */
function pine(h, r, near) {
  const g = new Growth(), rnd = seeded('Zion pine');
  const normal = p => unit([p[0], (p[1] - h * .56) * .65, p[2]]);
  g.limb([0, -1, 0], [0, h * .96, 0], 1, .09, near ? 9 : 5);
  const count = near ? 36 : 22;
  for (let i = 0; i < count; i++) {
    const t = i / count, a = i * 2.4 + rnd.range(-.4, .4), y = h * (.19 + .71 * t);
    const reach = r * Math.sqrt(1 - t * t) * rnd.range(.72, 1.05), rise = h * rnd.range(.08, .16) * (1 - .47 * t);
    const point = (u, v, up) => [Math.cos(a) * u - Math.sin(a) * v, y + up, Math.sin(a) * u + Math.cos(a) * v];
    const joint = point(reach * .58, 0, rise * .42);
    g.limb([0, y, 0], joint, .34 * (1 - t) + .05, .15, 4);
    for (const side of near ? [-1, 0, 1] : [0]) {
      const tip = point(reach * (side ? .84 : 1), reach * .28 * side, rise * rnd.range(.8, 1.1));
      g.limb(joint, tip, .15, .045, 3);
      const size = (near ? 3.6 : 6.5) * (1 - .35 * t);
      for (const turn of [0, 1.57, 3.14, 4.71]) {
        const b = a + turn, dx = size * Math.cos(b), dz = size * Math.sin(b);
        g.card(tip, [dx, size * .52, dz], [-dz, size * .6, dx], normal, [.52, .99], .24);
      }
    }
  }
  return g.geometry();
}

/** A bush or young tree with leaves to the ground. */
function bush(seed, h, r, near) {
  const g = new Growth(), rnd = seeded(seed), normal = (p) => unit([p[0] / r, p[1] / h + .15, p[2] / r]), n = near ? 40 : 11;
  for (let i = 0; i < n; i++) { const y = (i + .5) / n, a = i * 2.39996, ring = Math.sqrt(1 - y * y), k = rnd.range(.6, .82), c = [Math.cos(a) * ring * r * k, h * (.12 + y * .72), Math.sin(a) * ring * r * k], out = normal(c), side = unit([out[2] + rnd.range(-.4, .4), rnd.range(-.3, .3), -out[0]]), up = unit([out[1] * side[2] - out[2] * side[1], out[2] * side[0] - out[0] * side[2] + .3, out[0] * side[1] - out[1] * side[0]]), s = r * (near ? .42 : .7); g.card(c, side.map((v) => v * s), up.map((v) => v * s * Math.min(1.3, h / r)), normal, [.01, .49], (1 - y) * .4); }
  return g.geometry();
}

function material(map) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .82, metalness: 0, fog: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, bounced);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float deep; uniform float uTime, uCloud; uniform sampler2D uLand, uNoise; uniform vec4 uPlot; varying float vDeep, vLeaf, vTone, vAbove, vClear; varying vec3 vWorld;' + CLOUDED)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDeep = deep; vLeaf = step( -0.5, uv.x ); vTone = uv.y;
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[ 3 ].xyz; float sway = sin( uTime * 1.1 + root.x * 0.05 + root.z * 0.07 ) + 0.5 * sin( uTime * 2.7 + position.x * 0.9 + root.z );
          transformed.xz += vec2( 0.10, 0.05 ) * sway * position.y * 0.055; transformed += normal * 0.05 * vLeaf * sin( uTime * 4.1 + dot( position, vec3( 1.7, 2.3, 1.3 ) ) );
        #endif`)
      .replace('#include <project_vertex>', 'vec4 at = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n at = instanceMatrix * at;\n#endif\nvWorld = ( modelMatrix * at ).xyz; vAbove = vWorld.y - textureLod( uLand, ( vWorld.xz - uPlot.xy ) * uPlot.zw, 0.0 ).a; vClear = clouded( vWorld.xz );\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep, vLeaf, vTone, vAbove, vClear; varying vec3 vWorld; uniform sampler2D uNoise; uniform float uPlan; uniform vec3 uSunlight;' + HAZE + AROUND)
      .replace('#include <map_fragment>', `vec4 leaf = vLeaf > 0.5 ? texture2D( map, vMapUv ) : vec4( 1.0 ); vec3 seen = cameraPosition - vWorld, flat_ = normalize( cross( dFdx( vWorld ), dFdy( vWorld ) ) ); float facing = smoothstep( 0.06, 0.34, abs( dot( flat_, normalize( seen ) ) ) );
        diffuseColor.a = leaf.a * ( vLeaf > 0.5 ? mix( 1.0, facing, 1.0 - smoothstep( 60.0, 160.0, length( seen ) ) ) * smoothstep( 3.0, 9.0, length( seen ) - 4.0 * leaf.g ) : 1.0 ); float mottle = texture2D( uNoise, vWorld.xz * 0.045 + vWorld.y * 0.031 ).g;
        diffuseColor.rgb = vLeaf > 0.5 ? leaf.rgb * ( 0.82 + 0.36 * mottle ) : vec3( 0.145, 0.118, 0.092 ) * ( 0.7 + 0.6 * texture2D( uNoise, vec2( atan( vWorld.x, vWorld.z ) * 3.0 + vWorld.x, vWorld.y * 0.12 ) ).r );`)
      .replace('#include <color_fragment>', '#ifdef USE_COLOR\nif ( vLeaf > 0.5 ) diffuseColor.rgb *= vColor.rgb;\n#endif')
      // leaves keep the light of their crown whichever way the card faces, and glow a little with the sun behind them
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif ( ! gl_FrontFacing ) normal = - normal;')
      .replace('#include <lights_fragment_maps>', 'float open; vec3 turned = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), lamp = glow( plot( vWorld + turned * 6.0, vAbove + 9.0 ), turned, open ); irradiance += PI * lamp; radiance += lamp;')
      .replace('#include <aomap_fragment>', 'float shut = 1.0 - vDeep * 0.95; reflectedLight.indirectDiffuse *= shut; reflectedLight.indirectSpecular *= 0.35 * shut; reflectedLight.directSpecular *= 0.4; reflectedLight.directDiffuse *= mix( 1.0, shut, 0.6 ) * vClear;\n#ifdef USE_COLOR\ntotalEmissiveRadiance += vLeaf * diffuseColor.rgb * vec3( 0.95, 1.0, 0.45 ) * uSunlight * 0.10 * pow( max( dot( normalize( vWorld - cameraPosition ), uSun ), 0.0 ), 3.0 ) * shut;\n#endif')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze( gl_FragColor.rgb, vWorld );\n#include <tonemapping_fragment>\ngl_FragColor.a = 1.0; if ( uPlan > 0.5 ) gl_FragColor = vec4( max( diffuseColor.rgb, 0.0 ), vWorld.y );');
  };
  m.customProgramCacheKey = () => 'modern-tree';
  return m;
}

// kinds: the size each was built at, and how to build it close by and far away
const KINDS = {
  pine: { h: 54, r: 14, make: near => pine(54, 14, near) },
  round: { h: 38, r: 16, make: (near) => broad('round', 38, 16, 9, near) }, wide: { h: 36, r: 21, make: (near) => broad('wide-elm', 36, 21, 10, near) }, tall: { h: 48, r: 13, make: (near) => broad('cottonwood', 48, 13, 9, near) }, young: { h: 20, r: 8.5, make: (near) => broad('young1', 20, 8.5, 5, near) },
  spruce: { h: 34, r: 8.5, make: (near) => spruce('spruce', 34, 8.5, near) }, bush: { h: 8, r: 5, make: (near) => bush('bush', 8, 5, near) },
};
const GREENS = [0x5e7639, 0x566c3a, 0x697f42, 0x4e6637, 0x748649, 0x5b7042, 0x65783d], BLUE = [0x3f5a45, 0x486456, 0x365040, 0x587468];

export class Trees extends THREE.Group {
  constructor(h, trees, { small = false, free = () => true } = {}) {
    super();
    this.near = small ? 130 : 270; this.seen = new THREE.Vector3(1e9, 0, 0); this.map = leaves(small ? 256 : 512); this.material = material(this.map); this.list = {}; this.spots = [];
    for (const [x, z, tall, r, evergreen] of trees) {
      if (!free(x, z)) continue;
      const rnd = seeded(x + '/' + z), k = r / tall, kind = evergreen === 'pine' ? 'pine' : evergreen ? 'spruce' : tall < 11 ? 'bush' : tall < 25 ? 'young' : k > .5 ? 'wide' : k < .33 ? 'tall' : 'round', t = KINDS[kind];
      const wide = clamp(Math.max(r, tall * .15) / t.r, .35, 2.2), up = tall / t.h; M.compose(P.set(x, h(x, z) - .1, z), Q.setFromAxisAngle(UP, rnd() * 6.283), S.set(wide * rnd.range(.92, 1.08), up, wide));
      const c = C.set(rnd.pick(evergreen ? BLUE : GREENS)).multiplyScalar(rnd.range(1.02, 1.36)), q = { ...tree(x, z, .6, tall, r * 1.4), y: h(x, z), m: M.clone(), c: c.clone() };
      q.toggle = () => { this.stale = true; };
      q.model = (life, body) => new FlyingCopy(life, body, [{ geometry: this.sets.find((s) => s.list.includes(q)).full.geometry, material: this.material, at: [q.m], color: q.c }]);
      (this.list[kind] ??= []).push(q); this.spots.push(q);
    }
    this.sets = Object.entries(this.list).map(([kind, list]) => {
      const make = (g, n) => { const m = new THREE.InstancedMesh(g, this.material, n); m.setColorAt(0, C.set(0xffffff)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.add(m); return m; };
      return { list, full: make(KINDS[kind].make(true), list.length), plain: make(KINDS[kind].make(false), list.length) };
    });
  }
  /** Draw the trees round the visitor in full. */
  update(eye) {
    if (!this.stale && this.seen.distanceTo(eye) < this.near * .12) return;
    this.seen.copy(eye); this.stale = false;
    for (const { list, full, plain } of this.sets) {
      let a = 0, b = 0;
      for (const q of list) { if (q.flying) continue; const near = Math.hypot(q.x - eye.x, q.z - eye.z, (eye.y - q.y - 15) * .8) < this.near, m = near ? full : plain, i = near ? a++ : b++; m.setMatrixAt(i, q.m); m.setColorAt(i, q.c); }
      full.count = a; plain.count = b;
      for (const m of [full, plain]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
  }
  dispose() { for (const s of this.sets) for (const m of [s.full, s.plain]) { m.geometry.dispose(); m.dispose(); } this.material.dispose(); this.map.dispose(); }
}
