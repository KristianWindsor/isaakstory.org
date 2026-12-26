// Everything on the surveys that is not a building: railway, platforms, wagon ramps, stacks of lumber,
// fences, hydrants, wells, the water tower, reservoir and tanks. Board walks are reconstruction.
import { LAYER as L, rgb, shade, clamp, lerp, centroid, bounds, clockwise, seeded, Frame, gridAngle, walls, area } from './kit.js';

const RAW = [1, 0.97, 0.92], TIE = [0.5, 0.42, 0.35], RUST = [0.42, 0.3, 0.24], STEEL = [0.62, 0.62, 0.64], GAUGE = 4.708;
const POSTS = [0.8, 0.77, 0.7];

export function works(m, survey, ground, site, looks = {}) {
  const rnd = seeded('works' + survey.year);
  for (const t of survey.tracks) track(m, t.line, ground, rnd);
  for (const f of survey.features) (make[f.type] || (() => {}))(m, f, ground, rnd, survey);
  walks(m, survey, ground, site, looks);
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

const level = (poly, ground) => Math.max(...poly.map(([x, z]) => ground(x, z)));
const make = {
  platform(m, f, ground) { const y = level(f.poly, ground); m.prism(f.poly, y - 2, y + f.height, L.weathered, shade(RAW, 0.8), { topLayer: L.plank, topColor: [0.95, 0.92, 0.88], ao0: 0.5 }); },
  ramp(m, f, ground) {
    const p = clockwise(f.poly), y = level(p, ground), top = y + f.height, [c, d] = centroid(p), low = p.map(([x, z]) => (f.low === 's' ? z > d : z < d)), h = low.map((v) => (v ? y + 0.15 : top));
    m.face(p.map(([x, z], i) => [x, h[i], z]).reverse(), p.map(([x, z]) => [x - c, z - d]).reverse(), L.plank, [0.92, 0.88, 0.82]);
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ha = h[i], hb = h[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.face([[b[0], y - 1, b[1]], [a[0], y - 1, a[1]], [a[0], ha, a[1]], [b[0], hb, b[1]]], [[l, 0], [0, 0], [0, ha - y + 1], [l, hb - y + 1]], L.weathered, shade(RAW, 0.75), 0.7); if (low[i] !== low[(i + 1) % p.length]) m.beam([a[0], ha + 1.2, a[1]], [b[0], hb + 1.2, b[1]], 0.35, L.weathered, shade(RAW, 0.7)); }
  },
  pile(m, f, ground, rnd) {
    const y = level(f.poly, ground), what = f.what || 'lumber';
    if (/manure|straw|hay/i.test(what)) { const p = clockwise(f.poly), [cx, cz] = centroid(p), top = p.map(([x, z]) => [lerp(x, cx, 0.42), lerp(z, cz, 0.42)]); p.forEach((a, i) => { const b = p[(i + 1) % p.length], c = top[(i + 1) % p.length], d = top[i]; m.face([[b[0], y - 0.6, b[1]], [a[0], y - 0.6, a[1]], [d[0], y + f.height, d[1]], [c[0], y + f.height, c[1]]], [[0, 0], [9, 0], [7, 6], [2, 6]], L.stucco, [0.42, 0.33, 0.22]); }); m.face(top.map(([x, z]) => [x, y + f.height, z]).reverse(), top.slice().reverse(), L.stucco, [0.45, 0.36, 0.24]); return; }
    // separate stacks inside the outline, with gaps to walk between
    const fr = new Frame(gridAngle(f.poly), ...f.poly[0]), r = bounds(fr.poly(f.poly)), w = r[2] - r[0], d = r[3] - r[1], posts = /post|timber/i.test(what), cu = posts ? 9 : 17, cv = posts ? 8 : 7, nu = Math.max(1, Math.round(w / cu)), nv = Math.max(1, Math.round(d / cv));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      if (nu * nv > 3 && rnd() < 0.1) continue;
      const u0 = r[0] + (w * i) / nu + 0.7, u1 = r[0] + (w * (i + 1)) / nu - 0.7, v0 = r[1] + (d * j) / nv + 0.6, v1 = r[1] + (d * (j + 1)) / nv - 0.6, h = clamp(f.height * rnd.range(0.55, 1.05), 1.2, 16), tint = shade([1, 0.95, 0.85], rnd.range(0.82, 1.1)), poly = fr.rect([u0, v0, u1, v1]);
      if (posts) m.prism(poly, y - 0.4, y + h, L.batten, shade([0.72, 0.62, 0.5], rnd.range(0.85, 1.1)), { ao0: 0.5 }); else m.prism(poly, y - 0.4, y + h, L.stack, tint, { topLayer: L.plank, topColor: tint, ao0: 0.55 });
    }
  },
  fence(m, f, ground) {
    const pens = f.height < 6;
    for (let i = 0; i + 1 < f.line.length; i++) {
      const a = f.line[i], b = f.line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 9));
      for (let k = 0; k < n; k++) {
        const p = [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], q = [lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n)], y0 = ground(...p), y1 = ground(...q);
        m.beam([p[0], y0 - 0.5, p[1]], [p[0], y0 + f.height + 0.2, p[1]], 0.42, L.weathered, shade(RAW, 0.6));
        if (pens) for (const h of [1, 2.2, 3.4, 4.6]) m.beam([p[0], y0 + h, p[1]], [q[0], y1 + h, q[1]], 0.14, L.weathered, shade(RAW, 0.8), 0.5);
        else { const s = l / n, P = (h, r, e) => { const c = r ? q : p, y = r ? y1 : y0, nx = -(b[1] - a[1]) / l * e, nz = (b[0] - a[0]) / l * e; return [c[0] + nx, y + h, c[1] + nz]; }; m.face([P(0, 0, 0.12), P(0, 1, 0.12), P(f.height, 1, 0.12), P(f.height, 0, 0.12)].reverse(), [[0, 0], [s, 0], [s, f.height], [0, f.height]].reverse(), L.batten, shade([0.66, 0.6, 0.52], 1), 0.9); m.face([P(0, 0, -0.12), P(0, 1, -0.12), P(f.height, 1, -0.12), P(f.height, 0, -0.12)], [[0, 0], [s, 0], [s, f.height], [0, f.height]], L.batten, shade([0.66, 0.6, 0.52], 1), 0.9); m.beam([p[0], y0 + f.height, p[1]], [q[0], y1 + f.height, q[1]], 0.36, L.weathered, shade(RAW, 0.72), 0.16); }
      }
      const y = ground(...b); m.beam([b[0], y - 0.5, b[1]], [b[0], y + f.height + 0.2, b[1]], 0.42, L.weathered, shade(RAW, 0.6));
    }
  },
  hydrant(m, f, ground) { const [x, z] = f.at, y = ground(x, z), c = rgb(0x8e2f22); m.cylinder(x, z, y - 0.2, y + 0.25, 0.62, 0.62, 10, L.paint, c); m.cylinder(x, z, y + 0.25, y + 2.3, 0.36, 0.33, 10, L.paint, c); m.cylinder(x, z, y + 2.3, y + 2.75, 0.44, 0.16, 10, L.paint, c); for (const s of [-1, 1]) m.beam([x + s * 0.3, y + 1.7, z], [x + s * 0.72, y + 1.7, z], 0.32, L.paint, shade(c, 0.8)); },
  well(m, f, ground) { const [x, z] = f.at, y = ground(x, z); m.prism([[x - 2.4, z - 2.4], [x + 2.4, z - 2.4], [x + 2.4, z + 2.4], [x - 2.4, z + 2.4]], y - 0.5, y + 0.7, L.plank, [0.9, 0.86, 0.8]); m.cylinder(x, z, y + 0.7, y + 3.6, 0.32, 0.28, 8, L.paint, rgb(0x4b5a4e)); m.beam([x, y + 3.3, z], [x + 1.9, y + 4.6, z + 0.2], 0.16, L.paint, rgb(0x4b5a4e)); m.beam([x, y + 2.6, z], [x - 0.9, y + 2.3, z], 0.2, L.paint, rgb(0x4b5a4e)); },
  turntable(m, f, ground) { const [x, z] = f.at, y = ground(x, z), r = f.across / 2; m.cylinder(x, z, y - 0.6, y + 0.42, r + 0.7, r + 0.5, 40, L.weathered, shade(RAW, 0.62), { cap: false }); const d = [0.2698, 0.9629], P = (s, e, h) => [x + d[0] * s - d[1] * e, h, z + d[1] * s + d[0] * e]; const c = []; for (let i = 39; i >= 0; i--) { const a = (i / 40) * Math.PI * 2; c.push([x + Math.cos(a) * r, y + 0.06, z + Math.sin(a) * r]); } m.face(c, c.map((p) => [p[0], p[2]]), L.stucco, [0.36, 0.3, 0.25]); for (const e of [-3.2, 3.2]) m.beam(P(-r + 0.6, e, y + 0.4), P(r - 0.6, e, y + 0.4), 1, L.weathered, shade(RAW, 0.7), 0.7); for (let s = -r + 1; s < r; s += 1.7) m.beam(P(s, -4.6, y + 0.82), P(s, 4.6, y + 0.82), 0.7, L.weathered, shade(TIE, 1.1), 0.3); for (const e of [-GAUGE / 2, GAUGE / 2]) m.beam(P(-r + 0.5, e, y + 1.15), P(r - 0.5, e, y + 1.15), 0.24, L.tin, STEEL, 0.4); for (const s of [-1, 1]) { m.beam(P(s * (r - 1), 2.6, y + 1.3), P(s * (r + 6), 2.6, y + 2.6), 0.4, L.weathered, RAW); } },
  watertower(m, f, ground, rnd, survey) { tower(m, f, ground, survey.year); },
  windmill(m, f, ground) { mill(m, f.at[0], f.at[1], ground(...f.at), f.height || 40, 5); },
  reservoir(m, f, ground) { const [x, z] = f.at, y = ground(x, z), r = f.across / 2; m.cylinder(x, z, y - 1, y + 2.2, r, r, 40, L.concrete, [1, 0.99, 0.96], { cap: false, ao0: 0.6 }); m.cylinder(x, z, y + 2.2, y + 2.7, r + 0.5, r + 0.5, 40, L.concrete, [1, 1, 0.98], { cap: false }); m.cylinder(x, z, y + 2.7, y + 6.4, r + 0.5, 0.6, 40, L.composition, [1.0, 0.97, 0.92]); m.cylinder(x, z, y + 6.3, y + 7.6, 0.9, 0.9, 10, L.tin, [0.8, 0.8, 0.78]); },
  tank(m, f, ground) { const [x, z] = f.at, y = ground(x, z), r = f.across / 2, h = f.height || r * 2.4, c = rgb(0xa9adab); m.cylinder(x, z, y - 0.4, y + 0.6, r + 0.4, r + 0.4, 20, L.concrete, [0.9, 0.9, 0.88]); m.cylinder(x, z, y + 0.6, y + 0.6 + h, r, r, 24, L.tin, c, { ao0: 0.8 }); m.cylinder(x, z, y + 0.6 + h, y + 0.9 + h + r * 0.25, r + 0.1, 0.3, 24, L.tin, shade(c, 0.95)); for (let i = 1; i < 3; i++) m.cylinder(x, z, y + 0.6 + (h * i) / 3 - 0.08, y + 0.6 + (h * i) / 3 + 0.08, r + 0.05, r + 0.05, 24, L.paint, shade(c, 0.8), { cap: false }); },
};

/** Water tower: timber trestle, round wooden tank and, on the surveys that note one, a wind pump. */
function tower(m, f, ground, year) {
  const [x, z] = f.at, y = ground(x, z), h = f.tower, [across, tall] = f.tank, r = across / 2, wood = shade(RAW, 0.62), foot = r + 6.5, headR = r * 0.78, deck = y + h;
  const legs = 8, at = (i, t) => { const a = ((i + 0.5) / legs) * Math.PI * 2, q = lerp(foot, headR, t); return [x + Math.cos(a) * q, y + h * t - 1.4, z + Math.sin(a) * q]; };
  for (let i = 0; i < legs; i++) {
    m.beam(at(i, 0), at(i, 1), 0.95, L.weathered, wood); const [cx, , cz] = at(i, 0); m.prism([[cx - 1.4, cz - 1.4], [cx + 1.4, cz - 1.4], [cx + 1.4, cz + 1.4], [cx - 1.4, cz + 1.4]], y - 1, y + 0.8, L.stone, [0.9, 0.88, 0.85]);
    for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4; m.beam(at(i, t1), at((i + 1) % legs, t1), 0.55, L.weathered, wood); m.beam(at(i, t0 + 0.01), at((i + 1) % legs, t1), 0.18, L.paint, [0.25, 0.22, 0.2]); m.beam(at((i + 1) % legs, t0 + 0.01), at(i, t1), 0.18, L.paint, [0.25, 0.22, 0.2]); }
  }
  for (let i = -3; i <= 3; i++) m.beam([x - r - 1.4, deck - 0.8, z + i * (r / 3.2)], [x + r + 1.4, deck - 0.8, z + i * (r / 3.2)], 0.7, L.weathered, wood, 1.1);
  m.cylinder(x, z, deck - 0.2, deck + 0.25, r + 1.9, r + 1.9, 24, L.plank, [0.85, 0.8, 0.74]);
  m.cylinder(x, z, deck + 0.25, deck + 0.25 + tall, r, r * 0.96, 28, L.batten, shade([0.62, 0.42, 0.32], 1.1), { ao0: 0.85 }); for (let i = 0; i < 7; i++) { const hy = deck + 1.4 + Math.pow(i / 7, 1.25) * tall; m.cylinder(x, z, hy, hy + 0.2, r + 0.09, r + 0.07, 28, L.paint, [0.22, 0.2, 0.19], { cap: false }); }
  const top = deck + 0.25 + tall; m.cylinder(x, z, top, top + r * 0.62, r + 0.9, 0.4, 28, L.shingle, rgb(0x83715f)); m.cylinder(x, z, y, deck, 0.55, 0.55, 10, L.tin, [0.5, 0.48, 0.45], { cap: false });
  const a = 0.4, lx = x + Math.cos(a) * (r + 0.4), lz = z + Math.sin(a) * (r + 0.4); for (const e of [-0.6, 0.6]) m.beam([lx + e, y, lz], [lx + e, top, lz], 0.16, L.paint, wood); for (let q = 1; q < h + tall; q += 1.5) m.beam([lx - 0.6, y + q, lz], [lx + 0.6, y + q, lz], 0.12, L.paint, wood);
  if (f.windmill) { const wx = x - foot - 9, wz = z + 6; mill(m, wx, wz, y, 46, 7); m.prism([[wx + 5, wz - 6], [wx + 15, wz - 6], [wx + 15, wz + 4], [wx + 5, wz + 4]], y - 0.5, y + 8, L.batten, rgb(0x8b5a45)); }
}
/** Steel wheel on a braced tower. */
function mill(m, x, z, y, h, r) {
  const c = shade(RAW, 0.7), foot = h * 0.13, at = (i, t) => { const a = Math.PI / 4 + (i * Math.PI) / 2, q = lerp(foot, 0.5, t); return [x + Math.cos(a) * q, y + h * t - 0.3, z + Math.sin(a) * q]; };
  for (let i = 0; i < 4; i++) { m.beam(at(i, 0), at(i, 1), 0.36, L.weathered, c); for (let k = 0; k < 4; k++) { m.beam(at(i, (k + 1) / 4 - 0.02), at((i + 1) % 4, (k + 1) / 4 - 0.02), 0.2, L.weathered, c); m.beam(at(i, k / 4), at((i + 1) % 4, (k + 1) / 4 - 0.02), 0.12, L.weathered, c); } }
  const hy = y + h + 0.6, w = [0.85, 0.53], n = [-w[1], w[0]], P = (a, q, o) => [x + n[0] * Math.cos(a) * q + w[0] * o, hy + Math.sin(a) * q, z + n[1] * Math.cos(a) * q + w[1] * o], blade = [0.72, 0.7, 0.66], count = 18;
  for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2, b = a + (0.72 * Math.PI * 2) / count, pts = [P(a, r * 0.34, 1.7), P(b, r * 0.34, 2), P(b, r, 2.1), P(a, r, 1.6)], uv = [[0, 0], [1, 0], [2, 4], [0, 4]]; m.face(pts, uv, L.paint, blade); m.face(pts.slice().reverse(), uv, L.paint, shade(blade, 0.8)); }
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
