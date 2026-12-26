// Church fronts in Eureka 1887–1937. The surveyed walls set the scale.
// Keep the bell stages open so the bells and the sky show through them.
import { Frame, bounds, LAYER as L, rgb, walls } from './kit.js';
import { bell, chimney, cornice, door, gable, hip, leanTo, sash } from './carpentry.js';

const f = new Frame(), ivory = rgb(0xf3eee2), bronze = rgb(0x594932);

function belfry(m, r, base, top, look, form) {
  const [x0, z0, x1, z1] = r, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  const trim = look.trim, pier = form === 'reformed' ? 1.1 : (x1 - x0) * .2;
  const ring = f.rect([x0 - .45, z0 - .45, x1 + .45, z1 + .45]);
  for (const h of [base, top]) m.prism(ring, h - .46, h, L.paint, trim, { bottom: true });
  for (const u of [x0, x1 - pier]) for (const v of [z0, z1 - pier]) {
    m.prism(f.rect([u, v, u + pier, v + pier]), base, top, look.wall, look.wallColor, { top: false });
  }
  for (const w of walls(f.rect(r))) {
    const center = w.len / 2, span = center - pier;
    if (form === 'zion') {
      for (let s = center - span; s < center + span; s += .52) w.block(m, s, s + .15, base, base + 2, .18, L.paint, trim, -.38);
      w.block(m, pier, w.len - pier, base + 2, base + 2.23, .34, L.paint, trim, -.45);
    }
    if (form === 'reformed') continue;
    // The boards above an arch are visible from inside the opposite opening.
    const point = i => [center + span * Math.cos(i * Math.PI / 8), top - .72 - span * (1 - Math.sin(i * Math.PI / 8))];
    for (let i = 0; i < 8; i++) {
      const [a, h] = point(i + 1), [b, k] = point(i);
      const board = [[a, h], [b, k], [b, top], [a, top]];
      m.face(board.map(p => w.at(...p)), board, L.paint, look.wallColor);
      m.face(board.map(p => w.at(...p, -.25)).reverse(), board, L.paint, trim, .65);
      m.beam(w.at(a, h, -.1), w.at(b, k, -.1), .35, L.paint, trim, .18);
    }
  }
  m.beam([x0, top - .55, z], [x1, top - .55, z], .45, L.paint, bronze);
  bell(m, x, z, top - (form === 'zion' ? 5.3 : 4.45), 1.6, top - .55);
  if (form === 'reformed') {
    m.prism(f.rect(r), top, top + 1, L.paint, trim);
    const apex = hip(m, f, r, top + 1, 2.15, look, { over: .5 });
    m.cylinder(x, z, apex - .4, apex + 1, .17, .06, 8, L.paint, trim);
    return;
  }
  // Flared foot and a steeper upper slope, with the ball seen on pp. 195, 203 and 204.
  const height = form === 'zion' ? 14 : 11;
  const radius = Math.min(x1 - x0, z1 - z0) * .53, tip = top + height;
  m.cylinder(x, z, top, top + 2, radius + .6, radius * .7, 8, look.roof, look.roofColor);
  m.cylinder(x, z, top + 2, tip, radius * .7, .12, 8, look.roof, look.roofColor);
  m.cylinder(x, z, tip - .4, tip + .2, .15, .52, 10, L.paint, bronze);
  m.cylinder(x, z, tip + .2, tip + .8, .52, .12, 10, L.paint, bronze);
  if (form !== 'catholic') {
    const cross = form === 'zion' ? [1.2, 0] : [0, 1.9];
    m.beam([x, tip, z], [x, tip + 5, z], .16, L.paint, bronze);
    m.beam([x - cross[0], tip + 3.6, z - cross[1]], [x + cross[0], tip + 3.6, z + cross[1]], .16, L.paint, bronze);
  }
}

function entrance(t, w, floor, look) {
  const s = w.len / 2;
  door(t.m, w, s, floor, 4.5, 7.6, { trim: look.trim, color: look.door, double: true, light: false });
  t.steps(w, s, { floor });
}

// The Reformed Church on p. 199 has five lights, a fan of boards at the
// gable peak and an entrance beside the nave. The tower changes parts
// between surveys. In 1913 the southern projection is the taller one.
function reformed(t, b, look, floor, foot) {
  const m = t.m, [main, ...parts] = b.parts, trim = look.trim;
  const r = bounds(main.poly), top = floor + (main.height || main.height_from[1]);
  const [, east, south, west] = t.shell(f.rect(r), foot, floor, top, look);
  const ridge = gable(m, f, r, top, 'v', .78, { ...look, gable: L.shingle, gableColor: rgb(0x856852) });
  for (const w of [east, west]) for (const s of [7, w.len / 2, w.len - 7]) {
    if (t.open(w, s)) sash(m, w, s, floor + 3, 2, top - floor - 4.5, { trim, glass: 'dark' });
  }
  const c = south.len / 2;
  for (let i = -2; i <= 2; i++) {
    sash(m, south, c + i * 1.9, floor + 2.8, 1.85, top - floor - 1 - Math.abs(i) * .44, { trim: ivory, glass: 'dark', bars: 1, plain: true });
  }
  south.block(m, c - 5, c + 5, floor + 2.5, floor + 2.8, .4, L.paint, trim);
  for (const s of [c - 2.6, c + 2.6]) sash(m, south, s, top + 3, 1.8, 1.55, { trim, plain: true, glass: 'dark' });
  const y = ridge - 3.4;
  south.block(m, c - 4.4, c + 4.4, y - .25, y, .24, L.paint, trim);
  for (let i = -3; i <= 3; i++) m.beam(south.at(c, y, .16), south.at(c + i * 1.28, ridge - .28 - Math.abs(i), .16), .2, L.paint, ivory);
  chimney(m, c + r[0] - 1, r[1] + 6, ridge - 3, ridge + 3.7);
  for (const p of parts) {
    const rect = bounds(p.poly);
    if (rect[1] < r[1]) {
      t.shell(p.poly, foot, floor, floor + 10, look);
      gable(m, f, rect, floor + 10, 'v', .65, look);
    } else if (p.storeys >= 2 || p.height === 30) {
      const high = floor + (p.height || p.height_from?.[1] || 29), base = high - 6.3;
      const list = t.shell(p.poly, foot, floor, base, look);
      const front = list.find(w => w.n[1] > .9);
      entrance(t, front, floor, look);
      hip(m, f, [rect[0], rect[3] - 2, rect[2], rect[3] + 2], floor + 9.3, .58, look);
      for (const w of list) {
        for (const h of [base - 7.2, base - .65]) w.block(m, 0, w.len, h, h + .38, .22, L.paint, trim);
        for (const a of [.4, w.len - .4]) m.beam(w.at(a, base - 7, .12), w.at(w.len - a, base - .5, .12), .28, L.paint, trim);
      }
      belfry(m, rect, base, high, look, 'reformed');
    } else {
      t.shell(p.poly, foot, floor, floor + 10, look);
      leanTo(m, f, rect, floor + 11.6, 'u-', .18, look);
    }
  }
}

export function church(t, b, rnd, form) {
  const m = t.m, [main, tower, ...rear] = b.parts;
  const { floor, foot } = t.level(main.poly, 1.6);
  const look = { ...t.look(b, main, rnd), wallColor: rgb(0xeee9db), trim: ivory, door: rgb(0x614334),
    edge: ivory, soffit: ivory, barge: true, roofColor: rgb(0x70665c) };
  if (form === 'reformed') {
    Object.assign(look, { wallColor: rgb(0xe7d6ae), trim: rgb(0x704736), roofColor: rgb(0x544c47) });
    return reformed(t, b, look, floor, foot);
  }
  const zion = form === 'zion', catholic = form === 'catholic';
  const [x0, z0, x1, z1] = bounds(main.poly), x = (x0 + x1) / 2;
  const top = floor + (main.height || main.height_from?.[1] || 14);
  const light = (w, s) => {
    if (catholic || zion) t.pointed(w, s, floor + 3, 2.8, top - floor - 6.55, look);
    else sash(m, w, s, floor + 3.4, 2.8, 7, { trim: ivory, glass: 'dark', bars: 1 });
  };
  if (zion) {
    // The same north entry before and after the addition of the east and west wings.
    const list = t.shell(main.poly, foot, floor, top, look);
    const front = list.find(w => w.n[1] < -.9 && w.p[1] === z0);
    const widened = x1 - x0 > 40;
    const end = widened ? z1 : list.find(w => w.n[0] > .9 && w.len > 30).q[1];
    const ridge = gable(m, f, [front.p[0], z0, front.q[0], end], top, 'v', .76, look);
    if (widened) {
      const side = list.find(w => w.n[0] > .9 && w.p[0] === x1);
      gable(m, f, [x0, side.p[1], x1, z1], top, 'u', .76, look);
    } else {
      const back = list.find(w => w.n[1] > .9 && w.p[1] === z1);
      gable(m, f, [back.q[0], end - 6, back.p[0], z1], top, 'v', .76, look, { ends: [false, true] });
    }
    for (const w of list) {
      if (w === front) { light(w, 4.8); light(w, w.len - 4.8); }
      else if (Math.abs(w.n[0]) > .9 && w.len > 12) {
        for (const s of (w.len > 20 ? [.2, .5, .8] : [.5])) light(w, s * w.len);
      } else if (w.n[1] < -.9 && w.len > 12) light(w, w.len / 2);
    }
    chimney(m, x + .75, end - 6, ridge - 3, ridge + 3.6, 1.4);
  } else {
    const r = [x0, z0, x1, z1], list = t.shell(f.rect(r), foot, floor, top, look);
    // Keep the ridge below the bell floor on the 16-foot nave.
    const pitch = catholic ? Math.min(.76, (floor + 21.9 - top) * 2 / (x1 - x0)) : .65;
    gable(m, f, r, top, catholic ? 'v' : 'u', pitch, look);
    const front = list[catholic ? 2 : 1];
    for (const side of (catholic ? [list[1], list[3]] : [list[0], list[2]])) {
      for (const s of [.2, .5, .8]) light(side, s * side.len);
    }
    light(front, 3.3); light(front, front.len - 3.3);
    if (catholic && t.year === 1893) {
      entrance(t, front, floor, look);
      const bx = x + 7, bz = z1 + 6, y = t.ground(bx, bz);
      for (const a of [-2.6, 2.6]) m.beam([bx + a, y - .3, bz], [bx + a, y + 5, bz], .42, L.weathered, bronze);
      m.beam([bx - 3, y + 5, bz], [bx + 3, y + 5, bz], .52, L.weathered, bronze);
      bell(m, bx, bz, y + 1.4, 1.75, y + 5);
      return;
    }
  }
  for (const p of rear) {
    const r = bounds(p.poly);
    t.shell(p.poly, foot, floor, floor + 9, look);
    leanTo(m, f, r, floor + 9 + .25 * (zion ? r[3] - r[1] : r[2] - r[0]), zion ? 'v-' : 'u+', .25, look);
  }

  // Mount Carmel's belfry rises within the gable. The other two have
  // projecting towers. The Congregational entry opens onto Fourth.
  const r = tower ? bounds(tower.poly) : [x - 4.25, z1 - 8.5, x + 4.25, z1];
  if (catholic) r[3] += .25; // Keep the face boards just proud of the gable.
  const high = floor + (tower?.height || (zion ? 35 : 30)), base = high - (zion ? 10 : 7.5);
  const list = t.shell(f.rect(r), foot, floor, base, look);
  const w = list[zion ? 0 : catholic ? 2 : 1], c = w.len / 2;
  entrance(t, w, floor, look);
  if (zion) {
    sash(m, w, c, floor + 14.3, 2.2, 3, { trim: ivory, glass: 'dark' });
  } else if (catholic) {
    const trim = rgb(0x695242);
    for (const h of [floor + 8.4, floor + 16]) w.block(m, 0, w.len, h, h + .35, .23, L.paint, trim);
    const circle = Array.from({ length: 20 }, (_, i) => w.at(c + Math.cos(i * Math.PI / 10) * 1.65, floor + 12.4 + Math.sin(i * Math.PI / 10) * 1.65, .11));
    m.face(circle, circle.map(() => [0, 0]), L.paint, rgb(0x383532));
    circle.forEach((p, i) => m.beam(p, circle[(i + 1) % circle.length], .22, L.paint, trim));
    w.block(m, c - .15, c + .15, floor + 17, base - .45, .18, L.paint, trim);
    w.block(m, c - 1.6, c + 1.6, base - 2.4, base - 2.1, .22, L.paint, trim);
  } else {
    for (const s of [-1, 1]) m.beam(w.at(c + s * 2.65, floor + 8, .24), w.at(c, floor + 10.3, .24), .31, L.paint, ivory);
  }
  for (const side of list) cornice(m, side, 0, side.len, base, 1.2, .65, ivory, { brackets: 0 });
  belfry(m, r, base, high, look, form);
}
