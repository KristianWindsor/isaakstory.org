// Each photograph must sit exactly on the view from its calibrated camera, at any window size.
import { readFile } from 'node:fs/promises';
import { aim, cameraFor, fitPrint, lensOn } from '../website/eureka/js/lens.js';

const { views } = JSON.parse(await readFile(new URL('../website/eureka/data/views.json', import.meta.url)));
const fail = message => { throw new Error(message); };
const screens = [[1440, 900], [1600, 700], [900, 600], [390, 844], [844, 390], [320, 568]];
for (const photo of views) for (const year of photo.years) {
  const view = cameraFor(photo, year);
  // Someone stepping away should face the subject, not the sky or the ground.
  const { look } = aim(view);
  if (!view.elevated && Math.abs(look) > .3) fail(view.id + ' leaves a visitor facing ' + look);
}
for (const photo of views) for (const year of photo.years) for (const [width, height] of screens) {
  const view = cameraFor(photo, year);
  const [W, H] = view.size, [u, v, w, h] = view.print || [0, 0, 1, 1], name = `${view.id} in ${year} at ${width}×${height}`;
  const room = { left: width * .08, top: 60, width: width * .84, height: height - 170 };
  const rect = fitPrint(view, room), lens = lensOn(view, rect, { width, height });
  if (rect.left < room.left - 1e-9 || rect.top < room.top - 1e-9 || rect.width > room.width + 1e-9 || rect.height > room.height + 1e-9) fail(name + ' leaves its room');
  if (Math.abs(rect.width / rect.height * (H * h) / (W * w) - 1) > 1e-12) fail(name + ' is stretched');
  const k = 2 * Math.tan(view.fov * Math.PI / 360) / H;
  // Follow the ray through each corner and the middle of the print back to the screen.
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) {
    const right = ((u + a * w) - (view.center ?? .5)) * W * k, up = (view.shift - (v + b * h)) * H * k;
    const x = lens.cx * width + right * lens.focal * height, y = lens.cy * height - up * lens.focal * height;
    if (Math.hypot(x - rect.left - a * rect.width, y - rect.top - b * rect.height) > 1e-6) fail(name + ' is out of line with its camera');
  }
}
console.log(`Checked ${views.length} photographs against their cameras in ${screens.length} window sizes.`);
