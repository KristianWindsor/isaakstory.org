// The covered porch on David Isaak's old lot, facing H Avenue. The west wall and gable follow the August
// photographs. The porch and its occupants are imagined.
import { Wall, bounds, rgb, shade } from '../kit.js';
import { SKIN as S } from './looks.js';
import { VINYL, door, sash } from './openings.js';
import { profile } from './roofs.js';

const DECK = rgb(0xb9ab97), WHITE = VINYL, TERRA = rgb(0xb4674a), LEAF = rgb(0x4d7a3a), BLOOM = rgb(0xc8323a);
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Keep a corner of the rooms under this roof behind the porch. */
export const recess = (q, [x, z]) => [x, Math.min(z, q.back)];
export const sheltered = (q, part) => { const [x0, , x1, z1] = bounds(part.poly); return x0 < q.x0 && x1 > q.x1 && z1 > q.back; };

export function porch(builder, t) {
  const m = builder.m, q = t.hand.porch, { look, b } = t, y = t.floor - .2, { x0, x1, back, front } = q, ground = (x, z) => builder.ground(x, z), g = Math.min(ground(x0, front), ground(x1, front), ground(x1, back)), beam = y + q.up, roofs = t.parts.filter((p) => sheltered(q, p.p));
  b._porch = { ...q, y, step: (y + ground((q.steps[0] + q.steps[1]) / 2, front + 1)) / 2 };
  const box = (list, y0, y1, c, layer = S.paint, o = {}) => m.prism(list, y0, y1, layer, c, { bottom: true, ...o });
  // floor, its nosing and the step down to the sidewalk
  box(rect(x0, back - .1, x1, front), g - .6, y - .1, shade(WHITE, .92)); box(rect(x0, back - .1, x1 + .12, front + .12), y - .12, y, DECK, S.deck);
  box(rect(q.steps[0], front, q.steps[1], front + q.tread), g - .6, b._porch.step - .1, shade(WHITE, .92)); box(rect(q.steps[0] - .06, front, q.steps[1] + .06, front + q.tread + .1), b._porch.step - .12, b._porch.step, DECK, S.deck);
  // posts, beams and ceiling
  for (const x of q.posts) { box(rect(x - .2, front - .5, x + .2, front - .1), y, beam, WHITE); for (const [a, c] of [[y, y + .55], [beam - .35, beam]]) box(rect(x - .27, front - .57, x + .27, front - .03), a, c, WHITE); }
  box(rect(x0, front - .52, x1, front), beam, beam + .5, WHITE); box(rect(x1 - .5, back, x1, front - .52), beam, beam + .5, WHITE);
  m.face([[x0, beam + .46, back], [x1, beam + .46, back], [x1, beam + .46, front], [x0, beam + .46, front]], [[0, 0], [18, 0], [18, 7], [0, 7]], S.paint, rgb(0xdfe9ea), .72);
  // siding between the beam and the roof
  const fill = (w, roof, y0) => { const line = profile(w, roof).map(([s, h]) => [s, Math.max(y0 + .02, h - .08)]), pts = [[0, y0], [w.len, y0], ...line.reverse()]; m.face(pts.map(([s, h]) => w.at(s, h)), pts.map(([s, h]) => [s + w.len * .37, h - t.floor]), look.wall, look.color); };
  for (const { p, roof } of roofs) {
    // The gable spans the room west of the porch and the porch itself.
    const west = bounds(p.poly)[0] + look.over;
    fill(new Wall([x1, front], [west, front]), roof, beam + .5);
    fill(new Wall([x1, back], [x1, front]), roof, beam + .5);
    const end = new Wall([x0, front], [west, front]), side = new Wall([west, front], [west, back]);
    fill(side, roof, beam + .5);
    for (const w of [end, side]) {
      w.quad(m, 0, w.len, g - 1, y, 0, S.concrete, look.base);
      w.quad(m, 0, w.len, y, beam + .5, 0, look.wall, look.color);
    }
    sash(m, end, end.len / 2, y + 2, 3.5, 4.5, { trim: look.trim, glass: 'curtains' });
  }
  // the side of the next room, and the front door and a window under the roof
  const side = new Wall([x0, back], [x0, front]), wall = new Wall([x1, back + .04], [x0, back + .04]), at = (x) => x - x0;
  side.quad(m, 0, side.len, y, beam + .5, .03, look.wall, look.color, [.7, .7, .85, .85]); wall.quad(m, 0, wall.len, y, beam + .5, 0, look.wall, look.color, [.72, .72, .85, .85]); wall.quad(m, -.02, .36, y, beam + .5, .07, S.paint, look.trim);
  door(m, wall, at(q.door), y + .1, { color: rgb(0x2f4257), trim: look.trim, high: 6.2, glass: 'half' });
  sash(m, wall, at(q.window), y + 2.1, 4.6, 3.7, { trim: look.trim, style: 'picture', glass: 'curtains' });
  wall.block(m, at(q.door) + 2.1, at(q.door) + 2.4, y + 4.9, y + 5.6, .3, S.paint, rgb(0x2b2c2e)); // lamp
  box(rect(q.door - 1.3, back + .35, q.door + 1.3, back + 1.9), y, y + .05, rgb(0x6d5a44));
  // railing: along the front beside the steps, and down the east side
  const run = (a, c) => {
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.round(l / .46), P = (k, h) => [a[0] + (c[0] - a[0]) * k / n, y + h, a[1] + (c[1] - a[1]) * k / n];
    m.beam(P(0, q.rail - .05), P(n, q.rail - .05), .46, S.paint, WHITE, .1); m.beam(P(0, q.rail - .17), P(n, q.rail - .17), .14, S.paint, WHITE, .16); m.beam(P(0, .32), P(n, .32), .14, S.paint, WHITE, .16);
    for (let k = 1; k < n; k++) m.beam(P(k, .36), P(k, q.rail - .2), .1, S.paint, WHITE);
  };
  run([q.posts[1] + .2, front - .3], [q.posts[2] - .2, front - .3]); run([x1 - .3, back + .05], [x1 - .3, front - .5]);
  // food and water, geraniums, and a small table with a glass of iced tea
  q.bowls.forEach(([x, z], i) => { m.cylinder(x, z, y, y + .16, .3, .25, 14, S.paint, i ? rgb(0x6f8fae) : rgb(0xb9bec1), { cap: false }); m.cylinder(x, z, y, y + .1, .24, .24, 14, S.paint, i ? rgb(0x7f5a3c) : rgb(0xa9c3cf)); });
  for (const [x, z, k] of q.pots) {
    const h = ground(x, z); m.cylinder(x, z, h - .1, h + .75 * k, .3 * k, .42 * k, 12, S.paint, TERRA);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * .56 * k, e = h + (.95 + .45 * (1 - i / 26) + .1 * Math.sin(i * 5)) * k, s = (i % 3 ? .17 : .12) * k, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; m.cylinder(X, Z, e - s, e, s, s * 1.15, 6, S.paint, shade(i % 3 ? LEAF : BLOOM, .85 + .3 * ((i * 7) % 5) / 5)); m.cylinder(X, Z, e, e + s * .6, s * 1.15, s * .3, 6, S.paint, i % 3 ? LEAF : BLOOM); }
  }
  const [u, v] = q.table; m.cylinder(u, v, y + 1.55, y + 1.65, .62, .62, 16, S.paint, WHITE); m.cylinder(u, v, y, y + 1.55, .07, .07, 8, S.paint, WHITE); m.cylinder(u, v, y, y + .08, .42, .3, 12, S.paint, WHITE);
  m.cylinder(u + .15, v + .1, y + 1.65, y + 2.05, .1, .12, 10, S.paint, rgb(0xb8742f)); m.cylinder(u + .15, v + .1, y + 2.05, y + 2.13, .12, .12, 10, S.paint, [.92, .93, .9]);
}
