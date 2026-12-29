// Business fronts in the 11 July 1920 Aberdeen feature. Keep uncertain
// identifications out of the lettering and the survey records.
import { Frame, bounds, clockwise, rgb, walls, LAYER as L } from './kit.js';
import { cornice, door, gable, ledge, sash, chimney } from './carpentry.js';

/**
 * 229 Market, the brick bank of 1907, measured on the postcard of about 1910 (`german-bank` in views.json).
 * Openings are in feet along each street from the corner of Main and Market, and heights in feet above the sidewalk there.
 * A street photograph of 2012 shows the same openings, and the laser survey agrees with `top` to a few inches.
 */
export const BANK = {
  main: 84.4, market: 25.7, recess: 7.6, ceiling: 12.9, top: 31.2,
  upstairs: { main: [5.8, 13.1, 17.8, 26.2, 30.9, 38.4, 43, 50, 54.6, 60.5, 66.4, 70.9, 79], market: [5.8, 10.6, 15.8, 20.4] },
  glass: { main: [[15.6, 7.9], [28.9, 7.5]], market: [[16.5, 10.4]] },
  narrow: [38.4, 43, 50.3, 54.8, 66.7, 71.3, 79.3], door: 60.7, box: 22.4,
  // the sill and head of each kind of window, and the step at the side door
  high: { upstairs: [17.8, 24.3], glass: [4, 12.9], narrow: [4.1, 12.5] }, step: 1.7,
  // the bands and the cornice: height, thickness and how far each stands out
  bands: [[15, .35, .3], [15.35, .35, .5], [17.45, .35, .25], [25.6, .5, .08], [26.9, .4, .3], [27.3, .4, .55], [27.7, .5, .85]],
  column: [[1.6, 1.9, .89, .8], [1.9, 2.2, .78, .64], [2.2, 11.9, .64, .56], [11.9, 12.3, .64, .88], [12.3, 12.8, .92, .94]],
};

function cornerBank(t, b) {
  const m = t.m, f = new Frame(), [x0, z0, x1, z1] = bounds(b.parts.flatMap(p => p.poly));
  const plan = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [north, east, south, west] = walls(plan);
  const { foot } = t.level(plan, 0), walk = t.ground(x1, z0), up = h => walk + h; // feet above the sidewalk at the corner
  const cx = x1 - BANK.recess, cz = z0 + BANK.recess, { ceiling } = BANK;
  const lower = walls([[x0, z0], [cx, z0], [cx, cz], [x1, cz], [x1, z1], [x0, z1]]), entry = lower[1];
  const brick = rgb(0xffe2cf), stone = rgb(0xf6eee0), pale = [.86, .84, .8], dark = rgb(0x3b302b), iron = rgb(0x2b2827);
  // The brick in the wall textures is red. Their concrete blocks, shrunk and tinted, make the light brick of this front.
  const lay = (w, y0, y1) => w.quad(m, 0, w.len, up(y0), up(y1), 0, L.concrete, brick, 1, [[0, y0], [w.len, y0], [w.len, y1], [0, y1]].map(p => p.map(v => v * 3.2)));
  for (const w of lower) {
    w.quad(m, 0, w.len, foot, up(1), .06, L.concrete, pale, .8);
    lay(w, 1, ceiling);
  }
  for (const w of [north, east, south, west]) lay(w, ceiling, BANK.top);
  // A parapet hides the flat roof on every side.
  for (const w of [north, east, south, west]) {
    const inner = h => [w.at(w.len - .9, up(h), -.9), w.at(.9, up(h), -.9)], [a, c] = inner(27), [d, e] = inner(BANK.top);
    m.face([a, c, e, d], [[0, 27], [w.len, 27], [w.len, BANK.top], [0, BANK.top]].map(p => p.map(v => v * 3.2)), L.concrete, brick, .9);
  }
  ledge(m, [north, west, south, east], up(BANK.top - .22), up(BANK.top), .1, L.stucco, stone, { back: -1 });
  const streets = [east, north];
  m.prism(f.rect([x0 + .4, z0 + .4, x1 - .4, z1 - .4]), up(26.6), up(27.2), L.composition, [.78, .76, .73]);
  for (const [at, high, out] of BANK.bands) ledge(m, streets, up(at), up(at + high), out, L.stucco, at < 20 ? stone : brick);

  // Both streets. Each map draws the plan a little differently, so the openings keep their share of the wall.
  const across = north.len / BANK.main, along = east.len / BANK.market;
  const spot = { main: d => d * across, market: d => east.len - d * along };
  const lintel = (w, s, wide, at, high) => w.block(m, s - wide / 2, s + wide / 2, up(at), up(at + high), .1, L.stucco, stone);
  const shade = t.roll(b, 'shades'), { upstairs: [low, high], glass: [sill, head], narrow: [base, tip] } = BANK.high;
  for (const [w, street] of [[north, 'main'], [east, 'market']]) {
    for (const d of BANK.upstairs[street]) {
      const s = spot[street](d);
      sash(m, w, s, up(low), 3.1, high - low, { trim: dark, bars: 1, glass: shade() < .4 ? 'shade' : 'dark', plain: true });
      lintel(w, s, 4, high, 1.2);
    }
    for (const [d, wide] of BANK.glass[street]) {
      const s = spot[street](d), a = s - wide / 2, c = s + wide / 2, rail = (s0, s1, y0, y1) => w.block(m, s0, s1, up(y0), up(y1), .08, L.paint, dark);
      w.quad(m, a, c, up(sill), up(head), .04, L.window, [1, 1, 1], 1, [[.4, .4], [3.6, .4], [3.6, 3.6], [.4, 3.6]]);
      for (const y of [sill, 10.1, head - .25]) rail(a, c, y, y + .25);
      for (const [s0, s1] of [[a, a + .2], [c - .2, c]]) rail(s0, s1, sill, head);
    }
  }
  for (const d of BANK.narrow) {
    sash(m, north, d * across, up(base), 2.8, tip - base, { trim: dark, bars: 1, glass: 'dark', plain: true });
    lintel(north, d * across, 3.9, tip, 1);
  }
  door(m, north, BANK.door * across, up(BANK.step), 2.8, 7.6, { trim: dark, color: dark, transom: tip - BANK.step - 7.6 });
  lintel(north, BANK.door * across, 3.9, tip, 1);
  // The sill line under the lower windows, broken for the side door.
  const [near, far] = [-2, 2].map(d => BANK.door * across + d);
  for (const [w, a, c] of [[north, BANK.recess, near], [north, far, north.len], [east, 0, east.len - BANK.recess]]) w.block(m, a, c, up(3.35), up(sill), .3, L.stucco, stone);
  north.block(m, BANK.box * across - 1.3, BANK.box * across + 1.3, up(18.6), up(21.9), .9, L.paint, rgb(0x3d2723));

  // The doorway is cut back into the corner behind a column and stays open to both streets.
  m.prism(f.rect([cx, z0, x1, cz]), foot, up(1.3), L.concrete, pale);
  m.prism(f.rect([cx, z0 - 1, x1 + 1, cz]), foot, up(.62), L.concrete, pale);
  m.prism(f.rect([cx, z0, x1, cz]), up(ceiling - .3), up(ceiling), L.plank, [.75, .7, .63], { top: false, bottom: true });
  door(m, entry, entry.len / 2, up(1.3), 4.4, 7.4, { double: true, trim: stone, color: rgb(0x4c3731), transom: 2 });
  m.prism(f.rect([x1 - 1.7, z0 - .4, x1 + .4, z0 + 1.7]), foot, up(1.6), L.stucco, stone);
  for (const [low, high, r, s] of BANK.column) m.cylinder(x1 - .65, z0 + .65, up(low), up(high), r, s, 16, L.stucco, stone);

  // Pipe rails guard the light wells and the barber's stairs, and leave a gap for the steps to the side door.
  // Each guard has a run along the street, its posts and the places where it turns back to the wall.
  const guard = (w, place, out, [a, c], posts, ends) => {
    const at = (d, h, off = out) => { const s = place(d); return w.at(s, t.ground(...w.plan(s, out)) + h, off); };
    const rail = (p, q) => { for (const h of [1, 1.75, 2.5]) m.beam(at(p[0], h, p[1]), at(q[0], h, q[1]), .13, L.paint, iron); };
    for (const d of posts) m.beam(at(d, -.5), at(d, 2.56), .15, L.paint, iron);
    for (const d of ends) rail([d, .1], [d, out]);
    if (a === c) return;
    rail([a, out], [c, out]);
    const hole = clockwise([[a, .2], [c, .2], [c, out - .4], [a, out - .4]].map(([d, off]) => w.plan(place(d), off)));
    m.prism(hole, foot, Math.max(...hole.map(q => t.ground(...q))) + .05, L.paint, rgb(0x1d1b1a));
  };
  guard(north, spot.main, 3.8, [7.6, 7.6], [7.6], [7.6]);
  guard(north, spot.main, 3.8, [10.3, 33], [10.3, 21.2, 33], [21.2, 33]);
  for (const [a, c] of [[47.8, 56.3], [65.2, 73]]) guard(north, spot.main, 3.6, [a, c], [a, c], [a, c]);
  guard(east, spot.market, 2.8, [9.8, 22.1], [12.6, 17.4, 22.1], [9.8, 22.1]);
  for (const [out, h] of [[3.2, .85], [1.9, BANK.step]]) north.block(m, 57 * across, 64.4 * across, foot, up(h), out, L.concrete, pale);

  if (b.name === 'German Bank') {
    north.block(m, 4.3, 20.6, up(12.73), up(14.87), .34, L.paint, dark);
    t.signs?.board(m, north, 4.45, 20.45, up(12.85), up(14.75), .37, 'GERMAN BANK', null, 'dark');
    // The postcard cuts off the flagpole, so its height is a guess.
    m.cylinder(x1 - 2.4, z0 + 2.4, up(27.2), up(46), .13, .08, 6, L.paint, stone);
  }
  if (/barber/.test(b.use)) {
    const [px, pz] = north.plan(17.8 * across, 10.9), g = t.ground(px, pz), white = rgb(0xf3efe4);
    for (const [low, high, r, s] of [[-.5, .55, .34, .3], [.55, 5, .21, .21], [5, 5.3, .32, .32], [5.3, 5.7, .18, .18], [5.7, 5.95, .3, .3], [5.95, 6.3, .2, .34], [6.3, 6.65, .34, .1]]) {
      m.cylinder(px, pz, g + low, g + high, r, s, 8, L.paint, white);
    }
    for (const [turn, color] of [[0, rgb(0xa8352b)], [Math.PI, rgb(0x33477a)]]) {
      const at = (i, h) => [px + .225 * Math.cos(turn + i * .35), g + .5 + i * .115 + h, pz + .225 * Math.sin(turn + i * .35)];
      for (let i = 0; i < 36; i++) m.face([at(i + 1, 0), at(i, 0), at(i, .4), at(i + 1, .4)], [[1, 0], [0, 0], [0, 1], [1, 1]], L.paint, color);
    }
  }
  // The south side stands against the drugstore and no picture shows the back.
  for (const w of [south, west]) for (let s = 5; s < w.len - 3; s += 8) {
    if (!t.open(w, s)) continue;
    sash(m, w, s, up(low), 2.8, high - low, { trim: dark, bars: 1, glass: 'dark', plain: true });
    sash(m, w, s, up(4), 2.7, 5, { trim: dark, bars: 1, glass: 'dark', plain: true });
  }
}

export function marketBuilding(t, b, rnd, kind) {
  if (kind === 'cornerBank') return cornerBank(t, b);
  const m = t.m, p = b.parts[0], f = new Frame(), r = bounds(p.poly);
  const look = t.look(b, p, rnd), lv = t.level(p.poly, .95), y = lv.floor, top = y + (p.height || 22);
  const trim = rgb(0xe5d8bb), dark = rgb(0x4c3731);
  const creamery = kind === 'creamery';
  if (creamery) Object.assign(look, { wallColor: rgb(0xede5cd), trim, edge: trim, soffit: trim, barge: true });
  const list = t.shell(p.poly, lv.foot, y, top, look);
  const front = list.find(w => w.len > 12 && (b.faces === 'w' ? w.n[0] < -.9 : w.n[0] > .9));
  const window = (w, s, base, width, height, bars = 1) =>
    sash(m, w, s, y + base, width, height, { bars, trim, frame: dark, glass: 'dark' });
  const entrance = (w, s) => {
    door(m, w, s, y, 4.3, 7.5, { double: true, trim, color: dark, transom: 1.7 });
    t.steps(w, s, lv);
  };
  if (creamery) {
    // Cross gables and a sign facing Market, light upper walls, small
    // service windows below. Preserve the jog and three rear additions.
    const mid = (r[1] + r[3]) / 2;
    const join = p.poly.find(([x]) => x > r[0] && x < r[2])[0];
    gable(m, f, [r[0], r[1], join, r[3]], top, 'v', .54, look);
    gable(m, f, [r[0] + 12, mid - front.len / 2, r[2], mid + front.len / 2], top, 'u', .43, look, { ends: [false, true] });
    entrance(front, 6);
    for (const s of [6, 16, 26]) window(front, s, 13.1, 2.75, 6.6);
    for (const s of [14, 22, 28]) window(front, s, 4.7, 2.6, 3.6);
    if (b.kind === 'creamery') t.signs?.board(m, front, 1, front.len - 1, y + 9.5, y + 12.2, .24, 'EUREKA CREAMERY CO.', null, 'dark'); // a dance hall in 1913
    for (const z of [mid - 10, mid + 10]) chimney(m, join - 10, z, top + 2, top + 9, 1.25);
  } else {
    m.prism(f.rect(r), top - .6, top, L.composition, [.78, .76, .73]);
    for (const w of list) cornice(m, w, 0, w.len, top, 1.2, .75, trim, { brackets: 0 });
    if (kind === 'arches') {
      entrance(front, front.len / 2);
      for (const s of [3.7, front.len / 2, front.len - 3.7]) {
        if (s !== front.len / 2) window(front, s, 3.5, 4.2, 6.1, 2);
        const point = i => front.at(s + 2.45 * Math.cos(i * Math.PI / 12), y + 10 + 2.45 * Math.sin(i * Math.PI / 12), .22);
        const arc = Array.from({ length: 13 }, (_, i) => point(i));
        m.face(arc, arc.map(() => [0, 0]), L.paint, dark);
        for (let i = 1; i < arc.length; i++) m.beam(arc[i-1], arc[i], .41, L.paint, trim);
        for (const side of [-1, 1]) {
          const c = s + side * 2.45;
          front.block(m, c - .22, c + .22, y, y + 10, .42, L.paint, trim);
        }
      }
    } else {
      entrance(front, 3.8);
      window(front, 13.7, 4.1, 10.4, 6.9, 2);
      front.block(m, 0, front.len, y + 12, y + 12.5, .52, L.paint, trim);
    }
  }
  for (const w of list) {
    if (w === front || w.len < 12) continue;
    for (let s = 5; s < w.len - 3; s += 8) {
      if (!t.open(w, s)) continue;
      if (p.storeys === 2) window(w, s, 13, 2.7, 6.3);
      window(w, s, 4.8, 2.6, 3.6);
    }
  }
  const info = { b, look, main: p, face: t.facing(b), lv, top, rnd };
  for (const part of b.parts.slice(1)) t.wing(info, part);
}
