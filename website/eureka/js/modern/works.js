// What stands in 2026 besides buildings: the water tower, tanks, grain bins, piers, poles and lights. All are measured; their fittings are imagined.
// The flag at City Hall and the two welcome signs are newer than the photograph, so their places and looks are guesses.
import { Cuts, Frame, Wall, rgb, shade } from '../kit.js';
import { bulk, drum, post } from '../things.js';
import { SKIN as S } from './looks.js';

const WHITE = [.95, .95, .94], STEEL = [.80, .81, .82], GALV = [.93, .94, .95], POLE = [.62, .64, .65], WOOD = [.45, .39, .33], DEG = Math.PI / 180;

/** A round body from rings of [radius, height]. */
function turned(m, x, z, rings, sides, layer, color, ao = 1) { for (let i = 1; i < rings.length; i++) m.cylinder(x, z, rings[i - 1][1], rings[i][1], Math.max(.02, rings[i - 1][0]), Math.max(.02, rings[i][0]), sides, layer, color, { cap: false, ao0: ao }); }
const circle = (x, z, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r]);

export const make = {
  tank(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), r = f.across / 2, bin = f.name === 'Grain bin', h = f.height, top = (f.top || h + r * .12), color = bin ? GALV : /Oil/.test(f.name) ? [.90, .90, .87] : WHITE;
    m.cylinder(x, z, y - 1, y + .5, r + .6, r + .6, 24, S.concrete, [.93, .92, .9]);
    m.cylinder(x, z, y + .5, y + h, r, r, 28, bin ? S.bin : S.paint, color, { cap: false, ao0: .85 });
    if (bin) { m.cylinder(x, z, y + h - .1, y + top - .9, r + .25, 1.5, 28, S.seam, [.96, .96, .97], { cap: false }); m.cylinder(x, z, y + top - 1, y + top, 1.5, 1.3, 12, S.seam, STEEL); m.beam([x + r + .5, y + .5, z], [x + r + .5, y + h, z], 1.3, S.paint, [.70, .71, .72], .12); m.beam([x + r + .3, y + h, z], [x + 1.6, y + top - .4, z], 1.1, S.paint, [.70, .71, .72], .1); m.prism(new Frame(.6, x, z).rect([r - .2, -1.3, r + .16, 1.3]), y + .6, y + 6.4, S.paint, [.84, .85, .85]); }
    else { turned(m, x, z, [[r, y + h], [r * .7, y + h + (top - h) * .6], [.05, y + top]], 28, S.paint, shade(color, .97)); m.beam([x + r + .5, y, z], [x + r + .5, y + h + 2.6, z], 1.3, S.paint, [.70, .71, .72], .12); for (const q of [.33, .66, 1]) m.cylinder(x, z, y + h * q - .1, y + h * q + .1, r + .08, r + .08, 28, S.paint, shade(color, .86), { cap: false }); }
  },
  lying_tank(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), t = f.bearing * DEG, u = [Math.sin(t), -Math.cos(t)], v = [-u[1], u[0]], r = f.across / 2, mid = y + f.height - r, n = 18, half = f.long / 2, rings = [[-half, .02], [-half + .5, r * .62], [-half + 1.3, r * .94], [-half + 2, r], [half - 2, r], [half - 1.3, r * .94], [half - .5, r * .62], [half, .02]], c = WHITE;
    const at = ([s, k], i) => { const a = i / n * Math.PI * 2, p = Math.cos(a) * k; return [x + u[0] * s + v[0] * p, mid + Math.sin(a) * k, z + u[1] * s + v[1] * p]; };
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) { const q = [at(rings[j - 1], i), at(rings[j - 1], i + 1), at(rings[j], i + 1), at(rings[j], i)], flat = j === 1 ? [q[0], q[2], q[3]] : j === rings.length - 1 ? [q[0], q[1], q[2]] : q; m.face(flat, flat.map((_, k) => [k, k]), S.paint, c, Math.sin((i + .5) / n * Math.PI * 2) < -.3 ? .7 : 1); }
    for (const s of f.long > 20 ? [-.36, -.12, .12, .36] : [-.3, .3]) for (const e of [-1, 1]) m.beam([x + u[0] * s * f.long + v[0] * e * r * .72, y - .5, z + u[1] * s * f.long + v[1] * e * r * .72], [x + u[0] * s * f.long + v[0] * e * r * .6, mid - r * .5, z + u[1] * s * f.long + v[1] * e * r * .6], .6, S.paint, [.72, .72, .70]);
  },
  pier(m, f, ground) {
    const plank = [1.0, .98, .95], deck = (a, b, wide) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), fr = new Frame(Math.atan2(b[1] - a[1], b[0] - a[0]), ...a), top = Math.max(ground(...a), ground(...b)) + 2.4; m.prism(fr.rect([0, -wide / 2, l, wide / 2]), top - .5, top, S.wide, [.55, .48, .40], { topLayer: S.deck, topColor: plank, bottom: true }); for (let s = 2; s < l; s += 12) for (const e of [-wide / 2 + .3, wide / 2 - .3]) { const [x, z] = fr.from(s, e); m.beam([x, top - 9, z], [x, top + (f.width > 6 ? 3.4 : .3), z], .5, S.paint, [.46, .40, .33]); } if (f.width > 6) for (const e of [-wide / 2 + .3, wide / 2 - .3]) for (const h of [1.8, 3.4]) { const [x0, z0] = fr.from(0, e), [x1, z1] = fr.from(l, e); m.beam([x0, top + h, z0], [x1, top + h, z1], .3, S.paint, [.56, .49, .41]); } };
    for (let i = 1; i < f.line.length; i++) deck(f.line[i - 1], f.line[i], f.width); if (f.head) deck(...f.head, f.width);
  },
  reservoir(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), r = f.across / 2; m.cylinder(x, z, y - 1, y + f.height, r - .8, r - .8, 40, S.concrete, [.98, .97, .94], { cap: false, ao0: .7 }); m.cylinder(x, z, y + f.height - .5, y + f.height - .1, r, r, 40, S.paint, [.9, .9, .87], { cap: false }); m.cylinder(x, z, y + f.height - .1, y + f.top - 1, r, 1.2, 40, S.membrane, [.93, .94, .94], { cap: false }); m.cylinder(x, z, y + f.top - 1.2, y + f.top, 1.2, .5, 12, S.seam, STEEL);
  },
  steel_watertower(m, f, ground, signs) {
    const [x, z] = f.at, y = ground(x, z), R = f.across / 2, low = f.walk - 2, sky = [.93, .95, .96], n = 40;
    // a flattened bowl: the widest ring stands between the walk and the rim
    turned(m, x, z, [[2.4, y + low - 13], [6, y + low - 11.4], [R * .62, y + low - 6.6], [R * .88, y + low - 1.6], [R, y + low + 3.4], [R, y + f.rim - 1.5], [R * .93, y + f.rim + 1.6], [R * .72, y + f.rim + 5.8], [R * .4, y + f.height - 1.6], [2, y + f.height - .1]], n, S.paint, sky); m.cylinder(x, z, y + f.height - .3, y + f.height + 1.6, 1.8, 1.6, 12, S.paint, sky);
    m.cylinder(x, z, y - 1, y + low - 12.6, 2.1, 2.1, 16, S.paint, sky, { cap: false, ao0: .8 });
    const legs = f.legs.map((d) => [Math.sin(d * DEG), -Math.cos(d * DEG)]), at = ([u, v], h) => { const rings = [[0, f.leg_rings[0][1] + 1.5], ...f.leg_rings, [low + 2, R - .4]]; let i = 1; while (i < rings.length - 1 && h > rings[i][0]) i++; const [a, b] = [rings[i - 1], rings[i]], r = a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); return [x + u * r, y + h, z + v * r]; };
    for (const l of legs) { const s = [0, 28, 56, 84, low + 2]; for (let i = 1; i < s.length; i++) m.beam(at(l, s[i - 1] - (i === 1 ? 1 : 0)), at(l, s[i]), 1.7, S.paint, sky); const [cx, , cz] = at(l, 0); m.cylinder(cx, cz, ground(cx, cz) - 1, ground(cx, cz) + 1.2, 2.6, 2.4, 12, S.concrete, [.93, .92, .9]); }
    for (const [i, l] of legs.entries()) { const o = legs[(i + 1) % legs.length]; for (const h of [28, 56, 84]) m.beam(at(l, h), at(o, h), .8, S.paint, sky); for (const [a, b] of [[1, 28], [28, 56], [56, 84], [84, low]]) { m.beam(at(l, a), at(o, b), .2, S.paint, shade(sky, .8)); m.beam(at(o, a), at(l, b), .2, S.paint, shade(sky, .8)); } }
    const walk = f.walk_across / 2, w = y + f.walk, a = circle(x, z, walk, n), b = circle(x, z, R - .3, n); for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.face([[a[j][0], w, a[j][1]], [a[i][0], w, a[i][1]], [b[i][0], w, b[i][1]], [b[j][0], w, b[j][1]]], [[0, 0], [1, 0], [1, 1], [0, 1]], S.paint, shade(sky, .85)); m.face([[b[j][0], w - .1, b[j][1]], [b[i][0], w - .1, b[i][1]], [a[i][0], w - .1, a[i][1]], [a[j][0], w - .1, a[j][1]]], [[0, 0], [1, 0], [1, 1], [0, 1]], S.paint, shade(sky, .6), .6); for (const h of [1.8, 3.4]) m.beam([a[i][0], w + h, a[i][1]], [a[j][0], w + h, a[j][1]], .14, S.paint, sky); if (i % 2) m.beam([a[i][0], w, a[i][1]], [a[i][0], w + 3.4, a[i][1]], .14, S.paint, sky); }
    // “Eureka” on the north and west of the bowl
    const wide = 26, tall = f.rim - low - 5.4, uv = signs?.art('tower', 620, 150, (g, W, H) => signs.words(g, 'Eureka', W / 2, H / 2, W * .96, H * .98, '#1d2f55', { weight: 800, face: 'Georgia, serif' })); if (!uv) return;
    for (const face of [0, 270]) for (let i = 0; i < 12; i++) { const q = (k) => { const s = (k / 12 - .5) * wide / R + face * DEG; return [x + Math.sin(s) * (R + .12), z - Math.cos(s) * (R + .12)]; }, p0 = q(i), p1 = q(i + 1), u0 = uv[0] + (uv[2] - uv[0]) * (1 - (i + 1) / 12), u1 = uv[0] + (uv[2] - uv[0]) * (1 - i / 12), y0 = y + low + 3.9, y1 = y0 + tall; m.face([[p1[0], y0, p1[1]], [p0[0], y0, p0[1]], [p0[0], y1, p0[1]], [p1[0], y1, p1[1]]], [[u0 * 8, uv[3] * 8], [u1 * 8, uv[3] * 8], [u1 * 8, uv[1] * 8], [u0 * 8, uv[1] * 8]], 16, [1, 1, 1]); }
  },
  street_light(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), t = (f.toward || 0) * DEG, u = Math.sin(t), v = -Math.cos(t), high = 27, out = 7;
    m.cylinder(x, z, y - .5, y + .5, .8, .7, 10, S.concrete, [.9, .89, .87]); m.cylinder(x, z, y + .5, y + high, .33, .2, 8, S.paint, POLE); m.beam([x, y + high - .6, z], [x + u * out, y + high + 1.2, z + v * out], .22, S.paint, POLE); m.beam([x + u * (out - .4), y + high + 1.2, z + v * (out - .4)], [x + u * (out + 2.2), y + high + 1.3, z + v * (out + 2.2)], .9, S.paint, [.52, .54, .55], .34);
  },
  /** Floodlights over a ball field: two rows of lamps that look down at the grass. */
  light_mast(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, t = (f.toward || 0) * DEG, u = Math.sin(t), v = -Math.cos(t), wide = h > 60 ? 6.4 : 3.6;
    m.cylinder(x, z, y - .5, y + 1.6, 1.3, 1.2, 12, S.concrete, [.9, .89, .87]); m.cylinder(x, z, y + 1.6, y + h, .72, .36, 10, S.paint, GALV);
    for (const row of [h - 1.4, h - 5.2]) {
      m.beam([x - v * wide, y + row, z + u * wide], [x + v * wide, y + row, z - u * wide], .34, S.paint, POLE);
      for (let i = 0; i < (h > 60 ? 5 : 3); i++) { const s = (i / (h > 60 ? 4 : 2) - .5) * 2 * (wide - .7), a = x - v * s, b = z + u * s; m.beam([a + u * .3, y + row + .5, b + v * .3], [a + u * 1.6, y + row - .4, b + v * 1.6], 1.7, S.paint, [.80, .82, .83], 1.6); }
    }
  },
  /** A latticed mast on three legs. */
  mast(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, leg = (i, up) => { const a = i / 3 * Math.PI * 2, r = 2.6 - 1.7 * up / h; return [x + Math.cos(a) * r, y + up, z + Math.sin(a) * r]; };
    for (let i = 0; i < 3; i++) { m.beam(leg(i, -1), leg(i, h - 6), .3, S.paint, GALV); for (let k = 0; k < h - 14; k += 8) { m.beam(leg(i, k), leg(i + 1, k + 8), .16, S.paint, POLE); m.beam(leg(i, k + 8), leg(i + 1, k + 8), .16, S.paint, POLE); } }
    m.beam([x, y + h - 14, z], [x, y + h, z], .22, S.paint, GALV);
  },
  /** The flag of the United States on a steel pole. It stirs a little, so it hangs in folds. */
  flagpole(m, f, ground, signs) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, long = 5, tall = 3, n = 10, t = (f.toward || 0) * DEG, u = Math.sin(t), v = -Math.cos(t);
    m.cylinder(x, z, y - .5, y + .4, .9, .8, 12, S.concrete, [.9, .89, .87]); m.cylinder(x, z, y + .4, y + h, .2, .11, 10, S.paint, GALV); m.cylinder(x, z, y + h, y + h + .35, .16, .05, 8, S.paint, [.86, .74, .42]);
    const uv = signs?.art('flag', 190, 100, (g, W, H) => {
      for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#f2f0ea' : '#a9202f'; g.fillRect(-2, i * H / 13 - (i ? 0 : 2), W + 4, H / 13 + 3); }
      g.fillStyle = '#26305c'; g.fillRect(-2, -2, W * .4 + 2, H * 7 / 13 + 2); g.fillStyle = '#f2f0ea';
      for (let j = 0; j < 9; j++) for (let i = j % 2; i < 11; i += 2) { g.beginPath(); g.arc(W * .4 * (i + 1) / 12, H * 7 / 13 * (j + 1) / 10, 2, 0, 7); g.fill(); }
    }); if (!uv) return;
    const at = (k, up) => { const s = k / n * long, fold = Math.sin(k * 1.15 + up * .5) * .34 * (k / n), sag = (k / n) ** 1.6 * .8; return [x + u * (s + .15) * .93 - v * fold, y + h - .4 - tall * (1 - up) - sag, z + v * (s + .15) * .93 + u * fold]; };
    for (let k = 0; k < n; k++) { const q = [at(k, 0), at(k + 1, 0), at(k + 1, 1), at(k, 1)], [a, b] = [k, k + 1].map((i) => (uv[0] + (uv[2] - uv[0]) * i / n) * 8), c = [[a, uv[3] * 8], [b, uv[3] * 8], [b, uv[1] * 8], [a, uv[1] * 8]]; m.face(q, c, 16, [1, 1, 1]); m.face(q.slice().reverse(), c.slice().reverse(), 16, [.94, .94, .94]); }
  },
  /** A steel sign on two posts, turned to whoever drives in. */
  welcome_sign(m, f, ground, signs) {
    const [x, z] = f.at, t = f.toward * DEG, n = [Math.sin(t), -Math.cos(t)], u = [-n[1], n[0]], half = f.across / 2, end = (s, out = 0) => [x + u[0] * s + n[0] * out, z + u[1] * s + n[1] * out], y = Math.max(ground(...end(-half)), ground(...end(half))), base = y + f.height - f.across * .34;
    for (const s of [-half * .7, half * .7]) { const [a, b] = end(s, -.2); m.beam([a, ground(a, b) - 1, b], [a, y + f.height + .3, b], .42, S.paint, [.24, .25, .26]); }
    const front = new Wall(end(-half, .08), end(half, .08)); m.prism([end(-half), end(half), end(half, .08), end(-half, .08)], base, y + f.height, S.paint, [.17, .19, .21], { bottom: true });
    signs?.panel(m, front, .25, f.across - .25, base + .25, y + f.height - .25, .02, 'CITY OF EUREKA', { back: '#23303d', ink: '#f3f1ea', edge: '#f3f1ea', face: 'Georgia, serif' });
  },
  /** A wooden pole. Its crossarm lies across the line it shares with a neighbor. The wires are left out. */
  utility_pole(m, f, ground, signs, features) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, [u, v] = crossarm(f, features);
    m.cylinder(x, z, y - 1, y + h, .58, .36, 8, S.paint, WOOD, { ao0: .8 });
    for (const [down, half] of h > 44 ? [[1.6, 4.6], [6.4, 4.6]] : [[1.6, 4]]) { m.beam([x - u * half, y + h - down, z - v * half], [x + u * half, y + h - down, z + v * half], .36, S.paint, shade(WOOD, .92), .46); for (const s of [-.92, -.45, .45, .92]) m.cylinder(x + u * half * s, z + v * half * s, y + h - down + .2, y + h - down + .8, .14, .1, 6, S.paint, [.82, .84, .84]); }
  },
};

/** The way the arm of a utility pole points. */
const crossarm = (f, features) => (features.some((o) => o !== f && o.type === f.type && Math.abs(o.at[0] - f.at[0]) < 14 && Math.abs(o.at[1] - f.at[1]) < 700) ? [1, 0] : [0, 1]);

/** Measured from above, a post can come out a few feet off. None stands in the street. */
const POSTS = new Set(['street_light', 'utility_pole']);
const settled = (survey, streets) => survey.features.map((f) => (POSTS.has(f.type) ? { ...f, at: streets.aside(...f.at, 2.2) } : f));

/** What each of them is once a car hits it. A pier stays where it is. */
const thing = {
  street_light: ({ at: [x, z] }) => post(x, z, .6, 28, .18),
  utility_pole: (f, features) => { const { at: [x, z], height: h } = f, [dx, dz] = crossarm(f, features); return post(x, z, .6, h, h > 44 ? .4 : .3, { dx, dz, boxes: [[0, h / 2, 0, 1.1, h, 1.1], [0, h - (h > 44 ? 4 : 1.6), 0, 9, h > 44 ? 5.2 : .5, .4]] }); },
  light_mast: ({ at: [x, z], height }) => post(x, z, 1, height, .5),
  mast: ({ at: [x, z], height }) => post(x, z, 2.4, height, .5),
  flagpole: ({ at: [x, z], height }) => post(x, z, .5, height, .12),
  welcome_sign: ({ at: [x, z], toward, across, height }) => post(x, z, .4, height, .12, { dx: Math.cos(toward * DEG), dz: Math.sin(toward * DEG), half: across / 2, boxes: [[0, height / 2, 0, across, height, .6]] }),
  tank: (f) => drum(...f.at, f.across, f.top || f.height * 1.05),
  reservoir: (f) => drum(...f.at, f.across, f.height + 3),
  lying_tank: ({ at: [x, z], bearing, long, across, height }) => ({ x, z, dx: Math.sin(bearing * DEG), dz: -Math.cos(bearing * DEG), half: long / 2, width: across / 2, tall: height, mass: bulk(long, across, across), boxes: [[0, height - across / 2, 0, long, across * .9, across * .9], [0, height / 4, 0, long * .75, height / 2, across * .7]] }),
  /** A car meets the pipe or one of the legs. */
  steel_watertower: ({ at: [x, z], legs, leg_rings, across, walk, height }) => {
    const r = leg_rings[0][1] + 1.5, low = walk - 9;
    return post(x, z, r + 2.4, height, 1.5, {
      feet: [{ x, z, half: 2.1, width: 2.1 }, ...legs.map((d) => ({ x: x + Math.sin(d * DEG) * r, z: z - Math.cos(d * DEG) * r, half: 2.4, width: 2.4 }))],
      boxes: [[0, low / 2, 0, r * 1.5, low, r * 1.5], [0, (low + height) / 2, 0, across * .86, height - low, across * .86]],
    });
  },
};

/** Draw them all. Returns what a car can knock loose. */
export function works(m, survey, ground, signs, streets) {
  const features = settled(survey, streets), cuts = new Cuts(m);
  for (const f of features) {
    make[f.type]?.(m, f, ground, signs, features);
    if (thing[f.type]) cuts.take(thing[f.type](f, features));
    else cuts.skip();
  }
  return cuts;
}
