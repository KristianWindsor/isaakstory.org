// Set out the people and things in front of each historic camera. The places come
// from data/scenes.json. The models are period types, not portraits.
import * as THREE from 'three';
import { Figure, RIGS, animal, detail, figure, loft, wagon, wheel } from './figures.js';
import { sweep } from './bustle.js';
import { tires } from './model-t.js';
import { Stroll } from './players.js';
import { cameraFor } from './lens.js';
import { place, sitter } from './posed.js';
import { LAYER as L, Cuts, rgb, shade, lerp, seeded } from './kit.js';

const KEEP = .985, P = L.paint, BLACK = rgb(0x211f1f), LEATHER = rgb(0x3b2f29), METAL = rgb(0x6c6a66);
const HIDES = { bay: 0x5a3620, brown: 0x3f2a1d, black: 0x2a2320, white: 0xe4ded2, grey: 0x9d958a, chestnut: 0x7d4a28 };

/** Compass heading to the angle a model turns from +x. */
export const turned = heading => Math.atan2(-Math.cos(heading * Math.PI / 180), Math.sin(heading * Math.PI / 180));
const fixed = (m, first) => { for (let i = first; i < m.n; i++) if (m.col[i * 4 + 3] === 255) m.col[i * 4 + 3] = 251; m.fill(); };
const bar = (m, a, b, w, color, h = w, layer = P) => { const n = m.n; m.beam(a, b, w, layer, color, h); fixed(m, n); };
const tube = (m, points, r, color, layer = P) => { for (let i = 0; i + 1 < points.length; i++) bar(m, points[i], points[i + 1], r, color, r, layer); };

/** Standing walls of a car body, painted outside and trimmed in leather within. */
function tub(m, plan, y0, y1, color, lining) {
  for (let i = 0; i < plan.length; i++) {
    const [ax, az] = plan[i], [bx, bz] = plan[(i + 1) % plan.length], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const wall = [[bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz]], within = wall.map(([x, y, z]) => [x * .985, y, z * .96]).reverse();
    m.face(wall, uv, P, color, KEEP); m.face(within, uv, P, lining, KEEP);
    bar(m, [ax, y1, az], [bx, y1, bz], .09, color, .07);
  }
}

/** Open five-passenger car of the 1910s with its top folded back. */
function touring(m, tyre) {
  const plan = [[-4.95, -1.2], [-4.55, -1.72], [.85, -1.72], [1.75, -1.2], [1.75, 1.2], [.85, 1.72], [-4.55, 1.72], [-4.95, 1.2]];
  tub(m, plan, 1.95, 3.82, BLACK, LEATHER);
  m.prism([[-4.8, -1.6], [1.7, -1.6], [1.7, 1.6], [-4.8, 1.6]], 1.9, 2.1, P, shade(BLACK, 1.3), { bottom: true });
  // Doors, seats and the folded top, which overhangs the back of the body.
  for (const s of [-1, 1]) for (const x of [-3.1, -1.35, -.85, .7]) bar(m, [x, 2.1, s * 1.745], [x, 3.75, s * 1.745], .035, shade(BLACK, 1.7), .02);
  for (const [x, top] of [[-1.35, 4.55], [-4.3, 4.45]]) {
    loft(m, [[x + 1.05, 3.05, -1.55, .85, .3], [x + 1.05, 3.05, 1.55, .85, .3]], 10, P, LEATHER, KEEP, { across: [1, 0, 0] });
    loft(m, [[x, 2.9, 0, 1.56, .2], [x - .12, 3.7, 0, 1.6, .24], [x - .24, top - .2, 0, 1.55, .19], [x - .27, top, 0, 1.4, .06]], 14, P, LEATHER, KEEP);
    for (let i = -6; i <= 6; i++) bar(m, [x + .19, 3.35, i * .23], [x - .06, top - .14, i * .21], .022, shade(LEATHER, .55));
  }
  const canvas = rgb(0x2d2a28);
  loft(m, [[-6.55, 4.5, 0, 1.9, .42], [-6.35, 4.5, 0, 1.95, .5], [-5.4, 4.45, 0, 1.92, .33], [-4.2, 4.4, 0, 1.88, .16], [-3.5, 4.36, 0, 1.8, .05]], 12, L.stucco, canvas, KEEP, { across: [0, 0, 1] });
  for (const s of [-1, 1]) { bar(m, [-3.4, 3.8, s * 1.8], [-6.2, 4.75, s * 1.93], .07, METAL); bar(m, [-3.4, 4.45, s * 1.86], [-5.9, 4.85, s * 1.93], .05, METAL); }
  // Scuttle, hood, radiator, screen and wheel. The driver sits on the left.
  loft(m, [[1.6, 2.9, 0, 1.3, .92], [2, 2.88, 0, .96, .82], [3.8, 2.84, 0, .8, .74]], 14, P, BLACK, KEEP);
  m.prism([[3.8, -.86], [3.98, -.86], [3.98, .86], [3.8, .86]], 1.95, 3.55, P, shade(METAL, .8), { bottom: true });
  loft(m, [[3.89, 3.55, 0, .14, .14], [3.89, 3.72, 0, .16, .16], [3.89, 3.8, 0, .06, .06]], 8, P, METAL, KEEP);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) bar(m, [2.35 + i * .2, 2.65, s * .92], [2.35 + i * .2, 3.05, s * .92], .03, shade(BLACK, 1.8));
  for (const s of [-1, 1]) bar(m, [1.55, 3.6, s * 1.62], [1.5, 5.92, s * 1.62], .075, BLACK);
  for (const y of [3.86, 4.86, 5.9]) bar(m, [1.545 - (y - 3.8) * .02, y, -1.62], [1.545 - (y - 3.8) * .02, y, 1.62], .06, shade(METAL, .7));
  const rim = i => { const a = i * Math.PI / 8; return [-.02 + .33 * Math.sin(a), 4.55 + .52 * Math.sin(a), -.82 + .62 * Math.cos(a)]; };
  for (let i = 0; i < 16; i++) bar(m, rim(i), rim(i + 1), .085, rgb(0x3b2a20));
  for (const i of [0, 4, 8, 12]) bar(m, [-.02, 4.55, -.82], rim(i), .05, METAL);
  bar(m, [-.02, 4.55, -.82], [1.7, 3.2, -.82], .1, METAL);
  // Fenders, running boards, springs, lamps and tires.
  for (const s of [-1, 1]) {
    const back = [[-5.6, 1.9], [-5.15, 2.75], [-4.2, 3.02], [-3.3, 2.75], [-2.75, 1.45]], front = [[2.25, 1.45], [3, 2.6], [3.9, 2.98], [4.9, 2.85], [5.55, 2.4]];
    for (const line of [back, front]) for (let i = 0; i + 1 < line.length; i++) bar(m, [...line[i], s * 2.33], [...line[i + 1], s * 2.33], .86, BLACK, .07);
    bar(m, [-2.8, 1.42, s * 2.15], [2.3, 1.42, s * 2.15], .95, shade(BLACK, 1.35), .09);
    m.prism([[-2.7, s * 1.72 - .02], [2.2, s * 1.72 - .02], [2.2, s * 1.72 + .02], [-2.7, s * 1.72 + .02]], 1.45, 1.96, P, BLACK);
    loft(m, [[4, 3.05, s * .98, .16, .16], [4.2, 3.05, s * .98, .34, .34], [4.5, 3.05, s * .98, .36, .36]], 12, P, BLACK, KEEP);
    loft(m, [[4.5, 3.05, s * .98, .32, .32], [4.53, 3.05, s * .98, .3, .3]], 12, P, rgb(0xd8d3c4), KEEP);
    for (const x of [-4.15, 4.15]) wheel(m, 1.25, s * 2.33, { x, spokes: 12, rubber: true, wide: .3, tyre, wood: rgb(0x2a2725) });
  }
  for (const x of [-4.15, 4.15]) bar(m, [x, 1.25, -2.3], [x, 1.25, 2.3], .17, METAL);
  bar(m, [-4.7, 1.72, 0], [3.9, 1.72, 0], 1.9, shade(BLACK, 1.2), .16);
}

/** A duck hung by the neck, with its wings half open, feet out and tail down. */
function duck(m, random, x, y, z, spin) {
  const first = m.n, breast = rgb(random.pick([0xc6bca6, 0xb0a084, 0x7d6850, 0x6d5a46, 0x8d7f6c, 0xcdc4b0])), back = rgb(random.pick([0x4f4236, 0x443a32, 0x5f5040]));
  const crown = rgb(random.pick([0x2f3b30, 0x5b4636, 0x4a3a2e])), foot = rgb(0xb4682f), size = random.range(.84, 1.06), lean = random.range(-.06, .14);
  loft(m, [[lean, -1.72, 0, .02, .02], [lean * .9, -1.52, 0, .1, .05], [lean * .7, -1.28, 0, .185, .14], [lean * .4, -.98, 0, .225, .2], [lean * .2, -.68, 0, .185, .165], [.01, -.46, 0, .095, .09], [0, -.2, 0, .058, .055], [0, 0, 0, .052, .052]], 9, L.stucco, breast, KEEP);
  loft(m, [[-.08, -1.3, 0, .15, .1], [-.13, -.95, 0, .19, .12], [-.08, -.6, 0, .13, .1], [-.02, -.38, 0, .06, .05]], 7, L.stucco, back, KEEP);
  loft(m, [[.02, -.02, 0, .06, .06], [.06, .1, 0, .095, .11], [.02, .22, 0, .06, .08]], 7, P, crown, KEEP);
  loft(m, [[.12, .08, 0, .045, .03], [.32, -.06, 0, .055, .012]], 5, P, rgb(0xa08a4c), KEEP);
  for (const s of [-1, 1]) {
    const open = random() < .3 ? random.range(.42, .62) : random.range(.2, .32), tip = random.range(-1.75, -1.5);
    loft(m, [[-.04, -.52, s * .12, .05, .09], [-.05, -.85, s * lerp(.16, open, .7), .05, .19], [-.05, -1.2, s * open, .03, .15], [-.03, tip, s * open * .92, .012, .05]], 6, L.stucco, back, KEEP);
    loft(m, [[.005, -1.02, s * lerp(.16, open, .86), .022, .13], [.005, -1.14, s * lerp(.16, open, .95), .022, .12]], 5, P, random() < .5 ? rgb(0xd5d0c4) : rgb(0x3b4a63), KEEP);
    bar(m, [lean * .7 + .1, -1.18, s * .08], [lean * .7 + .3, -1.42, s * .12], .035, foot); bar(m, [lean * .7 + .3, -1.42, s * .12], [lean * .7 + .33, -1.6, s * .13], .13, foot, .025);
  }
  place(m, first, { x, y, z, turn: spin, scale: size });
}

/** Ducks along a cord. Points are in the model's own frame. */
function ducks(m, line, count) {
  const random = seeded('ducks');
  tube(m, line, .03, rgb(0x8f7d5c));
  const run = [0]; for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(...line[i].map((q, k) => q - line[i - 1][k])));
  for (let n = 0; n < count; n++) {
    const s = (n + .5) / count * run.at(-1), i = Math.max(1, run.findIndex(q => q >= s)), t = (s - run[i - 1]) / (run[i] - run[i - 1]), [x, y, z] = line[i].map((q, k) => lerp(line[i - 1][k], q, t));
    duck(m, random, x + random.range(-.1, .1), y - random.range(0, .16), z + random.range(-.05, .05), random.range(0, Math.PI * 2));
  }
}

/** Butt at the origin, muzzle at `to`. */
function shotgun(m, to) {
  const at = t => to.map(q => q * t), wood = rgb(0x5b3621), steel = rgb(0x3a3b3d);
  loft(m, [[...at(.0), .1, .045], [...at(.12), .085, .05], [...at(.24), .05, .045], [...at(.3), .055, .045]], 8, P, wood, KEEP, { across: [0, 0, 1] });
  bar(m, at(.28), at(.42), .1, steel, .13); bar(m, at(.42), at(.58), .1, wood, .1); bar(m, at(.4), at(1), .06, steel);
}

function can(m, x, y, z, r, tall) {
  const n = m.n, tin = rgb(0xb9b3a5); m.cylinder(x, z, y, y + tall, r * .9, r, 12, P, tin, { cap: false }); m.cylinder(x, z, y + tall - .05, y + tall, r * 1.05, r * 1.05, 12, P, shade(tin, 1.12)); fixed(m, n);
}

/** A standing team drawn in one piece, for a photograph that shows its wagon and horses clearly. */
function team(m, o) {
  wagon(m, { load: 'none', low: true, green: rgb(0x8c8571), red: rgb(0x77503f) }); fixed(m, 0);
  for (const [x, r] of RIGS.empty.wheels) for (const s of [-1, 1]) wheel(m, r, s * RIGS.empty.track, { x });
  for (let i = 0; i < (o.cans || 0); i++) can(m, 1.2 - i * 1.05, 3.25, (i % 2 ? .35 : -.45), .42, 1.55);
  o.horses.forEach((name, i) => {
    const first = m.n, hide = rgb(HIDES[name]), z = i ? -1.55 : 1.55;
    animal(m, false, 9.4, z);
    for (let k = first; k < m.n; k++) if (m.col[k * 4 + 3] === 255) for (let j = 0; j < 3; j++) m.col[k * 4 + j] *= hide[j];
  });
}

/** A plain wooden chair. Whoever sits on it faces the same way. */
function chair(m, o) {
  const wood = rgb(o.pale ? 0x8b6f4d : 0x4a3626), seat = 1.28;
  m.prism([[-.72, -.7], [.72, -.78], [.72, .78], [-.72, .7]], seat - .1, seat, P, wood, { bottom: true }); fixed(m, 0);
  for (const s of [-1, 1]) {
    bar(m, [.62, 0, s * .66], [.58, seat - .08, s * .62], .11, wood); bar(m, [-.78, 0, s * .62], [-.64, seat, s * .58], .11, wood); bar(m, [-.64, seat, s * .58], [-.92, 3.1, s * .62], .1, wood);
    for (const y of [.45, .85]) bar(m, [.6, y, s * .64], [-.72, y, s * .6], .06, wood);
    bar(m, [-.68, 1.3, s * .2], [-.86, 2.8, s * .21], .07, wood);
  }
  for (const y of [.5, .9]) bar(m, [.6, y, -.64], [.6, y, .64], .06, wood);
  bar(m, [-.91, 3, -.68], [-.91, 3, .68], .07, wood, .3);
}

/** A bench without a back, `long` feet from side to side. */
function bench(m, { long }) {
  const wood = rgb(0x8c7a60);
  m.prism([[-.6, -long / 2], [.6, -long / 2], [.6, long / 2], [-.6, long / 2]], 1.14, 1.28, L.plank, wood, { bottom: true }); fixed(m, 0);
  for (const z of [-long / 2 + .5, long / 2 - .5]) bar(m, [0, 0, z], [0, 1.16, z], .9, shade(wood, .8), .12);
}

/** A pale board or slab leaning against the shop behind it. */
function slab(m, { wide = 2.2, tall = 2.2 }) {
  const pale = rgb(0xd3ccbb), a = [.55, 0, -wide / 2], b = [.55, 0, wide / 2], c = [0, tall, wide / 2], d = [0, tall, -wide / 2], back = p => [p[0] - .16, p[1], p[2]], uv = [[0, 0], [wide, 0], [wide, tall], [0, tall]];
  for (const q of [[b, a, d, c], [back(a), back(b), back(c), back(d)], [d, back(d), back(c), c], [a, back(a), back(d), d], [back(b), b, c, back(c)]]) m.face(q, uv, L.stucco, pale, KEEP);
  m.fill();
}

/** A wicker baby carriage on wooden wheels, with its handle behind. */
function carriage(m) {
  const wicker = rgb(0xa98a5c), frame = rgb(0x2f2926), quilt = rgb(0xe9e3d3);
  loft(m, [[-1.25, 2.35, 0, .3, .1], [-1.1, 2.1, 0, .56, .34], [-.4, 1.92, 0, .62, .46], [.6, 1.92, 0, .6, .42], [1.35, 2.1, 0, .5, .28], [1.6, 2.35, 0, .3, .1]], 12, L.stucco, wicker, KEEP);
  loft(m, [[-.7, 2.42, 0, .42, .1], [-.1, 2.5, 0, .55, .17], [.9, 2.46, 0, .52, .17], [1.55, 2.34, 0, .4, .1], [1.68, 2.1, 0, .36, .05]], 10, L.stucco, quilt, KEEP);
  loft(m, [[-.85, 2.6, 0, .12, .1], [-.75, 2.68, 0, .22, .2], [-.6, 2.66, 0, .16, .14]], 8, L.stucco, quilt, KEEP); // a bonnet on the pillow
  // The hood is folded halfway back.
  loft(m, [[-1.5, 2.3, 0, .55, .1], [-1.55, 3, 0, .6, .34], [-1.2, 3.42, 0, .62, .3], [-.7, 3.5, 0, .6, .08]], 12, P, rgb(0x3c332f), KEEP, { across: [0, 0, 1] });
  for (const s of [-1, 1]) {
    bar(m, [-1.1, 2.2, s * .5], [-2.25, 3.05, s * .5], .06, frame); bar(m, [-.9, .85, s * .52], [.95, .75, s * .52], .07, frame);
    for (const x of [-.8, .9]) bar(m, [x, .8, s * .52], [x * .9, 1.7, s * .5], .05, frame);
    for (const [x, r] of [[-.9, .92], [.95, .72]]) { const from = m.n; wheel(m, r, s * .68, { x, spokes: 10, wide: .08, tyre: frame, wood: rgb(0x5a4430) }); m.turns('wheel', from, x, r, 0); }
  }
  for (const [x, y] of [[-.9, .92], [.95, .72]]) bar(m, [x, y, -.68], [x, y, .68], .06, frame);
  bar(m, [-2.25, 3.05, -.5], [-2.25, 3.05, .5], .09, rgb(0x7a5a3a));
}

/** Hand hose cart in the 1896 fire department portrait. The reel and the
 * two tall wheels turn on the same axle. The hit box includes the handles. */
function hoseCart(m) {
  const red = rgb(0x833124), hose = rgb(0xb99e72);
  for (const side of [-1, 1]) {
    wheel(m, 2.12, side * 1.65, { spokes: 16, wood: red, wide: .12 });
    bar(m, [0, 2.12, side * 1.37], [3.75, 1.86, side * .85], .135, red);
    bar(m, [1.6, 2, side * 1.15], [1.4, .02, side * 1.15], .12, METAL);
  }
  bar(m, [3.75, 1.86, -1.3], [3.75, 1.86, 1.3], .15, red);
  const drum = (z0, z1, r, color) => loft(m, [[0, 2.12, z0, r], [0, 2.12, z1, r]], 18, P, color, KEEP, { across: [1, 0, 0] });
  drum(-1.95, 1.95, .15, METAL);
  for (const z of [-1.1, 1.02]) drum(z, z + .08, 1.28, red);
  for (let i = 0; i < 10; i++) drum(i * .2 - 1, i * .2 - .8, 1.03, i % 2 ? hose : shade(hose, .8));
}

/** A full sack set on end, its neck tied. */
function sack(m, { tall = 2.6 }) {
  loft(m, [[0, 0, 0, .5, .44], [.02, .25, 0, .6, .5], [0, tall * .55, .03, .58, .48], [.03, tall * .86, 0, .5, .42], [.02, tall * .95, 0, .3, .26], [.03, tall, 0, .16, .14], [.04, tall + .16, .02, .24, .16]], 10, L.stucco, rgb(0xd9ccb0), KEEP);
}

const THINGS = {
  sack, chair, bench, slab, 'hose cart': hoseCart, 'baby carriage': carriage,
  'touring car': (m, o) => {
    if (o.raisedTop) append(m, figure('auto'));
    else touring(m, o.darkTires ? tires(detail.year) : rgb(0xc9c2b3));
  },
  'farm wagon': (m, o) => team(m, o),
  ducks: (m, o, local) => ducks(m, o.line.map(local), o.count),
  shotgun: (m, o, local) => shotgun(m, local(o.muzzle)),
};

/** What a crash and a passer-by run into. Whatever isn't here hangs or leans on something else. */
const SIZES = { 'hose cart': { half: 3.7, width: 2, tall: 4.25, mass: .13 }, chair: { half: .8, width: .8, mass: .05 }, bench: { half: .7, width: 2.4, mass: .08 }, slab: { half: .4, width: 1.1, mass: .06 }, 'touring car': { half: 5.6, width: 2.7, tall: 6, mass: .3 }, 'farm wagon': { half: 5.2, width: 2.65, mass: .35 } };

/** How far away someone in a picture still answers a tap. A roof is seen from the air. */
export const reachOf = view => view.elevated ? 300 : 125;

const RAILCARS = new Set(['boxcar', 'coach', 'engine']);

/** A porch may fit a photograph in more years than it fits the people standing on it. */
export function datedScenes(scenes, views) {
  return scenes.map(s => s.years ? s : { ...s, years: views.find(v => v.id === s.view).years });
}

/** Reserve the ground in front of each camera before the everyday town fills it. */
export function reserve(life, scenes, views) {
  life.clearings = scenes.flatMap(s => s.clear || []);
  life.posts = [];
  life.photographed = new Map(); // the wagons of each photograph, in the order of scenes.json
  for (const v of views) if (!v.inside && !v.elevated) {
    const [x, z] = cameraFor(v, life.survey.year).position, a = turned(v.bearing), dx = Math.cos(a), dz = Math.sin(a);
    life.placed.push({ x: x - dx * 1.6, z: z - dz * 1.6, dx, dz, long: 7, wide: 4, r: 4.5, tripod: true });
    life.posts.push([x, z], [x - dx * 3.3, z - dz * 3.3]);
  }
  for (const s of scenes) {
    // Let passing traffic skirt the photographed cars as it does a tripod.
    for (const car of s.things || []) if (car.kind === 'touring car') life.posts.push(car.at);
    const rigs = [];
    for (const [kind, x, z, heading, hide] of [...(s.rigs || []), ...(life.density < 1 ? [] : s.crowd || [])]) {
      const a = turned(heading);
      life.put(kind, x, z, Math.cos(a), Math.sin(a), { force: true, photo: s.view, color: HIDES[hide] ?? null, lift: RAILCARS.has(kind) ? .75 : 0 });
      rigs.push(life.lists.get(kind).at(-1));
    }
    life.photographed.set(s.view, rigs);
    // Keep the way free for those that back up or drive round.
    for (const round of s.rounds || []) if (rigs[round.rig]) for (const [x, z, dx, dz] of sweep(rigs[round.rig], round)) life.placed.push({ x, z, dx, dz, long: 13, wide: 6.5, r: 7.5, way: true });
  }
}

const point = new THREE.Vector3();
/** What a tap on somebody can hit, wherever they are just now. */
const around = p => p.person ? new THREE.Box3(new THREE.Vector3(p.x - .9, p.y - (p.low ? 1.7 : .1), p.z - .9), new THREE.Vector3(p.x + .9, p.y + (p.low ? 3.4 : p.tall + .5), p.z + .9))
  : new THREE.Box3(new THREE.Vector3(p.x - 1.8, p.y, p.z - 1.8), new THREE.Vector3(p.x + 1.8, p.y + 3.4, p.z + 1.8));
/** And on a wagon and its team. */
function yoked(life, q) {
  const y = life.h(q.x, q.z), reach = RIGS[q.name].long > 12 ? 13 : 5.5, r = 2.6;
  return new THREE.Box3().setFromPoints([-5.3, reach].flatMap(u => [-r, r].map(v => new THREE.Vector3(q.x + q.dx * u - q.dz * v, y, q.z + q.dz * u + q.dx * v)))).expandByPoint(point.set(q.x, y + 7, q.z));
}

/** Build the posed figures. Everyone standing on a building leaves the scene with it. */
export function stage(life, scenes, views) {
  const group = new THREE.Group(), levels = life.town.levels || {}, rooms = new Map(), { players } = life;
  life.fixtures = [];
  for (const s of scenes) {
    const view = views.find(v => v.id === s.view);
    const [lensX, lensZ, above] = cameraFor(view, life.survey.year).position, lens = life.h(lensX, lensZ) + above, layers = new Map();
    // What stands still and who moves, on the ground and on each building
    const layer = on => {
      if (!layers.has(on)) { const m = new Figure(), acting = new Figure(); layers.set(on, { m, acting, still: [], moving: [], cuts: new Cuts(m), parts: new Cuts(acting), limb: [], ease: [], easeNormal: [] }); }
      return layers.get(on);
    };
    const level = o => { const [x, z] = o.at; return o.on === 'stairs' ? levels.stairs(z) : o.on === 'floor' ? levels.floor : life.h(x, z) + (o.on || 0); };
    const loose = o => !o.building && o.on !== 'floor', rigs = life.photographed.get(s.view), solid = [];
    const add = (o, draw, reach, hung) => {
      const { m, still, cuts } = layer(o.building || ''), first = m.n, [x, z] = o.at, y = level(o);
      draw(m, x, y, z);
      const box = new THREE.Box3(), p = new THREE.Vector3();
      for (let i = first; i < m.n; i++) box.expandByPoint(p.fromArray(m.pos, i * 3));
      still.push(box.expandByScalar(.15));
      // Keep the photograph batched until this particular car or chair is hit.
      const q = cuts.piece({ x, z, lift: y - life.h(x, z), ...reach });
      if (!hung && loose(o)) life.fixtures.push(q);
      return q;
    };
    /** Somebody who moves, drawn on the spot and facing +x. `draw` returns the scale. */
    const act = (o, draw, more) => {
      const { acting: m, parts, limb, ease, easeNormal, moving } = layer(o.building || ''), first = m.n, index = players.list.length, [x, z] = o.at, y = level(o);
      Object.assign(m, { limbs: [[first, 0]], eased: [], coarse: o.plain ? .55 : 0 });
      const scale = draw(m), low = o.seated ? -2.62 * scale : 0;
      m.fill();
      for (let i = 0; i < m.limbs.length; i++) for (let k = m.limbs[i][0], to = m.limbs[i + 1]?.[0] ?? m.n; k < to; k++) { limb.push(index, m.limbs[i][1], low); ease.push(0, 0, 0); easeNormal.push(m.nor[k * 4], m.nor[k * 4 + 1], m.nor[k * 4 + 2], 0); }
      for (const { first: a, count, from, relaxed } of m.eased) for (let k = 0; k < count; k++) for (let j = 0; j < 3; j++) {
        ease[(a + k) * 3 + j] = relaxed.pos[(from + k) * 3 + j] * scale - m.pos[(a + k) * 3 + j];
        easeNormal[(a + k) * 4 + j] = relaxed.nor[(from + k) * 4 + j];
      }
      for (const { from, to, pivot } of m.moves.splice(0)) for (let k = from; k < to; k++) { limb[k * 3 + 1] = 7; ease.splice(k * 3, 3, ...pivot); }
      const p = players.add({ scene: s.view, building: o.building, on: o.on || 0, scale, tall: o.tall || 5.6, low, ...more, mark: { x, y, z, yaw: more.yaw } });
      parts.piece(p);
      moving.push(p);
      if (loose(o)) life.fixtures.push(p);
      return p;
    };
    /** Whatever stands on a wagon goes with it. */
    const aboard = ({ on, at: [x, z] }) => on > 3 && rigs.find(q => { const a = x - q.x, b = z - q.z; return Math.abs(a * q.dx + b * q.dz) < 5.4 && Math.abs(b * q.dx - a * q.dz) < 2.2; });
    const board = (p, rig) => Object.assign(p, { rig, angle: Math.atan2(rig.dz, rig.dx), fixed: true, at: point.copy(p.mark).applyMatrix4(new THREE.Matrix4().copy(rig.m).invert()).toArray() });
    let car;
    for (const o of s.things || []) {
      const under = aboard(o);
      if (under) { board(act(o, m => { THINGS[o.kind](m, o); return 1; }, { kind: 'prop', person: false, yaw: turned(o.heading ?? 90), mass: .06, boxes: [[0, 1.3, 0, 1.2, 2.6, 1.2]] }), under); continue; }
      if (o.strolls) { // pushed along by whoever strolls with it
        act(o, m => { THINGS[o.kind](m, o); return 1; }, { kind: 'prop', person: false, yaw: turned(o.heading ?? 90), mass: .08, wheel: 1, walks: o.walks, stroll: true, boxes: [[0, 1.5, 0, 3.6, 3, 1.8]] });
        continue;
      }
      const a = turned(o.heading ?? 90), c = Math.cos(a), d = Math.sin(a), size = SIZES[o.kind], from = new Figure(), horses = from.pieces = [];
      const q = add(o, (m, x, y, z) => {
        const first = m.n; // A fresh figure keeps shared builders away from what is already drawn.
        THINGS[o.kind](from, o, ([px, pz, up]) => [(px - x) * c + (pz - z) * d, life.h(px, pz) + up - y, (pz - z) * c - (px - x) * d]);
        from.fill();
        append(m, from); place(m, first, { x, y, z, turn: a });
      }, { dx: c, dz: d, ...(size || { mass: .05 }) }, !size);
      // Nobody walks through it.
      if (size) for (const u of size.half > 2 ? [-size.half * .6, 0, size.half * .6] : [0]) solid.push({ x: o.at[0] + c * u, z: o.at[1] + d * u, r: Math.max(size.width, size.half > 2 ? size.half * .4 : size.half) + .7 });
      if (o.kind === 'touring car') { car = q; car.pieces = [car]; }
      else if (!size && !o.building) car?.pieces.push(q); // the ducks hang from the car and the guns lean on it
      if (horses.length) {
        const { range } = q, marks = [...horses, { start: range.count, firstIndex: range.indices }];
        q.pieces = [{ ...q, boxes: [[0, 2.6, 0, 11, 5.2, 5.3]], range: { ...range, count: marks[0].start, indices: marks[0].firstIndex } },
          ...horses.map(({ u, v, start, firstIndex }, i) => ({ x: q.x + c * u - d * v, z: q.z + d * u + c * v, dx: c, dz: d, half: 2.75, width: 1, mass: .17,
            range: { start: range.start + start, count: marks[i + 1].start - start, firstIndex: range.firstIndex + firstIndex, indices: marks[i + 1].firstIndex - firstIndex } }))];
        q.feet = q.pieces;
        q.half = 12;
        layer(o.building || '').cuts.ranges.push(...q.pieces.map(p => p.range));
      }
    }
    // A phone shows a crowd with fewer people in it.
    for (const person of [...(s.people || []), ...(life.density < 1 ? [] : s.others || [])]) {
      const at = person.positions?.[life.survey.year];
      const o = at ? { ...person, at } : person;
      const [x, z] = o.at, y = level(o), face = o.face === undefined ? Math.atan2(lensZ - z, lensX - x) : turned(o.face), c = Math.cos(face), d = Math.sin(face);
      // Most people look at the camera. Otherwise `look` gives the compass heading of the face.
      const aim = o.look === undefined ? Math.atan2(lensZ - z, lensX - x) : turned(o.look), look = Math.max(-1.25, Math.min(1.25, Math.atan2(Math.sin(aim - face), Math.cos(aim - face))));
      const tall = o.tall || 5.6, k = tall / (4.94 + .77 * (tall < 3.9 ? 1.24 : tall < 4.9 ? 1.1 : 1)), touching = (o.hands || []).some(Array.isArray);
      const hands = (o.hands || ['down', 'down']).map(q => Array.isArray(q) ? [((q[0] - x) * c + (q[1] - z) * d) / k, (life.h(q[0], q[1]) + q[2] - y) / k, ((q[1] - z) * c - (q[0] - x) * d) / k] : q);
      const fixed = touching || o.seated || typeof o.on === 'string', rig = aboard(o);
      const p = act(o, m => sitter(m, touching && !o.strolls ? { ...o, holds: true } : o, hands, look), { kind: 'person', person: true, yaw: face, fixed, stay: fixed || o.stay, long: /skirt/.test(o.legs) || /overcoat/.test(o.coat), stroll: !!o.strolls, walks: o.walks });
      if (rig) board(p, rig);
    }
    const party = (players.groups.get(s.view) || []).filter(p => p.stroll);
    if (party.length) {
      const mean = k => party.reduce((n, p) => n + p.mark[k], 0) / party.length, stroll = new Stroll(s.stroll, [mean('x'), mean('z')]), { x, z, dx, dz } = stroll.at(0);
      for (const p of party) Object.assign(p, { stroll, beside: [(p.mark.x - x) * dx + (p.mark.z - z) * dz, (p.mark.z - z) * dx - (p.mark.x - x) * dz] });
    }
    rooms.set(s.view, { solid, room: s.floors });
    layers.forEach(({ m, acting, still, moving, cuts, parts, limb, ease, easeNormal }, on) => {
      const perch = on ? life.survey.buildings.findIndex(b => b.id === on) : -1, wagons = on || !rigs.length ? [] : rigs;
      const show = (mesh, hits) => { mesh.receiveShadow = true; mesh.userData = { view, far: reachOf(view), perch, get hits() { return hits(); } }; group.add(mesh); return mesh; };
      if (m.n || wagons.length) {
        const mesh = show(new THREE.Mesh(m.geometry(), life.plain), () => [...still, ...wagons.filter(q => !q.flying && !q.claimed).map(q => yoked(life, q))]);
        cuts.on(mesh);
        mesh.castShadow = true;
      }
      if (!acting.n) return;
      const g = acting.geometry();
      g.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 3));
      g.setAttribute('ease', new THREE.Float32BufferAttribute(ease, 3));
      g.setAttribute('easeNormal', new THREE.BufferAttribute(new Int8Array(easeNormal), 4, true));
      const mesh = show(new THREE.Mesh(g, life.acting), () => moving.filter(p => !p.flying).map(around));
      parts.on(mesh);
      // Each is drawn round the middle of the town and then moved to where they are. `reach` is as far as that goes.
      g.computeBoundingSphere();
      Object.assign(mesh.userData, { players: moving, reach: g.boundingSphere.center.length() + g.boundingSphere.radius + 1 });
      life.parties.push(mesh);
      life.casts(mesh, life.darkPlayers);
    });
  }
  players.ready(rooms);
  life.staged = group;
  life.add(group);
}

function append(m, from) {
  const base = m.n;
  for (let i = 0; i < from.n; i++) m.v(...from.pos.subarray(i * 3, i * 3 + 3), ...[0, 1, 2].map(k => from.nor[i * 4 + k] / 127), from.uv[i * 2], from.uv[i * 2 + 1], from.meta[i * 2], [0, 1, 2].map(k => from.col[i * 4 + k] / 255), from.col[i * 4 + 3] / 255);
  for (let i = 0; i < from.m; i += 3) m.t(from.idx[i] + base, from.idx[i + 1] + base, from.idx[i + 2] + base);
  m.fill();
}
