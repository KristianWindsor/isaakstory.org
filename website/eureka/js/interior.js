// Interior, Eureka Pioneer Museum 328. Looking down the shop from the
// threshold is an interpretation. The print supplies the arrangement of
// goods, not measurements, paint colors or an inventory for any one year.
import { LAYER as L, rgb, seeded, shade } from './kit.js';

export function hardwareInterior(m, west, east, rear, front, floor) {
  const mid = (west + east) / 2, random = seeded('hardware');
  const oak = rgb(0x845932), walnut = rgb(0x513324), pine = rgb(0xb28451);
  const brass = rgb(0xd8ad5d), tin = rgb(0xa59f90), iron = rgb(0x352c28), ivory = rgb(0xeadab8);
  // Local coordinates from the front wall, depth positive toward the alley.
  const point = (x, y, d) => [mid + x, floor + y, front - d];
  const beam = (a, b, size, color) => m.beam(point(...a), point(...b), size, L.paint, color);
  const box = (x, y, d, w, h, len, color, layer = L.paint) => {
    const a = mid + x - w / 2, b = front - d - len / 2;
    m.prism([[a, b], [a + w, b], [a + w, b + len], [a, b + len]], floor + y, floor + y + h,
      layer, color, { bottom: true, ao0: .82 });
  };
  const can = (x, y, d, h, r, c, r2 = r) =>
    m.cylinder(mid + x, front - d, floor + y, floor + y + h, r, r2, 10, L.paint, c);
  const length = front - rear - .4;
  box(0, -.28, length / 2, 20.7, .3, length, ivory, L.plank);
  box(0, 13.6, length / 2, 20.7, .24, length, pine, L.clapboard);
  box(0, 0, length, 20.7, 13.65, .22, oak, L.plank);
  for (const s of [-1, 1]) box(s * 10.3, 0, length / 2, .2, 13.65, length, oak, L.plank);

  // Shelves and the little pulls on the hardware drawers at left.
  box(-9.4, .1, 34, 1.6, 11.6, 54, walnut);
  for (let row = 0; row < 6; row++) {
    for (let i = 0; i < 33; i++) {
      const d = 7.5 + i * 1.28, y = 3.6 + row * .71;
      box(-8.54, y, d, .13, .65, 1.19, shade(oak, random.range(.69, 1.06)));
      box(-8.44, y + .29, d, .13, .09, .24, brass);
    }
  }
  for (const y of [3.45, 8, 9.75, 11.5]) {
    box(-9.25, y, 34, 2, .16, 54, pine);
    if (y < 8 || y > 11) continue;
    for (let i = 0; i < 36; i++) can(-8.91, y + .16, 8 + 1.42 * i, random.range(.6, 1.48), .51, random.pick([tin, ivory, iron]));
  }
  // The counter comes to the hips of the men beside it in the print.
  box(-6, 0, 31, 2.95, 1.75, 44, oak, L.plank);
  box(-6, 1.75, 31, 3.22, .2, 44, walnut);
  box(-6, 3, 31, 3.25, .21, 44, pine);
  for (let i = 0; i < 11; i++) {
    const d = 9 + i * 4;
    box(-4.6, 1.92, d, .16, 1.08, .16, walnut);
    for (let j = 1; j < 5; j++) can(-5, 1.95, d + j * .8, .58, .26, random.pick([tin, ivory, brass]));
  }
  for (let d = 11; d <= 22; d += 1.6) {
    for (let i = 0; i < 3; i++) {
      const y = .03 + .72 * i;
      can(-3.65, y, d, .72, .62, shade(tin, .82 + i * .08), .72);
      can(-3.65, y + .64, d, .07, .74, iron);
    }
  }
  // Display case, brass edges and a rail of goods above the counter.
  for (const x of [-6.8, -5.2]) {
    for (const d of [12, 15.5, 19]) beam([x,3.2,d], [x,4.7,d], .07, brass);
    beam([x,4.7,12], [x,4.7,19], .1, brass);
  }
  for (let d = 13; d <= 33; d += 2.1) {
    const drop = random.range(5.2, 8.4);
    beam([-6.8,10,d], [-6.8,drop,d], .05, tin);
    can(-6.8, drop, d, .66, .47, random.pick([tin, brass, ivory]), .3);
  }
  beam([-6.8,10,12], [-6.8,10,34], .12, pine);
  for (const d of [12, 34]) beam([-6.8,10,d], [-6.8,13.6,d], .12, iron);
  // Crates, the high chair on the right and stacks of packed goods.
  for (let d = 10; d < 60; d += 4.9) {
    for (let i = 0; i < 2; i++) box(5.6, .04 + 1.27 * i, d, 5.1, 1.24, 4.78, shade(ivory, random.range(.72, 1)), L.plank);
    if (d > 20) box(4.7, 2.58, d, 3.2, random.range(.72, 2.5), 3.6, pine, L.plank);
  }
  for (const x of [4.6, 6.45]) {
    for (const d of [15.4, 17.5]) beam([x, 2.6, d], [x, d > 17 ? 7.73 : 5.93, d], .14, pine);
    beam([x, 5.93, 15.4], [x, 5.93, 17.5], .16, pine);
  }
  box(5.55, 5.07, 16.43, 2.12, .22, 2.39, pine);
  for (let i = 1; i < 5; i++) beam([4.6 + i * .37, 5.28, 17.5], [4.6 + i * .37, 7.63, 17.5], .09, pine);
  box(5.55, 7.46, 17.5, 2.12, .36, .16, pine);
  for (let d = 15; d < 49; d += 3.5) {
    const loop = a => [8.7, 9.4 + 1.5 * Math.sin(a), d + .82 * Math.cos(a)];
    for (let i = 0; i < 16; i++) beam(loop(i * Math.PI / 8), loop((i + 1) * Math.PI / 8), .16, iron);
  }
  beam([8.7,10.8,14], [8.7,10.8,49], .14, pine);
  for (const d of [14, 49]) beam([8.7,10.8,d], [10.3,10.8,d], .14, pine);
  for (const d of [15, 30, 45, 60]) {
    beam([0, 13.6, d], [0, 9.6, d], .045, iron);
    can(0, 9.12, d, .48, 1.03, ivory, .27);
    can(0, 8.22, d, .9, .35, ivory, .22);
    can(0, 7.95, d, .32, .46, brass, .36);
    can(0, 7.66, d, .3, .19, brass, .46);
    for (const s of [-1, 1]) {
      beam([s*.23,8,d], [s*.68,8.4,d], .06, brass);
      beam([s*.68,8.4,d], [s*.79,9.2,d], .06, brass);
    }
  }
}
