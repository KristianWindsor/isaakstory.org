// Where cars drive and park. The streets, curbs, driveways and painted stalls are measured. Which of them hold a car is made up, except on G Avenue.
import { clamp, distanceToEdge, lerp, smooth } from '../kit.js';
import { FRAME, along } from './streets.js';

const reach = (line) => line.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);

/** Where two named streets cross: the nearest such place to `from`, other than `from` itself. */
function crossing(streets, a, b, from) {
  const [nx, nz] = from || [0, 0];
  let best;
  for (const s of streets) if (s.name === a) for (const t of streets) if (t.name === b) for (let i = 1; i < s.line.length; i++) for (let j = 1; j < t.line.length; j++) {
    const [ax, az] = s.line[i - 1], [bx, bz] = s.line[i], [cx, cz] = t.line[j - 1], [dx, dz] = t.line[j], k = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
    if (Math.abs(k) < 1) continue;
    const l = Math.hypot(bx - ax, bz - az), m = Math.hypot(dx - cx, dz - cz), u = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / k, v = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / k;
    if (u * l < -60 || (u - 1) * l > 60 || v * m < -60 || (v - 1) * m > 60) continue; // streets that stop at a curb still meet
    const p = [ax + (bx - ax) * u, az + (bz - az) * u], d = Math.hypot(p[0] - nx, p[1] - nz);
    if ((!from || d > 200) && (!best || d < best.d)) best = { p, d };
  }
  return best?.p;
}

/** Every place where two named streets cross, with the one that runs east and west first. */
export function crossings(streets) {
  const out = [], flat = (s) => Math.abs(s.line.at(-1)[0] - s.line[0][0]) > Math.abs(s.line.at(-1)[1] - s.line[0][1]);
  for (const a of streets) if (flat(a) && a.name !== 'unnamed') for (const b of streets) {
    if (flat(b) || b.name === 'unnamed') continue;
    const p = crossing([a, b], a.name, b.name);
    if (p && !out.some((q) => Math.hypot(q.x - p[0], q.z - p[1]) < 60)) out.push({ x: p[0], z: p[1], a, b });
  }
  return out;
}

/** Feet from the middle of a street to its driving lane. G Avenue has cars parked down its middle. */
const lane = (s) => (s.width > 76 && s.name === 'G Avenue' ? 19.5 : s.width > 56 ? 12.5 : s.width > 37 ? 8.6 : 6.3);

// Two rounds of the town by street, and through traffic on the highways. A pair of numbers is a place outside the grid.
const ROUNDS = [
  { by: ['G Avenue', '7th Street', 'J Avenue', '10th Street'] },
  { by: ['F Avenue', '7th Street', 'G Avenue', '4th Street'] },
  { by: [[5900, 870], 'J Avenue', [-4500, 863]] },
  { by: [[-3551, 5900], 'State Highway 47', 'J Avenue', 'State Highway 47', [1734, -5900]] },
];

/** A highway bends a little on its way from the corner `a` to the next. How far its lane lies to the right of a straight line `o` feet to the right of both corners. */
function sway(pieces, a, u, v, l, o, turns) {
  const on = ([x, z]) => (x - a[0]) * u + (z - a[1]) * v, off = ([x, z]) => (z - a[1]) * u - (x - a[0]) * v, step = 5, raw = [];
  for (let t = 0; t < l + step; t += step) {
    let best = null;
    for (const s of pieces) for (let i = 1; i < s.line.length; i++) {
      const p = on(s.line[i - 1]), q = on(s.line[i]), k = clamp((t - p) / (q - p || 1), 0, 1), d = Math.abs(lerp(p, q, k) - t);
      if (!best || d < best.d) best = { d, c: lerp(off(s.line[i - 1]), off(s.line[i]), k) + lane(s) - o };
    }
    raw.push(best.c * (turns[0] ? smooth(40, 130, t) : 1) * (turns[1] ? smooth(40, 130, l - t) : 1));
  }
  // round off the bends and the places where the road grows wider
  const soft = raw.map((_, i) => { const near = raw.slice(Math.max(0, i - 8), i + 9); return near.reduce((n, c) => n + c, 0) / near.length; });
  return (t) => { const i = clamp(t / step, 0, soft.length - 1), k = Math.min(Math.floor(i), soft.length - 2); return lerp(soft[k], soft[k + 1], i - k); };
}

/** One round as a line down the right-hand lane, with the speed a careful driver keeps at every point of it. */
function round(streets, { by }) {
  const open = Array.isArray(by[0]), corners = [], names = by.filter((q) => !Array.isArray(q));
  if (open) corners.push(by[0]);
  for (let i = open ? 1 : 0; i < names.length; i++) {
    const p = crossing(streets, names[(i + names.length - 1) % names.length], names[i], corners.at(-1));
    if (!p) return null;
    corners.push(p);
  }
  if (open) corners.push(by.at(-1));
  // legs run from one corner to the next along one street; a closed round starts on the second street named
  const n = corners.length, legs = [];
  for (let i = 0; i < (open ? n - 1 : n); i++) {
    const a = corners[i], b = corners[(i + 1) % n], name = names[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = streets.filter((q) => q.name === name).reduce((m, q) => { const d = distanceToEdge(q.line, ...mid, false); return !m || d < m.d ? { d, q } : m; }, null).q, o = lane(s);
    const bent = s.highway ? sway(streets.filter((q) => q.name === name), a, u, v, l, o, [!open || i > 0, !open || i < n - 2]) : () => 0;
    legs.push({ a: [a[0] - v * o, a[1] + u * o], u, v, l, name, bent, far: Math.max(Math.abs(mid[0]), Math.abs(mid[1])) > 2600 });
  }
  const path = [], put = (x, z, v) => { const q = path.at(-1); if (!q || Math.hypot(x - q[0], z - q[1]) > .5) path.push([x, z, v]); };
  const bend = (p, q) => { const k = p.u * q.v - p.v * q.u, t = Math.abs(k) < .05 ? null : ((q.a[0] - p.a[0]) * q.v - (q.a[1] - p.a[1]) * q.u) / k; return t === null ? null : { at: [p.a[0] + p.u * t, p.a[1] + p.v * t], right: k > 0 }; };
  const pace = (leg) => (leg.name === 'J Avenue' || /Highway/.test(leg.name) ? (leg.far ? 66 : 45) : leg.name === 'G Avenue' ? 28 : 34);
  let from = open ? legs[0].a : null;
  for (let i = 0; i < legs.length + (open ? 0 : 1); i++) {
    const p = legs[i % legs.length], q = open && i === legs.length - 1 ? null : legs[(i + 1) % legs.length], c = q && bend(p, q), r = c ? (c.right ? 25 : 40) : 0;
    const end = c ? [c.at[0] - p.u * r, c.at[1] - p.v * r] : q ? q.a : [p.a[0] + p.u * p.l, p.a[1] + p.v * p.l];
    if (from) { const l = Math.hypot(end[0] - from[0], end[1] - from[1]), m = Math.ceil(l / 5); for (let k = 0; k <= m; k++) { const x = lerp(from[0], end[0], k / m), z = lerp(from[1], end[1], k / m), c = p.bent((x - p.a[0]) * p.u + (z - p.a[1]) * p.v); put(x - p.v * c, z + p.u * c, pace(p)); } if (c && i < legs.length) path.at(-1)[2] = c.right ? 13 : 6; }
    if (!q) break;
    if (c) {
      const o = [end[0] - p.v * r * (c.right ? 1 : -1), end[1] + p.u * r * (c.right ? 1 : -1)], a0 = Math.atan2(end[1] - o[1], end[0] - o[0]), sweep = Math.atan2(p.u * q.v - p.v * q.u, p.u * q.u + p.v * q.v);
      if (from) for (let k = 1; k <= 12; k++) put(o[0] + Math.cos(a0 + sweep * k / 12) * r, o[1] + Math.sin(a0 + sweep * k / 12) * r, c.right ? 13 : 18);
      from = [o[0] + Math.cos(a0 + sweep) * r, o[1] + Math.sin(a0 + sweep) * r];
    } else from = q.a;
  }
  // ease off before every corner and pick up speed after it
  const s = [0], v = path.map((p) => p[2]);
  for (let i = 1; i < path.length; i++) s.push(s[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  for (let turn = 0; turn < (open ? 1 : 2); turn++) {
    if (turn) v[0] = v[v.length - 1] = Math.min(v[0], v.at(-1));
    for (let i = 1; i < v.length; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 6.5 * (s[i] - s[i - 1])));
    for (let i = v.length - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 8 * (s[i + 1] - s[i])));
  }
  return { path, s, v, total: s.at(-1), open };
}
export const rounds = (streets) => ROUNDS.map((r) => round(streets, r)).filter(Boolean);

/** Place and speed at a distance along a round, or a little before or after it. */
export function at(r, d, more = 0) {
  d = ((d % r.total) + r.total) % r.total + more;
  d = r.open ? clamp(d, 0, r.total) : (d + r.total) % r.total;
  let a = 0, b = r.s.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (r.s[m] <= d) a = m; else b = m; }
  const t = (d - r.s[a]) / (r.s[b] - r.s[a] || 1), p = r.path[a], q = r.path[b];
  return [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(r.v[a], r.v[b], t)];
}

/** The painted stalls at the curbs and down the middle of G Avenue: where a car stands and the way it points. */
export function stalls(survey) {
  const out = [];
  for (const { what, lines } of survey.marks) {
    if (!/curbs|down the middle/.test(what)) continue;
    const ticks = lines.filter(([a, b, c, d]) => Math.hypot(c - a, d - b) < 40);
    for (let i = 0; i + 1 < ticks.length; i++) {
      const [ax, az, bx, bz] = ticks[i], [cx, cz, dx, dz] = ticks[i + 1], m = [(ax + bx) / 2, (az + bz) / 2], n = [(cx + dx) / 2, (cz + dz) / 2], gap = Math.hypot(n[0] - m[0], n[1] - m[1]);
      if (gap > 24 || gap < 8 || Math.hypot(cx - ax, cz - az) > 40) continue;
      const mid = [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2], g = 1 / gap, along_ = [(n[0] - m[0]) * g, (n[1] - m[1]) * g];
      if (/down the middle/.test(what)) for (const side of [-1, 1]) out.push({ x: mid[0], z: mid[1] + side * 4.4, dx: side, dz: 0 });
      else { const side = Math.sign(mid[1]); out.push({ x: mid[0], z: mid[1] - side * .5, dx: side * Math.abs(along_[0]), dz: 0 }); }
    }
  }
  return out;
}

/** Whether two boxes on the ground, each `long` by `wide` feet, lie at least `gap` feet apart. */
export function apart(a, b, gap) {
  const half = (q, u, v) => q.long / 2 * Math.abs(q.dx * u + q.dz * v) + q.wide / 2 * Math.abs(q.dx * v - q.dz * u);
  return [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]].some(([u, v]) => Math.abs((a.x - b.x) * u + (a.z - b.z) * v) > half(a, u, v) + half(b, u, v) + gap);
}

/** Hard ground a car can stand on in front of a garage, or up a driveway from its cut in the curb. `hard` reads the ground picture. */
export function drives(survey, streets, site, hard) {
  const out = [], fits = (x, z, u, v) => {
    for (const a of [-9, -4.5, 0, 4.5, 9]) for (const b of [-2.9, 0, 2.9]) {
      const p = x + u * a - v * b, q = z + v * a + u * b, d = streets.edge(p, q); if (hard(p, q) < .5 || d < 1.5 || site.at(p, q, true)) return false;
      if (d < 8 && streets.curbed(p, q) > .5 && streets.lowered(...streets.foot(p, q)) < .5) return false; // no driveway here, so it would block the sidewalk
    }
    return out.every((c) => Math.hypot(c.x - x, c.z - z) > 8.6 || Math.abs((x - c.x) * -c.dz + (z - c.z) * c.dx) > 7.4);
  };
  const face = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  for (const b of survey.buildings) {
    if (b.kind !== 'autohouse' && b.kind !== 'dwelling') continue;
    const p = b.parts[0].poly; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (const [u, v] of b.faces ? [face[b.faces]] : Object.values(face)) for (const gap of [11, 14, 19, 30]) for (const side of b.kind === 'autohouse' ? [0, .22, -.22] : [.3, -.3]) {
      const x = u ? (u > 0 ? x1 : x0) + u * gap : lerp(x0, x1, .5 + side), z = v ? (v > 0 ? z1 : z0) + v * gap : lerp(z0, z1, .5 + side);
      if (fits(x, z, u, v)) out.push({ x, z, dx: -u, dz: -v, garage: b.kind === 'autohouse' });
    }
  }
  for (const s of survey.streets) {
    const total = reach(s.line);
    for (const [side, sign] of [['left', -1], ['right', 1]]) for (const [a, b] of s.cuts?.[side] || []) {
      if (b - a > 34) continue;
      for (const deep of [22, 30, 40, 52]) { const [x, z, u, v] = along(s.line, clamp((a + b) / 2, 0, total), sign * (s.width / 2 + deep)); if (fits(x, z, -v * sign, u * sign)) { out.push({ x, z, dx: -v * sign, dz: u * sign }); break; } }
    }
  }
  return out;
}

/** Places along the curbs of ordinary streets, away from corners and driveways. */
export function curbside(survey, streets) {
  const out = [];
  for (const s of survey.streets) {
    if (!s.curb || s.width < 36 || s.width > 60 || s.name === 'J Avenue') continue;
    const total = reach(s.line);
    for (const [side, sign] of [['left', -1], ['right', 1]]) for (let d = 60; d < total - 60; d += 27) {
      if ((s.cuts?.[side] || []).some(([a, b]) => d > a - 13 && d < b + 13)) continue;
      const [x, z, u, v] = along(s.line, d, sign * (s.width / 2 - 4.1));
      if (Math.abs(streets.edge(x, z) + 4.1) > 1.2 || survey.streets.some((o) => o !== s && distanceToEdge(o.line, x, z, false) < o.width / 2 + 34)) continue;
      out.push({ x, z, dx: u * sign, dz: v * sign });
    }
  }
  return out;
}

/** Reads the ground picture: how hard the ground is, from 0 for grass to 1 for concrete or gravel, or in the second channel how loose. */
export function hardness({ image: { data, width, height } }, channel = 0) {
  return (x, z) => {
    const i = Math.floor((x - FRAME.x) / FRAME.w * width), j = Math.floor((z - FRAME.z) / FRAME.d * height);
    return i < 0 || j < 0 || i >= width || j >= height ? 0 : data[(j * width + i) * 4 + channel] / 255;
  };
}
