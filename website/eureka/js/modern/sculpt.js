// Living figures for 2020. Round shapes are melted into one skin, as in clay, and the skin follows a set of joints.
// Every copy of a figure is drawn in one call, with its joints read from a small texture.
import * as THREE from 'three';
import { air, HAZE } from '../materials.js';

/** Distance to a shape: a rod with round ends from `a` (radius `r[0]`) to `b` (radius `r[1]`). `flat` narrows it from side to side. */
function distance(s, x, y, z) {
  const { a, b, r, flat = 1 } = s, u = b[0] - a[0], v = b[1] - a[1], w = (b[2] - a[2]) / flat, p = x - a[0], q = y - a[1], o = (z - a[2]) / flat, l = u * u + v * v + w * w;
  const t = l ? Math.min(1, Math.max(0, (p * u + q * v + o * w) / l)) : 0;
  return (Math.hypot(p - u * t, q - v * t, o - w * t) - (r[0] + (r[1] - r[0]) * t)) * Math.min(1, flat);
}
const melted = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };

/** Collects the pieces of one figure. `kind` tells the material how to color a vertex: 0 its own color, 1 fur, 2 an eye, 3 printed cloth. */
export class Clay {
  constructor() { this.p = []; this.n = []; this.j = []; this.w = []; this.c = []; this.k = []; this.i = []; }
  vertex(p, n, joints, weights, c, kind, u = 0, v = 0) { this.p.push(...p); this.n.push(...n); this.j.push(...joints); this.w.push(...weights); this.c.push(...c); this.k.push(kind, u, v); return this.p.length / 3 - 1; }

  /** Melt shapes into a skin. `cuts` are carved out of it, `melt` is how far neighbors flow together and `soft` how far a joint pulls on the skin. A thick coat doesn't swell over the `bare` joints. */
  mold(shapes, { step, melt, soft = melt * .5, cuts = [], color = [1, 1, 1], kind = 0, bare = [] }) {
    const smooth = new Set(bare);
    const lo = [0, 1, 2].map((i) => Math.min(...shapes.map((s) => Math.min(s.a[i] - s.r[0], s.b[i] - s.r[1])))), hi = [0, 1, 2].map((i) => Math.max(...shapes.map((s) => Math.max(s.a[i] + s.r[0], s.b[i] + s.r[1]))));
    const size = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / step) + 4), o = lo.map((v) => v - step * 1.5), [nx, ny, nz] = size, field = new Float32Array(nx * ny * nz).fill(9), id = (i, j, k) => (k * ny + j) * nx + i;
    const each = (s, room, f) => { const [a, b] = [0, 1].map((e) => [0, 1, 2].map((i) => { const v = e ? Math.max(s.a[i] + s.r[0], s.b[i] + s.r[1]) + room : Math.min(s.a[i] - s.r[0], s.b[i] - s.r[1]) - room, g = (v - o[i]) / step; return Math.min(size[i] - 1, Math.max(0, e ? Math.ceil(g) : Math.floor(g))); })); for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) f(id(i, j, k), distance(s, o[0] + i * step, o[1] + j * step, o[2] + k * step)); };
    for (const s of shapes) each(s, melt + step * 2, (q, d) => { field[q] = melted(field[q], d, s.melt ?? melt); });
    for (const s of cuts) each(s, step * 2, (q, d) => { field[q] = Math.max(field[q], -d); });
    const at = (x, y, z) => { let d = 9; for (const s of shapes) d = melted(d, distance(s, x, y, z), s.melt ?? melt); for (const s of cuts) d = Math.max(d, -distance(s, x, y, z)); return d; };
    // one vertex in every cell that the surface passes through
    const cells = new Int32Array(nx * ny * nz).fill(-1), corner = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2]), edges = []; for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
    const e = step * .4, f = new Float32Array(8);
    for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      let mask = 0; for (let c = 0; c < 8; c++) { f[c] = field[id(i + corner[c][0], j + corner[c][1], k + corner[c][2])]; if (f[c] < 0) mask |= 1 << c; }
      if (!mask || mask === 255) continue;
      const p = [0, 0, 0]; let n = 0; for (const [a, b] of edges) if ((f[a] < 0) !== (f[b] < 0)) { const t = f[a] / (f[a] - f[b]); for (let q = 0; q < 3; q++) p[q] += corner[a][q] + (corner[b][q] - corner[a][q]) * t; n++; }
      for (let q = 0; q < 3; q++) p[q] = o[q] + ([i, j, k][q] + p[q] / n) * step;
      const [x, y, z] = p, g = [at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)], l = Math.hypot(...g) || 1, normal = g.map((v) => v / l);
      // the nearest shapes move this bit of skin
      const pull = new Map(), near = shapes.map((s) => distance(s, x, y, z)), least = Math.min(...near); near.forEach((d, q) => { const w = Math.exp((least - d) / soft); if (w > .02) pull.set(shapes[q].joint, (pull.get(shapes[q].joint) || 0) + w); });
      const top = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0); while (top.length < 4) top.push([0, 0]);
      const own = shapes[near.indexOf(least)]; cells[id(i, j, k)] = this.vertex(p, normal, top.map((q) => q[0]), top.map((q) => q[1] / sum), own.color || color, own.kind ?? kind, top.reduce((t, q) => t + (smooth.has(q[0]) ? 0 : q[1] / sum), 0));
    }
    // and one face across every grid line that the surface cuts
    const quad = (a, b, c, d, flip) => (flip ? this.i.push(a, c, b, a, d, c) : this.i.push(a, b, c, a, c, d));
    for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
      const q = id(i, j, k), inside = field[q] < 0, V = (x, y, z) => cells[id(i - x, j - y, k - z)];
      if (inside !== field[q + 1] < 0) quad(V(0, 1, 1), V(0, 0, 1), V(0, 0, 0), V(0, 1, 0), !inside);
      if (inside !== field[q + nx] < 0) quad(V(1, 0, 1), V(1, 0, 0), V(0, 0, 0), V(0, 0, 1), !inside);
      if (inside !== field[q + nx * ny] < 0) quad(V(1, 1, 0), V(0, 1, 0), V(0, 0, 0), V(1, 0, 0), !inside);
    }
    /** The point of the skin that lies behind `p`, seen along `n`, and a little in front of it. */
    this.press = (p, n, out = .003) => { const q = p.map((v, i) => v + n[i] * step * 6); for (let i = 0; i < 24; i++) { const d = at(...q); q.forEach((_, j) => { q[j] -= n[j] * d * .8; }); } return q.map((v, i) => v + n[i] * out); };
    return this;
  }
  /** A flat or rounded patch from rows of points, moved by one joint. `flipped` turns it inside out. */
  sheet(rows, joint, color, { kind = 0, uv = null, flipped = false } = {}) {
    const first = this.p.length / 3, n = rows[0].length, P = (i, j) => rows[Math.min(rows.length - 1, Math.max(0, i))][Math.min(n - 1, Math.max(0, j))];
    rows.forEach((row, i) => row.forEach((p, j) => {
      const a = P(i + 1, j).map((v, q) => v - P(i - 1, j)[q]), b = P(i, j + 1).map((v, q) => v - P(i, j - 1)[q]), m = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]], l = (Math.hypot(...m) || 1) * (flipped ? -1 : 1);
      this.vertex(p, m.map((v) => v / l), [joint, 0, 0, 0], [1, 0, 0, 0], color, kind, ...(uv ? uv(i, j) : [0, 0]));
    }));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = first + i * n + j, b = a + n; flipped ? this.i.push(a, b, a + 1, a + 1, b, b + 1) : this.i.push(a, a + 1, b, a + 1, b + 1, b); }
    return this;
  }
  geometry(count) {
    const g = new THREE.InstancedBufferGeometry(), put = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    put('position', this.p, 3); put('normal', this.n, 3); put('joint', this.j, 4); put('pull', this.w, 4); put('hue', this.c, 3); put('kind', this.k, 3); g.setIndex(this.i); g.instanceCount = count;
    return g;
  }
}

const JOINTS = /* glsl */`
  attribute vec4 joint, pull; uniform highp sampler2D uJoints;
  mat4 bone( float j ) { int x = int( j + 0.5 ) * 3; return transpose( mat4( texelFetch( uJoints, ivec2( x, gl_InstanceID ), 0 ), texelFetch( uJoints, ivec2( x + 1, gl_InstanceID ), 0 ), texelFetch( uJoints, ivec2( x + 2, gl_InstanceID ), 0 ), vec4( 0.0, 0.0, 0.0, 1.0 ) ) ); }
  mat4 skin() { mat4 m = bone( joint.x ) * pull.x; if ( pull.y > 0.0 ) m += bone( joint.y ) * pull.y; if ( pull.z > 0.0 ) m += bone( joint.z ) * pull.z; if ( pull.w > 0.0 ) m += bone( joint.w ) * pull.w; return m; }`;

/** Drawn copies of one figure. `paint` is GLSL that sets `c` from the resting position `at`, the kind of surface and the `look` of this copy. */
/** The skin moves with its joints, so whoever places the figures sets `geometry.boundingSphere`. */
export class Figures extends THREE.Mesh {
  constructor(clay, joints, count, { paint = '', looks = [], rough = .85, fuzz = 0 } = {}) {
    const g = clay.geometry(count), map = new THREE.DataTexture(new Float32Array(joints * 3 * 4 * count), joints * 3, count, THREE.RGBAFormat, THREE.FloatType), uniforms = { uJoints: { value: map } };
    looks.forEach((list, i) => g.setAttribute('look' + i, new THREE.InstancedBufferAttribute(new Float32Array(list), 4)));
    const names = looks.map((_, i) => 'look' + i), m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, air, uniforms);
      const vary = names.map((n) => `flat varying vec4 v_${n};`).join(' ') + ' varying vec3 vRest, vForm, vHue, vKind, vWorld;';
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${JOINTS}\nattribute vec3 hue, kind; ${names.map((n) => `attribute vec4 ${n};`).join(' ')} ${vary}`)
        .replace('#include <beginnormal_vertex>', 'mat4 posed = skin(); vec3 objectNormal = mat3( posed ) * normal;')
        .replace('#include <begin_vertex>', `vec3 transformed = ( posed * vec4( position${names.length ? ' + normal * look1.w * kind.y * step( 0.5, kind.x ) * step( kind.x, 1.5 )' : ''}, 1.0 ) ).xyz; vRest = position; vForm = normal; vHue = hue; vKind = kind; vWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; ${names.map((n) => `v_${n} = ${n};`).join(' ')}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${vary} uniform sampler2D uNoise; ${HAZE}`)
        .replace('#include <color_fragment>', `{ vec3 at = vRest, c = pow( vHue, vec3( 2.2 ) ); float kind = floor( vKind.x + 0.5 ), gloss = 0.0; ${paint} diffuseColor.rgb = c; }`)
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n reflectedLight.directDiffuse += diffuseColor.rgb * ${fuzz.toFixed(2)} * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.5 );`)
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze( gl_FragColor.rgb, vWorld );\n#include <tonemapping_fragment>');
    };
    m.customProgramCacheKey = () => 'figures' + paint + fuzz;
    super(g, m);
    Object.assign(this, { joints, map, receiveShadow: true });
    /** For the shadow pass: only the depth. */
    this.dark = new THREE.ShaderMaterial({ uniforms, colorWrite: false, vertexShader: `${JOINTS} void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( ( skin() * vec4( position, 1.0 ) ).xyz, 1.0 ); }`, fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }' });
  }
  /** Set where one joint of one copy has moved its skin. */
  set(copy, joint, { elements: e }) { const d = this.map.image.data, o = (copy * this.joints + joint) * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[o + r * 4 + c] = e[c * 4 + r]; }
  dispose() { this.geometry.dispose(); this.material.dispose(); this.dark.dispose(); this.map.dispose(); }
}
