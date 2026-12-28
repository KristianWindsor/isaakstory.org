// Roofs of 2026. Each is a few sloping planes y = ax + bz + c, and the surface is the lowest of them at any point.
// The survey measured the outline at the roof's edge, the eaves, the ridge and which way a one-way roof falls.
import * as THREE from 'three';
import { Frame, TILE, bounds, centroid, gridAngle } from '../kit.js';

const DEG = Math.PI / 180;

/** The planes of a part whose ground lies at `g`. */
export function planes(p, g) {
  const poly = p.poly, eave = g + (p.height || 9.5), top = g + Math.max(p.top || 0, p.height || 14.5), rise = top - eave;
  if (p.roof_shape === 'flat' || rise < .25) return [[0, 0, eave]];
  if (p.roof_shape === 'shed' && p.falls == null) return [[0, 0, g + (p.height || 8.6)]]; // never measured
  const reach = (o, [u, v]) => Math.max(...poly.map(([x, z]) => (x - o[0]) * u + (z - o[1]) * v)), fall = (o, [u, v], k) => [-u * k, -v * k, top + (o[0] * u + o[1] * v) * k];
  if (p.roof_shape === 'shed') {
    const u = [Math.sin(p.falls * DEG), -Math.cos(p.falls * DEG)], o = [0, 0], low = reach(o, u), high = -reach(o, [-u[0], -u[1]]), k = rise / (low - high);
    return [[-u[0] * k, -u[1] * k, top + high * k]];
  }
  let [a, b] = p.ridge || [];
  if (!a || Math.hypot(b[0] - a[0], b[1] - a[1]) < .6) {
    const c = centroid(poly), f = new Frame(gridAngle(poly), ...c), [u0, v0, u1, v1] = bounds(f.poly(poly));
    if (p.roof_shape === 'hip') return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => { const [x, z] = f.from(u, v), d = [x - c[0], z - c[1]]; return fall(c, d, rise / reach(c, d)); });
    [a, b] = u1 - u0 > v1 - v0 ? [f.from(u0, (v0 + v1) / 2), f.from(u1, (v0 + v1) / 2)] : [f.from((u0 + u1) / 2, v0), f.from((u0 + u1) / 2, v1)];
  }
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1], d[0]], m = [-n[0], -n[1]], p1 = reach(a, n), p2 = reach(a, m), wide = Math.max(p1, p2);
  if (p.roof_shape === 'arch') {
    const c = [a[0] + n[0] * (p1 - p2) / 2, a[1] + n[1] * (p1 - p2) / 2], w = (p1 + p2) / 2, out = [];
    for (let i = -72; i <= 72; i += 24) { const s = Math.sin(i * DEG), t = -Math.tan(i * DEG) * rise / w; out.push([n[0] * t, n[1] * t, eave + rise * Math.cos(i * DEG) - (w * s + c[0] * n[0] + c[1] * n[1]) * t]); }
    return out;
  }
  if (p.roof_shape === 'gambrel') { // each side is flat near the ridge and steep below a break
    const break_ = eave + rise * .62;
    return [[n, p1], [m, p2]].flatMap(([u, w]) => { const k = (top - break_) / (w * .56), s = (break_ - eave) / (w * .44), y = eave + s * w, o = a[0] * u[0] + a[1] * u[1]; return [[-u[0] * k, -u[1] * k, top + o * k], [-u[0] * s, -u[1] * s, y + o * s]]; });
  }
  // a ridge well off the middle keeps one pitch and leaves one wall higher
  const even = Math.min(p1, p2) < wide * .55, out = [];
  if (p1 > .8) out.push(fall(a, n, rise / (even ? wide : p1)));
  if (p2 > .8) out.push(fall(a, m, rise / (even ? wide : p2)));
  if (p.roof_shape === 'hip') for (const [o, u] of [[b, d], [a, [-d[0], -d[1]]]]) { const e = reach(o, u); if (e > 2) out.push(fall(o, u, rise / e)); }
  return out;
}
export const heightAt = (roof, x, z) => { let y = Infinity; for (const [a, b, c] of roof) y = Math.min(y, a * x + b * z + c); return y; };
export const slope = (roof) => Math.max(...roof.map(([a, b]) => Math.hypot(a, b)));

/** Keep the side of a line where ax + bz + c is not above zero. */
function clip(poly, a, b, c) {
  const out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], s = a * p[0] + b * p[1] + c, t = a * q[0] + b * q[1] + c;
    if (s <= 0) out.push(p);
    if ((s < 0 && t > 0) || (s > 0 && t < 0)) out.push([p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)]);
  });
  return out;
}

/** Move every wall of a clockwise plan outward by its own amount, or inward if that is negative. */
export function offset(poly, by) {
  const n = poly.map((p, i) => { const q = poly[(i + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; });
  return poly.map((p, i) => {
    const j = (i + poly.length - 1) % poly.length, [a, b] = [n[j], n[i]], det = a[0] * b[1] - a[1] * b[0], o = by[j], q = by[i];
    if (Math.abs(det) < .2) return [p[0] + b[0] * (o + q) / 2, p[1] + b[1] * (o + q) / 2];
    return [p[0] + (o * b[1] - q * a[1]) / det, p[1] + (q * a[0] - o * b[0]) / det];
  });
}

/** The roof over a plan, one flat piece to a plane. `drop` lowers it for the underside, which faces down. */
export function cover(m, poly, roof, layer, color, { drop = 0, under = false, ao = 1, shift = 0 } = {}) {
  roof.forEach((plane, i) => {
    let piece = poly;
    roof.forEach((o, j) => { if (j !== i && piece.length > 2) piece = clip(piece, plane[0] - o[0], plane[1] - o[1], plane[2] - o[2] + (j < i ? 1e-6 : 0)); });
    if (piece.length < 3) return;
    const [a, b, c] = plane, g = Math.hypot(a, b), k = Math.hypot(1, g), sign = under ? -1 : 1, up = g > .02 ? [a / g, b / g] : [0, 1], first = m.n;
    for (const [x, z] of piece) m.v(x, a * x + b * z + c - drop, z, -a / k * sign, sign / k, -b / k * sign, (z * up[0] - x * up[1] + shift) / TILE, (x * up[0] + z * up[1]) * k / TILE, layer, color, ao);
    for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(piece.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      const [A, B, C] = [piece[p], piece[q], piece[r]], turn = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]);
      if (turn * sign > 0) m.t(first + p, first + q, first + r); else m.t(first + p, first + r, first + q);
    }
  });
}

/** Where a wall meets the roof: points [s, y] from left to right, straight between them. */
export function profile(w, roof) {
  const [x0, z0] = w.plan(0), [x1, z1] = w.plan(w.len), lines = roof.map(([a, b, c]) => { const y = a * x0 + b * z0 + c; return [y, (a * x1 + b * z1 + c - y) / w.len]; }), stops = [0, w.len];
  lines.forEach((p, i) => lines.slice(0, i).forEach((q) => { const t = (q[0] - p[0]) / (p[1] - q[1]); if (t > .05 && t < w.len - .05) stops.push(t); }));
  const at = (s) => Math.min(...lines.map(([y, k]) => y + k * s)), out = [];
  for (const s of stops.sort((p, q) => p - q)) {
    const y = at(s), n = out.length;
    if (n && s - out[n - 1][0] < .05) continue;
    if (n > 1) { const [p, q] = [out[n - 2], out[n - 1]]; if (Math.abs(p[1] + (y - p[1]) * (q[0] - p[0]) / (s - p[0]) - q[1]) < .02) out.pop(); }
    out.push([s, y]);
  }
  return out;
}
export const along = (line, s) => { for (let i = 1; i < line.length; i++) if (s <= line[i][0] || i === line.length - 1) { const [a, b] = [line[i - 1], line[i]]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0] || 1); } return line[0][1]; };
