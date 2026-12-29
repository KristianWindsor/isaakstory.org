// Business fronts in the 11 July 1920 Aberdeen feature. Keep uncertain
// identifications out of the lettering and the survey records.
import { Frame, bounds, rgb, walls, LAYER as L } from './kit.js';
import { cornice, door, gable, ledge, sash, chimney } from './carpentry.js';

/**
 * 229 Market, the brick bank of 1907. Openings are in feet along each street from the corner of Main and Market.
 * They were measured on a postcard of about 1910, and a street photograph of 2012 shows the same ones.
 */
export const BANK = {
  main: 84.4, market: 25.7, recess: 7.6, top: 30.9,
  upstairs: { main: [5.7, 12.8, 17.5, 26.1, 30.8, 38.5, 43.2, 50.5, 55.2, 61.4, 67.8, 72.5, 81.1], market: [5.4, 10.2, 15, 19.8] },
  glass: { main: [[16.4, 7.8], [29.7, 7.1]], market: [[16.2, 9.4]] },
  narrow: [39.4, 44.2, 51.4, 55.9, 68.1, 72.4, 80.6], door: 62.2, box: 22.7,
  column: [[1.55, 1.9, .89, .8], [1.9, 2.2, .78, .64], [2.2, 10.6, .64, .56], [10.6, 11, .64, .88], [11, 11.5, .92, .94]],
};

function cornerBank(t, b) {
  const m = t.m, f = new Frame(), [x0, z0, x1, z1] = bounds(b.parts.flatMap(p => p.poly));
  const plan = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [north, east, south, west] = walls(plan);
  const lv = t.level(plan, 1.3), y = lv.floor, up = h => y - 1.3 + h; // feet above the sidewalk
  const cx = x1 - BANK.recess, cz = z0 + BANK.recess, ceiling = 11.6;
  const lower = walls([[x0, z0], [cx, z0], [cx, cz], [x1, cz], [x1, z1], [x0, z1]]), entry = lower[1];
  const brick = rgb(0xffe2cf), stone = rgb(0xf6eee0), pale = [.86, .84, .8], dark = rgb(0x3b302b), iron = rgb(0x2b2827);
  // The brick in the wall textures is red. Their concrete blocks, shrunk and tinted, make the light brick of this front.
  const lay = (w, y0, y1) => w.quad(m, 0, w.len, up(y0), up(y1), 0, L.concrete, brick, 1, [[0, y0], [w.len, y0], [w.len, y1], [0, y1]].map(p => p.map(v => v * 3.2)));
  for (const w of lower) {
    w.quad(m, 0, w.len, lv.foot, up(1), .06, L.concrete, pale, .8);
    lay(w, 1, ceiling);
  }
  for (const w of [north, east, south, west]) lay(w, ceiling, BANK.top);
  // A parapet hides the flat roof on every side.
  for (const w of [north, east, south, west]) {
    const inner = h => [w.at(w.len - .9, up(h), -.9), w.at(.9, up(h), -.9)], [a, c] = inner(27), [d, e] = inner(BANK.top);
    m.face([a, c, e, d], [[0, 27], [w.len, 27], [w.len, BANK.top], [0, BANK.top]].map(p => p.map(v => v * 3.2)), L.concrete, brick, .9);
  }
  ledge(m, [north, west, south, east], up(BANK.top), up(BANK.top + .22), .1, L.stucco, stone, { back: -1 });
  const streets = [east, north];
  m.prism(f.rect([x0 + .4, z0 + .4, x1 - .4, z1 - .4]), up(26.6), up(27.2), L.composition, [.78, .76, .73]);
  for (const [at, high, out, color] of [[13.4, .38, .3, stone], [13.8, .32, .5, stone], [15.95, .32, .25, stone], [26.4, .5, .25, brick], [26.9, .5, .5, brick], [27.4, .5, .8, brick]]) {
    ledge(m, streets, up(at), up(at + high), out, L.stucco, color);
  }

  // Both streets. Each map draws the plan a little differently, so the openings keep their share of the wall.
  const across = north.len / BANK.main, along = east.len / BANK.market;
  const spot = { main: d => d * across, market: d => east.len - d * along };
  const lintel = (w, s, wide, at, high) => w.block(m, s - wide / 2, s + wide / 2, up(at), up(at + high), .1, L.stucco, stone);
  const shade = t.roll(b, 'shades');
  for (const [w, street] of [[north, 'main'], [east, 'market']]) {
    for (const d of BANK.upstairs[street]) {
      const s = spot[street](d);
      sash(m, w, s, up(16.3), 3.1, 7.4, { trim: dark, bars: 1, glass: shade() < .4 ? 'shade' : 'dark', plain: true });
      lintel(w, s, 4, 23.8, 1.3);
    }
    for (const [d, wide] of BANK.glass[street]) {
      const s = spot[street](d), a = s - wide / 2, c = s + wide / 2, rail = (s0, s1, y0, y1) => w.block(m, s0, s1, up(y0), up(y1), .08, L.paint, dark);
      w.quad(m, a, c, up(3.05), up(11.5), .04, L.window, [1, 1, 1], 1, [[.4, .4], [3.6, .4], [3.6, 3.6], [.4, 3.6]]);
      for (const [y0, y1] of [[3.05, 3.3], [9, 9.25], [11.25, 11.5]]) rail(a, c, y0, y1);
      for (const [s0, s1] of [[a, a + .2], [c - .2, c]]) rail(s0, s1, 3.05, 11.5);
    }
  }
  for (const d of BANK.narrow) {
    sash(m, north, d * across, up(3.1), 2.9, 8.4, { trim: dark, bars: 1, glass: 'dark', plain: true });
    lintel(north, d * across, 3.9, 11.6, 1.2);
  }
  door(m, north, BANK.door * across, up(.4), 2.8, 7.6, { trim: dark, color: dark, transom: 3 });
  lintel(north, BANK.door * across, 3.9, 11.6, 1.2);
  // The sill line under the lower windows, broken for the side door.
  const [near, far] = [-2, 2].map(d => BANK.door * across + d);
  for (const [w, a, c] of [[north, BANK.recess, near], [north, far, north.len], [east, 0, east.len - BANK.recess]]) w.block(m, a, c, up(2.6), up(3.05), .3, L.stucco, stone);
  north.block(m, BANK.box * across - 1.3, BANK.box * across + 1.3, up(17.6), up(21), .9, L.paint, rgb(0x3d2723));

  // The doorway is cut back into the corner behind a column and stays open to both streets.
  m.prism(f.rect([cx, z0, x1, cz]), lv.foot, y, L.concrete, pale);
  m.prism(f.rect([cx, z0 - 1, x1 + 1, cz]), lv.foot, up(.62), L.concrete, pale);
  m.prism(f.rect([cx, z0, x1, cz]), up(ceiling - .3), up(ceiling), L.plank, [.75, .7, .63], { top: false, bottom: true });
  door(m, entry, entry.len / 2, y, 4.4, 7.4, { double: true, trim: stone, color: rgb(0x4c3731), transom: 2 });
  m.prism(f.rect([x1 - 1.7, z0 - .4, x1 + .4, z0 + 1.7]), lv.foot, up(1.55), L.stucco, stone);
  for (const [low, high, r, s] of BANK.column) m.cylinder(x1 - .65, z0 + .65, up(low), up(high), r, s, 16, L.stucco, stone);

  // Pipe rails guard the basement windows and the stairs to the barber.
  const guard = (w, points) => {
    const at = ([s, off], h) => w.at(s, up(h), off);
    points.forEach((p, i) => {
      m.beam(at(p, -.6), at(p, 3.1), .17, L.paint, iron);
      if (i) for (const h of [1.1, 2.1, 3.1]) m.beam(at(points[i - 1], h), at(p, h), .13, L.paint, iron);
    });
  };
  for (const [a, c] of [[10.5, 33], [42, 58]]) guard(north, [[a, .2], [a, 3.4], [(a + c) / 2, 3.4], [c, 3.4], [c, .2]].map(([d, off]) => [d * across, off]));
  guard(east, [[9, .2], [9, 3.4], [16.5, 3.4], [24.5, 3.4], [24.5, .2]].map(([d, off]) => [east.len - d * along, off]));

  if (b.name === 'German Bank') {
    north.block(m, 6.2, 21.4, up(11.45), up(13.35), .34, L.paint, dark);
    t.signs?.board(m, north, 6.35, 21.25, up(11.55), up(13.25), .37, 'GERMAN BANK', null, 'dark');
  }
  if (/barber/.test(b.use)) {
    const [px, pz] = north.plan(21 * across, 9.4), g = t.ground(px, pz);
    for (let i = 0; i < 15; i++) m.cylinder(px, pz, g + .5 * i - .3, g + .5 * i + .2, .27, .27, 8, L.paint, [rgb(0xf3efe4), rgb(0xa8352b), rgb(0xf3efe4), rgb(0x33477a)][i % 4], { cap: false });
    m.cylinder(px, pz, g + 7.2, g + 7.8, .4, .2, 8, L.paint, rgb(0xf3efe4));
  }
  // The south side stands against the drugstore and no picture shows the back.
  for (const w of [south, west]) for (let s = 5; s < w.len - 3; s += 8) {
    if (!t.open(w, s)) continue;
    sash(m, w, s, up(16.3), 2.8, 6.4, { trim: dark, bars: 1, glass: 'dark', plain: true });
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
