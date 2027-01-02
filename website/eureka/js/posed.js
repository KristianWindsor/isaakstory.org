// People drawn from the historic photographs. The photograph gives each person's
// place, stance, clothes and hat. Faces, colors and exact sizes are illustrative.
// Every figure faces +x with its right hand toward +z. Units are feet.
// players.js moves them. Each limb is marked for it as it is drawn.
import { Figure, loft } from './figures.js';
import { LAYER as L, rgb, shade, lerp, clamp, smooth } from './kit.js';

const COLORS = {
  black: 0x24211f, charcoal: 0x37363a, grey: 0x74706a, pale: 0xa9a294, white: 0xe6dfd0, cream: 0xd8c9a8,
  brown: 0x54402f, tan: 0x937a58, olive: 0x5b5640, navy: 0x2f3542, denim: 0x55657a, blue: 0x66788c,
  rust: 0x7c4a34, plum: 0x4d3a42, straw: 0xc3a468, red: 0xb23a2a, green: 0x2f5a35,
  // Not a color: figures.js tints what is "own" for each person of a crowd, as their coat or dress.
  own: 0xff00ff,
};
const SKIN = 0xc4926f, KEEP = .985, P = L.paint, CLOTH = L.cloth, TAU = Math.PI * 2;
// Closest to the skin, from hip to collar: height, half-width, half-depth, forward.
const TORSO = [[2.72, .5, .37], [3.08, .5, .37], [3.42, .46, .34], [3.76, .51, .365], [4.1, .585, .395],
  [4.38, .62, .39, -.01], [4.57, .585, .35, -.02], [4.7, .45, .28, -.03], [4.81, .27, .22, -.03], [4.9, .175, .185, -.01]];
const ARM = [1, .9];
/** The parts that move by themselves. The left leg and arm come first, the right ones next. */
export const PART = { body: 0, leg: 1, arm: 3, head: 5, hem: 6, wheel: 7 };
/** Everything drawn from here on belongs to this part. */
const part = (m, code) => m.limbs?.push([m.n, code]);
/** Fewer sides for someone far from the camera. */
const round = (m, sides) => m.coarse ? Math.max(6, Math.round(sides * m.coarse)) : sides;

/** "dark grey jacket" gives the color and the last word. */
function words(text) {
  const all = text.split(' '), kind = all.pop(), color = COLORS[all.pop()] ?? COLORS.charcoal;
  return [kind, rgb(color)];
}

/** Cloth wrapped round the body, seen from both sides. Each ring is [height, half-width, half-depth,
 *  forward, from, to]. The angles start at the front and leave a jacket open. */
function wrap(m, rings, color, { from = 0, to = TAU, sides = 18, layer = CLOTH, square = .84, folds = 0, lining = .6 } = {}) {
  const soft = v => Math.sign(v) * Math.abs(v) ** square;
  sides = round(m, sides);
  for (const face of [1, -1]) {
    const first = m.n, tone = face > 0 ? color : shade(color, lining);
    rings.forEach(([y, w, d, x = 0, a0 = from, a1 = to], i) => {
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)];
      const lean = (a[1] + a[2] - b[1] - b[2]) / 2 / ((b[0] - a[0]) || 1);
      for (let k = 0; k <= sides; k++) {
        const t = lerp(a0, a1, k / sides), c = Math.cos(t), s = Math.sin(t);
        const fold = 1 + folds * Math.cos(t * 11), n = [c / d, lean / Math.max(w, d), s / w];
        const l = Math.hypot(...n) * face;
        m.v(x + d * soft(c) * fold, y, w * soft(s) * fold, n[0] / l, n[1] / l, n[2] / l,
          t * w / 8, y / 8, layer, folds ? shade(tone, 1 + 3 * folds * Math.cos(t * 11)) : tone, KEEP);
      }
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
      const p = first + i * (sides + 1) + k, q = p + sides + 1;
      if (face > 0) { m.t(p, q, p + 1); m.t(q, q + 1, p + 1); } else { m.t(p, p + 1, q); m.t(q, p + 1, q + 1); }
    }
  }
  m.fill();
}
/** The torso between two heights, let out by `by`. `open` gives the half-angle of the front opening at a height. */
function body(low, high, by, open) {
  const at = y => {
    const i = clamp(TORSO.findIndex(r => r[0] >= y), 1, TORSO.length - 1), a = TORSO[i - 1], b = TORSO[i], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
    return [y, lerp(a[1], b[1], t) + by, lerp(a[2], b[2], t) + by, lerp(a[3] || 0, b[3] || 0, t)];
  };
  return [low, ...TORSO.map(r => r[0]).filter(y => y > low + .03 && y < high - .03), high].map(y => {
    const r = at(y), gap = open ? open(y) : 0;
    return [...r, gap, TAU - gap];
  });
}
const ball = (m, x, y, z, w, h, d, color, layer = P) => loft(m, [[x - d, y, z, w * .3, h * .3], [x - d * .6, y, z, w * .8, h * .8],
  [x, y, z, w, h], [x + d * .6, y, z, w * .8, h * .8], [x + d, y, z, w * .3, h * .3]], 8, layer, color, KEEP);
const bar = (m, a, b, w, color, h = w, layer = P) => { m.beam(a, b, w, layer, shade(color, 1), h); keep(m, m.n - 24); };
function keep(m, first) { for (let i = Math.max(0, first); i < m.n; i++) if (m.col[i * 4 + 3] === 255) m.col[i * 4 + 3] = 251; m.fill(); }

/** Flat or curled hat brim. Front angles only for the peak of a cap. */
function brim(m, y, inner, outer, color, { curl = 0, droop = 0, from = 0, to = TAU, x = 0 } = {}) {
  const n = round(m, 20), edge = (t, r) => [x + Math.cos(t) * r[1], y, Math.sin(t) * r[0]];
  for (let k = 0; k < n; k++) {
    const q = [k, k + 1].map(i => lerp(from, to, i / n)), a = edge(q[0], inner), b = edge(q[1], inner);
    const out = q.map(t => { const p = edge(t, outer); p[1] += curl * Math.sin(t) ** 2 - droop * Math.abs(Math.cos(t)); return p; });
    const uv = [[0, 0], [.3, 0], [.3, .3], [0, .3]], quad = [a, b, out[1], out[0]];
    m.face(quad, uv, CLOTH, color, KEEP);
    m.face(quad.map(p => [p[0], p[1] - .035, p[2]]).reverse(), uv, CLOTH, shade(color, .55), KEEP);
  }
  m.fill();
}
function hat(m, text, hair) {
  const [kind, c] = words(text), dome = (rings, color = c, x = 0) => loft(m, rings.map(([y, w, d]) => [x, y, 0, w, d]), 16, CLOTH, color, KEEP);
  const band = () => wrap(m, [[5.53, .292, .342], [5.62, .29, .34]], shade(c, .45), { sides: 16 });
  if (kind === 'bowler') {
    dome([[5.5, .28, .33], [5.66, .285, .335], [5.8, .265, .31], [5.91, .19, .23], [5.95, .06, .07]]); band();
    brim(m, 5.52, [.27, .32], [.41, .47], c, { curl: .085, droop: .015 });
  } else if (kind === 'brim' || kind === 'wide') {
    const w = kind === 'wide' ? .19 : 0;
    dome([[5.5, .285, .335], [5.72, .27, .32], [5.92 - w * .4, .225, .29], [5.97 - w * .4, .13, .21], [5.93 - w * .4, .05, .12]]); band();
    brim(m, 5.53, [.27, .32], [.47 + w, .52 + w], c, { curl: .05, droop: .05 });
  } else if (kind === 'visor' || kind === 'cap') {
    const soft = kind === 'cap';
    dome(soft ? [[5.44, .275, .325], [5.55, .31, .355], [5.66, .315, .36], [5.75, .22, .26], [5.77, .05, .05]] :
      [[5.44, .285, .335], [5.57, .29, .34], [5.62, .345, .385], [5.71, .35, .39], [5.75, .2, .24]], c, soft ? -.03 : 0);
    brim(m, 5.47, [.26, .31], [.36, .53], shade(c, .7), { from: -1.15, to: 1.15, droop: .09 });
  } else if (kind === 'ball') { // a baseball cap: a rounded crown of six panels and a curved bill
    dome([[5.44, .272, .322], [5.55, .282, .332], [5.64, .264, .312], [5.71, .205, .245], [5.755, .11, .13], [5.775, .02, .02]], c, -.015);
    brim(m, 5.47, [.262, .312], [.31, .58], shade(c, .9), { from: -1.05, to: 1.05, droop: .07, curl: -.06 });
  } else if (kind === 'flaps') {
    dome([[5.4, .29, .335], [5.56, .305, .35], [5.76, .285, .33], [5.84, .13, .16]]);
    wrap(m, [[5.02, .22, .2, -.02, .95, TAU - .95], [5.2, .275, .3, -.02, .95, TAU - .95], [5.46, .3, .345, 0, .95, TAU - .95]], shade(c, .82));
    brim(m, 5.5, [.28, .33], [.33, .49], shade(c, .86), { from: -1.1, to: 1.1, droop: .05 });
  } else if (kind === 'fur') dome([[5.4, .32, .37], [5.52, .37, .42], [5.74, .37, .42], [5.87, .25, .3], [5.9, .06, .06]]);
  else if (kind === 'sailor') {
    dome([[5.48, .28, .33], [5.6, .28, .33], [5.7, .22, .27], [5.73, .06, .06]]); brim(m, 5.5, [.27, .32], [.37, .42], c, { curl: .03 });
  }
  return hair;
}

// The head from under the jaw to the crown: [forward, height, half-width, half-depth].
const SKULL = [[.09, 4.9, .09, .1], [.085, 4.945, .145, .165], [.065, 5.05, .19, .225], [.045, 5.18, .222, .262], [.02, 5.36, .24, .295], [0, 5.52, .235, .295],
  [-.01, 5.64, .185, .235], [-.015, 5.71, .06, .07]];
/** A point on the head `y` feet up and `a` radians round from the front toward +z, `lift` feet out, and the way out there: [x, y, z, nx, ny, nz]. */
function scalp(y, a, lift = 0) {
  let i = 1; while (i < SKULL.length - 1 && SKULL[i][1] < y) i++;
  const p = SKULL[i - 1], q = SKULL[i], h = q[1] - p[1], t = clamp((y - p[1]) / h, 0, 1), c = Math.cos(a), s = Math.sin(a);
  const x = lerp(p[0], q[0], t), w = lerp(p[2], q[2], t), d = lerp(p[3], q[3], t), dx = (q[0] - p[0]) / h, dw = (q[2] - p[2]) / h, dd = (q[3] - p[3]) / h;
  // the way out is across both the ring and the slope from ring to ring
  let nx = w * c, ny = -(dx + dd * c) * w * c - dw * s * d * s, nz = d * s; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  return [x + d * c + nx * lift, y + ny * lift, w * s + nz * lift, nx, ny, nz];
}
/** Hair lying on the head, `thick(y, a)` feet deep, over heights y0 to y1 and angles a0 to a1. Only where it grows is it drawn, and at its edges
 *  it thins to nothing and takes the color of the skin below, so that the line where it starts is soft. */
function shock(m, y0, y1, a0, a1, thick, color, skin, rows, cols) {
  rows = round(m, rows); cols = round(m, cols); m.fill?.(); const o = m.n, deep = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const y = lerp(y0, y1, i / rows), a = lerp(a0, a1, j / cols), d = Math.max(0, thick(y, a)), [x, yy, z, nx, ny, nz] = scalp(y, a, .003 + d), k = smooth(0, .012, d);
    const c = shade(color, .92 + .16 * Math.sin(a * 9 + y * 40) * k).map((v, q) => lerp(skin[q], v, k));
    m.v(x, yy, z, nx, ny, nz, j / cols * .3, i / rows * .3, CLOTH, c, KEEP); deep.push(d);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const p = o + i * (cols + 1) + j, q = p + cols + 1;
    if (Math.max(deep[p - o], deep[p + 1 - o], deep[q - o], deep[q + 1 - o]) > .001) { m.t(p, q, p + 1); m.t(q, q + 1, p + 1); }
  }
  m.fill?.();
}
/** Skull, features, hair and hat about the neck. `turn` is the head's turn toward its right. */
function head(m, o) {
  const skin = rgb(o.skin ?? SKIN), hair = words((o.hair || 'brown') + ' hair')[1], dark = rgb(0x2b211b);
  const coarse = m.coarse; m.coarse = coarse && Math.max(coarse, .9); // a face is worth its sides even far off
  loft(m, SKULL.map(([x, y, w, d]) => [x, y, 0, w, d]), 16, P, skin, KEEP);
  m.coarse = coarse;
  const nose = o.woman ? .8 : 1; // a woman's is smaller
  loft(m, [[.305, 5.4, 0, .03, .02], [.3 + .035 * nose, 5.31, 0, .036 * nose, .035], [.3 + .06 * nose, 5.25, 0, .05 * nose, .04 * nose], [.31, 5.2, 0, .035, .025]], 7, P, shade(skin, 1.02), KEEP);
  if (!m.coarse) for (const s of [-1, 1]) {
    ball(m, .264, 5.37, s * .098, .042, .019, .03, rgb(0xc9bba8)); ball(m, .28, 5.369, s * .098, .02, .018, .022, dark);
    bar(m, [.302, 5.435, s * .045], [.268, 5.435, s * .16], .03, shade(hair, .8), .022);
  }
  for (const s of [-1, 1]) if (m.coarse) loft(m, [[-.045, 5.29, s * .243, .02, .04], [-.02, 5.29, s * .243, .045, .075], [.005, 5.29, s * .243, .02, .04]], 6, P, shade(skin, .92), KEEP);
    else ball(m, -.02, 5.29, s * .243, .025, .075, .045, shade(skin, .92)); // short hair leaves the ears showing
  if (!m.coarse) bar(m, [.302, 5.098, -.062], [.302, 5.098, .062], .014, shade(skin, .58));
  else if (m.eyes) for (const s of [-1, 1]) loft(m, [[.255, 5.37, s * .098, .012, .01], [.275, 5.37, s * .098, .03, .022], [.29, 5.37, s * .098, .012, .01]], 6, P, dark, KEEP, { across: [0, 0, 1] }); // the everyday town's people keep their eyes in less detail
  const beard = o.beard || '', whiskers = shade(hair, .9);
  // A full beard is trimmed: short on the cheeks up to the sideburns, fuller at the chin. A moustache covers the upper lip.
  if (beard === 'full') shock(m, 4.86, 5.36, -1.62, 1.62, (y, a) => {
    const side = Math.abs(a), rim = 5.13 + .2 * smooth(.3, 1.3, side);
    return (.03 + .075 * (1 - smooth(4.92, 5.14, y)) + .03 * (1 - smooth(0, .9, side)) * (1 - smooth(4.95, 5.1, y))) * (1 - smooth(rim - .06, rim, y)) * (1 - smooth(1.38, 1.6, side));
  }, whiskers, skin, 10, 20);
  if (beard === 'goatee') shock(m, 4.88, 5.12, -.7, .7, (y, a) => .06 * (1 - smooth(.3, .65, Math.abs(a))) * (1 - smooth(5.04, 5.11, y)), whiskers, skin, 5, 8);
  if (/moustache|goatee|full/.test(beard)) shock(m, 5.08, 5.21, -.95, .95, (y, a) => {
    const side = Math.abs(a), mid = 5.16 - .05 * smooth(.3, .9, side); // it droops a little toward the corners of the mouth
    return .038 * (1 - smooth(.55, .92, side)) * Math.max(0, 1 - ((y - mid) / .045) ** 2);
  }, whiskers, skin, 5, 12);
  if (o.woman) {
    // Hair pinned up: full over the temples and back from the brow, in a knot at the back, unless `hairdo` says `long` (to the shoulders) or `tail` (a ponytail).
    shock(m, 5.1, 5.715, -Math.PI, Math.PI, (y, a) => {
      const side = Math.abs(a), line = 5.55 - .1 * smooth(.35, 1.0, side) - .12 * smooth(1.05, 1.5, side) - .18 * smooth(1.9, 2.6, side);
      return (.04 + .06 * smooth(5.42, 5.64, y) * (1 - smooth(1.2, 2.6, side))) * smooth(line, line + .05, y);
    }, hair, skin, 10, 24);
    if (o.hairdo === 'long') wrap(m, [[4.62, .27, .14, -.16, 1.75, TAU - 1.75], [4.85, .3, .2, -.12, 1.5, TAU - 1.5], [5.1, .29, .27, -.08, 1.2, TAU - 1.2], [5.3, .28, .3, -.04, 1.1, TAU - 1.1]], hair, { sides: 12 });
    else if (o.hairdo === 'tail') loft(m, [[-.27, 5.5, 0, .07], [-.38, 5.36, 0, .085], [-.4, 5.05, 0, .075], [-.34, 4.78, 0, .03]], 7, CLOTH, hair, KEEP);
    else ball(m, -.27, 5.6, 0, .17, .15, .14, shade(hair, .94), CLOTH);
  } else shock(m, 5.12, 5.715, -Math.PI, Math.PI, (y, a) => { // short at the back and sides, fuller on top
    const side = Math.abs(a), line = 5.5 - .07 * smooth(.55, 1.15, side) - .06 * smooth(1.2, 1.65, side) - .2 * smooth(1.9, 2.7, side);
    return (.018 + .032 * smooth(5.45, 5.62, y)) * smooth(line, line + .04, y);
  }, hair, skin, 10, 24);
  if (o.hat) hat(m, o.hat, hair);
}

/** Bend an arm of fixed length from shoulder to wrist. `pole` says which way the elbow points. */
function elbow(a, b, pole) {
  const v = b.map((q, i) => q - a[i]), d = Math.hypot(...v), limit = (ARM[0] + ARM[1]) * .995;
  if (d > limit) b = a.map((q, i) => q + v[i] * limit / d);
  const l = Math.min(d, limit), u = v.map(q => q / d), t = (ARM[0] ** 2 - ARM[1] ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, ARM[0] ** 2 - t * t));
  const k = pole.reduce((n, q, i) => n + q * u[i], 0), p = pole.map((q, i) => q - u[i] * k), n = Math.hypot(...p) || 1;
  return [a.map((q, i) => q + u[i] * t + p[i] / n * h), b];
}
// Wrist, elbow direction and fingers, with z outward from the body.
const POSES = {
  down: [[.1, 2.95, .71], [-1, -.1, .35], [.05, -1, -.08]], fist: [[.2, 2.95, .86], [-1, -.1, .5], [.12, -.6, -.1]],
  hip: [[.13, 3.3, .57], [-.3, -.1, 1], [.6, -.35, -.35]], pocket: [[.2, 2.95, .5], [-.55, -.1, 1], null],
  folded: [[.52, 3.3, .2], [-.25, -.4, 1], [.15, -.1, -1]], chin: [[.44, 4.56, .2], [.25, -1, .55], [.05, .75, -.45]],
  lap: [[1, 3.42, .22], [-.3, -.4, 1], [.8, -.1, -.4]], reins: [[1.12, 3.78, .3], [-.3, -.6, .8], [.9, .1, -.25]],
};
function arm(m, s, pose, sleeve, cuff, width, bare, short = false, tone = SKIN) {
  const skin = rgb(tone), shoulder = [-.02, 4.5, s * .6];
  let [wrist, pole, hand] = Array.isArray(pose) ? [pose, [-.35, -1, s * .5], null] : POSES[pose].map((q, i) => q && [q[0], q[1], q[2] * s]);
  let mid; [mid, wrist] = elbow(shoulder, wrist, pole);
  const along = wrist.map((q, i) => q - mid[i]), l = Math.hypot(...along);
  if (!hand && Array.isArray(pose)) hand = along;
  const at = (a, b, t) => a.map((q, i) => lerp(q, b[i], t)), across = Math.abs(along[2]) > l * .8 ? [1, 0, 0] : [0, 0, 1];
  const ring = (p, r, q = r) => [...p, r, q], w = width;
  if (short) {
    loft(m, [ring([shoulder[0], shoulder[1] + .1, shoulder[2] - s * .14], .12 + w, .15 + w), ring(shoulder, .185 + w, .2 + w), ring(at(shoulder, mid, .45), .17 + w, .18 + w), ring(at(shoulder, mid, .5), .14, .15)], 10, CLOTH, sleeve, KEEP, { across });
    loft(m, [ring(at(shoulder, mid, .4), .125, .13), ring(mid, .112, .118), ring(at(mid, wrist, .5), .1, .105), ring(at(mid, wrist, .93), .078, .082)], 8, P, skin, KEEP, { across });
  } else loft(m, [ring([shoulder[0], shoulder[1] + .1, shoulder[2] - s * .14], .12 + w, .15 + w), ring(shoulder, .185 + w, .2 + w), ring(at(shoulder, mid, .5), .165 + w, .175 + w),
    ring(mid, .142 + w, .15 + w), ring(at(mid, wrist, .5), .128 + w, .135 + w), ring(at(mid, wrist, .93), .105 + w, .112 + w)], 10, CLOTH, sleeve, KEEP, { across });
  if (cuff && !short) loft(m, [ring(at(mid, wrist, .88), .098, .105), ring(wrist, .096, .102)], 9, P, cuff, KEEP, { across });
  // A hand in a pocket is still there, so that it can come out.
  const seen = hand ? 1 : .01;
  hand ??= [0, -1, 0];
  const u = hand.map(q => q / Math.hypot(...hand)), tip = t => wrist.map((q, i) => q + u[i] * t * seen), c = bare || skin, skinned = (p, r, q = r) => ring(p, r * seen, q * seen);
  loft(m, [skinned(at(mid, wrist, .9), .07), skinned(tip(.02), .068, .06), skinned(tip(.15), .1, .055), skinned(tip(.28), .095, .05), skinned(tip(.4), .05, .032)], 9, P, c, KEEP, { across });
  const side = [u[1] * .4 + .5, .1, -u[1] * .15 * s], thumb = tip(.1).map((q, i) => q + side[i] * .12 * seen);
  loft(m, [skinned(tip(.05), .035), skinned(thumb, .036), skinned(thumb.map((q, i) => q + u[i] * .13 * seen), .022)], 6, P, c, KEEP, { across });
}

function legs(m, o, color, seat, shorts = false) {
  const wide = o.feet ?? .27, shoe = rgb(COLORS[o.shoes] ?? COLORS.black), skin = rgb(o.skin ?? SKIN);
  loft(m, [[0, 2.74, 0, .3, .2], [0, 2.88, 0, .47, .335], [0, 3.2, 0, .5, .368], [0, 3.5, 0, .485, .36]], 18, CLOTH, color, KEEP);
  for (const s of [-1, 1]) {
    const step = s * (o.step || 0), z = s * wide;
    if (!seat) part(m, PART.leg + (s > 0));
    if (o.astride) { // down the flanks of a horse, each foot in a stirrup
      loft(m, [[0, 2.98, s * .3, .3, .28], [.28, 2.75, s * .83, .26, .24], [.74, 2.1, s * 1.06, .21, .2], [.5, 1.6, s * 1.12, .18, .17], [.33, .86, s * 1.1, .14, .14]], 10, CLOTH, color, KEEP);
      loft(m, [[.19, .88, s * 1.1, .16, .16], [.43, .84, s * 1.1, .17, .15], [.88, .85, s * 1.1, .11, .08]], 8, P, shoe, KEEP);
      continue;
    }
    if (seat) {
      loft(m, [[-.05, 2.95, s * .25, .3, .27], [.75, 3.02, s * .32, .26, .24], [1.42, 3.02, s * .36, .2, .2], [1.52, 2.7, s * .36, .185, .19],
        [1.56, 1.72, s * .37, .15, .16]], 10, CLOTH, color, KEEP);
      loft(m, [[1.42, 1.7, s * .37, .13, .13], [1.6, 1.55, s * .37, .14, .12], [1.98, 1.5, s * .4, .13, .08], [2.12, 1.49, s * .4, .05, .04]], 9, P, shoe, KEEP);
      continue;
    }
    if (shorts) { // to the knee, and bare below
      loft(m, [[0, 3.08, s * .23, .27, .33], [0, 2.78, s * .245, .28, .345], [.02 + step * .4, 2.2, lerp(s * .25, z, .45), .25, .28], [.04 + step * .6, 1.78, lerp(s * .25, z, .68), .23, .25]], 12, CLOTH, color, KEEP);
      loft(m, [[.04 + step * .6, 1.85, lerp(s * .25, z, .68), .15, .16], [.05 + step * .7, 1.55, lerp(s * .25, z, .75), .14, .15], [step * .85, 1.05, lerp(s * .25, z, .92), .135, .15], [step * .9, .55, z, .095, .1], [step, .2, z * 1.02, .08, .09]], 9, P, skin, KEEP);
    } else loft(m, [[0, 3.08, s * .23, .27, .33], [0, 2.78, s * .245, .28, .345], [.02 + step * .4, 2.2, lerp(s * .25, z, .45), .24, .27], [.05 + step * .7, 1.55, lerp(s * .25, z, .75), .2, .215],
      [step * .9, .8, z, .175, .195], [step, .2, z * 1.02, .165, .19]], 12, CLOTH, color, KEEP);
    loft(m, [[step - .2, .1, z, .1, .09], [step - .1, .16, z, .14, .15], [step + .14, .16, z + s * .02, .14, .145], [step + .4, .105, z + s * .06, .15, .095],
      [step + .6, .08, z + s * .08, .125, .07], [step + .69, .06, z + s * .085, .05, .04]], 10, P, shoe, KEEP);
  }
  part(m, PART.body);
}

/** Dress someone. See scenes.json for the vocabulary. */
function dress(m, o, hands) {
  const [legKind, legColor] = words(o.legs || 'charcoal trousers'), shirt = words((o.shirt || 'white') + ' shirt')[1];
  const [coatKind, coat] = o.coat ? words(o.coat) : [], seat = !!o.seated;
  loft(m, TORSO.filter(r => r[0] > 3.3).map(([y, w, d, x = 0]) => [x, y, 0, w, d]), 18, CLOTH, shirt, KEEP);
  loft(m, [[-.03, 4.72, 0, .19, .2], [0, 4.86, 0, .15, .16], [.03, 5.04, 0, .145, .16]], 12, P, shade(rgb(o.skin ?? SKIN), .93), KEEP);
  if (o.collar !== 'none') loft(m, [[-.02, 4.8, 0, .19, .2], [.005, 4.93, 0, .165, .18]], 12, P, shade(shirt, 1.05), KEEP);
  if (legKind === 'skirt' && seat) { // over the lap and down from the knees, the shoes showing below
    legs(m, o, rgb(COLORS.black), true);
    loft(m, [[-.12, 3.02, 0, .6, .3], [.7, 3.06, 0, .63, .28], [1.42, 3.0, 0, .65, .26], [1.6, 2.82, 0, .65, .2]], 18, CLOTH, legColor, KEEP);
    loft(m, [[1.58, 2.95, 0, .65, .2], [1.66, 2.25, 0, .67, .23], [1.7, 1.72, 0, .65, .22]], 18, CLOTH, legColor, KEEP);
  } else if (legKind === 'skirt') {
    part(m, PART.hem);
    wrap(m, [[.95, .92, .86], [1.3, .84, .77], [2.1, .67, .6], [2.8, .55, .47], [3.3, .47, .37], [3.5, .43, .33]], legColor, { sides: 40, folds: .022 });
    for (const s of [-1, 1]) loft(m, [[-.02, 1.3, s * .2, .13, .14], [0, .5, s * .2, .105, .12], [0, .2, s * .2, .11, .15], [.32, .1, s * .22, .1, .08], [.5, .07, s * .23, .04, .04]], 9, P, rgb(COLORS.black), KEEP);
    part(m, PART.body);
  } else legs(m, o, legColor, seat, legKind === 'shorts');
  if (legKind === 'overalls') {
    wrap(m, body(3.3, 4.32, .035).map(r => [r[0], r[1], r[2], r[3], -.95, .95]), legColor, { sides: 12 });
    wrap(m, body(3.3, 3.62, .035), legColor);
    for (const s of [-1, 1]) for (const [a, b] of [[[.4, 4.3, .27], [.27, 4.68, .32]], [[.27, 4.68, .32], [-.05, 4.76, .36]], [[-.05, 4.76, .36], [-.38, 4.4, .24]], [[-.38, 4.4, .24], [-.43, 3.55, .08]]])
      bar(m, [a[0], a[1], a[2] * s], [b[0], b[1], b[2] * s], .13, shade(legColor, .9), .035, CLOTH);
  }
  if (o.braces) for (const s of [-1, 1]) for (const [a, b] of [[[.38, 3.45, .22], [.415, 4.15, .25]], [[.415, 4.15, .25], [.25, 4.66, .32]], [[.25, 4.66, .32], [-.06, 4.75, .34]], [[-.06, 4.75, .34], [-.4, 4.2, .18]], [[-.4, 4.2, .18], [-.38, 3.45, .06]]])
    bar(m, [a[0], a[1], a[2] * s], [b[0], b[1], b[2] * s], .085, rgb(COLORS.cream), .03);
  if (o.vest) {
    const vest = words(o.vest + ' vest')[1];
    wrap(m, body(3.12, 4.72, .028, y => y < 4.02 ? 0 : lerp(0, .62, clamp((y - 4.02) / .62, 0, 1))), vest);
    if (!m.coarse) for (let i = 0; i < 4; i++) ball(m, .415 + i * .016, 3.35 + i * .19, 0, .022, .022, .016, shade(vest, .5)); // too small to see from the street
  }
  if (o.chain) for (let i = 0; i < 6; i++) { const q = t => [.455 + .02 * Math.sin(t * Math.PI), 3.72 - .17 * Math.sin(t * Math.PI), lerp(.03, .3, t)]; bar(m, q(i / 6), q((i + 1) / 6), .022, rgb(0xb89550)); }
  if (o.tie === 'bow') for (const s of [-1, 1]) loft(m, [[.215, 4.82, s * .015, .022, .02], [.22, 4.825, s * .075, .05, .022], [.2, 4.83, s * .13, .048, .018]], 6, P, rgb(COLORS.black), KEEP, { across: [0, 1, 0] });
  else if (o.tie) { const c = words(o.tie + ' tie')[1]; ball(m, .21, 4.81, 0, .042, .042, .025, c); bar(m, [.24, 4.79, 0], [.425, 4.2, 0], .085, c, .022); }
  // Coats hang from the shoulders and stay open unless buttoned.
  let cloth = shirt, width = o.shirtOnly ? 0 : .01, cuff = null;
  const lapels = (top, y0, gap, color) => { for (const s of [-1, 1]) wrap(m, body(y0, top, .085).map(r => { const g = gap(r[0]), w = .34 * Math.sin(clamp((r[0] - y0) / (top - y0), 0, 1) * Math.PI * .82 + .12); return s > 0 ? [r[0], r[1], r[2], r[3], g - .03, g + w] : [r[0], r[1], r[2], r[3], TAU - g - w, TAU - g + .03]; }), color, { sides: 5 }); };
  if (coatKind && !seat) part(m, PART.hem);
  if (coatKind === 'jacket' || coatKind === 'blouse') {
    const buttoned = o.buttoned, open = o.open ?? .42;
    const gap = y => buttoned && coatKind === 'blouse' ? 0 : buttoned ? y < 3.1 ? lerp(.3, 0, clamp((y - 2.3) / .8, 0, 1)) : y < 4.15 ? 0 : lerp(0, .6, clamp((y - 4.15) / .55, 0, 1)) : lerp(open + .12, open, clamp((y - 2.3) / 1.1, 0, 1)) + (y > 4.3 ? (y - 4.3) * .55 : 0);
    const skirt = coatKind === 'blouse' ? [] : seat ? [[2.86, .6, .45, 0, gap(2.8), TAU - gap(2.8)]] : [[2.3, .6, .47, -.02, gap(2.3), TAU - gap(2.3)], [2.72, .59, .45, -.01, gap(2.72), TAU - gap(2.72)]];
    wrap(m, [...skirt, ...body(coatKind === 'blouse' ? 3.36 : 3.02, 4.84, .062, gap)], coat);
    if (coatKind === 'jacket') lapels(4.84, buttoned ? 4.1 : 3.62, gap, shade(coat, 1.13));
    else wrap(m, [[4.55, .62, .4, -.03, .5, TAU - .5], [4.7, .5, .34, -.03, .55, TAU - .55], [4.86, .22, .23, -.01, .7, TAU - .7]], shade(coat, 1.15));
    if (buttoned && !m.coarse) for (let i = 0; i < 3; i++) ball(m, .455 + .008 * i, 3.3 + i * .33, .03, .026, .026, .018, shade(coat, .5));
    cloth = coat; width = .035; cuff = shade(shirt, 1.03);
  } else if (coatKind === 'overcoat') {
    // A long double-breasted coat with a broad collar, which the hunters wear in fleece.
    const hem = o.hem ?? 1, collar = o.fleece ? rgb(0xd3c7a9) : shade(coat, 1.18), skirt = [[hem, .66, .63, .02], [(hem + 2.9) / 2, .61, .55, .01], [2.9, .59, .48], [3.3, .57, .45]];
    wrap(m, [...skirt, ...body(3.62, 4.84, .105, () => 0)], coat, { sides: 24 });
    const front = [[hem, .7], [2.9, .505], [3.6, .485], [4.1, .53], [4.28, .52]];
    for (let i = 0; i + 1 < front.length; i++) bar(m, [front[i][1] - .02, front[i][0], .13], [front[i + 1][1] - .02, front[i + 1][0], .13], .035, shade(coat, .72), .05);
    for (const s of [-1, 1]) for (const y of [2.45, 2.95, 3.45, 3.95]) ball(m, lerp(.6, .5, clamp((y - 2.2) / 1.2, 0, 1)), y, s * .17, .048, .048, .025, rgb(0xb7ab92));
    wrap(m, [[4.12, .3, .52, .02, -.62, .62], [4.2, .5, .53, .01, -1.05, 1.05]], shade(coat, .95), { sides: 10 });
    for (const s of [-1, 1]) {
      const turn = r => s > 0 ? r : [r[0], r[1], r[2], r[3], TAU - r[5], TAU - r[4]];
      wrap(m, [[4.16, .56, .575, .02, .1, .5], [4.3, .74, .57, .01, .12, 1.25], [4.45, .8, .55, -.02, .16, Math.PI], [4.62, .72, .5, -.03, .22, Math.PI], [4.78, .5, .4, -.03, .32, Math.PI],
        [4.93, .31, .32, -.03, .55, Math.PI], [5, .24, .26, -.03, .8, Math.PI]].map(turn), collar, { sides: 14, lining: .8 });
      for (const y of [2.85]) bar(m, [.42, y, s * .4], [.32, y - .06, s * .56], .05, shade(coat, .7), .14);
    }
    loft(m, [[.02, 4.75, 0, .22, .23], [.03, 4.97, 0, .19, .21]], 12, CLOTH, rgb(COLORS.brown), KEEP);
    cloth = coat; width = .085;
  }
  part(m, PART.body);
  if (o.shawl) wrap(m, [[3.52, .72, .56, .02, .1, TAU - .1], [3.9, .78, .55, .02, .16, TAU - .16], [4.3, .76, .5, 0, .2, TAU - .2], [4.6, .6, .42, -.02, .28, TAU - .28], [4.78, .36, .32, -.03, .36, TAU - .36], [4.92, .22, .24, -.02, .5, TAU - .5]],
    words(o.shawl + ' shawl')[1], { sides: 26, folds: .012 });
  if (o.robe) loft(m, [[-.05, 3.2, 0, .62, .3], [.6, 3.28, 0, .7, .32], [1.4, 3.28, 0, .72, .3], [1.75, 2.9, 0, .72, .28], [1.85, 2.2, 0, .74, .2], [1.86, 1.75, 0, .72, .08]], 14, CLOTH, words(o.robe + ' robe')[1], KEEP);
  const relaxed = m.limbs && !seat && !o.holds && new Figure();
  if (relaxed) relaxed.coarse = m.coarse;
  hands.forEach((pose, i) => {
    const first = m.n, draw = (m, pose) => arm(m, i ? 1 : -1, pose, cloth, cuff, width, o.gloves ? rgb(COLORS[o.gloves]) : null, o.short && !coatKind, o.skin);
    part(m, o.pushes ? PART.body : PART.arm + i);
    draw(m, pose);
    // The same arm hanging down, or pushing a carriage, for whoever walks away from the photograph. Someone who holds on to something keeps hold of it.
    if (relaxed && !o.holds) { const from = relaxed.n; draw(relaxed, o.pushes ? 'reins' : 'down'); m.eased.push({ first, count: m.n - first, from, relaxed }); }
  });
  part(m, PART.body);
}

/** Move everything drawn since vertex `first`: scale, turn about y, then shift. */
export function place(m, first, { x = 0, y = 0, z = 0, turn = 0, scale = 1, about = [0, 0, 0] }) {
  const c = Math.cos(turn), s = Math.sin(turn), [ax, ay, az] = about;
  for (let i = first; i < m.n; i++) {
    const p = i * 3, n = i * 4, a = (m.pos[p] - ax) * scale, b = (m.pos[p + 1] - ay) * scale, d = (m.pos[p + 2] - az) * scale;
    m.pos[p] = ax + a * c - d * s + x; m.pos[p + 1] = ay + b + y; m.pos[p + 2] = az + a * s + d * c + z;
    const u = m.nor[n], v = m.nor[n + 2]; m.nor[n] = u * c - v * s; m.nor[n + 2] = u * s + v * c;
  }
}

/** A bass drum carried on a strap. Its broad head faces the side of
 *  the player, as in the view from the Knickerbocker Hotel. */
function bassDrum(m) {
  const leather = rgb(0x493629), wood = rgb(0x905237), skin = rgb(0xece0bc);
  const shell = (a, b, radius, color) => loft(m, [[1.84, 3.15, a, radius], [1.84, 3.15, b, radius]], 24, P, color, KEEP, { across: [1, 0, 0] });
  shell(-.59, .59, 1.33, wood);
  for (const d of [-1, 1]) {
    shell(.55 * d, .66 * d, 1.42, leather);
    shell(.66 * d, .68 * d, 1.3, skin);
    m.beam([-.06, 4.72, d * .45], [1.56, 4.4, d * .58], .12, P, leather);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, x = 1.84 + Math.cos(a) * 1.36, y = 3.15 + Math.sin(a) * 1.36;
    m.beam([x, y, -.63], [x, y, .63], .055, P, skin);
  }
}

/** Draw one person standing at the origin and facing +x. `tall` leaves out the hat. */
export function sitter(m, o, hands = o.hands || ['down', 'down'], look = 0) {
  const first = m.n, tall = o.tall || 5.6, big = tall < 3.9 ? 1.24 : tall < 4.9 ? 1.1 : 1, scale = tall / (4.94 + .77 * big);
  dress(m, o, hands);
  if (o.drum) { part(m, PART.body); bassDrum(m); }
  const top = m.n;
  part(m, PART.head);
  head(m, o);
  part(m, PART.body);
  place(m, top, { turn: look, scale: big, about: [0, 4.9, 0] });
  place(m, first, { scale, y: o.seated ? -2.62 * scale : 0 });
  m.fill();
  return scale;
}
