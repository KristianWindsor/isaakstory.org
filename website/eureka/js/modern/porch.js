// H Avenue, 2026. The porch occupies the east end of the front, under
// a roof of its own. The woman, cats and furnishings belong to the scene.
import { Wall, rgb, shade } from '../kit.js';
import { SKIN as S } from './looks.js';
import { heightAt, planes } from './roofs.js';
import { VINYL, door, sash } from './openings.js';

const DECK = rgb(0x968677), WHITE = VINYL, TERRA = rgb(0xb4674a), LEAF = rgb(0x4d7a3a), BLOOM = rgb(0xc8323a);
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export function porch(h) {
  const { m, t, ground } = h, { look, b } = t, q = t.hand.porch, { x0, x1, back, front, steps, posts } = q;
  const y = t.floor - .2, beam = y + q.up, g = ground((steps[0] + steps[1]) / 2, front + 1);
  b._porch = { ...q, y, step: (y + g) / 2 };
  const box = (list, y0, y1, c, layer = S.paint) => m.prism(list, y0, y1, layer, c, { bottom: true });
  box(rect(x0, back - .1, x1, front), g - .75, y - .1, look.base, S.concrete);
  box(rect(x0, back, x1 + .12, front + .12), y - .12, y, DECK, S.deck);
  box(rect(steps[0], front, steps[1], front + q.tread), g - .4, b._porch.step, DECK, S.concrete);
  h.body(t.parts[4].p, { open: true, roof: S.asphalt, cover: rgb(0x947459), over: .55, trim: WHITE });
  // An open entry beside the gable, then a low wall beneath the two dark bays.
  for (const x of posts) box(rect(x - .21, front - .56, x + .21, front - .04), y, beam, look.color);
  box(rect(x0, front - .58, x1, front), beam, beam + .5, WHITE);
  // Fill the triangular space above the side beam up to the porch roof.
  const roof = planes(t.parts[4].p, h.g), side = new Wall([x1, back], [x1, front]);
  const high = z => heightAt(roof, x1, z) - .38;
  m.face([side.at(0, beam), side.at(side.len, beam), side.at(side.len, high(back)), side.at(0, high(front))],
    [[0, 0], [8, 0], [8, 1], [0, 1]], S.paint, WHITE);
  box(rect(posts[1], front - .53, x1, front - .07), y, y + q.rail, look.color, S.wide);
  box(rect(x1 - .53, back, x1 - .07, front - .3), y, y + q.rail, look.color, S.wide);
  box(rect(posts[1], front - .62, x1, front), y + q.rail - .14, y + q.rail, look.trim);
  box(rect(x1 - .62, back, x1, front - .6), y + q.rail - .14, y + q.rail, look.trim);
  const center = (posts[1] + posts[2]) / 2;
  box(rect(center - .075, front - .38, center + .075, front - .22), y + q.rail, beam, DECK);
  const wall = new Wall([x1, back], [x0, back]), at = (x) => x - x0;
  door(m, wall, at(q.door), y + .05, { color: rgb(0x575442), trim: look.trim, high: 6.45, glass: 'half' });
  sash(m, wall, at(q.window), y + 2, 3.5, 3.7, { trim: look.trim, glass: 'curtains' });
  wall.block(m, at(q.door) + 2.1, at(q.door) + 2.4, y + 4.9, y + 5.6, .3, S.paint, rgb(0x2b2c2e));
  box(rect(q.door - 1.3, back + .35, q.door + 1.3, back + 1.9), y, y + .05, rgb(0x6d5a44));
  // food and water, geraniums, and a small table with a glass of iced tea
  q.bowls.forEach(([x, z], i) => { m.cylinder(x, z, y, y + .16, .3, .25, 14, S.paint, i ? rgb(0x6f8fae) : rgb(0xb9bec1), { cap: false }); m.cylinder(x, z, y, y + .1, .24, .24, 14, S.paint, i ? rgb(0x7f5a3c) : rgb(0xa9c3cf)); });
  for (const [x, z, k] of q.pots) {
    const h = ground(x, z); m.cylinder(x, z, h - .1, h + .75 * k, .3 * k, .42 * k, 12, S.paint, TERRA);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * .56 * k, e = h + (.95 + .45 * (1 - i / 26) + .1 * Math.sin(i * 5)) * k, s = (i % 3 ? .17 : .12) * k, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; m.cylinder(X, Z, e - s, e, s, s * 1.15, 6, S.paint, shade(i % 3 ? LEAF : BLOOM, .85 + .3 * ((i * 7) % 5) / 5)); m.cylinder(X, Z, e, e + s * .6, s * 1.15, s * .3, 6, S.paint, i % 3 ? LEAF : BLOOM); }
  }
  const [u, v] = q.table; m.cylinder(u, v, y + 1.55, y + 1.65, .62, .62, 16, S.paint, WHITE); m.cylinder(u, v, y, y + 1.55, .07, .07, 8, S.paint, WHITE); m.cylinder(u, v, y, y + .08, .42, .3, 12, S.paint, WHITE);
  m.cylinder(u + .15, v + .1, y + 1.65, y + 2.05, .1, .12, 10, S.paint, rgb(0xb8742f)); m.cylinder(u + .15, v + .1, y + 2.05, y + 2.13, .12, .12, 10, S.paint, [.92, .93, .9]);
}
