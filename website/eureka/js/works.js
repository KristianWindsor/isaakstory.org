// Everything on the surveys that is not a building: railway, platforms, wagon ramps, stacks of lumber,
// fences, hydrants, wells, the water tower, reservoir and tanks. Board walks are reconstruction.
import { LAYER as L, Cuts, rgb, shade, clamp, lerp, centroid, bounds, clockwise, seeded, Frame, gridAngle, walls, area } from './kit.js';
import { gable } from './carpentry.js';
import { bulk, drum, post } from './things.js';

const RAW = [1, 0.97, 0.92], TIE = [0.5, 0.42, 0.35], RUST = [0.42, 0.3, 0.24], STEEL = [0.62, 0.62, 0.64], GAUGE = 4.708;
const POSTS = [0.8, 0.77, 0.7];

/** Draw them all. Returns what a ride can knock loose. Tracks, platforms, ramps and walks are part of the ground. */
export function works(m, survey, ground, site, looks = {}) {
  const rnd = seeded('works' + survey.year), cuts = new Cuts(m);
  // The line past the survey's edges has ties of its own, alike in every year it stood.
  for (const t of survey.tracks) { track(m, t.line, ground, t.outer ? seeded('rail ' + t.name + (t.stub ? ' stub' : '')) : rnd); if (t.end) bumper(m, t.line, ground); }
  for (const f of survey.features) { cuts.skip(); make[f.type]?.(m, f, ground, rnd, cuts); }
  walks(m, survey, ground, site, looks);
  return cuts;
}
/** A block on a plan rectangle of a frame. `y` is the level it stands on, which can be above the ground under it. */
function block(frame, [x0, z0, x1, z1], y, ground, tall, mass) {
  const [x, z] = frame.from((x0 + x1) / 2, (z0 + z1) / 2), long = x1 - x0, wide = z1 - z0, [a, b] = frame.from(x1, (z0 + z1) / 2), l = Math.hypot(a - x, b - z);
  return { x, z, lift: y - ground(x, z), dx: (a - x) / l, dz: (b - z) / l, half: long / 2, width: wide / 2, tall, mass: mass ?? bulk(long, tall, wide), boxes: [[0, tall / 2, 0, long, tall, wide]], floor: [frame.rect([x0, z0, x1, z1])] };
}

/** Points every `gap` feet along a line, with the direction of travel. */
export function along(line, gap, fn) {
  let left = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
    let s = left; for (; s < l; s += gap) fn(ax + dx * s, az + dz * s, dx, dz); left = s - l;
  }
}

function track(m, line, ground, rnd) {
  along(line, 2.1, (x, z, dx, dz) => {
    const y = ground(x, z) + 0.32, half = 4 + rnd() * 0.25, w = 0.36, c = shade(TIE, 0.75 + rnd() * 0.5), P = (a, b, h) => [x - dz * a + dx * b, h, z + dx * a + dz * b];
    m.face([P(half, w, y), P(half, -w, y), P(-half, -w, y), P(-half, w, y)], [[0, 0], [0.7, 0], [0.7, 8], [0, 8]], L.weathered, c);
    m.face([P(-half, w, y - 0.35), P(half, w, y - 0.35), P(half, w, y), P(-half, w, y)], [[0, 0], [8, 0], [8, 0.4], [0, 0.4]], L.paint, shade(c, 0.6)); m.face([P(half, -w, y - 0.35), P(-half, -w, y - 0.35), P(-half, -w, y), P(half, -w, y)], [[0, 0], [8, 0], [8, 0.4], [0, 0.4]], L.paint, shade(c, 0.6));
  });
  for (const side of [-GAUGE / 2, GAUGE / 2]) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, n = Math.max(1, Math.ceil(l / 60));
    for (let k = 0; k < n; k++) { const p = [lerp(ax, bx, k / n), lerp(az, bz, k / n)], q = [lerp(ax, bx, (k + 1) / n), lerp(az, bz, (k + 1) / n)]; m.beam([p[0] - dz * side, ground(...p) + 0.52, p[1] + dx * side], [q[0] - dz * side, ground(...q) + 0.52, q[1] + dx * side], 0.24, L.paint, RUST, 0.4); m.beam([p[0] - dz * side, ground(...p) + 0.73, p[1] + dx * side], [q[0] - dz * side, ground(...q) + 0.73, q[1] + dx * side], 0.19, L.tin, STEEL, 0.03); }
  }
}

/** A timber bumping post where the model ends the track before 1902, braced against the prairie beyond. */
function bumper(m, line, ground) {
  const [bx, bz] = line[line.length - 1], [ax, az] = line[line.length - 2], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, y = ground(bx, bz) + 0.32;
  const at = (a, b, h) => [bx - dz * a + dx * b, y + h, bz + dx * a + dz * b];
  for (const a of [-GAUGE / 2, GAUGE / 2]) { m.beam(at(a, 0.6, -0.4), at(a, 0.6, 3.6), 0.85, L.weathered, shade(TIE, 0.9)); m.beam(at(a, 0.9, 3.2), at(a, 6.5, -0.2), 0.5, L.weathered, shade(TIE, 0.8)); }
  m.beam(at(-4.2, 0, 3.05), at(4.2, 0, 3.05), 0.95, L.weathered, shade(TIE, 1.05), 1.1);
}

const level = (poly, ground) => Math.max(...poly.map(([x, z]) => ground(x, z)));
/** The low stack in front of the lumber-yard camera has separate rails
 *  and courses of boards. Keep each stack together when struck. */
function stackedBoards(m, f, ground, cuts) {
  const frame = new Frame(gridAngle(f.poly), ...f.poly[0]), [a, b, c, d] = bounds(frame.poly(f.poly));
  const y = level(f.poly, ground), rnd = seeded('planks-' + f.poly[0]);
  const plank = (rect, base, high) => m.prism(frame.rect(rect), y + base, y + high, L.plank,
    shade([1, .9, .73], rnd.range(.65, 1.08)), { bottom: true });
  const layers = Math.ceil(f.height / .42), step = f.height / layers;
  for (let i = 0; i < layers; i++) {
    const bottom = i * step, top = bottom + step;
    for (const u of [a + .5, c - 1.1]) plank([u, b, u + .6, d], bottom, bottom + step * .43);
    const count = f.slats ? 6 : Math.max(2, Math.round((d - b) / 1.05));
    for (let k = 0; k < count; k++) {
      const width = f.slats ? .62 : (d - b) / count - .03, v = b + (d - b - width) * k / (count - 1);
      plank([a + rnd.range(-.3, .25), v, c + rnd.range(-.3, .25), v + width], bottom + step * .43, top);
    }
  }
  cuts.take(block(frame, [a, b, c, d], y, ground, f.height));
}

/** The nearby roof at the right edge of the yard print. Leave the
 *  lumber beneath it as separate stacks, just as in the open yard. */
function lumberCover(m, [west, north, east, south], ground, cuts) {
  const f = new Frame(), rect = [west, north, east, south], y = level(f.rect(rect), ground);
  const wood = rgb(0x86674e), eaves = 9, span = east - west, depth = south - north;
  const peak = gable(m, f, rect, y + eaves, 'u', .62, {
    roof: L.shingle, roofColor: rgb(0x998a75), edge: wood, soffit: shade(wood, .52),
  }, { over: 1.2, rake: 1.4, ends: [false, false] });
  const cover = block(f, rect, y, ground, peak - y);
  cover.boxes = [[0, eaves + 1.4, 0, span, 3, depth]];
  const yard = walls(f.rect(rect)).find(w => w.n[1] > .9);
  yard.quad(m, 0, span, y, y + eaves, .1 - depth, L.batten, shade(RAW, .42));
  for (const z of [north, south]) {
    m.beam([west, y + eaves, z], [east, y + eaves, z], .52, L.weathered, RAW);
    for (const x of [west, (west + east) / 2, east]) {
      m.beam([x, ground(x, z) - .3, z], [x, y + eaves, z], .48, L.weathered, RAW);
      cover.boxes.push([x - cover.x, eaves / 2, z - cover.z, .5, eaves, .5]);
    }
  }
  cuts.take(cover);
}

const make = {
  platform(m, f, ground) { const y = level(f.poly, ground); m.prism(f.poly, y - 2, y + f.height, L.weathered, shade(RAW, 0.8), { topLayer: L.plank, topColor: [0.95, 0.92, 0.88], ao0: 0.5 }); },
  ramp(m, f, ground) {
    const p = clockwise(f.poly), y = level(p, ground), top = y + f.height, [c, d] = centroid(p), low = p.map(([x, z]) => (f.low === 's' ? z > d : z < d)), h = low.map((v) => (v ? y + 0.15 : top));
    m.face(p.map(([x, z], i) => [x, h[i], z]).reverse(), p.map(([x, z]) => [x - c, z - d]).reverse(), L.plank, [0.92, 0.88, 0.82]);
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ha = h[i], hb = h[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.face([[b[0], y - 1, b[1]], [a[0], y - 1, a[1]], [a[0], ha, a[1]], [b[0], hb, b[1]]], [[l, 0], [0, 0], [0, ha - y + 1], [l, hb - y + 1]], L.weathered, shade(RAW, 0.75), 0.7); if (low[i] !== low[(i + 1) % p.length]) m.beam([a[0], ha + 1.2, a[1]], [b[0], hb + 1.2, b[1]], 0.35, L.weathered, shade(RAW, 0.7)); }
  },
  pile(m, f, ground, rnd, cuts) {
    if (f.boards) return stackedBoards(m, f, ground, cuts);
    if (f.cover) lumberCover(m, f.cover, ground, cuts);
    if (f.stacks) {
      const frame = new Frame();
      for (const [a, b, c, d, height] of f.stacks) {
        const rect = [a, b, c, d], poly = frame.rect(rect), y = level(poly, ground);
        const tint = shade(RAW, c < 945 ? .84 : .72);
        m.prism(poly, y - .5, y + height, L.stack, tint, { topLayer: L.plank, ao0: .5 });
        cuts.take(block(frame, rect, y, ground, height));
      }
      return;
    }
    const y = level(f.poly, ground), what = f.what || 'lumber';
    if (/manure|straw|hay/i.test(what)) { const p = clockwise(f.poly), [cx, cz] = centroid(p), top = p.map(([x, z]) => [lerp(x, cx, 0.42), lerp(z, cz, 0.42)]); p.forEach((a, i) => { const b = p[(i + 1) % p.length], c = top[(i + 1) % p.length], d = top[i]; m.face([[b[0], y - 0.6, b[1]], [a[0], y - 0.6, a[1]], [d[0], y + f.height, d[1]], [c[0], y + f.height, c[1]]], [[0, 0], [9, 0], [7, 6], [2, 6]], L.stucco, [0.42, 0.33, 0.22]); }); m.face(top.map(([x, z]) => [x, y + f.height, z]).reverse(), top.slice().reverse(), L.stucco, [0.45, 0.36, 0.24]); const fr = new Frame(gridAngle(f.poly), ...f.poly[0]); cuts.take(block(fr, bounds(fr.poly(f.poly)), y, ground, f.height, .3)); return; }
    // separate stacks inside the outline, with gaps to walk between
    const fr = new Frame(gridAngle(f.poly), ...f.poly[0]), r = bounds(fr.poly(f.poly)), w = r[2] - r[0], d = r[3] - r[1], posts = /post|timber/i.test(what), cu = posts ? 9 : 17, cv = posts ? 8 : 7, nu = Math.max(1, Math.round(w / cu)), nv = Math.max(1, Math.round(d / cv));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      if (nu * nv > 3 && rnd() < 0.1) continue;
      const u0 = r[0] + (w * i) / nu + 0.7, u1 = r[0] + (w * (i + 1)) / nu - 0.7, v0 = r[1] + (d * j) / nv + 0.6, v1 = r[1] + (d * (j + 1)) / nv - 0.6, h = clamp(f.height * rnd.range(0.55, 1.05), 1.2, 16), tint = shade([1, 0.95, 0.85], rnd.range(0.82, 1.1)), poly = fr.rect([u0, v0, u1, v1]);
      if (posts) m.prism(poly, y - 0.4, y + h, L.batten, shade([0.72, 0.62, 0.5], rnd.range(0.85, 1.1)), { ao0: 0.5 }); else m.prism(poly, y - 0.4, y + h, L.stack, tint, { topLayer: L.plank, topColor: tint, ao0: 0.55 });
      cuts.take(block(fr, [u0, v0, u1, v1], y, ground, h));
    }
  },
  /** Each panel comes loose by itself, with the post at its start. The last one takes the end post along. */
  fence(m, f, ground, rnd, cuts) {
    const pens = f.height < 6;
    for (let i = 0; i + 1 < f.line.length; i++) {
      const a = f.line[i], b = f.line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = f.rail ? 1 : Math.max(1, Math.round(l / 9)), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
      for (let k = 0; k < n; k++) {
        const p = [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], q = [lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n)], y0 = ground(...p), y1 = ground(...q);
        m.beam([p[0], y0 - 0.5, p[1]], [p[0], y0 + f.height + 0.2, p[1]], 0.42, f.pickets ? L.paint : L.weathered, f.pickets ? [0.93, 0.92, 0.88] : shade(RAW, 0.6));
        if (f.rail) {
          const h = f.height;
          m.beam([p[0] - dx, y0 + h, p[1] - dz], [q[0] + dx, y1 + h, q[1] + dz], .26, L.weathered, RAW, .43);
        } else if (f.pickets) { // white pickets on two rails, as in a photograph
          const white = [0.93, 0.92, 0.88], count = Math.round(l / n / 0.42);
          for (const h of [0.6, f.height - 0.6]) m.beam([p[0], y0 + h, p[1]], [q[0], y1 + h, q[1]], 0.12, L.paint, white, 0.5);
          for (let j = 0; j < count; j++) { const u = (j + .5) / count, x = lerp(p[0], q[0], u), z = lerp(p[1], q[1], u), y = lerp(y0, y1, u); m.beam([x, y + 0.1, z], [x, y + f.height, z], 0.22, L.paint, white, 0.2); }
        } else if (pens) for (const h of [1, 2.2, 3.4, 4.6]) m.beam([p[0], y0 + h, p[1]], [q[0], y1 + h, q[1]], 0.14, L.weathered, shade(RAW, 0.8), 0.5);
        else { const s = l / n, P = (h, r, e) => { const c = r ? q : p, y = r ? y1 : y0, nx = -(b[1] - a[1]) / l * e, nz = (b[0] - a[0]) / l * e; return [c[0] + nx, y + h, c[1] + nz]; }; m.face([P(0, 0, 0.12), P(0, 1, 0.12), P(f.height, 1, 0.12), P(f.height, 0, 0.12)].reverse(), [[0, 0], [s, 0], [s, f.height], [0, f.height]].reverse(), L.batten, shade([0.66, 0.6, 0.52], 1), 0.9); m.face([P(0, 0, -0.12), P(0, 1, -0.12), P(f.height, 1, -0.12), P(f.height, 0, -0.12)], [[0, 0], [s, 0], [s, f.height], [0, f.height]], L.batten, shade([0.66, 0.6, 0.52], 1), 0.9); m.beam([p[0], y0 + f.height, p[1]], [q[0], y1 + f.height, q[1]], 0.36, L.weathered, shade(RAW, 0.72), 0.16); }
        if (k === n - 1) { const y = ground(...b); m.beam([b[0], y - 0.5, b[1]], [b[0], y + f.height + 0.2, b[1]], 0.42, f.pickets ? L.paint : L.weathered, f.pickets ? [0.93, 0.92, 0.88] : shade(RAW, 0.6)); }
        cuts.take({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, dx, dz, half: l / n / 2, width: .2, tall: f.height, mass: .12, boxes: [[0, f.height / 2, 0, l / n, f.height, .4]] });
      }
    }
  },
  hydrant(m, f, ground, rnd, cuts) { const [x, z] = f.at, y = ground(x, z), c = rgb(0x8e2f22); m.cylinder(x, z, y - 0.2, y + 0.25, 0.62, 0.62, 10, L.paint, c); m.cylinder(x, z, y + 0.25, y + 2.3, 0.36, 0.33, 10, L.paint, c); m.cylinder(x, z, y + 2.3, y + 2.75, 0.44, 0.16, 10, L.paint, c); for (const s of [-1, 1]) m.beam([x + s * 0.3, y + 1.7, z], [x + s * 0.72, y + 1.7, z], 0.32, L.paint, shade(c, 0.8)); cuts.take(post(x, z, .5, 2.75, .06)); },
  well(m, f, ground, rnd, cuts) { const [x, z] = f.at, y = ground(x, z); m.prism([[x - 2.4, z - 2.4], [x + 2.4, z - 2.4], [x + 2.4, z + 2.4], [x - 2.4, z + 2.4]], y - 0.5, y + 0.7, L.plank, [0.9, 0.86, 0.8]); m.cylinder(x, z, y + 0.7, y + 3.6, 0.32, 0.28, 8, L.paint, rgb(0x4b5a4e)); m.beam([x, y + 3.3, z], [x + 1.9, y + 4.6, z + 0.2], 0.16, L.paint, rgb(0x4b5a4e)); m.beam([x, y + 2.6, z], [x - 0.9, y + 2.3, z], 0.2, L.paint, rgb(0x4b5a4e)); cuts.take(post(x, z, 2.4, 4.6, .15, { boxes: [[0, .1, 0, 4.8, 1.2, 4.8], [0, 2.6, 0, .7, 4, .7]] })); },
  turntable(m, f, ground) { const [x, z] = f.at, y = ground(x, z), r = f.across / 2; m.cylinder(x, z, y - 0.6, y + 0.42, r + 0.7, r + 0.5, 40, L.weathered, shade(RAW, 0.62), { cap: false }); const d = [0.2698, 0.9629], P = (s, e, h) => [x + d[0] * s - d[1] * e, h, z + d[1] * s + d[0] * e]; const c = []; for (let i = 39; i >= 0; i--) { const a = (i / 40) * Math.PI * 2; c.push([x + Math.cos(a) * r, y + 0.06, z + Math.sin(a) * r]); } m.face(c, c.map((p) => [p[0], p[2]]), L.stucco, [0.36, 0.3, 0.25]); for (const e of [-3.2, 3.2]) m.beam(P(-r + 0.6, e, y + 0.4), P(r - 0.6, e, y + 0.4), 1, L.weathered, shade(RAW, 0.7), 0.7); for (let s = -r + 1; s < r; s += 1.7) m.beam(P(s, -4.6, y + 0.82), P(s, 4.6, y + 0.82), 0.7, L.weathered, shade(TIE, 1.1), 0.3); for (const e of [-GAUGE / 2, GAUGE / 2]) m.beam(P(-r + 0.5, e, y + 1.15), P(r - 0.5, e, y + 1.15), 0.24, L.tin, STEEL, 0.4); for (const s of [-1, 1]) { m.beam(P(s * (r - 1), 2.6, y + 1.3), P(s * (r + 6), 2.6, y + 2.6), 0.4, L.weathered, RAW); } },
  watertower(m, f, ground, rnd, cuts) {
    tower(m, f, ground);
    const [x, z] = f.at, h = f.tower, [across, tall] = f.tank;
    cuts.take(post(x, z, 19.5, h + tall + 9, 1.4, {
      feet: [{ x, z, half: 19.5, width: 4.6 }, { x, z, half: 4.6, width: 19.5 }], // the trestle is a cross on the ground
      boxes: [[0, h * .1, 0, 38, h * .2, 9], [0, h * .1, 0, 9, h * .2, 38], [0, h * .5, 0, 24, h, 24], [0, h + tall / 2 + 2, 0, across, tall + 4, across]],
    }));
  },
  windmill(m, f, ground, rnd, cuts) {
    const h = f.height || 40, r = (f.wheel || 10.6) / 2;
    mill(m, f.at[0], f.at[1], ground(...f.at), h, r);
    const wheel = f.wheel || 9;
    cuts.take(post(...f.at, 5.7, h + r + .7, .45, { boxes: [[0, h * .15, 0, 9, h * .3, 9], [0, h * .5, 0, 3, h, 3], [0, h + .6, 0, wheel, f.wheel || 10, wheel]] }));
  },
  reservoir(m, f, ground, rnd, cuts) { const [x, z] = f.at, y = ground(x, z), r = f.across / 2; m.cylinder(x, z, y - 1, y + 2.2, r, r, 40, L.concrete, [1, 0.99, 0.96], { cap: false, ao0: 0.6 }); m.cylinder(x, z, y + 2.2, y + 2.7, r + 0.5, r + 0.5, 40, L.concrete, [1, 1, 0.98], { cap: false }); m.cylinder(x, z, y + 2.7, y + 6.4, r + 0.5, 0.6, 40, L.composition, [1.0, 0.97, 0.92]); m.cylinder(x, z, y + 6.3, y + 7.6, 0.9, 0.9, 10, L.tin, [0.8, 0.8, 0.78]); cuts.take(drum(x, z, f.across, 6)); },
  tank(m, f, ground, rnd, cuts) { const [x, z] = f.at, y = ground(x, z), r = f.across / 2, h = f.height || r * 2.4, c = rgb(0xa9adab); m.cylinder(x, z, y - 0.4, y + 0.6, r + 0.4, r + 0.4, 20, L.concrete, [0.9, 0.9, 0.88]); m.cylinder(x, z, y + 0.6, y + 0.6 + h, r, r, 24, L.tin, c, { ao0: 0.8 }); m.cylinder(x, z, y + 0.6 + h, y + 0.9 + h + r * 0.25, r + 0.1, 0.3, 24, L.tin, shade(c, 0.95)); for (let i = 1; i < 3; i++) m.cylinder(x, z, y + 0.6 + (h * i) / 3 - 0.08, y + 0.6 + (h * i) / 3 + 0.08, r + 0.05, r + 0.05, 24, L.paint, shade(c, 0.8), { cap: false }); cuts.take(drum(x, z, f.across, h + .6)); },
};

/**
 * The water tower of the 1890s to 1914. The surveys draw its trestle as a cross. Photographs from the east (1896) and the south
 * (about 1900) give the rest: upright posts in pairs, a slanting pair outside each arm, a boxed pipe and a tank cased in shingles.
 */
function tower(m, f, ground) {
  const [x, z] = f.at, y = ground(x, z), h = f.tower, [across, tall] = f.tank, r = across / 2, wood = shade(RAW, 0.5), dark = shade(RAW, 0.36), side = 3.9, post = 10.4, foot = 19, cap = h - 3.2, tiers = 6;
  const level = (k) => 3.6 + ((cap - 3.6) * k) / tiers, rake = (u) => lerp(foot, 11.2, clamp(u / cap, 0, 1));
  const arms = [[1, 0], [0, 1], [-1, 0], [0, -1]], at = ([c, s], out, across, up) => [x + c * out - s * across, y + up, z + s * out + c * across];
  const block = (p) => m.prism([[p[0] - 1.1, p[2] - 1.1], [p[0] + 1.1, p[2] - 1.1], [p[0] + 1.1, p[2] + 1.1], [p[0] - 1.1, p[2] + 1.1]], ground(p[0], p[2]) - 0.6, ground(p[0], p[2]) + 0.7, L.stone, [0.9, 0.88, 0.85]);
  for (const a of arms) {
    m.beam(at(a, side, side, -1), at(a, side, side, cap), 0.9, L.weathered, wood); block(at(a, side, side, 0));
    for (const e of [-side, side]) {
      m.beam(at(a, post, e, -1), at(a, post, e, cap), 0.9, L.weathered, wood); m.beam(at(a, foot, e, -1), at(a, 11.2, e, cap), 0.8, L.weathered, wood);
      block(at(a, post, e, 0)); block(at(a, foot, e, 0));
      for (let k = 0; k <= tiers; k++) {
        const u = level(k); if (k < tiers) m.beam(at(a, post, e, u), at(a, rake(u), e, u), 0.4, L.weathered, wood);
        if (k < tiers) for (const [p, q] of [[side, post], [post, side]]) m.beam(at(a, p, e, u), at(a, q, e, level(k + 1)), 0.3, L.weathered, wood);
      }
    }
    for (let k = 0; k < tiers; k++) for (const e of [-side, side]) m.beam(at(a, post, e, level(k)), at(a, post, -e, level(k + 1)), 0.26, L.weathered, wood);
  }
  for (const e of [-side, side]) { m.beam([x - 11.6, y + cap + 0.5, z + e], [x + 11.6, y + cap + 0.5, z + e], 0.95, L.weathered, dark, 1); m.beam([x + e, y + cap + 0.5, z - 11.6], [x + e, y + cap + 0.5, z + 11.6], 0.95, L.weathered, dark, 1); }
  const base = y + h - 0.8, top = y + h - 0.4 + tall, shingle = rgb(0x5a4438), ring = (q) => Array.from({ length: 36 }, (_, i) => [x + Math.cos((i / 36) * Math.PI * 2) * q, z + Math.sin((i / 36) * Math.PI * 2) * q]);
  m.prism(ring(r - 0.3), y + cap + 1, base, L.batten, dark, { top: false, bottom: true, ao0: 0.7 });
  m.prism(ring(r + 0.45), base, base + 0.5, L.plank, dark, { bottom: true });
  m.cylinder(x, z, base + 0.4, top, r + 0.1, r - 0.5, 36, L.shingle, shingle, { ao0: 0.85, cap: false });
  if (f.walkway) { // a square walk round the foot of the tank, with short posts, and a small house under the trestle
    const w = r + f.walkway, i = r - 0.3, deck = [[x - w, z - w], [x + w, z - w], [x + w, z + w], [x - w, z + w]], d = base - 1.2;
    for (const [a, b, c, e] of [[-w, -w, w, -i], [-w, i, w, w], [i, -i, w, i], [-w, -i, -i, i]]) m.prism([[x + a, z + b], [x + c, z + b], [x + c, z + e], [x + a, z + e]], d - 0.6, d, L.plank, shade(RAW, 0.62), { bottom: true });
    for (const [c, s] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) m.beam([x + c * (w - .2), d, z + s * (w - .2)], [x + c * (w - .2), d + 2.6, z + s * (w - .2)], 0.28, L.weathered, wood);
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) m.beam([deck[a][0], d + 2.4, deck[a][1]], [deck[b][0], d + 2.4, deck[b][1]], 0.18, L.weathered, wood);
    // The ladder continues down the east face. Brace the overhanging corners
    // of the walk back to the trestle, leaving the rungs clear.
    for (const a of arms) for (const e of [-1, 1]) {
      m.beam(at(a, 11.6, side * e, cap - 3), at(a, w - 1, (w - 1) * e, d - y - .55), .31, L.weathered, wood);
    }
    for (let j = 0; j < 5; j++) {
      const h = base + 1.5 + j * 3.2, radius = r + .16 - .6 * (h - base) / tall;
      m.cylinder(x, z, h, h + .14, radius, radius, 36, L.paint, shade(shingle, .52), { cap: false });
    }
    if (f.valve_house) {
      const [x0, z0, x1, z1, high] = f.valve_house, g = ground((x0 + x1) / 2, (z0 + z1) / 2);
      const frame = new Frame();
      m.prism(frame.rect([x0, z0, x1, z1]), g - .5, g + high, L.batten, shade(RAW, .58), { ao0: .7 });
      m.prism(frame.rect([x0 - .45, z0 - .45, x1 + .45, z1 + .45]), g + high, g + high + .4, L.plank, dark, { bottom: true });
    }
  }
  m.prism(ring(r + 1.1), top - 0.25, top + 0.15, L.plank, dark, { bottom: true });
  m.cylinder(x, z, top + 0.15, top + 9, r + 1.15, 0.25, 36, L.shingle, rgb(0x8d8070));
  m.cylinder(x, z, top + 8.8, top + 25, 0.17, 0.08, 6, L.paint, shade(RAW, 0.8));
  m.prism([[x - 1.4, z - 1.4], [x + 1.4, z - 1.4], [x + 1.4, z + 1.4], [x - 1.4, z + 1.4]], y - 0.5, y + cap, L.batten, shade([0.5, 0.42, 0.36], 0.8));
  // a white gauge board faces the town; the ladder leans beside it
  m.beam([x + r + 0.12, base + 1.2, z - 2.1], [x + r - 0.42, top - 0.4, z - 2.1], 0.9, L.paint, [0.93, 0.92, 0.88], 0.25);
  const rung = (u, e) => [x + lerp(19.3, r + 1.35, u / (h + tall)), y + u, z - side + e];
  for (const e of [-0.75, 0.75]) m.beam(rung(0, e), rung(h + tall + 1, e), 0.32, L.weathered, wood);
  for (let u = 1; u < h + tall; u += 1.25) m.beam(rung(u, -0.75), rung(u, 0.75), 0.14, L.weathered, wood);
  for (let k = 1; k < tiers; k++) m.beam(at([1, 0], rake(level(k)), -side, level(k)), rung(level(k), 0), 0.24, L.weathered, wood);
}
/** Steel wheel on a braced tower that narrows quickly, with a small deck below the wheel, as in the 1896 photograph. */
function mill(m, x, z, y, h, r) {
  const c = shade(RAW, 0.55), form = [[0, 5.5], [0.5, 1.85], [0.66, 1.2], [0.82, 0.65], [1, 0.5]], tiers = [0, 0.16, 0.32, 0.48, 0.64, 0.8, 0.98];
  const wide = (t) => { const i = Math.max(0, form.findIndex(([q]) => q >= t) - 1), [a, p] = form[i], [b, q] = form[i + 1]; return lerp(p, q, (t - a) / (b - a)); };
  const at = (i, t) => { const q = wide(t); return [x + [q, -q, -q, q][i % 4], y + h * t - (t ? 0 : 0.5), z + [q, q, -q, -q][i % 4]]; };
  for (let i = 0; i < 4; i++) for (let k = 0; k + 1 < tiers.length; k++) {
    const [a, b] = [tiers[k], tiers[k + 1]]; m.beam(at(i, a), at(i, b), 0.36, L.weathered, c); m.beam(at(i, b), at(i + 1, b), 0.2, L.weathered, c);
    m.beam(at(i, a), at(i + 1, b), 0.16, L.weathered, c); m.beam(at(i + 1, a), at(i, b), 0.16, L.weathered, c);
  }
  const deck = y + h * 0.66; m.prism([[x - 4.5, z - 1.6], [x + 4.5, z - 1.6], [x + 4.5, z + 1.6], [x - 4.5, z + 1.6]], deck, deck + 0.25, L.plank, shade(RAW, 0.6)); m.prism([[x - 1.6, z - 4.5], [x + 1.6, z - 4.5], [x + 1.6, z + 4.5], [x - 1.6, z + 4.5]], deck + 0.01, deck + 0.26, L.plank, shade(RAW, 0.6));
  const hy = y + h + 0.6, w = [0.85, 0.53], n = [-w[1], w[0]], P = (a, q, o) => [x + n[0] * Math.cos(a) * q + w[0] * o, hy + Math.sin(a) * q, z + n[1] * Math.cos(a) * q + w[1] * o], blade = [0.72, 0.7, 0.66], count = 18;
  for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2, b = a + (0.72 * Math.PI * 2) / count, pts = [P(a, r * 0.34, 1.7), P(b, r * 0.34, 2), P(b, r, 2.1), P(a, r, 1.6)], uv = [[0, 0], [1, 0], [2, 4], [0, 4]]; m.face(pts, uv, L.paint, blade); m.face(pts.slice().reverse(), uv, L.paint, shade(blade, 0.8)); }
  for (let i = 0; i < count; i++) {
    const a = i * 2 * Math.PI / count, b = (i + 1) * 2 * Math.PI / count;
    m.beam(P(a, r * .89, 1.9), P(b, r * .89, 1.9), .08, L.paint, c);
    if (i % 3 === 0) m.beam(P(a, 0, 2), P(a, r * .89, 2), .12, L.paint, c);
  }
  m.beam([x, hy, z], [x + w[0] * 2, hy, z + w[1] * 2], 0.4, L.paint, [0.3, 0.28, 0.26]); m.beam([x, hy, z], [x - w[0] * r * 0.9, hy, z - w[1] * r * 0.9], 0.16, L.paint, [0.4, 0.38, 0.35]);
  const t = [[-r * 0.8, -1.3], [-r * 1.45, -1.9], [-r * 1.45, 1.9], [-r * 0.8, 1.3]].map(([o, e]) => [x + w[0] * o, hy + e, z + w[1] * o]), uv = [[0, 0], [4, 0], [4, 3], [0, 3]]; m.face(t, uv, L.paint, rgb(0x9c4a38)); m.face(t.slice().reverse(), uv, L.paint, rgb(0x9c4a38));
}

/** Plank walks along business fronts, as in the 1892 photograph. That photograph also gives the walk round the store. */
function walks(m, survey, ground, site, looks) {
  const shops = /store|saloon|bank|hotel|office|hall|garage|fire/, o = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  for (const b of survey.buildings) {
    if (!shops.test(b.kind) || !b.faces) continue;
    const measured = looks[b.id]?.walk;
    if (measured?.years.includes(survey.year)) { for (const deck of measured.decks) boards(m, deck, ground); continue; }
    const main = b.parts.filter((p) => !p.porch).reduce((a, p) => (!a || Math.abs(area(p.poly)) > Math.abs(area(a.poly)) ? p : a), null), n = o[b.faces];
    const w = walls(main.poly).filter((q) => q.n[0] * n[0] + q.n[1] * n[1] > 0.8).reduce((a, q) => (!a || (q.p[0] * n[0] + q.p[1] * n[1]) > (a.p[0] * n[0] + a.p[1] * n[1]) + 1 ? q : a), null);
    if (!w || w.len < 6) continue;
    const deep = 9.5, poly = clockwise([w.plan(-1.2, 0.05), w.plan(w.len + 1.2, 0.05), w.plan(w.len + 1.2, deep), w.plan(-1.2, deep)]), y = Math.max(ground(...w.plan(w.len / 2, 1)), ground(...w.plan(w.len / 2, deep)));
    m.prism(poly, y - 1.2, y + 0.55, L.weathered, shade(RAW, 0.6), { topLayer: L.plank, topColor: [0.97, 0.94, 0.89], ao0: 0.6 });
  }
}
/** A deck whose corners each stand their own height above the ground. */
function boards(m, deck, ground) {
  const p = clockwise(deck).map(([x, z, up]) => [x, ground(x, z) + up, z]), b = bounds(deck), long = b[3] - b[1] > b[2] - b[0];
  m.face(p.slice().reverse(), p.map(([x, , z]) => long ? [z, x] : [x, z]).reverse(), L.plank, [0.97, 0.94, 0.89]);
  p.forEach((a, i) => { const c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[2] - a[2]);
    for (const [y0, y1, tone, ao] of [[0, -.17, .85, .9], [-.17, -.75, .5, .5]]) m.face([[c[0], c[1] + y1, c[2]], [a[0], a[1] + y1, a[2]], [a[0], a[1] + y0, a[2]], [c[0], c[1] + y0, c[2]]], [[l, y1], [0, y1], [0, y0], [l, y0]], L.weathered, shade(RAW, tone), ao); });
}
export { POSTS };
