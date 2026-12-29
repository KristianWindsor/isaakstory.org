// What stands in 2026 besides buildings: the water tower, tanks, grain bins, piers, poles, lights, signs and the landmarks by the museum.
// Most are measured from the air. Those whose only record is `street` were placed and shaped by eye from street-level photographs.
// The flag at City Hall and the two “City of Eureka” signs are newer than the photographs, so their places and looks are guesses.
import { Cuts, Frame, Wall, lerp, rgb, shade } from '../kit.js';
import { bulk, drum, post } from '../things.js';
import { SKIN as S } from './looks.js';

const WHITE = [.95, .95, .94], STEEL = [.80, .81, .82], GALV = [.93, .94, .95], POLE = [.62, .64, .65], WOOD = [.45, .39, .33], BARE = [.66, .57, .46], RUST = rgb(0x6b4030), IRON = [.16, .14, .13], DEG = Math.PI / 180, hex = (s) => rgb(parseInt(s.slice(1), 16));

/** A round body from rings of [radius, height]. */
function turned(m, x, z, rings, sides, layer, color, ao = 1) { for (let i = 1; i < rings.length; i++) m.cylinder(x, z, rings[i - 1][1], rings[i][1], Math.max(.02, rings[i - 1][0]), Math.max(.02, rings[i][0]), sides, layer, color, { cap: false, ao0: ao }); }
const circle = (x, z, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r]);

export const make = {
  tank(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), r = f.across / 2, bin = f.name === 'Grain bin', h = f.height, top = (f.top || h + r * .12), color = bin ? GALV : /Oil/.test(f.name) ? [.90, .90, .87] : WHITE;
    m.cylinder(x, z, y - 1, y + .5, r + .6, r + .6, 24, S.concrete, [.93, .92, .9]);
    m.cylinder(x, z, y + .5, y + h, r, r, 28, bin ? S.bin : S.paint, color, { cap: false, ao0: .85 });
    if (bin) { m.cylinder(x, z, y + h - .1, y + top - .9, r + .25, 1.5, 28, S.seam, [.96, .96, .97], { cap: false }); m.cylinder(x, z, y + top - 1, y + top, 1.5, 1.3, 12, S.seam, STEEL); m.beam([x + r + .5, y + .5, z], [x + r + .5, y + h, z], 1.3, S.paint, [.70, .71, .72], .12); m.beam([x + r + .3, y + h, z], [x + 1.6, y + top - .4, z], 1.1, S.paint, [.70, .71, .72], .1); m.prism(new Frame(.6, x, z).rect([r - .2, -1.3, r + .16, 1.3]), y + .6, y + 6.4, S.paint, [.84, .85, .85]); }
    else { turned(m, x, z, [[r, y + h], [r * .7, y + h + (top - h) * .6], [.05, y + top]], 28, S.paint, shade(color, .97)); m.beam([x + r + .5, y, z], [x + r + .5, y + h + 2.6, z], 1.3, S.paint, [.70, .71, .72], .12); for (const q of [.33, .66, 1]) m.cylinder(x, z, y + h * q - .1, y + h * q + .1, r + .08, r + .08, 28, S.paint, shade(color, .86), { cap: false }); }
  },
  lying_tank(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), t = f.bearing * DEG, u = [Math.sin(t), -Math.cos(t)], v = [-u[1], u[0]], r = f.across / 2, mid = y + f.height - r, n = 18, half = f.long / 2, e = Math.min(1, r / 2.6), rings = [[-half, .02], [-half + .5 * e, r * .62], [-half + 1.3 * e, r * .94], [-half + 2 * e, r], [half - 2 * e, r], [half - 1.3 * e, r * .94], [half - .5 * e, r * .62], [half, .02]], c = f.color ? hex(f.color) : WHITE;
    const at = ([s, k], i) => { const a = i / n * Math.PI * 2, p = Math.cos(a) * k; return [x + u[0] * s + v[0] * p, mid + Math.sin(a) * k, z + u[1] * s + v[1] * p]; };
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) { const q = [at(rings[j - 1], i), at(rings[j - 1], i + 1), at(rings[j], i + 1), at(rings[j], i)], flat = j === 1 ? [q[0], q[2], q[3]] : j === rings.length - 1 ? [q[0], q[1], q[2]] : q; m.face(flat, flat.map((_, k) => [k, k]), S.paint, c, Math.sin((i + .5) / n * Math.PI * 2) < -.3 ? .7 : 1); }
    for (const s of f.long > 20 ? [-.36, -.12, .12, .36] : [-.3, .3]) for (const e of [-1, 1]) m.beam([x + u[0] * s * f.long + v[0] * e * r * .72, y - .5, z + u[1] * s * f.long + v[1] * e * r * .72], [x + u[0] * s * f.long + v[0] * e * r * .6, mid - r * .5, z + u[1] * s * f.long + v[1] * e * r * .6], .6, S.paint, [.72, .72, .70]);
    if (f.name === 'Propane tank' && f.long < 20) m.cylinder(x, z, mid + r - .1, mid + r + .75, .8, .62, 12, S.paint, f.lid ? hex(f.lid) : shade(c, .9));
  },
  pier(m, f, ground) {
    const plank = [1.0, .98, .95], deck = (a, b, wide) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), fr = new Frame(Math.atan2(b[1] - a[1], b[0] - a[0]), ...a), top = Math.max(ground(...a), ground(...b)) + 2.4; m.prism(fr.rect([0, -wide / 2, l, wide / 2]), top - .5, top, S.wide, [.55, .48, .40], { topLayer: S.deck, topColor: plank, bottom: true }); for (let s = 2; s < l; s += 12) for (const e of [-wide / 2 + .3, wide / 2 - .3]) { const [x, z] = fr.from(s, e); m.beam([x, top - 9, z], [x, top + (f.width > 6 ? 3.4 : .3), z], .5, S.paint, [.46, .40, .33]); } if (f.width > 6) for (const e of [-wide / 2 + .3, wide / 2 - .3]) for (const h of [1.8, 3.4]) { const [x0, z0] = fr.from(0, e), [x1, z1] = fr.from(l, e); m.beam([x0, top + h, z0], [x1, top + h, z1], .3, S.paint, [.56, .49, .41]); } };
    for (let i = 1; i < f.line.length; i++) deck(f.line[i - 1], f.line[i], f.width); if (f.head) deck(...f.head, f.width);
  },
  reservoir(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), r = f.across / 2; m.cylinder(x, z, y - 1, y + f.height, r - .8, r - .8, 40, S.concrete, [.98, .97, .94], { cap: false, ao0: .7 }); m.cylinder(x, z, y + f.height - .5, y + f.height - .1, r, r, 40, S.paint, [.9, .9, .87], { cap: false }); m.cylinder(x, z, y + f.height - .1, y + f.top - 1, r, 1.2, 40, S.seam, [.93, .94, .94], { cap: false }); m.cylinder(x, z, y + f.top - 1.2, y + f.top, 1.2, .5, 12, S.seam, STEEL);
    for (const [u, v] of circle(0, 0, 1, 28)) {
      m.beam([x + u * r, y + f.height - .06, z + v * r], [x + u * 1.2, y + f.top - 1, z + v * 1.2], .12, S.paint, STEEL);
    }
  },
  steel_watertower(m, f, ground, signs) {
    const [x, z] = f.at, y = ground(x, z), R = f.across / 2, low = f.walk - 2, sky = [.93, .95, .96], n = 40;
    // a flattened bowl: the widest ring stands between the walk and the rim
    turned(m, x, z, [[2.4, y + low - 13], [6, y + low - 11.4], [R * .62, y + low - 6.6], [R * .88, y + low - 1.6], [R, y + low + 3.4], [R, y + f.rim - 1.5], [R * .93, y + f.rim + 1.6], [R * .72, y + f.rim + 5.8], [R * .4, y + f.height - 1.6], [2, y + f.height - .1]], n, S.paint, sky); m.cylinder(x, z, y + f.height - .3, y + f.height + 1.6, 1.8, 1.6, 12, S.paint, sky);
    m.cylinder(x, z, y - 1, y + low - 12.6, 2.1, 2.1, 16, S.paint, sky, { cap: false, ao0: .8 });
    const legs = f.legs.map((d) => [Math.sin(d * DEG), -Math.cos(d * DEG)]), at = ([u, v], h) => { const rings = [[0, f.leg_rings[0][1] + 1.5], ...f.leg_rings, [low + 2, R - .4]]; let i = 1; while (i < rings.length - 1 && h > rings[i][0]) i++; const [a, b] = [rings[i - 1], rings[i]], r = a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); return [x + u * r, y + h, z + v * r]; };
    for (const l of legs) { const s = [0, 28, 56, 84, low + 2]; for (let i = 1; i < s.length; i++) m.beam(at(l, s[i - 1] - (i === 1 ? 1 : 0)), at(l, s[i]), 1.7, S.paint, sky); const [cx, , cz] = at(l, 0); m.cylinder(cx, cz, ground(cx, cz) - 1, ground(cx, cz) + 1.2, 2.6, 2.4, 12, S.concrete, [.93, .92, .9]); }
    for (const [i, l] of legs.entries()) { const o = legs[(i + 1) % legs.length]; for (const h of [28, 56, 84]) m.beam(at(l, h), at(o, h), .8, S.paint, sky); for (const [a, b] of [[1, 28], [28, 56], [56, 84], [84, low]]) { m.beam(at(l, a), at(o, b), .2, S.paint, shade(sky, .8)); m.beam(at(o, a), at(l, b), .2, S.paint, shade(sky, .8)); } }
    const walk = f.walk_across / 2, w = y + f.walk, a = circle(x, z, walk, n), b = circle(x, z, R - .3, n); for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.face([[a[j][0], w, a[j][1]], [a[i][0], w, a[i][1]], [b[i][0], w, b[i][1]], [b[j][0], w, b[j][1]]], [[0, 0], [1, 0], [1, 1], [0, 1]], S.paint, shade(sky, .85)); m.face([[b[j][0], w - .1, b[j][1]], [b[i][0], w - .1, b[i][1]], [a[i][0], w - .1, a[i][1]], [a[j][0], w - .1, a[j][1]]], [[0, 0], [1, 0], [1, 1], [0, 1]], S.paint, shade(sky, .6), .6); for (const h of [1.8, 3.4]) m.beam([a[i][0], w + h, a[i][1]], [a[j][0], w + h, a[j][1]], .14, S.paint, sky); if (i % 2) m.beam([a[i][0], w, a[i][1]], [a[i][0], w + 3.4, a[i][1]], .14, S.paint, sky); }
    // red capitals on the east and southwest of the bowl
    const wide = 27, tall = f.rim - low - 5.6, uv = signs?.art('tower', 620, 150, (g, W, H) => signs.words(g, 'EUREKA', W / 2, H / 2, W * .97, H * .98, '#b5342f', { weight: 800 })); if (!uv) return;
    for (const face of [105, 250]) for (let i = 0; i < 12; i++) { const q = (k) => { const s = (k / 12 - .5) * wide / R + face * DEG; return [x + Math.sin(s) * (R + .12), z - Math.cos(s) * (R + .12)]; }, p0 = q(i), p1 = q(i + 1), u0 = uv[0] + (uv[2] - uv[0]) * (1 - (i + 1) / 12), u1 = uv[0] + (uv[2] - uv[0]) * (1 - i / 12), y0 = y + low + 4, y1 = y0 + tall; m.face([[p1[0], y0, p1[1]], [p0[0], y0, p0[1]], [p0[0], y1, p0[1]], [p1[0], y1, p1[1]]], [[u0 * 8, uv[3] * 8], [u1 * 8, uv[3] * 8], [u1 * 8, uv[1] * 8], [u0 * 8, uv[1] * 8]], 16, [1, 1, 1]); }
  },
  street_light(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), t = (f.toward || 0) * DEG, u = Math.sin(t), v = -Math.cos(t), high = 27, out = 7;
    if (f.wood) { m.cylinder(x, z, y - 1, y + high + 1.6, .52, .36, 8, S.paint, BARE, { ao0: .8 }); for (const [a, b] of [[[0, 2], [2.6, .6]], [[2.6, .6], [out, 1.2]]]) m.beam([x + u * a[0], y + high - a[1], z + v * a[0]], [x + u * b[0], y + high + (b[0] > 3 ? 1.2 : -b[1]), z + v * b[0]], .2, S.paint, POLE); }
    else {
    m.cylinder(x, z, y - .5, y + .5, .8, .7, 10, S.concrete, [.9, .89, .87]); m.cylinder(x, z, y + .5, y + high, .33, .2, 8, S.paint, POLE); m.beam([x, y + high - .6, z], [x + u * out, y + high + 1.2, z + v * out], .22, S.paint, POLE);
    }
    m.beam([x + u * (out - .4), y + high + 1.2, z + v * (out - .4)], [x + u * (out + 2.2), y + high + 1.3, z + v * (out + 2.2)], .9, S.paint, [.52, .54, .55], .34);
  },
  /** Floodlights over a ball field: two rows of lamps that look down at the grass. */
  light_mast(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, t = (f.toward || 0) * DEG, u = Math.sin(t), v = -Math.cos(t), wide = h > 60 ? 6.4 : 3.6;
    m.cylinder(x, z, y - .5, y + 1.6, 1.3, 1.2, 12, S.concrete, [.9, .89, .87]); m.cylinder(x, z, y + 1.6, y + h, .72, .36, 10, S.paint, GALV);
    for (const row of [h - 1.4, h - 5.2]) {
      m.beam([x - v * wide, y + row, z + u * wide], [x + v * wide, y + row, z - u * wide], .34, S.paint, POLE);
      for (let i = 0; i < (h > 60 ? 5 : 3); i++) { const s = (i / (h > 60 ? 4 : 2) - .5) * 2 * (wide - .7), a = x - v * s, b = z + u * s; m.beam([a + u * .3, y + row + .5, b + v * .3], [a + u * 1.6, y + row - .4, b + v * 1.6], 1.7, S.paint, [.80, .82, .83], 1.6); }
    }
  },
  /** A latticed mast on three legs. */
  mast(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, leg = (i, up) => { const a = i / 3 * Math.PI * 2, r = 2.6 - 1.7 * up / h; return [x + Math.cos(a) * r, y + up, z + Math.sin(a) * r]; };
    for (let i = 0; i < 3; i++) { m.beam(leg(i, -1), leg(i, h - 6), .3, S.paint, GALV); for (let k = 0; k < h - 14; k += 8) { m.beam(leg(i, k), leg(i + 1, k + 8), .16, S.paint, POLE); m.beam(leg(i, k + 8), leg(i + 1, k + 8), .16, S.paint, POLE); } }
    m.beam([x, y + h - 14, z], [x, y + h, z], .22, S.paint, GALV);
  },
  /** The flag of the United States on a steel pole. It stirs a little, so it hangs in folds. */
  flagpole(m, f, ground, signs) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, long = 5, tall = 3, n = 10, t = (f.toward || 0) * DEG, u = Math.sin(t), v = -Math.cos(t);
    m.cylinder(x, z, y - .5, y + .4, .9, .8, 12, S.concrete, [.9, .89, .87]); m.cylinder(x, z, y + .4, y + h, .2, .11, 10, S.paint, GALV); m.cylinder(x, z, y + h, y + h + .35, .16, .05, 8, S.paint, [.86, .74, .42]);
    const uv = signs?.art('flag', 190, 100, (g, W, H) => {
      for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#f2f0ea' : '#a9202f'; g.fillRect(-2, i * H / 13 - (i ? 0 : 2), W + 4, H / 13 + 3); }
      g.fillStyle = '#26305c'; g.fillRect(-2, -2, W * .4 + 2, H * 7 / 13 + 2); g.fillStyle = '#f2f0ea';
      for (let j = 0; j < 9; j++) for (let i = j % 2; i < 11; i += 2) { g.beginPath(); g.arc(W * .4 * (i + 1) / 12, H * 7 / 13 * (j + 1) / 10, 2, 0, 7); g.fill(); }
    }); if (!uv) return;
    const second = f.second && signs?.art('pow', 190, 120, (g, W, H) => { g.fillStyle = '#17171a'; g.fillRect(-2, -2, W + 4, H + 4); g.fillStyle = '#efede6'; g.beginPath(); g.arc(W / 2, H * .5, H * .27, 0, 7); g.fill(); signs.words(g, 'POW ★ MIA', W / 2, H * .13, W * .8, H * .15, '#efede6', { weight: 700 }); g.fillStyle = '#17171a'; g.beginPath(); g.arc(W * .52, H * .46, H * .1, 0, 7); g.fill(); g.fillRect(W * .47, H * .52, W * .13, H * .18); });
    const at = (k, up) => { const s = k / n * long, fold = Math.sin(k * 1.15 + up * .5) * .34 * (k / n), sag = (k / n) ** 1.6 * .8; return [x + u * (s + .15) * .93 - v * fold, y + h - .4 - tall * (1 - up) - sag, z + v * (s + .15) * .93 + u * fold]; };
    for (let k = 0; k < n; k++) { const q = [at(k, 0), at(k + 1, 0), at(k + 1, 1), at(k, 1)], [a, b] = [k, k + 1].map((i) => (uv[0] + (uv[2] - uv[0]) * i / n) * 8), c = [[a, uv[3] * 8], [b, uv[3] * 8], [b, uv[1] * 8], [a, uv[1] * 8]]; m.face(q, c, 16, [1, 1, 1]); m.face(q.slice().reverse(), c.slice().reverse(), 16, [.94, .94, .94]);
      if (second) { const q2 = q.map(([a, b, c]) => [a, b - tall - .5, c]), side = (way) => { const [i, j] = [k, k + 1].map((o) => (second[0] + (second[2] - second[0]) * (way ? 1 - o / n : o / n)) * 8); return [[i, second[3] * 8], [j, second[3] * 8], [j, second[1] * 8], [i, second[1] * 8]]; }; m.face(q2, side(0), 16, [1, 1, 1]); m.face(q2.slice().reverse(), side(1).reverse(), 16, [.94, .94, .94]); } }
  },
  /** A steel sign on two posts, turned to whoever drives in. */
  welcome_sign(m, f, ground, signs) {
    const [x, z] = f.at, t = f.toward * DEG, n = [Math.sin(t), -Math.cos(t)], u = [-n[1], n[0]], half = f.across / 2, end = (s, out = 0) => [x + u[0] * s + n[0] * out, z + u[1] * s + n[1] * out], y = Math.max(ground(...end(-half)), ground(...end(half))), base = y + f.height - f.across * (f.lines ? .62 : .34);
    for (const s of [-half * .7, half * .7]) { const [a, b] = end(s, -.2); m.beam([a, ground(a, b) - 1, b], [a, y + f.height + .3, b], .42, S.paint, [.24, .25, .26]); }
    const front = new Wall(end(-half, .08), end(half, .08)); m.prism([end(-half), end(half), end(half, .08), end(-half, .08)], base, y + f.height, S.paint, [.17, .19, .21], { bottom: true });
    if (!f.lines) { signs?.panel(m, front, .25, f.across - .25, base + .25, y + f.height - .25, .02, 'CITY OF EUREKA', { back: '#23303d', ink: '#f3f1ea', edge: '#f3f1ea', face: 'Georgia, serif' }); return; }
    // the red board of the wheat capital, with a pale one hung below it
    const low = base - f.across * .5, under = [.6, f.across - .6], board = (key, back, edge, lines) => signs?.art(key, 420, 260, (g, W, H) => { g.fillStyle = back; g.fillRect(-2, -2, W + 4, H + 4); g.strokeStyle = edge; g.lineWidth = 5; g.strokeRect(5, 5, W - 10, H - 10); for (const [text, at, tall, wide, ink] of lines) signs.words(g, text, W / 2, H * at, W * wide, H * tall, ink, { weight: 800 }); });
    m.prism([end(-half + .6), end(half - .6), end(half - .6, .08), end(-half + .6, .08)], low, base - .15, S.paint, [.7, .69, .64], { bottom: true });
    const [top, sub] = [board('welcome', '#b5252b', '#f3efe6', [['WELCOME TO', .2, .17, .6, '#f3efe6'], [f.lines[0], .52, .36, .88, '#f3efe6'], [f.lines[1], .84, .12, .8, '#f3efe6']]), board('birthplace', '#d8cfb8', '#6f675a', [['EUREKA', .17, .2, .6, '#8c3a30'], ['BIRTHPLACE OF', .37, .12, .7, '#4a4a48'], ['ALLEN H. NEUHARTH', .53, .13, .84, '#4a4a48'], ['FOUNDER OF', .69, .12, .56, '#4a4a48'], ['USA TODAY', .86, .17, .7, '#8c3a30']])];
    if (top) signs.put(m, front, 0, f.across, base, y + f.height, .02, top); if (sub) signs.put(m, front, ...under, low, base - .15, .02, sub);
    { const [a, b] = end(half - 1.4, -.2), [c, d] = end(-half + 1.4, -.2); m.beam([a, ground(a, b) - 1, b], [a, low + .4, b], .3, S.paint, POLE); m.beam([c, ground(c, d) - 1, d], [c, low + .4, d], .3, S.paint, POLE); }
  },
  /** A pump windmill: a wheel of steel vanes and a tail on a tower with four legs. */
  windmill(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, r = f.across / 2, t = f.toward * DEG, n = [Math.sin(t), -Math.cos(t)], u = [-n[1], n[0]], hub = y + h - r, top = hub - y - .8, leg = (i, up) => { const k = 3.4 * (1 - up / top) + .35 * up / top, [a, b] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4]; return [x + a * k, y + up, z + b * k]; }, rim = (a, k, out = 1.5) => [x + n[0] * out + u[0] * Math.cos(a) * k, hub + Math.sin(a) * k, z + n[1] * out + u[1] * Math.cos(a) * k];
    for (let i = 0; i < 4; i++) { m.beam(leg(i, -1), leg(i, top), .26, S.paint, GALV); for (let k = 0; k < 4; k++) { const a = top * k / 4, b = top * (k + 1) / 4; m.beam(leg(i, b), leg(i + 1, b), .13, S.paint, POLE); m.beam(leg(i, a), leg(i + 1, b), .08, S.paint, POLE); m.beam(leg(i + 1, a), leg(i, b), .08, S.paint, POLE); } }
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, b = a + .23, q = [rim(a, r * .36, 1.35), rim(a, r, 1.3), rim(b, r, 1.75), rim(b, r * .36, 1.6)], c = [[0, 0], [1, 0], [1, 1], [0, 1]]; m.face(q, c, S.paint, GALV); m.face(q.slice().reverse(), c, S.paint, shade(GALV, .8)); for (const k of [.42, .84]) m.beam(rim(a, r * k), rim(a + Math.PI / 9, r * k), .09, S.paint, POLE); if (i % 3 === 0) m.beam(rim(a, .1), rim(a, r * .9), .1, S.paint, POLE); }
    m.beam([x + n[0] * 1.6, hub, z + n[1] * 1.6], [x - n[0] * 5.6, hub, z - n[1] * 5.6], .22, S.paint, POLE); { const at = (s, v) => [x - n[0] * s, hub + v, z - n[1] * s], q = [at(3.4, -.6), at(6.4, -1.5), at(6.4, 1.5), at(3.4, .6)], c = [[0, 0], [1, 0], [1, 1], [0, 1]]; m.face(q, c, S.paint, STEEL); m.face(q.slice().reverse(), c, S.paint, shade(STEEL, .85)); }
  },
  /** Three stalks of wheat in dark iron, by the museum. */
  wheat(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, stalks = [[-.2, -.9, 1, 0], [.35, 1.5, .98, 1.1], [0, 3.6, .72, 3.4]];
    m.cylinder(x, z, y - .5, y + .7, 1.5, 1.3, 10, S.block, [.72, .68, .62]);
    for (const [foot, lean, tall, droop] of stalks) {
      const at = (k) => { const s = foot + lean * k ** 2.2, bend = droop * Math.max(0, k - .72) * 3; return [x + s + bend, y + h * tall * (k - Math.max(0, k - .8) ** 2 * droop * 1.1), z + foot * .8]; };
      for (let i = 0; i < 14; i++) m.beam(at(i / 14), at((i + 1) / 14), lerp(.34, .16, i / 13), S.paint, IRON);
      for (let i = 0; i < 9; i++) { const p = at(.76 + i * .027), q = at(.79 + i * .027), d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1, a = [d[0] / l, d[1] / l]; for (const e of [-1, 1]) m.beam(p, [p[0] + a[0] * 1 - a[1] * e * .62, p[1] + a[1] * 1 + a[0] * e * .62, p[2]], .3, S.paint, IRON, .2); }
    }
    for (const k of [.3, .5]) m.beam([x - .5, y + h * k, z], [x + .9, y + h * k, z], .2, S.paint, IRON);
  },
  /** A road grader that horses once pulled, rusted brown. */
  grader(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), fr = new Frame((f.bearing - 90) * DEG, x, z), at = (a, b, up) => { const [p, q] = fr.from(a, b); return [p, y + up, q]; }, bar = (a, b, r = .3) => m.beam(at(...a), at(...b), r, S.paint, RUST);
    const wheel = (a, b, r) => { const ring = (i) => { const t = i / 14 * Math.PI * 2; return [a + Math.cos(t) * r, b, r + Math.sin(t) * r]; }; for (let i = 0; i < 14; i++) { m.beam(at(...ring(i)), at(...ring(i + 1)), .14, S.paint, RUST, .42); if (i % 2) bar([a, b, r], ring(i), .1); } bar([a, b - .35, r], [a, b + .35, r], .5); };
    for (const e of [-1, 1]) { wheel(-4.6, e * 2.9, 1.9); wheel(4.8, e * 2.1, 1.3); bar([-5.4, e * 1, 2.6], [1.6, e * 1, 3.5]); bar([1.6, e * 1, 3.5], [5.6, e * .4, 2.2]); bar([-3.2, e * 1.3, 2.8], [-3.2, e * 1.3, 5], .16); for (let i = 0; i < 10; i++) { const p = (k) => [-3.2 + Math.cos(k / 5 * Math.PI) * .95, e * 1.45, 5 + Math.sin(k / 5 * Math.PI) * .95]; bar(p(i), p(i + 1), .11); if (i % 2) bar([-3.2, e * 1.45, 5], p(i), .08); } }
    bar([-4.6, -2.9, 1.9], [-4.6, 2.9, 1.9]); bar([4.8, -2.1, 1.3], [4.8, 2.1, 1.3]); m.beam(at(-1.6, -3.2, 1), at(1.8, 3.2, 1), .2, S.paint, RUST, 1.5); bar([0, 0, 1.6], [0, 0, 3.3], .4); bar([5.6, 0, 2.2], [8.6, 0, 1.2], .28); m.prism(fr.rect([-6.4, -1.2, -4.6, 1.2]), y + 2.7, y + 2.9, S.deck, WOOD, { bottom: true });
  },
  /** A school bell under an iron hood on a post. */
  bell(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, k = [.18, .18, .19]; m.beam([x, y - .5, z], [x, y + h, z], .4, S.paint, k); m.beam([x, y + h, z], [x + 1.6, y + h, z], .26, S.paint, k); m.cylinder(x + 1.1, z, y + h - 1.7, y + h - .9, .95, .62, 12, S.paint, k, { cap: false }); m.cylinder(x + 1.1, z, y + h - .9, y + h - .25, .62, .2, 12, S.paint, k);
  },
  hydrant(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), [low, mid, cap] = (f.colors || ['#a8322b', '#a8322b', '#a8322b']).map(hex); m.cylinder(x, z, y - .2, y + .25, .62, .62, 10, S.paint, low); m.cylinder(x, z, y + .25, y + 1.2, .4, .4, 10, S.paint, low); m.cylinder(x, z, y + 1.2, y + 2.05, .4, .4, 10, S.paint, mid); m.cylinder(x, z, y + 2.05, y + 2.2, .55, .55, 10, S.paint, cap); m.cylinder(x, z, y + 2.2, y + 2.75, .44, .12, 10, S.paint, cap); m.beam([x - .7, y + 1.6, z], [x + .7, y + 1.6, z], .42, S.paint, mid); m.beam([x, y + 1.6, z - .62], [x, y + 1.6, z + .62], .5, S.paint, mid);
  },
  dumpster(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), fr = new Frame((f.bearing - 90) * DEG, x, z), c = rgb(0x1f5a3c), a = 3, b = 1.7; m.prism(fr.rect([-a, -b, a, b]), y + .5, y + 3.6, S.paint, c, { bottom: true }); m.prism(fr.rect([-a, -b, a, b * .1]), y + 3.6, y + 4.3, S.paint, c); for (const s of [-a, -1, 1, a]) for (const e of [-b, b]) { const [p, q] = fr.from(s, e); m.beam([p, y + .6, q], [p, y + 3.5, q], .16, S.paint, shade(c, .8)); } m.prism(fr.rect([-a - .1, -b - .1, a + .1, b + .1]), y + 3.55, y + 3.72, S.paint, [.12, .13, .13]); for (const s of [-a + .4, a - .4]) for (const e of [-b + .3, b - .3]) { const [p, q] = fr.from(s, e); m.cylinder(p, q, y, y + .5, .24, .24, 8, S.paint, [.15, .15, .15]); }
  },
  /** A blue collection box with a rounded top. */
  mailbox(m, f, ground) {
    const [x, z] = f.at, y = ground(x, z), c = rgb(0x24467f), fr = new Frame((f.toward - 90) * DEG, x, z); m.prism(fr.rect([-.95, -.85, .95, .85]), y + .5, y + 3.3, S.paint, c, { bottom: true }); for (let i = 0; i < 4; i++) { const k = Math.cos((i + .5) / 4 * Math.PI / 2); m.prism(fr.rect([-.95 * k, -.85, .95 * k, .85]), y + 3.3 + i * .24, y + 3.3 + (i + 1) * .24, S.paint, c); } for (const s of [-.75, .75]) for (const e of [-.65, .65]) { const [p, q] = fr.from(s, e); m.beam([p, y - .1, q], [p, y + .6, q], .2, S.paint, shade(c, .8)); }
  },
  /** A road sign on a steel post: `face` says which. It can be read from both sides. */
  road_sign(m, f, ground, signs) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, t = f.toward * DEG, n = [Math.sin(t), -Math.cos(t)], u = [-n[1], n[0]], school = f.face === 'school', half = school ? 1.35 : 1, tall = school ? 2.7 : 2.5; m.beam([x, y - .6, z], [x, y + h, z], .2, S.paint, POLE);
    const uv = signs?.art('road-' + f.face, 150, school ? 150 : 188, (g, W, H) => {
      const lime = '#d3dd2c', ink = '#1d1d1b'; if (school) { g.fillStyle = lime; g.fillRect(-2, -2, W + 4, H + 4); g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(8, 8, W - 16, H - 16); g.fillStyle = ink; for (const [a, k] of [[.36, 1], [.66, .82]]) { const X = W * a, Y = H * (1 - .86 * k); g.beginPath(); g.arc(X, Y + 12 * k, 10 * k, 0, 7); g.fill(); g.beginPath(); g.moveTo(X - 11 * k, Y + 26 * k); g.lineTo(X + 12 * k, Y + 26 * k); g.lineTo(X + 10 * k, Y + 70 * k); g.lineTo(X + 20 * k, H - 22); g.lineTo(X + 9 * k, H - 22); g.lineTo(X, Y + 80 * k); g.lineTo(X - 12 * k, H - 22); g.lineTo(X - 22 * k, H - 22); g.lineTo(X - 10 * k, Y + 68 * k); g.closePath(); g.fill(); } }
      else { g.fillStyle = '#f2f1ec'; g.fillRect(-2, -2, W + 4, H + 4); g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(7, 7, W - 14, H - 14); signs.words(g, 'SPEED', W / 2, H * .17, W * .72, H * .15, ink, { weight: 700 }); signs.words(g, 'LIMIT', W / 2, H * .35, W * .66, H * .15, ink, { weight: 700 }); signs.words(g, f.face, W / 2, H * .7, W * .74, H * .42, ink, { weight: 800 }); }
    }); if (!uv) return;
    for (const k of [1, -1]) { const e = (s) => [x + u[0] * s * k + n[0] * .13 * k, z + u[1] * s * k + n[1] * .13 * k], w = new Wall(e(-half), e(half)); signs.put(m, w, 0, w.len, y + h - tall, y + h, .01, uv); }
  },
  // The last four feet form a wire gate. White strips run diagonally on
  // the gate, vertically on the fixed section along 9th Street.
  garden_gate(m, f, ground) {
    const [a, b] = f.line, length = Math.hypot(b[0] - a[0], b[1] - a[1]), hinge = length - 4;
    const frame = new Frame(Math.atan2(b[1] - a[1], b[0] - a[0]), ...a);
    const at = (s, y, out = 0) => {
      const [x, z] = frame.from(s, out);
      return [x, ground(x, z) + y, z];
    };
    const high = f.height, green = rgb(0x38604b);
    for (const s of [0, hinge, length]) m.beam(at(s, -.2), at(s, high + .2), .15, S.paint, green);
    for (let s = 0; s < length; s += .4) m.beam(at(s, .1), at(s, high), .035, S.paint, STEEL);
    for (let y = .18; y < high; y += .45) m.beam(at(0, y), at(length, y), .035, S.paint, STEEL);
    for (const y of [.13, high]) m.beam(at(hinge, y), at(length, y), .13, S.paint, POLE);
    for (let s = .48; s < hinge; s += .94) {
      m.beam(at(s, .2, .08), at(s, high, .08), .26, S.paint, WHITE);
      m.beam(at(s + .35, .2, .08), at(s + .35, high, .08), .13, S.paint, green);
    }
    for (let s = hinge - 1.5; s < length - .2; s += .95) {
      const lo = Math.max(0, (hinge + .16 - s) / 2), hi = Math.min(1, (length - .16 - s) / 2);
      const pt = k => at(s + 2 * k, high - .24 - (high - .5) * k, .08);
      m.beam(pt(lo), pt(hi), .26, S.paint, WHITE);
      if (lo > 0 || hi < 1) continue;
      m.beam(at(s - .3, high - .24, .08), at(s + 1.7, .26, .08), .19, S.paint, green);
    }
  },
  /** A low wall of stones along a line. */
  stone_wall(m, f, ground) { const [a, b] = f.line, l = Math.hypot(b[0] - a[0], b[1] - a[1]), fr = new Frame(Math.atan2(b[1] - a[1], b[0] - a[0]), ...a), y = Math.min(ground(...a), ground(...b)); m.prism(fr.rect([0, -.6, l, .6]), y - 1, y + f.height, S.block, [.80, .76, .68]); m.prism(fr.rect([0, -.75, l, .75]), y + f.height, y + f.height + .3, S.concrete, [.86, .83, .76], { bottom: true }); },
  /** The face of a raised lot: concrete that leans back against the bank, or upright red block with a railing. */
  retaining_wall(m, f, ground) {
    for (let i = 1; i < f.line.length; i++) {
      const a = f.line[i - 1], b = f.line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [u[1], -u[0]], count = Math.max(1, Math.round(l / 5)), at = (s, o) => [a[0] + u[0] * s + n[0] * o, a[1] + u[1] * s + n[1] * o]; // it faces left of the line
      for (let k = 0; k < count; k++) {
        const s0 = l * k / count, s1 = l * (k + 1) / count;
        if (f.lean) { const c = rgb(0xa3957d), rows = 4, P = (s, j) => { const [p, q] = at(s, f.lean * (1 - j / rows)); return [p, ground(p, q) + .16 + (j === rows ? .1 : 0), q]; }; for (let j = 0; j < rows; j++) m.face([P(s1, j), P(s0, j), P(s0, j + 1), P(s1, j + 1)], [[s1, j * 1.7], [s0, j * 1.7], [s0, j * 1.7 + 1.7], [s1, j * 1.7 + 1.7]], S.concrete, shade(c, k % 3 === 1 ? .93 : 1)); const [p, q] = [at(s0, 0), at(s1, 0)], g = ground(...p) + .26, h = ground(...q) + .26; m.face([[q[0], h, q[1]], [p[0], g, p[1]], [p[0] - n[0] * .8, g, p[1] - n[1] * .8], [q[0] - n[0] * .8, h, q[1] - n[1] * .8]], [[s1, 0], [s0, 0], [s0, .8], [s1, .8]], S.concrete, c); }
        else { const low = Math.min(ground(...at(s0, 1)), ground(...at(s1, 1))) - .8, top = Math.max(ground(...at(s0, -1.4)), ground(...at(s1, -1.4))) + .45, c = [at(s0, .5), at(s1, .5), at(s1, -.4), at(s0, -.4)]; m.prism(c, low, top, S.block, rgb(0x85594f), { topLayer: S.concrete, topColor: rgb(0xa58378) }); if (f.rail) { const p = at(s0, 0), q = at(s1, 0); for (const up of [1.5, 3]) m.beam([p[0], top + up, p[1]], [q[0], top + up, q[1]], .14, S.paint, IRON); m.beam([p[0], top, p[1]], [p[0], top + 3, p[1]], .16, S.paint, IRON); } }
      }
    }
  },
  /** Steps of concrete up a bank. */
  steps(m, f, ground) {
    const [a, b] = f.line, l = Math.hypot(b[0] - a[0], b[1] - a[1]), fr = new Frame(Math.atan2(b[1] - a[1], b[0] - a[0]), ...a), y0 = ground(...a), y1 = ground(...b), n = Math.max(2, Math.round((y1 - y0) / .62)); for (let i = 0; i < n; i++) m.prism(fr.rect([l * i / n, -f.width / 2, l * (i + 1) / n + .2, f.width / 2]), y0 - .8, y0 + (y1 - y0) * (i + 1) / n + .05, S.concrete, [.80, .77, .71]);
    if (f.rail) for (const e of [-1, 1]) { const [p, q] = [fr.from(0, e * f.width / 2), fr.from(l, e * f.width / 2)]; for (const up of [1.6, 3]) m.beam([p[0], y0 + up, p[1]], [q[0], y1 + up, q[1]], .14, S.paint, IRON); m.beam([p[0], y0, p[1]], [p[0], y0 + 3, p[1]], .16, S.paint, IRON); m.beam([q[0], y1, q[1]], [q[0], y1 + 3, q[1]], .16, S.paint, IRON); }
  },
  /** A wooden pole. Its crossarm lies across the line it shares with a neighbor. The wires are left out. */
  utility_pole(m, f, ground, signs, features) {
    const [x, z] = f.at, y = ground(x, z), h = f.height, [u, v] = crossarm(f, features);
    m.cylinder(x, z, y - 1, y + h, .58, .36, 8, S.paint, WOOD, { ao0: .8 });
    for (const [down, half] of h > 44 ? [[1.6, 4.6], [6.4, 4.6]] : [[1.6, 4]]) { m.beam([x - u * half, y + h - down, z - v * half], [x + u * half, y + h - down, z + v * half], .36, S.paint, shade(WOOD, .92), .46); for (const s of [-.92, -.45, .45, .92]) m.cylinder(x + u * half * s, z + v * half * s, y + h - down + .2, y + h - down + .8, .14, .1, 6, S.paint, [.82, .84, .84]); }
  },
};

/** The way the arm of a utility pole points. */
const crossarm = (f, features) => (features.some((o) => o !== f && o.type === f.type && Math.abs(o.at[0] - f.at[0]) < 14 && Math.abs(o.at[1] - f.at[1]) < 700) ? [1, 0] : [0, 1]);

/** Measured from above, a post can come out a few feet off. None stands in the street. */
const POSTS = new Set(['street_light', 'utility_pole']);
export const settled = (survey, streets) => survey.features.flatMap((f) => (POSTS.has(f.type) ? { ...f, at: streets.aside(...f.at, 2.2) } : f.type === 'stone_wall' ? lengths(f) : f));
/** A stone wall comes apart in lengths of about ten feet. */
function lengths(f) { const [a, b] = f.line, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)), at = (k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]; return Array.from({ length: n }, (_, k) => ({ ...f, line: [at(k), at(k + 1)] })); }

/** What each of them is once a car hits it. A pier, a retaining wall and the steps in a bank stay where they are. */
const thing = {
  street_light: ({ at: [x, z] }) => post(x, z, .6, 28, .18),
  utility_pole: (f, features) => { const { at: [x, z], height: h } = f, [dx, dz] = crossarm(f, features); return post(x, z, .6, h, h > 44 ? .4 : .3, { dx, dz, boxes: [[0, h / 2, 0, 1.1, h, 1.1], [0, h - (h > 44 ? 4 : 1.6), 0, 9, h > 44 ? 5.2 : .5, .4]] }); },
  light_mast: ({ at: [x, z], height }) => post(x, z, 1, height, .5),
  mast: ({ at: [x, z], height }) => post(x, z, 2.4, height, .5),
  flagpole: ({ at: [x, z], height }) => post(x, z, .5, height, .12),
  windmill: ({ at: [x, z], height, across }) => post(x, z, 3.4, height, .5, { boxes: [[0, height * .4, 0, 5, height * .8, 5], [0, height - across / 2, 0, 3, across, across]] }),
  wheat: ({ at: [x, z], height }) => post(x, z, 1.5, height, .5, { boxes: [[0, height * .4, 0, 2.4, height * .8, 2.4], [1.5, height * .8, 0, 6, height * .3, 1.2]] }),
  grader: ({ at: [x, z], bearing }) => ({ x, z, dx: Math.sin(bearing * DEG), dz: -Math.cos(bearing * DEG), half: 6.6, width: 3.1, tall: 5, mass: bulk(9, 3, 2.4), boxes: [[0, 2, 0, 12.6, 4, 6]] }),
  bell: ({ at: [x, z], height }) => post(x, z, .6, height, .16),
  hydrant: ({ at: [x, z] }) => post(x, z, .7, 2.75, .45, { boxes: [[0, 1.4, 0, 1.2, 2.8, 1.2]] }),
  dumpster: ({ at: [x, z], bearing }) => ({ x, z, dx: Math.sin(bearing * DEG), dz: -Math.cos(bearing * DEG), half: 3, width: 1.7, tall: 4.3, mass: bulk(6, 2.4, 2.4), boxes: [[0, 2.2, 0, 6, 4.2, 3.4]] }),
  mailbox: ({ at: [x, z] }) => post(x, z, .95, 4.3, .4, { boxes: [[0, 2.2, 0, 1.9, 4.2, 1.7]] }),
  road_sign: ({ at: [x, z], height }) => post(x, z, .3, height, .06, { boxes: [[0, height / 2, 0, .4, height, .4], [0, height - 1.3, 0, 1.8, 2.5, 1.8]] }),
  garden_gate: ({ line: [a, b], height }) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l,
      half: l / 2, width: .2, tall: height, mass: bulk(l, height, .25), boxes: [[0, height / 2, 0, l, height, .4]] };
  },
  stone_wall: ({ line: [a, b], height }) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, half: l / 2, width: .75, tall: height + .3, mass: bulk(l, height, 1.4) * 2, boxes: [[0, height / 2, 0, l, height, 1.4]] }; },
  welcome_sign: ({ at: [x, z], toward, across, height }) => post(x, z, .4, height, .12, { dx: Math.cos(toward * DEG), dz: Math.sin(toward * DEG), half: across / 2, boxes: [[0, height / 2, 0, across, height, .6]] }),
  tank: (f) => drum(...f.at, f.across, f.top || f.height * 1.05),
  reservoir: (f) => drum(...f.at, f.across, f.height + 3),
  lying_tank: ({ at: [x, z], bearing, long, across, height }) => ({ x, z, dx: Math.sin(bearing * DEG), dz: -Math.cos(bearing * DEG), half: long / 2, width: across / 2, tall: height, mass: bulk(long, across, across), boxes: [[0, height - across / 2, 0, long, across * .9, across * .9], [0, height / 4, 0, long * .75, height / 2, across * .7]] }),
  /** A car meets the pipe or one of the legs. */
  steel_watertower: ({ at: [x, z], legs, leg_rings, across, walk, height }) => {
    const r = leg_rings[0][1] + 1.5, low = walk - 9;
    return post(x, z, r + 2.4, height, 1.5, {
      feet: [{ x, z, half: 2.1, width: 2.1 }, ...legs.map((d) => ({ x: x + Math.sin(d * DEG) * r, z: z - Math.cos(d * DEG) * r, half: 2.4, width: 2.4 }))],
      boxes: [[0, low / 2, 0, r * 1.5, low, r * 1.5], [0, (low + height) / 2, 0, across * .86, height - low, across * .86]],
    });
  },
};

/** Draw them all. Returns what a car can knock loose. */
export function works(m, survey, ground, signs, streets) {
  const features = settled(survey, streets), cuts = new Cuts(m);
  for (const f of features) {
    make[f.type]?.(m, f, ground, signs, features);
    if (thing[f.type]) cuts.take(thing[f.type](f, features));
    else cuts.skip();
  }
  return cuts;
}
