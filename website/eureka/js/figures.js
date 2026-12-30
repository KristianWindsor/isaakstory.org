// Horses, oxen, wagons, sleds, autos, townspeople and rolling stock. These are period types, not portraits of
// particular ones: nothing here is on the fire maps. Every model faces +x and stands on y = 0; units are feet.
import { LAYER as L, Mesher, rgb, shade, seeded } from './kit.js';
import { FORD } from './motion.js';

/** Tinted by each instance's own colour (see materials.js); anything darker than 1 in `ao` keeps its colour. */
const OWN = 1, KEEP = 0.985, P = L.paint;
const HIDE = [1, 1, 1], LEATHER = rgb(0x3a2a20), MANE = rgb(0x231c18), HOOF = rgb(0x2a2420), WOOD = rgb(0x8d7a62), IRONWORK = rgb(0x38352f), SKIN = rgb(0xc9977a);

/** Smooth body through elliptical rings: [x, y, z, half-width, half-depth]. */
export function loft(m, rings, sides, layer, c, ao = OWN, { across = null, tag = null } = {}) {
  if (m.fill) m.fill(); if (m.coarse) sides = Math.max(5, Math.round(sides * m.coarse)); const first = m.n, P3 = rings.map((r) => r.slice(0, 3));
  rings.forEach((r, i) => {
    const a = P3[Math.max(0, i - 1)], b = P3[Math.min(rings.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1; t[0] /= l; t[1] /= l; t[2] /= l;
    let s = across || [0, 0, 1]; const d = s[0] * t[0] + s[1] * t[1] + s[2] * t[2]; s = [s[0] - t[0] * d, s[1] - t[1] * d, s[2] - t[2] * d]; const sl = Math.hypot(...s) || 1; s = s.map((q) => q / sl);
    const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    for (let k = 0; k <= sides; k++) {
      const an = (k / sides) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an), w = r[3], h = r[4] ?? r[3]; let nx = (s[0] * ca) / Math.max(w, 0.02) + (u[0] * sa) / Math.max(h, 0.02), ny = (s[1] * ca) / Math.max(w, 0.02) + (u[1] * sa) / Math.max(h, 0.02), nz = (s[2] * ca) / Math.max(w, 0.02) + (u[2] * sa) / Math.max(h, 0.02); const nl = Math.hypot(nx, ny, nz) || 1;
      m.v(r[0] + s[0] * ca * w + u[0] * sa * h, r[1] + s[1] * ca * w + u[1] * sa * h, r[2] + s[2] * ca * w + u[2] * sa * h, nx / nl, ny / nl, nz / nl, (k / sides) * 0.6, (i / rings.length) * 0.6, layer, c, ao); if (tag) m.gait.push(...tag); else if (m.gait) m.gait.push(0, 0, 0);
    }
  });
  const q = sides + 1; for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const a = first + i * q + k, b = a + q; m.t(a, b, a + 1); m.t(b, b + 1, a + 1); }
  for (const [i, dir] of [[0, 1], [rings.length - 1, 0]]) { const o = first + i * q; for (let k = 1; k + 1 < sides; k++) dir ? m.t(o, o + k, o + k + 1) : m.t(o, o + k + 1, o + k); }
}
/** A mesher that also records how each vertex swings when the figure walks. */
export class Figure extends Mesher {
  constructor() { super(6000); this.gait = []; this.moves = []; }
  /** Everything since vertex `from` turns about a pivot: a `wheel`, or the `neck`, `tail` or `head` of a horse or person. */
  turns(what, from, x, y, z) { this.moves.push({ code: { wheel: 2, neck: 3, tail: 4, head: 5 }[what], from, to: this.n, pivot: [x, y, z] }); }
  /** The `gait` of every vertex, as materials.js wants it. */
  gaits() {
    const a = new Float32Array(this.n * 4);
    this.fill();
    for (let i = 0; i < this.n; i++) { for (let k = 0; k < 3; k++) a[i * 4 + k] = this.gait[i * 3 + k]; a[i * 4 + 3] = 1; }
    for (const { code, from, to, pivot } of this.moves) for (let i = from; i < to; i++) a.set([...pivot, code], i * 4);
    return a;
  }
  /** Note where a horse or a person begins, if anyone wants to know. A crash parts them from their wagon there. */
  begin(what, u, v) { if (this.pieces) { this.fill(); this.pieces.push({ what, u, v, start: this.n, firstIndex: this.m }); } }
  v(...a) { const n = super.v(...a); return n; }
  fill() { while (this.gait.length < this.n * 3) this.gait.push(0, 0, 0); }
}
const box = (m, x0, x1, y0, y1, z0, z1, layer, c, ao = KEEP, o = {}) => { m.prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1, layer, c, { bottom: true, ao0: ao, ao1: ao, ...o }); m.fill(); };
/** Fix the colour of everything drawn since vertex `from`, so an instance's own colour leaves it alone. */
const fixed = (m, from) => { for (let i = from; i < m.n; i++) if (m.col[i * 4 + 3] === 255) m.col[i * 4 + 3] = 251; m.fill(); };
const bar = (m, a, b, w, c, h = w, layer = P) => { const n = m.n; m.beam(a, b, w, layer, c, h); fixed(m, n); };

const HORSE = {
  body: [[-2.6, 4.25, 0.12, 0.16], [-2.48, 4.2, 0.55, 0.62], [-2, 4.1, 0.86, 1], [-1.1, 3.95, 0.88, 1.02], [0, 3.86, 0.92, 1.08], [0.9, 3.95, 0.84, 1.14], [1.45, 4.1, 0.68, 1.1], [1.9, 4.18, 0.45, 0.8], [2.05, 4.2, 0.15, 0.35]],
  neck: [[1.25, 4.5, 0.52, 1], [1.85, 5.15, 0.36, 0.74], [2.35, 5.85, 0.27, 0.52], [2.72, 6.4, 0.2, 0.36], [2.8, 6.55, 0.1, 0.2]],
  head: [[2.5, 6.62, 0.1, 0.12], [2.65, 6.52, 0.24, 0.32], [2.95, 6.22, 0.3, 0.42], [3.35, 5.75, 0.2, 0.29], [3.68, 5.36, 0.18, 0.21], [3.8, 5.2, 0.08, 0.1]],
  fore: [[1.3, 3.5, 0.27, 0.36], [1.36, 2.6, 0.19, 0.22], [1.42, 1.8, 0.15, 0.17], [1.42, 1, 0.09, 0.11], [1.42, 0.45, 0.13, 0.13], [1.55, 0.02, 0.19, 0.22]], hind: [[-1.85, 3.6, 0.34, 0.56], [-1.72, 2.7, 0.24, 0.32], [-2.1, 1.95, 0.14, 0.2], [-2, 1, 0.1, 0.13], [-1.95, 0.42, 0.13, 0.14], [-1.8, 0.02, 0.19, 0.22]],
  tail: [[-2.5, 4.75, 0.1, 0.1], [-2.85, 4.2, 0.17, 0.17], [-2.95, 3.2, 0.2, 0.18], [-2.88, 2, 0.05, 0.05]],
};
const OX = {
  body: [[-2.9, 4, 0.12, 0.2], [-2.75, 3.9, 0.7, 0.75], [-2.1, 3.7, 1, 1.12], [-1, 3.45, 1.08, 1.2], [0.2, 3.4, 1.08, 1.25], [1.2, 3.65, 0.94, 1.3], [1.8, 3.85, 0.72, 1.12], [2.2, 3.9, 0.35, 0.6]],
  neck: [[1.6, 4, 0.6, 0.95], [2.3, 4.25, 0.46, 0.75], [2.85, 4.4, 0.36, 0.5]], head: [[2.7, 4.75, 0.2, 0.2], [2.9, 4.6, 0.38, 0.38], [3.3, 4.15, 0.32, 0.36], [3.8, 3.6, 0.24, 0.24], [3.95, 3.45, 0.14, 0.12]],
  fore: [[1.4, 2.9, 0.32, 0.4], [1.4, 1.9, 0.2, 0.22], [1.4, 1.1, 0.13, 0.15], [1.42, 0.45, 0.14, 0.15], [1.5, 0.02, 0.21, 0.24]], hind: [[-2.1, 3.1, 0.38, 0.6], [-2.05, 2.1, 0.24, 0.3], [-2.3, 1.5, 0.15, 0.2], [-2.2, 0.6, 0.13, 0.15], [-2.1, 0.02, 0.21, 0.24]], tail: [[-2.85, 4.5, 0.06, 0.06], [-3.02, 3.6, 0.06, 0.06], [-3, 2, 0.14, 0.14], [-3, 1.6, 0.04, 0.04]],
};
export function animal(m, ox, x, z, { yoke = false, phase = 0, saddle = false } = {}) {
  if (!ox && m.unhitched?.has(z)) return;
  m.begin(ox ? 'ox' : 'horse', x, z);
  const parts = m.parts = {};
  const K = ox ? OX : HORSE, at = (r, dz = 0) => r.map(([a, b, w, h]) => [a + x, b, z + dz, w, h]); loft(m, at(K.body), 10, P, HIDE);
  parts.neck = m.n;
  loft(m, at(K.neck), 8, P, HIDE); loft(m, at(K.head), 8, P, HIDE);
  const pivot = ox ? [x + 1.7, 4, z] : [x + 1.45, 4.6, z];
  m.turns?.('neck', parts.neck, ...pivot);
  parts.tail = m.n;
  loft(m, at(K.tail), 5, P, ox ? HIDE : MANE, ox ? OWN : KEEP);
  m.turns?.('tail', parts.tail, x + K.tail[0][0], K.tail[0][1], z);
  parts.legs = [];
  [[K.fore, 0.42, 0], [K.fore, -0.42, 1], [K.hind, 0.44, 1], [K.hind, -0.44, 0]].forEach(([r, dz, ph]) => { parts.legs.push(m.n); const low = r.length - 2; loft(m, at(r.slice(0, low + 1), dz), 6, P, HIDE, OWN, { tag: [1, 3.4, ph + phase] }); loft(m, at(r.slice(low), dz), 6, P, HOOF, KEEP, { tag: [1, 3.4, ph + phase] }); });
  parts.ears = m.n;
  if (ox) { for (const s of [-1, 1]) loft(m, [[x + 2.8, 4.85, z + s * 0.3, 0.09], [x + 2.85, 5, z + s * 0.75, 0.075], [x + 3.05, 5.35, z + s * 0.95, 0.03]], 5, P, rgb(0xd8ccb0), KEEP, { across: [1, 0, 0] }); m.turns?.('neck', parts.ears, ...pivot); return; }
  for (const s of [-1, 1]) loft(m, [[x + 2.62, 6.7, z + s * 0.14, 0.07, 0.09], [x + 2.6, 7.02, z + s * 0.17, 0.015, 0.02]], 4, P, HIDE, OWN, { across: [0, 0, 1] });
  loft(m, [[x + 1.35, 5.5, z, 0.05, 0.12], [x + 1.75, 5.95, z, 0.06, 0.18], [x + 2.3, 6.5, z, 0.06, 0.16], [x + 2.62, 6.82, z, 0.04, 0.05]], 4, P, MANE, KEEP);
  // Bridle, eyes and browband
  for (const side of [-1, 1]) {
    const cheek = z + side * .29;
    loft(m, [[x + 2.98, 6.24, cheek, .08], [x + 3.05, 6.25, cheek, .06]], 6, P, MANE, KEEP);
    bar(m, [x + 2.59, 6.68, cheek], [x + 3.57, 5.23, z + side * .22], .055, LEATHER);
  }
  bar(m, [x + 3.67, 5.61, z - .22], [x + 3.67, 5.61, z + .22], .075, LEATHER);
  m.turns?.('neck', parts.ears, ...pivot);
  parts.back = m.n;
  if (saddle) {
    loft(m, [[x - 1.26, 4.85, z, .82, .3], [x - .92, 4.95, z, .94, .36],
      [x + .1, 4.85, z, .9, .31], [x + .68, 5.04, z, .78, .36]], 10, P, LEATHER, KEEP);
    for (const side of [-1, 1]) {
      bar(m, [x - .4, 4.95, z + side * .74], [x + .06, 3.15, z + side * 1.1], .12, LEATHER);
      bar(m, [x - .2, 3.15, z + side * 1.1], [x + .35, 3.15, z + side * 1.1], .09, IRONWORK);
    }
    return;
  }
  // harness: collar, back strap, traces
  loft(m, [[x + 1.28, 4.42, z, 0.62, 1.14], [x + 1.42, 4.5, z, 0.8, 1.22], [x + 1.56, 4.58, z, 0.62, 1.1]], 10, P, LEATHER, KEEP);
  for (const s of [-1, 1]) { bar(m, [x + 1.4, 4.15, z + s * 0.92], [x - 2.7, 3.5, z + s * 0.95], 0.09, LEATHER, 0.13); bar(m, [x + 0.1, 4.96, z + s * 0.12], [x + 0.1, 3.6, z + s * 0.97], 0.1, LEATHER, 0.05); } bar(m, [x + 1.3, 5.2, z], [x - 2.4, 4.95, z], 0.12, LEATHER, 0.05);
}

/** A spoked wheel standing in the x-y plane, centred on the origin. */
export function wheel(m, r, z, { spokes = 12, wide = 0.2, tyre = IRONWORK, wood = WOOD, rubber = false, x = 0, y = r } = {}) {
  const n = 20, ring = (q, o) => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * q, y + Math.sin((i / n) * Math.PI * 2) * q, z + o]), uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
  // An iron tire is a band round the wooden rim. A rubber one shows its side as well.
  for (const [outer, inner, side, w] of rubber ? [[1, 1 - 0.19 / r, tyre, wide], [1 - 0.19 / r, 1 - 0.27 / r, wood, wide * 0.8]] : [[1, 1 - 0.22 / r, wood, wide]]) {
    const ro = ring(r * outer, w / 2), ri = ring(r * inner, w / 2), so = ring(r * outer, -w / 2), si = ring(r * inner, -w / 2);
    for (let i = 0; i < n; i++) { m.face([ro[i], ro[i + 1], ri[i + 1], ri[i]], uv, P, side, KEEP); m.face([si[i], si[i + 1], so[i + 1], so[i]], uv, P, side, KEEP); if (outer === 1) m.face([so[i], so[i + 1], ro[i + 1], ro[i]], uv, P, tyre, KEEP); m.face([ri[i], ri[i + 1], si[i + 1], si[i]], uv, P, shade(side, 0.7), KEEP); }
  }
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = 0.055; for (const f of [1, -1]) m.face([[x + c * 0.2 + s * w, y + s * 0.2 - c * w, z + 0.05 * f], [x + c * (r - 0.2) + s * w, y + s * (r - 0.2) - c * w, z + 0.03 * f], [x + c * (r - 0.2) - s * w, y + s * (r - 0.2) + c * w, z + 0.03 * f], [x + c * 0.2 - s * w, y + s * 0.2 + c * w, z + 0.05 * f]][f > 0 ? 'slice' : 'reverse'](), uv, P, wood, KEEP); }
  m.fill(); loft(m, [[x, y, z - 0.24, 0.17, 0.17], [x, y, z + 0.24, 0.17, 0.17]], 8, P, shade(wood, 0.8), KEEP, { across: [1, 0, 0] });
}

/** Someone in everyday clothes of the time. coat is tinted per person. */
export function person(m, x, y, z, { woman = false, child = false, seated = false, riding = false, alarmed = false, focusing = false, turn = 0, hat = 0, tint = OWN, phase = 0 } = {}) {
  m.begin('person', x, z);
  const k = child ? 0.68 : woman ? 0.94 : 1, first = m.n, c = tint === KEEP ? rgb(0x4d4740) : HIDE, dk = rgb(0x2f2b28), R = (r) => r.map(([a, b, d, w, h]) => [a * k, b * k, d * k, w * k, (h ?? w) * k]);
  if (riding) {
    for (const s of [-1, 1]) {
      loft(m, [[0, .25, s * .3, .31], [.28, .02, s * .83, .26], [.74, -.62, s * 1.06, .22],
        [.42, -1.1, s * 1.13, .18], [.33, -1.87, s * 1.1, .14]], 8, P, dk, KEEP);
      loft(m, [[.19, -1.85, s * 1.1, .18], [.43, -1.89, s * 1.1, .18],
        [.88, -1.88, s * 1.1, .12]], 7, P, LEATHER, KEEP);
    }
  } else if (seated) { for (const s of [-1, 1]) { loft(m, R([[0, 0.25, s * 0.3, 0.28], [1.4, 0.35, s * 0.32, 0.24], [1.5, 0.3, s * 0.32, 0.2], [1.55, -1.3, s * 0.32, 0.17]]), 6, P, dk, KEEP); } }
  else if (woman) loft(m, R([[0, 0.02, 0, 1.02, 0.98], [0, 0.5, 0, 0.95, 0.9], [0, 1.7, 0, 0.7, 0.64], [0, 2.9, 0, 0.5, 0.42], [0, 3.45, 0, 0.42, 0.32]]), 12, P, rgb(0x4a4048), KEEP);
  else for (const s of [-1, 1]) { loft(m, R([[0, 2.9, s * 0.27, 0.27, 0.3], [0, 1.6, s * 0.28, 0.21, 0.23], [0, 0.3, s * 0.3, 0.17, 0.19]]), 7, P, dk, KEEP, { tag: [0.8, 2.9 * k, (s > 0 ? 1 : 0) + phase] }); loft(m, R([[-0.12, 0.3, s * 0.3, 0.16, 0.14], [0.05, 0.12, s * 0.3, 0.17, 0.14], [0.45, 0.06, s * 0.32, 0.15, 0.1], [0.55, 0.05, s * 0.32, 0.05, 0.05]]), 6, P, HOOF, KEEP, { tag: [0.8, 2.9 * k, (s > 0 ? 1 : 0) + phase] }); }
  const b = seated ? -2.75 : 0, coat = woman ? [[0, 3.1, 0, 0.62, 0.5], [0, 3.5, 0, 0.47, 0.36], [0, 4.1, 0, 0.6, 0.45], [0, 4.6, 0, 0.66, 0.4], [0, 4.86, 0, 0.36, 0.28], [0, 4.95, 0, 0.15, 0.16]] : [[0, 2.45, 0, 0.6, 0.44], [0, 3.2, 0, 0.55, 0.4], [0, 4, 0, 0.66, 0.44], [0, 4.6, 0, 0.7, 0.38], [0, 4.86, 0, 0.42, 0.28], [0, 4.98, 0, 0.17, 0.17]];
  loft(m, R(coat.map((r) => [r[0], r[1] + b, r[2], r[3], r[4]])), 10, P, c, tint);
  if (focusing) {
    for (const s of [-1, 1]) {
      loft(m, [[0, 4.57, s * .59, .2], [.19, 3.87, s * .92, .19],
        [.91, 4.56, s * .81, .145]], 8, P, c, tint);
      loft(m, [[.91, 4.56, s * .81, .14], [1.1, 4.78, s * .63, .11]], 7, P, SKIN, KEEP);
    }
  } else if (alarmed) {
    for (const s of [-1, 1]) {
      const tag = [.52, 6.35, s > 0 ? 0 : 1];
      loft(m, R([[0, 4.58, s * .56, .19], [.2, 5.12, s * 1.18, .17],
        [.02, 5.98, s * 1.41, .12]]), 7, P, c, tint, { tag });
      loft(m, R([[.02, 5.98, s * 1.41, .14], [.04, 6.26, s * 1.45, .1]]), 6, P, SKIN, KEEP, { tag });
    }
  } else for (const s of [-1, 1]) { const f = riding ? 1.15 : seated ? 1.28 : 0.12, tag = seated ? null : [0.45, 4.6 * k, (s > 0 ? 0 : 1) + phase]; loft(m, R([[0, 4.62 + b, s * 0.68, 0.17, 0.19], [seated ? 0.15 : -0.05, 3.75 + b, s * 0.82, 0.15, 0.17], [f, (seated ? 3.69 : 2.95) + b, s * (seated ? 0.46 : 0.78), 0.11, 0.12]]), 6, P, c, tint, { tag }); loft(m, R([[f, (seated ? 3.69 : 2.95) + b, s * (seated ? 0.46 : 0.78), 0.1], [f + (seated ? .2 : .06), (seated ? 3.66 : 2.65) + b, s * (seated ? 0.5 : 0.78), 0.05]]), 5, P, SKIN, KEEP, { tag }); }
  const top = m.n;
  loft(m, R([[0, 4.92 + b, 0, 0.16], [0.02, 5.1 + b, 0, 0.17], [0.05, 5.2 + b, 0, 0.26, 0.29], [0.05, 5.45 + b, 0, 0.31, 0.35], [0.02, 5.68 + b, 0, 0.27, 0.31], [0, 5.8 + b, 0, 0.1, 0.12]]), 9, P, SKIN, KEEP);
  if (woman) loft(m, R([[-0.08, 5 + b, 0, 0.3, 0.32], [-0.1, 5.3 + b, 0, 0.37, 0.36], [-0.06, 5.62 + b, 0, 0.34, 0.36], [-0.04, 5.86 + b, 0, 0.13, 0.15]]), 9, P, hat ? rgb(0x5c4a3c) : rgb(0x39363a), KEEP);
  else { const h = hat ? rgb(0x2b2725) : rgb(0x6b5a46); loft(m, R([[0, 5.6 + b, 0, hat ? 0.52 : 0.62, hat ? 0.58 : 0.68], [0, 5.64 + b, 0, hat ? 0.52 : 0.62, hat ? 0.58 : 0.68], [0, 5.66 + b, 0, 0.33, 0.37], [0, 6.05 + b, 0, 0.3, 0.33], [0, 6.12 + b, 0, 0.16, 0.18]]), 10, P, h, KEEP); }
  if (!alarmed && !focusing) m.turns?.('head', top, x, y, z);
  // place and turn
  const ct = Math.cos(turn), st = Math.sin(turn); for (let i = first; i < m.n; i++) { const q = i * 3, n = i * 4, px = m.pos[q], pz = m.pos[q + 2], nx = m.nor[n], nz = m.nor[n + 2]; m.pos[q] = x + px * ct + pz * st; m.pos[q + 1] += y; m.pos[q + 2] = z - px * st + pz * ct; m.nor[n] = nx * ct + nz * st; m.nor[n + 2] = -nx * st + nz * ct; }
  m.fill();
}

function sack(m, x, y, z, long, turn, tone, cloth = 0xcbb58c) { const c = Math.cos(turn) * long, s = Math.sin(turn) * long; loft(m, [[x - c, y, z - s, 0.18, 0.12], [x - c * 0.85, y, z - s * 0.85, 0.5, 0.34], [x, y, z, 0.58, 0.4], [x + c * 0.85, y, z + s * 0.85, 0.5, 0.34], [x + c, y, z + s, 0.18, 0.12]], 7, L.stucco, shade(rgb(cloth), tone), KEEP, { across: [-Math.sin(turn), 0, Math.cos(turn)] }); }

/** Farm wagon with a double box; sacks of grain or empty. `sled` puts the box on bobs for the snow, `low` leaves off the upper box and `idle` rests the pole on the ground. */
export function wagon(m, { load = 'sacks', sled = false, seed = 'a', low = false, idle = false, green = rgb(0x4b5e46), red = rgb(0x8a3a2a), cloth } = {}) {
  const rnd = seeded('wagon' + seed), y = sled ? 1.9 : 3.15, h = low ? 1.2 : 2.3;
  for (const s of [-1, 1]) { m.prism([[-5.2, s * 1.75 - 0.07], [5.2, s * 1.75 - 0.07], [5.2, s * 1.75 + 0.07], [-5.2, s * 1.75 + 0.07]], y, y + h, P, green, { bottom: true }); for (const x of [-4.9, -1.7, 1.7, 4.9]) bar(m, [x, y - 0.1, s * 1.87], [x, y + h + 0.05, s * 1.87], 0.2, shade(green, 0.8)); }
  for (const x of [-5.2, 5.2]) m.prism([[x - 0.07, -1.8], [x + 0.07, -1.8], [x + 0.07, 1.8], [x - 0.07, 1.8]], y, y + h, P, green, { bottom: true }); m.prism([[-5.2, -1.75], [5.2, -1.75], [5.2, 1.75], [-5.2, 1.75]], y - 0.15, y + 0.08, L.plank, WOOD, { bottom: true });
  if (sled) for (const x of [-3, 3]) { for (const s of [-1, 1]) { bar(m, [x - 2.4, 0.2, s * 1.85], [x + 1.7, 0.2, s * 1.85], 0.26, WOOD, 0.36); bar(m, [x + 1.7, 0.2, s * 1.85], [x + 2.5, 0.95, s * 1.85], 0.26, WOOD, 0.3); bar(m, [x, 0.3, s * 1.85], [x, 1.7, s * 1.85], 0.4, WOOD, 0.4); } bar(m, [x, 1.5, -2.1], [x, 1.5, 2.1], 0.5, WOOD, 0.5); }
  else { for (const x of [-3.4, 3.3]) { bar(m, [x, x < 0 ? 2.2 : 1.95, -2.3], [x, x < 0 ? 2.2 : 1.95, 2.3], 0.34, red, 0.34); bar(m, [x, 2.75, -1.9], [x, 2.75, 1.9], 0.5, red, 0.5); } bar(m, [-3.6, 2.35, 0], [3.5, 2.35, 0], 0.32, red, 0.36); }
  const hitch = sled ? 1.4 : 2.1; if (idle) bar(m, [3.4, hitch, 0], [12.6, 0.25, 0], 0.26, red, 0.3); else { bar(m, [3.4, hitch, 0], [13.2, 3.1, 0], 0.26, red, 0.3); bar(m, [5.6, hitch + 0.2, -1.9], [5.6, hitch + 0.2, 1.9], 0.24, WOOD, 0.3); bar(m, [13, 3.15, -1.6], [13, 3.15, 1.6], 0.2, WOOD, 0.24); }
  const heaped = low && load === 'sacks'; // no seat: the men sit or stand on the grain
  if (!heaped) { bar(m, [3.2, y + h + 0.45, -1.7], [3.2, y + h + 0.45, 1.7], 1.2, WOOD, 0.14); for (const s of [-1.5, 1.5]) bar(m, [3.2, y + h, s], [3.2, y + h + 0.45, s], 0.7, IRONWORK, 0.12); }
  if (heaped) m.prism([[-5, -1.65], [5, -1.65], [5, 1.65], [-5, 1.65]], y + 0.1, y + 0.8, L.stucco, shade(rgb(cloth), 0.7));
  if (load === 'sacks') for (let l = 0; l < 4; l++) for (let i = 0; i < (l < 3 ? 4 : 3); i++) for (const s of l < 3 ? [-0.88, 0, 0.88] : [-0.5, 0.5]) { if (l > 1 && rnd() < 0.12) continue; if (heaped && (!l || l > 2 || (l === 2 && Math.abs(s) > 0.5 && rnd() < 0.4))) continue; sack(m, -4 + i * 2 + (l === 3 ? 0.9 : 0) + rnd.range(-0.12, 0.12), y + 0.5 + l * 0.68, s + rnd.range(-0.08, 0.08), 0.98, rnd.range(-0.14, 0.14), rnd.range(0.85, 1.1), cloth); }
  if (load === 'loose') { loft(m, [[-5, y + h - 0.7, 0, 1.2, 0.5], [-3.6, y + h - 0.5, 0, 1.66, 0.8], [0, y + h - 0.45, 0, 1.68, 0.95], [2, y + h - 0.5, 0, 1.6, 0.7], [2.5, y + h - 0.7, 0, 1.1, 0.3]], 10, L.stucco, rgb(0xc9a254), KEEP); }
}
function buggy(m) {
  const b = rgb(0x26211f), y = 2.7; m.prism([[-2.6, -1.15], [2.2, -1.15], [2.2, 1.15], [-2.6, 1.15]], y, y + 0.75, P, b, { bottom: true }); m.fill(); bar(m, [2.1, y + 0.7, 0], [2.5, y + 1.9, 0], 2.2, b, 0.1);
  loft(m, [[-1.5, y + 1.5, -1.15, 0.7, 0.35], [-1.5, y + 1.5, 1.15, 0.7, 0.35]], 6, P, rgb(0x43302a), KEEP, { across: [1, 0, 0] }); bar(m, [-1.95, y + 1.4, 0], [-2.2, y + 3, 0], 2.3, rgb(0x43302a), 0.3);
  const top = [[-2.7, y + 2.2], [-2.75, y + 4.3], [-2.2, y + 5], [0.4, y + 5.15], [0.9, y + 4.9]]; for (let i = 0; i + 1 < top.length; i++) { const [a, p] = top[i], [c, q] = top[i + 1], f = [[a, p, 1.35], [a, p, -1.35], [c, q, -1.35], [c, q, 1.35]], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; m.face(f, uv, P, b, KEEP); m.face(f.slice().reverse(), uv, P, shade(b, 0.8), KEEP); } for (const s of [-1.33, 1.33]) { bar(m, [-1.6, y + 1.2, s], [-2.6, y + 4.3, s], 0.07, IRONWORK); bar(m, [-1.4, y + 1.2, s], [0.6, y + 5, s], 0.07, IRONWORK); }
  bar(m, [-2.6, 2.1, 0], [2.4, 2, 0], 0.2, b); for (const s of [-1.1, 1.1]) bar(m, [2.3, 2.2, s], [9, 3.3, s], 0.14, rgb(0x5c3a28), 0.16);
}
/** Open touring car of the 1910s. */
function auto(m) {
  const b = rgb(0x1e1d1e), glossy = P;
  loft(m, [[-4.7, 2.7, 0, 1.6, 0.5], [-4.6, 2.75, 0, 1.95, 0.85], [-3, 2.8, 0, 2.05, 0.98], [0, 2.8, 0, 2.05, 0.95], [1.6, 2.8, 0, 1.9, 0.92], [2.4, 2.85, 0, 1.35, 0.9]], 14, glossy, b, KEEP); // tub
  loft(m, [[2.3, 2.85, 0, 1.15, 0.92], [3.6, 2.85, 0, 1, 0.86], [4.95, 2.8, 0, 0.95, 0.84]], 12, glossy, b, KEEP); box(m, 4.9, 5.1, 1.9, 3.75, -0.98, 0.98, P, rgb(0x3a3734)); box(m, 5.1, 5.13, 2.05, 3.55, -0.84, 0.84, P, rgb(0x55504a));
  box(m, -4.4, 2.2, 3.5, 3.62, -1.55, 1.55, P, rgb(0x2a2422)); for (const x of [-3.6, -0.4]) { loft(m, [[x, 3.75, -1.6, 0.8, 0.35], [x, 3.75, 1.6, 0.8, 0.35]], 7, P, rgb(0x342b28), KEEP, { across: [1, 0, 0] }); box(m, x - 1, x - .7, 3.64, 4.83, -1.65, 1.65, P, rgb(0x342b28)); }
  for (const s of [-1, 1]) { // fenders, running board, lamps
    const f = [[-5.6, 2.1], [-5, 2.95], [-4, 3.2], [-3, 2.9], [-2.4, 1.5], [2, 1.5], [2.9, 2.7], [3.8, 3.15], [4.8, 3], [5.6, 2.3]]; for (let i = 0; i + 1 < f.length; i++) bar(m, [f[i][0], f[i][1], s * 2.35], [f[i + 1][0], f[i + 1][1], s * 2.35], 0.95, b, 0.08);
    loft(m, [[4.75, 3.2, s * 1.35, 0.2, 0.2], [5.05, 3.2, s * 1.35, 0.42, 0.42], [5.35, 3.2, s * 1.35, 0.42, 0.42]], 10, P, rgb(0x5d564b), KEEP, { across: [0, 0, 1] }); loft(m, [[5.35, 3.2, s * 1.35, 0.37, 0.37], [5.37, 3.2, s * 1.35, 0.37, 0.37]], 10, P, rgb(0xd9d4c4), KEEP, { across: [0, 0, 1] });
    bar(m, [2.05, 3.7, s * 1.75], [1.9, 5.7, s * 1.75], 0.09, IRONWORK); for (const [a, c] of [[-4.6, -4.9], [-1.8, -2.2]]) bar(m, [a, 3.7, s * 1.9], [c, 6.25, s * 1.85], 0.09, IRONWORK); bar(m, [2.05, 5.3, s * 1.75], [1.1, 6.35, s * 1.8], 0.08, IRONWORK);
  }
  for (const h of [3.75, 4.7, 5.68]) bar(m, [2.05 - (h - 3.7) * 0.075, h, -1.75], [2.05 - (h - 3.7) * 0.075, h, 1.75], 0.09, IRONWORK); // windscreen frame
  { const r = [[-5, 6.05], [-4.6, 6.35], [-2, 6.55], [0.6, 6.5], [1.3, 6.3]], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (let i = 0; i + 1 < r.length; i++) { const [a, p] = r[i], [c, q] = r[i + 1], f = [[a, p, 1.95], [c, q, 1.95], [c, q, -1.95], [a, p, -1.95]]; m.face(f, uv, P, rgb(0x2c2a28), KEEP); m.face(f.map(([u, v, w]) => [u, v - 0.06, w]).reverse(), uv, P, rgb(0x4a443c), KEEP); for (const s of [-1.95, 1.95]) { const g = [[a, p - 0.35, s], [c, q - 0.35, s], [c, q, s], [a, p, s]]; m.face(g, uv, P, rgb(0x2c2a28), KEEP); m.face(g.slice().reverse(), uv, P, rgb(0x2c2a28), KEEP); } } }
  // Rear axle, differential, canvas back with a narrow window and a spare.
  for (const axle of [-4.15, 4.15]) bar(m, [axle, 1.25, -2.34], [axle, 1.25, 2.34], .19, IRONWORK);
  loft(m, [[-4.15, 1.25, -.52, .13], [-4.15, 1.25, -.22, .4], [-4.15, 1.25, .22, .4],
    [-4.15, 1.25, .52, .13]], 10, P, IRONWORK, KEEP, { across: [1, 0, 0] });
  box(m, -4.92, -4.68, 3.14, 4.87, -1.86, 1.86, P, rgb(0x302e2c));
  box(m, -4.92, -4.68, 5.62, 6.07, -1.86, 1.86, P, rgb(0x302e2c));
  for (const s of [-1, 1]) {
    box(m, -4.92, -4.68, 4.87, 5.62, s * 1.5 - .36, s * 1.5 + .36, P, rgb(0x302e2c));
    loft(m, [[-5.46, 2.63, s * 1.69, .17], [-5.14, 2.63, s * 1.69, .22]],
      10, P, rgb(0xb88a45), KEEP);
    loft(m, [[-5.49, 2.63, s * 1.69, .14], [-5.46, 2.63, s * 1.69, .14]],
      10, P, rgb(0x970e08), KEEP);
  }
  bar(m, [-5.57, 1.32, -2.32], [-5.57, 1.32, 2.32], .13, rgb(0x79746a), .19);
  const first = m.n;
  wheel(m, 1.25, 0, { y: 0, wide: .34, tyre: rgb(0xb9b2a4), wood: rgb(0x493b2d) });
  for (let i = first; i < m.n; i++) {
    const j = i * 3, k = i * 4, x = m.pos[j], nx = m.nor[k];
    m.pos[j] = -5.18 - m.pos[j + 2];
    m.pos[j + 1] += 3.17;
    m.pos[j + 2] = x;
    m.nor[k] = -m.nor[k + 2];
    m.nor[k + 2] = nx;
  }
  // Wooden dash and brass instrument bezels behind the windscreen.
  box(m, 1.74, 2.08, 3.44, 4.1, -1.75, 1.75, L.plank, WOOD);
  for (const [z, r] of [[-.15, .26], [.51, .17], [.98, .13]]) {
    loft(m, [[1.71, 3.82, z, r], [1.75, 3.82, z, r]], 14, P, rgb(0xbc9352), KEEP);
    loft(m, [[1.69, 3.82, z, r * .82], [1.71, 3.82, z, r * .82]], 14, P, MANE, KEEP);
    bar(m, [1.68, 3.82, z], [1.68, 3.82 + r * .55, z - r * .5], .022, HIDE);
  }
  bar(m, [1.12, 4.12, -.87], [1.65, 3.44, -.87], .13, IRONWORK);
  bar(m, [-3.6, 1.3, 0], [4, 1.3, 0], 0.4, IRONWORK, 0.3);
}

const RAIL_RED = rgb(0x7a3f30), RAIL_IRON = rgb(0x2a2827);
function truck(m, x, r = 1.4) { for (const a of [-2.6, 2.6]) { for (const s of [-1, 1]) { loft(m, [[x + a, r, s * 2.35 - 0.2, r, r], [x + a, r, s * 2.35 + 0.2, r, r]], 16, P, RAIL_IRON, KEEP, { across: [1, 0, 0] }); } bar(m, [x + a, r, -2.4], [x + a, r, 2.4], 0.4, RAIL_IRON); } for (const s of [-1, 1]) { bar(m, [x - 3.4, r + 0.6, s * 3.05], [x + 3.4, r + 0.6, s * 3.05], 0.3, RAIL_IRON, 0.35); bar(m, [x - 2.6, r - 0.5, s * 3.05], [x + 2.6, r - 0.5, s * 3.05], 0.25, RAIL_IRON, 0.25); bar(m, [x, r - 0.5, s * 3.05], [x, r + 0.6, s * 3.05], 1.3, RAIL_IRON, 0.4); } bar(m, [x, r + 0.8, -3], [x, r + 0.8, 3], 1.1, RAIL_IRON, 0.5); }
/** Wooden 34-foot boxcar. */
function boxcar(m) {
  const y = 3.9, h = 7, c = HIDE; m.prism([[-17, -4.4], [17, -4.4], [17, 4.4], [-17, 4.4]], y, y + h, L.batten, c, { bottom: true, top: false }); m.fill(); const uv = [[0, 0], [34, 0], [34, 5], [0, 5]];
  for (const s of [1, -1]) { const f = [[-17.4, y + h - 0.05, s * 4.75], [17.4, y + h - 0.05, s * 4.75], [17.4, y + h + 1.2, 0], [-17.4, y + h + 1.2, 0]]; m.face(s > 0 ? f : f.slice().reverse(), s > 0 ? uv : uv.slice().reverse(), L.tin, [0.5, 0.36, 0.3], KEEP); } for (const x of [17, -17]) { const f = [[x, y + h, 4.4], [x, y + h, -4.4], [x, y + h + 1.15, 0]]; m.face(x > 0 ? f : [f[1], f[0], f[2]], [[0, 0], [8.8, 0], [4.4, 1]], L.batten, c, OWN); } m.fill();
  box(m, -17.2, 17.2, y + h + 1.2, y + h + 1.38, -0.8, 0.8, L.plank, WOOD);
  for (const s of [-1, 1]) { box(m, -2.9, 2.9, y + 0.15, y + h - 0.3, s > 0 ? 4.42 : -4.6, s > 0 ? 4.6 : -4.42, L.batten, shade(RAIL_RED, 0.92)); bar(m, [-6.2, y + h - 0.25, s * 4.6], [3.4, y + h - 0.25, s * 4.6], 0.2, RAIL_IRON, 0.22); for (let i = 0; i < 5; i++) bar(m, [15.4, y + 0.6 + i * 1.4, s * 4.5], [16.8, y + 0.6 + i * 1.4, s * 4.5], 0.12, RAIL_IRON); }
  box(m, -17.2, 17.2, y - 0.75, y, -3.6, 3.6, P, shade(RAIL_RED, 0.55)); for (const s of [-1, 1]) bar(m, [-13, y - 1.35, s * 2.2], [13, y - 1.35, s * 2.2], 0.12, RAIL_IRON); truck(m, -12); truck(m, 12); for (const x of [-18.2, 18.2]) box(m, x - 1.1, x + 1.1, y - 0.75, y - 0.1, -0.4, 0.4, P, RAIL_IRON); bar(m, [-16.4, y + 1, 4.9], [-16.4, y + h + 2.2, 4.9], 0.12, RAIL_IRON); loft(m, [[-16.4, y + h + 2.2, 4.9, 0.7, 0.7], [-16.4, y + h + 2.3, 4.9, 0.7, 0.7]], 10, P, RAIL_IRON, KEEP, { across: [1, 0, 0] });
}
/** Wooden day coach, varnished dark as in the station photograph on p. 257 of the jubilee book. */
function coach(m) {
  const y = 4, c = rgb(0x5e3b28), low = shade(c, 0.9); m.prism([[-23, -4.6], [23, -4.6], [23, 4.6], [-23, 4.6]], y, y + 7.4, L.batten, c, { bottom: true, top: false }); fixed(m, 0);
  loft(m, [[-26, y + 7.3, 0, 5, 0.85], [26, y + 7.3, 0, 5, 0.85]], 16, P, rgb(0x4a4642), KEEP); box(m, -22, 22, y + 7.9, y + 9.2, -1.9, 1.9, P, low); loft(m, [[-23.5, y + 9.2, 0, 2.3, 0.45], [23.5, y + 9.2, 0, 2.3, 0.45]], 12, P, rgb(0x4a4642), KEEP);
  for (const s of [-1, 1]) { const z = s * 4.63; for (let i = 0; i < 15; i++) { const x = -20.6 + i * 2.94, q = [[x - 0.85, y + 3, z], [x + 0.85, y + 3, z], [x + 0.85, y + 5.7, z], [x - 0.85, y + 5.7, z]]; const n = m.n; m.face(s > 0 ? q : [q[1], q[0], q[3], q[2]], [[0.6, 4.4], [3.4, 4.4], [3.4, 7.6], [0.6, 7.6]], L.window, [1, 1, 1], KEEP); fixed(m, n); } bar(m, [-23, y + 2.75, z], [23, y + 2.75, z], 0.12, low, 0.2); bar(m, [-23, y + 6.4, z], [23, y + 6.4, z], 0.12, low, 0.2); }
  for (const x of [-24.8, 24.8]) { box(m, x - 1.7, x + 1.7, y - 0.4, y, -4.2, 4.2, L.plank, WOOD); for (const s of [-1, 1]) { bar(m, [x + Math.sign(x) * 1.6, y, s * 4], [x + Math.sign(x) * 1.6, y + 3.2, s * 4], 0.12, RAIL_IRON); bar(m, [x + Math.sign(x) * 1.6, y + 3.1, s * 4], [x + Math.sign(x) * 1.6, y + 3.1, s * 1.3], 0.12, RAIL_IRON); box(m, x - 0.9, x + 0.9, 1.6, 1.8, s > 0 ? 3.4 : -4.4, s > 0 ? 4.4 : -3.4, L.plank, WOOD); } }
  box(m, -23, 23, y - 0.8, y, -3.4, 3.4, P, rgb(0x3a2f28)); truck(m, -17.5, 1.5); truck(m, 17.5, 1.5);
}
/** Eight-wheeled "American" passenger or mixed-train locomotive with its tender. */
function engine(m) {
  const k = rgb(0x22211f), jack = rgb(0x33383a), brass = rgb(0xa98a4e), r = 2.7, red = rgb(0x6e2f22), hub = (x, rad, z) => { loft(m, [[x, rad, z - 0.22, rad, rad], [x, rad, z + 0.22, rad, rad]], 22, P, k, KEEP, { across: [1, 0, 0] }); loft(m, [[x, rad, z - 0.26, rad * 0.82, rad * 0.82], [x, rad, z + 0.26, rad * 0.82, rad * 0.82]], 18, P, red, KEEP, { across: [1, 0, 0] }); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; bar(m, [x + Math.cos(a) * 0.3, rad + Math.sin(a) * 0.3, z + Math.sign(z) * 0.27], [x + Math.cos(a) * rad * 0.8, rad + Math.sin(a) * rad * 0.8, z + Math.sign(z) * 0.27], 0.16, shade(red, 1.25), 0.06); } };
  for (const s of [-1, 1]) { hub(-4.6, r, s * 2.36); hub(3.4, r, s * 2.36); hub(10.6, 1.25, s * 2.36); hub(16, 1.25, s * 2.36); box(m, 11.3, 14.8, 1.6, 3.6, s > 0 ? 2.5 : -4.1, s > 0 ? 4.1 : -2.5, P, k); bar(m, [11.3, 2.5, s * 3.3], [3.4, 2.2, s * 3.1], 0.2, jack); bar(m, [3.4, 2.1, s * 3.05], [-4.6, 2.1, s * 3.05], 0.28, jack, 0.4); box(m, -9, 9, 5.4, 5.6, s > 0 ? 2.6 : -4.2, s > 0 ? 4.2 : -2.6, P, k); }
  bar(m, [-9, 3.2, 0], [17.2, 3.2, 0], 4.2, k, 0.7);
  loft(m, [[-7.5, 7.1, 0, 2.55, 2.55], [-2, 7.1, 0, 2.5, 2.5], [0, 7, 0, 2.2, 2.2], [13, 7, 0, 2.15, 2.15]], 20, P, jack, KEEP); loft(m, [[13, 7, 0, 2.3, 2.3], [16.6, 7, 0, 2.3, 2.3], [16.7, 7, 0, 2.2, 2.2], [16.9, 7, 0, 1.2, 1.2]], 20, P, k, KEEP); for (const x of [0.4, 4.6, 8.8, 12.9]) loft(m, [[x, 7, 0, 2.24, 2.24], [x + 0.25, 7, 0, 2.24, 2.24]], 20, P, brass, KEEP);
  const up = (x, rings, c) => loft(m, rings.map(([y, q]) => [x, y, 0, q, q]), 14, P, c, KEEP, { across: [0, 0, 1] }); up(15, [[9.1, 0.95], [9.6, 0.75], [13.2, 0.85], [13.4, 1.05], [13.7, 1.05]], k); up(9.4, [[9, 1.1], [10.3, 1.05], [10.7, 0.6], [10.8, 0.1]], jack); up(2.4, [[9, 1.25], [10.7, 1.2], [11.2, 0.7], [11.35, 0.1]], jack); up(5.6, [[9.1, 0.5], [9.9, 0.55], [10.2, 0.1]], brass);
  for (const s of [-1, 1]) bar(m, [-4, 9, s * 2.4], [15, 8.4, s * 2.4], 0.1, brass);
  // cab
  for (const s of [-1, 1]) { box(m, -13, -7.6, 5.4, 8.2, s > 0 ? 4 : -4.2, s > 0 ? 4.2 : -4, P, red); for (const x of [-13, -10.3, -7.7]) bar(m, [x, 8.2, s * 4.1], [x, 11.4, s * 4.1], 0.3, red); bar(m, [-13, 11.3, s * 4.1], [-7.6, 11.3, s * 4.1], 0.2, red, 0.5); } box(m, -7.8, -7.6, 5.4, 11.4, -4.1, -2.6, P, red); box(m, -7.8, -7.6, 5.4, 11.4, 2.6, 4.1, P, red); box(m, -7.8, -7.6, 9.6, 11.4, -2.6, 2.6, P, red); loft(m, [[-14.4, 11.3, 0, 4.7, 0.95], [-7, 11.3, 0, 4.7, 0.95]], 16, P, k, KEEP); box(m, -13, -7.6, 5.2, 5.4, -4.1, 4.1, L.plank, WOOD);
  box(m, 16.2, 17.8, 9.4, 11.2, -0.9, 0.9, P, k); loft(m, [[17.8, 10.3, 0, 0.72, 0.72], [17.86, 10.3, 0, 0.72, 0.72]], 12, P, rgb(0xe6dcc0), KEEP); box(m, 16.8, 17.6, 2.6, 4, -4.3, 4.3, P, red); for (let i = -6; i <= 6; i++) bar(m, [17.6, 3.4, i * 0.6], [21.2 - Math.abs(i) * 0.42, 0.7, i * 0.34], 0.16, red, 0.24);
  // tender
  truck(m, -19.5, 1.35); truck(m, -28.5, 1.35); box(m, -33, -14.5, 3.3, 4, -4, 4, P, k); for (const s of [-1, 1]) box(m, -32.6, -15.2, 4, 8.2, s > 0 ? 3.5 : -3.9, s > 0 ? 3.9 : -3.5, P, jack); box(m, -32.8, -32.4, 4, 8.2, -3.9, 3.9, P, jack); box(m, -32.6, -27, 4, 7.9, -3.6, 3.6, P, jack); loft(m, [[-27, 6.6, 0, 3.4, 0.6], [-24, 7.1, 0, 3.4, 1.5], [-19, 6.7, 0, 3.4, 1.3], [-15.5, 5.4, 0, 3.3, 0.5]], 9, L.composition, rgb(0x3a3836), KEEP); bar(m, [-13.6, 3.6, 0], [-14.6, 3.6, 0], 0.6, k);
}

const TEAM = 9.4;
const pair = [[TEAM, 1.55], [TEAM, -1.55]];
/** Ready-made rigs. `wheels` lists the wheels that turn when the rig moves: [x, radius]. */
const MARKET = { load: 'sacks', low: true, green: rgb(0x5c5848), red: rgb(0x77503f), cloth: 0xddd4bd };
export const RIGS = {
  saddle: { horses: [[0, 0]], build(m) { animal(m, false, 0, 0, { saddle: true }); }, wheels: [], long: 7 },
  grain: { horses: pair, build(m) { wagon(m, { load: 'sacks', seed: 'a' }); fixed(m, 0); animal(m, false, TEAM, 1.55); animal(m, false, TEAM, -1.55, { phase: 0.4 }); person(m, 3, 6.3, 0.6, { seated: true, tint: KEEP }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  // The low, heaped wagons of the wheat market photograph, and wagons left there without a team.
  load: { horses: pair, build(m) { wagon(m, { ...MARKET, seed: 'l' }); fixed(m, 0); animal(m, false, TEAM, 1.55); animal(m, false, TEAM, -1.55, { phase: 0.4 }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  driven: { horses: pair, build(m) { wagon(m, { ...MARKET, seed: 'd' }); fixed(m, 0); animal(m, false, TEAM, 1.55); animal(m, false, TEAM, -1.55, { phase: 0.4 }); person(m, 2.1, 5.65, 0.2, { seated: true, hat: 1, tint: KEEP }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  bare: { horses: pair, build(m) { wagon(m, { ...MARKET, load: 'none' }); fixed(m, 0); animal(m, false, TEAM, 1.55); animal(m, false, TEAM, -1.55, { phase: 0.3 }); person(m, 3, 5.2, -0.5, { seated: true, hat: 1, tint: KEEP }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  // The same without its driver, for people who are placed on it one by one.
  team: { horses: pair, build(m) { wagon(m, { ...MARKET, load: 'none' }); fixed(m, 0); animal(m, false, TEAM, 1.55); animal(m, false, TEAM, -1.55, { phase: 0.3 }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  oxen: { build(m) { wagon(m, { ...MARKET, seed: 'o' }); fixed(m, 0); animal(m, true, TEAM - 0.4, 1.6); animal(m, true, TEAM - 0.4, -1.6, { phase: 0.5 }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  idle: { build(m) { wagon(m, { load: 'none', low: true, idle: true, green: MARKET.green }); fixed(m, 0); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 11 },
  heaped: { build(m) { wagon(m, { load: 'sacks', seed: 'k' }); fixed(m, 0); animal(m, true, TEAM - 0.4, 1.6); animal(m, true, TEAM - 0.4, -1.6, { phase: 0.5 }); person(m, 9, 0, 4.4, { hat: 0, tint: KEEP, turn: -0.4 }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  empty: { horses: pair, build(m) { wagon(m, { load: 'none' }); fixed(m, 0); animal(m, false, TEAM, 1.55); animal(m, false, TEAM, -1.55, { phase: 0.3 }); person(m, 3, 6.3, -0.5, { seated: true, hat: 1, tint: KEEP }); }, wheels: [[3.3, 1.9], [-3.4, 2.2]], track: 2.45, long: 20 },
  sled: { horses: pair, build(m) { wagon(m, { load: 'none', sled: true }); fixed(m, 0); animal(m, false, TEAM, 1.55); animal(m, false, TEAM, -1.55, { phase: 0.4 }); person(m, 3, 5.35, 0.5, { seated: true, hat: 1, tint: KEEP }); person(m, 3, 5.35, -0.6, { seated: true, woman: true, tint: KEEP }); }, wheels: [], track: 2.45, long: 20 },
  buggy: { horses: [[6.4, 0]], build(m) { buggy(m); fixed(m, 0); animal(m, false, 6.4, 0); }, wheels: [[2.3, 1.85], [-2.3, 2.05]], track: 2.2, long: 13 },
  auto: { build(m) { auto(m); fixed(m, 0); }, wheels: [[4.15, 1.25], [-4.15, 1.25]], track: 2.34, long: 11, rubber: true, car: FORD },
  boxcar: { build(m) { boxcar(m); }, wheels: [], long: 34 }, coach: { build(m) { coach(m); }, wheels: [], long: 52 }, engine: { build(m) { engine(m); }, wheels: [], long: 54 },
  man: { build(m) { person(m, 0, 0, 0, { hat: 1 }); }, wheels: [], long: 1 }, farmer: { build(m) { person(m, 0, 0, 0, { hat: 0 }); }, wheels: [], long: 1 }, woman: { build(m) { person(m, 0, 0, 0, { woman: true }); }, wheels: [], long: 1 }, child: { build(m) { person(m, 0, 0, 0, { child: true, hat: 0 }); }, wheels: [], long: 1 },
};
export function figure(name, still = true, unhitched, pieces) {
  const m = new Figure(), r = RIGS[name]; m.unhitched = unhitched; m.pieces = pieces;
  // The wheels come first: everything before the first horse or person is the wagon.
  if (still) for (const [x, q] of r.wheels) for (const s of [-1, 1]) { const from = m.n; wheel(m, q, s * r.track, r.rubber ? { x, spokes: 12, wide: 0.34, tyre: rgb(0xb9b2a4), wood: rgb(0x2b2a29) } : { x }); m.turns('wheel', from, x, q, s * r.track); }
  r.build(m); m.fill(); return m;
}
export function wheelFigure(rubber) { const m = new Figure(); wheel(m, 1, 0, rubber ? { spokes: 12, rubber: true, wide: 0.27, tyre: rgb(0xb9b2a4), wood: rgb(0x2b2a29), y: 0 } : { wide: 0.1, y: 0 }); m.fill(); return m; }
