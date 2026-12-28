// Windows, doors and shopfronts of 2026. Walls are flat, and these pieces stand a few inches proud of them.
import { shade, rgb } from '../kit.js';
import { SKIN as S } from './looks.js';

const PANE = { curtains: [0, .5], blinds: [.5, .5], dark: [0, 0], goods: [.5, 0] }, CLEAR = [1, 1, 1];
export const VINYL = rgb(0xf5f5f2), BRONZE = rgb(0x3b3531), SILVER = rgb(0xb4b9bb), CEMENT = [.93, .92, .9];

/** Glass with a room behind it. Wide shop windows repeat the room every eight feet, turned round every other time. */
export function pane(m, w, s0, s1, y0, y1, off = .02, what = 'dark') {
  // Muted gray-green behind a fine screen, lighter where it catches the sky.
  if (what === 'screen') {
    const low = rgb(0x485353), high = rgb(0x87969b);
    const vertex = (s, y, u, v, tint) => m.v(...w.at(s, y, off), w.n[0], 0, w.n[1], u, v, S.window, tint);
    // Use only the fabric at the left edge of the curtain tile so the
    // narrow sashes don't each repeat a whole pair of bright curtains.
    const a = vertex(s0, y0, .016, .53, low), b = vertex(s1, y0, .1, .53, low);
    const c = vertex(s1, y1, .1, .965, high), d = vertex(s0, y1, .016, .965, high);
    m.t(a, b, c); m.t(a, c, d);
    return;
  }
  const [u, v] = PANE[what], n = Math.max(1, Math.round((s1 - s0) / 8.5)), k = (s1 - s0) / n, e = .012;
  for (let i = 0; i < n; i++) w.quad(m, s0 + i * k, s0 + (i + 1) * k, y0, y1, off, S.window, CLEAR, 1, (i % 2 ? [[1, 0], [0, 0], [0, 1], [1, 1]] : flat).map(([p, q]) => [(u + e + p * (.5 - 2 * e)) * 8, (v + e + q * (.5 - 2 * e)) * 8]));
}
const flat = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** A flat frame round an opening, with its edges toward the glass and the wall. `sill` false leaves the bottom open, as for a door. */
export function ring(m, w, a, b, y, t, k, off, c, { sill = true, from = 0 } = {}) {
  const q = (s0, s1, y0, y1) => w.quad(m, s0, s1, y0, y1, off, S.paint, c), P = (s, h, o) => w.at(s, h, o), f = (...p) => m.face(p, flat, S.paint, c, .92), low = sill ? y - k : y;
  q(a - k, b + k, t, t + k); if (sill) q(a - k, b + k, y - k, y); q(a - k, a, y, t); q(b, b + k, y, t);
  f(P(a, y, off), P(a, y, from), P(a, t, from), P(a, t, off)); f(P(b, y, from), P(b, y, off), P(b, t, off), P(b, t, from)); f(P(a, t, from), P(b, t, from), P(b, t, off), P(a, t, off));
  if (sill) f(P(a, y, off), P(b, y, off), P(b, y, from), P(a, y, from));
  f(P(a - k, low, from), P(a - k, low, off), P(a - k, t + k, off), P(a - k, t + k, from)); f(P(b + k, low, off), P(b + k, low, from), P(b + k, t + k, from), P(b + k, t + k, off)); f(P(a - k, t + k, off), P(b + k, t + k, off), P(b + k, t + k, from), P(a - k, t + k, from));
}
/** A vinyl window: double-hung, sliding, a wide picture window with narrow sides, or one fixed pane. */
export function sash(m, w, s, y, wide, high, { trim = VINYL, frame = VINYL, style = 'hung', glass = 'curtains', shutters = null } = {}) {
  const a = s - wide / 2, b = s + wide / 2, t = y + high, bar = (s0, s1, y0, y1, o = .06) => w.quad(m, s0, s1, y0, y1, o, S.paint, frame);
  if (style === 'picture') { const k = wide * .24; pane(m, w, a, a + k, y, t, .02, glass); pane(m, w, a + k, b - k, y, t, .02, glass); pane(m, w, b - k, b, y, t, .02, glass); for (const q of [a + k, b - k]) bar(q - .09, q + .09, y, t); } else pane(m, w, a, b, y, t, .02, glass);
  bar(a, a + .12, y, t); bar(b - .12, b, y, t); bar(a, b, t - .12, t); bar(a, b, y, y + .14);
  if (style === 'hung') bar(a, b, y + high * .49, y + high * .49 + .13, .075); if (style === 'slider') bar(s - .07, s + .07, y, t, .075);
  ring(m, w, a, b, y, t, .27, .13, trim);
  if (shutters) for (const q of [a - .3 - 1.15, b + .3]) { w.block(m, q, q + 1.15, y - .2, t + .2, .1, S.paint, shutters, 0, { under: false }); for (let i = 0; i < 2; i++) w.quad(m, q + .14, q + 1.01, y + high * (.03 + i * .5), y + high * (.45 + i * .5), .112, S.lap, shade(shutters, .86)); }
}
export function door(m, w, s, y, { wide = 3, high = 6.75, color = VINYL, trim = VINYL, glass = 'half', twin = false } = {}) {
  const leaf = (a, b) => {
    const t = y + high, i = (b - a) * .15, g = shade(color, .84); w.quad(m, a, b, y, t, .05, S.paint, color);
    if (glass === 'full') pane(m, w, a + .22, b - .22, y + .75, t - .3, .07, 'dark'); else if (glass === 'half') { pane(m, w, a + i, b - i, y + high * .5, t - .55, .07, 'dark'); w.quad(m, a + i, b - i, y + .6, y + high * .41, .062, S.paint, g); } else for (const [p, q] of [[.09, .42], [.5, .9]]) w.quad(m, a + i, b - i, y + high * p, y + high * q, .062, S.paint, g);
    w.block(m, b - .34, b - .2, y + 3.1, y + 3.3, .16, S.paint, [.62, .58, .48], .05, { under: false });
  };
  if (twin) { leaf(s - wide, s - .02); leaf(s + .02, s + wide); ring(m, w, s - wide, s + wide, y, y + high, .28, .14, trim, { sill: false }); } else { leaf(s - wide / 2, s + wide / 2); ring(m, w, s - wide / 2, s + wide / 2, y, y + high, .28, .14, trim, { sill: false }); }
}
/** An overhead door in four sections of raised panels, some with a row of lights along the top. */
export function overhead(m, w, s, y, wide, high, { color = VINYL, trim = VINYL, lights = false } = {}) {
  const a = s - wide / 2, b = s + wide / 2, n = Math.max(2, Math.round(wide / 2)), rows = Math.max(4, Math.round(high / 1.85));
  w.quad(m, a, b, y, y + high, .03, S.door, color, [.8, .8, 1, 1], [[0, 0], [n * 2, 0], [n * 2, rows * 2], [0, rows * 2]]);
  if (lights) { const k = wide / n, h = high / rows, row = rows > 4 ? rows - 3 : rows - 1; for (let i = 0; i < n; i++) if (rows < 5 || i % 2) pane(m, w, a + k * (i + .16), a + k * (i + .84), y + h * (row + .24), y + h * (row + .78), .05, 'dark'); }
  ring(m, w, a, b, y, y + high, .3, .14, trim, { sill: false });
}
/** Concrete steps with an iron rail. */
export function stoop(m, w, s, floor, ground, { wide = 4.6, deep = 3.6, rail = true } = {}) {
  const up = floor - ground; if (up < .3) return;
  const n = Math.max(1, Math.round(up / .62)), rise = up / n, a = s - wide / 2, b = s + wide / 2, iron = [.16, .16, .17];
  w.block(m, a, b, ground - .6, floor - .08, deep, S.concrete, CEMENT, 0, { under: false, ao: .9 });
  for (let i = 1; i < n; i++) w.block(m, a, b, ground - .6, floor - .08 - i * rise, .95, S.concrete, CEMENT, deep + (i - 1) * .95, { under: false, ao: .86 });
  if (rail && up > 1.5) for (const q of [a + .18, b - .18]) { const end = deep + (n - 1) * .95 - .3; for (const [d, h] of [[.4, 0], [deep - .2, 0], [end, up - rise]]) m.beam(w.at(q, floor - h - .1, d), w.at(q, floor - h + 2.85, d), .1, S.paint, iron); m.beam(w.at(q, floor + 2.85, .4), w.at(q, floor + 2.85, deep - .2), .12, S.paint, iron); m.beam(w.at(q, floor + 2.85, deep - .2), w.at(q, floor - up + rise + 2.85, end), .12, S.paint, iron); }
}
/** Plate glass in metal frames from a low base, with a glass door in it. */
export function shopfront(m, w, s0, s1, y, top, { frame = SILVER, base = CEMENT, baseLayer = S.paint, at = .5, twin = false, glass = 'goods', low = 1.7, panel = 5.2, door: way = true } = {}) {
  const wide = twin ? 6.2 : 3.3, mid = s0 + (s1 - s0) * at, a = mid - wide / 2, b = mid + wide / 2, head = Math.min(top - .4, y + 7.1), bar = (p, q, y0, y1, o = .1) => w.quad(m, p, q, y0, y1, o, S.paint, frame);
  for (const [p, q] of way ? [[s0, a], [b, s1]] : [[s0, s1]]) {
    if (q - p < .8) continue;
    w.block(m, p, q, y - .3, y + low, .16, baseLayer, base, 0, { under: false, ao: .9 }); pane(m, w, p, q, y + low, top, .03, glass);
    const n = Math.max(1, Math.round((q - p) / panel)); for (let i = 0; i <= n; i++) { const c = p + (q - p) * i / n; bar(Math.max(p, c - .09), Math.min(q, c + .09), y + low, top); }
    bar(p, q, y + low, y + low + .16); bar(p, q, top - .16, top);
  }
  if (!way) return;
  pane(m, w, a, b, y + .1, top, .03, glass); bar(a, b, head, head + .22); bar(a, b, y, y + .75); for (const q of [a, b - .2]) bar(q, q + .2, y, top); bar(a, b, top - .16, top); if (twin) bar(mid - .16, mid + .16, y, head);
  for (const q of twin ? [mid - .5, mid + .5] : [b - .5]) w.block(m, q - .05, q + .05, y + 2.9, y + 4.3, .12, S.paint, shade(frame, .8), .1, { under: false });
}
/** A sloping awning of cloth, metal or shingles over the walk. */
export function awning(m, w, s0, s1, y0, y1, out, layer, color, { valance = .7 } = {}) {
  const A = (s, h, o) => w.at(s, h, o), l = Math.hypot(out, y1 - y0), dark = shade(color, .6);
  m.face([A(s0, y0, out), A(s1, y0, out), A(s1, y1, .05), A(s0, y1, .05)], [[s0, 0], [s1, 0], [s1, l], [s0, l]], layer, color); m.face([A(s0, y1, .04), A(s1, y1, .04), A(s1, y0, out - .04), A(s0, y0, out - .04)], [[s0, l], [s1, l], [s1, 0], [s0, 0]], S.paint, dark, .55);
  m.face([A(s0, y0 - valance, out), A(s1, y0 - valance, out), A(s1, y0, out), A(s0, y0, out)], [[s0, 0], [s1, 0], [s1, valance], [s0, valance]], S.paint, shade(color, .92)); m.face([A(s1, y0 - valance, out - .03), A(s0, y0 - valance, out - .03), A(s0, y0, out - .03), A(s1, y0, out - .03)], flat, S.paint, dark, .6);
  m.face([A(s0, y0 - valance, 0), A(s0, y0 - valance, out), A(s0, y0, out), A(s0, y1, 0)], flat, S.paint, shade(color, .85)); m.face([A(s1, y0 - valance, out), A(s1, y0 - valance, 0), A(s1, y1, 0), A(s1, y0, out)], flat, S.paint, shade(color, .85));
}
