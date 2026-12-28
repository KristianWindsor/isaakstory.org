// Zion stands outside the town sheets. The rows suggest the distribution of
// markers in the 2022 aerial, not a register of graves.
import { Cuts, LAYER as L, Wall, rgb, seeded, shade } from './kit.js';
import { post } from './things.js';
import { at, couple, david, family, firstAcre, fromStone, pole, richards, rose, stump, walter, X, Z } from './cemetery-plan.js';

const iron = rgb(0x22262a), marble = rgb(0xe5e2d6);
const rectangle = (x, z, d, w) => [[x - d / 2, z - w / 2], [x + d / 2, z - w / 2], [x + d / 2, z + w / 2], [x - d / 2, z + w / 2]];

export function evergreens() {
  const trees = [], rnd = seeded('Zion spruces');
  function row(w, s, dw, ds, count) {
    for (let i = 0; i < count; i++) {
      const h = rnd.range(30, 48);
      trees.push([...at(w + i * dw + rnd.range(-2, 2), s + i * ds + rnd.range(-2, 2)), h, rnd.range(8, 12), 1]);
    }
  }
  row(390, -225, 0, 19, 12);
  row(390, 43, 0, 21, 7);
  // Looking west from the family monument, two pines on the left,
  // a gap between trunks and three more pines before the spruces.
  for (const [s, h, r] of [[288, 54, 14], [268, 47, 12], [232, 46, 14], [212, 53, 15], [192, 59, 17]]) {
    trees.push([...at(390 + rnd.range(-3, 3), s), h, r, 'pine']);
  }
  row(390, 314, 0, 18, 2);
  row(397, -245, -20, 0, 10);
  row(400, 340, -17, 0, 8);
  for (const [w, s, h, r] of [[202, 215, 43, 14], [211, 207, 37, 10], [52, 210, 42, 11], [42, 215, 33, 10]]) {
    trees.push([...at(w, s), h, r, 1]);
  }
  for (let i = 0; i < 6; i++) trees.push([...at(-55, 240 + i * 19), rnd.range(6, 10), 5]);
  return trees;
}

// The other signs share the same canvas. Use a smaller slot if needed.
function artwork(signs, key, width, height, draw) {
  for (const k of [1, .8, .5]) {
    const uv = signs.art(key, width * k, height * k, g => {
      g.scale(k, k); draw(g, width, height);
    });
    if (uv) return uv;
  }
  console.warn('No room left for the sign', key);
}

// The sign is a strip of wire mesh with three rising panels and square-cut
// letters. Draw both faces of the same sign so it reads backwards going out.
function gateway(m, cuts, ground, signs) {
  const x = X - 26, y = ground(x, Z), tall = 21, wide = 20, bottom = y + 16;
  const uv = artwork(signs, 'zion-gate', 800, 200, g => {
    g.beginPath(); g.moveTo(0, 200); g.lineTo(0, 70);
    g.quadraticCurveTo(2, 120, 55, 103); g.lineTo(340, 0);
    g.quadraticCurveTo(333, 78, 397, 56); g.lineTo(570, 0);
    g.quadraticCurveTo(563, 78, 627, 56); g.lineTo(800, 0);
    g.lineTo(800, 130); g.quadraticCurveTo(798, 80, 745, 98); g.lineTo(440, 200);
    g.quadraticCurveTo(447, 122, 383, 144); g.lineTo(210, 200);
    g.quadraticCurveTo(217, 122, 153, 144); g.closePath();
    g.fillStyle = '#98b5c7'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#253444'; g.stroke(); g.clip();
    g.strokeStyle = '#465961'; g.lineWidth = 1;
    for (let i = -400; i <= 800; i += 10) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 400, 200); g.moveTo(i, 200); g.lineTo(i + 400, 0); g.stroke();
    }
    for (const [word, cx, cy, width] of [['ZION', 166, 98, 152], ['LUTHERAN', 385, 100, 314], ['CEMETERY', 618, 99, 326]]) {
      g.save(); g.translate(cx, cy); g.transform(1, -.34, 0, 1, 0, 0);
      signs.words(g, word, 0, 0, width, 61, '#101a24', { weight: 700, face: 'monospace' });
      g.restore();
    }
  });
  const feet = [], boxes = [[0, 18.5, 0, .25, 5, wide]];
  for (const s of [-10, 10]) {
    const z = Z + s;
    m.cylinder(x, z, ground(x, z) - .5, y + tall, .19, .16, 8, L.paint, iron);
    for (const dx of [-1.6, 1.6]) m.beam([x + dx, ground(x + dx, z) - .15, z], [x, y + 6, z], .09, L.paint, iron);
    feet.push({ x, z, half: .5, width: .2 });
    boxes.push([0, tall / 2, s, .36, tall, .36]);
  }
  for (const h of [bottom, y + tall]) m.beam([x, h, Z - 10], [x, h, Z + 10], .12, L.paint, iron);
  const front = new Wall([x, Z - 10], [x, Z + 10]);
  signs.put(m, front, 0, wide, bottom, y + tall, .02, uv);
  if (uv) signs.put(m, new Wall(front.q, front.p), 0, wide, bottom, y + tall, .02, [uv[2], uv[1], uv[0], uv[3]]);
  for (let i = 0; i < 3; i++) {
    const z = Z - 6.5 - i * 1.22, top = bottom + 1.5 + i * .34;
    m.beam([x, bottom, z], [x, top, z], .13, L.paint, iron);
    m.beam([x, top - .55, z - .56], [x, top - .55, z + .56], .12, L.paint, iron);
  }
  // Only the two uprights touch the drive. Keep the opening clear for a car.
  cuts.take({ x, z: Z, dx: 1, dz: 0, half: 1.6, width: 10, tall, feet, boxes, mass: .32 });
  for (const [a, b] of [at(25, -17), at(25, 17), pole]) {
    const foot = ground(a, b);
    m.cylinder(a, b, foot - .4, foot + 21, .14, .08, 8, L.paint, marble);
    m.cylinder(a, b, foot + 21, foot + 21.25, .17, .1, 8, L.paint, rgb(0xb08e55));
    cuts.take(post(a, b, .15, 21, .08));
  }
  const [a, b] = at(32, 18), foot = ground(a, b);
  m.prism(rectangle(a, b, 2.8, 3), foot - .4, foot + 2.6, L.concrete, rgb(0x9b9383));
  const rnd = seeded('fieldstone');
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const h = foot + i * .52, u = b - 1.14 + j * .75 + rnd.range(-.09, .09);
    const c = rgb(rnd.pick([0xa89483, 0xbcb3a4, 0x786e61, 0x888681]));
    m.cylinder(a + 1.26, u, h, h + .43, .41, .34, 7, L.concrete, c);
  }
  m.prism(rectangle(a, b, 3.1, 3.3), foot + 2.6, foot + 2.9, L.concrete, marble);
  cuts.take(post(a, b, 1.5, 2.9, .4));
}

// The white shed in the older ground views is placed provisionally by
// the eastern group of trees, at the pale patch in the 2022 aerial.
function shed(m, cuts, ground) {
  const [x, z] = at(85, 210), y = ground(x, z);
  m.prism(rectangle(x, z, 13, 9), y - .8, y + 8, L.clapboard, marble, { ao0: .64 });
  m.prism(rectangle(x, z, 14, 10), y + 8, y + 8.4, L.tin, rgb(0xc7c7bf));
  const door = new Wall([x - 6.5, z - 4.5], [x + 6.5, z - 4.5]);
  door.block(m, 2, 5, y, y + 7, .14, L.paint, rgb(0xacaeaa));
  door.block(m, 8, 11, y + 4, y + 6, .12, L.window, rgb(0x506267));
  cuts.take({ x, z, dx: 1, dz: 0, half: 6.5, width: 4.5, tall: 8.4, mass: .5 });
}

function grounds(m, cuts, ground, signs) {
  // Directory on the north shoulder. Show the ruled columns and headings
  // without inventing names in the rows.
  const [x, z] = at(66, -13), y = ground(x, z), steel = rgb(0x888e88);
  for (const dx of [-1.85, 1.85]) m.beam([x + dx, y - .5, z], [x + dx, y + 5.6, z], .2, L.paint, steel);
  m.prism(rectangle(x, z, 4, .5), y + 1.6, y + 5.6, L.paint, steel);
  m.prism(rectangle(x, z, 4.4, .84), y + 5.6, y + 5.74, L.paint, rgb(0x585f5b));
  const board = new Wall([x + 2, z + .25], [x - 2, z + .25]);
  const sheet = artwork(signs, 'directory', 210, 300, (g, w, h) => {
    const edges = [0, 14, 60, 110, 145, 180, 196, w], print = seeded('directory');
    const headings = ['Vet', 'Last Name', 'First Name', 'DOB', 'DOD', 'Block', 'Lot'];
    g.fillStyle = '#eeeeda'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#868678'; g.lineWidth = .9;
    for (let i = 0; i < headings.length; i++) {
      const start = edges[i], span = edges[i + 1] - start;
      g.strokeRect(start, 0, span, h);
      signs.words(g, headings[i], start + span / 2, 5, span - 2, 7, '#23221e');
      for (let j = 1; j < 30; j++) {
        g.strokeRect(start, j * 10, span, 10);
        if (i === 0 || print() < .1) continue;
        g.fillStyle = '#676657';
        g.fillRect(start + 3, j * 10 + 3, (span - 6) * print.range(.4, 1), 3);
      }
    }
  });
  for (const u of [.15, 1.4, 2.65]) for (const v of [1.8, 3.65]) {
    signs.put(m, board, u, u + 1.2, y + v, y + v + 1.78, .015, sheet);
  }
  cuts.take({ x, z, dx: 1, dz: 0, half: 2, width: .3, tall: 5.74, mass: .12 });

  // A stump and pole are visible beyond Walter's stone in the ground views.
  const [a, b] = stump, foot = ground(a, b);
  m.cylinder(a, b, foot - .4, foot + .71, 1.27, 1.08, 15, L.weathered, rgb(0x645345));
  for (const [i, color] of [0xc7ad84, 0xc2a279, 0xcfb58f, 0xbb9778].entries()) {
    const r = .99 - i * .21;
    m.cylinder(a, b, foot + .71, foot + .72 + i * .008, r, r, 15, L.plank, rgb(color));
  }
  cuts.take(post(a, b, 1.1, .75, .2));

  const west = X - 406;
  for (let i = 0; i < 40; i++) {
    const start = Z - 255 + 15 * i, end = start + 15;
    const low = ground(west, start), high = ground(west, end);
    m.beam([west, low - .5, start], [west, low + 4, start], .18, L.weathered, rgb(0x75664f));
    for (const h of [.9, 1.8, 2.7, 3.6]) {
      m.beam([west, low + h, start], [west, high + h, end], .035, L.paint, iron);
    }
    cuts.take({ x: west, z: start + 7.5, dx: 0, dz: 1, half: 7.5, width: .1, tall: 4, mass: .07 });
  }
}

/** A stone's face looks east. The small shoulders and the crown follow a
 * single profile on both sides, including the low arch on the family stone. */
function tablet(m, x, z, y, w, h, d, color, rise) {
  const outline = [[0, 0], [w, 0], [w, h - rise], [.75 * w, h - .24 * rise], [.5 * w, h], [.25 * w, h - .24 * rise], [0, h - rise]];
  const point = ([u, v], side) => [x + side * d / 2, y + v, z + w / 2 - u];
  m.face(outline.map(p => point(p, 1)), outline, L.concrete, color);
  const back = outline.slice().reverse();
  m.face(back.map(p => point(p, -1)), back, L.concrete, color);
  for (let i = 1; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    m.face([point(a, 1), point(a, -1), point(b, -1), point(b, 1)], [[0, 0], [d, 0], [d, 1], [0, 1]], L.concrete, shade(color, 1.12));
  }
  return new Wall([x + d / 2, z - w / 2], [x + d / 2, z + w / 2]);
}

function bouquet(m, x, z, y, rnd) {
  m.cylinder(x, z, y - .14, y + .67, .1, .26, 7, L.paint, rgb(0x798572));
  for (let i = 0; i < 7; i++) {
    const a = x + rnd.range(-.23, .23), b = z + rnd.range(-.24, .24), h = y + rnd.range(.87, 1.23);
    m.beam([x, y + .43, z], [a, h, b], .044, L.paint, rgb(0x384c23));
    m.cylinder(a, b, h - .1, h + .08, .065, .14, 6, L.paint, rgb(rnd.pick([0xf1bb34, 0xf19722, 0xd5243c, 0xffdd8f])));
  }
}

/** Metal veterans' medallions on rods in front of three inscriptions. */
function medallion(m, x, z, y, h) {
  const bronze = rgb(0x493a2f);
  m.cylinder(x, z, y - .2, y + h, .025, .025, 6, L.paint, iron);
  for (const side of [1, -1]) {
    const rim = Array.from({ length: 36 }, (_, i) => {
      const theta = i * Math.PI / 18, r = i % 2 ? .26 : .3;
      return [x + .025 * side, y + h + r * Math.cos(theta), z + side * r * Math.sin(theta)];
    });
    m.face(rim, rim.map(([, v, w]) => [v, w]), L.paint, bronze);
    for (let i = 0; i < 5; i++) {
      const point = k => [x + .03 * side, y + h + .19 * Math.cos(k * Math.PI / 2.5), z + side * .19 * Math.sin(k * Math.PI / 2.5)];
      m.beam(point(i), point(i + 2), .026, L.paint, rgb(0x88704b));
    }
  }
}

function familyPlot(m, cuts, ground, signs) {
  // The flat stones and the two smaller uprights share the sign canvas
  // with the town. Take the words from the stones, not the directory.
  function panel(key, lines, width, height, color = '#c0b2a6') {
    return artwork(signs, key, width, height, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#574b45'; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6);
      const dy = (h - 12) / lines.length;
      lines.forEach((line, i) => signs.words(g, line, w / 2, 6 + (i + .5) * dy, w - 16, dy * .93, '#271f20', { face: 'Georgia, serif', weight: 500 }));
    });
  }
  function flat([x, z], key, w, lines) {
    const y = ground(x, z), h = 1.24;
    m.prism(rectangle(x, z, h + .28, w + .28), y - .38, y + .09, L.concrete, marble);
    m.prism(rectangle(x, z, h, w), y + .09, y + .18, L.concrete, rgb(0x835e57));
    const uv = panel(key, lines, Math.round(90 * w), 110, '#c7ada3');
    const [nw, ne, se, sw] = rectangle(x, z, h - .08, w - .08);
    if (uv) m.face([se, ne, nw, sw].map(([a, b]) => [a, y + .19, b]), signs.corners(uv), 16, [1, 1, 1]);
    cuts.skip();
  }
  flat(david, 'david', 2, ['FATHER', 'DAVID', '1860 — 1917']);
  flat(couple, 'marie-solomon', 4, ['ISAAK', 'MARIE       SOLOMON', '1869–1952    1865–1941']);
  flat(fromStone(26, 14.5), 'theo', 2, ['1906', 'THEO. ISAAK', '1943']);
  flat(fromStone(26, 18), 'henry', 2.1, ['DR. R. HENRY', 'ISAAK', '1892 — 1957']);
  // More low stones are visible beside David's. The names aren't legible.
  for (const north of [13, 3, -4, -9]) {
    const [x, z] = fromStone(9, north), y = ground(x, z);
    m.prism(rectangle(x, z, 1, 1.84), y - .3, y + .08, L.concrete, rgb(0x988d80));
    cuts.skip();
  }

  for (const [x, z] of [rose, richards]) {
    const y = ground(x, z), granite = rgb(0x845f60);
    m.prism(rectangle(x, z, 1.75, 4.5), y - .3, y + .12, L.concrete, marble);
    m.prism(rectangle(x, z, 1.4, 4.1), y + .12, y + .56, L.concrete, granite);
    const face = tablet(m, x, z, y + .56, 3.22, 2, .58, granite, .16);
    signs.put(m, face, .8, 2.42, y + 1.76, y + 2.14, .015, panel('surname', ['ISAAK'], 160, 46));
    if (z === rose[1]) {
      const flowers = artwork(signs, 'roses', 64, 94, g => {
        g.strokeStyle = '#ded3c4'; g.lineWidth = 3;
        for (const [cx, cy] of [[19, 47], [42, 24]]) {
          for (let i = 0; i < 6; i++) {
            g.beginPath(); g.arc(cx + 9 * Math.cos(i * Math.PI / 3), cy + 9 * Math.sin(i * Math.PI / 3), 7, 0, Math.PI * 2); g.stroke();
          }
          g.beginPath(); g.moveTo(cx, cy + 15); g.quadraticCurveTo(8, 88, 37, 84); g.stroke();
        }
      });
      signs.put(m, face, .08, .67, y + 1.6, y + 2.39, .015, flowers);
      if (flowers) signs.put(m, face, 2.55, 3.14, y + 1.6, y + 2.39, .015, [flowers[2], flowers[1], flowers[0], flowers[3]]);
    } else {
      signs.put(m, face, .99, 2.23, y + 1.48, y + 1.7, .015, panel('memory', ['IN LOVING MEMORY'], 150, 32));
      signs.put(m, face, .13, 1.54, y + .69, y + 1.43, .015, panel('hank', ['FATHER', 'RICHARD H.', '(HANK)', '1892 — 1957'], 168, 96));
      signs.put(m, face, 1.68, 3.09, y + .69, y + 1.43, .015, panel('deacon', ['SON', 'RICHARD S.', '(DEACON)', '1927 — 2004'], 168, 96));
      medallion(m, x + .95, z + 1.75, y, 2.04);
      medallion(m, x + .95, z - 1.75, y, 1.26);
    }
    cuts.take({ x, z, dx: 1, dz: 0, half: .9, width: 2.25, tall: 2.56, mass: .23 });
  }

  const [x, z] = walter, y = ground(x, z);
  m.prism(rectangle(x, z, .9, 1.6), y - .34, y + .09, L.concrete, marble);
  const face = tablet(m, x, z, y + .09, 1.12, 2.65, .36, marble, .18);
  const uv = artwork(signs, 'walter', 140, 220, g => {
    const rnd = seeded('lichen');
    for (let i = 0; i < 1150; i++) {
      g.fillStyle = rnd() < .45 ? '#59483280' : '#4c49445e';
      g.fillRect(rnd() * 140, rnd() ** 2 * 220, rnd() * 5, rnd() * 5);
    }
    g.fillStyle = '#393636'; g.fillRect(67, 14, 6, 35); g.fillRect(58, 24, 24, 5);
    ['WALTER', 'ISAAK', 'SOUTH DAKOTA'].forEach((line, i) => signs.words(g, line, 70, 73 + i * 29, 118, i === 2 ? 16 : 24, '#38322c', { face: 'Georgia, serif' }));
  });
  signs.put(m, face, 0, face.len, y + .65, y + 2.56, .015, uv);
  medallion(m, x + .48, z, y, 1.04);
  cuts.take({ x, z, dx: 1, dz: 0, half: .46, width: .8, tall: 2.74, mass: .16 });
}

function marker(m, cuts, ground, signs, x, z, rnd, old, isaak = false) {
  const y = ground(x, z), pick = rnd(), pale = old || pick > .84;
  const color = isaak ? rgb(0x786c68) : pale ? shade(marble, rnd.range(.7, 1))
    : rgb(rnd.pick([0x635354, 0x946660, 0x474746, 0x85858a, 0x3e393b, 0xaa9891, 0x756e70]));
  const w = isaak ? 5.8 : pale ? rnd.range(1.28, 2.3) : rnd.range(2.1, 4.5);
  const base = (bottom, top, d, width, c) => m.prism(rectangle(x, z, d, width), y + bottom, y + top, L.concrete, c, { ao0: .65 });
  if (pick < .23 && !isaak) {
    // Flush markers are part of the ground.
    base(-.3, .11, 1.35, w, color); cuts.skip(); return;
  }
  let tall;
  if (pale && pick > .955) {
    tall = rnd.range(4.6, 7);
    base(-.4, .4, 2.1, 2.1, color); base(.4, 1, 1.7, 1.7, color);
    m.cylinder(x, z, y + 1, y + tall - .75, .96, .65, 4, L.concrete, color);
    m.cylinder(x, z, y + tall - .75, y + tall, .65, 0, 4, L.concrete, color);
  } else if (pale && pick > .91) {
    tall = 3.7;
    const rust = rgb(0x914530);
    base(-.3, .4, .9, 1.1, marble);
    m.beam([x, y + .4, z], [x, y + tall, z], .14, L.paint, rust);
    m.beam([x, y + 2.7, z - .92], [x, y + 2.7, z + .92], .14, L.paint, rust);
  } else {
    const h = isaak ? 3.1 : pale ? rnd.range(1.7, 4) : rnd.range(.75, 2.6);
    tall = h + .56;
    base(-.4, .13, 1.99, w + 1.1, shade(marble, .77));
    base(.13, .56, 1.65, w + .84, color);
    const face = tablet(m, x, z, y + .56, w, h, isaak ? .95 : .63, color, h * rnd.range(.05, .16));
    if (isaak) {
      const uv = artwork(signs, 'isaak', 450, 170, (g, W, H) => {
        g.fillStyle = '#aba39c'; g.fillRect(0, 0, W, H);
        const granite = seeded('granite');
        for (let i = 0; i < 18000; i++) {
          g.fillStyle = granite() < .5 ? '#352b2640' : '#fffcf048';
          g.fillRect(granite() * W, granite() * H, 1.5, 1.5);
        }
        g.strokeStyle = '#514a47'; g.lineWidth = 2; g.strokeRect(5, 5, W - 10, H - 10);
        signs.words(g, 'ISAAK', W / 2, H / 2, W * .62, 66, '#453f3d', { face: 'Georgia, serif' });
        for (const u of [42, W - 42]) {
          g.beginPath(); g.moveTo(u - 12, 155); g.lineTo(u - 12, 115); g.lineTo(u, 97); g.lineTo(u + 12, 115); g.lineTo(u + 12, 155); g.stroke();
          g.fillStyle = '#514a47'; g.fillRect(u - 2, 114, 4, 33); g.fillRect(u - 8, 123, 16, 4);
        }
      });
      signs.put(m, face, .35, w - .35, y + 1, y + 3.04, .015, uv);
      bouquet(m, x + 1.1, z, y, rnd);
    } else if (!pale) {
      // Polished name and date panels. Leave individual inscriptions open.
      const inset = shade(color, rnd() < .7 ? 1.52 : .65);
      face.quad(m, w * .22, w * .78, y + .56 + h * .53, y + .56 + h * .76, .012, L.concrete, inset);
      if (w > 3.3) for (const u of [.1, .52]) face.quad(m, w * u, w * (u + .38), y + .56 + h * .1, y + .56 + h * .42, .012, L.concrete, inset);
      if (rnd() < .07) bouquet(m, x + .48, z + w / 2 + .19, y + .56, rnd);
    }
  }
  cuts.take({ x, z, dx: 1, dz: 0, half: .88, width: w / 2 + .4, tall, mass: .23 });
}

export function buildCemetery(m, year, ground, signs) {
  const cuts = new Cuts(m), modern = year === 2026;
  if (modern) {
    gateway(m, cuts, ground, signs);
    shed(m, cuts, ground);
    marker(m, cuts, ground, signs, ...family, seeded('Isaak'), false, true);
    familyPlot(m, cuts, ground, signs);
    grounds(m, cuts, ground, signs);
  } else {
    // Plain period markers suggest the early burials in this part of Block 2.
    // The present inscriptions and stones cannot be dated to those years.
    for (const [since, position] of [[1897, fromStone(0, 22)], [1898, rose], [1905, fromStone(0, 11)], [1917, david], [1921, fromStone(0, 6)]]) {
      if (since <= year) marker(m, cuts, ground, signs, ...position, seeded('burial/' + since), true);
    }
  }
  // Keep positions stable as the cemetery fills between surveys.
  const share = { 1898: .09, 1904: .22, 1913: .44, 1921: .68 };
  const [left, top, width, depth] = firstAcre;
  for (let row = 0; row < 19; row++) {
    const west = 42 + row * 16.5;
    for (let i = -32; i <= 49; i++) {
      const south = i * 6;
      if (Math.abs(south) < 18 || (south < 0 && west < 176)) continue;
      const [x, z] = at(west, south);
      const inAcre = x > left + 3 && x < left + width - 3 && z > top + 3 && z < top + depth - 3;
      if (!modern && !inAcre) continue;
      if (Math.abs(west - 145) < 6 || Math.abs(west - 275) < 6) continue;
      if (modern && Math.abs(south - 210) < 18 && (west < 99 || Math.abs(west - 206) < 18)) continue;
      // Leave the surrounding rows in place. Allow for the family stones
      // and for the view of the low markers from the east.
      const east = x - family[0], north = family[1] - z;
      if (Math.abs(east) < 18 && north > -15 && north <= (modern ? 18 : 24)) continue;
      if (east > 25 && east < 36 && north >= 6 && north <= 18) continue;
      if (modern && Math.hypot(x - stump[0], z - stump[1]) < 5) continue;
      const rnd = seeded('plot/' + row + '/' + i), order = rnd();
      if (order > (modern ? .88 : share[year])) continue;
      // Keep the original mix of low granite and taller marble markers in
      // the modern rows, independent of the estimated 1894 boundaries.
      const earlyStyle = !modern || (west >= 54 && west < 306 && south >= 18 && south <= 168 && order <= .68);
      marker(m, cuts, ground, signs, x - rnd.range(-1, 1), z + rnd.range(-.55, .55), rnd, earlyStyle);
    }
  }
  return cuts;
}
