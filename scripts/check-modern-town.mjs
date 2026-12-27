// The town of 2020 without a browser: traffic must stay on the asphalt, and parked cars must leave room for each other, for the sidewalks and for whoever drives one away.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const check = (pass, message) => { if (!pass) throw new Error(message); };
const town = new URL('../website/eureka/', import.meta.url), data = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, town), 'utf8'));

// The page tells the browser where to find three.js. Here a copy of the scripts names the file itself.
const copy = mkdtempSync(join(tmpdir(), 'eureka-'));
try {
  cpSync(new URL('js', town), join(copy, 'js'), { recursive: true });
  cpSync(new URL('vendor', town), join(copy, 'vendor'), { recursive: true });
  writeFileSync(join(copy, 'package.json'), '{ "type": "module" }');
  const three = pathToFileURL(join(copy, 'vendor', readdirSync(join(copy, 'vendor')).find((f) => /^three-.*\.js$/.test(f)))).href;
  for (const dir of ['js', 'js/modern']) for (const f of readdirSync(join(copy, dir))) if (f.endsWith('.js')) {
    const path = join(copy, dir, f); writeFileSync(path, readFileSync(path, 'utf8').replace(/ from 'three';/g, ` from '${three}';`));
  }
  const load = (name) => import(pathToFileURL(join(copy, 'js', name)).href);
  const [{ distanceToEdge, seeded }, { Site }, { FRAME, Streets }, { apart, at, crossings, rounds }, { Life }, { MODELS }, { Fleet }, { posts }, { clearStart, obstacles, rides }, { Motion }] = await Promise.all(
    ['kit.js', 'buildings.js', 'modern/streets.js', 'modern/routes.js', 'modern/life.js', 'modern/cars.js', 'modern/fleet.js', 'modern/works.js', 'traffic.js', 'motion.js'].map(load));

  const survey = data(2020), streets = new Streets(survey, data('terrain').far), site = new Site(survey.buildings);
  const corners = (q, long, wide) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [q.x + q.dx * long / 2 * a - q.dz * wide / 2 * b, q.z + q.dz * long / 2 * a + q.dx * wide / 2 * b]);
  const inPicture = (x, z) => Math.min(x - FRAME.x, FRAME.x + FRAME.w - x, z - FRAME.z, FRAME.z + FRAME.d - z) > 30;
  const onRoad = (x, z) => (inPicture(x, z) ? streets.edge(x, z) : Math.min(...survey.streets.filter((s) => s.highway).map((s) => distanceToEdge(s.line, x, z, false) - s.width / 2)));

  // every round, one car length at a time
  const ways = rounds(survey.streets); let miles = 0;
  check(ways.length === 4, `Only ${ways.length} of the 4 rounds can be driven`);
  ways.forEach((r, i) => {
    for (let k = 1; k + 1 < r.path.length; k++) {
      const [x, z, v] = r.path[k], a = r.path[k - 1], b = r.path[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = { x, z, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l };
      check(v > 0, `Round ${i + 1} stands still at ${x.toFixed()}, ${z.toFixed()}`);
      const off = Math.max(...corners(q, 13, 6).map((p) => onRoad(...p)));
      check(off < .5, `Round ${i + 1} leaves the asphalt by ${off.toFixed(1)} ft at ${x.toFixed()}, ${z.toFixed()}`);
    }
    miles += r.total / 5280;
  });
  check(crossings(survey.streets).every((c) => c.a.name !== 'unnamed' && c.b.name !== 'unnamed'), 'A crossing without a name');

  // the traffic must brake in time for a car left in its lane, along it or across it, for the visitor's own car and for people
  const traffic = (extra) => { const life = Object.assign(Object.create(Life.prototype), { streets, density: 1, rnd: seeded('life2020'), fleet: { parked: [], moving: [] } }); life.drive(); return Object.assign(Object.create(Fleet.prototype), { h: () => 0, groups: [], shade: { instanceMatrix: {} }, kind: (name) => ({ spec: MODELS[name] }), ...life.fleet, ...extra }); };
  const box = (q) => { const { long: [back, front], across } = MODELS[q.name]; return { ...q, long: front - back, wide: across }; };
  let stops = 0;
  for (const [i, { round, name }] of traffic().moving.entries()) for (let s = 300; s < round.total - 60; s += 450) for (const way of ['left', 'across', 'ride', 'person']) {
    const [x, z] = at(round, s), a = at(round, s, -4), b = at(round, s, 4), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l;
    const there = way === 'person' ? { x, z } : { name: 'k5', x, z, dx: way === 'across' ? -v : u, dz: way === 'across' ? u : v, left: way !== 'ride' };
    const fleet = traffic(way === 'person' ? {} : way === 'ride' ? { ride: there } : { parked: [there] }), q = fleet.moving[i];
    fleet.moving = [q]; q.s = s - 260; q.v = at(round, q.s)[2]; fleet.place(q);
    for (let t = 0; t < 600; t++) {
      fleet.update(1 / 30, null, way === 'person' ? [there] : []);
      check(way === 'person' ? Math.hypot(q.x - x, q.z - z) > 10 : apart(box(q), box(there), 1), `The ${name} of round ${i + 1} runs into a ${way === 'person' ? way : 'car'} (${way}) at ${x.toFixed()}, ${z.toFixed()}`);
    }
    check(q.v < .5 && Math.hypot(q.x - x, q.z - z) < 40, `The ${name} of round ${i + 1} doesn't wait at ${x.toFixed()}, ${z.toFixed()} (${way})`); stops++;
  }

  const trees = survey.trees.map((t) => Life.prototype.root.call({ streets }, t)).filter(([x, z, tall]) => tall > 14 && !site.at(x, z));
  const poles = posts(survey, streets), kinds = ['utility_pole', 'street_light', 'light_mast', 'mast'];
  check(poles.length === survey.features.reduce((n, f) => n + (kinds.includes(f.type) ? 1 : f.legs ? f.legs.length + 1 : 0), 0), 'A pole or a leg of the water tower that no car would notice');
  const fixtures = [...poles, ...trees.map(([x, z]) => ({ x, z, dx: 1, dz: 0, half: .6, width: .6 }))];
  // park as the page does, once for a desktop and once for a phone; the ground picture isn't read, so all ground counts as hard
  const counts = [1, .5].map((density) => {
    const life = Object.assign(Object.create(Life.prototype), { survey, streets, site, density, hard: () => 1, rnd: seeded('life2020'), placed: [], fleet: { parked: [] }, fixtures });
    life.park();
    const cars = life.placed;
    cars.forEach((c, i) => {
      const at = `${c.x.toFixed()}, ${c.z.toFixed()}`;
      for (const o of cars.slice(i + 1)) if (Math.hypot(o.x - c.x, o.z - c.z) < 30) check(apart(c, o, .5), `Two parked cars touch at ${at}`);
      for (const [x, z] of corners(c, c.long, c.wide)) {
        const d = streets.edge(x, z);
        check(!site.at(x, z), `A car is parked in a wall at ${at}`);
        check(d < 1 || d > 5 || streets.curbed(x, z) < .5 || streets.lowered(...streets.foot(x, z)) > 0, `A car blocks the sidewalk at ${at}`);
      }
    });
    // a visitor must be able to drive off, forward or backward, past the other cars, the poles, the trees and the walls
    life.actors = life.fleet.parked;
    const anywhere = { x0: -9e3, x1: 9e3, z0: -9e3, z1: 9e3 };
    for (const ride of rides(life)) {
      const { actor } = ride;
      actor.claimed = true;
      const goes = [1, -1].some((drive) => [0, .5, -.5, 1, -1].some((steer) => {
        const motion = new Motion(ride, false); clearStart(life, motion, anywhere);
        const { x, z } = motion; for (let t = 0; t < 90; t++) motion.update(1 / 30, { drive, steer }, obstacles(life, motion, anywhere), 0);
        return Math.hypot(motion.x - x, motion.z - z) > 12;
      }));
      actor.claimed = false;
      check(goes, `The ${actor.name} at ${actor.x.toFixed()}, ${actor.z.toFixed()} is boxed in`);
    }
    return cars.length;
  });
  console.log(`Checked ${miles.toFixed(1)} miles of traffic, ${stops} stops and ${counts.join(' + ')} parked cars in the town of 2020.`);
} finally {
  rmSync(copy, { recursive: true });
}
