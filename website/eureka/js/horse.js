// A work horse of about 16 hands, in feet, facing +x with its right side toward +z and its feet on y = 0. The body is swept through
// cross-sections: an egg-shaped barrel that is widest where the ribs spring, a croup rounded either side of the spine, a deep neck
// under a crest, and a head with jowls, a flat face and a soft muzzle. Legs follow their bones through knee, hock and fetlock to a
// flared hoof. Mane, forelock and tail hang in strands. The coat takes each horse's own color; the lower legs are darker.
import { LAYER as L, rgb, shade, smooth, seeded } from './kit.js';
import { loft, Figure } from './figures.js';

const P = L.paint, HAIRY = L.stucco, OWN = 1, KEEP = .985, TAU = Math.PI * 2; // hair is matte, like cloth
const HAIR = rgb(0x231c18), HOOF = rgb(0x2a2420), EYE = rgb(0x120d0b), MUZZLE = rgb(0x2b2320), HIDE = [1, 1, 1];

/** A curve through points of rising x that never overshoots them. */
function spline(points) {
  const n = points.length, X = points.map((p) => p[0]), Y = points.map((p) => p[1]), d = [], m = [];
  for (let i = 0; i + 1 < n; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= X[0]) return Y[0];
    if (x >= X[n - 1]) return Y[n - 1];
    let i = 0; while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], t = (x - X[i]) / h, u = t * t, w = u * t;
    return (2 * w - 3 * u + 1) * Y[i] + (w - 2 * u + t) * h * m[i] + (3 * u - 2 * w) * Y[i + 1] + (w - u) * h * m[i + 1];
  };
}
const power = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// The trunk, from the point of the buttock to the point of the shoulder: [along, top, bottom, half-width].
const TRUNK = [[-2.95, 4.5, 4.08, .08], [-2.86, 4.86, 3.8, .42], [-2.7, 5.05, 3.58, .63], [-2.45, 5.16, 3.42, .81], [-2.1, 5.22, 3.32, .93], [-1.7, 5.24, 3.26, .99],
  [-1.2, 5.14, 3.12, 1.02], [-.6, 5.03, 2.98, 1.05], [0, 4.99, 2.92, 1.05], [.6, 5.04, 2.95, 1.02], [1.1, 5.18, 3.05, .95], [1.45, 5.28, 3.2, .86], [1.75, 5.0, 3.42, .72],
  [1.95, 4.6, 3.68, .56], [2.08, 4.25, 3.9, .34], [2.14, 4.08, 4.0, .08]]; // the front of the chest is the base of the neck
const top = spline(TRUNK.map((r) => [r[0], r[1]])), bottom = spline(TRUNK.map((r) => [r[0], r[2]])), wide = spline(TRUNK.map((r) => [r[0], r[3]]));
const [U0, U1] = [TRUNK[0][0], TRUNK.at(-1)[0]];

/** A point on the trunk's hide at `u` feet along it and `a` radians round from the top toward the right, `lift` feet out. */
export function hide(u, a, lift = 0) {
  const at = (u, a) => {
    const t = top(u), b = bottom(u), w = wide(u), mid = b + (t - b) * .58, c = Math.cos(a), s = Math.sin(a);
    const croup = smooth(-2.8, -2.35, u) * (1 - smooth(-1.6, -1.15, u)), chest = smooth(1.7, 2.2, u);
    let y = mid + power(c, .8) * (c > 0 ? t - mid : mid - b), z = power(s, .8) * w * (1 - .12 * chest * Math.max(0, -c));
    y -= .055 * croup * Math.exp(-((Math.atan2(s, c) / .3) ** 2)); // the quarters stand either side of the spine
    return [u, y, z];
  };
  const p = at(u, a), e = 1e-3, pu = at(u + e, a), pa = at(u, a + e), du = pu.map((v, i) => v - p[i]), da = pa.map((v, i) => v - p[i]);
  let n = [da[1] * du[2] - da[2] * du[1], da[2] * du[0] - da[0] * du[2], da[0] * du[1] - da[1] * du[0]];
  const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
  if (n[1] * Math.cos(a) + n[2] * Math.sin(a) < 0) n = n.map((v) => -v);
  return { p: p.map((v, i) => v + n[i] * lift), n };
}

/** The angle round from the top at which the hide at `u` stands `y` feet up on the right. */
export function around(u, y) { let lo = 0, hi = Math.PI; for (let i = 0; i < 30; i++) { const a = (lo + hi) / 2; if (hide(u, a).p[1] > y) lo = a; else hi = a; } return (lo + hi) / 2; }

/** A tube along [x, y] points with its side toward +z. `section(s)` gives [front, back, half-width] at the share s along it, the
 *  front being to the left of the way it runs. Returns a function for points on its surface. */
function tube(m, x, z, path, section, { rings, sides, color, ao = OWN, tag = null, shadeBelow = null, square = .85 }) {
  const lens = [0]; for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const L = lens.at(-1), px = spline(lens.map((s, i) => [s, path[i][0]])), py = spline(lens.map((s, i) => [s, path[i][1]]));
  const point = (s, a, lift = 0) => {
    const d = s * L, e = .002 * L, tx = px(Math.min(L, d + e)) - px(Math.max(0, d - e)), ty = py(Math.min(L, d + e)) - py(Math.max(0, d - e)), tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl, [f, b, w] = section(s), c = Math.cos(a), r = c > 0 ? f : b, sx = power(c, square) * r, sz = power(Math.sin(a), square) * w;
    return [px(d) + nx * sx, py(d) + ny * sx, sz];
  };
  const surface = (s, a, lift = 0) => {
    const p = point(s, a), e = 1e-3, ps = point(Math.min(1, s + e), a), pa = point(s, a + e), ds = ps.map((v, i) => v - p[i]), da = pa.map((v, i) => v - p[i]);
    let n = [ds[1] * da[2] - ds[2] * da[1], ds[2] * da[0] - ds[0] * da[2], ds[0] * da[1] - ds[1] * da[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    const mid = point(s, 0).map((v, i) => (v + point(s, Math.PI)[i]) / 2); if ((p[0] - mid[0]) * n[0] + (p[1] - mid[1]) * n[1] + (p[2] - mid[2]) * n[2] < 0) n = n.map((v) => -v);
    return { p: [x + p[0] + n[0] * lift, p[1] + n[1] * lift, z + p[2] + n[2] * lift], n };
  };
  m.fill?.(); const first = m.n;
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= sides; k++) {
    const s = i / rings, a = k / sides * TAU, { p, n } = surface(s, a), dark = shadeBelow ? shadeBelow(p[1]) : 1;
    m.v(p[0], p[1], p[2], n[0], n[1], n[2], k / sides * .6, s * .6, P, dark === 1 ? color : shade(color, dark), ao);
    if (m.gait) m.gait.push(...(tag || [0, 0, 0]));
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k, b = a + sides + 1; m.t(a, a + 1, b); m.t(b, a + 1, b + 1); }
  for (const [i, dir] of [[0, 1], [rings, 0]]) { const o = first + i * (sides + 1); for (let k = 1; k + 1 < sides; k++) dir ? m.t(o, o + k + 1, o + k) : m.t(o, o + k, o + k + 1); }
  return surface;
}

/** A strand of hair through points, `wide` feet across, its flat side facing `facing`, drawn on both sides. */
function strand(m, pts, wide, facing, color, tag = null) {
  m.fill?.();
  for (const face of [1, -1]) {
    const o = m.n;
    pts.forEach((p, i) => {
      const q = pts[Math.min(pts.length - 1, i + 1)], r = pts[Math.max(0, i - 1)], t = q.map((v, k) => v - r[k]);
      let b = [t[1] * facing[2] - t[2] * facing[1], t[2] * facing[0] - t[0] * facing[2], t[0] * facing[1] - t[1] * facing[0]]; const l = Math.hypot(...b) || 1;
      const w = wide * (1 - .7 * i / (pts.length - 1)) / 2; b = b.map((v) => v / l * w);
      for (const k of [-1, 1]) { m.v(p[0] + b[0] * k, p[1] + b[1] * k, p[2] + b[2] * k, facing[0] * face, facing[1] * face, facing[2] * face, i / 4, k, HAIRY, face > 0 ? color : shade(color, .8), KEEP); if (m.gait) m.gait.push(...(tag || [0, 0, 0])); }
    });
    for (let i = 0; i + 1 < pts.length; i++) { const p = o + i * 2; if (face > 0) { m.t(p, p + 1, p + 2); m.t(p + 1, p + 3, p + 2); } else { m.t(p, p + 2, p + 1); m.t(p + 1, p + 2, p + 3); } }
  }
}

const NECK = [[1.15, 4.45], [1.6, 5.05], [2.05, 5.7], [2.45, 6.22], [2.7, 6.64], [2.82, 6.86]];
const HEAD = [[2.6, 6.84], [2.86, 6.56], [3.16, 6.12], [3.45, 5.7], [3.7, 5.36], [3.86, 5.14], [3.94, 5.03]];
const neckSection = (s) => [.92 - .72 * smooth(0, .95, s) + .1 * Math.sin(s * Math.PI), 1.12 - .95 * smooth(0, .9, s), .2 + .24 * (1 - s) + .38 * (1 - smooth(0, .45, s))]; // a crest over the top, the chest under the base, and the base as wide as the shoulders
const headSection = (s) => {
  const end = Math.max(0, (s - .84) / .16), cap = smooth(0, .06, s) * Math.sqrt(Math.max(0, 1 - end * end)), jowl = Math.exp(-(((s - .3) / .16) ** 2)), muzzle = Math.exp(-(((s - .84) / .1) ** 2));
  return [(.2 + .04 * jowl + .02 * muzzle) * cap + .02, (.2 + .32 * jowl * (1 - s * .4) + .03 * muzzle) * cap + .02, (.22 + .12 * jowl + .05 * muzzle - .04 * smooth(.45, .7, s)) * cap + .02];
};

/** The legs: [top, elbow or stifle, forearm or gaskin, knee or hock, below it, cannon, fetlock, pastern, coronet] as [x, y, front, back, half-width]. */
const FORE = [[1.35, 3.8, .42, .4, .3], [1.38, 3.2, .32, .32, .25], [1.42, 2.6, .22, .2, .19], [1.45, 2.0, .2, .2, .165], [1.45, 1.74, .14, .155, .125], [1.45, 1.1, .11, .14, .1],
  [1.46, .66, .15, .2, .14], [1.53, .45, .11, .13, .11], [1.6, .32, .13, .14, .13]];
const HIND = [[-1.85, 3.85, .6, .55, .36], [-1.8, 3.05, .42, .4, .27], [-1.95, 2.5, .26, .26, .19], [-2.08, 2.06, .2, .3, .15], [-2.04, 1.76, .14, .17, .13], [-2.0, 1.1, .11, .15, .1],
  [-1.98, .66, .15, .2, .14], [-1.9, .45, .11, .13, .11], [-1.82, .32, .13, .14, .13]];

/** Draw a horse at x, z into a Figure, recording the parts that mount.js moves: neck and head, tail, four legs, and what the head carries. */
export function horse(m, x, z, parts, { phase = 0 } = {}) {
  const k = m.fine ? 1.5 : m.coarse || 1, sides = (n) => Math.max(6, Math.round(n * k)), rings = (n) => Math.max(4, Math.round(n * k));
  // the trunk
  m.fill?.(); const first = m.n, S = sides(18), R = rings(30);
  for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) {
    const t = i / R, u = U0 + (U1 - U0) * (t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)) * .999 + .0005, { p, n } = hide(u, j / S * TAU);
    m.v(x + p[0], p[1], z + p[2], n[0], n[1], n[2], j / S * .6, t * .6, P, [1, 1, 1], OWN); if (m.gait) m.gait.push(0, 0, 0);
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = first + i * (S + 1) + j, b = a + S + 1; m.t(a, a + 1, b); m.t(b, a + 1, b + 1); }
  // neck and head
  parts.neck = m.n;
  const neck = tube(m, x, z, NECK, neckSection, { rings: rings(14), sides: sides(16), color: [1, 1, 1] });
  const head = tube(m, x, z, HEAD, headSection, { rings: rings(15), sides: sides(16), color: [1, 1, 1], square: .8 });
  // where the neck runs into the shoulders, shade it like the body, so that the two meet without a crease
  for (let i = parts.neck; i < m.n; i++) {
    const u = m.pos[i * 3] - x, y = m.pos[i * 3 + 1], w = m.pos[i * 3 + 2] - z;
    if (u > 2.2 || u < .9) continue;
    const mid = (top(u) + bottom(u)) / 2, { p, n } = hide(u, Math.atan2(w, y - mid)), d = Math.hypot(p[1] - y, p[2] - w), k = Math.max(0, 1 - d / .45) * .85;
    if (!k) continue;
    const q = [0, 1, 2].map((c) => m.nor[i * 4 + c] / 127 * (1 - k) + n[c] * k), l = Math.hypot(...q) || 1;
    for (let c = 0; c < 3; c++) m.nor[i * 4 + c] = q[c] / l * 127;
  }
  for (let i = parts.neck; i < m.n; i++) { const y = m.pos[i * 3 + 1], xx = m.pos[i * 3] - x; if (xx > 3.55) { const d = .55 + .45 * (1 - smooth(3.55, 3.85, xx)); for (let c = 0; c < 3; c++) m.col[i * 4 + c] *= d; } } // a darker, softer muzzle
  m.turns?.('neck', parts.neck, x + 1.45, 4.6, z);
  // the tail: a short dock, and hair hanging from it in strands
  parts.tail = m.n;
  const dock = tube(m, x, z, [[-2.55, 5.0], [-2.75, 4.86], [-2.9, 4.6], [-2.96, 4.35]], (s) => [.13 - .07 * s, .13 - .07 * s, .13 - .07 * s], { rings: rings(6), sides: sides(8), color: [1, 1, 1] });
  const rnd = seeded('tail');
  for (let i = 0; i < 11; i++) {
    const spread = (i - 5) / 5, from = dock(.25 + (i % 6) * .11, Math.PI + spread * 1.1, .01).p, len = 2.55 - Math.abs(spread) * .55 + rnd.range(-.12, .12), pts = [];
    for (let j = 0; j <= 8; j++) { const t = j / 8; pts.push([from[0] - .1 * Math.sin(t * 2.2) - .06 * t - (i % 2) * .03, from[1] - len * t, from[2] + spread * (.05 + .16 * t) + .03 * Math.sin(t * 4 + i)]); }
    strand(m, pts, .27, [-1, 0, spread * .5], shade(HAIR, 1 + (i % 3) * .08));
  }
  m.turns?.('tail', parts.tail, x - 2.55, 5.0, z);
  // four legs, each to its hoof, darker below the knee and hock
  parts.legs = [];
  const points = (y) => .5 + .5 * smooth(1.2, 2.3, y);
  for (const [bones, dz, ph] of [[FORE, .42, 0], [FORE, -.42, 1], [HIND, .44, 1], [HIND, -.44, 0]]) {
    parts.legs.push(m.n); const tag = [1, 3.4, ph + phase], path = bones.map((b) => [b[0], b[1]]);
    const at = (key) => spline(bones.map((b, i) => [i / (bones.length - 1), b[key]]));
    const f = at(2), b = at(3), w = at(4);
    tube(m, x, z + dz, path, (s) => [f(s), b(s), w(s)], { rings: rings(16), sides: sides(10), color: [1, 1, 1], tag, shadeBelow: points });
    const c = bones.at(-1);
    tube(m, x, z + dz, [[c[0], c[1] + .02], [c[0] + .04, .16], [c[0] + .08, .01]], (s) => [.15 + .08 * s, .13 + .06 * s, .14 + .07 * s], { rings: rings(3), sides: sides(10), color: HOOF, ao: KEEP, tag, square: .9 });
  }
  // ears, eyes, nostrils, forelock and mane
  parts.ears = m.n;
  const along = (c, n, pts, sides, color, across) => loft(m, pts.map(([t, w, h]) => [c[0] + n[0] * t, c[1] + n[1] * t, c[2] + n[2] * t, w, h]), sides, P, color, color === HIDE ? OWN : KEEP, { across });
  for (const s of [-1, 1]) {
    // ears pricked up from the poll, cupped toward the front
    const base = head(.05, s * 1.05, -.03).p, up = [.05, 1, s * .16], l = Math.hypot(...up), u = up.map((v) => v / l);
    along(base, u, [[0, .065, .05], [.2, .068, .048], [.34, .04, .03], [.44, .008, .008]], sides(8), HIDE, [0, 0, 1]);
    strand(m, [[base[0] + .06, base[1] + .06, base[2]], [base[0] + .07, base[1] + .22, base[2] + s * .03], [base[0] + .05, base[1] + .36, base[2] + s * .05]], .07, [1, 0, 0], shade(HAIR, 1.3));
    // the eye, under a slight brow, and the nostril
    const eye = head(.36, s * 1.2), nose = head(.93, s * .78);
    along(eye.p, eye.n, [[-.03, .02, .015], [0, .058, .04], [.018, .05, .035], [.032, .018, .012]], 10, EYE, [1, 0, 0]);
    along(head(.33, s * 1.05).p, head(.33, s * 1.05).n, [[-.02, .03, .02], [0, .07, .025], [.015, .02, .01]], 8, HIDE, [1, 0, 0]);
    along(nose.p, nose.n, [[-.03, .02, .015], [-.005, .048, .032], [.01, .03, .02]], 8, MUZZLE, [0, 1, 0]);
  }
  // the forelock over the brow, as a small sheet of hair
  for (const face of [1, -1]) {
    m.fill?.(); const o = m.n, C = 6, Rr = 3;
    for (let i = 0; i <= C; i++) for (let j = 0; j <= Rr; j++) { const a = (i / C - .5) * .8, t = j / Rr, { p, n } = head(.03 + t * (.2 - .05 * Math.abs(i / C - .5)), a, .025 + .01 * t); m.v(p[0], p[1], p[2], n[0] * face, n[1] * face, n[2] * face, i / 4, t, HAIRY, face > 0 ? HAIR : shade(HAIR, .8), KEEP); }
    for (let i = 0; i < C; i++) for (let j = 0; j < Rr; j++) { const a = o + i * (Rr + 1) + j, b = a + Rr + 1; if (face > 0) { m.t(a, a + 1, b); m.t(b, a + 1, b + 1); } else { m.t(a, b, a + 1); m.t(b, b + 1, a + 1); } }
    m.fill?.();
  }
  const mrnd = seeded('mane'), crest = [];
  for (let i = 0; i <= 10; i++) crest.push(neck(.02 + i / 10 * .94, 0, .02).p);
  loft(m, crest.map((p, i) => [p[0], p[1], p[2], .09 - .03 * i / 10, .07]), 6, HAIRY, HAIR, KEEP);
  // the mane falls to the right in one sheet of hair, ragged at its lower edge
  const cols = Math.max(12, Math.round(26 * k)), rows = 4, fall = [];
  for (let i = 0; i <= cols; i++) fall.push(.42 - .16 * (i / cols) + mrnd.range(-.08, .08) + .05 * Math.sin(i * 2.3));
  for (const face of [1, -1]) {
    m.fill?.(); const o = m.n;
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
      const s = .02 + i / cols * .93, t = j / rows, { p, n } = neck(s + .01 * t, .02 + t * fall[i] * 2.3, .02 + .035 * t);
      m.v(p[0], p[1] - t * .02, p[2], n[0] * face, n[1] * face, n[2] * face, i / 4, t, HAIRY, face > 0 ? shade(HAIR, 1 + .12 * Math.sin(i * 1.7)) : shade(HAIR, .8), KEEP);
    }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = o + i * (rows + 1) + j, b = a + rows + 1; if (face > 0) { m.t(a, b, a + 1); m.t(b, b + 1, a + 1); } else { m.t(a, a + 1, b); m.t(b, a + 1, b + 1); } }
    m.fill?.();
  }
  m.turns?.('neck', parts.ears, x + 1.45, 4.6, z);
  return { neck, head };
}

/** Every horse of a kind is the same, so draw one at the origin once for each level of detail with `draw(t, parts)`, and copy it into
 *  place for each horse, with its own phase of the stride. `parts` gets the places of the parts in `m`. */
const drawn = new Map();
export function stamp(m, key, x, z, phase, parts, draw) {
  key = [key, m.coarse || 1, m.fine ? 1 : 0].join();
  if (!drawn.has(key)) { const t = new Figure(); t.coarse = m.coarse; t.fine = m.fine; const own = {}; t.parts = own; draw(t, own); t.fill(); drawn.set(key, { t, own, gait: t.gait.slice(0, t.n * 3) }); }
  const { t, own, gait } = drawn.get(key);
  m.fill?.(); const base = m.n;
  while ((base + t.n) * 3 > m.pos.length) m.grow();
  m.pos.set(t.pos.subarray(0, t.n * 3), base * 3); m.nor.set(t.nor.subarray(0, t.n * 4), base * 4); m.uv.set(t.uv.subarray(0, t.n * 2), base * 2); m.col.set(t.col.subarray(0, t.n * 4), base * 4); m.meta.set(t.meta.subarray(0, t.n * 2), base * 2);
  for (let i = 0; i < t.n; i++) { m.pos[(base + i) * 3] += x; m.pos[(base + i) * 3 + 2] += z; m.meta[(base + i) * 2 + 1] = m.id; }
  while (m.m + t.m > m.idx.length) { const b = new Uint32Array(m.idx.length * 2); b.set(m.idx); m.idx = b; }
  for (let i = 0; i < t.m; i++) m.idx[m.m + i] = t.idx[i] + base;
  m.m += t.m; m.n = base + t.n;
  if (m.gait) { const g = m.gait, o = base * 3; g.length = o + t.n * 3; for (let i = 0; i < t.n * 3; i += 3) { g[o + i] = gait[i]; g[o + i + 1] = gait[i + 1]; g[o + i + 2] = gait[i] === 1 ? gait[i + 2] + phase : gait[i + 2]; } }
  for (const mv of t.moves) m.moves?.push({ ...mv, from: mv.from + base, to: mv.to + base, pivot: [mv.pivot[0] + x, mv.pivot[1], mv.pivot[2] + z] });
  for (const [k, v] of Object.entries(own)) parts[k] = Array.isArray(v) ? v.map((q) => q + base) : v + base;
}
