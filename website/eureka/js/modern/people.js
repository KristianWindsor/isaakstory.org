// A few people out on a summer Sunday. They are made up: nobody in Eureka is portrayed.
import { loft } from '../figures.js';
import { LAYER, rgb, shade } from '../kit.js';

const OWN = 1, KEEP = .985, P = LAYER.paint, WHITE = [1, 1, 1];
const SKINS = [0xd3a184, 0xc68f70, 0xe0b496, 0xb98263], HAIR = [0x4a3526, 0x7a5a38, 0xb9b3aa, 0x2b221c, 0xa67c46];
const DENIM = 0x3d4f6b, KHAKI = 0xa8946d, DARK = 0x2b2d33, GRAY = 0x6f7278;

/** Clothes for each kind of person. A shirt takes the color given to that one figure. */
export const OUTFITS = {
  jeans: { legs: DENIM, cap: 0x2f5a35, hair: 0, skin: 0 }, shorts: { legs: KHAKI, bare: true, hair: 2, skin: 1, belly: .1 }, work: { legs: DENIM, sleeves: true, cap: 0xb23a2a, hair: 1, skin: 1 },
  blouse: { legs: DARK, long: true, hair: 1, skin: 2, slim: true }, summer: { legs: 0xe7e2d6, bare: true, tail: true, hair: 4, skin: 0, slim: true }, elder: { legs: GRAY, hair: 2, skin: 2, long: true, slim: true, sleeves: true },
  child: { legs: 0x34465f, bare: true, hair: 1, skin: 2, small: .66 }, girl: { legs: 0x7d4f77, bare: true, tail: true, hair: 4, skin: 2, small: .72, slim: true },
};

/** One figure at the origin, facing +x. */
export function resident(m, { outfit = 'jeans', seated = false, alarmed = false, driving = false, tint = OWN, coat = WHITE, x = 0, y = 0, z = 0 } = {}) {
  const o = OUTFITS[outfit], k = o.small || (o.slim ? .945 : 1), first = m.n, R = (r) => r.map(([a, b, d, w, h]) => [a * k, b * k, d * k, w * k, (h ?? w) * k]), skin = rgb(SKINS[o.skin]), legs = rgb(o.legs), hair = rgb(HAIR[o.hair]), shoe = rgb(o.slim ? 0xd9d5cc : 0x4b4a4b), slim = o.slim ? .88 : 1, b = seated ? -2.72 : 0;
  for (const s of [-1, 1]) {
    if (seated) { loft(m, R([[.05, .2, s * .27, .27, .28], [1.4, .34, s * .33, .23], [1.58, .2, s * .33, .19], [1.75, -1.0, s * .33, .15], [1.72, -1.5, s * .33, .13]]), 8, P, legs, KEEP); loft(m, R([[1.6, -1.55, s * .33, .14, .12], [1.8, -1.62, s * .33, .16, .12], [2.3, -1.6, s * .34, .13, .09]]), 6, P, shoe, KEEP); continue; }
    const tag = [.8, 2.95 * k, s > 0 ? 1 : 0], knee = o.bare ? 1.95 : .34;
    loft(m, R([[0, 3.02, s * .25, .29 * slim, .3], [.01, 2.4, s * .26, .255 * slim, .27], [.02, knee, s * .27, o.bare ? .24 : .165, o.bare ? .25 : .19]]), 8, P, legs, KEEP, { tag });
    if (o.bare) loft(m, R([[.02, 2.0, s * .27, .165, .17], [0, 1.2, s * .28, .15, .165], [0, .34, s * .28, .095, .1]]), 7, P, skin, KEEP, { tag });
    loft(m, R([[-.17, .3, s * .28, .1, .12], [-.1, .14, s * .28, .16, .15], [.24, .13, s * .3, .165, .13], [.55, .08, s * .31, .1, .08]]), 7, P, shoe, KEEP, { tag });
  }
  loft(m, R([[0, 2.6 + b, 0, .58 * slim, .43], [0, 2.95 + b, 0, .57 * slim, .42], [0, 3.3 + b, 0, (.5 + (o.belly || 0)) * slim, .37 + (o.belly || 0)], [0, 3.95 + b, 0, .6 * slim, .4], [0, 4.45 + b, 0, .67 * slim, .37], [-.01, 4.75 + b, 0, .5 * slim, .29], [0, 4.9 + b, 0, .2, .19]]), 12, P, coat, tint);
  for (const s of [-1, 1]) {
    const w = .62 * slim, arm = alarmed ? [[0, 4.58, s * w, .17], [.18, 5.2, s * (w + .5), .13], [.04, 5.9, s * (w + .72), .1], [.02, 6.2, s * (w + .74), .09]] : driving ? [[0, 4.55 + b, s * w, .17], [.55, 3.75 + b, s * (w + .2), .135], [1.45, 3.98 + b, s * (w + .02), .105], [1.72, 4.06 + b, s * w, .09]] : seated ? [[0, 4.55 + b, s * w, .17], [.1, 3.6 + b, s * (w + .2), .135], [.9, 3.35 + b, s * (w - .1), .1], [1.15, 3.32 + b, s * (w - .2), .085]] : [[0, 4.56, s * w, .165], [-.05, 3.72, s * (w + .14), .13], [.06, 2.95, s * (w + .16), .095], [.1, 2.66, s * (w + .14), .09]];
    const tag = seated || driving ? null : [.45, 4.6 * k, s > 0 ? 0 : 1], half = arm[0].map((v, i) => v + (arm[1][i] - v) * .82);
    loft(m, R(o.sleeves ? arm.slice(0, 3) : [arm[0], half]), 8, P, coat, tint, { tag }); loft(m, R(o.sleeves ? arm.slice(2) : [half.map((v, i) => (i === 3 ? v * .82 : v)), ...arm.slice(1)]), 7, P, skin, KEEP, { tag });
  }
  loft(m, R([[0, 4.82 + b, 0, .155], [.03, 5.06 + b, 0, .15], [.09, 5.12 + b, 0, .2, .2], [.07, 5.3 + b, 0, .265, .3], [.04, 5.52 + b, 0, .275, .32], [0, 5.74 + b, 0, .19, .22], [-.01, 5.81 + b, 0, .05, .06]]), 12, P, skin, KEEP);
  loft(m, R([[.36, 5.3 + b, 0, .055, .045], [.42, 5.27 + b, 0, .035, .03]]), 5, P, shade(skin, .93), KEEP);
  loft(m, R([[-.17, (o.long ? 4.78 : 5.16) + b, 0, o.long ? .3 : .22, .16], [-.13, 5.35 + b, 0, .3, .29], [-.03, 5.62 + b, 0, .285, .325], [0, 5.79 + b, 0, .19, .23], [0, 5.86 + b, 0, .05, .06]]), 12, P, hair, KEEP);
  if (o.tail) loft(m, R([[-.3, 5.6 + b, 0, .09], [-.5, 5.42 + b, 0, .12], [-.52, 4.95 + b, 0, .09], [-.46, 4.7 + b, 0, .03]]), 7, P, hair, KEEP);
  if (o.cap) { const c = rgb(o.cap); loft(m, R([[.0, 5.56 + b, 0, .305, .345], [.0, 5.72 + b, 0, .29, .33], [-.01, 5.88 + b, 0, .16, .2], [-.01, 5.92 + b, 0, .03, .04]]), 12, P, c, KEEP); loft(m, R([[.22, 5.6 + b, 0, .24, .03], [.5, 5.6 + b, 0, .21, .025], [.66, 5.575 + b, 0, .1, .02]]), 8, P, shade(c, .85), KEEP); }
  for (let i = first; i < m.n; i++) { m.pos[i * 3] += x; m.pos[i * 3 + 1] += y; m.pos[i * 3 + 2] += z; }
  m.fill?.();
}
