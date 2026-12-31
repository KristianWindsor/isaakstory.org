// Low-level helpers: seeded randomness, plan geometry and a mesh builder that
// packs every building of a survey into one draw call.
// Town coordinates: x = feet east, z = feet south, y = feet up.
import * as THREE from 'three';

/** Texture layers, in the order of textures/walls.webp. */
export const LAYER = {
  clapboard: 0, weathered: 1, batten: 2, pressed: 3, corrugated: 4, brick: 5, stone: 6, concrete: 7,
  shingle: 8, tin: 9, composition: 10, plank: 11, stucco: 12, stack: 13, paint: 14, window: 15,
};
export const TILE = 8; // each wall texture covers 8 x 8 feet

/** Small deterministic random generator, so a building looks the same on every visit. */
export function seeded(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
export const shade = (c, k) => [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)];

/** Signed area on the map; positive when the corners run clockwise as drawn (north up). */
export function area(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
export const clockwise = (poly) => (area(poly) < 0 ? poly.slice().reverse() : poly);
export function centroid(poly) {
  let x = 0, z = 0, a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], k = p[0] * q[1] - q[0] * p[1];
    a += k; x += (p[0] + q[0]) * k; z += (p[1] + q[1]) * k;
  }
  return Math.abs(a) < 1e-6 ? poly[0].slice() : [x / (3 * a), z / (3 * a)];
}
export function bounds(poly) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of poly) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
  return b;
}
export function inside(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
export function distanceToEdge(poly, x, z, closed = true) {
  let d = Infinity;
  for (let i = 0; i < poly.length - (closed ? 0 : 1); i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length], vx = bx - ax, vz = bz - az;
    const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1), 0, 1);
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}

/** Direction of the longest wall, folded into -45..45 degrees: 0 on the town grid, about -15.65 beside the railway. */
export function gridAngle(poly) {
  let best = 0, t = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l > best) { best = l; t = Math.atan2(q[1] - p[1], q[0] - p[0]); }
  }
  const q = Math.PI / 2;
  return ((((t + q / 2) % q) + q) % q) - q / 2;
}

/** A building's own axes: plan rotated so its walls run along u and v. */
export class Frame {
  constructor(angle = 0, x = 0, z = 0) { this.c = Math.cos(angle); this.s = Math.sin(angle); this.x = x; this.z = z; this.angle = angle; }
  to(x, z) { x -= this.x; z -= this.z; return [x * this.c + z * this.s, -x * this.s + z * this.c]; }
  from(u, v) { return [u * this.c - v * this.s + this.x, u * this.s + v * this.c + this.z]; }
  poly(p) { return p.map(([x, z]) => this.to(x, z)); }
  rect([u0, v0, u1, v1]) { return [this.from(u0, v0), this.from(u1, v0), this.from(u1, v1), this.from(u0, v1)]; }
}

/** Cover an L, T or cross shaped plan with a few overlapping rectangles, each of which gets its own roof. */
export function rectangles(local) {
  const uniq = (v) => { v.sort((a, b) => a - b); return v.filter((x, i) => !i || x - v[i - 1] > 0.6); };
  const us = uniq(local.map((p) => p[0])), vs = uniq(local.map((p) => p[1]));
  const nu = us.length - 1, nv = vs.length - 1;
  if (nu < 1 || nv < 1) return [bounds(local)];
  const cell = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) cell.push(inside(local, (us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2) ? 1 : 0);
  const size = (i, j) => (us[i + 1] - us[i]) * (vs[j + 1] - vs[j]);
  const open = cell.slice(), out = [];
  let left = 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (cell[j * nu + i]) left += size(i, j);
  const total = left;
  while (left > total * 0.015 && out.length < 6) {
    let best = null;
    for (let j0 = 0; j0 < nv; j0++) for (let i0 = 0; i0 < nu; i0++) for (let j1 = j0; j1 < nv; j1++) for (let i1 = i0; i1 < nu; i1++) {
      let full = true, gain = 0, all = 0;
      for (let j = j0; j <= j1 && full; j++) for (let i = i0; i <= i1; i++) {
        if (!cell[j * nu + i]) { full = false; break; }
        const a = size(i, j); all += a; if (open[j * nu + i]) gain += a;
      }
      if (full && gain > 0 && (!best || gain + all * 0.05 > best.score)) best = { score: gain + all * 0.05, i0, j0, i1, j1 };
    }
    if (!best) break;
    for (let j = best.j0; j <= best.j1; j++) for (let i = best.i0; i <= best.i1; i++) if (open[j * nu + i]) { left -= size(i, j); open[j * nu + i] = 0; }
    out.push([us[best.i0], vs[best.j0], us[best.i1 + 1], vs[best.j1 + 1]]);
  }
  return out.length ? out : [bounds(local)];
}

/** Collects triangles. Colours are given as 0..1 sRGB; `ao` darkens ambient light where walls meet the ground. */
export class Mesher {
  constructor(capacity = 60000) {
    this.n = 0; this.m = 0; this.id = 0;
    this.pos = new Float32Array(capacity * 3); this.nor = new Int8Array(capacity * 4);
    this.uv = new Float32Array(capacity * 2); this.col = new Uint8Array(capacity * 4); this.meta = new Uint16Array(capacity * 2);
    this.idx = new Uint32Array(capacity * 2);
  }
  grow() {
    const up = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; };
    this.pos = up(this.pos); this.nor = up(this.nor); this.uv = up(this.uv); this.col = up(this.col); this.meta = up(this.meta);
  }
  v(x, y, z, nx, ny, nz, u, v, layer, c, ao = 1) {
    if ((this.n + 1) * 3 > this.pos.length) this.grow();
    const n = this.n++;
    this.pos[n * 3] = x; this.pos[n * 3 + 1] = y; this.pos[n * 3 + 2] = z;
    this.nor[n * 4] = nx * 127; this.nor[n * 4 + 1] = ny * 127; this.nor[n * 4 + 2] = nz * 127;
    this.uv[n * 2] = u; this.uv[n * 2 + 1] = v;
    this.col[n * 4] = c[0] * 255; this.col[n * 4 + 1] = c[1] * 255; this.col[n * 4 + 2] = c[2] * 255; this.col[n * 4 + 3] = clamp(ao, 0, 1) * 255;
    this.meta[n * 2] = layer; this.meta[n * 2 + 1] = this.id;
    return n;
  }
  t(a, b, c) {
    if (this.m + 3 > this.idx.length) { const b2 = new Uint32Array(this.idx.length * 2); b2.set(this.idx); this.idx = b2; }
    this.idx[this.m++] = a; this.idx[this.m++] = b; this.idx[this.m++] = c;
  }
  /** Flat polygon with corners anticlockwise seen from the front. uv: per-corner [u, v] in feet. */
  face(pts, uvs, layer, c, ao = 1) {
    const [a, b, d] = pts;
    let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]);
    let ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
    let nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-6) { // The first three corners lie on a line, so go by all of them.
      for (let i = 2; i < pts.length; i++) {
        const [px, py, pz] = pts[i - 1], [qx, qy, qz] = pts[i];
        nx += (py - a[1]) * (qz - a[2]) - (pz - a[2]) * (qy - a[1]); ny += (pz - a[2]) * (qx - a[0]) - (px - a[0]) * (qz - a[2]); nz += (px - a[0]) * (qy - a[1]) - (py - a[1]) * (qx - a[0]);
      }
      l = Math.hypot(nx, ny, nz) || 1;
    }
    nx /= l; ny /= l; nz /= l;
    const first = this.n;
    for (let i = 0; i < pts.length; i++) this.v(pts[i][0], pts[i][1], pts[i][2], nx, ny, nz, uvs[i][0] / TILE, uvs[i][1] / TILE, layer, c, Array.isArray(ao) ? ao[i] : ao);
    for (let i = 2; i < pts.length; i++) this.t(first, first + i - 1, first + i);
  }
  /** Box on the plan rectangle `rect` (four corners, any order round) from y0 to y1. */
  prism(poly, y0, y1, layer, c, { top = true, bottom = false, topLayer = layer, topColor = c, ao0 = 1, ao1 = 1 } = {}) {
    const p = clockwise(poly); let run = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.face([[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]], [[run + l, y0], [run, y0], [run, y1], [run + l, y1]], layer, c, [ao0, ao0, ao1, ao1]);
      run += l;
    }
    if (top) this.face(p.map(([x, z]) => [x, y1, z]).reverse(), p.map(([x, z]) => [x, z]).reverse(), topLayer, topColor, ao1);
    if (bottom) this.face(p.map(([x, z]) => [x, y0, z]), p.map(([x, z]) => [x, z]), layer, shade(c, 0.6), 0.5);
  }
  /** Beam between two points with a square section. */
  beam(a, b, w, layer, c, h = w) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
    let s = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [d[2], 0, -d[0]]; const sl = Math.hypot(...s); s = s.map((q) => (q / sl) * w / 2);
    const u = [(d[1] * s[2] - d[2] * s[1]), (d[2] * s[0] - d[0] * s[2]), (d[0] * s[1] - d[1] * s[0])].map((q) => (q / (w / 2)) * h / 2);
    const P = (e, i, j) => [e[0] + s[0] * i + u[0] * j, e[1] + s[1] * i + u[1] * j, e[2] + s[2] * i + u[2] * j];
    const side = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
    for (let k = 0; k < 4; k++) {
      const [i0, j0] = side[k], [i1, j1] = side[(k + 1) % 4];
      this.face([P(a, i0, j0), P(a, i1, j1), P(b, i1, j1), P(b, i0, j0)], [[0, 0], [0, w], [l, w], [l, 0]], layer, c);
    }
    this.face([P(b, 1, -1), P(b, 1, 1), P(b, -1, 1), P(b, -1, -1)], [[0, 0], [w, 0], [w, w], [0, w]], layer, c);
    this.face([P(a, -1, -1), P(a, -1, 1), P(a, 1, 1), P(a, 1, -1)], [[0, 0], [w, 0], [w, w], [0, w]], layer, c);
  }
  /** Tapered round body, e.g. chimneys, tanks, turned posts. */
  cylinder(x, z, y0, y1, r0, r1, sides, layer, c, { cap = true, ao0 = 1, turns = 1 } = {}) {
    const first = this.n, slope = (r0 - r1) / (y1 - y0 || 1), k = Math.hypot(1, slope), around = 2 * Math.PI * Math.max(r0, r1);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), u = ((i / sides) * around * turns) / TILE;
      this.v(x + ca * r0, y0, z + sa * r0, ca / k, slope / k, sa / k, u, y0 / TILE, layer, c, ao0);
      this.v(x + ca * r1, y1, z + sa * r1, ca / k, slope / k, sa / k, u, y1 / TILE, layer, c, 1);
    }
    for (let i = 0; i < sides; i++) { const q = first + i * 2; this.t(q, q + 1, q + 2); this.t(q + 2, q + 1, q + 3); }
    if (cap && r1 > 0.02) {
      const pts = []; for (let i = sides - 1; i >= 0; i--) { const a = (i / sides) * Math.PI * 2; pts.push([x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1]); }
      this.face(pts, pts.map((p) => [p[0] - x, p[2] - z]), layer, c);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setAttribute('meta', new THREE.BufferAttribute(this.meta.slice(0, n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.m), 1));
    return g;
  }
}

/** Marks off what is drawn into a batch, so that one thing can be knocked out of it later. */
export class Cuts {
  constructor(m) { this.m = m; this.things = []; this.ranges = []; this.skip(); }
  /** Whatever was drawn since the last cut stays where it is. */
  skip() { this.start = this.m.n; this.firstIndex = this.m.m; }
  /** Whatever was drawn since the last cut is this part of something. */
  piece(part) {
    const { m, start, firstIndex } = this;
    this.ranges.push(part.range = { start, count: m.n - start, firstIndex, indices: m.m - firstIndex });
    this.skip();
    return part;
  }
  /** Whatever was drawn since the last cut is this thing. */
  take(thing) { this.things.push(this.piece(thing)); return thing; }
  /** Name the finished mesh of the batch. */
  on(mesh) { for (const r of this.ranges) r.mesh = mesh; return this.things; }
}

/** One outside wall. s runs left to right as seen from outside; `at` turns (s, height, projection) into a point. */
export class Wall {
  constructor(p, q) { // corners in clockwise order on the map
    this.p = p; this.q = q; this.len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6;
    this.r = [(p[0] - q[0]) / this.len, (p[1] - q[1]) / this.len];
    this.n = [(q[1] - p[1]) / this.len, (p[0] - q[0]) / this.len];
  }
  at(s, y, off = 0) { return [this.q[0] + this.r[0] * s + this.n[0] * off, y, this.q[1] + this.r[1] * s + this.n[1] * off]; }
  plan(s, off = 0) { return [this.q[0] + this.r[0] * s + this.n[0] * off, this.q[1] + this.r[1] * s + this.n[1] * off]; }
  quad(m, s0, s1, y0, y1, off, layer, c, ao = 1, uv = null) {
    m.face([this.at(s0, y0, off), this.at(s1, y0, off), this.at(s1, y1, off), this.at(s0, y1, off)], uv || [[s0, y0], [s1, y0], [s1, y1], [s0, y1]], layer, c, ao);
  }
  /** A board or box standing `d` feet proud of the wall. */
  block(m, s0, s1, y0, y1, d, layer, c, from = 0, { under = true, ao = 1 } = {}) {
    this.quad(m, s0, s1, y0, y1, from + d, layer, c, ao);
    const A = (s, y) => this.at(s, y, from), B = (s, y) => this.at(s, y, from + d);
    m.face([A(s0, y0), B(s0, y0), B(s0, y1), A(s0, y1)], [[0, y0], [d, y0], [d, y1], [0, y1]], layer, c, ao);
    m.face([B(s1, y0), A(s1, y0), A(s1, y1), B(s1, y1)], [[0, y0], [d, y0], [d, y1], [0, y1]], layer, c, ao);
    m.face([B(s0, y1), B(s1, y1), A(s1, y1), A(s0, y1)], [[s0, 0], [s1, 0], [s1, d], [s0, d]], layer, c, ao);
    if (under) m.face([A(s0, y0), A(s1, y0), B(s1, y0), B(s0, y0)], [[s0, 0], [s1, 0], [s1, d], [s0, d]], layer, shade(c, 0.7), ao * 0.7);
  }
}
export function walls(poly) { const p = clockwise(poly); return p.map((a, i) => new Wall(a, p[(i + 1) % p.length])); }
