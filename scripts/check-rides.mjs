// Deterministic checks for the part of the Eureka ride that runs without WebGL.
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
}
const car = new Motion(east), pony = new Motion(horse);
step(car, .5, { steer: 1 });
step(pony, .5, { steer: 1 });
check(car.yaw === -Math.PI / 2 && pony.yaw > car.yaw, 'Only a horse can turn in place');
console.log('Checked Eureka ride controls and motion.');
