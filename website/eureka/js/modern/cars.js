// The cars of 2026. The Kia is a new K5: 193.1 by 73.2 by 56.9 inches on a 112.2 inch wheelbase, with the lamps it has had since the 2025 model.
// The others are plain types common in the county, with no particular maker's badge, and one made-up supercar. Shapes and paint are illustrative.
import * as THREE from 'three';
import { Shell, skin, wheel } from './bodies.js';
import { Sheet, bodyMaterial } from './paintwork.js';

const both = (pts) => [...pts, ...pts.slice().reverse().map(([a, b]) => [a, -b])]; // a half outline in plan, completed across the middle
const across = (pts) => [...pts, ...pts.slice().reverse().map(([a, b]) => [-a, b])]; // the same for the front and rear views

const K5 = {
  name: 'k5', cab: { cowl: [3.1, 3.17], head: [.72, 4.5], eye: [-.42, 3.93], side: 1.2 },
  long: [-8.27, 7.83], tall: 4.74, across: 6.1, axles: [4.675, -4.675], track: 2.6, exhaust: [[-1.15, .62], [1.15, .62]], flare: .055, lean: .24, inset: .29, square: 3.4, bow: [.82, .52], pillar: .5,
  wheel: { radius: 1.095, width: .77, rim: .775, spokes: 5, style: 'twin' },
  top: [[-7.95, 3.49], [-7.3, 3.5], [-6.6, 3.53], [-6.2, 3.62], [-4.6, 4.17], [-3, 4.57], [-1.6, 4.71], [-.5, 4.74], [.4, 4.65], [1.1, 4.43], [2.1, 3.88], [3.2, 3.27], [3.55, 3.15], [4.6, 3.03], [5.8, 2.84], [6.8, 2.6], [7.35, 2.4]],
  belt: [[-7.95, 3.3], [-6.5, 3.4], [-4.5, 3.42], [-2, 3.31], [1, 3.17], [2.8, 3.08], [4.7, 2.87], [6.2, 2.62], [7.35, 2.2]],
  wide: [[-7.95, 2.7], [-7.2, 2.92], [-5.5, 3.0], [-2, 3.02], [2, 3.01], [4.7, 2.99], [6.2, 2.93], [7, 2.8], [7.35, 2.62]],
  sill: [[-7.95, .92], [-7, .8], [-5.9, .6], [-3, .52], [3, .5], [6, .55], [7.35, .5]],
  nose: [[.5, .26], [1, .42], [1.6, .48], [2.1, .33], [2.4, 0]],
  tail: [[.9, 0], [1.4, -.22], [2, -.32], [2.7, -.24], [3.2, -.09], [3.5, 0]],
  draw(c) {
    c.view('side');
    c.fill([[3.8, .3], [3.5, .84], [-3.5, .9], [-3.8, .3]], 'black');
    c.fill([[2.76, 3.15], [2, 3.57], [1.2, 3.96], [.45, 4.19], [-.5, 4.31], [-1.6, 4.29], [-2.9, 4.12], [-4, 3.87], [-5, 3.62], [-5.7, 3.46], [-4.3, 3.44], [-2, 3.345], [1, 3.205]], 'glass', { soft: .8 });
    c.fill([[-3.55, 3.4], [-3.62, 3.95], [-4.4, 3.76], [-5.55, 3.48]], 'black').fill([[-.5, 3.26], [-.6, 4.3], [-1.0, 4.3], [-.96, 3.29]], 'black').line([[1.62, 3.17], [1.3, 3.98]], .055, 'black');
    for (const [a, b] of [[1.3, -.3], [-1.2, -3.3]]) c.fill([[a, 3.24], [a - .3, 3.62], [b + .3, 3.66], [b, 3.3]], 'gray', { alpha: .16, soft: .6 });
    c.line([[2.78, 3.13], [2, 3.59], [1.2, 3.985], [.45, 4.22], [-.5, 4.34], [-1.6, 4.32], [-2.9, 4.15], [-4, 3.9], [-5, 3.645], [-5.8, 3.47], [-6.5, 3.39]], .075, 'chrome', { soft: 1 });
    c.line([[2.76, 3.12], [1, 3.17], [-2, 3.31], [-4.3, 3.405], [-5.6, 3.43]], .045, 'black', { soft: 1 });
    c.line([[2.4, 3.1], [2.6, 2.5], [2.64, 1.5], [2.5, .92]], .028, 'gap', { soft: 1 }).line([[-.72, 3.25], [-.75, .93]], .028, 'gap').line([[-3.62, 3.38], [-3.86, 2.95], [-3.78, 2.35], [-3.32, 1.72], [-2.95, .95]], .028, 'gap', { soft: 1 }).line([[2.5, .92], [-2.95, .96]], .026, 'gap');
    c.line([[3.1, 3.02], [4.7, 2.83], [5.95, 2.6]], .024, 'gap', { soft: 1 }).line([[6.2, 2.42], [5.98, 1.9], [5.92, 1.5]], .024, 'gap', { soft: 1 }).line([[-6.95, 2.93], [-6.25, 2.3], [-5.95, 1.6]], .024, 'gap', { soft: 1 });
    c.line([[3.2, 1.24], [1, 1.16], [-3.2, 1.3]], .07, 'gap', { soft: 1, alpha: .12 });
    for (const x of [-.18, -3.12]) c.fill([[x - .02, 2.7 - x * .02], [x + .06, 2.84 - x * .02], [x - .5, 2.86 - x * .02], [x - .54, 2.72 - x * .02]], 'gap', { soft: 1, alpha: .5 });
    c.fill([[7.3, 2.04], [7.25, 2.3], [6.78, 2.5], [6.38, 2.6], [6.58, 2.44], [6.98, 2.2]], 'tint', { soft: .5 }).line([[7.27, 2.32], [6.78, 2.52], [6.42, 2.61]], .045, 'drl', { soft: .8 }).line([[7.22, 2.15], [6.92, 2.27]], .07, 'lamp');
    c.fill([[7.3, 1.5], [6.75, 1.66], [6.7, 1.2], [7.2, 1]], 'black').oval([6.62, 1.86], [.12, .045], 'amber').fill([[-7.05, 1.62], [-7.5, 1.6], [-7.5, 1.7], [-7.05, 1.71]], 'red');
    c.fill([[-6.7, 3.1], [-7.4, 3.2], [-8.3, 3.2], [-8.35, 2.96], [-7.5, 2.94]], 'red', { soft: .3 }).fill([[-7.2, 2.98], [-7.75, 2.96], [-8.3, 2.5], [-8.1, 2.46]], 'red', { soft: .2 }).line([[-6.95, 3.09], [-7.6, 3.1], [-8.3, 3.1]], .055, 'redlit').line([[-7.35, 3.05], [-8.2, 2.5]], .05, 'redlit');
    c.fill([[-6.5, .4], [-6.7, 1.1], [-8.4, 1.42], [-8.4, .4]], 'trim');
    for (const x of this.axles) c.line(Array.from({ length: 25 }, (_, i) => [x + Math.cos(i / 24 * Math.PI) * 1.275, 1.12 + Math.sin(i / 24 * Math.PI) * 1.275]), .07, 'black').cut([x, 1.12], 1.24, 0);
    c.view('top');
    c.fill(both([[3.78, 0], [3.7, 1.1], [3.3, 2.2], [2.85, 2.62], [2.6, 2.5], [3.2, 1.6], [3.36, 0]]), 'trim', { soft: .6 });
    c.fill(both([[3.4, 0], [3.33, .8], [3.12, 1.6], [2.8, 2.18], [1.7, 1.93], [.74, 1.66], [.9, 1], [.97, 0]]), 'glass', { soft: .5 }).line(both([[3.38, 0], [3.31, .8], [3.1, 1.6], [2.8, 2.14], [1.7, 1.89], [.78, 1.62], [.94, 1], [1.01, 0]]), .09, 'dark', { soft: .5 });
    c.line([[3.42, -1.9], [3.2, .15]], .045, 'dark').line([[3.36, .2], [3.05, 1.95]], .045, 'dark').fill([[1.1, -.18], [1.1, .18], [1.45, .14], [1.45, -.14]], 'dark');
    c.fill(both([[.28, 0], [.2, 1.3], [-.9, 1.38], [-2.0, 1.34], [-2.05, 0]]), 'glass', { soft: .25 }).line([[-.95, -1.36], [-.95, 1.36]], .05, 'dark');
    c.fill(both([[-3.05, 0], [-3.2, 1.55], [-4.6, 1.82], [-5.9, 1.95], [-6.18, 1.4], [-6.28, 0]]), 'glass', { soft: .4 }); for (let i = 0; i < 9; i++) c.line([[-3.6 - i * .28, -1.5], [-3.6 - i * .28, 1.5]], .014, 'amber', { alpha: .3 });
    c.line([[-6.42, 0], [-6.35, 1.5], [-6.12, 2.15], [-6.6, 2.42], [-7.8, 2.36]], .028, 'gap', { soft: .6, both: true });
    c.line([[3.72, 2.35], [5, 2.42], [6.1, 2.38], [6.75, 1.95], [7.1, 1.4], [7.22, 0]], .026, 'gap', { soft: .8, both: true }).line([[3.8, 1.25], [5.4, 1.3], [6.95, .95]], .1, 'gap', { soft: 1, both: true, alpha: .07 });
    c.line([[6.75, 2.42], [7.02, 2.12]], .05, 'drl', { both: true });
    c.view('front');
    c.fill(across([[0, .3], [2.2, .3], [2.28, .72], [1.72, 1.2], [0, 1.24]]), 'black').line(across([[0, .84], [2.1, .84]]), .03, 'gray').line(across([[0, 1.02], [1.9, 1.02]]), .03, 'gray').line(across([[0, .6], [2.25, .6]]), .09, 'satin');
    const grille = across([[0, 1.5], [1.35, 1.54], [1.78, 1.74], [2.02, 2.02], [1.84, 2.16], [1.15, 2.15], [.62, 2.12], [.55, 2.05], [0, 2.04]]);
    c.fill(grille, 'black'); for (let i = 0; i < 5; i++) for (let j = -12; j <= 12; j++) { const y = 1.6 + i * .1, z = (j + (i % 2) / 2) * .145; if (Math.abs(z) < 1.36 + i * .12) c.line([[z - .05, y - .02], [z, y + .025], [z + .05, y - .02]], .018, 'satin'); }
    c.line(across([[0, 1.485], [1.35, 1.525], [1.8, 1.73], [2.04, 2.0]]), .04, 'satin');
    c.fill([[2.0, 1.98], [1.86, 2.18], [2.4, 2.26], [2.9, 2.42], [3.1, 2.3], [2.9, 2.06], [2.45, 1.96]], 'tint', { both: true }); for (const z of [2.12, 2.32, 2.52]) c.fill([[z - .075, 2.06 + (z - 2) * .06], [z + .075, 2.07 + (z - 2) * .06], [z + .085, 2.17 + (z - 2) * .08], [z - .065, 2.16 + (z - 2) * .08]], 'lamp', { both: true });
    c.line([[1.92, 2.2], [2.42, 2.3], [2.94, 2.46], [2.8, 2.1], [2.92, 1.8]], .055, 'amber', { both: true });
    c.fill([[2.26, 1.5], [2.95, 1.7], [2.95, 1.15], [2.42, .92]], 'black', { both: true }).line([[2.3, 1.5], [2.46, .96]], .05, 'satin', { both: true });
    badge(c, 2.19, -.28, .06);
    c.fill([[-.52, 1.16], [.52, 1.16], [.52, 1.66], [-.52, 1.66]], 'trim').fill([[-.5, 1.18], [.5, 1.18], [.5, 1.64], [-.5, 1.64]], 'plate').text('EUREKA', [0, 1.39], .2, '#28406b', { wide: .8 });
    c.view('rear');
    c.fill(across([[0, .4], [2.75, .4], [2.75, 1.28], [1.95, 1.46], [1.4, 1.36], [0, 1.36]]), 'trim'); for (const z of [-.9, -.3, .3, .9]) c.line([[z, .7], [z, 1.25]], .05, 'black');
    c.fill([[1.5, .92], [2.35, .94], [2.42, 1.22], [1.56, 1.2]], 'chrome', { both: true }).fill([[1.6, .97], [2.27, .99], [2.32, 1.17], [1.65, 1.15]], 'dark', { both: true }).fill([[2.1, 1.6], [2.7, 1.62], [2.7, 1.71], [2.1, 1.69]], 'red', { both: true });
    c.fill(across([[0, 2.92], [1.3, 2.9], [2.95, 2.9], [2.95, 3.17], [1.9, 3.18], [1.2, 3.09], [0, 3.07]]), 'tint').fill([[1.42, 2.93], [2.95, 2.93], [2.95, 3.14], [1.95, 3.15], [1.5, 3.08]], 'red', { both: true }).line([[1.5, 3.03], [2.0, 3.1], [2.95, 3.1]], .05, 'redlit', { both: true }).line([[1.5, 2.97], [2.95, 2.97]], .035, 'redlit', { both: true });
    c.line([[0, 3.0], [1.5, 3.0]], .05, 'redlit', { both: true }).fill([[2.2, 2.94], [2.95, 2.94], [2.95, 2.4], [2.72, 2.42]], 'red', { both: true }).line([[2.3, 2.95], [2.86, 2.44]], .05, 'redlit', { both: true });
    c.line([[2.18, 3.4], [2.1, 2.86], [1.94, 2.42], [0, 2.38]], .028, 'gap', { soft: .4, both: true }).line([[2.95, 2.62], [2.2, 2.5], [1.94, 2.42]], .024, 'gap', { both: true });
    c.fill([[-1.0, 1.76], [1.0, 1.76], [1.1, 2.3], [-1.1, 2.3]], 'gap', { alpha: .55 }).fill([[-.52, 1.78], [.52, 1.78], [.52, 2.28], [-.52, 2.28]], 'trim').fill([[-.5, 1.8], [.5, 1.8], [.5, 2.26], [-.5, 2.26]], 'plate').text('EUREKA', [0, 2.01], .2, '#28406b', { wide: .8 });
    badge(c, 3.25, .3, .07); c.text('K5', [-1.55, 2.68], .15, 'chrome', { wide: 1.2 }).text('GT-Line', [1.5, 2.68], .1, 'chrome', { wide: 1.1 });
  },
  parts(shell, c) {
    mirrors(shell, c, [2.28, 3.36, 3.17], [.27, .19, .3]);
    for (const x of [-.44, -3.38]) for (const s of [-1, 1]) shell.box([x, 2.8 - x * .02, s * (2.975 + .02)], [.27, .032, .035], c.swatch('paint'));
    fin(shell, c, -3.1, 4.52); shell.box([-.2, 1.25, 0], [6.7, .62, 1.9], c.swatch('dark'));
  },
};

/** What most cars share: sills, wheel arches, door gaps, handles and lamps. */
function plain(c, s, { sill = .85, doors, handles, glass, posts = [], mark = 'black' }) {
  c.view('side');
  const [a, b] = s.axles, r = s.wheel.radius;
  c.fill([[a - .7, .2], [a - 1.1, sill], [b + 1.1, sill + .06], [b + .7, .2]], 'trim');
  c.fill(glass, 'glass', { soft: s.soft ?? .5 }).line([...glass, glass[0]], .05, 'black', { soft: s.soft ?? .5 });
  for (const p of posts) c.fill(p, 'black');
  for (const d of doors) c.line(d, .028, 'gap', { soft: .8 });
  for (const [x, y] of handles) c.fill([[x, y - .06], [x + .04, y + .07], [x - .5, y + .09], [x - .52, y - .04]], 'gap', { soft: 1, alpha: .45 });
  for (const x of s.axles) c.line(Array.from({ length: 25 }, (_, i) => [x + Math.cos(i / 24 * Math.PI) * (r + s.gap), r + .03 + Math.sin(i / 24 * Math.PI) * (r + s.gap)]), .07, mark).cut([x, r + .03], r + s.gap - .035, 0);
}
/** Kia's letters since 2021: K, I and an A without its bar in one unbroken line, with no oval around them. A negative width turns them around for the front. */
const badge = (c, y, a, b) => { for (const l of [[[-1, -1], [-1, 1]], [[-.3, 1], [-.95, -.05], [-.25, -1], [-.1, -1], [-.1, 1]], [[-.1, -1], [.5, 1], [.95, -1]]]) c.line(l.map(([u, v]) => [u * a, y + v * b]), .034, 'chrome'); };
const plate = (c, y) => c.fill([[-.52, y - .25], [.52, y - .25], [.52, y + .25], [-.52, y + .25]], 'trim').fill([[-.5, y - .23], [.5, y - .23], [.5, y + .23], [-.5, y + .23]], 'plate').text('EUREKA', [0, y - .02], .2, '#28406b', { wide: .8 });

/** A family sedan of about 2005. */
const SEDAN = {
  name: 'sedan', cab: { cowl: [3.2, 3.3], head: [.85, 4.58], eye: [-.3, 4.0], side: 1.2 },
  long: [-8.4, 8.0], tall: 4.85, across: 6.1, axles: [4.55, -4.75], track: 2.55, exhaust: [[1.0, .66]], lean: .26, inset: .26, square: 3.3, bow: [.72, .5], pillar: .6, gap: .17, sheet: 1024,
  wheel: { radius: 1.06, width: .72, rim: .69, spokes: 7, style: 'single' },
  top: [[-8.05, 3.5], [-7.2, 3.62], [-6.2, 3.7], [-5.8, 3.78], [-4.5, 4.42], [-3.5, 4.72], [-1.8, 4.84], [-.2, 4.83], [.7, 4.62], [1.5, 4.2], [2.7, 3.52], [3.5, 3.3], [4, 3.24], [5.8, 3.06], [7, 2.78], [7.55, 2.5]],
  belt: [[-8.05, 3.32], [-6, 3.46], [-3, 3.36], [1, 3.22], [3, 3.12], [5, 2.94], [6.6, 2.66], [7.55, 2.28]], wide: [[-8.05, 2.66], [-7, 2.9], [-4, 3.0], [2, 3.0], [5, 2.96], [6.8, 2.82], [7.55, 2.56]], sill: [[-8.05, .9], [-6, .66], [-3, .56], [3, .56], [7.55, .56]],
  nose: [[.5, .3], [1.1, .44], [1.7, .45], [2.2, .28], [2.5, 0]], tail: [[.9, -.2], [1.6, -.34], [2.4, -.3], [3.1, -.1], [3.5, 0]],
  draw(c) {
    plain(c, this, { glass: [[2.7, 3.2], [1.3, 4.02], [.45, 4.4], [-.8, 4.5], [-2.4, 4.44], [-3.5, 4.2], [-4.5, 3.6], [-4.4, 3.46], [-2, 3.4], [1, 3.28]], posts: [[[-.7, 3.3], [-.78, 4.5], [-1.0, 4.5], [-.95, 3.3]], [[-3.1, 3.4], [-3.1, 4.3], [-3.25, 4.28], [-3.25, 3.4]]],
      doors: [[[2.5, 3.1], [2.62, 2.3], [2.5, .92]], [[-.82, 3.3], [-.84, .94]], [[-4.0, 3.4], [-3.9, 2.4], [-3.0, 1.2], [-2.9, .95]], [[2.5, .92], [-2.9, .95]], [[6.3, 2.6], [6.1, 1.5]], [[-6.6, 2.9], [-6.2, 1.6]]], handles: [[-.2, 2.78], [-3.0, 2.84]] });
    c.line([[5.9, 1.72], [2.6, 1.72], [-3.2, 1.76]], .09, 'gap', { alpha: .35 });
    c.fill([[7.6, 2.05], [7.5, 2.42], [6.7, 2.62], [6.75, 2.2]], 'lamp').fill([[6.9, 2.2], [6.7, 2.6], [6.5, 2.62], [6.6, 2.24]], 'amber').fill([[-7.3, 2.5], [-7.4, 3.25], [-8.6, 3.25], [-8.6, 2.5]], 'red');
    c.view('top');
    c.fill(both([[3.75, 0], [3.6, 1.4], [3.1, 2.3], [2.7, 2.3], [3.2, 1.5], [3.4, 0]]), 'trim', { soft: .5 }).fill(both([[3.45, 0], [3.3, 1.2], [2.95, 1.98], [1.6, 1.66], [.72, 1.44], [.85, .9], [.9, 0]]), 'glass', { soft: .4 });
    c.fill(both([[-3.75, 0], [-3.85, 1.5], [-4.8, 1.75], [-5.75, 1.95], [-5.95, 0]]), 'glass', { soft: .3 });
    c.line([[-6.1, 0], [-6.0, 1.5], [-5.9, 2.2], [-6.6, 2.4], [-8, 2.3]], .028, 'gap', { soft: .5, both: true }).line([[3.8, 2.4], [5.6, 2.4], [6.7, 2.1], [7.3, 1.5], [7.4, 0]], .026, 'gap', { soft: .5, both: true }).fill([[6.5, 2.6], [7.0, 2.6], [7.4, 2.2], [7.3, 1.7], [6.95, 2.1]], 'lamp', { both: true });
    c.view('front');
    c.fill(across([[0, 1.72], [1.35, 1.76], [1.5, 2.2], [0, 2.26]]), 'black').line(across([[0, 1.7], [1.38, 1.74], [1.54, 2.22], [0, 2.29]]), .06, 'chrome'); for (let i = 0; i < 4; i++) c.line([[-1.35, 1.84 + i * .1], [1.35, 1.84 + i * .1]], .025, 'chrome');
    c.fill([[1.62, 1.95], [1.66, 2.32], [2.5, 2.44], [2.9, 2.35], [2.9, 1.98]], 'lamp', { both: true }).oval([2.05, 2.14], [.16, .14], 'white', { both: true }).oval([2.5, 2.16], [.14, .13], 'white', { both: true });
    c.fill(across([[0, .72], [1.5, .74], [1.6, 1.12], [0, 1.14]]), 'black').oval([2.1, .98], [.17, .13], 'lamp', { both: true }).line(across([[0, 1.36], [2.9, 1.36]]), .06, 'gap', { alpha: .5 }); plate(c, 1.42);
    c.view('rear');
    c.fill([[1.35, 2.5], [1.3, 3.2], [2.95, 3.28], [2.95, 2.5]], 'red', { both: true }).fill([[1.36, 2.6], [1.36, 2.85], [2.0, 2.86], [2.0, 2.6]], 'lamp', { both: true, alpha: .8 }).line(across([[0, 1.9], [2.9, 1.9]]), .06, 'gap', { alpha: .5 }).line([[2.2, 3.4], [2.15, 2.4], [0, 2.4]], .026, 'gap', { both: true }).line(across([[0, 2.9], [1.3, 2.9]]), .06, 'chrome'); plate(c, 2.62); c.oval([2.0, .92], [.16, .1], 'dark');
  },
  parts(shell, c) { mirrors(shell, c, [2.2, 3.42, 3.2], [.24, .2, .3]); for (const x of [-.45, -3.25]) for (const s of [-1, 1]) shell.box([x, 2.8, s * 2.985], [.25, .03, .03], c.swatch('paint')); shell.box([-.1, 1.25, 0], [6.9, .6, 1.86], c.swatch('dark')); },
};

/** A crossover of about 2018. */
const SUV = {
  name: 'suv', cab: { cowl: [3.4, 3.8], head: [.9, 5.4], eye: [-.35, 4.78], side: 1.28 },
  long: [-8.1, 8.0], tall: 5.75, across: 6.25, axles: [4.75, -4.75], track: 2.68, exhaust: [[1.1, .8]], lean: .2, inset: .25, square: 4.0, bow: [.7, .42], pillar: .9, gap: .19, sheet: 1024, round: 3, soft: .35,
  wheel: { radius: 1.19, width: .8, rim: .79, spokes: 5, style: 'twin' },
  top: [[-7.35, 5.26], [-6.6, 5.44], [-5, 5.62], [-3, 5.72], [-1, 5.73], [.4, 5.6], [1.2, 5.25], [2.3, 4.48], [3.2, 3.92], [3.6, 3.78], [5, 3.62], [6.4, 3.4], [7.1, 3.18], [7.5, 2.9]],
  belt: [[-7.35, 3.95], [-5, 3.86], [-1, 3.72], [2.5, 3.6], [4.5, 3.42], [6.4, 3.14], [7.5, 2.62]], wide: [[-7.35, 2.88], [-6, 3.02], [-2, 3.08], [2, 3.08], [5, 3.05], [6.8, 2.92], [7.5, 2.7]], sill: [[-7.35, 1.05], [-6, .85], [-3, .74], [3, .74], [7.5, .8]],
  nose: [[.8, .12], [1.4, .38], [2.2, .46], [2.7, .3], [2.95, 0]], tail: [[1, -.5], [1.7, -.68], [2.6, -.66], [3.6, -.52], [4.2, -.36], [5.3, 0]],
  draw(c) {
    plain(c, this, { sill: 1.08, mark: 'trim', glass: [[2.65, 3.7], [1.6, 4.5], [.75, 5.0], [-1, 5.2], [-4, 5.14], [-5.9, 4.9], [-6.75, 4.6], [-6.5, 4.05], [-4, 3.95], [0, 3.8]], posts: [[[-.75, 3.8], [-.8, 5.2], [-1.05, 5.2], [-1.02, 3.8]], [[-3.75, 3.94], [-3.95, 5.16], [-4.3, 5.14], [-4.15, 3.95]]],
      doors: [[[2.55, 3.56], [2.68, 2.5], [2.5, 1.15]], [[-.88, 3.78], [-.9, 1.16]], [[-4.2, 3.9], [-4.35, 3.0], [-3.5, 2.0], [-3.1, 1.18]], [[2.5, 1.14], [-3.1, 1.18]], [[6.3, 3.0], [6.15, 1.7]], [[-6.9, 3.3], [-6.2, 2.0]]], handles: [[-.2, 3.22], [-3.2, 3.28]] });
    c.line([[2, 5.5], [-1, 5.62], [-5.6, 5.46]], .07, 'satin', { soft: .6 });
    c.fill([[7.6, 2.56], [7.3, 2.9], [6.2, 3.12], [6.6, 2.72]], 'tint').line([[7.5, 2.76], [6.5, 3.0]], .06, 'lamp').fill([[-6.9, 3.1], [-7.0, 3.62], [-8.4, 3.7], [-8.4, 3.1]], 'red').fill([[-6.3, .4], [-6.1, 1.4], [-8.4, 1.6], [-8.4, .4]], 'trim').fill([[6.2, .4], [6.1, 1.35], [8, 1.5], [8, .4]], 'trim');
    c.view('top');
    c.fill(both([[3.85, 0], [3.7, 1.4], [3.2, 2.4], [2.9, 2.3], [3.3, 1.5], [3.5, 0]]), 'trim', { soft: .5 }).fill(both([[3.5, 0], [3.35, 1.2], [2.95, 2.16], [1.8, 1.98], [.85, 1.74], [1.0, .9], [1.05, 0]]), 'glass', { soft: .4 });
    c.fill(both([[.2, 0], [.15, 1.4], [-2.4, 1.5], [-2.5, 0]]), 'glass', { soft: .2 }).line([[4, 2.5], [5.6, 2.5], [6.7, 2.2], [7.2, 1.5], [7.35, 0]], .026, 'gap', { soft: .5, both: true });
    for (const z of [1.98]) c.line([[.3, z], [-6.4, z]], .11, 'satin', { both: true });
    c.view('front');
    c.fill(across([[0, 1.95], [1.5, 2.0], [1.75, 2.62], [0, 2.7]]), 'black').line(across([[0, 1.92], [1.55, 1.97], [1.8, 2.65], [0, 2.73]]), .06, 'chrome'); for (let i = 0; i < 4; i++) c.line([[-1.6, 2.1 + i * .14], [1.6, 2.1 + i * .14]], .04, 'satin'); c.oval([0, 2.36], [.2, .13], 'chrome');
    c.fill([[1.84, 2.4], [1.88, 2.7], [2.6, 2.84], [3.05, 2.75], [3.05, 2.42]], 'tint', { both: true }).line([[1.94, 2.46], [2.95, 2.54]], .055, 'drl', { both: true }).oval([2.2, 2.62], [.1, .09], 'lamp', { both: true }).oval([2.55, 2.67], [.1, .09], 'lamp', { both: true });
    c.fill(across([[0, .7], [2.9, .8], [2.9, 1.3], [1.7, 1.5], [0, 1.5]]), 'trim').oval([2.4, 1.36], [.16, .11], 'lamp', { both: true }).line(across([[0, .98], [1.6, 1.0]]), .1, 'satin'); plate(c, 1.62);
    c.view('rear');
    c.fill(across([[0, 4.12], [2.05, 4.1], [1.92, 5.0], [0, 5.1]]), 'glass', { soft: .2 }).line([[-1.2, 4.2], [.4, 4.32]], .05, 'dark').fill([[1.55, 3.12], [1.6, 3.7], [3.05, 3.78], [3.05, 3.12]], 'red', { both: true }).line([[1.7, 3.5], [3.0, 3.54]], .07, 'redlit', { both: true }).fill([[1.6, 3.16], [1.6, 3.32], [2.2, 3.32], [2.2, 3.16]], 'lamp', { both: true, alpha: .8 }).line(across([[0, 3.52], [1.55, 3.55]]), .08, 'chrome');
    c.fill(across([[0, .8], [3, .9], [2.9, 1.7], [0, 1.72]]), 'trim').line([[2.3, 5.1], [2.35, 3.0], [2.2, 1.85], [0, 1.82]], .028, 'gap', { both: true }); plate(c, 2.85); c.fill([[1.6, 1.62], [2.5, 1.64], [2.5, 1.74], [1.6, 1.72]], 'red', { both: true });
  },
  parts(shell, c, { top }) { for (const z of [-1.95, 1.95]) { for (let x = -5.9; x < .4; x += .5) shell.box([x + .25, top(x + .25) + .16, z], [.26, .035, .05], c.swatch('satin')); for (const x of [-5.9, -2.6, .4]) shell.box([x, top(x) + .07, z], [.1, .07, .06], c.swatch('black')); }
    mirrors(shell, c, [2.35, 3.95, 3.32], [.26, .27, .32]); for (const x of [-.45, -3.45]) for (const s of [-1, 1]) shell.box([x, 3.25, s * 3.06], [.27, .035, .035], c.swatch('paint')); fin(shell, c, -5.4, 5.54); shell.box([-.1, 1.5, 0], [6.8, .7, 1.95], c.swatch('dark')); },
};

/** A full-size crew-cab pickup. */
const PICKUP = {
  name: 'pickup', cab: { cowl: [4.05, 4.52], head: [1.6, 6.0], eye: [.5, 5.42], side: 1.42 },
  long: [-10.35, 9.25], tall: 6.35, across: 6.65, axles: [6.0, -6.1], track: 2.85, exhaust: [[1.45, 1.05]], lean: .19, inset: .24, square: 4.2, bow: [.62, .2], pillar: 1.6, gap: .24, sheet: 1024, round: 3.2, soft: .25, flare: .09,
  wheel: { radius: 1.34, width: .92, rim: .84, spokes: 6, style: 'single' },
  top: [[-10.05, 4.52], [-9, 4.5], [-6, 4.48], [-3.75, 4.5], [-3.55, 4.62], [-3.35, 5.8], [-3.05, 6.14], [-1.5, 6.32], [.2, 6.3], [1.3, 6.12], [2.0, 5.7], [3.3, 4.82], [3.9, 4.6], [4.4, 4.5], [6.2, 4.44], [7.9, 4.28], [8.5, 4.1], [8.8, 3.82]],
  belt: [[-10.05, 4.44], [-6, 4.4], [-3.4, 4.4], [0, 4.26], [3.4, 4.2], [6, 4.16], [8, 3.95], [8.8, 3.55]], wide: [[-10.05, 3.1], [-8, 3.2], [-3, 3.22], [3, 3.24], [6, 3.26], [8, 3.16], [8.8, 2.98]], sill: [[-10.05, 1.36], [-8, 1.5], [-3.4, 1.4], [3.5, 1.36], [8.8, 1.2]],
  face: [[0, .16], [.07, .1], [.17, .07], [.34, .06], [.52, .03], [.7, .015], [.79, 0], [.9, .02], [1, .08]],
  nose: [[1.2, .3], [1.9, .42], [2.8, .36], [3.5, .22], [3.85, 0]], tail: [[1.7, -.06], [2.2, -.14], [3.4, -.06], [4.5, 0]],
  draw(c) {
    plain(c, this, { sill: 1.62, mark: 'trim', glass: [[3.1, 4.3], [2.1, 5.15], [1.3, 5.7], [0, 5.84], [-2.9, 5.74], [-3.0, 4.52], [0, 4.4]], posts: [[[-.4, 4.4], [-.42, 5.84], [-.75, 5.84], [-.75, 4.4]]],
      doors: [[[3.05, 4.2], [3.15, 3.2], [2.95, 1.7]], [[-.52, 4.4], [-.54, 1.7]], [[-3.25, 4.4], [-3.27, 1.7]], [[2.95, 1.7], [-3.27, 1.7]], [[-3.5, 4.42], [-3.52, 1.66]], [[7.4, 3.9], [7.3, 2.0]]], handles: [[.0, 3.66], [-2.7, 3.7]] });
    c.fill([[8.9, 3.0], [8.75, 3.72], [7.8, 3.86], [7.75, 3.2]], 'lamp').fill([[-9.75, 3.1], [-9.75, 4.2], [-10.6, 4.2], [-10.6, 3.1]], 'red').fill([[-9.5, 1.2], [-9.4, 2.05], [-10.8, 2.05], [-10.8, 1.2]], 'chrome').fill([[7.6, 1.1], [7.5, 2.1], [9.6, 2.1], [9.6, 1.1]], 'chrome').line([[4.6, 3.0], [-3.2, 3.0]], .05, 'gap', { alpha: .3 });
    c.view('top');
    c.fill(both([[4.5, 0], [4.3, 1.5], [3.8, 2.5], [3.4, 2.4], [3.9, 1.4], [4.05, 0]]), 'trim', { soft: .5 }).fill(both([[4.05, 0], [3.9, 1.2], [3.5, 2.22], [2.3, 2.06], [1.6, 1.9], [1.75, .9], [1.8, 0]]), 'glass', { soft: .3 });
    c.line([[4.7, 2.7], [6.4, 2.72], [7.9, 2.6], [8.45, 1.8], [8.6, 0]], .028, 'gap', { soft: .5, both: true }).line([[4.8, 1.0], [8.2, 1.15]], .12, 'gap', { both: true, alpha: .08 });
    for (const g of [c.ink]) { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillRect(-9.75, -2.62, 6.05, 5.24); g.globalCompositeOperation = 'source-over'; }
    c.view('front');
    c.fill(across([[0, 2.35], [1.75, 2.4], [1.85, 3.6], [0, 3.68]]), 'black').line(across([[0, 2.32], [1.8, 2.36], [1.92, 3.64], [0, 3.72]]), .09, 'chrome').line(across([[0, 3.02], [1.8, 3.02]]), .2, 'chrome'); for (const y of [2.56, 2.76, 3.28, 3.46]) c.line([[-1.75, y], [1.75, y]], .04, 'satin'); c.oval([0, 3.02], [.34, .15], 'gap').oval([0, 3.02], [.3, .12], 'chrome');
    c.fill([[2.0, 2.75], [2.0, 3.66], [3.1, 3.62], [3.15, 2.75]], 'tint', { both: true }).fill([[2.1, 3.2], [2.1, 3.56], [2.75, 3.55], [2.75, 3.2]], 'lamp', { both: true }).line([[2.08, 2.86], [3.05, 2.86]], .08, 'amber', { both: true });
    c.fill(across([[0, 1.4], [3.2, 1.45], [3.2, 2.12], [0, 2.18]]), 'chrome').fill(across([[0, 1.5], [1.1, 1.5], [1.2, 1.74], [0, 1.76]]), 'black').oval([2.35, 1.72], [.17, .13], 'lamp', { both: true }).fill(across([[0, 1.0], [3, 1.0], [3, 1.38], [0, 1.38]]), 'trim'); plate(c, 1.86);
    c.view('rear');
    c.fill([[2.55, 3.0], [2.55, 4.24], [3.3, 4.24], [3.3, 3.0]], 'red', { both: true }).fill([[2.6, 3.5], [2.6, 3.76], [3.2, 3.76], [3.2, 3.5]], 'lamp', { both: true, alpha: .85 }).line([[2.5, 4.5], [2.48, 2.3], [0, 2.3]], .035, 'gap', { both: true }).fill([[-.42, 4.0], [.42, 4.0], [.42, 4.2], [-.42, 4.2]], 'black');
    c.fill(across([[0, 1.2], [3.3, 1.2], [3.3, 2.14], [0, 2.14]]), 'chrome').fill(across([[0, 1.95], [2.4, 1.98], [2.4, 2.14], [0, 2.14]]), 'trim'); plate(c, 1.68);
  },
  parts(shell, c) {
    mirrors(shell, c, [2.75, 4.6, 3.62], [.2, .4, .33], 'black', true); for (const x of [-.28, -2.95]) for (const s of [-1, 1]) shell.box([x, 3.68, s * 3.24], [.28, .04, .035], c.swatch('paint'));
    shell.box([-.2, 1.85, 0], [8.6, .5, 1.95], c.swatch('dark')); for (const s of [-1, 1]) { shell.box([-.1, 1.12, s * 3.08], [3.5, .05, .24], c.swatch('satin')); for (const x of [-2.8, 0, 2.8]) shell.box([x, 1.32, s * 2.9], [.08, .18, .08], c.swatch('black')); }
    shell.box([-10.55, 1.32, 0], [.32, .12, .12], c.swatch('black')); shell.box([-10.9, 1.5, 0], [.05, .1, .05], c.swatch('chrome')); shell.box([-10.9, 1.62, 0], [.08, .07, .08], c.swatch('chrome'));
    // the bed inside its rails, and the back of the cab
    const b = c.swatch('bed'), q = [b, b, b, b], [x0, x1, z, y0, y1] = [-9.78, -3.68, 2.64, 2.9, 4.5];
    shell.quad([x0, y0, z], [x1, y0, z], [x1, y0, -z], [x0, y0, -z], q); shell.quad([x1, y0, -z], [x1, y1, -z], [x0, y1, -z], [x0, y0, -z], q.slice()); shell.quad([x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z], q); shell.quad([x1, y0, z], [x1, y1, z], [x1, y1, -z], [x1, y0, -z], q); shell.quad([x0, y0, -z], [x0, y1, -z], [x0, y1, z], [x0, y0, z], q);
    const g = c.swatch('glass'); shell.quad([-3.58, 4.75, -1.9], [-3.58, 4.75, 1.9], [-3.4, 5.72, 1.75], [-3.4, 5.72, -1.75], [g, g, g, g]);
  },
};

/** A minivan of about 2012. */
const VAN = {
  name: 'van', cab: { cowl: [4.55, 3.6], head: [1.65, 5.32], eye: [.7, 4.82], side: 1.36 },
  long: [-8.5, 8.45], tall: 5.75, across: 6.55, axles: [5.05, -5.05], track: 2.75, exhaust: [[1.2, .7]], lean: .17, inset: .22, square: 4.4, bow: [.85, .3], pillar: 1.5, gap: .16, sheet: 1024, round: 3, soft: .25,
  wheel: { radius: 1.12, width: .76, rim: .74, spokes: 5, style: 'single' },
  top: [[-7.95, 5.3], [-7, 5.52], [-4, 5.72], [-1, 5.74], [1, 5.6], [1.9, 5.28], [3.4, 4.32], [4.4, 3.72], [4.9, 3.54], [6, 3.32], [7.2, 3.0], [7.7, 2.7]],
  belt: [[-7.95, 3.8], [-4, 3.7], [0, 3.56], [3, 3.44], [5, 3.24], [6.6, 2.92], [7.7, 2.4]], wide: [[-7.95, 3.0], [-6, 3.16], [0, 3.22], [4, 3.2], [6.4, 3.04], [7.7, 2.7]], sill: [[-7.95, .95], [-6, .74], [-3, .62], [3, .62], [7.7, .62]],
  nose: [[.6, .3], [1.3, .5], [2.0, .5], [2.5, .26], [2.75, 0]], tail: [[.9, -.32], [1.6, -.5], [2.6, -.48], [3.7, -.38], [5.3, 0]],
  draw(c) {
    plain(c, this, { sill: .9, glass: [[3.5, 3.56], [2.4, 4.4], [1.5, 5.0], [0, 5.2], [-4, 5.2], [-7.0, 5.02], [-7.2, 4.0], [-4, 3.84], [0, 3.7]], posts: [[[.35, 3.7], [.3, 5.2], [.05, 5.2], [.05, 3.7]], [[-3.6, 3.82], [-3.65, 5.22], [-4.0, 5.22], [-3.95, 3.83]]],
      doors: [[[3.2, 3.4], [3.3, 2.4], [3.1, .98]], [[.2, 3.66], [.18, 1.0]], [[-3.8, 3.8], [-3.7, 2.4], [-3.45, 1.0]], [[3.1, .98], [-3.45, 1.0]], [[.2, 3.0], [-7.4, 3.14]], [[6.5, 2.7], [6.4, 1.5]]], handles: [[.8, 3.1], [-.3, 3.12]] });
    c.fill([[7.8, 2.2], [7.5, 2.7], [6.5, 2.92], [6.9, 2.4]], 'lamp').fill([[-7.6, 2.9], [-7.6, 4.3], [-8.8, 4.3], [-8.8, 2.9]], 'red');
    c.view('top');
    c.fill(both([[5.0, 0], [4.8, 1.5], [4.2, 2.6], [3.8, 2.5], [4.4, 1.5], [4.6, 0]]), 'trim', { soft: .5 }).fill(both([[4.6, 0], [4.4, 1.3], [3.9, 2.3], [2.6, 2.14], [1.6, 1.96], [1.75, 1], [1.8, 0]]), 'glass', { soft: .3 }).line([[5.1, 2.6], [6.2, 2.5], [7.1, 1.8], [7.4, 0]], .026, 'gap', { soft: .5, both: true });
    c.view('front');
    c.fill(across([[0, 1.98], [1.4, 2.02], [1.5, 2.44], [0, 2.5]]), 'black').line(across([[0, 1.96], [1.45, 2.0], [1.56, 2.47], [0, 2.53]]), .06, 'chrome').line(across([[0, 2.24], [1.5, 2.24]]), .07, 'chrome').fill([[1.7, 2.1], [1.75, 2.5], [2.6, 2.62], [3.05, 2.5], [3.0, 2.12]], 'lamp', { both: true }).oval([2.2, 2.32], [.15, .13], 'white', { both: true }).fill([[2.6, 2.2], [2.6, 2.5], [2.9, 2.5], [2.9, 2.2]], 'amber', { both: true });
    c.fill(across([[0, .8], [1.8, .84], [1.7, 1.24], [0, 1.26]]), 'black').oval([2.3, 1.1], [.17, .13], 'lamp', { both: true }); plate(c, 1.6);
    c.view('rear');
    c.fill(across([[0, 3.95], [2.35, 3.95], [2.15, 5.05], [0, 5.12]]), 'glass', { soft: .2 }).line([[-.4, 4.02], [1.3, 4.18]], .05, 'dark').fill([[2.45, 2.9], [2.4, 4.4], [3.2, 4.4], [3.3, 2.9]], 'red', { both: true }).fill([[2.48, 3.2], [2.46, 3.5], [3.1, 3.5], [3.1, 3.2]], 'lamp', { both: true, alpha: .8 }).line([[2.38, 5.1], [2.4, 2.0], [0, 1.96]], .03, 'gap', { both: true }).line(across([[0, 3.3], [1.4, 3.3]]), .1, 'chrome').line(across([[0, 1.4], [3, 1.4]]), .06, 'gap', { alpha: .5 }); plate(c, 2.9);
  },
  parts(shell, c) { mirrors(shell, c, [3.0, 3.82, 3.45], [.26, .28, .32]); for (const x of [.55, -.55]) for (const s of [-1, 1]) shell.box([x, 3.14, s * 3.2], [.27, .035, .035], c.swatch('paint')); shell.box([-.1, 1.3, 0], [7.2, .62, 2.0], c.swatch('dark')); },
};

/** A mid-engined two-seater of the late 2010s, 15 by 6.4 by 3.9 feet on an 8.8-foot wheelbase, with no maker's badge. One waits hidden by
 *  the lakeside shelter in the park; it is made up. Low nose, the cabin forward, the engine under a louvered deck behind the seats,
 *  exhausts that leave through the deck, a fixed wing and a diffuser. */
const SUPERCAR = {
  name: 'supercar', cab: { cowl: [2.4, 2.82], head: [.25, 3.8], eye: [-1.05, 3.3], side: 1.12 },
  long: [-7.45, 7.55], tall: 3.92, across: 6.4, axles: [4.38, -4.38], track: 2.68, caliper: 'red', flare: .16, lean: .34, inset: .36, square: 2.8, bow: [1.1, .55], pillar: .2, gap: .14, sheet: 1024, round: 2.2, soft: .3, crease: 30,
  wheel: { radius: 1.12, width: .95, rim: .86, spokes: 5, style: 'twin' },
  top: [[-7.4, 2.92], [-6.9, 3.12], [-6.0, 3.24], [-4.6, 3.36], [-3.3, 3.5], [-2.3, 3.78], [-1.2, 3.9], [-.2, 3.86], [.6, 3.66], [1.5, 3.25], [2.4, 2.82], [3.3, 2.62], [4.5, 2.42], [5.6, 2.18], [6.6, 1.86], [7.2, 1.55]],
  belt: [[-7.4, 2.86], [-6.0, 3.14], [-4.6, 3.26], [-3.3, 3.16], [-1.8, 3.02], [.5, 2.94], [2.4, 2.76], [3.3, 2.56], [4.5, 2.36], [5.6, 2.12], [6.6, 1.8], [7.2, 1.48]],
  wide: [[-7.4, 2.7], [-6.4, 3.12], [-4.6, 3.2], [-2.0, 3.02], [0, 2.92], [2.4, 2.98], [4.4, 3.08], [5.8, 2.96], [6.8, 2.68], [7.2, 2.4]],
  sill: [[-7.4, .6], [-6.4, .46], [-4.0, .36], [4.0, .34], [6.8, .32], [7.2, .4]],
  nose: [[.35, .28], [.7, .32], [1.1, .16], [1.45, -.12], [1.85, -.5]], tail: [[.6, -.08], [1.1, -.2], [1.7, -.16], [2.3, .02], [2.9, .14]],
  draw(c) {
    plain(c, this, { sill: .62, mark: 'trim', glass: [[2.35, 2.84], [1.5, 3.22], [.6, 3.6], [-.2, 3.8], [-1.2, 3.84], [-2.2, 3.72], [-2.95, 3.42], [-2.2, 3.12], [-.5, 3.0], [1.2, 2.9]], posts: [],
      doors: [[[2.3, 2.8], [2.48, 1.8], [2.2, .9]], [[2.2, .9], [-2.1, .95]], [[-2.95, 3.4], [-2.55, 2.3], [-2.1, .95]], [[6.2, 1.7], [5.95, 1.0]]], handles: [] });
    // the side intake that feeds the engine, and a dark sill blade under the doors
    c.fill([[-2.45, 2.55], [-2.2, 1.3], [-3.0, 1.0], [-4.1, 1.15], [-4.35, 1.9], [-4.0, 2.75]], 'black', { soft: .7 }).fill([[-2.7, 2.3], [-2.55, 1.45], [-3.2, 1.25], [-3.95, 1.4], [-3.95, 2.3]], 'dark', { soft: .7 });
    c.fill([[3.2, .55], [3.0, .9], [-3.0, .95], [-3.3, .55]], 'black').line([[2.9, .92], [-2.9, .97]], .04, 'satin', { alpha: .5 });
    c.line([[4.0, 2.2], [2.6, 2.45], [-.5, 2.62], [-2.4, 2.66]], .05, 'gap', { soft: 1, alpha: .5 }); // the shoulder crease
    c.fill([[7.25, 1.55], [6.9, 1.78], [6.2, 1.98], [6.35, 1.8], [6.85, 1.56]], 'tint').line([[7.18, 1.6], [6.3, 1.9]], .05, 'drl');
    c.fill([[-6.9, 2.95], [-7.45, 2.95], [-7.45, 2.75], [-7.0, 2.78]], 'red').line([[-6.95, 2.9], [-7.45, 2.9]], .04, 'redlit');
    c.view('top');
    c.fill(both([[2.42, 0], [2.3, 1.2], [1.95, 2.1], [.6, 2.05], [.45, 1.2], [.5, 0]]), 'glass', { soft: .4 }).fill(both([[.45, 0], [.4, 1.5], [-2.0, 1.55], [-2.1, 0]]), 'glass', { soft: .3, alpha: .55 });
    c.fill(both([[-2.6, 0], [-2.7, 1.2], [-5.6, 1.25], [-5.7, 0]]), 'tint', { soft: .3 }); for (let i = 0; i < 12; i++) c.line([[-2.9 - i * .23, -1.1], [-2.9 - i * .23, 1.1]], .07, 'black'); // louvers over the engine
    c.fill([[6.0, 0], [5.9, .9], [4.6, 1.0], [4.4, 0]], 'black', { both: true, soft: .6, alpha: .7 }); // ducts in the bonnet
    c.view('front');
    c.fill(across([[0, .3], [2.95, .3], [2.95, .55], [0, .55]]), 'black').fill(across([[0, .55], [1.1, .6], [1.3, 1.05], [0, 1.1]]), 'black'); for (let i = 0; i < 4; i++) c.line([[-1.15, .66 + i * .1], [1.15, .66 + i * .1]], .02, 'trim');
    c.fill([[1.45, .6], [2.75, .62], [2.85, 1.15], [1.6, 1.2]], 'black', { both: true }).fill([[1.6, 1.25], [2.85, 1.25], [2.7, 1.55], [1.75, 1.45]], 'tint', { both: true }).line([[1.7, 1.33], [2.75, 1.35], [2.55, 1.6]], .05, 'drl', { both: true });
    c.fill([[-.5, 1.12], [.5, 1.12], [.5, 1.42], [-.5, 1.42]], 'trim').fill([[-.48, 1.14], [.48, 1.14], [.48, 1.4], [-.48, 1.4]], 'plate').text('EUREKA', [0, 1.24], .14, '#28406b', { wide: .8 });
    c.view('rear');
    c.fill(across([[0, .42], [2.9, .42], [2.6, 1.25], [0, 1.25]]), 'black'); for (const z of [-1.8, -1.1, -.4, .4, 1.1, 1.8]) c.line([[z, .45], [z, 1.2]], .06, 'trim');
    c.fill(across([[0, 1.4], [2.4, 1.45], [2.5, 2.4], [0, 2.4]]), 'black', { alpha: .85 }); for (let i = 0; i < 6; i++) c.line([[-2.3, 1.55 + i * .14], [2.3, 1.55 + i * .14]], .025, 'trim');
    c.fill([[2.1, 2.55], [2.95, 2.55], [2.95, 2.9], [2.35, 2.95]], 'red', { both: true }).line([[2.2, 2.75], [2.95, 2.75], [2.95, 2.4]], .05, 'redlit', { both: true });
    c.fill([[-.5, 2.48], [.5, 2.48], [.5, 2.78], [-.5, 2.78]], 'trim').fill([[-.48, 2.5], [.48, 2.5], [.48, 2.76], [-.48, 2.76]], 'plate').text('EUREKA', [0, 2.6], .14, '#28406b', { wide: .8 });
  },
  parts(shell, c) {
    mirrors(shell, c, [1.9, 3.0, 3.1], [.25, .16, .3]);
    const black = c.swatch('black'), dark = c.swatch('dark'), satin = c.swatch('satin'), paint = c.swatch('paint');
    // the fixed wing on two struts, and the blade of the splitter
    for (const s of [-1, 1]) shell.box([-6.9, 3.2, s * 1.2], [.05, .18, .05], black);
    shell.box([-6.95, 3.4, 0], [.36, .03, 2.3], paint); for (const s of [-1, 1]) shell.box([-6.95, 3.44, s * 2.31], [.4, .11, .02], black);
    shell.box([6.95, .3, 0], [.3, .025, 2.3], black);
    // two exhausts out of the deck, behind the cabin
    for (const s of [-1, 1]) {
      const ring = (y, r) => Array.from({ length: 12 }, (_, i) => [-4.3 + Math.cos(i / 12 * Math.PI * 2) * r * .9, y, s * .38 + Math.sin(i / 12 * Math.PI * 2) * r]);
      shell.tube([ring(3.05, .17), ring(3.52, .17), ring(3.55, .14)], satin, { caps: false }); shell.tube([ring(3.55, .14), ring(3.2, .12)], dark, { caps: true });
    }
    // the diffuser's fins under the tail
    for (const z of [-1.8, -1.1, -.4, .4, 1.1, 1.8]) shell.box([-6.8, .5, z], [.6, .14, .02], black);
    shell.box([0, .55, 0], [6.4, .25, 2.0], dark);
  },
};

/** Door mirrors on short stalks, painted outside with glass behind. A truck's are square, with flat sides. */
function mirrors(shell, c, [x, y, z], [a, b, d], finish = 'paint', square = false) {
  const sq = (v, e = .55) => Math.sign(v) * Math.abs(v) ** e;
  for (const s of [-1, 1]) {
    // a rounded box, longest across, tapering toward the front, with its glass facing back
    const ring = (o, k, e) => Array.from({ length: 16 }, (_, i) => { const t = -i / 16 * Math.PI * 2 * s; return [x + o, y + sq(Math.sin(t), e) * b * k, s * (z + sq(Math.cos(t), e) * d * k)]; });
    shell.tube(square ? [ring(a * .9, .78, .22), ring(a * .75, .93, .2), ring(a * .2, 1, .18), ring(-a * .55, 1, .18)] : [ring(a * .95, .25, .7), ring(a * .78, .7, .6), ring(a * .35, .95, .5), ring(-a * .35, 1, .5), ring(-a * .55, .98, .5)], c.swatch(finish), { caps: square });
    shell.tube(square ? [ring(-a * .56, .94, .2), ring(-a * .58, .88, .2), ring(-a * .575, .1, .2)] : [ring(-a * .55, .98, .5), ring(-a * .58, .9, .5), ring(-a * .56, .1, .5)], c.swatch('chrome'), { caps: false });
    const arm = c.swatch('black'); shell.box([x + .04, y - b * .55, s * (z - d * .95)], [.12, .06, d * .3], arm);
  }
}
const fin = (shell, c, x, y) => { const q = c.swatch('black'); for (const s of [-1, 1]) { const p = [[x + .28, y, 0], [x - .22, y - .02, s * .07], [x - .24, y + .24, 0]]; if (s > 0) shell.tri(...p, q, q, q); else shell.tri(p[0], p[2], p[1], q, q, q); } };

/** Wipers on the cowl, the brake calipers behind the wheels and the exhaust tips. `exhaust` lists them as [across, up]. */
function fittings(shell, c, s) {
  const black = c.swatch('black'), [cx, cy] = s.cab.cowl, half = s.across / 2;
  for (const [z0, z1] of [[-half * .72, -.1], [.02, half * .6]]) { shell.box([cx - .16, cy + .06, (z0 + z1) / 2], [.025, .02, (z1 - z0) / 2], black); shell.box([cx - .12, cy + .03, (z0 + z1) / 2 - .1], [.012, .035, .05], black); }
  const caliper = c.swatch(s.caliper || 'gray');
  for (const { x, y, z, side } of corners(s)) shell.box([x - s.wheel.rim * .48, y + s.wheel.rim * .4, z + side * s.wheel.width * .12], [.11, .15, .08], caliper);
  const chrome = c.swatch('chrome'), dark = c.swatch('dark');
  for (const [z, up] of s.exhaust || []) {
    const ring = (x, r) => Array.from({ length: 12 }, (_, i) => [x, up + Math.sin(i / 12 * Math.PI * 2) * r, z + Math.cos(i / 12 * Math.PI * 2) * r]);
    shell.tube([ring(s.long[0] + .7, .11), ring(s.long[0] + .02, .11), ring(s.long[0] - .04, .12)], chrome, { caps: false }); shell.tube([ring(s.long[0] - .04, .09), ring(s.long[0] + .25, .09)], dark, { caps: true });
  }
}

export const MODELS = { k5: K5, sedan: SEDAN, suv: SUV, pickup: PICKUP, van: VAN, supercar: SUPERCAR };

/** Geometry and material of one type, built when the first car of it is needed. `low` is the whole car in few triangles, for a distance. */
export function build(name, { small = false, aniso = 8 } = {}) {
  const s = MODELS[name], c = new Sheet(s, small ? 1024 : s.sheet || 2048); s.draw(c);
  const body = new Shell(), low = new Shell(), shape = skin(body, s, c.at, small ? .75 : 1); s.parts(body, c, shape); fittings(body, c, s); skin(low, s, c.at, 0);
  const rim = new Shell(), color = Object.fromEntries(['rim', 'dark', 'disc', 'face'].map((k) => [k, c.swatch(k)])); Object.assign(color, { tire: c.swatch('rubber'), lip: c.swatch('face'), rotor: c.swatch('gray') }); wheel(rim, { ...s.wheel, color });
  for (const { x, y, z, side } of corners(s)) {
    const ring = (r, o) => Array.from({ length: 12 }, (_, i) => [x + Math.cos(i / 6 * Math.PI) * r, y + Math.sin(i / 6 * Math.PI) * r * side, z + side * o]), { radius: R, width: w, rim: q } = s.wheel;
    low.tube([ring(R, -w / 2), ring(R, w / 2), ring(q, w / 2)], color.tire, { caps: false }); low.tube([ring(q, w / 2), ring(.05, w * .4)], color.face, { caps: false });
  }
  const maps = c.textures(aniso);
  return { spec: s, body: body.finish(s.crease), wheel: rim.finish(40), low: low.finish(50), material: bodyMaterial(maps), maps, swatch: (q) => c.swatch(q), dispose() { for (const g of [this.body, this.wheel, this.low]) g.dispose(); this.material.dispose(); for (const m of maps) m.dispose(); } };
}

/** The four wheels' places in the car's own frame. The off side wheels are turned round so that every face looks out. */
export const corners = (s) => s.axles.flatMap((x) => [1, -1].map((side) => ({ x, y: s.wheel.radius, z: side * s.track, side })));
export { THREE };
