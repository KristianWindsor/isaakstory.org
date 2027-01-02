// Church fronts in Eureka 1887–1937. Their cameras were matched to the maps (data/views.json),
// so most sizes here are measured in the photographs. Plans are in feet east and south of Main
// and Second. Heights are feet above the foot of the siding.
import { Frame, bounds, LAYER as L, rgb, shade, walls } from './kit.js';
import { archway, ball, bell, chimney, door, eave, gable, hip, lancet, leanTo, post, sash, spire } from './carpentry.js';

const f = new Frame(), IVORY = rgb(0xf1ecdf), BRONZE = rgb(0x594932), OCTAGON = Math.SQRT2 - 1;

/** Distance along a wall, from its left end as seen from outside, of a point on the plan. */
const along = (w, x, z) => (x - w.q[0]) * w.r[0] + (z - w.q[1]) * w.r[1];
const toward = (list, x, z) => list.filter(w => w.n[0] * x + w.n[1] * z > .9);

/** Steps from a landing `deep` feet out. `spread` carries each lower tread round the sides. `rail` = [height at the wall, height
 *  and distance out of the newels]. All heights are above the foot of the siding. */
function stoop(t, w, s, floor, { top = 0, half, deep, spread = 0, rail }) {
  const m = t.m, ground = t.ground(...w.plan(s, deep + 2)), n = Math.max(1, Math.round((floor + top - ground) / .62)), rise = (floor + top - ground) / n;
  for (let i = 0; i < n; i++) w.block(m, s - half - i * spread, s + half + i * spread, ground - .6, floor + top - i * rise, deep + i * .95, L.plank, [.86, .84, .8], 0, { under: false, ao: .85 });
  if (!rail) return;
  const [high, low, out] = rail;
  for (const e of [s - half + .15, s + half - .15]) {
    const [x, z] = w.plan(e, out), tread = d => floor + top - Math.max(0, Math.ceil((d - deep) / .95)) * rise;
    post(m, x, z, tread(out) - .1, floor + low + .25, IVORY, .16); ball(m, x, z, floor + low + .4, .2, IVORY);
    m.beam(w.at(e, floor + high, .1), w.at(e, floor + low, out), .16, L.paint, IVORY);
    for (let d = .7; d < out - .3; d += .7) m.beam(w.at(e, floor + high + (low - high) * d / out, d), w.at(e, tread(d), d), .1, L.paint, IVORY);
  }
}

/** Square tower: shaft, bell stage open on four sides between two eaves, flared spire and ball. */
function steeple(t, r, foot, floor, look, o) {
  const m = t.m, up = h => floor + h, [x0, z0, x1, z1] = r, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  const y0 = up(o.stage), y1 = up(o.eaves), list = t.shell(f.rect(r), foot, floor, y0, look, { base: o.base ?? null });
  const [wide, sill, spring] = o.arch;
  const half = o.belfry ?? (x1 - x0) / 2, upper = [x - half, z - half, x + half, z + half], corner = o.corner ?? look.trim;
  eave(m, f, r, y0, o.lip, look);
  for (const w of walls(f.rect(upper))) {
    archway(m, w, y0, y1, { wide, sill: up(sill), spring: up(spring), layer: look.wall, color: look.wallColor, trim: look.casing });
    for (const s of [0, w.len - .42]) w.block(m, s, s + .42, y0, y1, .08, L.paint, corner, 0, { under: false });
    if (o.rail) { // close-set balusters under a rail fill the foot of the arch
      const a = w.len / 2 - wide / 2, n = Math.round(wide / .3);
      for (let i = 0; i < n; i++) w.block(m, a + (i + .22) * wide / n, a + (i + .78) * wide / n, up(sill), up(o.rail) - .2, .1, L.paint, look.casing, -.3, { under: false });
      w.block(m, a, a + wide, up(o.rail) - .2, up(o.rail), .24, L.paint, look.casing, -.36);
    }
  }
  const within = f.rect([x - half + .4, z - half + .4, x + half - .4, z + half - .4]), dark = shade(look.trim, .45);
  m.prism(within, y0 - .2, y0 + .06, L.plank, dark);
  m.prism(within, y1 - .3, y1 - .06, L.plank, dark, { top: false, bottom: true });
  const yoke = up(spring + .3);
  m.beam([x - half + .3, yoke, z], [x + half - .3, yoke, z], .42, L.paint, dark);
  bell(m, x, z, yoke - o.bell * 1.75, o.bell, yoke);
  eave(m, f, upper, y1, o.flare, look, { cap: 0 });
  spire(m, x, z, [[y1, half + o.flare, 1], ...o.spire.map(([h, a, k = o.split ? Math.SQRT1_2 : OCTAGON]) => [up(h), a, k])], look, o.split);
  ball(m, x, z, up(o.ball[0]), o.ball[1], BRONZE);
  if (o.cross) { // [top, arms, half their span], with the arms along the front
    const [top, arms, span] = o.cross.map((v, i) => (i < 2 ? up(v) : v)), [u, v] = o.split ? [0, span] : [span, 0];
    m.beam([x, up(o.ball[0]), z], [x, top, z], .13, L.paint, BRONZE);
    m.beam([x - u, arms, z - v], [x + u, arms, z + v], .13, L.paint, BRONZE);
  }
  return list;
}

/** Zion Lutheran, pp. 193 and 195: a pale nave with its entrance tower on Main and three canted walls at
 *  the south end. Side wings came in 1907–08. The front stayed as it was. */
function zion(t, b, look, floor, foot) {
  const m = t.m, up = h => floor + h, [W, N, E] = [-686.9, 64.5, -658.25], wings = t.year > 1907;
  const r = wings ? bounds(b.parts[0].poly) : [W, N, E, 105.4], back = r[3], nook = 80;
  const plan = wings ? [[W, N], [E, N], [E, nook], [r[2], nook], [r[2], back], [r[0], back], [r[0], nook], [W, nook]] : f.rect(r);
  const list = t.shell(plan, foot, floor, up(12.33), look, { base: L.stucco });
  const light = (w, s) => { if (t.open(w, s)) lancet(m, w, s, up(3.5), 3.5, 7.5, { trim: look.casing, bars: look.edge }); };
  gable(m, f, [W, N, E, back], up(12.33), 'v', .824, look, { over: 1, rake: 1.43 });
  if (wings) {
    // The cross ridge on the county card falls below the nave. Two
    // short stacks and a narrow shaft break the skyline in front of it.
    gable(m, f, [r[0], nook, r[2], back], up(12.33), 'u', .57, look, { over: 1, rake: 1.2 });
    chimney(m, -674, 91, up(20), up(25.6), 1.25);
    chimney(m, -683.8, 92, up(17), up(24.4), 1.4);
    m.cylinder(-672, 85, up(22), up(26.1), .36, .36, 8, L.paint, BRONZE);
    m.cylinder(-672, 85, up(26), up(31.8), .09, .06, 6, L.paint, BRONZE);
  } else chimney(m, -672, back - 1.6, up(22), up(28.6), 1.5);
  for (const w of toward(list, 0, -1)) {
    if (w.p[1] < N + 1) for (const x of [-681.85, -663.35]) light(w, along(w, x, N));
    else light(w, w.q[0] <= W ? w.len * .67 : w.len / 2);
  }
  for (const w of [...toward(list, 1, 0), ...toward(list, -1, 0)]) {
    const middle = (w.p[1] + w.q[1]) / 2;
    // A photograph postcard of 1908–10 shows a pair of tall pointed windows in the end of the west wing. The east wing isn't in it.
    if (wings && w.len >= 20 && w.n[0] < 0) {
      for (const d of [-1.65, 1.65]) {
        const s = along(w, w.p[0], middle + d);
        if (t.open(w, s)) lancet(m, w, s, up(3.3), 2.8, 10.8, { trim: look.casing, bars: look.trim, casing: .26 });
      }
      continue;
    }
    for (const z of wings ? (w.len < 20 ? [74.4] : [middle - 7, middle, middle + 7]) : [74.4, 85.4, 96.3]) light(w, along(w, w.p[0], z));
  }

  // South end: canted walls to the full height, under a hip that dies against the gable.
  if (t.year < 1921) {
    const [a, c, d, e] = [-678.15, -675.1, -670.1, -667.05], deep = back + 7.9, cant = back + 4.85;
    const apse = [[a, back], [e, back], [e, cant], [d, deep], [c, deep], [a, cant]], top = up(12.33), peak = [-672.6, up(18.4), back];
    for (const w of t.shell(apse, foot, floor, top, look, { base: L.stucco, skip: w => w.n[1] < -.9 })) {
      if (w.n[1] < -.9) continue;
      const run = w.len, p = w.at(-.3, top - .3, .8), q = w.at(run + .3, top - .3, .8);
      m.face([p, q, peak], [[0, 0], [run, 0], [run / 2, 9]], look.roof, look.roofColor);
      w.block(m, -.3, run + .3, top - .62, top - .3, .8, L.paint, look.edge);
      if (Math.abs(w.n[0]) > .3 && Math.abs(w.n[1]) > .3) lancet(m, w, run / 2, up(3.5), 2.2, 7, { trim: look.casing, bars: look.edge });
    }
  }
  for (const p of b.parts.slice(wings && t.year < 1921 ? 3 : 2)) {
    const side = bounds(p.poly);
    t.shell(p.poly, foot, floor, up(8.5), look);
    leanTo(m, f, side, up(8.5) + (side[3] - side[1]) * .3, 'v-', .3, look);
  }

  // The tower is 8 feet wide. The maps draw 9 and stop it at the gable.
  const [front] = toward(steeple(t, [-676.73, 56, -668.61, 64.5], foot, floor, look, {
    base: L.stucco, stage: 24.3, lip: .81, eaves: 34.3, flare: .72, arch: [3, 24.8, 31.6], rail: 26.9, bell: 1.35,
    spire: [[35.2, 3.7, .76], [36.2, 2.9, .56], [37.15, 2.4], [37.95, 2.1], [38.8, 1.83], [48.7, .1]], ball: [49, .37], cross: [52.1, 51.1, .6],
  }), 0, -1), c = front.len / 2;
  door(m, front, c, floor, 4.6, 8.9, { trim: look.casing, color: look.door, double: true, light: false });
  front.block(m, c - 2.9, c + 2.9, up(9.4), up(9.65), .75, L.paint, look.casing);
  t.steps(front, c, { floor }, 4);
  sash(m, front, c, up(15.6), 1.4, 2.5, { trim: look.casing, glass: 'dark' });
  front.block(m, c - 1.15, c + 1.15, up(18.6), up(18.85), .5, L.paint, look.trim);
}

/** Mount Carmel, p. 204. The bell hung outside until the steeple of 1897. */
function catholic(t, b, look, floor, foot) {
  const m = t.m, up = h => floor + h, r = bounds(b.parts[0].poly), x = (r[0] + r[2]) / 2, pale = { ...look, trim: look.casing };
  const [, east, south, west] = t.shell(f.rect(r), foot, floor, up(15.3), pale);
  const pointed = { trim: look.casing, bars: look.edge, casing: .28 }, steepled = t.year > 1893, half = 4.75;
  gable(m, f, r, up(15.3), 'v', .97, pale, { over: 1.2, rake: 1.3, gap: steepled ? [x - half, x + half] : null });
  for (const w of [east, west]) for (const s of [.24, .5, .77]) if (t.open(w, s * w.len)) lancet(m, w, s * w.len, up(5.1), 2.6, 7.4, pointed);
  for (const k of [-1, 1]) lancet(m, south, south.len / 2 + k * 7, up(7.1), 2.3, 7.5, pointed);
  if (!steepled) {
    door(m, south, south.len / 2, floor, 5, 7.6, { trim: look.trim, color: look.door, double: true, transom: 1.3 });
    t.steps(south, south.len / 2, { floor }, 4);
    const [bx, bz] = [x + 7, r[3] + 6], y = t.ground(bx, bz);
    for (const a of [-2.6, 2.6]) m.beam([bx + a, y - .3, bz], [bx + a, y + 5, bz], .42, L.weathered, BRONZE);
    m.beam([bx - 3, y + 5, bz], [bx + 3, y + 5, bz], .52, L.weathered, BRONZE);
    bell(m, bx, bz, y + 1.4, 1.75, y + 5);
    return;
  }
  // The tower stands about half a foot proud of the gable. Its belfry is narrower.
  const [front] = toward(steeple(t, [x - half, r[3] + .6 - 2 * half, x + half, r[3] + .6], foot, floor, look, {
    stage: 28.8, lip: .88, eaves: 37, flare: .85, belfry: 3.95, corner: look.casing, arch: [3.3, 29.7, 33.7], bell: 1.3,
    spire: [[37.8, 3.95, .8], [38.7, 3.3, .6], [39.5, 3.05, .45], [40.9, 2.75], [52.5, .12]], ball: [53, .52],
  }), 0, 1), c = front.len / 2;
  door(m, front, c, up(1.5), 3.4, 6.9, { trim: look.casing, color: look.door, light: false });
  for (const k of [-1, 1]) front.block(m, c + k * 2.7 - .75, c + k * 2.7 + .75, up(1.5), up(9), .16, L.paint, look.casing, 0, { under: false });
  front.block(m, c - 3.6, c + 3.6, up(8.8), up(9.5), .3, L.paint, look.casing);
  stoop(t, front, c, floor, { top: 1.5, half: half + .05, deep: 6.9, spread: 1 });
  for (const [y0, y1] of [[10, 10.8], [19.4, 20.5]]) front.block(m, 0, front.len, up(y0), up(y1), .22, L.paint, look.casing);
  const eye = Array.from({ length: 24 }, (_, i) => front.at(c + 1.75 * Math.cos(i * Math.PI / 12), up(17.2) + 1.75 * Math.sin(i * Math.PI / 12), .1));
  m.face(eye, eye.map(() => [0, 0]), L.paint, rgb(0x383532));
  eye.forEach((p, i) => m.beam(p, eye[(i + 1) % eye.length], .24, L.paint, look.trim, .2));
  for (let i = 0; i < 4; i++) m.beam(eye[i * 3], eye[i * 3 + 12], .1, L.paint, look.casing, .06);
  front.block(m, c - .14, c + .14, up(21.3), up(27), .16, L.paint, look.trim);
  front.block(m, c - 1.5, c + 1.5, up(25.4), up(25.7), .2, L.paint, look.trim);
}

/** Congregational church, p. 203. The entry tower faces Fourth. */
function congregational(t, b, look, floor, foot) {
  const m = t.m, up = h => floor + h, r = bounds(b.parts[0].poly), [north, east, south] = t.shell(f.rect(r), foot, floor, up(12.15), look, { base: L.concrete });
  const plain = { trim: look.casing, glass: 'dark', bars: 1 };
  gable(m, f, r, up(12.15), 'u', .65, look, { over: 1.5, rake: 1.3 });
  for (const w of [north, south]) for (const x of [-790.1, -802, -814.5]) sash(m, w, along(w, x, w.p[1]), up(3.6), 2.2, 6.2, plain);
  for (const z of [826.7, 812.25]) sash(m, east, along(east, r[2], z), up(3.6), 2.6, 6.2, plain);
  sash(m, east, along(east, r[2], 825.1), up(10.8), 2.2, 3.1, plain);
  for (const w of [north, east, south]) w.block(m, 0, w.len, up(-.75), up(0), .1, L.paint, look.casing);
  chimney(m, r[0] + 3, (r[1] + r[3]) / 2, up(17), up(22.9), 1.15, rgb(0x8f7f74));
  for (const p of b.parts.slice(2)) {
    const back = bounds(p.poly);
    t.shell(p.poly, foot, floor, up(8), look);
    leanTo(m, f, back, up(8) + (back[2] - back[0]) * .3, 'u+', .3, look);
  }
  // The maps draw this tower 11 feet wide. The photograph makes it 8.
  const [front] = toward(steeple(t, [r[2], 815.25, r[2] + 8.2, 823.5], foot, floor, look, {
    base: L.concrete, stage: 18.8, lip: .72, eaves: 26.8, flare: 1.22, arch: [3, 21.9, 24.3], bell: 1.2, split: true,
    spire: [[27.5, 4.6, .92], [28.3, 3.95, .82], [29.1, 3.5, .74], [29.8, 3.2], [37.8, .36], [38.7, .34]], ball: [39.4, .68], cross: [45.9, 43.7, 1.95],
  }), 1, 0), c = front.len / 2 + .1;
  door(m, front, c, floor, 3.1, 6.9, { trim: look.casing, color: IVORY, light: false });
  front.block(m, c - 2.3, c + 2.3, up(7.4), up(7.65), .4, L.paint, look.casing);
  const fan = Array.from({ length: 13 }, (_, i) => [c + 1.9 * Math.cos(i * Math.PI / 12), up(7.65) + 1.9 * Math.sin(i * Math.PI / 12)]);
  m.face(fan.map(([s, y]) => front.at(s, y, .06)), fan, L.paint, rgb(0x6d6a62));
  fan.slice(1).forEach(([s, y], i) => m.beam(front.at(...fan[i], .1), front.at(s, y, .1), .26, L.paint, look.casing, .2));
  const [lx, , lz] = front.at(c, 0, .9);
  m.beam(front.at(c, up(9.5), .1), [lx, up(9.5), lz], .1, L.paint, BRONZE);
  ball(m, lx, lz, up(9.1), .3, rgb(0xe9e4d4));
  stoop(t, front, c, floor, { half: 4, deep: 2.6, rail: [2.65, 1.95, 4.2] });
}

/** First Baptist, p. 200: a low church with an entry across its east end on Second. */
function baptist(t, b, look, floor, foot) {
  const m = t.m, up = h => floor + h, r = [-74.7, 422.9, -39.4, 447.7], entry = [-39.4, 423, -35.67, 446];
  const [north, , south] = t.shell(f.rect(r), foot, floor, up(13.2), look, { base: L.concrete });
  const [, front] = t.shell(f.rect(entry), foot, floor, up(12.9), look, { base: L.clapboard, skip: w => w.n[0] < -.9 });
  const hood = (w, s, y, half) => { // rounded label with ears
    const p = Array.from({ length: 9 }, (_, i) => [s - half + half * i / 4, y + .5 * Math.sin(i * Math.PI / 8) + .05]);
    for (let i = 0; i < 8; i++) {
      const q = [[p[i][0], y - .05], [p[i + 1][0], y - .05], p[i + 1], p[i]];
      m.face(q.map(([u, v]) => w.at(u, v, .1)), q, L.paint, look.casing);
      m.beam(w.at(...p[i], .16), w.at(...p[i + 1], .16), .3, L.paint, look.casing, .13);
    }
  };
  const arched = (w, s, y, high) => {
    sash(m, w, s, up(y), 1.85, high, { trim: look.casing, glass: 'dark', bars: 2, plain: true });
    for (const k of [-1, 1]) w.block(m, s + k * 1.1 - .18, s + k * 1.1 + .18, up(y), up(y + high), .12, L.paint, look.casing, 0, { under: false });
    w.block(m, s - 1.35, s + 1.35, up(y - .3), up(y), .3, L.paint, look.casing);
    hood(w, s, up(y + high), 1.6);
  };
  gable(m, f, r, up(13.2), 'u', .655, look, { over: 1.33, rake: 1 });
  leanTo(m, f, entry, up(12.9) + 3.73 * .35, 'u-', .35, look, { over: 1.1 });
  gable(m, f, [entry[0] - 3, 429.8, entry[2] + .1, 440.4], up(12.5), 'u', .705, look, { over: .5, rake: 1.1, ends: [false, true] });
  for (const w of [south, north]) for (const x of [-48.2, -57.9, -68.1]) if (t.open(w, along(w, x, w.p[1]))) arched(w, along(w, x, w.p[1]), 4.2, 5.9);
  for (const z of [441.7, 428.3]) arched(front, along(front, entry[2], z), 5.3, 4.8);
  const c = along(front, entry[2], 435.1);
  door(m, front, c, up(.6), 2.5, 7, { trim: look.casing, color: rgb(0xd9d2c0), light: false, transom: 1.4 });
  hood(front, c, up(9.1), 1.9);
  stoop(t, front, c, floor, { top: .5, half: 2.9, deep: 3.2, rail: [3.4, 1.9, 3.5] });
  chimney(m, -73.8, 435.3, up(19), up(25.4), 1.7, rgb(0xb9a79c));
}

/** The Presbyterian church bought by the Reformed congregation in 1913, p. 199: shingled gable, a wide
 *  five-part window and a corner tower with crossed boards under an open belfry. */
function reformed(t, b, look, floor, foot) {
  const m = t.m, up = h => floor + h, r = [-691, 290.5, -664.35, 328.3], tw = [-664.46, 323.17, -657.12, 331];
  const [x0, z0, x1, z1] = r, mid = (x0 + x1) / 2, dark = look.trim, pale = look.casing, wall = 12.8, slope = 1.047;
  const [, east, south, west] = t.shell(f.rect(r), foot, floor, up(wall), look, { base: L.stucco });
  gable(m, f, r, up(wall), 'v', slope, { ...look, gable: L.shingle, gableColor: look.shingle }, { over: .57, rake: 1.8 });
  m.beam([mid, up(27), z0 - 1.6], [mid, up(27), z1 + 1.6], .3, L.paint, pale, .36);
  for (const w of [east, south, west]) w.block(m, 0, w.len, up(3.7), up(3.95), .14, L.paint, dark);
  for (const w of [west, east]) for (const [z, wide] of [[298.1, 1.3], [305.6, 1.3], [307.5, 1.3], [309.4, 1.3], [317.3, 1.6]]) {
    const s = along(w, w.p[0], z);
    if (t.open(w, s)) sash(m, w, s, up(4), wide, 8.2, { trim: dark, glass: 'dark', bars: 1, plain: true });
  }

  // South gable: a row of short balusters, the window through it, two attic lights and a sunburst.
  const at = x => along(south, x, z1), [a, e] = [at(-682.5), at(-672.9)], c = (a + e) / 2, apex = at(mid);
  south.quad(m, .3, south.len - .3, up(11.9), up(13.2), .06, L.paint, shade(dark, .5));
  for (const h of [11.8, 13.1]) south.block(m, 0, south.len, up(h), up(h + .2), .16, L.paint, dark);
  for (let s = .8; s < south.len; s += 1.22) south.block(m, s, s + .2, up(12), up(13.1), .12, L.paint, look.wallColor);
  const rounded = (half, top, bend = 1.9) => {
    const turn = i => [Math.cos(i * Math.PI / 12), Math.sin(i * Math.PI / 12)], six = [0, 1, 2, 3, 4, 5, 6];
    return [[-half, 4.2], [half, 4.2], ...six.map(i => [half - bend + bend * turn(i)[0], top - bend + bend * turn(i)[1]]), ...six.map(i => [bend - half - bend * turn(i)[1], top - bend + bend * turn(i)[0]])];
  };
  const frame = rounded((e - a) / 2, 15.1), glass = rounded((e - a) / 2 - .4, 14.7);
  m.face(frame.map(([s, h]) => south.at(c + s, up(h), .17)), frame, L.paint, pale);
  m.face(glass.map(([s, h]) => south.at(c + s, up(h), .2)), glass.map(([s, h]) => [(s / 9 + .5) * 3.6 + .2, (h - 4) / 11 * 3.6 + .2]), L.window, [1, .97, .9]);
  for (const x of [-680.55, -678.55, -676.7, -674.8]) south.block(m, at(x) - .17, at(x) + .17, up(4.2), up(14.8), .1, L.paint, pale, .2);
  for (const h of [9.8, 11.6, 13.4]) south.quad(m, a + .4, e - .4, up(h), up(h + .13), .23, L.paint, pale);
  south.block(m, a - .2, e + .2, up(3.95), up(4.2), .4, L.paint, pale);
  const reach = h => (wall - h) / slope + (x1 - x0) / 2;
  const band = [[apex - reach(18.3), 18.3], [apex + reach(18.3), 18.3], [apex + reach(21.8), 21.8], [apex - reach(21.8), 21.8]];
  m.face(band.map(([s, h]) => south.at(s, up(h), .05)), band, L.clapboard, shade(look.wallColor, .82));
  south.block(m, apex - reach(18.3) + .3, apex + reach(18.3) - .3, up(18), up(18.35), .2, L.paint, pale);
  for (const x of [-680.4, -674.65]) sash(m, south, at(x), up(18.5), 1.9, 2.2, { trim: dark, glass: 'dark', bars: 1, off: .05 });
  south.block(m, apex - reach(21.8), apex + reach(21.8), up(21.7), up(22), .24, L.paint, pale);
  for (let i = -4; i <= 4; i++) { // sticks from the middle of the beam to the rake
    const turn = i * Math.PI / 10.5, far = 4.4 / (Math.cos(turn) + Math.abs(Math.sin(turn)) * slope);
    m.beam(...[.6, far].map(d => south.at(apex + Math.sin(turn) * d, up(22) + Math.cos(turn) * d, .14)), .2, L.paint, pale, .1);
  }
  chimney(m, mid - .5, z0 + 3.5, up(24), up(31.4), 1.45, rgb(0xd8d2c6));
  for (const p of b.parts.slice(1)) {
    const box = bounds(p.poly);
    if (box[3] <= z0 + 2) { // the shallow north end
      const back = [box[0], z0 - Math.min(6, box[3] - box[1]), box[2], z0];
      t.shell(f.rect(back), foot, floor, up(9), look);
      hip(m, f, [back[0], back[1], back[2], z0 + 3], up(9), .7, look, { over: .6 });
    } else if (box[3] < tw[1] + 1) { // a low passage behind the tower
      const low = [x1, box[1], box[2], tw[1]];
      t.shell(f.rect(low), foot, floor, up(8.6), look);
      leanTo(m, f, low, up(9.4), 'u-', .2, look, { over: .4 });
    }
  }

  // Tower: open porch, shingled band, crossed boards, belfry and a steep four-sided roof.
  const tx = (tw[0] + tw[2]) / 2, tz = (tw[1] + tw[3]) / 2, sides = walls(f.rect(tw));
  m.prism(f.rect(tw), foot, floor, L.stone, [.8, .78, .74], { topLayer: L.plank, topColor: [.8, .77, .72] });
  t.shell(f.rect([tw[0], tw[1], tw[2], tw[1] + .5]), foot, floor, up(9), look);
  for (const x of [tw[0] + .4, tw[2] - .4]) post(m, x, tw[3] - .4, floor, up(9), pale, .24);
  m.prism(f.rect([tw[0] - .5, tw[1], tw[2] + .5, tw[3] + .5]), up(8.7), up(9), L.paint, pale, { bottom: true });
  m.prism(f.rect(tw), up(9), up(13.8), L.shingle, look.shingle, { top: false });
  m.prism(f.rect(tw), up(13.8), up(21.3), look.wall, look.wallColor);
  for (const w of sides) {
    const s = w.len / 2;
    if (w.n[1] > .9 || w.n[0] > .9) { // rounded pediment on the hood
      const arch = Array.from({ length: 13 }, (_, i) => [s + 3.1 * Math.cos(i * Math.PI / 12), up(9) + 1.8 * Math.sin(i * Math.PI / 12)]);
      m.face(arch.map(([u, v]) => w.at(u, v, .12)), arch, L.paint, shade(dark, 1.25));
      arch.slice(1).forEach(([u, v], i) => m.beam(w.at(...arch[i], .12), w.at(u, v, .12), .22, L.paint, dark, .16));
    }
    for (const h of [13.7, 20.2, 21]) w.block(m, -.06, w.len + .06, up(h), up(h + .34), .16, L.paint, dark);
    for (const u of [0, w.len - .5]) w.block(m, u, u + .5, up(13.8), up(25.7), .1, L.paint, dark, 0, { under: false });
    for (const k of [-1, 1]) m.beam(w.at(s - k * (s - .5), up(14.1), .1), w.at(s + k * (s - .5), up(20.1), .1), .3, L.paint, dark, .12);
    w.quad(m, 0, w.len, up(20.5), up(21), .05, L.paint, shade(dark, .5));
    for (let u = .75; u < w.len - .4; u += .92) w.block(m, u, u + .34, up(20.5), up(21), .13, L.paint, look.wallColor);
    archway(m, w, up(21.3), up(25.7), { wide: 3.7, sill: up(21.35), spring: up(24.3), rise: .8, layer: look.wall, color: look.wallColor, trim: dark });
  }
  m.prism(f.rect([tw[0] + .4, tw[1] + .4, tw[2] - .4, tw[3] - .4]), up(25.4), up(25.6), L.plank, shade(dark, .6), { top: false, bottom: true });
  m.beam([tw[0] + .3, up(24.4), tz], [tw[2] - .3, up(24.4), tz], .4, L.paint, shade(dark, .6));
  bell(m, tx, tz, up(22.3), 1.2, up(24.4));
  const half = (tw[2] - tw[0]) / 2 + .3, ring = (h, k) => [up(h), half * k, 1];
  const roof = [ring(25.7, 1), ring(29, .74), ring(29.9, .666), ring(35.1, .235), ring(35.6, .195), ring(37.9, .02)];
  roof.slice(1).forEach((top, i) => spire(m, tx, tz, [roof[i], top], { ...look, roofColor: i === 1 ? shade(look.roofColor, 1.4) : i === 3 ? pale : look.roofColor }));
  ball(m, tx, tz, up(38.4), .32, BRONZE);
  t.steps(sides[2], sides[2].len / 2, { floor }, 2.8);
}

const LOOKS = {
  zion: { trim: rgb(0xb9b09c), casing: rgb(0xe0d9c8), roofColor: rgb(0x8d8374), door: rgb(0x5d4030) },
  catholic: { wallColor: rgb(0xe6dfcd), trim: rgb(0x6a5443), casing: rgb(0xefe9da), roofColor: rgb(0x8b8175) },
  congregational: { trim: IVORY, casing: IVORY, soffit: rgb(0x6f675b), roofColor: rgb(0x5f574f) },
  baptist: { trim: IVORY, casing: IVORY, soffit: rgb(0x6f675b), roofColor: rgb(0x6a6258) },
  reformed: { wallColor: rgb(0xe2d5b4), trim: rgb(0x5f4637), casing: rgb(0xece5d3), roofColor: rgb(0x574e46), shingle: rgb(0x71594a), edge: rgb(0x5f4637), soffit: rgb(0x4a3a2f), door: rgb(0x5d4030) },
};
// Feet from the highest ground under the walls to the foot of the siding.
const RISE = { zion: 1.6, catholic: 1.3, congregational: 1.7, baptist: 2.2, reformed: .8 };
const DRAW = { zion, catholic, congregational, baptist, reformed };

export function church(t, b, rnd, form) {
  const main = b.parts[0], { floor, foot } = t.level(main.poly, RISE[form]);
  const look = { ...t.look(b, main, rnd), wallColor: IVORY, edge: IVORY, barge: true, ...LOOKS[form] };
  DRAW[form](t, b, look, floor, foot);
}
