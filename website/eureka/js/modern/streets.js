// Paved streets: how far any point is from the edge of the pavement, how high the surface lies there, and where curbs stand.
import { bounds, clamp, clockwise, distanceToEdge, lerp, smooth } from '../kit.js';
import { SOUTH } from '../cemetery-plan.js';
import { Terrain } from '../ground.js';

/** Part of the plan covered by the ground pictures in textures/2026. Feet east and south, and feet to the pixel. */
export const FRAME = { x: -3603, z: -2995, w: 6900, d: 5600, px: 2 };
/** The even part of the ground mesh. Beyond it the cells widen toward the horizon. */
export const FIELD = { x0: -3900, x1: 4500, z0: -3200, z1: SOUTH + 50 };
const CURB = .42, GUTTER = 1.6, CROWN = .34, CORNER = 17.6, REACH = 24, FAR = 4095, K = 64;
const APRON = 5; // depth of the ramp behind a cut curb

const length = (line) => line.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);
/** The point `s` feet along a line and `off` feet to its right. */
export function along(line, s, off = 0) {
  for (let i = 1; ; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az) || 1;
    if (s <= l || i === line.length - 1) {
      const u = (bx - ax) / l, v = (bz - az) / l;
      return [ax + u * s - v * off, az + v * s + u * off, u, v];
    }
    s -= l;
  }
}

/** A lot that stands above the sidewalk: its level through three points [east, south, feet], and the width of the bank along each side. */
function raised({ poly, level: [[x0, z0, y0], [x1, z1, y1], [x2, z2, y2]], bank }) {
  const p = clockwise(poly), turned = p[0] !== poly[0], [ux, uz, uy, vx, vz, vy] = [x1 - x0, z1 - z0, y1 - y0, x2 - x0, z2 - z0, y2 - y0], k = ux * vz - uz * vx, a = (uy * vz - uz * vy) / k, b = (ux * vy - uy * vx) / k;
  const width = (i) => (Array.isArray(bank) ? bank[turned ? (2 * p.length - 2 - i) % p.length : i] : bank);
  const sides = p.map(([x, z], i) => { const [X, Z] = p[(i + 1) % p.length], l = Math.hypot(X - x, Z - z); return [x, z, (Z - z) / l, (x - X) / l, width(i)]; });
  const wide = Math.max(...sides.map((s) => s[4])), [bx0, bz0, bx1, bz1] = bounds(p);
  return { sides, level: [a, b, y0 - a * x0 - b * z0], box: [bx0 - wide, bz0 - wide, bx1 + wide, bz1 + wide] };
}

export class Streets {
  /** `step` is the spacing of the ground mesh, whose flat triangles are the ground everywhere. */
  constructor(survey, far, { px = FRAME.px, step = 25 } = {}) {
    this.list = survey.streets;
    this.terrain = new Terrain({ ...survey.terrain, far });
    this.step = step;
    this.nx = Math.round((FIELD.x1 - FIELD.x0) / step) + 1;
    this.nz = Math.round((FIELD.z1 - FIELD.z0) / step) + 1;
    this.feet = new Float32Array(this.nx * this.nz);
    for (let j = 0, k = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.feet[k++] = this.terrain.height(FIELD.x0 + i * step, FIELD.z0 + j * step);
    this.lots = (survey.lots || []).map(raised);
    this.px = px; this.w = FRAME.w / px; this.h = FRAME.d / px;
    this.measure();
    this.edges = this.trace();
    this.cut();
  }

  /** Bare ground, without the streets cut into it. */
  base(x, z) { const y = this.plain(x, z); return y + this.rise(x, z, y); }
  /** How far a raised lot lifts the ground here. Its bank is too steep for the mesh, so the lot has a finer one of its own. */
  rise(x, z, y = this.plain(x, z)) {
    let up = 0;
    for (const { box, sides, level: [a, b, c] } of this.lots) {
      if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) continue;
      let k = 1;
      for (const [px, pz, nx, nz, bank] of sides) { const out = (x - px) * nx + (z - pz) * nz; if (out > 0) k = Math.min(k, bank ? 1 - smooth(0, bank, out) : 0); }
      up = Math.max(up, k * Math.max(0, a * x + b * z + c - y));
    }
    return up;
  }
  /** The ground of the coarse mesh. */
  plain(x, z) {
    const u = (x - FIELD.x0) / this.step, v = (z - FIELD.z0) / this.step;
    if (u < 0 || v < 0 || u >= this.nx - 1 || v >= this.nz - 1) return this.terrain.height(x, z);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.nx + i, f = this.feet;
    // the two triangles of a mesh cell share the diagonal from its south-west to its north-east corner
    return a + b < 1 ? f[k] + (f[k + 1] - f[k]) * a + (f[k + this.nx] - f[k]) * b
      : f[k + this.nx + 1] + (f[k + this.nx] - f[k + this.nx + 1]) * (1 - a) + (f[k + 1] - f[k + this.nx + 1]) * (1 - b);
  }
  height(x, z) { return this.base(x, z) + this.lift(x, z); }

  read(grid, x, z, outside) {
    const u = (x - FRAME.x) / this.px - .5, v = (z - FRAME.z) / this.px - .5, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= this.w - 1 || j >= this.h - 1) return outside;
    const a = u - i, b = v - j, k = j * this.w + i;
    return lerp(lerp(grid[k], grid[k + 1], a), lerp(grid[k + this.w], grid[k + this.w + 1], a), b);
  }
  /** Feet from the edge of the asphalt, negative on it. */
  edge(x, z) { return this.read(this.d, x, z, REACH * K) / K; }
  /** The nearest spot at least `gap` feet behind the edge of the asphalt. */
  aside(x, z, gap) {
    for (let i = 0; i < 16; i++) {
      const short = gap - this.edge(x, z), u = this.edge(x + 2, z) - this.edge(x - 2, z), v = this.edge(x, z + 2) - this.edge(x, z - 2), l = Math.hypot(u, v);
      if (short <= .05 || l < .2) break;
      x += u / l * Math.min(3, short); z += v / l * Math.min(3, short);
    }
    return [x, z];
  }
  /** How much of a curb the nearest asphalt street has, from 0 to 1. */
  curbed(x, z) { return this.read(this.c, x, z, 0) / 255; }
  /** Height of the surface against the bare ground: gutters lie below it and the crown rises between them. */
  lift(x, z) {
    const d = this.edge(x, z);
    if (d >= APRON) return 0;
    if (d >= 0) return -CURB * .86 * this.read(this.a, x, z, 0) / 255 * (1 - d / APRON);
    return lerp(.3 * smooth(0, 13, -d), -CURB + CROWN * smooth(GUTTER, 21, -d), this.curbed(x, z));
  }

  /** Signed distances to the pavement of every asphalt street, with rounded corners where two of them cross. */
  measure() {
    const { w, h, px } = this, n = w * h, ew = new Int16Array(n).fill(FAR), ns = new Int16Array(n).fill(FAR), plain = new Int16Array(n).fill(FAR);
    const paved = this.list.filter((s) => s.surface === 'asphalt');
    // a street that runs into another has no end of its own
    const meets = (s, [x, z]) => paved.some((o) => o !== s && distanceToEdge(o.line, x, z, false) < o.width / 2);
    for (const s of paved) {
      const half = s.width / 2, from = !meets(s, s.line[0]), to = !meets(s, s.line.at(-1));
      for (let i = 0; i + 1 < s.line.length; i++) {
        const [ax, az] = s.line[i], [bx, bz] = s.line[i + 1], l = Math.hypot(bx - ax, bz - az);
        if (!l) continue;
        const u = (bx - ax) / l, v = (bz - az) / l, into = Math.abs(u) > Math.abs(v) ? ew : ns, first = i === 0, last = i + 2 === s.line.length, m = half + REACH;
        const cell = (p, q, o, end) => [clamp(Math.floor((Math.min(p, q) - m - o) / px), 0, end), clamp(Math.ceil((Math.max(p, q) + m - o) / px), 0, end)];
        const [i0, i1] = cell(ax, bx, FRAME.x, w), [j0, j1] = cell(az, bz, FRAME.z, h);
        for (let j = j0; j < j1; j++) for (let q = i0; q < i1; q++) {
          const x = FRAME.x + (q + .5) * px - ax, z = FRAME.z + (j + .5) * px - az, t = x * u + z * v, o = Math.abs(z * u - x * v), over = Math.max(-t, t - l);
          let d;
          if (over <= 0) d = Math.max(o - half, first && from ? -t : -FAR, last && to ? t - l : -FAR);
          else if ((t < 0 && first) || (t > l && last)) d = o <= half ? over : Math.hypot(over, o - half); // a square end
          else d = Math.hypot(over, o) - half; // a rounded bend
          if (d > REACH) continue;
          const k = j * w + q, e = Math.round(d * K);
          if (e < into[k]) into[k] = e;
          if (!s.curb && e < plain[k]) plain[k] = e;
        }
      }
    }
    const c = this.c = new Uint8Array(n), r = CORNER * K;
    for (let k = 0; k < n; k++) {
      const a = ew[k], b = ns[k];
      if (a === FAR && b === FAR) continue;
      const t = Math.max(r - Math.abs(a - b), 0) / r, d = Math.min(a, b) - t * t * r / 4;
      ew[k] = d;
      c[k] = 255 * smooth(0, 3 * K, plain[k] - Math.min(a, b));
    }
    this.d = ew;
    this.a = new Uint8Array(n);
  }

  /** The outline of the asphalt as lines, with the pavement on their right. */
  trace() {
    const { d, w, h } = this, next = new Map(), at = (k, side) => {
      // sides of a cell: 0 top, 1 right, 2 bottom, 3 left
      const i = k % w, j = (k - i) / w, a = [k, k + 1, k + w, k][side], b = [k + 1, k + w + 1, k + w + 1, k + w][side], t = d[a] / (d[a] - d[b]);
      return [i + [t, 1, t, 0][side], j + [0, t, 1, t][side]];
    };
    const id = (k, side) => (side === 0 ? k * 2 : side === 3 ? k * 2 + 1 : side === 1 ? (k + 1) * 2 + 1 : (k + w) * 2);
    const points = new Map(), link = (k, from, to) => { const p = id(k, from), q = id(k, to); points.set(p, at(k, from)); points.set(q, at(k, to)); next.set(p, q); };
    // pavement on the right while walking from one side of the cell to the other
    const WAYS = { 1: [[0, 3]], 2: [[1, 0]], 3: [[1, 3]], 4: [[2, 1]], 5: [[0, 3], [2, 1]], 6: [[2, 0]], 7: [[2, 3]], 8: [[3, 2]], 9: [[0, 2]], 10: [[1, 0], [3, 2]], 11: [[1, 2]], 12: [[3, 1]], 13: [[0, 1]], 14: [[3, 0]] };
    for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) {
      const k = j * w + i, m = (d[k] < 0 ? 1 : 0) | (d[k + 1] < 0 ? 2 : 0) | (d[k + w + 1] < 0 ? 4 : 0) | (d[k + w] < 0 ? 8 : 0);
      if (m && m < 15) for (const [p, q] of WAYS[m]) link(k, p, q);
    }
    const out = [], heads = new Set(next.keys());
    for (const q of next.values()) heads.delete(q);
    const walk = (start) => {
      const line = []; let p = start;
      while (p !== undefined && points.has(p)) { const [i, j] = points.get(p); line.push([FRAME.x + (i + .5) * this.px, FRAME.z + (j + .5) * this.px]); points.delete(p); const q = next.get(p); next.delete(p); p = q; }
      const closed = p === start; if (closed) line.push(line[0].slice());
      if (line.length > 3) out.push(line);
    };
    for (const p of heads) walk(p);
    for (const p of [...next.keys()]) if (next.has(p)) walk(p);
    return out.map((line) => simplify(line));
  }

  /** The nearest spot on the edge of the asphalt. */
  foot(x, z) {
    for (let i = 0; i < 3; i++) {
      const d = this.edge(x, z), r = this.px, u = this.edge(x + r, z) - this.edge(x - r, z), v = this.edge(x, z + r) - this.edge(x, z - r), l = Math.hypot(u, v);
      if (Math.abs(d) < .05 || !l) break;
      x -= u / l * d; z -= v / l * d;
    }
    return [x, z];
  }
  /** Where the curb is cut, ramp the ground behind it down to the gutter. Around a corner too, the ground follows the nearest spot on the curb. */
  cut() {
    this.cuts = [];
    for (const s of this.list) for (const side of ['left', 'right']) for (const [a, b] of s.cuts?.[side] || []) {
      const off = (side === 'right' ? 1 : -1) * s.width / 2, total = length(s.line), p = along(s.line, clamp(a, 0, total), off), q = along(s.line, clamp(b, 0, total), off), l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > 3) this.cuts.push({ x: p[0], z: p[1], u: (q[0] - p[0]) / l, v: (q[1] - p[1]) / l, l });
    }
    const { px } = this;
    for (const c of this.cuts) {
      const ex = c.x + c.u * c.l, ez = c.z + c.v * c.l, m = APRON + 5;
      const i0 = clamp(Math.floor((Math.min(c.x, ex) - m - FRAME.x) / px), 0, this.w), i1 = clamp(Math.ceil((Math.max(c.x, ex) + m - FRAME.x) / px), 0, this.w), j0 = clamp(Math.floor((Math.min(c.z, ez) - m - FRAME.z) / px), 0, this.h), j1 = clamp(Math.ceil((Math.max(c.z, ez) + m - FRAME.z) / px), 0, this.h);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const k = j * this.w + i, e = this.d[k] / K; if (e >= APRON + 1 || e <= -2) continue;
        const v = 255 * this.open(c, ...this.foot(FRAME.x + (i + .5) * px, FRAME.z + (j + .5) * px)); if (v > this.a[k]) this.a[k] = v;
      }
    }
  }
  /** How far the curb is lowered at a point by one cut, from 0 to 1. */
  open(c, x, z) {
    const s = (x - c.x) * c.u + (z - c.z) * c.v, o = Math.abs((z - c.z) * c.u - (x - c.x) * c.v);
    return o > APRON + 4 ? 0 : smooth(-3, 0, s) * smooth(-3, 0, c.l - s);
  }
  lowered(x, z) { let v = 0; for (const c of this.near(x, z)) v = Math.max(v, this.open(c, x, z)); return v; }
  near(x, z) {
    if (!this.byCell) {
      this.byCell = new Map();
      for (const c of this.cuts) for (let s = -20; s <= c.l + 20; s += 20) { const k = Math.floor((c.x + c.u * s) / 60) * 1000 + Math.floor((c.z + c.v * s) / 60); if (!this.byCell.has(k)) this.byCell.set(k, new Set()); this.byCell.get(k).add(c); }
    }
    const out = new Set();
    for (const a of [-12, 12]) for (const b of [-12, 12]) for (const c of this.byCell.get(Math.floor((x + a) / 60) * 1000 + Math.floor((z + b) / 60)) || []) out.add(c);
    return out;
  }
}

/** Drop points that lie within a hand's breadth of a straight line. */
function simplify(line, slack = .13) {
  const keep = new Uint8Array(line.length), todo = [[0, line.length - 1]];
  keep[0] = keep[line.length - 1] = 1;
  if (line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1]) { const m = line.length >> 1; keep[m] = 1; todo.splice(0, 1, [0, m], [m, line.length - 1]); }
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, az] = line[a], [bx, bz] = line[b], l = Math.hypot(bx - ax, bz - az) || 1; let far = slack, at = -1;
    for (let i = a + 1; i < b; i++) { const e = Math.abs((line[i][0] - ax) * (bz - az) - (line[i][1] - az) * (bx - ax)) / l; if (e > far) { far = e; at = i; } }
    if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return line.filter((p, i) => keep[i]);
}
