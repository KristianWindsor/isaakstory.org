// Deterministic checks for the part of the Eureka ride that runs without WebGL.
import { data, withScripts } from './town-scripts.mjs';

await withScripts(async load => {
const [{ TownPhysics }, { approached, Motion, mph }, { massOf, post, tree, Surroundings }, { obstacles }, { works }, { Mesher }, { Terrain }, { Site }] = await Promise.all(
  ['town-physics.js', 'motion.js', 'things.js', 'traffic.js', 'works.js', 'kit.js', 'ground.js', 'buildings.js'].map(load));

function check(pass, message) {
  if (!pass) throw new Error(message);
}

const east = { x: 0, z: 0, dx: 1, dz: 0, car: true, actor: {} };
const horse = { ...east, car: false, actor: {} };
const onFoot = z => ({ x: 0, z });
const step = (m, seconds, input, fps = 60, clear = () => true) => {
  for (let i = 0; i < Math.round(fps * seconds); i++) {
    m.update(1 / fps, { drive: 0, steer: 0, ...input }, clear, 0);
  }
};
check(!approached([east], onFoot(3), onFoot(3)), 'A stationary visitor must stay on foot');
check(!approached([east], onFoot(2), onFoot(3)), 'Stepping away must not trigger a ride');
check(!approached([east], onFoot(8), onFoot(7)), 'Must reach the car first');
check(!approached([east], onFoot(4), onFoot(3), east.actor), 'Exit must not immediately remount');
check(approached([east], onFoot(4), onFoot(3)) === east, 'Running board approach');
check(approached([horse], onFoot(3), onFoot(2)) === horse, 'Saddle approach');

for (const ride of [east, horse]) {
  const start = () => new Motion(ride, false);
  const normal = start(), fast = start(), slowFrames = start();
  const full = { drive: 1, boost: true };
  step(normal, 8, { drive: 1 });
  step(fast, 8, full);
  step(slowFrames, 8, full, 10);
  check(fast.speed > normal.speed * 1.5, 'Extra throttle has a distinct top speed');
  check(Math.abs(fast.x - slowFrames.x) < .01, 'Speed must be independent of frame rate');
  check(fast.x > 300 && Math.abs(fast.z) < .01, 'Start in the direction of travel');
  check(ride.car ? fast.gear === 2 : fast.gait.name === 'Gallop', 'Top gear or gallop');
  step(fast, .5, { steer: 1, drive: 1 });
  check(fast.z < 0, 'Left turns toward the north when facing east');
  step(fast, 4, { brake: true });
  check(fast.speed === 0, 'Brake to a stop');
  step(fast, 1, { drive: -1 });
  check(fast.speed < 0 && mph(fast.speed) < 11, 'Reverse at a manageable speed');
  const wall = start();
  step(wall, 10, full, 10, x => x < 260 || x > 262);
  check(wall.x < 260 && wall.x > 258 && wall.speed === 0, 'Do not skip thin walls');
  step(wall, 1, { drive: -1 });
  check(wall.x < 258, 'Allow reversing away from an obstruction');

  // Index zero is a valid building. Capture contact on the first blocked
  // substep even if the throttle was released just before the impact.
  const building = (x, z, _yaw, contact) => {
    if (x <= .4) return true;
    if (contact) Object.assign(contact, { building: 0, x, z });
    return false;
  };
  for (const fps of [10, 60, 144]) {
    const hit = start();
    hit.speed = ride.car ? 132 : 64;
    hit.update(1 / fps, { drive: 0, steer: 0 }, building, 0);
    check(hit.crash?.building === 0 && hit.speed === 0, 'Register a full-speed building crash');
    hit.update(1 / fps, full, building, 0);
    check(!hit.crash, 'Do not repeat a crash while stopped against a wall');
    const fence = start();
    fence.speed = ride.car ? 132 : 64;
    fence.update(1 / fps, full, x => x < .4, 0);
    check(!fence.crash && fence.impact > 0, 'Stop at the edge of the map');
  }
  const bump = start();
  bump.speed = normal.speed;
  bump.update(.1, { drive: 1, steer: 0 }, building, 0);
  check(!bump.crash && bump.wall && bump.impact > 0, 'A normal-speed bump must sound without moving the building');

  // The original sweep must identify the actual person, including when
  // backing up. Do not require boost or a previous building crash.
  const person = { person: true, x: 4, z: 0 };
  for (const speed of [normal.speed, -5]) {
    const m = start();
    m.speed = speed;
    m.update(1 / 60, { drive: 0, steer: 0 }, (_x, _z, _yaw, contact) => {
      Object.assign(contact, { thing: person, mass: massOf(person) });
      return false;
    }, 0);
    check(m.crash?.thing === person && Math.sign(m.crash.vx) === Math.sign(speed), 'Keep the pedestrian and impact direction');
    check(m.speed / speed > 0 && m.speed / speed < 1 && !m.impact, 'Carry through a pedestrian hit without a second bump');
  }

  // Everything else follows the same rule by its mass. A sign flies at any
  // speed, a tree takes a run and a boxcar as much speed as a building.
  const meets = (thing, speed, still) => {
    const m = start(), open = { x0: -900, x1: 900, z0: -900, z1: 900 }, life = { site: { at() {} }, actors: [], fixtures: [thing] };
    m.speed = speed;
    for (let i = 0; i < 60 && !m.crash && !m.impact; i++) m.update(1 / 60, { drive: 1, boost: speed > normal.speed, steer: 0, still }, obstacles(life, m, open, still), 0);
    return m;
  };
  const sign = () => post(12, 0, .3, 9, .05), elm = () => tree(12, 0, .6, 40, 20), top = ride.car ? 130 : 62;
  check(meets(sign(), 6).crash && meets(sign(), 6).speed > 5, 'A sign gives way at a walk');
  check(!meets(elm(), 12).crash && meets(elm(), 12).impact > 0, 'A tree stops a slow ride');
  const felled = meets(elm(), top);
  check(felled.crash?.mass > .2 && felled.speed > top / 2 && felled.speed < top, 'A fast ride goes on through a tree');
  const boxcar = { name: 'boxcar', x: 25, z: 0, dx: 0, dz: 1 };
  check(!meets(boxcar, top * .4).crash && meets(boxcar, top).crash, 'A boxcar takes more speed than a tree');
  check(!meets(elm(), top, true).crash && meets(elm(), top, true).impact > 0, 'With reduced motion a tree stays put');
  check(!meets(sign(), 30, true).crash && !meets(sign(), 30, true).impact, 'With reduced motion a sign lets rides by');
}
const car = new Motion(east), pony = new Motion(horse);
step(car, .5, { steer: 1 });
step(pony, .5, { steer: 1 });
check(car.yaw === -Math.PI / 2 && pony.yaw > car.yaw, 'Only a horse can turn in place');
console.log('Checked Eureka ride controls and motion.');

// Play the same shot at different frame rates on an otherwise empty field.
const field = { x0: -700, x1: 700, z0: -700, z1: 700 };
function house(x, index) {
  const box = { x, y: 10, z: 0, angle: 0, w: 20, h: 20, d: 20 };
  return { index, x, y: 10, z: 0, h: 20, mass: 1, radius: 18, boxes: [box] };
}
const flat = () => 0;
const parked = { x: -75, z: 0, yaw: -Math.PI / 2 };
const shot = { building: 0, car: true, vx: 124, vz: 0, x: -10, z: 0 };
function shoot(hit, fps) {
  const physics = new TownPhysics(hit.thing ? [] : [house(0, 0)], flat, hit.car, field);
  const body = physics.launch(hit);
  for (let i = 0; i < fps; i++) physics.advance(1 / fps, parked);
  return body;
}
const high = shoot(shot, 60), low = shoot(shot, 10);
check(high.position.distanceTo(low.position) < .001, 'Fixed physics timestep independent of display rate');
check(high.position.y > shoot({ ...shot, vx: 113 }, 60).position.y, 'Speed determines launch height');
const left = shoot({ ...shot, z: -5 }, 60), right = shoot({ ...shot, z: 5 }, 60);
check(left.angularVelocity.y * right.angularVelocity.y < 0, 'Opposite corner hits reverse the spin');

for (const car of [true, false]) {
  const hit = { car, thing: { person: true, x: 0, z: 0 }, vx: car ? 45 : 31, vz: 0 };
  const person = shoot(hit, 60);
  check(person.position.distanceTo(shoot(hit, 10).position) < .001, 'Pedestrian flight independent of display rate');
  check(person.position.y > 12 && person.position.x > 10 && person.angularVelocity.length() > 1,
    'A person tumbles up and away from the ride');
  const town = new TownPhysics([house(45, 0)], flat, car, field);
  const first = town.launch(hit);
  const second = town.launch({ ...hit, thing: { person: true, x: -15, z: 0 }, vx: -5 });
  for (let i = 0; i < 300; i++) town.advance(1 / 60, parked);
  check(first !== second && second.position.x < -15 && town.loose.size === 2 && !town.loose.has(0),
    'Separate pedestrian hits leave standing buildings in place');
}
console.log('Checked pedestrian launches from both rides and contacts with buildings.');

const physics = new TownPhysics([house(0, 0)], flat, true, field);
const body = physics.launch(shot);
let impacts = 0;
for (let i = 0; i < 1800; i++) {
  physics.advance(1 / 60, parked);
  if (physics.events.splice(0).some(e => e.type === 'bounce') && body.velocity.y > 12) impacts++;
}
check(impacts >= 2, 'The ground must produce successive rebounds');
check(body.position.length() > 100 && body.velocity.length() < 2, 'A house comes to rest away from its original lot');
// Drive into the stopped house after the engine has had time to put it to sleep.
const chase = { ...parked, x: body.position.x - 55, z: body.position.z };
for (let i = 0; i < 80; i++) {
  physics.advance(1 / 60, chase);
  chase.x += 1.2;
}
check(physics.events.some(e => e.type === 'hit') && body.position.y > 18, 'The bumper can launch the same house again');

const street = new TownPhysics([0, 130, 165, 198].map(house), flat, true, field);
street.launch(shot);
for (let i = 0; i < 300; i++) street.advance(1 / 60, parked);
check(street.loose.size > 1, 'A flying house can knock another building loose');
console.log('Checked building launches, spin, rebounds, repeat hits and chain reactions.');

// Knock over every work of the old surveys and one of each kind of rig and tree. Each must fly up, keep
// bouncing, and come to rest on the ground, inside the field, with every piece of it loose.
const terrain = new Terrain(data('terrain')), ground = (x, z) => terrain.height(x, z);
const around = { x0: -1800, x1: 1800, z0: -1800, z1: 1800 }, away = { x: 1700, z: 1700, yaw: 0 };
let flown = 0;
function knock(thing, car, name) {
  const speed = car ? 130 : 62, { x, z } = thing, physics = new TownPhysics([], ground, car, around);
  const first = physics.launch({ thing, car, vx: speed * .8, vz: speed * .6, x: x - 3, z: z - 2 }), bodies = [...physics.loose.values()], foot = first.position.y;
  let top = 0, bounces = 0;
  for (let i = 0; i < 60 * 40; i++) {
    physics.advance(1 / 60, away);
    top = Math.max(top, first.position.y - foot);
    bounces += physics.events.splice(0).filter(e => e.type === 'bounce' && e.body === first).length;
    for (const { position: p } of bodies) check(p.y > ground(p.x, p.z) - 1.5, `${name} sinks into the ground`);
  }
  check(top > 8, `${name} only rises ${top.toFixed(1)} ft`);
  check(massOf(thing) <= .1 || bounces > 1, `${name} doesn't bounce`);
  check(bodies.every(b => b.velocity.length() < 3), `${name} never comes to rest`);
  check(first.position.distanceTo({ x, y: foot, z }) > 20, `${name} hardly moves`);
  flown += bodies.length;
  return bodies;
}
const kinds = new Set();
for (const year of [1893, 1898, 1904, 1913, 1921]) {
  const survey = data(year), { things } = works(new Mesher(), survey, ground, new Site(survey.buildings), {});
  const stays = ['platform', 'ramp', 'turntable'];
  check(things.length >= survey.features.filter(f => !stays.includes(f.type)).length, `Something of ${year} can't be knocked loose`);
  things.forEach((thing, i) => {
    check(thing.range.count > 0 && thing.range.indices > 0, `Nothing is drawn for a thing of ${year}`);
    const kind = [Math.round(thing.tall), massOf(thing).toFixed(1)].join();
    if (kinds.has(kind)) return;
    kinds.add(kind);
    knock(thing, i % 2 === 0, `Thing ${i} of ${year}, ${kind}`);
  });
}
for (const tall of [5, 20, 45, 80]) knock(tree(100, 200, .6, tall, tall * .5), true, `A tree of ${tall} ft`);
for (const name of ['saddle', 'grain', 'heaped', 'empty', 'sled', 'buggy', 'auto', 'boxcar', 'coach', 'engine']) {
  const bodies = knock({ name, x: 60, z: 40, dx: 0, dz: 1 }, name !== 'auto', name);
  check(bodies.length === { grain: 4, heaped: 4, empty: 4, sled: 5, buggy: 2 }[name] || bodies.length === 1, `The ${name} comes apart in ${bodies.length} pieces`);
}
console.log(`Checked ${flown} flying trees, poles, tanks, animals and wagons.`);

// A flying house clears the trees in its way, and a car that comes down on a row of parked cars scatters them.
const orchard = [60, 85, 110, 135].map(x => tree(x, 0, .6, 30, 14)), row = Array.from({ length: 14 }, (_, i) => ({ name: 'auto', x: 60 + i * 16, z: 0, dx: 0, dz: 1 }));
const fly = (plans, hit, life) => {
  const physics = new TownPhysics(plans, flat, true, field, { things: new Surroundings({ actors: [], fixtures: [], ...life }) });
  physics.launch(hit);
  for (let i = 0; i < 300; i++) physics.advance(1 / 60, parked);
  return [...physics.loose.values()].filter(b => b.plan.thing);
};
check(fly([house(0, 0)], shot, { fixtures: orchard }).length > 0, 'A flying house can fell a tree');
const auto = { name: 'auto', x: 0, z: 0, dx: 1, dz: 0 };
check(fly([], { thing: auto, car: true, vx: 90, vz: 0, x: -5, z: 0 }, { actors: [auto, ...row] }).length > 1, 'A flying car can knock another car loose');
const driven = { ...auto, path: [] };
check(fly([], { thing: driven, car: true, vx: 90, vz: 0, x: -5, z: 0 }, { actors: [driven] }).every(b => b.position.length() > 60), 'A car in traffic flies like a parked one');
console.log('Checked chain reactions between buildings, trees and cars.');
});
