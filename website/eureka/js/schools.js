// The two successive schools at Third and Pfeffer, photographed on
// pp. 182–183 of Eureka 1887–1937. Dimensions are in feet.
import { Frame, bounds, rgb, LAYER as L, walls } from './kit.js';
import { bell, chimney, cornice, door, gable, hip, post, sash } from './carpentry.js';

const white = rgb(0xf5efe0), dark = rgb(0x534137);

export function frameSchool(t, b, rnd) {
  const m = t.m, p = b.parts[0], f = new Frame();
  const [x0, z0, x1, z1] = bounds(p.poly), lv = t.level(p.poly, 1.5), y = lv.floor, top = y + 24.8, [low, high] = [3.3, 15.6]; // window sills
  const look = { ...t.look(b, p, rnd), wallColor: rgb(0xe9e4d3), trim: white, barge: true,
    roofColor: rgb(0x605349), soffit: dark, edge: white };
  const list = t.shell(p.poly, lv.foot, y, top, look);
  const south = list.find(w => w.n[1] > .9 && w.len > 20);
  const east = list.find(w => w.n[0] > .9 && w.len > 20);
  // The low hip returns around the corner between the two pediments.
  hip(m, f, [x0, east.p[1], x1, east.q[1]], top, .3, look, { over: 1.05 });
  gable(m, f, [x0, z0, south.p[0], z1], top, 'v', .48, look, { over: 1.35 });
  gable(m, f, [x0 + 12, east.p[1], x1, east.q[1] - 10], top, 'u', .5, look, { ends: [false, true], over: 1.35 });
  const window = (w, s, h, height = 6.6) => sash(m, w, s, y + h, 2.55, height, { trim: white, frame: dark, hood: true, glass: 'dark' });
  for (const w of list) {
    if (w.len < 5) continue;
    w.block(m, 0, w.len, top - .6, top, .48, L.paint, white);
    if (w === east) {
      const c = w.len / 2;
      door(m, w, c, y, 4.6, 7.5, { trim: white, color: dark, double: true, transom: 1.75 });
      t.steps(w, c, lv);
      for (const s of [c - 6, c + 6]) window(w, s, 6.2, 3.4);
      for (const s of [c - 1.65, c + 1.65]) window(w, s, high);
      for (const s of [4.5, w.len - 4.7]) for (const h of [low, high]) window(w, s, h);
    } else {
      const count = Math.max(1, Math.round(w.len / 8.5));
      for (let i = 0; i < count; i++) for (const h of [low, high]) window(w, (i + .5) * w.len / count, h);
    }
  }
  const x = x1 - 6, z = z1 - 7, base = top + 3.4, deck = [x - 2.6, z - 2.6, x + 2.6, z + 2.6];
  m.prism(f.rect(deck), top, base, L.clapboard, white);
  for (const [u, v] of f.rect(deck)) post(m, u, v, base, base + 3.8, white, .18, true);
  m.beam([x - 2.6, base + 3.7, z], [x + 2.6, base + 3.7, z], .3, L.paint, dark);
  bell(m, x, z, base + .65, 1.1, base + 3.7);
  for (const dir of ['u', 'v']) gable(m, f, deck, base + 3.8, dir, .76, look, { over: .52, rake: .52 });
  m.cylinder(x, z, base + 5.6, base + 11.6, .095, .047, 8, L.paint, dark);
  chimney(m, x0 + 13, z0 + 10, top, top + 9);
}

export function brickSchool(t, b, rnd) {
  const m = t.m, p = b.parts[0], [x0, z0, x1, z1] = bounds(p.poly);
  const lv = t.level(p.poly, 4.3), y = lv.floor, top = y + p.height - 4;
  const look = { ...t.look(b, p, rnd), wallColor: [.89, .83, .76], roofColor: rgb(0x524d49),
    trim: rgb(0xe7dcc4), soffit: dark, edge: white };
  const list = t.shell(p.poly, lv.foot, y, top, look, { base: L.stone });
  const front = list.find(w => w.n[0] > .5 && w.n[1] > .5 && w.len > 10);
  const north = list.find(w => w.n[1] < -.9 && w.p[1] === z0);
  const mainZ = list.find(w => w.n[0] > .9 && w.len > 30).p[1];
  // One hipped roof, cut back to the tower instead of several overlapping
  // hips on the narrow rectangles either side of the diagonal.
  const roof = [[x0 - 1.7, mainZ - 1.7], [x1 + 1.7, mainZ - 1.7], [x1 + 1.7, front.p[1] + 1],
    [front.q[0] + 1, z1 + 1.7], [x0 - 1.7, z1 + 1.7]];
  const peak = [(x0 + x1) / 2, top + 15, (z1 + mainZ) / 2];
  for (const w of walls(roof)) {
    const run = Math.hypot(peak[0] - w.p[0], peak[2] - w.p[1]);
    m.face([w.at(0, top - .6), w.at(w.len, top - .6), peak], [[0, 0], [w.len, 0], [w.len / 2, run]], L.shingle, look.roofColor);
    w.block(m, 0, w.len, top - 1.1, top - .6, 1.85, L.paint, white, -1.85);
  }
  hip(m, new Frame(), [north.p[0], z0, north.q[0], mainZ + 12], top, .54, look);
  for (const w of list) {
    if (w.len < 10) continue;
    w.block(m, 0, w.len, y - .8, y - .18, .32, L.paint, look.trim);
    if (w === front) continue;
    const count = w.len > 35 ? 5 : Math.max(1, Math.floor(w.len / 8));
    for (let i = 0; i < count; i++) {
      const s = (i + .5) * w.len / count;
      sash(m, w, s, y - 3.9, 2.65, 2.75, { trim: white, off: .09, glass: 'dark', plain: true });
      for (const h of [y + 2.25, (y + top) / 2 + 2.25]) {
        sash(m, w, s, h, 3.1, 7, { trim: look.trim, frame: white, bars: 1, glass: rnd.pick(['dark', 'shade']) });
      }
    }
  }
  const c = front.len / 2;
  door(m, front, c, y, 6, 7.8, { trim: look.trim, color: dark, double: true, transom: 1.4 });
  for (let i = 0; i < 7; i++) {
    front.block(m, c - 4, c + 4, lv.foot, y - .1 - i * .6, 1.5 + i * .94, L.concrete, look.trim);
  }
  const arch = Array.from({ length: 17 }, (_, i) => front.at(c + 4 * Math.cos(i * Math.PI / 16), y + 8.9 + 2.7 * Math.sin(i * Math.PI / 16), .28));
  m.face(arch, arch.map(() => [0, 0]), L.paint, dark);
  for (let i = 1; i < arch.length; i++) m.beam(arch[i - 1], arch[i], .6, L.brick, look.wallColor);
  front.block(m, c - 5.6, c + 5.6, y + 12.1, y + 14, .34, L.stone, look.trim);
  for (const s of [c - 1.73, c + 1.73]) sash(m, front, s, y + 15.5, 3.1, 7, { trim: white, bars: 1, glass: 'dark' });

  // The survey's 70 feet includes the slender pole in this interpretation.
  const [x, z] = front.plan(c, -7), f = new Frame(Math.atan2(front.r[1], front.r[0]), x, z);
  const podium = [-7.5, -7.5, 7.5, 7.5], cap = [-4.2, -4.2, 4.2, 4.2];
  const ledge = top + 6, stage = ledge + 3.8;
  m.prism(f.rect(podium), top - 1.5, ledge, L.brick, look.wallColor);
  for (const w of walls(f.rect(podium))) {
    cornice(m, w, 0, w.len, ledge, 1.65, 1.1, look.trim, { brackets: 0 });
    for (const s of [4, 7.5, 11]) sash(m, w, s, top + 1, 2.65, 2.9, { trim: white, glass: 'dark', bars: 1, plain: true });
  }
  hip(m, f, podium, ledge + .45, 1, look, { over: .5, deck: 4 });
  for (const [u, v] of f.rect(cap)) post(m, u, v, stage, stage + 7, dark, .46, true);
  m.prism(f.rect(cap), stage + 6.9, stage + 8, L.paint, dark, { bottom: true });
  bell(m, x, z, stage + 1, 1.95, stage + 7);
  const tip = hip(m, f, cap, stage + 8, 1.75, look, { over: .65 });
  m.cylinder(x, z, tip - .6, lv.floor + 65.7, .2, .09, 8, L.paint, dark);
  chimney(m, x0 + 18, mainZ + 18, top, top + 15.5, 3);
  t.smoke.push({ x: x0 + 18, y: top + 16, z: mainZ + 18, size: 1.6, id: t.index });
}
