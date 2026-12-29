// Street elevations from the visit of 28 August 2026. See the Eureka dossier for the
// sight lines. Use the survey's coordinates even on the slant of the former railway.
import { Wall, clockwise, rgb, shade } from '../kit.js';
import { SKIN as S, WHITE } from './looks.js';
import { BRONZE, SILVER, VINYL, pane, ring } from './openings.js';
import { offset } from './roofs.js';
import { porch } from './porch.js';
import { BANK } from '../market.js';

const IRON = rgb(0x393636), GRAY = rgb(0x737b80), ZINC = rgb(0xc8c9c6);
const side = (poly, i) => new Wall(poly[i], poly[(i + 1) % poly.length]);

// The east gable faces the old rails. The metal was laid in short overlapping
// sheets. Break up the surface without building an individual box for each one.
function elevator(h) {
  const { m, g, t } = h, east = h.wall('e').w, south = h.wall('s').w, annex = h.wall('e', 2).w;
  const patch = (w, a, b, y, top, color, off = .085) =>
    w.quad(m, a, b, g + y, g + top, off, S.ribbed, color);
  const window = (w, mid, y, wide, high) => {
    const a = mid - wide / 2, b = mid + wide / 2;
    pane(m, w, a, b, g + y, g + y + high, .18, 'dark');
    ring(m, w, a, b, g + y, g + y + high, .2, .28, GRAY);
    w.quad(m, mid - .055, mid + .055, g + y, g + y + high, .22, S.paint, IRON);
  };
  for (const [w, rows] of [[east, 13], [south, 13], [annex, 10]]) {
    for (let i = 0; i < rows; i++) {
      const y = .25 + 2.95 * i;
      for (let j = 0; j < 7; j++) {
        const k = (i * 17 + j * 7 + i * j) % 11;
        if (k < 5) patch(w, j * w.len / 7, (j + 1) * w.len / 7, y, y + 2.92, shade(ZINC, .92 + .032 * k));
      }
    }
  }
  // Sheet repairs, paired lights, and the surviving ironwork on the track wall.
  const c = east.len / 2, at = (u, y, out = .65) => east.at(c + u, g + y, out);
  for (const [u, v, y, top, color] of [[-9, 9, 13.6, 14.6, GRAY], [-6, 6, 3.3, 5.5, GRAY],
    [-5, 5, 5.5, 13.5, SILVER], [-6.6, -3.3, 19.6, 21.7, rgb(0x766e65)], [13.5, 16, 16.6, 20, GRAY]]) {
    patch(east, c + u, c + v, y, top, color, .13);
  }
  for (const u of [-1.8, 1.8]) window(east, c + u, 9.4, 1.55, 2.3);
  for (const f of [.32, .68]) window(annex, annex.len * f, 8.6, 1.7, 3.6);
  m.beam(at(1, 5), at(0, 34), .61, S.paint, IRON);
  m.beam(at(0, 34), at(0, 32, 2.2), .46, S.paint, IRON);
  m.beam(at(1, 15), at(11.5, 15.8, 1.9), 1.05, S.seam, GRAY);
  for (const u of [-10.5, -13]) m.beam(at(u, 20, .27), at(u, 30, .27), .16, S.paint, IRON);

  // The head house has a closed panel above one small opening on the gable,
  // and one tall window on the south. Its roof projects beyond the measured walls.
  const { tower } = t.b, poly = clockwise(tower.poly), end = side(poly, 1), flank = side(poly, 2);
  h.body({ poly: offset(poly, poly.map(() => .85)), height: tower.eaves, top: tower.top, roof_shape: tower.roof },
    { wall: S.ribbed, color: ZINC, from: 39, trim: IRON, over: .85, cover: t.roofTone });
  const mid = end.len / 2;
  patch(end, mid - 1.9, mid + 1.9, 48.4, 55, GRAY);
  patch(end, mid + 1.9, mid + 6.7, 44.2, 50, rgb(0x7e909b));
  patch(end, mid - 5.6, mid - 3, 44.6, 47.3, GRAY);
  window(end, mid, 42.3, 2.25, 2.5);
  window(flank, flank.len * .45, 49.6, 2.45, 5.2);
  for (const w of [east, end]) {
    const a = w === east ? 39 : tower.eaves, b = w === east ? 49.5 : tower.top;
    for (const sign of [-1, 1]) {
      const half = w.len / 2, stop = w === east ? end.len / 2 : 0;
      m.beam(w.at(half + sign * (half + .75), g + a - .5, .35),
        w.at(half + sign * stop, g + b - stop / half * (b - a), .35), .55, S.paint, IRON);
    }
  }

  // Garage door under the long west slope, and the blue-gray hopper on legs.
  const drive = h.wall('s', 1);
  drive.overhead(481.8, .1, 11.9, 12, { trim: GRAY });
  drive.glaze(481.8, 14.7, 2.5, 3, { frame: GRAY, cols: 2 });
  window(h.wall('s', 5).w, 4.6, 20, 2.45, 3.4);
  const bin = t.parts[4], w = side(bin.poly, 1), blue = rgb(0x677986);
  h.body(bin.p, { wall: S.bin, color: blue, from: 7.7, trim: GRAY, over: .2, cover: GRAY });
  for (const [x, z] of offset(bin.poly, bin.poly.map(() => -.4))) h.bar([x, -.7, z], [x, 8, z], .5, IRON);
  for (const i of [0, 2, 3]) {
    const panel = side(bin.poly, i);
    panel.quad(m, .2, panel.len - .2, g - .5, g + 7.7, -.2, S.bin, blue);
  }
  const back = offset(bin.poly, bin.poly.map(() => -.23));
  m.prism(back, g + 7.5, g + 7.7, S.bin, blue, { bottom: true });
  m.beam(w.at(.35, g, -.4), w.at(3.2, g + 7.7, -.4), .32, S.paint, IRON);
  m.beam(w.at(9.6, g, -.4), w.at(6.8, g + 7.7, -.4), .32, S.paint, IRON);
  w.block(m, 3.8, 6.2, g + 7.7, g + 11.5, .16, S.paint, shade(blue, .85));
  m.beam(w.at(5, g + 15, 0), w.at(1.1, g + 13.1, 2), 1.2, S.seam, GRAY);
}

// The steps turn the corner under the second floor. Leave the entry open on
// both streets so the column, the soffit and the recessed door read in silhouette.
function bank(h) {
  const { g, m, t } = h, brick = t.hand.color, stone = rgb(0xb3a591), sand = rgb(0xc5ad95), cover = rgb(0xd5cbbb);
  const x = 334.4, z = 49.4, back = 250, south = 75.1, a = x - BANK.recess, b = z + BANK.recess, ceiling = 11.6;
  const east = h.side('e', x, z, south), north = h.side('n', z, back, x);
  // Street photographs show one straight wall on G Avenue under a level parapet. The laser survey, with a point
  // every few feet, turned the corner early and followed the roof, which falls toward the back.
  h.body({ ...t.main.p, poly: [[back, z], [x, z], [x, south], [back, south]] }, { from: ceiling, wall: S.brick, color: brick, over: 0, roof: S.membrane, cover: rgb(0x6e7d7f), trim: stone });
  for (const [x0, z0, x1, z1] of [[back, z - .04, x + .04, z + .9], [x - .9, z - .04, x + .04, south], [back, south - .9, x + .04, south + .04]]) {
    h.box(x0, z0, x1, z1, 25.8, BANK.top, brick, { layer: S.brick });
    h.box(x0 - .06, z0 - .06, x1 + .06, z1 + .06, BANK.top, BANK.top + .2, stone, { layer: S.concrete });
  }
  h.box(back, z, a, south, -1, ceiling, brick, { layer: S.brick });
  h.box(a, b, x, 75.1, -1, ceiling, sand, { layer: S.stucco });
  h.box(a, z, x, b, ceiling - .28, ceiling, rgb(0x724b38), { bottom: true, layer: S.deck });
  h.box(a, z, x, b, -.6, 1.3, GRAY);
  h.box(a, z - 1, x + 1, b, -.6, .62, GRAY);
  const door = h.side('e', a, z, b);
  door.skin(z, b, 1.3, 11.35, S.stucco, sand);
  door.door(53.2, 1.3, { glass: 'full', color: VINYL, trim: VINYL, high: 7.3 });
  h.rail([[a, 1.3, b - .24], [x, 1.3, b - .24]], { rows: 1 });
  h.rail([[a + .32, 1.3, b], [a + .32, 1.3, z]], { rows: 1 });
  h.box(x - 1.7, z - .4, x + .4, z + 1.7, -.1, 1.55, stone, { layer: S.concrete });
  for (const [low, high, r, s] of BANK.column) {
    m.cylinder(x - .65, z + .65, g + low, g + high, r, s, 16, S.concrete, stone);
  }
  for (const [w, start, stop, upper] of [
    [east, z, south, BANK.upstairs.market.map(d => z + d)],
    [north, back, x, BANK.upstairs.main.map(d => x - d)],
  ]) {
    for (const [y, high, deep] of [[13.4, .38, .46], [13.8, .32, .66], [16, .32, .25], [26.4, .6, .3], [27, .5, .55], [27.5, .45, .86]]) {
      w.block(start, stop, y, y + high, deep, y > 26 && y < 27.5 ? brick : stone, { layer: y > 26 && y < 27.5 ? S.brick : S.concrete });
    }
    for (const v of upper) {
      w.glaze(v, 16.3, 3.15, 7.4, { rows: 3, frame: SILVER, edge: .14 });
      w.block(v - 1.95, v + 1.95, 23.85, 25.15, .16, stone, { layer: S.concrete });
    }
  }
  for (const [w, v, wide] of [...BANK.glass.market.map(([d, wide]) => [east, z + d, wide]), ...BANK.glass.main.map(([d, wide]) => [north, x - d, wide])]) {
    w.glaze(v, 3.2, wide, 6.2, { frame: SILVER, cols: wide > 8 ? 2 : 1, glass: 'blinds', edge: .16 });
    w.skin(v - wide / 2, v + wide / 2, 9.6, 12, S.stucco, cover);
  }
  // The tops of the narrow windows and of the side door have been filled in too.
  for (const d of BANK.narrow) {
    north.sash(x - d, 3.2, 2.7, 6.2, { trim: SILVER, glass: 'blinds' });
    north.skin(x - d - 1.45, x - d + 1.45, 9.75, 11.9, S.stucco, cover);
  }
  north.door(x - BANK.door, .3, { color: rgb(0xcfc4ae), trim: stone, glass: 'none', wide: 3, high: 7.3 });
  north.skin(x - BANK.door - 1.5, x - BANK.door + 1.5, 8.1, 11.9, S.stucco, cover);
  north.block(x - BANK.box - 1.3, x - BANK.box + 1.3, 17.6, 21, .9, rgb(0x4a2624));
  for (const [w, start, stop] of [[east, b, south], [north, back, x - BANK.door - 2], [north, x - BANK.door + 2, a]]) {
    w.block(start, stop, 2.6, 3.05, .38, stone, { layer: S.concrete });
  }
  north.block(301, 322, -1.6, 2.8, 1.1, rgb(0xc19272), { layer: S.brick, from: 3.5 });

  // Two-sided projecting sign. A dark message panel, as between readings in the film.
  const frame = rgb(0x906739);
  for (const y of [12.1, 17.5]) h.bar([x, y, z], [x + 1.4, y, z - 1.4], .23, frame);
  const plan = [[335.7, 48.9], [334.9, 48.1], [339.9, 43.1], [340.7, 43.9]];
  m.prism(plan, g + 11.7, g + 18.1, S.paint, frame, { bottom: true });
  for (const i of [1, 3]) {
    const w = side(plan, i);
    w.quad(m, .2, w.len - .2, g + 12, g + 14.4, .035, S.paint, rgb(0x211e1e));
    h.signs?.panel(m, w, .2, w.len - .2, g + 14.7, g + 17.8, .04, 'GREAT PLAINS', { sub: 'BANK', ink: '#792d2b', back: '#fcf8eb' });
  }
}

function salon(h) {
  const w = h.wall('w'), dark = rgb(0x483830);
  w.skirt(50.6, 87.5, 10.3, 14.6, 2, dark, { layer: S.seam, ends: [2, 2] });
  for (const z of [55.1, 64.6, 79.1]) {
    w.glaze(z, 2, 7.6, 7.7, { frame: BRONZE, cols: 2, glass: 'blinds' });
    w.skin(z - 3.8, z + 3.8, .4, 2, S.paint, dark);
  }
  w.door(71.5, .3, { color: BRONZE, trim: BRONZE, glass: 'full', twin: true, wide: 2.55 });
  w.sign(78.5, 8.1, 11, 2.6, 'MAIN ATTRACTION', { sub: 'Salon', ink: '#322821', back: '#faf7f4', off: .35 });
}

function bodyShop(h) {
  const s = h.wall('s', 1), e = h.wall('e', 1), red = h.t.hand.color;
  for (const v of [442, 450, 458, 466]) s.glaze(v, 15.1, 3.6, 6.1, { rows: 2, frame: GRAY, trim: BRONZE, glass: 'blinds' });
  for (const v of [445, 463]) s.overhead(v, .3, 12, 11, { trim: BRONZE });
  s.door(454, .3, { glass: 'half' });
  s.block(438, 470, 11.8, 12.7, .65, shade(red, .73));
  for (let z = -470; z > -582; z -= 10) e.glaze(z, 15, 3.5, 5.8, { rows: 2, frame: GRAY, trim: BRONZE, glass: 'blinds' });
  for (let z = -472; z > -550; z -= 12) e.glaze(z, 3.6, 3.5, 6, { frame: GRAY, trim: BRONZE, glass: 'blinds' });
  for (const v of [347, 360]) h.wall('s').overhead(v, .2, 11, 12);
}

function warehouse(h) {
  const east = h.wall('e');
  for (const z of [-208, -204, -193, -190, -180]) east.boarded(z, 5.4, 2.7, 4.8, WHITE, shade(WHITE, .86));
}

// The 9th Street roof is a long narrow gable with one window above
// another at each end. The wing to its east has a lower porch facing H.
function david(h) {
  const { t } = h, { color, porch: q } = t.hand, { roofTone: shingles } = t;
  const trim = rgb(0x474e49), frame = rgb(0x909184), sash = { trim, frame, glass: 'screen' };
  const main = t.parts[0].p, wing = t.parts[3].p;
  const style = { color, wall: S.wide, trim: rgb(0x685a4b), cover: shingles, over: .55 };
  h.body(main, style);
  // Extend the cross gable to meet the pitch of the main roof. Keep the
  // two measured footprints separate on the plan.
  const ridge = main.ridge[0][0];
  h.body({ ...wing, poly: wing.poly.map(([x, z]) => [x === wing.ridge[0][0] ? ridge : x, z]) }, style);
  const west = h.side('w', -331.85, 307.85, 347.45), north = h.side('n', 307.85, -331.85, q.x0);
  const south = h.side('s', 347.45, -331.85, q.x0);
  for (const w of [north, south]) w.skin(-331.85, q.x0, -1, .8, S.concrete, t.look.base);
  west.skin(307.85, 347.45, -1, .8, S.concrete, t.look.base);
  for (const z of [322.6, 337.2]) {
    west.skin(z - 3.3, z + 3.3, 2.6, 8.2, S.paint, trim);
    for (const d of [-2, 0, 2]) west.glaze(z + d, 2.96, 1.65, 4.92, { ...sash, rows: 2, bar: .09, edge: .12 });
  }
  west.sash(313.3, 5, 2.2, 2.8, sash);
  south.glaze(ridge, 2.5, 3.65, 5.9, { ...sash, edge: .28 });
  south.block(ridge - 1.85, ridge + 1.85, 6.85, 7.04, .16, trim);
  south.glaze(ridge, 11.25, 2.7, 3.25, { ...sash, edge: .28 });
  h.box(ridge - 1.8, 344.6, ridge - 1, 345.6, 15.9, 17.1, GRAY);
  dish(h);
  porch(h, sash);

  // The chimney is outside the north wall, tight against the back door.
  north.sash(ridge, 4.6, 2.15, 3.2, sash);
  north.sash(ridge, 10.45, 2.25, 3.25, sash);
  const brick = rgb(0x894735);
  const [x, z, width, height] = t.shared.chimney;
  h.chimney(x, z, -.6, height, width, brick);
  const entry = h.wall('w', 2), rear = h.wall('n', 2);
  entry.door(304.1, 1.95, { wide: 2.8, glass: 'full', color: WHITE, trim, high: 6.5 });
  entry.block(302.91, 305.29, 2.63, 3.65, .09, WHITE);
  entry.block(302.91, 305.29, 5.68, 5.76, .09, frame);
  backSteps(h, brick);
  rear.glaze(-314, 3.3, 4.2, 4.95, { ...sash, cols: 2, bar: .1 });
  rear.block(-316.4, -311.6, 3, 3.3, .3, trim);
  const pipe = rear.w.plan(rear.s(-314.4), .42);
  h.bar([pipe[0], -.25, pipe[1]], [pipe[0], 9.75, pipe[1]], .22, WHITE);
  rear.block(-318.45, -303.6, 9.52, 9.9, .55, WHITE);
  entry.block(297.35, 306, 9.5, 9.88, .5, WHITE);
  // Carry the mint siding to the edges of the little return, leaving a
  // reveal on either side of the green door and above its shingled hood.
  h.box(-301.64, 293.2, -300.7, 297.32, -.65, 8.6, color, { layer: S.wide });
  const shed = h.side('w', -301.64, 293.2, 297.32), green = rgb(0x395442);
  shed.block(293.2, 297.32, -.65, .26, .07, t.look.base);
  shed.door(295.26, .22, { glass: 'none', wide: 2.32, high: 6.45, color: green, trim: shade(green, .88) });
  shed.block(295.19, 295.33, .42, 6.52, .035, green, { from: .065 });
  shed.skirt(293.72, 296.8, 7.18, 7.96, 1.08, shingles);
  h.side('e', -303.95, 320, 339).sash(326, 3.3, 2.8, 4.5, sash);
}

// Three brick steps fan out from the chimney base. The fence partly hides
// the outline in the photograph, so the curve is an estimate.
function backSteps(h, brick) {
  const wall = -318.4, corner = 307.8, top = h.g + 1.91;
  const ground = h.ground(-322.5, 302.5), rise = (top - ground) / 3;
  for (let i = 0; i < 3; i++) {
    const x = -320.65 - i * .96, z = 302.26 - i * .9, radius = .85 + i * .92;
    const plan = [[wall, corner], [x + .32, corner], [x, corner - .32]];
    for (let j = 0; j <= 5; j++) {
      const angle = j * Math.PI / 10;
      plan.push([x + radius * (1 - Math.cos(angle)), z + radius * (1 - Math.sin(angle))]);
    }
    plan.push([wall, z]);
    const y = top - i * rise;
    h.m.prism(plan, y - rise - (i === 2 ? .4 : 0), y - .1, S.brick, brick, { top: false });
    h.m.prism(plan, y - .1, y, S.concrete, rgb(0xb69e89));
  }
}

// Shallow dish with a rim and feed arm, on a bracket beside the entry.
function dish(h) {
  const x = -317.55, z = 348.44, y = 6.35;
  const center = [x, h.g + y, z], at = angle => {
    const u = Math.cos(angle), v = Math.sin(angle);
    return [x + u + .12 * v, h.g + y + .87 * v, z + .24 + .32 * u - .38 * v];
  };
  for (let i = 0; i < 18; i++) {
    const a = at(i * Math.PI / 9), b = at((i + 1) * Math.PI / 9);
    h.m.face([center, a, b], [[0, 0], [1, 0], [1, 1]], S.paint, GRAY);
    h.m.face([center, b, a], [[0, 0], [1, 0], [1, 1]], S.paint, IRON);
    h.m.beam(a, b, .07, S.paint, IRON);
  }
  h.bar([x, 4.35, 347.45], [x, y, z], .13, IRON);
  h.bar([x, y - .85, z + .6], [x - .38, y + .18, z + 1.38], .09, GRAY);
  h.bar([x - .38, y + .18, z + 1.38], [x - .38, y + .18, z + 1.13], .24, SILVER);
  h.bar([x, 4.36, 347.5], [x, 1.25, 347.5], .065, IRON);
  h.bar([x, 1.25, 347.5], [-331.85, 1.25, 347.5], .065, IRON);
}

// The low, gray shed next to the one with a green roof. Both eaves and
// ridge dip in the middle. Each pair of stations spans a short flat panel.
function shed(h) {
  const { m, g } = h, wood = rgb(0xaaa39a), roof = rgb(0x8d8981);
  const sections = [[-646, 0], [-637, .38], [-632, .91], [-625, .47], [-617, 0]];
  const x = -294.5;
  for (const sign of [-1, 1]) {
    const eave = x + 8.7 * sign, wall = x + 8.1 * sign;
    for (let i = 1; i < sections.length; i++) {
      const [a, b] = sections.slice(i - 1, i + 1);
      const [[u, sag], [v, dip]] = sign < 0 ? [a, b] : [b, a];
      const A = g + 6.5 - sag, B = g + 6.5 - dip;
      const w = new Wall([wall, v], [wall, u]);
      m.face([w.at(0, g - .8), w.at(w.len, g - .8), w.at(w.len, B), w.at(0, A)],
        [[u, 0], [v, 0], [v, B - g], [u, A - g]], S.weathered, wood);
      m.face([[eave, A, u], [eave, B, v], [x, B + 4.9, v], [x, A + 4.9, u]],
        [[u, 0], [v, 0], [v, 10], [u, 10]], S.asphalt, roof);
      m.beam([eave, A - .1, u], [eave, B - .1, v], .28, S.weathered, wood);
    }
  }
  for (const [way, z] of [['n', -645.6], ['s', -617.4]]) {
    h.side(way, z, x - 8.1, x + 8.1).plate([[x - 8.1, -.8], [x + 8.1, -.8], [x + 8.1, 6.65], [x, 11.35], [x - 8.1, 6.65]], S.weathered, wood, 0);
  }
  h.side('w', x - 8.1, -646, -617).glaze(-624.4, 2.45, 2.5, 1.9, { frame: BRONZE });
}

export const VISIT = {
  'f4-elevator-1': {
    hand: { wall: 'ribbed', color: ZINC, roofTone: rgb(0x5c5651), trim: IRON, parapet: false, skip: [4], dress: { 1: ['ribbed', WHITE], 3: ['ribbed', WHITE] } },
    draw: elevator, view: { x: 495, z: -310, dist: 196, pitch: .24, yaw: 1.15, stand: [613, -324, 1.68, .2] },
  },
  'market-229': {
    hand: { wall: 'brick', color: rgb(0xd9c4ac), skip: [0] },
    draw: bank, view: { x: 325, z: 55, dist: 92, pitch: .19, yaw: 2.04, stand: [378, 35, 2.03, .16] },
  },
  'market-201': { hand: { wall: 'brick', color: rgb(0xbea78c) }, draw: salon },
  'f-602': { hand: { wall: 'brick', color: rgb(0x915747), dress: { 0: ['ribbed', WHITE], 2: ['brick', rgb(0xab9176)] } }, draw: bodyShop },
  'building-582e-189n': { hand: { wall: 'lap', color: WHITE, roof: 'asphalt' }, draw: warehouse, view: { x: 593, z: -190, dist: 112, pitch: .22, yaw: 1.37 } },
  'house-313w-321s': { draw: david },
  'd3-shed-5': { hand: { skip: [0] }, draw: shed, view: { x: -295, z: -631, dist: 60, pitch: .16, yaw: -1.39 } },
};
