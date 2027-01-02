// Reusable pieces of a building: roofs, windows, doors, porches, shopfronts.
// Everything here is reconstruction; the surveys give plan, storeys, wall and roof covering only.
import { LAYER, Frame, Wall, walls, clockwise, bounds, shade, rgb, clamp } from './kit.js';

const L = LAYER;
export const GLASS = { curtains: [0, 0.5], shade: [0.5, 0.5], dark: [0, 0], goods: [0.5, 0] }; // quarter of the window texture

/** Roof slab: top corners anticlockwise from above, eave edge first. `uv` runs across and up the slope. */
function slab(m, a, b, c, d, layer, color, { thick = 0.32, edge = shade(color, 0.8), soffit = [0.55, 0.52, 0.47], uv = null, lift = 0 } = {}) {
  const run = Math.hypot(b[0] - a[0], b[2] - a[2]), up = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  const off = uv || Math.abs(a[0] * 0.37 + a[2] * 0.73) % 8;
  // shared texture orientation: v grows up the slope
  const at = (p) => { const s = ((p[0] - a[0]) * (b[0] - a[0]) + (p[2] - a[2]) * (b[2] - a[2])) / (run || 1); return [off + s, lift + Math.hypot(p[0] - (a[0] + (b[0] - a[0]) * s / run), p[1] - a[1], p[2] - (a[2] + (b[2] - a[2]) * s / run))]; }; // `lift` continues the rows of a slab below
  m.face([a, b, c, d], [a, b, c, d].map(at), layer, color, 1);
  const low = (p) => [p[0], p[1] - thick, p[2]], A = low(a), B = low(b), C = low(c), D = low(d);
  m.face([D, C, B, A], [[0, up], [run, up], [run, 0], [0, 0]], L.paint, soffit, 0.55);
  m.face([A, B, b, a], [[0, 0], [run, 0], [run, thick], [0, thick]], L.paint, edge, 0.95);
  m.face([B, C, c, b], [[0, 0], [up, 0], [up, thick], [0, thick]], L.paint, edge, 0.95);
  m.face([D, A, a, d], [[0, 0], [up, 0], [up, thick], [0, thick]], L.paint, edge, 0.95);
}

/** Pitched roof over a plan rectangle. `along` is the ridge direction in the frame ('u' or 'v'). Returns the ridge height. */
export function gable(m, f, r, y, along, pitch, look, { over = 1, rake = 0.75, ends = [true, true], cut = [0, 0], gap = null, inset = [0, 0] } = {}) {
  let [u0, v0, u1, v1] = r;
  const swap = along === 'v', P = (a, h, b) => { const q = swap ? f.from(b, a) : f.from(a, b); return [q[0], h, q[1]]; };
  if (swap) [u0, v0, u1, v1] = [v0, u0, v1, u1];
  const half = (v1 - v0) / 2, mid = (v0 + v1) / 2, top = y + half * pitch, low = y - over * pitch;
  const a = u0 - rake + cut[0], b = gap ? u1 : u1 + rake - cut[1];
  const flip = swap; // the mirrored frame reverses winding
  const S = (...p) => (flip ? slab(m, p[1], p[0], p[3], p[2], look.roof, look.roofColor, look) : slab(m, p[0], p[1], p[2], p[3], look.roof, look.roofColor, look));
  S(P(a, low, v1 + over), P(b, low, v1 + over), P(b, top, mid), P(a, top, mid));
  S(P(b, low, v0 - over), P(a, low, v0 - over), P(a, top, mid), P(b, top, mid));
  if (gap) { // a tower in the far gable interrupts its overhang
    const o = u1 + rake, [g, h] = gap, yg = top - (mid - g) * pitch, yh = top - (h - mid) * pitch;
    S(P(b, low, v1 + over), P(o, low, v1 + over), P(o, yh, h), P(b, yh, h));
    S(P(o, low, v0 - over), P(b, low, v0 - over), P(b, yg, g), P(o, yg, g));
  }
  const tri = (u, sign) => {
    const p = [P(u, y, sign > 0 ? v1 : v0), P(u, y, sign > 0 ? v0 : v1), P(u, top - 0.05, mid)], w = v1 - v0;
    const q = flip ? [p[1], p[0], p[2]] : p;
    m.face(q, [[0, y], [w, y], [w / 2, top]], look.gable ?? look.wall, look.gableColor ?? look.wallColor, 1);
    if (look.barge) { // verge boards
      const e = sign > 0 ? rake - 0.12 - cut[1] : -(rake - 0.12 - cut[0]);
      for (const [k, vv] of [v0 - over, v1 + over].entries()) { const to = gap && sign > 0 ? gap[k] : mid; m.beam(P(u + e, low - 0.35, vv), P(u + e, top - Math.abs(mid - to) * pitch - 0.35, to), 0.14, L.paint, look.trim, 0.62); }
    }
  };
  if (ends[0]) tri(u0 + inset[0], -1); // `inset` keeps a gable end off a false front in the same plane
  if (ends[1]) tri(u1 - inset[1], 1);
  if (look.ridge !== false) m.beam(P(a, top + 0.06, mid), P(b, top + 0.06, mid), 0.34, L.paint, shade(look.roofColor, 0.72), 0.16);
  return top;
}

/**
 * A pitched roof whose ends are hipped back from the ridge. `clip` gives, for the low and the high end
 * along the ridge, how much of the rise is hipped: 0 is a plain gable, 1 a full hip and anything between
 * a clipped gable, whose wall stops where the small hip begins. Returns the ridge height.
 */
export function clippedGable(m, f, r, y, along, pitch, look, { over = 1, rake = 0.75, clip = [0, 0] } = {}) {
  let [u0, v0, u1, v1] = r;
  const swap = along === 'v', P = (a, h, b) => { const q = swap ? f.from(b, a) : f.from(a, b); return [q[0], h, q[1]]; };
  if (swap) [u0, v0, u1, v1] = [v0, u0, v1, u1];
  const half = (v1 - v0) / 2, mid = (v0 + v1) / 2, top = y + half * pitch, low = y - over * pitch, reach = half + over;
  const [c0, c1] = clip.map((c) => Math.min(1, Math.max(0, c)));
  const a = c0 >= 0.999 ? u0 - over : u0 - rake, b = c1 >= 0.999 ? u1 + over : u1 + rake;
  const S = (p, lift = 0) => (swap ? slab(m, p[1], p[0], p[3], p[2], look.roof, look.roofColor, { ...look, lift }) : slab(m, p[0], p[1], p[2], p[3], look.roof, look.roofColor, { ...look, lift }));
  // where each end's hip starts on the rake, at either side, and where the ridge ends
  const hA = low + (1 - c0) * (top - low), hB = low + (1 - c1) * (top - low);
  const cut = (u, c, side) => P(u, low + (1 - c) * (top - low), mid + side * c * reach);
  const Ar = P(a + c0 * reach, top, mid), Br = P(b - c1 * reach, top, mid);
  // Each slope in bands between level lines, so the shingle rows stay level where the two ends differ
  const left = (h) => (h <= hA || top - hA < 1e-6 ? a : a + (h - hA) / (top - hA) * c0 * reach);
  const right = (h) => (h <= hB || top - hB < 1e-6 ? b : b - (h - hB) / (top - hB) * c1 * reach);
  const across = (h, side) => mid + side * (1 - (h - low) / (top - low)) * reach, slope = Math.hypot(1, 1 / pitch);
  const levels = [...new Set([low, hA, hB, top].map((h) => +h.toFixed(4)))].sort((x, z) => x - z);
  for (let i = 0; i + 1 < levels.length; i++) {
    const [h0, h1] = [levels[i], levels[i + 1]], lift = (h0 - low) * slope;
    S([P(left(h0), h0, across(h0, 1)), P(right(h0), h0, across(h0, 1)), P(right(h1), h1, across(h1, 1)), P(left(h1), h1, across(h1, 1))], lift);
    S([P(right(h0), h0, across(h0, -1)), P(left(h0), h0, across(h0, -1)), P(left(h1), h1, across(h1, -1)), P(right(h1), h1, across(h1, -1))], lift);
  }
  if (c0 > 0) S([cut(a, c0, -1), cut(a, c0, 1), Ar, Ar]);
  if (c1 > 0) S([cut(b, c1, 1), cut(b, c1, -1), Br, Br]);
  // the gable walls stop where the hips begin
  const wall = (u, sign, c) => {
    if (c >= 0.999) return;
    const high = y + (1 - c) * half * pitch - 0.05, w = v1 - v0, far = sign > 0 ? v0 : v1, near = sign > 0 ? v1 : v0;
    const p = [P(u, y, near), P(u, y, far), P(u, high, mid - sign * c * half), P(u, high, mid + sign * c * half)];
    const uv = [[0, y], [w, y], [w / 2 + c * half, high], [w / 2 - c * half, high]];
    m.face(swap ? [p[1], p[0], p[3], p[2]] : p, swap ? [uv[1], uv[0], uv[3], uv[2]] : uv, look.gable ?? look.wall, look.gableColor ?? look.wallColor, 1);
    if (look.barge) { // verge boards as far as the hip
      const e = sign > 0 ? rake - 0.12 : -(rake - 0.12), up = low + (1 - c) * (top - low) - 0.35;
      for (const side of [-1, 1]) m.beam(P(u + e, low - 0.35, mid + side * reach), P(u + e, up, mid + side * c * reach), 0.14, L.paint, look.trim, 0.62);
    }
  };
  wall(u0, -1, c0);
  wall(u1, 1, c1);
  if (look.ridge !== false) m.beam([Ar[0], top + 0.06, Ar[2]], [Br[0], top + 0.06, Br[2]], 0.34, L.paint, shade(look.roofColor, 0.72), 0.16);
  return top;
}

export function hip(m, f, r, y, pitch, look, { over = 1.2, deck = 0 } = {}) {
  const [u0, v0, u1, v1] = [r[0] - over, r[1] - over, r[2] + over, r[3] + over], low = y - over * pitch;
  const half = Math.min(u1 - u0, v1 - v0) / 2 - deck, top = low + half * pitch, i = half;
  const P = (u, v, h) => { const q = f.from(u, v); return [q[0], h, q[1]]; };
  const A = P(u0, v0, low), B = P(u1, v0, low), C = P(u1, v1, low), D = P(u0, v1, low);
  const a = P(u0 + i, v0 + i, top), b = P(u1 - i, v0 + i, top), c = P(u1 - i, v1 - i, top), d = P(u0 + i, v1 - i, top);
  const F = (p, q, s, t) => slab(m, p, q, s, t, look.roof, look.roofColor, look);
  F(D, C, c, d); F(C, B, b, c); F(B, A, a, b); F(A, D, d, a);
  if (u1 - u0 - 2 * i > 0.3 && v1 - v0 - 2 * i > 0.3) m.face([d, c, b, a], [d, c, b, a].map((p) => [p[0], p[2]]), look.deck ?? L.composition, [0.9, 0.9, 0.9]);
  return top;
}

/** Lean-to roof falling away from `side` ('u-','u+','v-','v+': the high edge). */
export function leanTo(m, f, r, high, side, pitch, look, { over = 0.8, minLow = -Infinity } = {}) {
  let [u0, v0, u1, v1] = r;
  const depth = side[0] === 'u' ? u1 - u0 : v1 - v0, low = Math.max(high - (depth + over) * pitch, minLow), k = (high - low) / (depth + over);
  const P = (u, v, h) => { const q = f.from(u, v); return [q[0], h, q[1]]; };
  const o = 0.55;
  let c;
  if (side === 'v-') c = [P(u0 - o, v1 + over, low), P(u1 + o, v1 + over, low), P(u1 + o, v0, high), P(u0 - o, v0, high)];
  if (side === 'v+') c = [P(u1 + o, v0 - over, low), P(u0 - o, v0 - over, low), P(u0 - o, v1, high), P(u1 + o, v1, high)];
  if (side === 'u-') c = [P(u1 + over, v1 + o, low), P(u1 + over, v0 - o, low), P(u0, v0 - o, high), P(u0, v1 + o, high)];
  if (side === 'u+') c = [P(u0 - over, v0 - o, low), P(u0 - over, v1 + o, low), P(u1, v1 + o, high), P(u1, v0 - o, high)];
  slab(m, ...c, look.roof, look.roofColor, look);
  // wall wedges that close the ends under the slope; the lower wall stops at `eave`
  const eave = high - depth * k;
  const w = (p, q, t) => m.face([p, q, t], [[0, eave], [depth, eave], [depth, high]], look.wall, look.wallColor);
  if (side === 'v-') { w(P(u1, v1, eave), P(u1, v0, eave), P(u1, v0, high - 0.05)); w(P(u0, v0, eave), P(u0, v1, eave), P(u0, v0, high - 0.05)); }
  if (side === 'v+') { w(P(u1, v1, eave), P(u1, v0, eave), P(u1, v1, high - 0.05)); w(P(u0, v0, eave), P(u0, v1, eave), P(u0, v1, high - 0.05)); }
  if (side === 'u-') { w(P(u0, v1, eave), P(u1, v1, eave), P(u0, v1, high - 0.05)); w(P(u1, v0, eave), P(u0, v0, eave), P(u0, v0, high - 0.05)); }
  if (side === 'u+') { w(P(u0, v1, eave), P(u1, v1, eave), P(u1, v1, high - 0.05)); w(P(u1, v0, eave), P(u0, v0, eave), P(u1, v0, high - 0.05)); }
  return eave;
}

/** Soft gray-green glass, lighter where it catches the sky. Both atlases
 * have fabric at the left of the curtain tile. The older curtains part
 * near the sill, so sample higher up to avoid a hard black triangle. */
export function mutedPane(m, w, s0, s1, y0, y1, off, bottom = .53, ao = 1) {
  const low = rgb(0x485353), high = rgb(0x87969b);
  const vertex = (s, y, u, v, tint) => m.v(...w.at(s, y, off), w.n[0], 0, w.n[1], u, v, L.window, tint, ao);
  const a = vertex(s0, y0, .016, bottom, low), b = vertex(s1, y0, .1, bottom, low);
  const c = vertex(s1, y1, .1, .965, high), d = vertex(s0, y1, .016, .965, high);
  m.t(a, b, c); m.t(a, c, d);
}

/** Round or oval attic opening, measured on the wall of a gable. */
export function gableLight(m, w, s, y, rx, ry, trim, inside) {
  for (const [size, off, color] of [[1, .1, trim], [.77, .15, inside]]) {
    const points = Array.from({ length: 16 }, (_, i) => {
      const a = i * Math.PI / 8;
      return w.at(s + size * rx * Math.cos(a), y + size * ry * Math.sin(a), off);
    });
    m.face(points, points.map(() => [0, 0]), L.paint, color);
  }
}

/** Double-hung window with casing, sill, meeting rail and glazing bars. */
export function sash(m, w, s, y, wide, high, { trim, bars = 2, glass = 'curtains', hood = false, off = 0, frame = trim, plain = false, ao = 1 } = {}) {
  const a = s - wide / 2, b = s + wide / 2, t = y + high;
  if (glass === 'screen') mutedPane(m, w, a, b, y, t, off + .03, .73, ao);
  else {
    const [gu, gv] = GLASS[glass];
    w.quad(m, a, b, y, t, off + 0.03, L.window, [1, 1, 1], 1, [[gu, gv], [gu + 0.5, gv], [gu + 0.5, gv + 0.5], [gu, gv + 0.5]].map(([p, q]) => [p * 8, q * 8]));
  }
  const e = off + 0.06, q = (s0, s1, y0, y1, o = e, c = frame) => w.quad(m, s0, s1, y0, y1, o, L.paint, c);
  q(a, b, y + high * 0.485, y + high * 0.525);
  if (bars > 1) { q(s - 0.05, s + 0.05, y, t); }
  if (bars > 2) { q(a, b, y + high * 0.24, y + high * 0.265); q(a, b, y + high * 0.74, y + high * 0.765); }
  q(a, a + 0.12, y, t); q(b - 0.12, b, y, t); q(a, b, t - 0.13, t); q(a, b, y, y + 0.17);
  if (plain) return;
  const c = 0.36, d = 0.13;
  w.block(m, a - c, a, y - 0.05, t, d, L.paint, trim, off, { under: false });
  w.block(m, b, b + c, y - 0.05, t, d, L.paint, trim, off, { under: false });
  w.block(m, a - c - 0.08, b + c + 0.08, t, t + 0.46, d + 0.05, L.paint, trim, off);
  w.block(m, a - c - 0.12, b + c + 0.12, y - 0.24, y - 0.02, d + 0.16, L.paint, trim, off);
  if (hood) { w.block(m, a - c - 0.25, b + c + 0.25, t + 0.46, t + 0.72, 0.62, L.paint, trim, off); }
}

export function door(m, w, s, y, wide, high, { trim, color = rgb(0x5a3d2b), light = true, transom = 0, off = 0, double = false } = {}) {
  const a = s - wide / 2, b = s + wide / 2, t = y + high;
  w.quad(m, a, b, y, t, off + 0.04, L.paint, color);
  const pane = (s0, s1, y0, y1) => w.quad(m, s0, s1, y0, y1, off + 0.07, L.window, [1, 1, 1], 1, [[0.1, 0.1], [0.4, 0.1], [0.4, 0.4], [0.1, 0.4]].map(([p, q]) => [p * 8, q * 8]));
  const leaf = (s0, s1) => {
    const g = shade(color, 0.72), i = (s1 - s0) * 0.17;
    if (light) pane(s0 + i, s1 - i, y + high * 0.46, t - high * 0.08); else w.quad(m, s0 + i, s1 - i, y + high * 0.5, t - high * 0.07, off + 0.055, L.paint, g);
    w.quad(m, s0 + i, s1 - i, y + high * 0.08, y + high * 0.4, off + 0.055, L.paint, g);
  };
  if (double) { leaf(a, s); leaf(s, b); w.quad(m, s - 0.03, s + 0.03, y, t, off + 0.06, L.paint, shade(color, 0.4)); } else leaf(a, b);
  if (transom) { pane(a, b, t + 0.12, t + transom); }
  const u = t + (transom || 0), c = 0.36, d = 0.13;
  w.block(m, a - c, a, y, u, d, L.paint, trim, off, { under: false }); w.block(m, b, b + c, y, u, d, L.paint, trim, off, { under: false });
  w.block(m, a - c - 0.08, b + c + 0.08, u, u + 0.48, d + 0.05, L.paint, trim, off);
}

/** Boarded barn or freight door, with strap braces. */
export function barnDoor(m, w, s, y, wide, high, { color, trim, sliding = false, layer = L.batten, off = 0 } = {}) {
  const a = s - wide / 2, b = s + wide / 2;
  w.block(m, a, b, y, y + high, 0.12, layer, color, off, { under: false });
  const e = off + 0.15, leafs = wide > 6 && !sliding ? [[a, s - 0.04], [s + 0.04, b]] : [[a, b]];
  for (const [p, q] of leafs) {
    for (const h of [0.03, 0.47, 0.9]) w.quad(m, p + 0.1, q - 0.1, y + high * h, y + high * h + 0.55, e, L.paint, trim);
    w.quad(m, p, p + 0.42, y, y + high, e + 0.01, L.paint, trim); w.quad(m, q - 0.42, q, y, y + high, e + 0.01, L.paint, trim);
  }
  if (sliding) w.block(m, a - 0.4, b + wide * 0.7, y + high + 0.05, y + high + 0.32, 0.34, L.paint, shade(trim, 0.55), off);
  else w.block(m, a - 0.3, b + 0.3, y + high, y + high + 0.42, 0.2, L.paint, trim, off);
}

/** Evenly spaced positions along a wall. */
export function spaced(len, gap, margin) {
  const n = Math.max(0, Math.round((len - 2 * margin) / gap) + (len > 2 * margin + 1 ? 1 : 0));
  if (n <= 0) return len > 5 ? [len / 2] : [];
  if (n === 1) return [len / 2];
  const out = []; for (let i = 0; i < n; i++) out.push(margin + ((len - 2 * margin) * i) / (n - 1));
  return out;
}

/** Turned porch post with a bracketed head. */
export function post(m, x, z, y0, y1, color, r = 0.2, plain = false) {
  if (plain) { m.beam([x, y0, z], [x, y1, z], r * 1.9, L.paint, color); return; }
  m.beam([x, y0, z], [x, y0 + 1.1, z], r * 2.2, L.paint, color);
  m.cylinder(x, z, y0 + 1.1, y1 - 1.3, r * 1.05, r * 0.8, 6, L.paint, color, { cap: false });
  m.beam([x, y1 - 1.3, z], [x, y1, z], r * 2.2, L.paint, color);
}

export function chimney(m, x, z, y0, y1, w = 1.7, color = [1, 1, 1], angle = 0) {
  const f = new Frame(angle, x, z), h = w / 2;
  m.prism(f.rect([-h, -h, h, h]), y0, y1, L.brick, color, { topLayer: L.paint, topColor: [0.12, 0.11, 0.1] });
  m.prism(f.rect([-h - 0.16, -h - 0.16, h + 0.16, h + 0.16]), y1 - 0.75, y1 - 0.25, L.brick, shade(color, 0.92), { topColor: shade(color, 0.6) });
}

/** Pointed church window measured over its casing. The bars part in a Y under the head. */
export function lancet(m, w, s, y, wide, high, { trim, bars = trim, casing = .38, rise = wide * .68, sill = true } = {}) {
  const spring = y + high - rise;
  // Each side of the head is an arc centred on the spring line.
  const side = (half, up) => {
    const r = (half * half + up * up) / (2 * half), end = Math.asin(Math.min(1, up / r));
    return Array.from({ length: 7 }, (_, i) => [half - r + r * Math.cos(end * i / 6), spring + r * Math.sin(end * i / 6)]);
  };
  const half = wide / 2 - casing, inner = side(half, rise - casing * 1.25), outer = side(wide / 2, rise);
  const glass = [[-half, y], [half, y], ...inner, ...inner.slice(0, -1).reverse().map(([u, v]) => [-u, v])];
  m.face(glass.map(([u, v]) => w.at(s + u, v, .03)), glass.map(([u, v]) => [(u / wide + .5) * 3.6 + .2, (v - y) / high * 3.6 + .2]), L.window, [1, .97, .9]);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const q = [outer[i], outer[i + 1], inner[i + 1], inner[i]].map(([u, v]) => [s + k * u, v]);
      if (k < 0) q.reverse();
      m.face(q.map(([u, v]) => w.at(u, v, .12)), q, L.paint, trim);
    }
    const a = k < 0 ? -wide / 2 : half;
    w.block(m, s + a, s + a + casing, y, spring, .12, L.paint, trim, 0, { under: false });
    m.beam(w.at(s, spring - .1, .06), w.at(s + k * half * .62, spring + (rise - casing) * .5, .06), .11, L.paint, bars, .05);
  }
  w.quad(m, s - .06, s + .06, y, spring, .06, L.paint, bars);
  for (const h of [spring - .08, (y + spring) / 2]) w.quad(m, s - half, s + half, h, h + .1, .06, L.paint, bars);
  if (sill) w.block(m, s - wide / 2 - .1, s + wide / 2 + .1, y - .22, y, .26, L.paint, trim);
}

/** One side of an open bell stage: a thin wall with a round or flattened arch cut through it. */
export function archway(m, w, y0, y1, { wide, sill, spring, rise = wide / 2, thick = .45, center = w.len / 2, layer, color, lining = shade(color, .8), trim = null }) {
  const a = center - wide / 2, b = center + wide / 2, n = 10;
  const arc = Array.from({ length: n + 1 }, (_, i) => [center - wide / 2 * Math.cos(Math.PI * i / n), spring + rise * Math.sin(Math.PI * i / n)]);
  const panel = p => {
    m.face(p.map(([s, y]) => w.at(s, y)), p, layer, color);
    m.face(p.map(([s, y]) => w.at(s, y, -thick)).reverse(), p.slice().reverse(), L.paint, lining, .6);
  };
  panel([[0, y0], [a, y0], [a, y1], [0, y1]]);
  panel([[b, y0], [w.len, y0], [w.len, y1], [b, y1]]);
  if (sill > y0) panel([[a, y0], [b, y0], [b, sill], [a, sill]]);
  for (let i = 0; i < n; i++) panel([arc[i], arc[i + 1], [arc[i + 1][0], y1], [arc[i][0], y1]]);
  const edge = [[a, sill], ...arc, [b, sill], [a, sill]];
  for (let i = 0; i + 1 < edge.length; i++) {
    const [p, q] = [edge[i], edge[i + 1]];
    m.face([w.at(...p), w.at(...p, -thick), w.at(...q, -thick), w.at(...q)], [[0, p[1]], [thick, p[1]], [thick, q[1]], [0, q[1]]], L.paint, trim || color, .8);
    if (trim && i + 2 < edge.length) m.beam(w.at(...p, .05), w.at(...q, .05), .2, L.paint, trim, .12);
  }
}

/** Projecting eave around a tower: a pale edge, a shaded soffit and a shallow cap where a wall continues above. */
export function eave(m, f, r, y, out, look, { cap = out * .5, thick = .3 } = {}) {
  const ring = (by, h) => f.rect([r[0] - by, r[1] - by, r[2] + by, r[3] + by]).map(([x, z]) => [x, h, z]);
  const lip = ring(out, y), low = ring(out, y - thick), top = ring(0, y + cap), wall = ring(0, y - thick);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, long = Math.hypot(lip[j][0] - lip[i][0], lip[j][2] - lip[i][2]), uv = h => [[long, 0], [0, 0], [0, h], [long, h]];
    m.face([low[j], low[i], lip[i], lip[j]], uv(thick), L.paint, look.edge || look.trim);
    if (cap) m.face([lip[j], lip[i], top[i], top[j]], uv(out), look.roof, look.roofColor);
    m.face([wall[j], wall[i], low[i], low[j]], uv(out), L.paint, shade(look.soffit || look.trim, .7), .5);
  }
}

/** Eight-sided spire growing out of a square eave. Rings are [height, half width, corner], where a corner of 1
 *  is square and .414 a regular octagon. `split` turns the octagon to put an edge up the middle of each side. */
export function spire(m, x, z, rings, look, split = false) {
  const at = ([y, a, k]) => (split
    ? [[1, 0], [k, k], [0, 1], [-k, k], [-1, 0], [-k, -k], [0, -1], [k, -k]]
    : [[1, -k], [1, k], [k, 1], [-k, 1], [-1, k], [-1, -k], [-k, -1], [k, -1]]).map(([u, v]) => [x + u * a, y, z + v * a]);
  let low = at(rings[0]), up = 0;
  for (const ring of rings.slice(1)) {
    const top = at(ring), rise = Math.hypot(top[0][1] - low[0][1], top[0][0] - low[0][0]);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, wide = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]), a = wide(low[i], low[j]) / 2, b = wide(top[i], top[j]) / 2;
      const p = a < .01 ? [[low[i], 0, up], [top[i], b, up + rise], [top[j], -b, up + rise]] : [[low[j], -a, up], [low[i], a, up], [top[i], b, up + rise], [top[j], -b, up + rise]];
      m.face(p.map(q => q[0]), p.map(q => [q[1] + i * 3, q[2]]), look.roof, look.roofColor);
    }
    low = top; up += rise;
  }
}

/** Ball on a spire. */
export function ball(m, x, z, y, r, color) {
  for (let i = 0; i < 6; i++) {
    const [a, b] = [i, i + 1].map(k => (k / 6 - .5) * Math.PI);
    m.cylinder(x, z, y + r * Math.sin(a), y + r * Math.sin(b), r * Math.cos(a), r * Math.cos(b), 12, L.paint, color, { cap: false });
  }
}

/** A hanging bell, with a flared lip and a clapper visible underneath. */
export function bell(m, x, z, lip, radius, beam) {
  const metal = rgb(0x594932);
  m.cylinder(x, z, lip - .32 * radius, beam, .16, .16, 8, L.paint, metal);
  for (const [a, b, r, s] of [[0, .14, 1, .97], [.14, .45, .97, .68], [.45, 1.25, .68, .48], [1.25, 1.45, .48, .17]]) {
    m.cylinder(x, z, lip + radius * a, lip + radius * b, r * radius, s * radius, 16, L.paint, metal, { cap: false });
  }
}

/** Moulding that runs along neighbouring walls, from left to right, and meets in a mitre at each corner. */
export function ledge(m, list, y0, y1, out, layer, color, { back = 0, under = true } = {}) {
  const line = d => [...list, null].map((w, i) => {
    const p = list[i - 1], one = w || p, two = p || w, [x, z] = w ? w.q : p.plan(p.len, 0), k = d / (1 + one.n[0] * two.n[0] + one.n[1] * two.n[1]);
    return [x + (one.n[0] + two.n[0]) * k, z + (one.n[1] + two.n[1]) * k];
  });
  const front = line(out), rear = line(back);
  for (let i = 0; i < list.length; i++) m.prism([front[i], front[i + 1], rear[i + 1], rear[i]], y0, y1, layer, color, { bottom: under });
}

/** Box cornice with brackets across a wall. */
export function cornice(m, w, s0, s1, y, h, d, color, { brackets = 3, off = 0, accent = shade(color, 0.86), layer = L.paint } = {}) {
  w.block(m, s0 - d * 0.7, s1 + d * 0.7, y - h * 0.34, y, d, layer, color, off);
  w.block(m, s0 - d * 0.45, s1 + d * 0.45, y - h * 0.5, y - h * 0.34, d * 0.72, layer, accent, off);
  w.block(m, s0, s1, y - h, y - h * 0.86, 0.22, layer, color, off);
  if (brackets) {
    const n = Math.max(2, Math.round((s1 - s0) / brackets) + 1);
    for (let i = 0; i < n; i++) { const s = s0 + 0.35 + ((s1 - s0 - 0.7) * i) / (n - 1); w.block(m, s - 0.17, s + 0.17, y - h * 0.94, y - h * 0.48, d * 0.52, layer, accent, off); }
  }
}

export { Frame, Wall, walls, clockwise, bounds, clamp };
