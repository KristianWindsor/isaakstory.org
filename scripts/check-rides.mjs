// Deterministic checks for the part of the Eureka ride that runs without WebGL.
import { HousePhysics } from '../website/eureka/js/house-physics.js';
import { approached, Motion, mph } from '../website/eureka/js/motion.js';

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
    check(!fence.crash && fence.impact > 0, 'Keep normal collisions with non-buildings');
  }
  const bump = start();
  bump.speed = normal.speed;
  bump.update(.1, { drive: 1, steer: 0 }, building, 0);
  check(!bump.crash && bump.wall && bump.impact > 0, 'A normal-speed bump must sound without moving the building');

  // The original sweep must identify the actual person, including when
  // backing up. Do not require boost or a previous building crash.
  const person = { x: 4, z: 0 };
  for (const speed of [normal.speed, -5]) {
    const m = start();
    m.speed = speed;
    m.update(1 / 60, { drive: 0, steer: 0 }, (_x, _z, _yaw, contact) => {
      contact.person = person;
      return false;
    }, 0);
    check(m.crash?.person === person && Math.sign(m.crash.vx) === Math.sign(speed), 'Keep the pedestrian and impact direction');
    check(m.speed / speed > 0 && m.speed / speed < 1 && !m.impact, 'Carry through a pedestrian hit without a second bump');
  }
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
  const physics = new HousePhysics(hit.person ? [] : [house(0, 0)], flat, hit.car, field);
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
  const hit = { car, person: { x: 0, z: 0 }, vx: car ? 45 : 31, vz: 0 };
  const person = shoot(hit, 60);
  check(person.position.distanceTo(shoot(hit, 10).position) < .001, 'Pedestrian flight independent of display rate');
  check(person.position.y > 12 && person.position.x > 10 && person.angularVelocity.length() > 1,
    'A person tumbles up and away from the ride');
  const town = new HousePhysics([house(45, 0)], flat, car, field);
  const first = town.launch(hit);
  const second = town.launch({ ...hit, person: { x: -15, z: 0 }, vx: -5 });
  for (let i = 0; i < 300; i++) town.advance(1 / 60, parked);
  check(first !== second && second.position.x < -15 && town.loose.size === 2 && !town.loose.has(0),
    'Separate pedestrian hits leave standing buildings in place');
}
console.log('Checked pedestrian launches from both rides and contacts with buildings.');

const physics = new HousePhysics([house(0, 0)], flat, true, field);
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

const street = new HousePhysics([0, 130, 165, 198].map(house), flat, true, field);
street.launch(shot);
for (let i = 0; i < 300; i++) street.advance(1 / 60, parked);
check(street.loose.size > 1, 'A flying house can knock another building loose');
console.log('Checked building launches, spin, rebounds, repeat hits and chain reactions.');
