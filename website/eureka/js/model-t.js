// The Ford Model T touring car of the older surveys, on a 100-inch wheelbase. A car of December 1913 has the brass radiator, lamps and
// windshield frame of the Fords built until 1916, a dark blue body and the pale gray tires of before carbon black; one of 1921 is
// black all over, with the taller black radiator, crowned fenders and electric lamps of 1917 on, on black tires. It faces +x and stands
// on y = 0, with the middle of the wheelbase at the origin. Units are feet. The details are typical of the type, not of one car.
import { LAYER as L, rgb, shade } from './kit.js';
import { loft } from './figures.js';

const KEEP = .985, P = L.paint;
const BRASS = rgb(0xc29a52), NICKEL = rgb(0xb4b2aa), IRON = rgb(0x2b2926), WOOD = rgb(0x8d6a44), LEATHER = rgb(0x1f1c1a), CANVAS = rgb(0x262422), CORE = rgb(0x24211e), LENS = rgb(0xe2dccb);

/** Tires and wheels as figures.js draws them: pale gray rubber before about 1915, black after. */
export const tires = (year) => year && year < 1915 ? rgb(0xb9b2a4) : rgb(0x232221);

const box = (m, x0, x1, y0, y1, z0, z1, c) => { m.prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1, P, c, { bottom: true, ao0: KEEP, ao1: KEEP }); m.fill(); };
const bar = (m, a, b, w, c, h = w) => { m.beam(a, b, w, P, c, h); m.fill(); };

/** A curved sheet through [x, y] points (x rising) between z0 and z1, bulging `crown` feet in the middle, both sides painted. */
function sheet(m, path, z0, z1, crown, c, n = 5) {
  for (const face of [1, -1]) {
    const first = m.n;
    path.forEach(([x, y], i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
      for (let k = 0; k <= n; k++) {
        const t = k / n, bulge = crown * (1 - (2 * t - 1) ** 2), slope = crown * 4 * (1 - 2 * t) / (z1 - z0);
        const N = [nx * face, ny * face, -slope * face], q = Math.hypot(...N);
        m.v(x + nx * bulge, y + ny * bulge, z0 + (z1 - z0) * t, N[0] / q, N[1] / q, N[2] / q, i / 3, t, P, face > 0 ? c : shade(c, .6), KEEP);
      }
    });
    for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k < n; k++) {
      const p = first + i * (n + 1) + k, q = p + n + 1;
      if (face > 0 === z1 > z0) { m.t(p, p + 1, q); m.t(q, p + 1, q + 1); } else { m.t(p, q, p + 1); m.t(q, q + 1, p + 1); }
    }
  }
  m.fill();
}

/** Walls round a plan outline of [x, z] points, from y0 up to top(x), painted outside and in, with a rolled edge on top. */
function walls(m, outline, y0, top, outside, inside) {
  for (let i = 0; i + 1 < outline.length; i++) {
    const [ax, az] = outline[i], [bx, bz] = outline[i + 1], ta = top(ax), tb = top(bx), uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    m.face([[ax, ta, az], [bx, tb, bz], [bx, y0, bz], [ax, y0, az]], uv, P, outside, KEEP);
    m.face([[ax, y0, az], [bx, y0, bz], [bx, tb, bz], [ax, ta, az]], uv, P, inside, KEEP);
    m.beam([ax, ta, az], [bx, tb, bz], .09, P, shade(outside, 1.25), .09);
  }
  m.fill();
}

/** A lamp along x: body, rim and lens, its face at `x`. */
function lamp(m, x, y, z, r, body, rim) {
  loft(m, [[x - r * 1.2, y, z, r * .55], [x - r * .9, y, z, r * .92], [x - r * .2, y, z, r], [x, y, z, r * 1.04]], 12, P, body, KEEP, { across: [0, 0, 1] });
  loft(m, [[x - .01, y, z, r * 1.1], [x + .05, y, z, r * 1.1], [x + .07, y, z, r * .9]], 12, P, rim, KEEP, { across: [0, 0, 1] });
  loft(m, [[x + .06, y, z, r * .9], [x + .1, y, z, r * .6], [x + .11, y, z, r * .1]], 12, P, LENS, KEEP, { across: [0, 0, 1] });
}

export function modelT(m, year = 1921, still = true) {
  const brass = year < 1917, trim = brass ? BRASS : rgb(0x1b1a19), shine = brass ? BRASS : NICKEL;
  const paint = brass ? rgb(0x1c2539) : rgb(0x171716), black = rgb(0x141414), lining = rgb(0x2a2724);
  // chassis: frame rails, the transverse springs over both axles, radius rods, torque tube and rear axle
  for (const s of [-1, 1]) bar(m, [-4.95, 1.62, s * 1.12], [4.6, 1.62, s * 1.12], .12, IRON, .28);
  for (const x of [-4.15, 4.15]) {
    bar(m, [x, 1.25, -2.28], [x, 1.25, 2.28], .14, IRON, .16);
    for (let i = 0; i < 6; i++) { const a = (i / 6 - .5) * 2, b = ((i + 1) / 6 - .5) * 2; bar(m, [x, 2.0 - .42 * a * a, a * 1.35], [x, 2.0 - .42 * b * b, b * 1.35], .2, IRON, .1); }
  }
  for (const s of [-1, 1]) bar(m, [4.15, 1.25, s * 2.0], [2.2, 1.45, 0], .09, IRON);
  bar(m, [-4.15, 1.25, 0], [1.1, 1.5, 0], .3, IRON, .3);
  loft(m, [[-4.15, 1.25, -.5, .14], [-4.15, 1.25, -.22, .42], [-4.15, 1.25, .22, .42], [-4.15, 1.25, .5, .14]], 12, P, IRON, KEEP, { across: [1, 0, 0] });
  box(m, 1.9, 4.5, 1.55, 2.75, -.72, .72, IRON); // engine and its pan, seen from below and through the gaps
  // radiator: a polished brass shell until 1916, then a taller black one with a rounded top tank
  const rt = brass ? 3.82 : 4.02, hood = brass ? 3.62 : 3.82;
  box(m, 4.72, 4.98, 1.95, rt - .2, -1.04, -.88, trim); box(m, 4.72, 4.98, 1.95, rt - .2, .88, 1.04, trim);
  box(m, 4.72, 4.98, 1.95, 2.12, -.88, .88, trim);
  loft(m, [[4.85, rt - .2, -1.04, .05, .06], [4.85, rt - .2, -.92, .17, .14], [4.85, rt - .2, .92, .17, .14], [4.85, rt - .2, 1.04, .05, .06]], 10, P, trim, KEEP, { across: [0, 1, 0] });
  box(m, 4.74, 4.93, 2.12, rt - .3, -.88, .88, CORE);
  for (let y = 2.25; y < rt - .35; y += .14) bar(m, [4.94, y, -.86], [4.94, y, .86], .015, shade(CORE, 1.6), .04);
  loft(m, [[4.82, rt - .1, 0, .09], [4.82, rt + .05, 0, .09], [4.82, rt + .09, 0, .12], [4.82, rt + .13, 0, .05]], 10, P, shine, KEEP);
  bar(m, [4.98, 1.72, 0], [5.32, 1.72, 0], .07, IRON); bar(m, [5.32, 1.72, 0], [5.32, 1.42, .14], .06, IRON); // the crank
  // hood with its hinge down the middle, and the dash: varnished wood until 1916, then a black steel cowl
  const across = [[-1.0, 2.78], [-1.0, hood - .2], [-.9, hood - .06], [-.5, hood], [0, hood + .02], [.5, hood], [.9, hood - .06], [1.0, hood - .2], [1.0, 2.78]];
  for (let i = 0; i + 1 < across.length; i++) {
    const [za, ya] = across[i], [zb, yb] = across[i + 1], rise = brass ? 0 : .06;
    m.face([[2.05, ya + rise, za], [2.05, yb + rise, zb], [4.72, yb, zb], [4.72, ya, za]], [[0, 0], [1, 0], [1, 1], [0, 1]], P, paint, KEEP);
  }
  bar(m, [2.05, hood + .04 + (brass ? 0 : .06), 0], [4.72, hood + .04, 0], .05, shade(paint, 1.4), .03);
  if (brass) box(m, 1.9, 2.05, 2.55, 3.78, -1.62, 1.62, WOOD);
  else { box(m, 1.9, 2.05, 2.55, 3.95, -1.62, 1.62, paint); loft(m, [[1.95, 3.92, 0, 1.64, .08], [2.6, 3.86, 0, 1.25, .08], [3.0, 3.86, 0, 1.03, .04]], 12, P, paint, KEEP, { across: [0, 0, 1] }); }
  // fenders: nearly flat until 1916, crowned and beaded after; running boards between them
  const crown = brass ? .035 : .12, front = [[2.35, 1.62], [2.75, 2.24], [3.3, 2.64], [3.9, 2.8], [4.5, 2.75], [5.05, 2.52], [5.42, 2.22], [5.6, 2.0]], rear = [[-5.62, 2.05], [-5.42, 2.45], [-4.95, 2.86], [-4.2, 3.0], [-3.5, 2.88], [-2.88, 2.42], [-2.45, 1.62]];
  for (const s of [-1, 1]) {
    for (const path of [front, rear]) { sheet(m, path, s * 1.86, s * 2.84, crown, black); if (!brass) for (const z of [1.88, 2.82]) bar(m, [path[1][0], path[1][1] + .03, s * z], [path.at(-2)[0], path.at(-2)[1] + .03, s * z], .04, black); }
    box(m, -2.45, 2.35, 1.5, 1.62, s > 0 ? 1.62 : -2.6, s > 0 ? 2.6 : -1.62, black);
    for (let x = -2.2; x < 2.2; x += .25) bar(m, [x, 1.635, s * 1.72], [x, 1.635, s * 2.5], .05, rgb(0x3a3733), .02); // ribbed mat
    box(m, -2.45, 2.35, 1.62, 2.55, s > 0 ? 1.56 : -1.64, s > 0 ? 1.64 : -1.56, black); // splash apron under the body
    // the lamps: big brass ones with kerosene side lamps on the dash until 1916, black electric lamps after
    lamp(m, 4.9, 3.18, s * 1.38, brass ? .4 : .34, brass ? BRASS : black, shine);
    bar(m, [4.55, 3.18, s * 1.38], [4.55, 1.75, s * 1.15], .07, IRON);
    if (brass) { box(m, 1.98, 2.3, 3.55, 3.95, s * 1.64 - .14, s * 1.64 + .14, BRASS); loft(m, [[2.14, 3.95, s * 1.64, .14], [2.14, 4.12, s * 1.64, .1], [2.14, 4.2, s * 1.64, .03]], 8, P, BRASS, KEEP); }
  }
  // the touring body: straight sides with a rounded back, doors outlined in the panels, the back seat higher than the front
  const belt = (x) => x > -1.6 ? 3.72 : x > -2.1 ? 3.72 + (-1.6 - x) * .46 : 3.95;
  const corner = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; corner.push([-4.25 - Math.sin(a) * .62, Math.cos(a) * 1.62]); }
  walls(m, [[1.95, 1.62], [-4.25, 1.62], ...corner.slice(1, -1), [-4.25, -1.62], [1.95, -1.62]], 2.55, belt, paint, lining);
  for (const s of [-1, 1]) {
    const z = s * 1.635, door = (x0, x1, top) => { for (const [a, b] of [[[x0, 2.65], [x1, 2.65]], [[x1, 2.65], [x1, top]], [[x0, 2.65], [x0, top]]]) bar(m, [a[0], a[1], z], [b[0], b[1], z], .022, shade(paint, .45), .022); bar(m, [x1 - .18, top - .35, z * 1.004], [x1 - .02, top - .35, z * 1.004], .04, shine); };
    door(-.35, 1.25, 3.62); door(-3.3, -1.75, 3.85);
  }
  // seats in pleated black leather, a floor and the coil box on the dash
  box(m, -4.4, 1.9, 2.4, 2.5, -1.55, 1.55, rgb(0x2c2925));
  for (const [x0, x1, y, back, top] of [[-1.0, .45, 3.08, -1.05, 4.75], [-4.1, -2.4, 3.25, -4.3, 4.95]]) {
    box(m, x0, x1, 2.5, y - .12, -1.52, 1.52, LEATHER);
    loft(m, [[x1 - .02, y - .2, -1.5, .12], [x1 - .02, y - .2, 1.5, .12]], 8, P, shade(LEATHER, 1.2), KEEP, { across: [1, 0, 0] }); // the front roll of the cushion
    loft(m, [[(x0 + x1) / 2, y - .1, -1.5, (x1 - x0) / 2, .1], [(x0 + x1) / 2, y - .1, 1.5, (x1 - x0) / 2, .1]], 8, P, shade(LEATHER, 1.15), KEEP, { across: [1, 0, 0] });
    // the back leans a little and is buttoned in vertical pleats
    const lean = .22, face = [[back + .14, y], [back + .14 + lean * .3, (y + top) / 2], [back + .02 + lean, top - .08]];
    for (let k = 0; k + 1 < face.length; k++) {
      const [ax, ay] = face[k], [bx, by] = face[k + 1];
      m.face([[ax, ay, -1.52], [bx, by, -1.52], [bx, by, 1.52], [ax, ay, 1.52]], [[0, 0], [1, 0], [1, 1], [0, 1]], P, shade(LEATHER, 1.18), KEEP);
      m.face([[ax - .2, ay, 1.52], [bx - .2, by, 1.52], [bx - .2, by, -1.52], [ax - .2, ay, -1.52]], [[0, 0], [1, 0], [1, 1], [0, 1]], P, LEATHER, KEEP);
    }
    loft(m, [[face[2][0] - .1, top - .05, -1.52, .11, .1], [face[2][0] - .1, top - .05, 1.52, .11, .1]], 8, P, shade(LEATHER, 1.2), KEEP, { across: [1, 0, 0] });
    for (let k = -3; k <= 3; k++) bar(m, [back + .16, y + .05, k * .4], [face[2][0] + .01, top - .14, k * .4], .025, shade(LEATHER, .55), .02);
  }
  box(m, 1.72, 1.9, 3.15, 3.6, -.62, -.05, brass ? WOOD : black); // coil box
  if (!brass) loft(m, [[1.88, 3.35, .42, .1], [1.9, 3.35, .42, .1]], 10, P, NICKEL, KEEP, { across: [0, 1, 0] }); // ammeter, with the starter of 1919 on
  // steering column, and for a car that stands still its wheel; the visitor's car brings its own (mount.js)
  bar(m, [1.12, 4.12, -.87], [1.7, 2.6, -.87], .12, IRON);
  if (still) {
    const rim = (a) => [1.13 + .29 * Math.sin(a), 4.15 + .55 * Math.sin(a), -.87 + .62 * Math.cos(a)]; // tilted back as in mount.js
    for (let i = 0; i < 20; i++) bar(m, rim(i / 20 * Math.PI * 2), rim((i + 1) / 20 * Math.PI * 2), .07, WOOD);
    for (let i = 0; i < 4; i++) bar(m, [1.13, 4.15, -.87], rim(i / 4 * Math.PI * 2 + .4), .04, IRON);
  }
  // a brass bulb horn by the driver's left hand until 1916; the electric horn after sits under the hood
  if (brass) { bar(m, [1.95, 3.35, -1.68], [3.4, 3.2, -1.68], .06, BRASS); loft(m, [[3.4, 3.2, -1.68, .05], [3.7, 3.2, -1.68, .17], [3.72, 3.2, -1.68, .02]], 10, P, BRASS, KEEP, { across: [0, 1, 0] }); loft(m, [[1.95, 3.35, -1.68, .05], [1.78, 3.38, -1.68, .13], [1.6, 3.4, -1.68, .03]], 8, P, rgb(0x2a2420), KEEP, { across: [0, 1, 0] }); }
  // windshield in two panes, its frame brass or black, held to the dash by rods
  for (const s of [-1, 1]) { bar(m, [2.02, 3.72, s * 1.55], [2.02, 5.68, s * 1.55], .07, trim); bar(m, [2.02, 4.4, s * 1.55], [2.45, 3.85, s * 1.6], .035, trim); }
  for (const y of [3.75, 4.72, 5.66]) bar(m, [2.02, y, -1.55], [2.02, y, 1.55], .06, trim);
  // the one-man top: canvas over four bows, sides open, a small oval window at the back, and straps forward to the frame
  const bows = [[1.98, 5.82], [.2, 6.18], [-1.9, 6.3], [-3.9, 6.22], [-4.7, 6.0]];
  for (let i = 0; i + 1 < bows.length; i++) {
    const [a, p] = bows[i], [c, q] = bows[i + 1], arch = (x, y, z) => [x, y + .12 * (1 - (z / 1.86) ** 2), z];
    for (let k = 0; k < 6; k++) {
      const z0 = -1.86 + k * .62, z1 = z0 + .62, f = [arch(a, p, z0), arch(c, q, z0), arch(c, q, z1), arch(a, p, z1)];
      m.face(f, [[0, 0], [1, 0], [1, 1], [0, 1]], L.stucco, CANVAS, KEEP); m.face(f.map(([x, y, z]) => [x, y - .04, z]).reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], L.stucco, rgb(0x4a4540), KEEP);
    }
  }
  for (const [x, y] of bows.slice(1, 4)) for (const s of [-1, 1]) bar(m, [x, y, s * 1.84], [x - .15, belt(x) + .05, s * 1.66], .06, rgb(0x3a2e24));
  for (const s of [-1, 1]) { bar(m, [-4.7, 6.0, s * 1.84], [-4.88, 4.0, s * 1.4], .06, rgb(0x3a2e24)); bar(m, [1.98, 5.85, s * 1.8], [4.6, 2.0, s * 1.15], .04, rgb(0x2a2420)); }
  { const f = [[-4.7, 6.0, 1.84], [-4.7, 6.0, -1.84], [-4.9, 3.98, -1.0], [-4.9, 3.98, 1.0]]; m.face(f, [[0, 0], [1, 0], [1, 1], [0, 1]], L.stucco, CANVAS, KEEP); m.face(f.slice().reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], L.stucco, rgb(0x4a4540), KEEP); }
  loft(m, [[-4.79, 5.1, 0, .44, .18], [-4.81, 5.1, 0, .44, .18]], 12, P, rgb(0x5b6870), KEEP, { across: [0, 0, 1] });
  // spare tire on the back, and the kerosene tail lamp on the left
  for (const s of [-1, 1]) bar(m, [-4.82, 3.0, s * .6], [-5.2, 3.0, s * .6], .08, IRON);
  const tire = tires(year), first = m.n;
  for (const [r, w, c] of [[1.25, .34, tire], [1.02, .3, WOOD]]) {
    const ring = (q, o) => Array.from({ length: 21 }, (_, i) => [Math.cos(i / 20 * Math.PI * 2) * q, Math.sin(i / 20 * Math.PI * 2) * q, o]);
    for (const [ro, ri] of [[ring(r, w / 2), ring(r - .2, w / 2)], [ring(r - .2, -w / 2), ring(r, -w / 2)]]) for (let i = 0; i < 20; i++) m.face([ro[i], ro[i + 1], ri[i + 1], ri[i]], [[0, 0], [1, 0], [1, 1], [0, 1]], P, c, KEEP);
    const so = ring(r, -w / 2), ro = ring(r, w / 2); for (let i = 0; i < 20; i++) m.face([so[i], so[i + 1], ro[i + 1], ro[i]], [[0, 0], [1, 0], [1, 1], [0, 1]], P, c, KEEP);
  }
  for (let i = first; i < m.n; i++) { const j = i * 3, k = i * 4, x = m.pos[j], nx = m.nor[k]; m.pos[j] = -5.2 - m.pos[j + 2]; m.pos[j + 1] += 3.0; m.pos[j + 2] = x; m.nor[k] = -m.nor[k + 2]; m.nor[k + 2] = nx; }
  m.fill();
  bar(m, [-5.0, 2.7, -1.62], [-5.0, 2.7, -2.1], .05, IRON);
  box(m, -5.12, -4.9, 2.6, 2.92, -2.22, -1.98, brass ? BRASS : black);
  loft(m, [[-5.12, 2.76, -2.1, .1], [-5.17, 2.76, -2.1, .09]], 10, P, rgb(0x9c1a10), KEEP, { across: [0, 0, 1] });
  bar(m, [-5.6, 1.4, -2.0], [-5.6, 1.4, 2.0], .1, IRON, .14);
}
