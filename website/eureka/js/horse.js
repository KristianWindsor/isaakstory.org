// A work horse of about 16 hands, in feet, facing +x with its right side toward +z and its feet on y = 0. The outlines are traced
// from a photograph of a cob standing square ("Bay Horse (6014766934)" on Wikimedia Commons), scaled to 16 hands: a deep trunk with
// a nearly level back, a thick neck that covers the front of the chest, a large head carried forward and legs as stout as a horse's.
// Each part is swept between its front and back outlines. Mane and forelock lie on the neck and head and thin out at their edges,
// and the tail hangs as one mass of hair. The coat takes each horse's own color; the lower legs, the muzzle and the ear tips are darker.
import { LAYER as L, rgb, shade, smooth, seeded } from './kit.js';
import { loft, Figure } from './figures.js';

const P = L.paint, HAIRY = L.cloth, OWN = 1, KEEP = .985, TAU = Math.PI * 2;
const HAIR = rgb(0x1f1916), HOOF = rgb(0x3a332c), EYE = rgb(0x120d0b), MUZZLE = rgb(0x2b2320), HIDE = [1, 1, 1];
/** Where a rider sits, above the ground. */
export const SEAT = 5.46;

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
/** Columns of a table as curves over its first column. */
const columns = (rows) => rows[0].slice(1).map((_, c) => spline(rows.map((r) => [r[0], r[c + 1]])));

// The trunk, from the point of the buttock to the point of the shoulder: [along, top, bottom, half-width]. Its ends are blunt.
const TRUNK = [[-2.69, 4.02, 3.96, .04], [-2.66, 4.4, 3.66, .36], [-2.58, 4.7, 3.45, .6], [-2.44, 4.92, 3.3, .78], [-2.2, 5.07, 3.2, .9], [-1.9, 5.2, 3.16, .96],
  [-1.4, 5.31, 3.12, .96], [-.9, 5.34, 3.04, .99], [-.45, 5.27, 2.88, 1.01], [0, 5.23, 2.76, 1.03], [.6, 5.29, 2.68, 1.04], [1, 5.36, 2.64, 1.01], [1.4, 5.41, 2.64, .94],
  [1.8, 5.2, 2.7, .84], [2.2, 4.8, 2.85, .74], [2.5, 4.36, 3.02, .64], [2.7, 3.96, 3.24, .52], [2.8, 3.72, 3.44, .36], [2.85, 3.6, 3.53, .08]];
const [top, bottom, wide] = columns(TRUNK), [U0, U1] = [TRUNK[0][0], TRUNK.at(-1)[0]];

/** A point on the trunk's hide at `u` feet along it and `a` radians round from the top toward the right, `lift` feet out. */
export function hide(u, a, lift = 0) {
  const at = (u, a) => {
    const t = top(u), b = bottom(u), w = wide(u), mid = b + (t - b) * .58, c = Math.cos(a), s = Math.sin(a);
    const croup = smooth(-2.6, -2.2, u) * (1 - smooth(-1.3, -.8, u)), chest = smooth(2, 2.6, u);
    let y = mid + power(c, .8) * (c > 0 ? t - mid : mid - b), z = power(s, .8) * w * (1 - .16 * chest * Math.max(0, -c));
    y -= .05 * croup * Math.exp(-((Math.atan2(s, c) / .3) ** 2)); // the quarters stand either side of the spine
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

/**
 * Rings between a front and a back outline. `at(s)` gives [front x, front y, back x, back y, half-width, bias, z] for 0 ≤ s ≤ 1. A ring
 * runs from the front point round the +z side to the back point and is widest `bias` of the way from the back to the front.
 * Returns its surface as a function of the share along it, the angle from the front toward +z and feet out: { p, n }.
 */
function sweep(m, x0, z0, at, { rings, sides, color = HIDE, ao = OWN, tag = null, square = .9, tone = null, layer = P, ends = [true, true] }) {
  const point = (s, a) => {
    const [fx, fy, bx, by, w, bias = .5, dz = 0] = at(Math.min(1, Math.max(0, s))), c = Math.cos(a), k = power(c, square);
    const mx = bx + (fx - bx) * bias, my = by + (fy - by) * bias, ex = c > 0 ? fx - mx : mx - bx, ey = c > 0 ? fy - my : my - by;
    return [mx + ex * k, my + ey * k, dz + power(Math.sin(a), square) * w];
  };
  const surface = (s, a, lift = 0) => {
    const e = 1e-3, p = point(s, a), ds = point(s + e, a).map((v, i) => v - point(s - e, a)[i]), da = point(s, a + e).map((v, i) => v - point(s, a - e)[i]);
    let n = [ds[1] * da[2] - ds[2] * da[1], ds[2] * da[0] - ds[0] * da[2], ds[0] * da[1] - ds[1] * da[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    const mid = point(s, 0).map((v, i) => (v + point(s, Math.PI)[i]) / 2);
    if ((p[0] - mid[0]) * n[0] + (p[1] - mid[1]) * n[1] + (p[2] - mid[2]) * n[2] < 0) n = n.map((v) => -v);
    return { p: [x0 + p[0] + n[0] * lift, p[1] + n[1] * lift, z0 + p[2] + n[2] * lift], n };
  };
  m.fill?.(); const first = m.n;
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= sides; k++) {
    const s = i / rings, a = k / sides * TAU, { p, n } = surface(s, a), d = tone ? tone(p, s, a) : 1;
    m.v(p[0], p[1], p[2], n[0], n[1], n[2], k / sides * .6, s * .6, layer, d === 1 ? color : shade(color, d), ao);
    if (m.gait) m.gait.push(...(tag || [0, 0, 0]));
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k, b = a + sides + 1; m.t(a, a + 1, b); m.t(b, a + 1, b + 1); }
  for (const [i, dir] of [[0, 1], [rings, 0]]) { if (!ends[i ? 1 : 0]) continue; const o = first + i * (sides + 1); for (let k = 1; k + 1 < sides; k++) dir ? m.t(o, o + k + 1, o + k) : m.t(o, o + k, o + k + 1); }
  return surface;
}

/** Cover part of a surface with a layer of hair `lift(s, t, a)` feet thick, over the shares [s0, s1] and the angles from a0(s) to a1(s), t going from one to the other. */
function coat(m, surface, s0, s1, a0, a1, lift, color, cols, rows, tone = () => 1) {
  m.fill?.(); const o = m.n;
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    const s = s0 + (s1 - s0) * i / cols, t = j / rows, a = a0(s) + (a1(s) - a0(s)) * t, { p, n } = surface(s, a, lift(s, t, a));
    m.v(p[0], p[1], p[2], n[0], n[1], n[2], i / 6, t, HAIRY, shade(color, tone(s, t)), KEEP); if (m.gait) m.gait.push(0, 0, 0);
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = o + i * (rows + 1) + j, b = a + rows + 1; m.t(a, a + 1, b); m.t(b, a + 1, b + 1); }
  m.fill?.();
}

// The neck between the crest and the throat, from inside the withers and the chest to inside the head: [share, crest x, y, throat x, y, half-width].
const NECK = columns([[0, 1.05, 5.22, 2.52, 3.25, .8], [.12, 1.36, 5.45, 2.82, 3.66, .73], [.3, 1.86, 5.76, 3.02, 4, .6], [.5, 2.45, 5.98, 3.28, 4.24, .48],
  [.7, 3.0, 6.14, 3.56, 4.54, .41], [.86, 3.45, 6.3, 3.8, 4.86, .37], [1, 3.86, 6.42, 3.98, 5.12, .33]]);
const neckAt = (s) => { const [cx, cy, tx, ty, w] = NECK.map((f) => f(s)); return [cx, cy, tx, ty, w, .42]; };
// The head along its length from the poll, with its face and jaw to either side: [feet along, face, jaw, half-width]. It hangs 67° below level.
const HEAD = columns([[0, .02, -.03, .06], [.08, .15, -.17, .19], [.25, .24, -.31, .27], [.5, .27, -.46, .33], [.8, .25, -.6, .36], [1.1, .22, -.7, .36], [1.35, .21, -.68, .33],
  [1.6, .2, -.6, .27], [1.85, .19, -.5, .225], [2.05, .18, -.42, .22], [2.18, .15, -.37, .235], [2.28, .07, -.29, .2], [2.34, -.06, -.2, .09]]);
const POLL = [3.93, 6.43], DOWN = [.39, -.92], FORE = [.92, .39], LONG = 2.34;
const headAt = (s) => {
  const d = s * LONG, [f, j, w] = HEAD.map((c) => c(d)), x = POLL[0] + DOWN[0] * d, y = POLL[1] + DOWN[1] * d;
  return [x + FORE[0] * f, y + FORE[1] * f, x + FORE[0] * j, y + FORE[1] * j, w, .56];
};
// The legs, from inside the body to the coronet: [height, front, back, half-width]. Forearm and knee, or stifle, gaskin and hock; the cannon, fetlock and pastern.
const FORELEG = [[4.2, 2.3, 1.6, .24], [3.75, 2.45, 1.45, .34], [3.2, 2.42, 1.55, .3], [2.75, 2.35, 1.58, .28], [2.3, 2.24, 1.62, .24], [1.95, 2.15, 1.6, .21], [1.75, 2.12, 1.58, .205],
  [1.55, 2.02, 1.6, .16], [1.2, 1.98, 1.6, .14], [.8, 1.97, 1.58, .14], [.58, 1.98, 1.5, .17], [.42, 2.02, 1.58, .15], [.27, 2.1, 1.7, .145]];
const HINDLEG = [[4.3, -1.5, -2.45, .36], [3.75, -1.25, -2.62, .5], [3.25, -1.18, -2.45, .47], [2.8, -1.42, -2.4, .34], [2.45, -1.55, -2.36, .25], [2.1, -1.7, -2.34, .2], [1.9, -1.76, -2.37, .19],
  [1.72, -1.8, -2.24, .16], [1.45, -1.86, -2.22, .14], [1, -1.88, -2.24, .14], [.6, -1.86, -2.3, .17], [.42, -1.82, -2.26, .15], [.27, -1.76, -2.18, .145]];
const legAt = (rows) => { const c = columns(rows.map((r, i) => [i / (rows.length - 1), ...r])); return (s) => { const [y, f, b, w] = c.map((q) => q(s)); return [f, y, b, y, w, .5]; }; };
const LEGS = [legAt(FORELEG), legAt(HINDLEG)];

/** Draw a horse at x, z into a Figure, recording the parts that mount.js moves: neck and head, tail, four legs, and what the head carries. */
export function horse(m, x, z, parts, { phase = 0 } = {}) {
  const k = m.fine ? 1.5 : m.coarse || 1, sides = (n) => Math.max(6, Math.round(n * k)), rings = (n) => Math.max(4, Math.round(n * k));
  // the trunk, with more rings toward its blunt ends
  m.fill?.(); const first = m.n, S = sides(16), R = rings(24);
  for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) {
    const t = i / R, u = U0 + (U1 - U0) * (t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)), { p, n } = hide(u, j / S * TAU);
    m.v(x + p[0], p[1], z + p[2], n[0], n[1], n[2], j / S * .6, t * .6, P, HIDE, OWN); if (m.gait) m.gait.push(0, 0, 0);
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = first + i * (S + 1) + j, b = a + S + 1; m.t(a, a + 1, b); m.t(b, a + 1, b + 1); }
  // Where a part runs into the trunk, let it take the trunk's shading, so that the two meet without a crease.
  const blend = (from, reach) => {
    for (let i = from; i < m.n; i++) {
      const u = m.pos[i * 3] - x, y = m.pos[i * 3 + 1], w = m.pos[i * 3 + 2] - z;
      if (u < U0 + .1 || u > U1 - .1) continue;
      const mid = (top(u) + bottom(u)) / 2, { p, n } = hide(u, Math.atan2(w, y - mid)), d = Math.hypot(p[1] - y, p[2] - w), f = Math.max(0, 1 - d / reach) * .9;
      if (!f) continue;
      const q = [0, 1, 2].map((c) => m.nor[i * 4 + c] / 127 * (1 - f) + n[c] * f), l = Math.hypot(...q) || 1;
      for (let c = 0; c < 3; c++) m.nor[i * 4 + c] = q[c] / l * 127;
    }
  };
  // neck and head, the muzzle darker
  parts.neck = m.n;
  const neck = sweep(m, x, z, neckAt, { rings: rings(10), sides: sides(14), ends: [false, false] });
  blend(parts.neck, .5);
  const head = sweep(m, x, z, headAt, { rings: rings(14), sides: sides(14), square: .85, tone: (p, s) => 1 - .5 * smooth(.8, .93, s) });
  const pivot = [x + 1.6, 4.7, z];
  m.turns?.('neck', parts.neck, ...pivot);
  // the tail: the dock, and the hair hanging from it in one mass, fullest low down
  parts.tail = m.n;
  loft(m, [[x - 2.3, 5.03, z, .15, .15], [x - 2.52, 4.93, z, .14, .14], [x - 2.68, 4.72, z, .12, .12], [x - 2.76, 4.42, z, .09, .09], [x - 2.78, 4.3, z, .05, .05]], sides(8), HAIRY, HAIR, KEEP);
  const TAIL = columns([[0, -2.52, 5.0, -2.6, 5.04, .09], [.1, -2.68, 4.7, -2.86, 4.74, .13], [.25, -2.76, 4.1, -2.99, 4.15, .16], [.45, -2.78, 3.3, -3.06, 3.35, .19],
    [.65, -2.77, 2.5, -3.08, 2.55, .2], [.82, -2.76, 1.85, -3.06, 1.88, .18], [.93, -2.79, 1.52, -3.0, 1.55, .12], [1, -2.84, 1.4, -2.94, 1.42, .03]]);
  sweep(m, x, z, (s) => { const [fx, fy, bx, by, w] = TAIL.map((f) => f(s)); return [fx, fy, bx, by, w, .5]; }, { rings: rings(8), sides: sides(10), color: HAIR, ao: KEEP, layer: HAIRY, square: .8, tone: (p, s, a) => .9 + .14 * Math.sin(a * 5 + s * 3) * s });
  m.turns?.('tail', parts.tail, x - 2.4, 5.0, z);
  // four legs, darker from the knee and the hock down, each on its hoof
  parts.legs = [];
  for (const [fore, dz, ph] of [[1, .47, 0], [1, -.47, 1], [0, .52, 1], [0, -.52, 0]]) {
    parts.legs.push(m.n); const tag = [1, 3.4, ph + phase], at = LEGS[fore ? 0 : 1], low = fore ? [1.35, 2.15] : [1.5, 2.3];
    const from = m.n;
    sweep(m, x, z + dz, at, { rings: rings(12), sides: sides(10), tag, tone: (p) => .42 + .58 * smooth(low[0], low[1], p[1]) });
    blend(from, .32);
    const [f, y, b] = at(1), c = columns([[0, y + .01, f + .01, b, .15], [.5, .14, f + .11, b - .02, .178], [1, .005, f + .2, b - .03, .2]]);
    sweep(m, x, z + dz, (s) => { const [yy, ff, bb, w] = c.map((q) => q(s)); return [ff, yy, bb, yy, w, .52]; }, { rings: rings(3), sides: sides(10), color: HOOF, ao: KEEP, tag, square: .95 });
  }
  // ears, eyes, nostrils, forelock and mane
  parts.ears = m.n;
  const along = (c, n, pts, sides, color, across, ao = KEEP) => loft(m, pts.map(([t, w, h]) => [c[0] + n[0] * t, c[1] + n[1] * t, c[2] + n[2] * t, w, h]), sides, P, color, ao, { across });
  for (const s of [-1, 1]) {
    // ears pricked from the poll, leaf-shaped, their tips dark
    const base = head(.07, s * 1.25, -.04).p, up = [-.02, 1, s * .2], l = Math.hypot(...up), u = up.map((v) => v / l), from = m.n;
    along(base, u, [[0, .1, .06], [.16, .105, .058], [.3, .075, .042], [.42, .03, .02], [.48, .004, .004]], sides(8), HIDE, [1, 0, 0], OWN);
    for (let i = from; i < m.n; i++) if (m.pos[i * 3 + 1] > base[1] + .3) for (let c = 0; c < 3; c++) m.col[i * 4 + c] *= .45;
    // the eye, under a brow on a horse seen close up, and the nostril
    const eye = head(.35, s * 1.22), brow = head(.32, s * 1.12), nose = head(.885, s * .62);
    along(eye.p, eye.n, [[-.03, .026, .018], [0, .068, .046], [.03, .03, .02]], sides(8), EYE, [DOWN[0], DOWN[1], 0]);
    if (m.fine) along(brow.p, brow.n, [[-.02, .04, .03], [0, .085, .04], [.02, .03, .015]], 8, HIDE, [DOWN[0], DOWN[1], 0], OWN);
    along(nose.p, nose.n, [[-.03, .03, .018], [-.005, .065, .038], [.012, .04, .022]], sides(6), MUZZLE, [DOWN[0], DOWN[1], 0]);
  }
  // the forelock over the brow, and the mane falling to the right from the crest, both thinning at their edges
  coat(m, head, .01, .27, () => -.55, () => .55, (s, t) => .012 + .045 * Math.sin(Math.PI * t) ** .6 * (1 - smooth(.15, .27, s)), HAIR, rings(5), sides(6), (s, t) => .9 + .2 * Math.sin(t * 9));
  const mrnd = seeded('mane'), fall = Array.from({ length: 13 }, () => mrnd.range(-.12, .12)), edge = (s) => { const i = s * 12, a = Math.floor(i), f = i - a; return fall[a] * (1 - f) + fall[Math.min(12, a + 1)] * f; };
  const left = (s) => -.3 + .1 * s, right = (s) => .95 - .25 * s + edge(s);
  coat(m, neck, .16, .985, left, right, (s, t, a) => .014 + .11 * smooth(.16, .26, s) * (1 - smooth(.93, .985, s)) * smooth(left(s), left(s) + .22, a) * (1 - (Math.max(0, a) / right(s)) ** 2.5),
    HAIR, rings(16), sides(5), (s, t) => .88 + .24 * Math.sin(s * 41) * t);
  m.turns?.('neck', parts.ears, ...pivot);
  return { neck, head, pivot };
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
