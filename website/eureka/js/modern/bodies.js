// Car bodies. Each is lofted from a side profile, a plan and a cross-section, then welded and shaded smoothly.
// A car faces +x and stands on y = 0, with the origin midway between its axles. Feet throughout.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../kit.js';

/** A curve through points with rising x that never overshoots them. */
export function curve(points) {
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

/** Triangles with a picture coordinate at each corner. `finish` welds them and rounds every edge softer than a crease. */
export class Shell {
  constructor() { this.p = []; this.uv = []; }
  tri(a, b, c, ua, ub, uc) { this.p.push(...a, ...b, ...c); this.uv.push(...ua, ...ub, ...uc); }
  quad(a, b, c, d, uv) { this.tri(a, b, c, uv[0], uv[1], uv[2]); this.tri(a, c, d, uv[0], uv[2], uv[3]); }
  /** A tube through rings of points; each ring runs the same way round. */
  tube(rings, uv, { closed = true, caps = true } = {}) {
    const n = rings[0].length, w = (a, b, c, d) => this.quad(a, b, c, d, [uv, uv, uv, uv]);
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const k = (j + 1) % n; w(rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k]); }
    if (caps) for (const [r, back] of [[rings[0], false], [rings.at(-1), true]]) for (let j = 1; j + 1 < n; j++) { if (back) this.tri(r[0], r[j + 1], r[j], uv, uv, uv); else this.tri(r[0], r[j], r[j + 1], uv, uv, uv); }
  }
  /** A box with its own axes: centre, half sizes and an optional turn about y. */
  box([x, y, z], [a, b, c], uv, turn = 0) {
    const s = Math.sin(turn), k = Math.cos(turn), P = (i, j, l) => [x + i * a * k + l * c * s, y + j * b, z - i * a * s + l * c * k], q = [uv, uv, uv, uv];
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), q); this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), q);
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), q); this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), q);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), q); this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), q);
  }
  finish(crease = 34) {
    const { p, uv } = this, n = p.length / 3, face = new Float32Array(n), key = new Map(), limit = Math.cos(crease * Math.PI / 180), nor = [], idx = [], P = [], U = [], N = [], seen = new Map();
    for (let t = 0; t < n; t += 3) {
      const o = t * 3, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
      const v = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], l = Math.hypot(...v); nor.push(l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l, l] : null);
      if (l > 1e-9) for (let c = 0; c < 3; c++) { const k = [0, 1, 2].map((i) => Math.round(p[(t + c) * 3 + i] * 2000)).join(); if (!key.has(k)) key.set(k, []); key.get(k).push(t / 3); }
    }
    for (let t = 0; t < n; t += 3) {
      const f = nor[t / 3]; if (!f) continue;
      for (let c = 0; c < 3; c++) {
        const q = [0, 1, 2].map((i) => p[(t + c) * 3 + i]), k = q.map((v) => Math.round(v * 2000)).join(); let x = 0, y = 0, z = 0;
        for (const o of key.get(k)) { const g = nor[o]; if (f[0] * g[0] + f[1] * g[1] + f[2] * g[2] > limit) { x += g[0] * g[3]; y += g[1] * g[3]; z += g[2] * g[3]; } }
        const l = Math.hypot(x, y, z) || 1, u = uv[(t + c) * 2], v = uv[(t + c) * 2 + 1], id = k + '|' + [x / l * 60, y / l * 60, z / l * 60, u * 4096, v * 4096].map(Math.round).join();
        if (!seen.has(id)) { seen.set(id, P.length / 3); P.push(...q); N.push(x / l, y / l, z / l); U.push(u, v); }
        idx.push(seen.get(id));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(idx);
    return g;
  }
}

const FACE = [[0, .30], [.07, .19], [.17, .11], [.34, .085], [.54, .06], [.70, .022], [.79, 0], [.88, .035], [1, .12]]; // up a door: share of its height, feet in from the widest point

/** The outer skin. `sheet` turns a view and a place on it into a picture coordinate. Without detail it is a plain shell for a distance. */
export function skin(shell, s, sheet, detail = 1) {
  const top = curve(s.top), belt = curve(s.belt), wide = curve(s.wide), sill = curve(s.sill), nose = curve(s.nose), tail = curve(s.tail), [rear, front] = [s.top[0][0], s.top.at(-1)[0]];
  const xs = new Set([rear, front, ...s.top.map((p) => p[0])]); const gap = detail ? .42 / detail : 9;
  { const base = [...xs].sort((a, b) => a - b); for (let i = 0; i + 1 < base.length; i++) { const n = Math.ceil((base[i + 1] - base[i]) / gap); for (let k = 1; k < n; k++) xs.add(lerp(base[i], base[i + 1], k / n)); } }
  const face = (s.face || FACE).filter((_, i) => detail || i % 3 === 0 || i === 8), up = detail ? Math.round(9 * detail) : 3, ring = (x) => {
    const W = wide(x) + (s.flare ?? .05) * s.axles.reduce((n, a) => n + Math.exp(-(((x - a) / 1.35) ** 2)), 0), lo = sill(x), B = belt(x), T = Math.max(top(x), B + .015), rise = T - B, cab = smooth(.12, 1, rise), out = [];
    for (const [t, k] of face) out.push([W - k, lerp(lo, B, t)]);
    const base = W - lerp(.2, s.inset ?? .27, cab), n = lerp(2.3, s.square ?? 3.3, cab), lean = (s.lean ?? .22) * cab;
    out.push([base, B + .035 * cab + rise * .02]);
    for (let i = 1; i <= up; i++) { const a = i / up * Math.PI / 2, y = Math.sin(a) ** (2 / n), z = i === up ? 0 : Math.cos(a) ** (2 / n); out.push([base * z * (1 - lean * y), B + rise * (.02 + .98 * y)]); }
    const f = smooth(front - 1.75, front, x), r = smooth(rear + 1.5, rear, x);
    return out.map(([z, y]) => { const e = Math.min(1, z / W) ** (s.round ?? 2.6); return [x + f * (nose(y) - (s.bow?.[0] ?? .8) * e) + r * (tail(y) + (s.bow?.[1] ?? .5) * e), y, z]; });
  };
  const rings = [...xs].sort((a, b) => a - b).map(ring), rows = rings[0].length;
  // Between the cowl and the deck a row decides whether glass comes from the side or the top view, so the pillars get clean edges.
  const rail = face.length + Math.max(1, Math.round(up * .44)), housed = (x) => top(x) - belt(x) > .16;
  const put = (q, j) => {
    const m = [0, 1, 2].map((i) => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4), a = [0, 1, 2].map((i) => q[2][i] - q[0][i]), b = [0, 1, 2].map((i) => q[3][i] - q[1][i]);
    let v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...v); if (l < 1e-7) return; v = v.map((c) => c / l);
    if (v[0] * m[0] * .12 + v[1] * (m[1] - 1.9) + v[2] * m[2] < 0 && Math.abs(v[0]) < .75) { q = q.slice().reverse(); v = v.map((c) => -c); } else if (Math.abs(v[0]) >= .75 && v[0] * m[0] < 0) { q = q.slice().reverse(); v = v.map((c) => -c); }
    const view = v[0] > .62 && m[0] > 0 ? 'front' : v[0] < -.62 && m[0] < 0 ? 'rear' : j >= face.length && housed(m[0]) ? (j < rail ? 'side' : 'top') : Math.abs(v[2]) > (m[0] > s.pillar ? .6 : .4) ? 'side' : 'top', w = q.map((c) => sheet(view, c));
    shell.quad(...q, w); shell.quad(...q.map(([x, y, z]) => [x, y, -z]).reverse(), q.map(([x, y, z]) => sheet(view, [x, y, -z])).reverse());
  };
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < rows; j++) put([rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]], j);
  // close the nose and tail: rows of points straight across between the two sides of the last ring
  const across = detail ? Math.round(7 * detail) : 2;
  for (const [r, bend, bow, sign] of [[rings.at(-1), nose, s.bow?.[0] ?? .8, 1], [rings[0], tail, s.bow?.[1] ?? .5, -1]]) {
    const at = (j, k) => { const [x, y, z] = r[j], t = 1 - k / across, W = r[Math.min(6, face.length - 1)][2] || 1, e = (q) => Math.min(1, q / W) ** (s.round ?? 2.6); return k === 0 ? [x, y, z] : [x + sign * bow * (e(z) - e(z * t)), y, z * t]; };
    for (let j = 0; j + 1 < rows; j++) for (let k = 0; k < across; k++) put([at(j, k), at(j, k + 1), at(j + 1, k + 1), at(j + 1, k)], -1);
  }
  return { top, belt, wide, ring };
}

/** A wheel in the plane z = 0 with its outer face toward +z: a tire with rounded sidewalls and a grooved, siped tread, a rim with its lip,
 *  spokes, the brake rotor behind them, lug nuts and a center cap. */
export function wheel(shell, { radius: R, width: w, rim, spokes, style = 'twin', color }) {
  const T = Math.PI * 2, n = 40, h = w / 2, ring = (r, z, m = n) => Array.from({ length: m }, (_, i) => [Math.cos(i / m * T) * r, Math.sin(i / m * T) * r, z]), lathe = (prof, uv, m = n) => shell.tube(prof.map(([r, z]) => ring(r, z, m)), uv, { caps: false });
  // sidewalls, rolling over the shoulders
  lathe([[rim + .03, -h * .8], [rim + .1, -h * .97], [(rim + R) / 2, -h * 1.03], [R - .09, -h * 1.0], [R - .035, -h * .9], [R - .008, -h * .74]], color.tire);
  lathe([[R - .008, h * .74], [R - .035, h * .9], [R - .09, h], [(rim + R) / 2, h * 1.03], [rim + .1, h * .97], [rim + .09, h * .9], [rim + .05, h * .88]], color.tire);
  // the tread: three grooves round it, and blocks cut across between them
  const blocks = 48, across = [-.74, -.5, -.44, -.2, -.14, .14, .2, .44, .5, .74], dip = [0, 0, .035, .035, 0, 0, .035, .035, 0, 0];
  const tread = (i, j) => { const a = i / blocks * T, sipe = i % 2 ? .012 : 0, r = R - dip[j] - (j > 0 && j < across.length - 1 && !dip[j] ? sipe : 0); return [Math.cos(a) * r, Math.sin(a) * r, across[j] * h]; };
  for (let i = 0; i < blocks; i++) for (let j = 0; j + 1 < across.length; j++) { const t = color.tire; shell.quad(tread(i, j), tread(i + 1, j), tread(i + 1, j + 1), tread(i, j + 1), [t, t, t, t]); }
  // the rim: a polished lip, its barrel, and a dark well inside
  lathe([[rim + .05, h * .88], [rim + .03, h * .98], [rim - .02, h * 1.0], [rim - .08, h * .98], [rim - .12, h * .86]], color.lip ?? color.face);
  lathe([[rim - .12, h * .86], [rim - .13, h * .45], [rim - .14, -h * .2], [rim - .15, -h * .7]], color.rim);
  lathe([[rim - .11, -h * .3], [.05, -h * .3]], color.dark, 24);
  // the brake rotor behind the spokes, with its dark hat
  lathe([[rim * .8, -h * .05], [rim * .8, h * .1], [rim * .42, h * .1], [rim * .4, h * .22], [.16, h * .22]], color.rotor ?? color.disc, 32);
  const face = h * .84, hub = h * .66, spoke = (a, b, r0, r1, w0, w1, z0, z1, deep) => { // from angle a at the hub to angle b at the rim
    const P = (r, t, o, z) => [Math.cos(t) * r - Math.sin(t) * o, Math.sin(t) * r + Math.cos(t) * o, z], q = [color.face, color.face, color.face, color.face], d = [color.rim, color.rim, color.rim, color.rim], A = P(r0, a, -w0, z0), B = P(r1, b, -w1, z1), C = P(r1, b, w1, z1), D = P(r0, a, w0, z0), low = ([x, y, z]) => [x, y, z - deep];
    shell.quad(A, B, C, D, q); shell.quad(low(A), low(B), B, A, d); shell.quad(D, C, low(C), low(D), d); shell.quad(low(B), low(C), C, B, d);
  };
  if (style === 'steel') { lathe([[rim - .07, h * .5], [rim * .8, h * .34], [rim * .55, h * .5], [.3, h * .62], [.22, h * .5], [.0, h * .5]], color.rim); return; }
  for (let i = 0; i < spokes; i++) {
    const a = i / spokes * T + Math.PI / 2;
    if (style === 'twin') for (const o of [-1, 1]) spoke(a + o * .18, a + o * .3, .12, rim - .05, .06, .075, hub, face, .2);
    else spoke(a, a, .12, rim - .05, .11, .09, hub, face, .22);
  }
  // the hub, five lug nuts and a center cap
  lathe([[.22, hub - .14], [.22, hub + .01], [.2, hub + .03], [.13, hub + .035]], color.face, 24);
  for (let i = 0; i < 5; i++) { const a = i / 5 * T, c = [Math.cos(a) * .165, Math.sin(a) * .165], nut = (r, z) => Array.from({ length: 6 }, (_, k) => [c[0] + Math.cos(k / 6 * T) * r, c[1] + Math.sin(k / 6 * T) * r, z]); shell.tube([nut(.028, hub + .02), nut(.028, hub + .07), nut(.018, hub + .085)], color.rim, { caps: true }); }
  lathe([[.11, hub + .035], [.105, hub + .06], [.07, hub + .075], [.0, hub + .078]], color.dark, 20);
}
export { THREE, clamp };
