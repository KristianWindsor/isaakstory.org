// The 1913 plan supplies the walls and three levels. The long west front
// on the postcard shows how the top level fits into the roof.
import { Frame, bounds, LAYER as L, rgb, shade, walls } from './kit.js';
import { cornice, door, gable, hip, post, sash } from './carpentry.js';

export function college(t, b) {
  const m = t.m, plan = b.parts[0], detail = t.looks[b.id];
  const [west, north, east, south] = bounds(plan.poly);
  const mid = (north + south) / 2, cx = (west + east) / 2;
  const left = plan.poly[0][0], right = plan.poly.find(p => p[1] === south && p[0] > cx)[0];
  const f = new Frame(), trim = rgb(0xebe1cc), stone = rgb(0xc5bba4);
  const roof = rgb(0x746658);
  const look = {
    wall: L.stucco, wallColor: rgb(0xe4d4b7), masonry: true, trim,
    edge: trim, soffit: stone, barge: true, roof: L.composition, roofColor: roof,
  };
  const lv = t.level(plan.poly, 4), floor = lv.floor, eave = floor + 24.8;
  const list = t.shell(plan.poly, lv.foot, floor, eave, look, { base: L.stone });
  const window = (w, s, y, dx = 2.75, dy = 6.5) =>
    sash(m, w, s, y, dx, dy, { trim: stone, frame: rgb(0x524738), bars: 1, glass: 'dark', plain: true, off: y < floor ? .1 : 0 });

  for (const w of list) {
    cornice(m, w, 0, w.len, eave, 1.35, 1, trim, { brackets: 0 });
    w.block(m, 0, w.len, floor - .4, floor + .05, .33, L.paint, trim);
    if (w.len < 12) continue;
    const front = w.n[0] < -.9, wing = w.len > 40;
    const positions = wing ? [5, 8.4, 15.5, 18.9, 29] : [5.1, 8.5, 15.2, 18.6];
    if (Math.abs(w.n[1]) > .9) positions.splice(0, positions.length, 8, 12, 29, 33);
    for (const offset of positions) {
      const s = wing && w.q[1] > mid ? w.len - offset : offset;
      if (s < 2 || s > w.len - 2) continue;
      for (const y of [floor + 3, floor + 15]) window(w, s, y);
      if (offset !== 29) window(w, s, floor - 3.75, 2.6, 2.6);
    }
    if (front) {
      // Shallow diamond panels in the band between the two rows of windows.
      for (let s = 4; s < w.len - 2; s += 8.4) {
        const ring = [[-2.4, 0], [0, 1.35], [2.4, 0], [0, -1.35]].map(([u, y]) => w.at(s + u, floor + 12 + y, .15));
        ring.forEach((v, i) => m.beam(v, ring[(i + 1) % 4], .27, L.paint, shade(stone, .68)));
      }
    }
  }

  hip(m, f, [left, north, right, south], eave, .75, look, { over: 1.5 });
  hip(m, f, [west, mid - 11.8, east, mid + 11.8], eave, .75, look, { over: 1.25 });
  for (const distance of detail.dormers) {
    const central = distance === 0, x = central ? west + 1 : left + 1.75;
    const z = mid + distance, w = central ? 15 : 11.4;
    const rect = [x, z - w / 2, x + 13, z + w / 2], base = eave + .2, top = eave + 7.7;
    m.prism(f.rect(rect), base, top, L.clapboard, look.wallColor, { top: false });
    const face = walls(f.rect(rect))[3];
    for (const ds of (central ? [-4.5, -1.5, 1.5, 4.5] : [-3, 0, 3])) window(face, w / 2 + ds, base + .9, 2.2, 5.4);
    if (central) gable(m, f, rect, top, 'u', .43, look);
    else hip(m, f, rect, top, .32, look);
  }

  for (const offset of detail.porches) {
    const z = mid + offset;
    const w = list.find(w => w.n[0] < -.9 && Math.abs(w.q[0] - left) < .2 && z > w.q[1] && z < w.p[1]);
    const s = z - w.q[1];
    door(m, w, s, floor, 5, 8.2, { trim, double: true, transom: 1.6 });
    for (let i = 0; i < 8; i++) {
      w.block(m, s - 4, s + 4, lv.foot, floor - i * .62, 2.3 + i * .86, L.concrete, stone);
    }
    for (const side of [-1, 1]) post(m, left - 2.1, z + side * 4, floor, floor + 10, trim, .23);
    gable(m, f, [left - 3.2, z - 5, left, z + 5], floor + 10, 'u', .53, look);
  }

  // Open cupola over the front bay, just behind the central dormer. Measured on the postcard.
  const ux = west + 10.3, base = floor + 37.4;
  const deck = [ux - 4.4, mid - 4.4, ux + 4.4, mid + 4.4];
  m.prism(f.rect(deck), base - 7, base, L.clapboard, look.wallColor);
  for (const [x, z] of f.rect(deck)) post(m, x, z, base, base + 5, trim, .31);
  m.cylinder(ux, mid, base + .9, base + 4.3, 1.8, .62, 12, L.paint, shade(roof, .53));
  const tip = hip(m, f, deck, base + 5, 1.8, look, { over: .7 });
  m.cylinder(ux, mid, tip, tip + .8, .19, .07, 8, L.paint, roof);
}
