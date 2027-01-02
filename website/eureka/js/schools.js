// The two successive schools at Third and Pfeffer, photographed on
// pp. 182–183 of Eureka 1887–1937. Dimensions are in feet.
import { Frame, bounds, rgb, LAYER as L, walls } from './kit.js';
import { bell, chimney, cornice, door, gable, gableLight, hip, post, sash, spire } from './carpentry.js';

const white = rgb(0xf5efe0), dark = rgb(0x534137);

/** The 1920 creamery picture shows a light-colored neck, a dark rim
 *  and a shallow cap. Its purpose and the hidden side are uncertain. */
function creameryCap(m, f, x, z, eave) {
  const base = f.rect([x - 2, z - 2, x + 2, z + 2]);
  m.prism(base, eave, eave + 3.5, L.clapboard, white);
  m.prism(f.rect([x - 2.15, z - 2.15, x + 2.15, z + 2.15]), eave + 3.5, eave + 3.77, L.paint, dark);
  m.cylinder(x, z, eave + 3.77, eave + 5.65, 1.22, 1.22, 20, L.tin, white);
  m.cylinder(x, z, eave + 5.65, eave + 5.85, 1.22, 1.9, 24, L.paint, dark, { cap: false });
  m.cylinder(x, z, eave + 5.85, eave + 6.18, 1.9, 1.9, 24, L.paint, dark);
  m.cylinder(x, z, eave + 6.18, eave + 6.82, 1.9, .1, 24, L.tin, white);
}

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
  const moved = b.id === 'market-242-b', creamery = b.kind === 'creamery';
  const end = east.q[1] - (moved ? 3.5 : 10);
  gable(m, f, [x0 + 12, east.p[1], x1, end], top, 'u', moved ? .39 : .5, look, { ends: [false, true], over: 1.35 });
  gableLight(m, east, east.q[1] - (east.p[1] + end) / 2, top + 3, .35, .92, white, dark);
  const pediment = moved ? list.find(w => w.n[1] < -.9 && w.len > 20) : south;
  gableLight(m, pediment, pediment.len / 2, top + (moved ? 2.55 : 3.5), .95, .95, white, dark);
  // At the new corner the paired lights still face east. The newspaper
  // photograph looks back at the other side of the entrance, from the north.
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
    } else if (creamery && w.n[1] < -.9 && w.len > 20) {
      for (const s of [1 / 6, .5, 5 / 6]) window(w, s * w.len, high);
      window(w, 4.2, low);
      window(w, w.len - 4, 7, 2.7);
      t.signs?.board(m, w, .3, w.len - .3, y + 10.1, y + 13.8, .22, 'EUREKA CREAMERY CO. INC.', null, 'dark');
    } else {
      const count = moved && w.len < 15 ? 1 : Math.max(1, Math.round(w.len / 8.5));
      for (let i = 0; i < count; i++) for (const h of [low, high]) window(w, (i + .5) * w.len / count, h);
    }
  }
  if (moved) {
    chimney(m, x1 - 6.6, z0 + 8.9, top, top + 5.75);
    if (creamery) creameryCap(m, f, x1 - 10.5, z0 + 6.4, top);
    const info = { b, look, main: p, face: t.facing(b), lv, top, rnd };
    for (const part of b.parts.slice(1)) t.wing(info, part);
    return;
  }
  chimney(m, x0 + 13, z0 + 10, top, top + 9);
  const x = x1 - 6, z = z1 - 7, base = top + 3.4, deck = [x - 2.6, z - 2.6, x + 2.6, z + 2.6];
  m.prism(f.rect(deck), top, base, L.clapboard, white);
  for (const [u, v] of f.rect(deck)) post(m, u, v, base, base + 3.8, white, .18, true);
  m.beam([x - 2.6, base + 3.7, z], [x + 2.6, base + 3.7, z], .3, L.paint, dark);
  bell(m, x, z, base + .65, 1.1, base + 3.7);
  for (const dir of ['u', 'v']) gable(m, f, deck, base + 3.8, dir, .76, look, { over: .52, rake: .52 });
  m.cylinder(x, z, base + 5.6, base + 11.6, .095, .047, 8, L.paint, dark);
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
  // One hipped roof, cut back just behind the bay over the entrance, rises to a
  // railed deck. The cupola stands on it. Pages 183 and 245 show it from opposite
  // sides, and their lines of sight cross within five feet of the middle of the roof.
  const [ex, ez] = front.plan(front.len / 2, 1), [nx, nz] = front.n, east = x1 + 1.7, south = z1 + 1.7;
  const roof = [[x0 - 1.7, mainZ - 1.7], [east, mainZ - 1.7], [east, ez - (east - ex) * nx / nz],
    [ex - (south - ez) * nz / nx, south], [x0 - 1.7, south]];
  const x = (x0 + x1) / 2, z = (z1 + mainZ) / 2, deck = y + 51;
  const [nw, ne, se, sw] = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([u, v]) => [x + u, deck, z + v]);
  const slopes = [[nw, ne], [ne, se], [se], [se, sw], [sw, nw]];
  walls(roof).forEach((w, i) => {
    const across = c => (c[0] - w.q[0]) * w.r[0] + (c[2] - w.q[1]) * w.r[1];
    const up = c => Math.hypot((c[0] - w.q[0]) * w.n[0] + (c[2] - w.q[1]) * w.n[1], deck - top);
    m.face([w.at(0, top - .6), w.at(w.len, top - .6), ...slopes[i]], [[0, 0], [w.len, 0], ...slopes[i].map(c => [across(c), up(c)])], L.shingle, look.roofColor);
    w.block(m, 0, w.len, top - 1.1, top - .6, 1.85, L.paint, white, -1.85);
  });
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

  // The bay over the entrance reaches from one wall to the other, as on the plan.
  const f = new Frame(Math.atan2(front.r[1], front.r[0]), ...front.plan(c));
  const bay = [-13, -8, 12.4, 1.9], ledge = top + 6;
  m.prism(f.rect(bay), top - 1.5, ledge, L.brick, look.wallColor, { bottom: true });
  for (const w of walls(f.rect(bay))) {
    cornice(m, w, 0, w.len, ledge, 1.65, 1.1, look.trim, { brackets: 0 });
    if (w.n[0] * nx + w.n[1] * nz < .9) continue;
    for (const s of [-3.5, 0, 3.5]) sash(m, w, 13 + s, top + 1, 2.65, 2.9, { trim: white, glass: 'dark', bars: 1, plain: true });
  }
  hip(m, f, bay, ledge + .45, .5, look, { over: .5 });

  // The survey's 70 feet fits the eaves of the cupola, below its flared roof.
  const square = r => new Frame(0, x, z).rect([-r, -r, r, r]), eaves = y + 64;
  m.prism(square(9), deck - .4, deck, L.paint, dark, { bottom: true });
  for (const w of walls(square(8.8))) {
    m.beam(w.at(0, deck + 2.8), w.at(w.len, deck + 2.8), .3, L.paint, look.trim);
    for (let i = 0; i < 12; i++) post(m, ...w.plan(i * w.len / 12, 0), deck, deck + 2.8, look.trim, i % 4 ? .09 : .2, true);
  }
  m.prism(square(4.6), deck, eaves, L.paint, dark);
  for (const w of walls(square(4.9))) {
    for (let i = 0; i < 3; i++) post(m, ...w.plan(i * w.len / 3, 0), deck, eaves, i ? look.trim : dark, i ? .13 : .3, true);
  }
  m.prism(square(6.2), eaves - .3, eaves, L.paint, dark, { bottom: true });
  spire(m, x, z, [[eaves, 6.2, 1], [eaves + 1.7, 4.5, 1], [eaves + 5, 3, 1], [eaves + 9, 1.3, 1], [eaves + 11, .1, 1]], { ...look, roof: L.shingle });
  m.cylinder(x, z, eaves + 10.5, eaves + 26, .2, .09, 8, L.paint, dark);
  // Both photographs show the chimney south of the cupola.
  chimney(m, x + 3.5, z + 20.5, top, y + 47, 3);
  t.smoke.push({ x: x + 3.5, y: y + 47.5, z: z + 20.5, size: 1.6, id: t.index });
}
