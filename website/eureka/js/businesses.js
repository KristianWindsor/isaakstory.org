// Main and Market, and the earlier mill at the south end of Market.
// The book supplies the elevations. Keep each survey's wings and porches.
import { Frame, bounds, rgb, LAYER as L, rectangles, walls } from './kit.js';
import { barnDoor, chimney, cornice, door, gable, leanTo, post, sash, spaced } from './carpentry.js';

const f = new Frame(), cream = rgb(0xf2eada), dark = rgb(0x513d30);

export function hotel(t, b, rnd) {
  const m = t.m, main = b.parts[0], porch = b.parts.find(p => p.porch);
  const lv = t.level(main.poly, .95), y = lv.floor;
  const look = { ...t.look(b, main, rnd), wallColor: rgb(0xe9dfc6), trim: cream, edge: cream,
    roofColor: rgb(0x796855), soffit: dark, barge: true };
  // The narrow roof runs north from Main over the Market Street entrance.
  // In 1893 the plan combines both wings. In 1913 the join runs the other way.
  const [west, north, east, south] = bounds(main.poly);
  const back = t.year === 1913 ? bounds(b.parts[1].poly) : [Math.max(...main.poly.map(p => p[0]).filter(x => x < east)), north];
  const head = [back[0], back[1], east, south], mid = (back[0] + east) / 2;
  const h = main.height || main.height_from?.[1] || 21.5;
  const ridge = gable(m, f, head, y + h, 'v', .55, look, { over: 1.5, rake: 1.1 });
  const front = walls(f.rect(head))[1];
  const info = { b, face: t.facing(b), main, look, rnd, lv, top: y + h };
  for (const p of b.parts) {
    if (p.porch) continue;
    if (p.storeys !== 2 || p.roof) { t.wing(info, p); continue; }
    const high = p === main ? h : p.height || 21.5;
    const list = t.shell(p.poly, lv.foot, y, y + high, look);
    const r = bounds(p.poly);
    if (r[0] < head[0]) {
      // On the early plan the long block behind the porch is one piece.
      const wing = t.year === 1893 ? rectangles(p.poly).find(rect => rect[0] === west) : r;
      const joins = wing[2] >= head[0];
      const over = joins && wing[3] === south ? 0 : 1;
      gable(m, f, [wing[0], wing[1], joins ? mid : wing[2], wing[3]], y + high, 'u', t.year === 1893 ? .27 : .44,
        look, { ends: [true, !joins], over });
    }
    for (const w of list) {
      if (w.len < 6 || (w.n[0] > .9 && w.p[0] === east)) continue;
      const points = spaced(w.len, 8.8, 4.7);
      for (const [i, s] of points.entries()) {
        if (!t.open(w, s)) continue;
        const entrance = w.n[1] > .9 && w.len > 35 && i === points.length - 2;
        if (entrance) {
          door(m, w, s, y, 3.4, 7.4, { trim: cream, color: dark, transom: 1.6 });
          t.steps(w, s, lv);
        } else sash(m, w, s, y + 2.6, 2.7, 5.9, { trim: cream, frame: dark, bars: 1, hood: true });
        sash(m, w, s, y + high / 2 + 1.9, 2.7, 6.2, { trim: cream, frame: dark, bars: 1, glass: 'shade' });
      }
    }
  }
  for (const s of spaced(front.len, 8.8, 5)) {
    sash(m, front, s, y + h / 2 + 1.9, 2.8, 6, { trim: cream, frame: dark, bars: 1 });
    if (Math.abs(s - front.len / 2) > 4) sash(m, front, s, y + 2.6, 2.8, 5.9, { trim: cream, bars: 1 });
  }
  door(m, front, front.len / 2, y, 5.1, 7.2, { trim: cream, double: true, transom: 1.5 });
  const [, a, curb, d] = bounds(porch.poly), deck = [east, a, curb, d];
  m.prism(f.rect(deck), lv.foot, y - .12, L.weathered, dark, { topLayer: L.plank, topColor: cream });
  leanTo(m, f, deck, y + 10.8, 'u-', .15, look, { over: .75 });
  for (const s of spaced(d - a, 9.3, .4)) post(m, curb - .45, a + s, y - .12, y + 9.65, cream, .21);
  const sign = walls(f.rect([mid - .15, a, mid + .15, d]))[1];
  m.prism(f.rect([mid - .15, a + 8, mid + .15, d - 8]), ridge - .22, ridge + 1.95, L.paint, cream);
  t.signs?.board(m, sign, 8, sign.len - 8, ridge, ridge + 1.95, .05, 'KNICKERBOCKER HOTEL', null, 'white');
  chimney(m, mid, south - 3.6, ridge - 4, ridge + 3.2, 1.6);
  if (t.year > 1893) chimney(m, head[0] - 20, south - 10, y + 19, y + 29.5);
}

export function bank(t, b, rnd) {
  const m = t.m, [main, rear] = b.parts, lv = t.level(main.poly, .88), y = lv.floor;
  const german = b.faces === 'w';
  const look = { ...t.look(b, main, rnd), wallColor: rgb(german ? 0xe5dfcf : 0xd9ceb0), trim: rgb(german ? 0x495547 : 0x554338) };
  const top = y + (main.height || main.height_from[1]);
  const list = t.shell(main.poly, lv.foot, y, top, look);
  const entry = list.find(w => Math.abs(w.n[0]) > .5 && w.n[1] < -.5), c = entry.len / 2;
  const [x0, z0, x1, z1] = bounds(main.poly);
  const north = list.find(w => w.n[1] < -.9);
  const market = list.find(w => w.p[0] === (german ? x0 : x1) && Math.abs(w.n[0]) > .9);
  // The small south projection lies outside the convex main roof.
  const south = Math.max(market.p[1], market.q[1]);
  const roof = main.poly.filter(([x, z]) => z < south || x === x0 || x === x1);
  m.prism(roof, top - .25, top, L.tin, [.82, .82, .8]);
  if (z1 > south) {
    const xs = main.poly.filter(([, z]) => z === z1).map(([x]) => x);
    m.prism(f.rect([Math.min(...xs), south, Math.max(...xs), z1]), top - .25, top, L.tin, [.82, .82, .8]);
  }
  for (const w of [market, entry, north]) {
    cornice(m, w, 0, w.len, top + 1.6, 1.7, .94, look.trim, { brackets: 3 });
    w.block(m, 0, w.len, top - .1, top + 1, .22, L.paint, look.trim);
    if (w !== entry) {
      // A single sash and a pair on the Bank of Eureka's Market wall.
      const positions = w === market && !german ? [3.6, w.len - 7.1, w.len - 3.7] : spaced(w.len, 8.2, 4.2);
      for (const s of positions) sash(m, w, s, y + 2.4, 2.65, 5.9, { trim: look.trim, bars: 1, glass: 'shade' });
    }
  }
  door(m, entry, c, y, 3.6, 7.3, { trim: look.trim, transom: 1.65 });
  if (german) {
    // The pediment faces the intersection. Leave the indistinct date off.
    const cap = new Frame(Math.atan2(entry.r[1], entry.r[0]), ...entry.plan(c, -1.4));
    const crest = [-c, -1.6, c, 1.6];
    m.prism(cap.rect(crest), top, top + 3, L.paint, cream);
    gable(m, cap, crest, top + 3, 'v', .52, { ...look, edge: dark, wall: L.paint, wallColor: cream, barge: true }, { over: .3, rake: .36 });
    for (const s of [1.3, entry.len - 1.3]) entry.block(m, s - .23, s + .23, y, top - .1, .44, L.paint, look.trim);
    entry.block(m, c - 3, c + 3, y + 9.8, y + 10.4, .54, L.paint, look.trim);
    t.signs?.board(m, north, north.len - 10, north.len - 1, top - .12, top + 1.55, 1.01, 'BANK', null, 'dark');
    return;
  }
  if (b.kind === 'bank') t.signs?.board(m, north, 1.5, 17.5, y + 9.6, y + 11.35, .17, 'BANK OF EUREKA', null, 'dark');
  const [x, z] = entry.plan(c, -3);
  m.cylinder(x, z, top, top + 13, .16, .09, 8, L.paint, dark);
  for (const [u, v] of [[x1 - 1, z0 + 9], [x1 - 9, z0 + 1], [x1 - 8, z0 + 8]]) {
    m.beam([u, top, v], [x, top + 6.5, z], .16, L.paint, dark);
  }
  t.wing({ b, main, look, lv, top, face: t.facing(b), rnd }, rear);
}

export function rollerMill(t, b, rnd) {
  const m = t.m, main = b.parts[0], lv = t.level(main.poly, 2.2), y = lv.floor;
  const [x0, z0, x1, z1] = bounds(main.poly), x = (x0 + x1) / 2, top = y + 24;
  const look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: rgb(0xa99778),
    trim: cream, edge: dark, soffit: dark, roofColor: rgb(0x8f806f) };
  const list = t.shell(f.rect([x0, z0, x1, z1]), lv.foot, y, top, look);
  const ridge = gable(m, f, [x0, z0, x1, z1], top, 'v', .86, look, { over: 1.5 });
  const front = list[0], c = front.len / 2;
  sash(m, front, c, top + 2.4, 2.7, 5.3, { trim: cream, bars: 3, glass: 'dark' });
  t.signs?.board(m, front, .4, front.len - .4, top - 3.65, top, .15, 'Eureka Roller Mills', null, 'white');
  if (t.open(front, c)) {
    barnDoor(m, front, c, y, 7, 8, { trim: dark, color: look.wallColor, sliding: true });
    if (t.year !== 1904) t.steps(front, c, lv);
  }
  for (const w of list.slice(1)) for (const s of spaced(w.len, 12, 6)) {
    for (const h of [3, 15]) if (h === 15 || t.open(w, s)) sash(m, w, s, y + h, 2.7, 4.6, { trim: cream, bars: 3, glass: 'dark' });
  }
  for (const p of b.parts.slice(1)) t.wing({ b, main, look, lv, top, face: t.facing(b), rnd }, p);
  chimney(m, x, z0 + 21, ridge - 4, ridge + 3.4, 1.4);
  // Only the 1898 inset shows the grain spout crossing the yard. The
  // silhouette left of the mill in the book suggests a slope and trestles.
  if (t.year === 1898) {
    const warehouse = t.survey.buildings.find(q => q.id === 'highway-541');
    const end = bounds(warehouse.parts[0].poly)[0], z = z0 + 26;
    const point = u => [x1 + (end - x1) * u, y + 23 - u * 11, z];
    m.beam(point(0), point(1.02), 1.15, L.weathered, dark);
    for (const u of [.25, .5, .75]) {
      const [a, h] = point(u);
      for (const d of [-1, 1]) {
        m.beam([a, t.ground(a, z) - .45, z + d * 2.5], [a, h, z], .39, L.weathered, dark);
        m.beam([a, h - 4, z], point(u + d * .06), .29, L.weathered, dark);
      }
    }
  }
  for (const dz of (t.year === 1904 ? [16] : [13, 22])) {
    const z = z1 + dz, high = y + (dz === 13 ? 45 : 42);
    m.cylinder(x + 6, z, y, high, 1.05, .88, 12, L.paint, rgb(0x493f38));
    m.cylinder(x + 6, z, high - .7, high, 1.06, 1.06, 12, L.paint, dark);
    t.smoke.push({ x: x + 6, y: high, z, size: 1.4, id: t.index });
  }
}
