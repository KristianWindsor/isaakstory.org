// Business fronts in the 11 July 1920 Aberdeen feature. Keep uncertain
// identifications out of the lettering and the survey records.
import { Frame, Wall, bounds, clockwise, rgb, shade, walls, LAYER as L } from './kit.js';
import { cornice, door, ledge, mutedPane, sash } from './carpentry.js';

const along = (w, x, z) => (x - w.q[0]) * w.r[0] + (z - w.q[1]) * w.r[1];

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

/** Looking west at 109–111 Market. Measure from the south jamb of each
 *  front, left to right in the Siberian Restaurant print. */
function restaurantRow(t, info, w) {
  const { lv, look, grade, cornice: top, display, b } = info;
  const m = t.m, { trim } = look, y = lv.floor, len = w.len, dark = rgb(0x4a3629);
  const restaurant = display === 'restaurant', north = display === 'northShop';
  const rail = (a, c, h, thick, depth = .22) => w.block(m, a, c, y + h, y + h + thick, depth, L.paint, trim);
  const light = (a, c, base, high, across, rows) => {
    mutedPane(m, w, a, c, y + base, y + high, .07, .57, .78);
    for (let i = 0; i <= across; i++) {
      const s = a + i * (c - a) / across;
      rail(s - .075, s + .075, base, high - base, .15);
    }
    for (let i = 0; i <= rows; i++) rail(a, c, base + i * (high - base) / rows - .065, .13);
  };
  const displayCase = (a, c, head, panes) => {
    w.block(m, a, c, y, y + 1.8, .1, L.paint, trim);
    w.quad(m, a + .45, c - .45, y + .32, y + 1.28, .12, L.paint, shade(trim, .78));
    rail(a - .1, c + .1, 1.55, .25, .4);
    light(a, c, 1.85, head, panes, restaurant ? 2 : 1);
  };
  // Keep the door set back between the two display cases.
  const mid = restaurant ? 10.1 : len / 2, a = mid - (restaurant ? 3.1 : 1.8), c = 2 * mid - a;
  const head = restaurant ? 10.65 : north ? 10.8 : 11.9;
  w.quad(m, 0, len, lv.foot, y, 0, L.plank, trim);
  const back = [w.plan(0), w.plan(len), w.plan(len - .04, -.58), w.plan(.04, -.58)];
  m.prism(back, y + head, top - .8, L.clapboard, look.wallColor);
  m.prism(back, top - .8, top, L.paint, trim);
  cornice(m, w, 0, len, top, 1.15, 1, trim, { brackets: 0 });
  rail(0, len, head, .38, .4);
  for (const s of [0, len - .42]) rail(s, s + .42, 0, top - y - 1.2);
  const hung = t.looks[b.id].awning;
  if (north) {
    w.quad(m, 0, len, y, y + head, 0, L.paint, trim);
    door(m, w, 3.1, y, 2.8, 7.6, { trim, color: shade(trim, .76), transom: 2.3 });
    t.steps(w, 3.1, lv);
    displayCase(6.35, len - .7, 9.85, 1);
    for (const s of [.65, 5.05]) for (const h of [.4, 3.95]) {
      w.quad(m, s, s + .95, y + h, y + h + 3.15, .08, L.paint, shade(trim, .86));
    }
    if (hung.years.includes(t.year)) t.awning(w, .15, len - .15, grade + hung.top, null, hung);
    return;
  }
  for (const [start, end] of [[0, a], [c, len]]) {
    w.quad(m, start, end, y, y + head, 0, L.paint, trim);
    if (!restaurant) {
      displayCase(start + .55, end - .55, 6.5, 1);
      light(start + .55, end - .55, 8.7, 11.45, 3, 2);
    }
  }
  const inset = 2.6, entry = new Wall(w.plan(c, -inset), w.plan(a, -inset));
  for (const wall of [new Wall(w.plan(a, -inset), w.plan(a)), new Wall(w.plan(c), w.plan(c, -inset))]) {
    wall.quad(m, 0, inset, y, y + head, 0, L.paint, shade(trim, .7));
  }
  m.prism([w.plan(a), w.plan(c), w.plan(c, -inset), w.plan(a, -inset)], lv.foot, y, L.plank, trim);
  w.block(m, a, c, y + head - .12, y + head, inset, L.plank, dark, -inset);
  entry.quad(m, 0, entry.len, y, y + head, 0, L.paint, dark);
  door(m, entry, entry.len / 2, y, entry.len - .8, 7.25, { trim, color: dark, transom: head - 7.75, double: restaurant });
  t.steps(w, mid, lv, (c - a) / 2);
  if (!restaurant) {
    for (let s = .8; s < len; s += 3.6) rail(s, s + .2, top - y - 2.2, 1.6, .69);
    return;
  }
  displayCase(.5, a - .25, 10, 2);
  displayCase(c + .25, 20, 10, 2);
  door(m, w, 22.1, y, 2.85, 7.5, { trim, color: shade(trim, .82), transom: 2.45 });
  for (const center of [7.45, 17.15]) {
    for (const side of [-1.36, 1.36]) {
      sash(m, w, center + side, grade + 13.05, 2.42, 5.95, { trim, bars: 1, glass: 'shade' });
    }
    rail(center - 3.16, center + 3.16, grade + 19.36 - y, .23, .55);
  }
  // One post supports the projecting board above the walk.
  const post = 11.95;
  w.block(m, 7.1, 17.4, grade + 11.65, grade + 13.1, .24, L.paint, trim);
  t.signs?.board(m, w, 7.15, 17.35, grade + 11.68, grade + 13.07, .26, 'RESTAURANT.', null, 'white');
  const edge = w.plan(post, 10.35), inner = w.plan(post, 0);
  m.beam(w.at(post, grade, 8.7), w.at(post, grade + 14.9, 8.7), .24, L.paint, rgb(0xdccca7));
  for (const side of [-1, 1]) m.beam(w.at(post + side * 2.1, grade + .55, 8.7), w.at(post, grade + 3.65, 8.7), .24, L.weathered, trim);
  for (const face of [new Wall(inner, edge), new Wall(edge, inner)]) {
    face.block(m, 0, face.len, grade + 13.12, grade + 14.6, .11, L.paint, trim);
    t.signs?.board(m, face, .04, face.len - .04, grade + 13.15, grade + 14.57, .13, 'RESTAURANT', null, 'white');
  }
  t.awning(w, .44, 20.2, grade + hung.top, null, hung);
  // Canvas gathered between the uprights, with the ends hanging free.
  const cloth = rgb(0xe7ddbf);
  for (const [left, right] of [[.44, a], [a, c], [c, 20.2]]) {
    const hem = (u, extra) => w.at(left + u * (right - left), grade + hung.edge - extra * Math.sin(Math.PI * u), hung.out - .08);
    for (let i = 0; i < 10; i++) {
      const u = i / 10, v = u + .1;
      const fold = [hem(u, .6), hem(v, .6), hem(v, -.05), hem(u, -.05)];
      m.face(fold, [[0, 0], [1, 0], [1, 1], [0, 1]], L.stucco, cloth);
      m.beam(hem(u, .45), hem(v, .45), .085, L.paint, shade(cloth, .88));
    }
  }
  for (const s of [.44, 20.2]) {
    const inward = s < 1 ? 1 : -1;
    const tip = [w.at(s, grade + 8.15, hung.out), w.at(s + inward * 2.3, grade + hung.edge, hung.out), w.at(s, grade + hung.edge, hung.out)];
    if (inward < 0) tip.reverse();
    m.face(tip, [[0, 0], [1, 1], [0, 1]], L.stucco, cloth);
  }
}

/** Three shop fronts on the north card and the Bazaar on the south card.
 *  Keep the surveyed sides, roofs and back rooms from the ordinary shop builder. */
export function shopDisplay(t, info, w, body, ridge) {
  if (['northShop', 'southShop', 'restaurant'].includes(info.display)) return restaurantRow(t, info, w);
  const m = t.m, { display, lv } = info, y = lv.floor, len = w.len, mid = len / 2;
  const brick = display === 'bazaar', gabled = display === 'gable';
  const top = gabled ? body : brick ? info.grade + 26.5 : info.cornice;
  const trim = rgb(0xe7dcc5), frame = rgb(0x6c5846), wall = brick ? L.brick : L.clapboard;
  const color = brick ? [1, .94, .87] : rgb(0xe3ddce);
  const band = (a, b, h, thick, depth, paint = trim) => w.block(m, a, b, h, h + thick, depth, L.paint, paint);
  // The back of the parapet shows above both rooflines at 237. Run it
  // down behind the entire display, with the returns just inside the sides.
  w.quad(m, 0, len, lv.foot, y, .02, L.stone, [.85, .8, .72]);
  if (gabled) w.quad(m, 0, len, y, body, 0, wall, color);
  else m.prism([w.plan(0), w.plan(len), w.plan(len - .03, -.6), w.plan(.03, -.6)], y, top, wall, color);
  const head = y + (brick ? 15.3 : gabled ? 8.9 : 11.7), sill = y + 1.65;
  const jamb = brick ? 2 : .65, doorHalf = brick ? 3.7 : 2.3;
  for (const [a, c] of [[jamb, mid - doorHalf - .4], [mid + doorHalf + .4, len - jamb]]) {
    // Tall display glass with narrow lights above and diagonal braces behind it.
    const panes = Math.max(2, Math.round((c - a) / 2.8)), width = (c - a) / panes;
    for (let i = 0; i < panes; i++) {
      const s = a + width * i;
      mutedPane(m, w, s, s + width, sill, head, .06, .53, .42);
      if (!brick && !gabled) m.beam(w.at(s, sill + 3.2, .1), w.at(s + width, head - 2.8, .1), .1, L.paint, trim);
    }
    for (let i = 0; i <= panes; i++) band(a + width * i - .08, a + width * i + .08, sill, head - sill, .2);
    for (const h of [sill, head - 2.8, head]) band(a - .1, c + .1, h, .2, .24);
    if (!brick && !gabled) band(a, c, sill + 3.15, .14, .21);
    if (brick) t.awning(w, a, c, y + 10.5, null, { top: 10.5, edge: 7.8, out: 3.1 });
    else {
      band(a, c, head - .22, .55, .64, rgb(0xcfc3a7));
      for (let s = a + .5; s < c; s += 3) band(s - .09, s + .09, head - .36, .77, .68, frame);
    }
  }
  door(m, w, mid, y, doorHalf * 2, 7.25, { double: true, trim, color: frame, transom: head - y - 7.5 });
  t.steps(w, mid, lv, doorHalf + .4);
  if (brick) {
    // The 1921 sheet specifies a brick front on the concrete block building.
    for (const s of [1.2, mid - 7.5, mid + 7.5, len - 1.2]) {
      w.block(m, s - 1.15, s + 1.15, y, top + .55, 1, L.brick, color);
      band(s - 1.4, s + 1.4, top + .55, .45, 1.2);
    }
    for (const h of [head, top - 5.4, top - 3.3, top - .4]) band(0, len, h, .48, 1.05);
    w.block(m, mid - 7.5, mid + 7.5, top - 5, top + 3.5, 1.2, L.brick, color);
    band(mid - 8, mid + 8, top + 3.5, .55, 1.45);
    band(mid - 6.5, mid + 6.5, top - 3.8, 6.3, 1.25, shade(trim, .77));
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const s = mid + side * (10.5 + i * 5.45);
      band(s - 1.1, s + 1.1, head + 1.8, 1.7, .34, shade(trim, .61));
    }
  } else if (gabled) {
    for (const s of [mid - 5, mid + 5]) sash(m, w, s, y + 10.4, 2.65, 6.5, { trim: frame, bars: 1, glass: 'screen' });
    sash(m, w, mid, body + 1.2, 1.6, Math.min(3.5, ridge - body - 2.6), { trim: frame, bars: 1, glass: 'dark' });
  } else {
    for (const s of [.35, mid, len - .35]) band(s - .3, s + .3, head + .3, top - head - 1, .28);
    band(0, len, head + .35, .38, .65, frame);
    band(0, len, top - 1.5, 1.1, .36, shade(trim, .8));
    cornice(m, w, 0, len, top, 1.7, 1, trim, { brackets: 0 });
  }
}

export function marketBuilding(t, b, rnd, kind) {
  if (kind === 'cornerBank') return cornerBank(t, b);
  const m = t.m, p = b.parts[0], f = new Frame(), r = bounds(p.poly);
  const look = t.look(b, p, rnd), lv = t.level(p.poly, .95);
  // A common sill and cornice even where two surveyed buildings divide the bank.
  if (kind === 'arches') lv.floor = t.ground(r[2], -228) + .95;
  const y = lv.floor, top = y + (kind === 'arches' ? 20 : p.height || 22);
  const trim = rgb(0xe5d8bb), dark = rgb(0x4c3731);
  // The bank door is recessed on both maps. Stop the body at the door
  // and bring the masonry on either side forward to the surveyed line.
  const depth = kind === 'arches' ? 2.5 : 0;
  const list = depth ? walls(p.poly) : t.shell(p.poly, lv.foot, y, top, look);
  if (depth) t.shell(f.rect([r[0], r[1], r[2] - depth, r[3]]), lv.foot, y, top, look);
  const front = list.find(w => w.len > 12 && (b.faces === 'w' ? w.n[0] < -.9 : w.n[0] > .9));
  const window = (w, s, base, width, height, bars = 1) =>
    sash(m, w, s, y + base, width, height, { bars, trim, frame: dark, glass: 'dark' });
  const entrance = (w, s) => {
    door(m, w, s, y, 4.3, 7.5, { double: true, trim, color: dark, transom: 1.7 });
    t.steps(w, s, lv);
  };
  m.prism(f.rect(r), top - .6, top, L.composition, [.78, .76, .73]);
  for (const w of list) cornice(m, w, 0, w.len, top, 1.2, .75, trim, { brackets: 0 });
  if (kind === 'arches') {
    const span = t.looks[b.id].archSpan?.[t.year];
    const [left, right] = span ? span.map(([x, z]) => along(front, x, z)).sort((a, c) => a - c) : [0, front.len];
    const bay = (right - left) / 3, radius = bay * .37, spring = y + 10.35;
    // The 1921 plan divides the front through the doorway. Each part owns
    // the openings whose centers it contains, and its own run of stone bands.
    const stone = rgb(0xd3bf9e), frame = rgb(0x5c4433);
    const middle = (left + right) / 2, jamb = radius - .3;
    front.block(m, 0, front.len, spring, top, depth, L.brick, look.wallColor, -depth);
    for (const [a, c] of [[0, middle - jamb], [middle + jamb, front.len]]) {
      if (c <= a) continue;
      front.block(m, a, c, lv.foot, spring, depth, L.brick, look.wallColor, -depth);
      front.block(m, a, c, y + .8, y + 1.25, .3, L.stucco, stone);
      front.block(m, a, c, y + 3, y + 3.52, .57, L.stucco, stone);
    }
    for (const [h, high, out] of [[15.9, .42, .62], [16.55, .23, .45], [19, .35, .52]]) {
      front.block(m, 0, front.len, y + h, y + h + high, out, L.stucco, stone);
    }
    for (let i = 0; i <= 3; i++) {
      const s = left + i * bay;
      if (s < 0 || s > front.len) continue;
      const outer = i === 0 || i === 3, center = s + (i === 0 ? 1 : i === 3 ? -1 : 0);
      const block = (width, a, c, out, layer, color) => front.block(m, center - width, center + width, a, c, out, layer, color);
      block(1, y, top + (outer ? .6 : -.6), .73, L.brick, look.wallColor);
      block(1.26, y, y + 3, .86, L.stucco, stone);
      block(1.25, spring - .35, spring + .32, .9, L.stucco, stone);
      if (outer) block(1.35, top + .6, top + 1, 1, L.stucco, stone);
    }
    for (let i = 0; i < 3; i++) {
      const s = left + bay * (i + .5);
      if (s < 0 || s >= front.len) continue;
      const point = (j, r, off) => front.at(s + r * Math.cos(j * Math.PI / 16), spring + r * Math.sin(j * Math.PI / 16), off);
      const arc = Array.from({ length: 17 }, (_, j) => point(j, radius, .25));
      m.face(arc, arc.map(() => [0, 0]), L.paint, rgb(0x262321));
      for (let j = 1; j <= 16; j++) {
        m.beam(point(j - 1, radius, .52), point(j, radius, .52), .57, L.stucco, stone);
        if (j % 4 === 0 && j < 16) m.beam(front.at(s, spring, .34), point(j, radius, .34), .14, L.paint, frame);
      }
      if (i === 1) {
        front.block(m, s - jamb, s + jamb, lv.foot, y, depth, L.stucco, stone, -depth);
        front.quad(m, s - jamb, s + jamb, y, spring, .06 - depth, L.paint, rgb(0x302720));
        door(m, front, s, y, 5, 7.4, { double: true, trim: frame, color: dark, transom: 2.55, off: .1 - depth });
        t.steps(front, s, lv, 3.35);
      } else {
        sash(m, front, s, y + 3.65, 2 * jamb - .65, 6.35, { trim: stone, frame, bars: 2, glass: 'screen', off: .22, ao: .35 });
        front.block(m, s - jamb, s + jamb, y + 3.2, y + 3.65, .85, L.stucco, stone);
      }
      front.block(m, s - radius, s + radius, spring - .32, spring, .65, L.paint, frame);
      front.block(m, s - .58, s + .58, spring + radius - .7, spring + radius + .65, .94, L.stucco, stone);
      front.block(m, s - .82, s + .82, y + 17.2, y + 18.6, .3, L.stucco, stone);
    }
  } else {
    entrance(front, 3.8);
    window(front, 13.7, 4.1, 10.4, 6.9, 2);
    front.block(m, 0, front.len, y + 12, y + 12.5, .52, L.paint, trim);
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
