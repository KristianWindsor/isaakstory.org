// Main and Market, and the earlier mill at the south end of Market.
// The book supplies the elevations. Keep each survey's wings and porches.
import { Frame, bounds, rgb, shade, LAYER as L, walls } from './kit.js';
import { barnDoor, chimney, cornice, door, gable, leanTo, ledge, post, sash, spaced } from './carpentry.js';

const f = new Frame(), cream = rgb(0xf2eada), dark = rgb(0x513d30);

/** The Knickerbocker Hotel, measured on p. 71 (from Market, in the 1890s) and p. 22 (from Main, about 1911).
 *  Heights are feet above the sidewalk at the corner. */
export function hotel(t, b, rnd) {
  const m = t.m, main = b.parts[0], porch = b.parts.find(p => p.porch), lv = t.level(main.poly, .6), y = lv.floor, up = h => y - .8 + h;
  const trim = rgb(0xf3efe4), look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: rgb(0xebe5d6), trim, edge: trim,
    roofColor: rgb(0x796855), soffit: rgb(0xb5ad9c), barge: true };
  const head = bounds(main.poly), [x0, , x1, z1] = head, mid = (x0 + x1) / 2;
  const info = { b, face: t.facing(b), main, look, rnd, lv, top: up(20.8) };
  const ridge = gable(m, f, head, up(20.8), 'v', .685, look, { over: 1.1, rake: 1.6 });
  const window = (w, s, h, high, wide = 2.4) => sash(m, w, s, up(h), wide, high, { trim, frame: dark, bars: 1, hood: true, glass: h > 9 ? 'shade' : 'curtains' });
  for (const p of b.parts) {
    if (p.porch) continue;
    if (p !== main && (p.storeys !== 2 || p.roof)) { t.wing(info, p); continue; }
    const r = bounds(p.poly), street = r[3] === z1, list = t.shell(p.poly, lv.foot, y, up(p === main ? 20.8 : 19.9), look);
    if (p !== main) { // a wing runs into the front block under a lower ridge
      const pitch = street ? .63 : .5;
      gable(m, f, [r[0], r[1], x0, r[3]], up(19.9), 'u', pitch, look, { ends: [true, false], over: 1.1, cut: [0, .75] });
      gable(m, f, [x0, r[1], mid, r[3]], up(19.9), 'u', pitch, look, { ends: [false, false], over: -.3, rake: 0 });
    }
    for (const w of list) {
      if (w.n[1] > .9 && street) {
        const row = (xs, h, high) => { for (const x of xs) if (x > r[0] + 1 && x < r[2] - 1) window(w, along(w, x, z1), h, high); };
        row([231.3, 241.7, 252.1, 263.2, 272.8, 283.5, 293.8, 305.2, 316.4], 11.8, 6.4);
        row([237.5, 252.6, 267.1, 298.9, 305.2, 316.4], 2.6, 6.1);
        if (p === main) continue;
        const entry = along(w, 287.7, z1);
        window(w, along(w, 278.5, z1), 2.5, 5.9, 5.8);
        door(m, w, entry, y, 4.8, 5.9, { trim, color: dark, double: true, transom: 1.6 });
        t.steps(w, entry, lv, 2.6);
        continue;
      }
      for (const [i, s] of spaced(w.len, 8, 4.7).entries()) {
        if (!t.open(w, s)) continue;
        window(w, s, 11.8, 6.4);
        if (w.n[0] > .9 && i === 3) door(m, w, s, y, 3.2, 7, { trim, color: dark }); else window(w, s, 2.6, 6.1);
      }
    }
  }
  const [, a, curb, d] = bounds(porch.poly), deck = [x1, a, curb, d];
  m.prism(f.rect(deck), lv.foot, up(.3), L.weathered, dark, { topLayer: L.plank, topColor: cream });
  leanTo(m, f, deck, up(10.9), 'u-', .06, look, { over: .4 });
  m.prism(f.rect([curb - .4, a, curb - .1, d]), up(9.5), up(10.3), L.paint, trim, { bottom: true });
  for (let i = 0; i < 8; i++) post(m, curb - .25, d - .3 - i * (d - a - .6) / 7, up(.3), up(9.5), trim, .15);
  chimney(m, mid - 1.5, z1 - 1.3, ridge - 4, up(31.4), 1.6);
  if (t.year > 1893) chimney(m, 268.4, z1 - 2.2, up(19), up(27.5), 1.6);
  if (t.year < 1913) {
    const board = f.rect([mid - .1, -70.5, mid + .1, -54.7]), side = walls(board)[1];
    m.prism(board, ridge, ridge + 1.1, L.paint, cream);
    t.signs?.board(m, side, .1, side.len - .1, ridge, ridge + 1.1, .04, 'HOTEL KNICKERBOCKER', null, 'white');
  } else { // by 1911 a dark board crossed the gable; its lettering can't be read
    const front = walls(f.rect(head))[2];
    front.block(m, 0, front.len, up(11.1), up(13.4), .3, L.paint, rgb(0x4a443c));
    m.cylinder(mid, z1 - 2.6, ridge - .3, ridge + 9, .16, .1, 8, L.paint, trim);
  }
}

/** Distance along a wall, from its left end as seen from outside, of a point on the plan. */
const along = (w, x, z) => (x - w.q[0]) * w.r[0] + (z - w.q[1]) * w.r[1];

/** The Bank of Eureka at Main and Market, p. 113. The camera was matched to the map, so the sizes are measured.
 *  Heights are feet above the street corner. */
export function eurekaBank(t, b, rnd) {
  const m = t.m, [main, rear] = b.parts, lv = t.level(main.poly, .35), up = h => lv.floor - .35 + h;
  const look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: rgb(0x9d8a6e), trim: rgb(0x44362c), roof: L.tin, roofColor: [.8, .8, .78] };
  // The Market wall is about 26 feet long in the photograph and 24 on the maps.
  const drawn = Math.max(...main.poly.filter(([x]) => x > bounds(main.poly)[2] - .1).map(([, z]) => z)), south = bounds(main.poly)[1] + 26.3;
  const plan = main.poly.map(([x, z]) => [x, Math.abs(z - drawn) < .1 ? south : z]);
  const list = t.shell(plan, lv.foot, lv.floor, up(16.6), look);
  const entry = list.find(w => Math.abs(w.n[0]) > .5 && w.n[1] < -.5), c = entry.len / 2;
  const north = list.find(w => w.n[1] < -.9 && w.len > 20), market = list.find(w => w.n[0] > .9 && w.len > 10);
  const [x0, z0, x1, z1] = bounds(plan);
  m.prism(plan.filter(([, z]) => z < south + .1), up(17.2), up(17.5), look.roof, look.roofColor);
  if (z1 > south + .1) { // the small projection on the alley side
    const xs = plan.filter(([, z]) => z === z1).map(([x]) => x);
    m.prism(f.rect([Math.min(...xs), south, Math.max(...xs), z1]), up(16.4), up(16.7), look.roof, look.roofColor);
  }

  // A deep dark cornice turns both corners of the entrance.
  const joined = [market, entry, north];
  ledge(m, joined, up(15.9), up(17), .16, L.paint, look.trim);
  ledge(m, joined, up(17), up(17.5), .7, L.paint, shade(look.trim, .85));
  ledge(m, joined, up(17.5), up(18.5), 1.5, L.paint, look.trim);

  const window = (w, s) => sash(m, w, s, up(3.45), 2.4, 6.85, { trim: look.trim, bars: 1, glass: 'shade' });
  for (const z of [70.95, 64.25, 61.3]) window(market, along(market, x1, z));
  for (const x of [322.1, 313.5, 307.3, 299.4, 293.5]) window(north, along(north, x, z0));
  door(m, entry, c, up(1.3), 3.2, 7.2, { trim: look.trim, color: rgb(0x3d2c22), transom: 2.2 });
  entry.block(m, c - 2.1, c + 2.1, up(-.6), up(1.3), 1.1, L.plank, [.8, .77, .72], 0, { under: false });
  // Bills beside the door. Their text is too small to read, apart from "National".
  const bill = (s0, s1, y0, y1, tone) => entry.quad(m, s0, s1, up(y0), up(y1), .1, L.paint, shade([.93, .91, .84], tone));
  for (const [y0, y1, tone] of [[3.7, 5.3, 1], [5.4, 6.6, .9], [6.7, 7.8, 1]]) bill(.42, c - 2.05, y0, y1, tone);
  for (const [y0, y1, tone] of [[2.5, 4.1, 1], [4.2, 5.8, .94], [7.3, 8.5, 1]]) bill(c + 2.05, entry.len - .42, y0, y1, tone);
  bill(c + 2.05, entry.len - .42, 5.9, 7.2, .22);
  if (b.kind === 'bank') {
    t.signs?.board(m, entry, c + 2.1, entry.len - .47, up(6.5), up(7), .12, 'NATIONAL', null, 'letters');
    const [from, to] = [324.5, 310.3].map(x => along(north, x, z0));
    t.signs?.board(m, north, from, to, up(12.85), up(14.45), .1, 'BANK OF EUREKA', null, 'letters');
  }

  // Pole on three legs over the entrance.
  const [x, z] = entry.plan(c, -1.6);
  m.cylinder(x, z, up(17.5), up(33), .17, .09, 8, L.weathered, rgb(0xb7ab97));
  for (const [u, v] of [[x1 + .2, z0 + 6.4], [x1 - 6.4, z0 - .2], [x - 4.4, z + 4.4]]) m.beam([u, up(18.3), v], [x, up(25.1), z], .24, L.weathered, look.trim);

  // The lower room behind, with its own dark band and a narrow door on Main.
  const back = t.shell(rear.poly, lv.foot, lv.floor, up(12.4), look), r = bounds(rear.poly);
  m.prism(rear.poly, up(12.2), up(12.5), look.roof, look.roofColor);
  const side = back.find(w => w.n[1] < -.9);
  side.block(m, 0, side.len, up(11.7), up(12.8), .35, L.paint, look.trim);
  door(m, side, along(side, 278, r[1]), up(1.2), 2.6, 7.2, { trim: look.trim, color: look.trim });
  t.steps(side, along(side, 278, r[1]), { floor: up(1.2) }, 1.6);
}

/** The frame German Bank of 1891 at 201 Market, measured from the museum's photograph of its corner and checked
 *  against the crowd at Main and Market. Heights are feet above the ground at the corner door. */
export function bank(t, b, rnd) {
  const m = t.m, [main] = b.parts, lv = t.level(main.poly, 1.9), corner = w => Math.abs(w.n[0]) > .5 && w.n[1] < -.5;
  const entry = walls(main.poly).find(corner), g = t.ground(...entry.plan(entry.len / 2, 1)), up = h => g + h;
  const white = rgb(0xf1ede2), look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: rgb(0xebe6d9), trim: white };
  const list = t.shell(main.poly, lv.foot, lv.floor, up(20.3), look, { base: L.clapboard });
  const [x0, z0] = bounds(main.poly);
  const north = list.find(w => w.n[1] < -.9), market = list.find(w => w.p[0] === x0 && w.n[0] < -.9), chamfer = list.find(corner);
  m.prism(main.poly, up(20.05), up(20.3), L.tin, [.8, .8, .78]);
  // A bracketed cornice and a plain frieze run round both fronts and the corner.
  for (const w of [north, chamfer, market]) {
    cornice(m, w, 0, w.len, up(21.3), 1.9, 1.1, white, { brackets: 2.3 });
    w.block(m, 0, w.len, up(18.6), up(19.1), .2, L.paint, white);
  }
  for (const w of list) if (w !== north && w !== chamfer && w !== market) w.block(m, 0, w.len, up(19.9), up(20.5), .2, L.paint, white);
  // Diagonal boards close the wall under the windows, down to the walk.
  for (const w of [north, market]) {
    const y0 = up(.7), y1 = up(4.5), uv = [[0, y0], [w.len, y0], [w.len, y1], [0, y1]].map(([a, c]) => [(a + c) * .7, (c - a) * .7]);
    w.quad(m, .4, w.len - .4, y0, y1, .06, L.clapboard, shade(white, .97), 1, uv);
    w.block(m, .4, w.len - .4, y1, y1 + .3, .14, L.paint, white);
  }
  // Two dark, sloping glazed frames at the foot of the Main wall. The
  // photograph doesn't establish whether they open into a cellar.
  const stile = rgb(0x756d5f);
  for (const x of [409.5, 414.5]) {
    const center = along(north, x, z0);
    const point = (s, f) => north.at(center + s, up(.65 + 2.7 * f), 1.15 - f);
    const panel = [point(-2.45, 0), point(2.45, 0), point(2.45, 1), point(-2.45, 1)];
    m.face(panel, panel.map(() => [0, 0]), L.paint, rgb(0x343d41));
    for (const s of [-2.4, 0, 2.4]) m.beam(point(s, 0), point(s, 1), .25, L.paint, stile);
    for (const h of [0, .5, 1]) m.beam(point(-2.45, h), point(2.45, h), .21, L.paint, stile);
  }
  const window = (w, s) => sash(m, w, s, up(4.9), 3.1, 4.4, { trim: white, bars: 1, glass: 'dark' });
  for (const x of [428.5, 419.9, 411.1]) window(north, along(north, x, z0));
  for (const z of [59, 64.6, 70]) window(market, along(market, x0, z));
  // The corner: pilasters, a narrow window beside the door, a tall panel with a diamond, and over the cornice
  // a pediment dated 1891 with a roundel. The steps rise about two feet from the walk.
  const s = (x, z) => along(chamfer, x, z);
  for (const [a, c] of [[0, .75], [chamfer.len - .75, chamfer.len]]) chamfer.block(m, a, c, lv.floor, up(18.6), .35, L.paint, white);
  sash(m, chamfer, s(403.7, 52.2), up(5.2), 1.6, 3.2, { trim: white, bars: 1, glass: 'dark' });
  door(m, chamfer, s(401.9, 54), lv.floor, 2.8, 7.2, { trim: white, color: rgb(0x3a2c23), transom: 1.6 });
  for (let i = 0; i < 3; i++) {
    const margin = .55 - i * .35;
    chamfer.block(m, margin, chamfer.len - margin, up(.45), lv.floor - .58 * i, 1.05 * (i + 1), L.plank, [.86, .8, .7]);
  }
  chamfer.block(m, 1, chamfer.len - 1, up(12.4), up(18.3), .12, L.paint, shade(white, .96));
  const relief = rgb(0x998e7a);
  const diamond = (w, h, size, depth) => {
    for (const scale of [1, .62, .27]) {
      const r = size * scale, mid = w.len / 2;
      const pts = [[-r, 0], [0, r * .58], [r, 0], [0, -r * .58]].map(([a, b]) => w.at(mid + a, up(h + b), depth));
      for (let i = 0; i < 4; i++) m.beam(pts[i], pts[(i + 1) % 4], .085, L.paint, relief);
    }
  };
  for (const h of [12.1, 15.8, 18.95, 20.4]) chamfer.block(m, .7, chamfer.len - .7, up(h), up(h + .17), .36, L.paint, white);
  chamfer.block(m, .7, chamfer.len - .7, up(18.85), up(20.46), .24, L.paint, white);
  diamond(chamfer, 19.78, .86, .31);
  for (const a of [.58, chamfer.len - .58]) {
    for (const [h, width, d] of [[12, .5, .48], [18.5, .58, .53], [19, .65, .63], [19.55, .72, .8]]) {
      chamfer.block(m, a - width / 2, a + width / 2, up(h), up(h + .46), d, L.paint, white);
    }
  }
  const cap = new Frame(Math.atan2(chamfer.r[1], chamfer.r[0]), ...chamfer.plan(chamfer.len / 2, .3)), half = chamfer.len / 2 + .2;
  m.prism(cap.rect([-half, -.5, half, .5]), up(21.3), up(24.4), L.paint, white);
  gable(m, cap, [-half, -.5, half, .5], up(24.4), 'v', 2.1 / half, { ...look, roof: L.paint, roofColor: white, edge: white, wall: L.paint, wallColor: white, barge: true }, { over: .35, rake: .3 });
  const face = walls(cap.rect([-half, -.5, half, .5])).find(w => w.n[0] * chamfer.n[0] + w.n[1] * chamfer.n[1] > .9);
  face.block(m, 0, face.len, up(22.2), up(22.6), .35, L.paint, white);
  t.signs?.board(m, face, .6, face.len - .6, up(22.75), up(24.2), .06, '1  8  9  1', null, 'white');
  diamond(face, 22.35, .56, .41);
  // Face the roundel out toward the street, below the peak.
  for (const [r, off, color] of [[.39, .12, dark], [.28, .14, white], [.2, .16, relief], [.1, .18, dark]]) {
    const ring = Array.from({ length: 16 }, (_, i) => face.at(face.len / 2 + r * Math.cos(i * Math.PI / 8), up(24.66 + r * Math.sin(i * Math.PI / 8)), off));
    m.face(ring, ring.map(() => [0, 0]), L.paint, color);
  }
  m.cylinder(...cap.from(0, 0), up(26.3), up(28.2), .05, .04, 6, L.paint, dark);
  // The name stands on the cornice of the Main Street front, as in both pictures.
  const [from, to] = [431.6, 411.2].map(x => along(north, x, z0));
  north.block(m, Math.min(from, to), Math.max(from, to), up(21.3), up(24.5), .2, L.paint, rgb(0x2f2a25));
  t.signs?.board(m, north, Math.min(from, to) + .2, Math.max(from, to) - .2, up(22.4), up(24.3), .22, 'GERMAN BANK', null, 'letters');
}

/** Mitschrich & Marcks and the Eureka Collection Agency, two joined two-storey fronts at 426 and 427 Main, measured
 *  from the museum's photograph taken across Main. Heights are feet above the walk, which is 0.6 above the ground.
 *  Each front keeps its own map's outline. The 1893 map draws the two as one building, divided here where the later maps divide it. */
export function agency(t, b, rnd) {
  const main = b.parts[0], [x0, z0, x1, z1] = bounds(main.poly), rect = (a, c) => [[a, z0], [c, z0], [c, z1], [a, z1]];
  // The 1904 outlines overlap by 1.2 feet. Use 425’s east wall for the
  // common edge, as on the 1898 plan, without moving either door.
  const west = t.year === 1904 && b.id === 'main-426' ? 449.6 : x0;
  const halves = b.id === 'main-426' && x1 > 470 ? [[x0, 462.1], [462.1, x1]] : [[west, x1]];
  for (const [a, c] of halves) agencyFront(t, b, rnd, a < 462, rect(a, c));
  const lv = t.level(main.poly, .9), look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: rgb(0xede7d8), trim: rgb(0xa89a82) };
  for (const p of b.parts.slice(1)) t.wing({ b, main, look, lv, top: lv.floor + 17, face: t.facing(b), rnd }, p);
}
function agencyFront(t, b, rnd, west, plan) {
  const m = t.m, [x0, z0, x1] = bounds(plan);
  const g = t.ground(462.1, z0), up = h => g + .6 + h, lv = t.level(plan, .9);
  const trim = rgb(0xa89a82), look = { ...t.look(b, b.parts[0], rnd), wall: L.clapboard, wallColor: rgb(0xede7d8), trim };
  const list = t.shell(plan, lv.foot, lv.floor, up(17.55), look);
  const front = list.find(w => w.n[1] < -.9), at = x => along(front, x, z0);
  m.prism(plan, up(17.3), up(17.55), L.tin, [.78, .78, .76]);
  for (const w of list) if (w !== front) w.block(m, 0, w.len, up(16.5), up(17.05), .15, L.paint, trim);
  // One deep cornice runs across both fronts. Over the east front it juts past the corner.
  const [s0, s1] = [at(x1), at(x0)].sort((a, c) => a - c);
  const edge = s0 - (west ? 0 : .9);
  front.block(m, edge, s1, up(17.05), up(18.3), .58, L.paint, shade(trim, .78));
  cornice(m, front, edge, s1, up(18.35), 1.25, .98, trim, { brackets: 0 });
  for (const [a, c] of [[s0, s0 + .45], [s1 - .45, s1]]) front.block(m, a, c, lv.floor, up(17.05), .12, L.paint, trim);
  const window = (x, wide) => sash(m, front, at(x), up(10.9), wide, 5.2, { trim, bars: 1, glass: west ? 'curtains' : 'shade' });
  if (west) {
    for (const x of [457.65, 453.5]) window(x, 2.2);
    if (t.year >= 1898) { // the sign in both photographs, which are later than the map of 1893
      front.block(m, at(461.4), at(449.6), up(18.35), up(19.85), .3, L.paint, rgb(0xe8e1cf));
      t.signs?.board(m, front, at(461.2), at(449.8), up(18.4), up(19.8), .31, 'MITSCHRICH & MARCKS', null, 'painted');
      t.signs?.board(m, front, at(458.6), at(452.7), up(9.28), up(10.7), .04, 'EUREKA', null, 'script');
      t.signs?.board(m, front, at(460.6), at(450.4), up(7.95), up(9.22), .04, 'COLLECTION AGENCY.', null, 'script');
    }
    sash(m, front, at(457.65), up(1.6), 5, 5.55, { trim, bars: 2, glass: 'screen' });
    door(m, front, at(452.15), up(0), 2.5, 7.36, { trim, color: rgb(0x2e241d) });
  } else {
    for (const x of [470.2, 465.1]) window(x, 2);
    const middle = at(466.4), entry = at(471.4);
    sash(m, front, middle, up(1.7), 6.4, 5.9, { trim, bars: 1, glass: 'screen' });
    for (const s of [middle - 1.07, middle + 1.07]) front.block(m, s - .065, s + .065, up(1.7), up(7.6), .1, L.paint, trim);
    front.block(m, middle - 3.75, middle + 3.75, up(1.15), up(1.4), .9, L.paint, trim);
    door(m, front, entry, up(0), 2.25, 6.95, { trim, color: rgb(0x614736), transom: 1.5, double: true });
    // The two tall door lights have round heads under a single transom.
    for (const s of [entry - .56, entry + .56]) {
      const head = Array.from({ length: 9 }, (_, i) => front.at(s + .38 * Math.cos(i * Math.PI / 8), up(6.03 + .38 * Math.sin(i * Math.PI / 8)), .11));
      const glass = [front.at(s - .38, up(3), .11), front.at(s + .38, up(3), .11), ...head];
      m.face(glass, glass.map(() => [0, 0]), L.paint, rgb(0x91a09a));
    }
  }
  t.steps(front, at(west ? 452.15 : 471.4), { floor: up(0) }, 1.5);
}

/** Frey and Straub's furniture store, p. 34: two mirrored shops under one cornice. Heights are feet above the street.
 *  By 1913 it was a dwelling, whose east gable shows behind the Baptist church on p. 200. */
export function straub(t, b, rnd) {
  const m = t.m, parts = b.parts.filter(p => !p.porch);
  // Both halves keep one floor, also in 1898 when the map numbers them separately.
  const lv = t.level(f.rect([-132.4, 426, -84, 448]), 0), up = h => lv.floor + h;
  const look = { ...t.look(b, parts[0], rnd), wall: L.clapboard, wallColor: rgb(0xe9e2d0), trim: rgb(0x463a31), edge: cream, soffit: rgb(0x463a31) };
  if (t.year > 1904) return straubDwelling(t, b, parts, lv, look, rnd);
  // One straight front: the picture and the 1893 and 1904 maps agree on it, though the 1898 map sets the east half back.
  const middle = -108.2, line = t.year === 1893 ? 426 : 422.7;
  const halves = parts.filter(p => p.storeys === 2).flatMap(p => {
    const [x0, z0, x1, z1] = bounds(p.poly), end = z1 - z0 + line;
    return x1 - x0 > 30 ? [[middle, line, x1, end], [x0, line, middle, end]] : x0 < middle - 5 ? [[x0, line, middle, end]] : [[middle, line, x1, end]];
  });
  for (const r of halves) {
    const [x0, z0, x1, z1] = r, eastern = x1 > middle + 5, foot = Math.min(lv.foot, t.level(f.rect(r), 0).foot);
    const party = w => Math.abs(w.p[0] - middle) < .1 && Math.abs(w.q[0] - middle) < .1;
    const list = t.shell(f.rect(r), foot, up(1), up(19.6), look, { skip: w => w.n[1] < -.9 || party(w) });
    if (!eastern && z1 > line + 30) { // the west half runs farther back
      const rear = walls(f.rect([x0, line + 22, middle, z1]))[1];
      rear.quad(m, 0, rear.len, foot, up(1), 0, L.stone, [.8, .78, .74]); rear.quad(m, 0, rear.len, up(1), up(19.6), 0, look.wall, look.wallColor);
    }
    // The tar or metal roof falls gently to the back.
    leanTo(m, f, r, up(23.6), 'v-', 3.6 / (z1 - z0), look, { over: .5 });
    const front = walls(f.rect(r))[0], k = front.len / 24.2;
    shopHalf(t, front, eastern ? d => front.len - d * k : d => d * k, up, look, eastern ? ['F R E Y', 'U N D', 'STRAUB'] : ['MŒBEL', 'U N D', 'SCHREINEREI']);
    for (const w of list) {
      if (w.n[1] < -.9 || w.len < 12 || party(w)) continue;
      for (const [i, s] of spaced(w.len, 10, 5.5).entries()) for (const h of [3.8, 14]) if (t.open(w, s) && (h > 10 || i % 2)) sash(m, w, s, up(h), 2.2, 5.6, { trim: look.trim, bars: 1 });
    }
  }
  for (const p of parts) if (p.storeys !== 2) t.wing({ b, main: parts[0], look, rnd, lv, top: up(20), face: t.facing(b) }, p);
}

/** One shop, drawn with `at(d)`: the distance along the front of a point d feet from the middle of the pair. */
function shopHalf(t, w, at, up, look, words) {
  const m = t.m, dark = look.trim, pier = rgb(0x9a8d78), flip = at(1) < at(0), span = (a, c) => (flip ? [at(c), at(a)] : [at(a), at(c)]);
  const block = (a, c, y0, y1, d, layer, color, off = 0) => w.block(m, ...span(a, c), up(y0), up(y1), d, layer, color, off);
  const [far, wide] = [24.2, 24.2];
  w.quad(m, 0, w.len, up(-1.4), up(1.1), 0, L.stone, [.8, .78, .74], [.55, .55, .8, .8]);
  w.quad(m, 0, w.len, up(1), up(12.6), 0, L.paint, shade(dark, .9));
  w.quad(m, 0, w.len, up(12.6), up(24), 0, look.wall, look.wallColor);
  block(far - .5, far, 1, 22, .12, L.paint, dark);

  // Shop windows either side of a double door. The upper panes hold small colored lights.
  for (const [a, c] of [[1.55, 4.15], [6, 8.55], [16.7, 18.6], [20.1, 22.1]]) {
    const [s0, s1] = span(a, c);
    sash(m, w, (s0 + s1) / 2, up(3.3), s1 - s0, 6.1, { trim: dark, glass: 'goods', bars: 1, plain: true });
    for (let i = 0; i < 4; i++) w.quad(m, s0 + (s1 - s0) * (i + .08) / 4, s0 + (s1 - s0) * (i + .92) / 4, up(9.5), up(10.2), .07, L.window, i % 2 ? [1, .8, .5] : [.8, 1, .85]);
  }
  for (const [a, c] of [[0, 1.2], [4.55, 5.6], [8.95, 9.9], [15.1, 16.3], [18.95, 19.75], [22.5, 23.5]]) block(a, c, 1.2, 10.4, .2, L.paint, pier);
  for (const [a, c] of [[1.2, 8.95], [16.3, 22.5]]) block(a, c, 1.1, 3.1, .12, L.batten, shade(dark, 1.3));
  const [d0, d1] = span(10.3, 14.5);
  door(m, w, (d0 + d1) / 2, up(1.1), 3.6, 7.4, { trim: dark, color: rgb(0x5a4a3c), double: true, transom: 1.7 });

  // Upper floor: two windows and a door that opens on the deck over the porch.
  const hood = (s, half) => { w.block(m, s - half, s + half, up(20), up(20.35), .3, L.paint, dark); w.block(m, s - half - .2, s + half + .2, up(20.35), up(20.65), .55, L.paint, dark); };
  for (const d of [5.05, 19.5]) { sash(m, w, at(d), up(14), 1.9, 6, { trim: dark, bars: 1, glass: 'shade' }); hood(at(d), 1.45); }
  door(m, w, at(12.5), up(12.15), 2.4, 6.55, { trim: dark, color: shade(dark, 1.2), transom: 1.2 }); hood(at(12.5), 1.85);
  // Diagonal boards fill the wall between the deck and the window sills, and the doors cut through them.
  for (const [a, c] of [[0, 11.05], [13.95, 24.2]]) {
    const [s0, s1] = span(a, c), turn = (s, h) => [(s + h) * .7071, (h - s) * .7071];
    m.face([w.at(s0, up(12), .06), w.at(s1, up(12), .06), w.at(s1, up(13.75), .06), w.at(s0, up(13.75), .06)], [turn(s0, 12), turn(s1, 12), turn(s1, 13.75), turn(s0, 13.75)], L.clapboard, rgb(0x7f7263));
    w.block(m, s0, s1, up(13.7), up(13.88), .16, L.paint, dark);
  }

  // Cornice on brackets, with a small pedimented sign over each upper door.
  block(0, wide, 21.8, 22.4, .16, L.paint, dark); block(0, wide, 23.1, 24.1, .1, L.paint, shade(dark, .8));
  block(0, wide + 1.2, 24.1, 24.45, .95, L.paint, cream); block(0, wide + 1.35, 24.45, 24.85, 1.3, L.paint, cream);
  for (const d of [0, 8.2, 16.4, far - .2]) block(Math.max(0, d - .16), d + .16, 22.6, 24.1, .85, L.paint, dark);
  const [p0, p1] = span(9.1, 16.3), c = (p0 + p1) / 2, back = -.5;
  const face = [[p0, 24.8], [p1, 24.8], [p1, 26.7], [c, 28.35], [p0, 26.7]];
  m.face(face.map(([s, h]) => w.at(s, up(h), .35)), face, L.paint, cream); m.face(face.map(([s, h]) => w.at(s, up(h), back)).reverse(), face.slice().reverse(), L.paint, cream);
  for (const [q, r] of [[p0, c], [p1, c]]) m.beam(w.at(q + (q < c ? -.2 : .2), up(26.7), 0), w.at(r, up(28.45), 0), 1.2, L.paint, dark, .24);
  for (const h of [25, 26.5]) w.block(m, p0, p1, up(h), up(h + .22), .5, L.paint, dark);
  w.block(m, c - .3, c + .3, up(24.9), up(26.6), .46, L.paint, dark);
  for (const s of [p0, p1]) { w.block(m, s - .16, s + .16, up(24.8), up(27.1), .5, L.paint, dark); m.cylinder(...w.plan(s, .2), up(27.1), up(27.7), .17, .05, 6, L.paint, dark); }

  // Porch: a flat deck, level with the upper doors, over a dark band on posts with sawn brackets.
  const out = 5.6, deck = [w.at(0, up(12), out), w.at(w.len, up(12), out), w.at(w.len, up(12.1), .02), w.at(0, up(12.1), .02)];
  m.face(deck, [[0, 0], [w.len, 0], [w.len, 5.6], [0, 5.6]], L.plank, [.88, .85, .8]); m.face(deck.map(([x, y, z]) => [x, y - .14, z]).reverse(), [[0, 5.6], [w.len, 5.6], [w.len, 0], [0, 0]], L.plank, shade(dark, .8), .6);
  for (const end of [0, w.len]) m.beam(w.at(end, up(11.8), 0), w.at(end, up(11.8), out), .16, L.paint, dark, .4);
  w.block(m, 0, w.len, up(11.75), up(12), .3, L.paint, dark, out - .2); w.block(m, 0, w.len, up(10.7), up(11.8), .18, L.paint, shade(dark, .75), out - .2);
  w.block(m, 0, w.len, up(.5), up(1.05), out + .3, L.plank, [.88, .85, .8], 0, { under: true });
  const stops = [0, 9.4, 15.5, 24.2];
  for (const [i, d] of stops.entries()) {
    const s = at(Math.min(d, 24)), [x, z] = w.plan(s, out - .1);
    m.beam([x, t.ground(x, z) - .4, z], [x, up(3.4), z], .62, L.paint, pier); m.beam([x, up(3.4), z], [x, up(11), z], .34, L.paint, dark);
    for (const k of [-1, 1]) if ((i || k > 0 !== flip) && (i < 3 || k > 0 === flip)) for (const [u, v] of [[.2, .9], [.55, .5], [.9, .22]]) w.block(m, s + (k > 0 ? 0 : -u), s + (k > 0 ? u : 0), up(10.7 - v), up(10.8), .1, L.paint, cream, out - .16, { under: true });
    // Keep the painted sign for as long as the storefront has this porch.
    if (words && i < 3) {
      const [a, e] = span(d + 1.1, stops[i + 1] - 1.1), q = flip ? words[2 - i] : words[i];
      t.signs?.board(m, w, a, e, up(10.75), up(11.75), out, q, null, 'letters');
    }
  }
  if (words && t.year === 1893) for (const [a, c2] of [[2, 8.6], [16.4, 22.6]]) block(a, c2, 2.4, 2.65, 1.6, L.plank, [.85, .82, .76], .5); // benches
}

function straubDwelling(t, b, parts, lv, look, rnd) {
  const m = t.m, up = h => lv.floor + h, r = bounds(parts[0].poly), depth = 20.9, front = [r[0], r[1], r[2], r[1] + depth], pale = { ...look, trim: rgb(0xb9ac95), barge: true };
  const list = t.shell(parts[0].poly, lv.foot, up(1), up(25.6), pale), east = Math.max(...parts[0].poly.filter(([, z]) => z > front[3] + 1).map(([x]) => x));
  gable(m, f, front, up(25.6), 'u', .67, pale, { over: 1.3, rake: 1.1 });
  gable(m, f, [r[0], front[3] - 8, east, r[3]], up(25.6), 'v', .4, pale, { over: 1, rake: 1, ends: [false, true] });
  for (const w of list) {
    if (w.n[0] > .9 && w.p[0] > r[2] - .1) continue; // no openings show in this wall
    const north = w.n[1] < -.9;
    for (const [i, s] of (north ? [5.05, 12.5, 19.5, 28.9, 35.9, 43.35].map(d => d * w.len / 48.4) : spaced(w.len, 10.5, 5)).entries()) {
      if (!t.open(w, s)) continue;
      if (north && i === 1) { door(m, w, s, up(1), 3, 7, { trim: pale.trim, color: look.trim }); t.steps(w, s, { floor: up(1) }); }
      else sash(m, w, s, up(3.6), 2.3, 5.8, { trim: pale.trim, bars: 1 });
      sash(m, w, s, up(14), 1.9, 6, { trim: pale.trim, bars: 1 });
    }
  }
  chimney(m, r[0] + 14, r[1] + depth / 2, up(30), up(36), 1.7);
  for (const p of b.parts.filter(q => q.porch)) t.wing({ b, main: parts[0], look: pale, rnd, lv: { floor: up(1), foot: lv.foot }, top: up(25), face: t.facing(b) }, p);
}

/** Charles Pfeffer's roller mill, p. 113. Heights are feet above the yard, measured in the photograph.
 *  Its long iron front and loading porch are on the 1898 map alone. */
export function rollerMill(t, b, rnd) {
  const m = t.m, main = b.parts[0], lv = t.level(main.poly, 0), yard = t.ground(440, 935), up = h => yard + h, front98 = t.year === 1898;
  const [x0, z0, x1, z1] = bounds(main.poly), x = (x0 + x1) / 2;
  const siding = rgb(0xa08e70), look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: siding,
    trim: shade(siding, .8), edge: shade(siding, .62), soffit: dark, roof: L.shingle, roofColor: rgb(0xa39a89) };
  const list = t.shell(f.rect([x0, z0, x1, z1]), lv.foot, up(2.2), up(25), look);
  const ridge = gable(m, f, [x0, z0, x1, z1], up(25), 'v', .92, look, { over: 1.4 });
  const [front, east, back, west] = list, c = front.len / 2, pale = rgb(0xd6cdb8);
  sash(m, front, c, up(27.1), 2.2, 5.9, { trim: pale, frame: pale, bars: 3, glass: 'shade' });
  front.quad(m, .05, front.len - .05, up(21.6), up(24.7), .06, L.paint, [.94, .92, .86]);
  t.signs?.board(m, front, .3, front.len - .3, up(21.7), up(24.6), .1, 'Eureka Roller Mills', null, 'stencil');
  // The surviving picture shows one small window on the west side, by the south corner.
  sash(m, west, along(west, x0, 982.8), up(20), 2.3, 2.8, { trim: look.trim, frame: pale, bars: 1, glass: 'shade' });
  for (const s of [9, 24, 39]) for (const h of [5, 16]) if (t.open(east, s)) sash(m, east, s, up(h), 2.6, 4.6, { trim: look.trim, frame: pale, bars: 3, glass: 'dark' });
  if (t.open(back, 13)) sash(m, back, 13, up(16), 2.6, 4.6, { trim: look.trim, frame: pale, bars: 3, glass: 'dark' });
  // Square ventilator with a pointed cap on the ridge.
  const vent = f.rect([x - 1.6, 969, x + 1.6, 972.6]), tip = [x, ridge + 3.5, 970.8];
  m.prism(vent, ridge - 1.6, ridge + 2.3, L.clapboard, pale);
  for (const w of walls(f.rect([x - 1.9, 968.7, x + 1.9, 972.9]))) m.face([w.at(0, ridge + 2.3), w.at(w.len, ridge + 2.3), tip], [[0, 0], [w.len, 0], [w.len / 2, 2]], L.tin, shade(pale, .8));

  if (front98) millFront(t, b, up, look, lv, front);
  else if (t.open(front, c)) { barnDoor(m, front, c, up(2.2), 7, 8, { trim: look.trim, color: siding, sliding: true }); if (t.year === 1893) t.steps(front, c, { floor: up(2.2) }); }
  const drawn = p => front98 && (p.porch || p.wall === 'iron' || bounds(p.poly)[2] < x0 + 1 && bounds(p.poly)[1] < 950);
  for (const p of b.parts.slice(1)) if (!drawn(p)) t.wing({ b, main, look, lv: { ...lv, floor: up(2.2) }, top: up(25), face: t.facing(b), rnd }, p);

  // The map gives the iron chimney forty feet above the engine house roof. Three pipes and a vent show in 1898.
  const stacks = { 1893: [[469.5, 1003, 51, .85], [469.5, 1013, 49, .85]], 1898: [[477.9, 1014.5, 54, .85], [475.5, 1014.8, 50.5, .32], [472, 1014.5, 50.3, .85], [482, 1014.5, 43.6, .24]], 1904: [[475, 1005.5, 52, .95]] }[t.year];
  for (const [sx, z, high, r] of stacks) {
    m.cylinder(sx, z, up(9), up(high), r * 1.04, r, 12, L.paint, rgb(r > .5 ? 0x7d766c : 0x4a433c));
    if (r > .5) { m.cylinder(sx, z, up(high - .5), up(high), r * 1.12, r * 1.12, 12, L.paint, dark); t.smoke.push({ x: sx, y: up(high), z, size: 1.1, id: t.index }); }
  }
}

/** The one-storey front of about 1898: an iron-clad flour warehouse and an open porch under one long metal roof. */
function millFront(t, b, up, look, lv, wall) {
  const m = t.m, [x0, xm, x1] = [408.7, 457.3, 478.9], [z0, zm, z1] = [922.3, 942.1, 966], pitch = .27;
  const iron = { ...look, wall: L.corrugated, wallColor: [.7, .69, .66], trim: rgb(0x6f675b), roof: L.tin, roofColor: [1, 1, .98], edge: rgb(0x6a6256) };
  const list = t.shell(f.rect([x0, z0, xm, z1]), lv.foot - .6, up(2.2), up(12.3), iron, { corners: false });
  gable(m, f, [x0, z0, xm, z1], up(12.3), 'u', pitch, iron, { over: 1, rake: .3, ends: [true, false] });
  leanTo(m, f, [xm, z0, x1, zm], up(12.3 + (zm - z0) * pitch), 'v+', pitch, iron, { over: 1 });
  const north = list[0], at = x => along(north, x, z0), pale = rgb(0xb9b1a1);
  sash(m, north, at(427.8), up(6), 2.4, 4.7, { trim: pale, frame: pale, bars: 3, glass: 'dark' });
  door(m, north, at(418), up(2.2), 3, 6.8, { trim: iron.trim, color: iron.trim, light: false }); // place estimated: men on a wagon hide this stretch
  const west = list[3], side = z => along(west, x0, z);
  if (t.open(west, side(954))) barnDoor(m, west, side(954), up(2.2), 7, 7.5, { trim: iron.trim, color: look.wallColor, sliding: true });

  // Porch floor, posts and sacks of flour waiting to be loaded.
  m.prism(f.rect([xm, z0, x1, zm]), up(2.5), up(3.1), L.plank, [.86, .83, .77], { bottom: true });
  const eastEnd = walls(f.rect([xm, z0, x1, zm]));
  for (const w of eastEnd.slice(0, 2)) w.quad(m, 0, w.len, lv.foot - .6, up(2.6), -.4, L.plank, [.5, .47, .42], .6);
  for (const x of [477.8, 471.7, 466.4, 461]) post(m, x, z0 + .5, up(3.1), up(12.2), look.edge, .2, true);
  for (const z of [929, 935.6]) post(m, x1 - .6, z, up(3.1), up(13.6 + (z - 929) * pitch), look.edge, .2, true);
  barnDoor(m, wall, 13, up(3.1), 6, 7.6, { trim: look.trim, color: look.wallColor, sliding: true });
  for (const [x, z, tiers] of [[474.5, 926.4, 3], [468.8, 926, 2], [463.6, 926.8, 2], [460, 930, 3], [475.8, 933, 2]]) for (let i = 0; i < tiers; i++) for (const d of [-1.1, 0, 1.1]) {
    m.cylinder(x + d, z + (i % 2) * .3, up(3.1 + i * 1.35), up(4.35 + i * 1.35), .5, .44, 7, L.paint, shade([.93, .9, .82], .94 + .05 * ((i + d) % 2)));
  }

  // A little lean-to where something entered the mill above the warehouse, and a stay down from the eave.
  const box = f.rect([452.3, 957, xm, 970.4]), low = up(15);
  for (const w of walls(box)) if (w.n[0] < .5) w.quad(m, 0, w.len, low - 4, up(20.2), 0, look.wall, shade(look.wallColor, .8));
  leanTo(m, f, [452.3, 957, xm, 970.4], up(22.5), 'u+', .44, { ...iron, wall: look.wall, wallColor: look.wallColor }, { over: .3 });
  m.beam([455.9, up(25.2), 960.1], [456.6, up(16), 980.5], .16, L.paint, dark);

  // The spout falls to the warehouse roof. The map runs it straight across at the same place.
  const point = u => [483.3 + 79 * u, up(24.3 - 13.6 * u), 966 - 7.5 * u];
  m.beam(point(0), point(1), 1.05, L.weathered, rgb(0x5c5146));
  for (const [u, spread] of [[.42, 4], [.76, 2.6]]) {
    const [x, y, z] = point(u);
    for (const d of [-1, 1]) m.beam([x + 2, t.ground(x + 2, z) - .5, z + d * spread], [x, y - .3, z], .34, L.weathered, rgb(0x5c5146));
    m.beam([x, y - 4.2, z], point(u + .055), .26, L.weathered, rgb(0x5c5146)); m.beam([x, y - 4.2, z], point(u - .055), .26, L.weathered, rgb(0x5c5146));
  }
}
