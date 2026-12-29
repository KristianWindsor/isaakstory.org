// Business fronts in the 11 July 1920 Aberdeen feature. Keep uncertain
// identifications out of the lettering and the survey records.
import { Frame, bounds, rgb, LAYER as L } from './kit.js';
import { cornice, door, gable, sash, chimney } from './carpentry.js';

export function marketBuilding(t, b, rnd, kind) {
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
    if (kind === 'cornerBank') {
      // The long north wall has many upstairs windows and fewer below.
      for (const w of [front, list.find(w => w.n[1] < -.9)]) {
        // Four upper openings still face 7th. Keep the shop level independent
        // of them and the rear section separate where the 1913 map divides it.
        const upper = w === front ? 4 : Math.round(w.len / 6.3);
        w.block(m, 0, w.len, y + 11.5, y + 12.3, .45, L.paint, trim);
        for (let i = 0; i < upper; i++) {
          const s = (i + .5) * w.len / upper;
          window(w, s, 14.4, 3.1, 6.1, 2);
          w.block(m, s - 1.95, s + 1.95, y + 20.8, y + 21.7, .22, L.stone, trim);
        }
        const lower = w === front ? 3 : Math.round(w.len / 8);
        for (let i = 0; i < lower; i++) {
          const s = (i + .5) * w.len / lower;
          if (i === lower - 1) {
            if (w === front) entrance(w, s);
          } else if (i % 2 || w === front) window(w, s, 2.8, 5.4, 6.9, 2);
        }
      }
    } else if (kind === 'arches') {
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
    if (w === front || w.len < 12 || (kind === 'cornerBank' && w.n[1] < -.9)) continue;
    for (let s = 5; s < w.len - 3; s += 8) {
      if (!t.open(w, s)) continue;
      if (p.storeys === 2) window(w, s, 13, 2.7, 6.3);
      window(w, s, 4.8, 2.6, 3.6);
    }
  }
  const info = { b, look, main: p, face: t.facing(b), lv, top, rnd };
  for (const part of b.parts.slice(1)) t.wing(info, part);
}
