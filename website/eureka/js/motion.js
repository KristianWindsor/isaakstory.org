// Motion is in the same feet and seconds as the town. Yaw zero faces north.
// The upper range of the throttle is deliberately theatrical.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const follow = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
export const mph = fps => Math.abs(fps) * 3600 / 5280;
const flatOut = car => car ? 132 : 64;

// Each hoof has its own instant of contact in a stride. Pairs cross at a trot,
// then separate into an asymmetric gallop. Both sound and animation use this.
export const gaits = [
  { name: 'Walk', beats: [0, .5, .75, .25], stance: .62, length: 7 },
  { name: 'Trot', beats: [0, .5, .5, 0], stance: .41, length: 11 },
  { name: 'Canter', beats: [.38, .2, 0, .2], stance: .26, length: 16 },
  { name: 'Gallop', beats: [.53, .36, 0, .16], stance: .18, length: 21 },
];

export class Motion {
  constructor({ x, z, dx, dz, car }, snow) {
    this.x = x;
    this.z = z;
    this.yaw = Math.atan2(-dx, -dz);
    this.car = car;
    this.snow = snow;
    this.speed = this.side = this.steer = this.turn = 0;
    this.lift = this.vy = 0;
    this.pitch = this.roll = this.travel = this.phase = this.impact = 0;
    this.gear = 1;
    this.gait = gaits[0];
    this.revs = 0;
    this.shift = 0;
  }

  update(dt, input, clear, slope) {
    this.impact = 0;
    this.wall = false;
    this.crash = null;
    // A car at full throttle should never skip a wall on a slow frame.
    const steps = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < steps && !this.crash; i++) this.step(dt / steps, input, clear, slope);
  }

  step(dt, { drive, steer, brake, boost, playing }, clear, slope) {
    const car = this.car, speed = this.speed, v = Math.abs(speed);
    const grip = this.snow ? .74 : 1;
    const max = boost ? flatOut(car) : car ? 56 : 41;
    const reverse = car ? 15 : 5;
    const slowing = drive * speed < 0;
    const drag = car ? 5 + v * .06 : 12 + v * .18;
    const power = car ? (boost ? 47 : 23) : (boost ? 30 : 17);
    const target = brake ? 0 : drive * (drive < 0 ? reverse : max);
    let rate = brake ? (car ? 46 : 38) : slowing ? 40 : !drive ? drag :
      v > Math.abs(target) ? 20 : power * (1 - .63 * v / Math.abs(target));
    if (car && this.shift > 0 && !slowing && !brake) rate *= .18;
    rate = Math.max(2, rate * grip - (drive && !brake ? Math.sign(drive) * slope * 32 : 0));
    this.speed += clamp(target - speed, -rate * dt, rate * dt);

    // Steering ratio tightens at a crawl. Rear traction falls away under
    // braking, and the springs follow acceleration rather than key presses.
    this.steer = follow(this.steer, steer, steer ? 7 : 11, dt);
    const lock = .58 / (1 + (v / 37) ** 2);
    this.wheelAngle = lock * this.steer;
    const turn = car ? this.speed * Math.tan(this.wheelAngle) / 8.3 * (brake ? 1.58 : 1) :
      this.steer * (2.6 / (1 + v / 56));
    this.turn = follow(this.turn, turn, car ? 9 : 13, dt);
    const lateral = this.turn * this.speed;
    this.side = follow(this.side, car ? clamp(lateral * (brake ? .42 : .092) / grip, -32, 32) : 0, 7 * grip, dt);
    const yaw = this.yaw + this.turn * dt;
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    const lean = car ? this.side - 4.15 * this.turn : 0;
    const vx = (dx * this.speed - dz * lean) * dt, vz = (dz * this.speed + dx * lean) * dt;
    const x = this.x + vx, z = this.z + vz;

    // Record only the original sweep. The lateral probes below are for
    // sliding along a wall and mustn't trigger another impact.
    // People can be struck at ordinary speeds, including in reverse.
    // Only the first building requires a full-speed run.
    const contact = {};
    const launchSpeed = flatOut(car) * (playing && drive > 0 ? .38 : .85);
    if (clear(x, z, yaw, contact)) {
      this.x = x;
      this.z = z;
      this.yaw = yaw;
    } else if ((contact.person && v > 0) || (contact.building != null && speed >= launchSpeed)) {
      // Keep the velocity at contact, including a sideways skid, before
      // resetting the controller. A glancing hit can send the house wide.
      this.crash = { ...contact, car, vx: dx * speed - dz * lean, vz: dz * speed + dx * lean };
      if (contact.person) {
        this.speed *= .55;
        return;
      }
      this.impact = v;
      this.speed = this.side = this.turn = this.steer = 0;
      this.pitch = this.roll = this.wheelAngle = 0;
      this.gear = 1;
      this.revs = 390;
      this.gait = gaits[0];
      return;
    } else {
      // Slide along a fence or storefront. Keep reverse usable at a dead end.
      const moved = Math.hypot(vx, vz);
      if (Math.abs(vx) > moved * .63 && clear(x, this.z, this.yaw)) this.x = x;
      else if (Math.abs(vz) > moved * .63 && clear(this.x, z, this.yaw)) this.z = z;
      else {
        if (contact.building != null) this.wall = true;
        this.impact = Math.max(this.impact, v);
        this.speed = 0;
      }
      this.speed *= Math.exp(-4 * dt);
      this.turn = this.side = 0;
    }

    this.travel += this.speed * dt;
    const acceleration = (this.speed - speed) / (dt || 1);
    this.pitch = follow(this.pitch, clamp(acceleration * .002, -.10, .085), 8, dt);
    this.roll = follow(this.roll, clamp(lateral * (car ? .0021 : -.0048), -.18, .18), 7, dt);
    if (car) {
      // Two forward ratios with a short interruption of torque during the shift.
      this.shift = Math.max(0, this.shift - dt);
      const gear = v > 23 ? 2 : v < 16 ? 1 : this.gear;
      if (gear !== this.gear) this.shift = .15;
      this.gear = gear;
      const rpm = 390 + v * (gear === 1 ? 63 : 25) + (drive && !brake ? 260 : 0);
      this.revs = follow(this.revs, rpm * (this.shift ? .78 : 1), 10, dt);
    } else {
      this.gait = gaits[v < 8 ? 0 : v < 18 ? 1 : v < 33 ? 2 : 3];
      this.phase += Math.min(2.65, v / this.gait.length) * dt;
    }
  }
}

function distance(ride, x, z) {
  const a = (x - ride.x) * ride.dx + (z - ride.z) * ride.dz;
  const b = (z - ride.z) * ride.dx - (x - ride.x) * ride.dz;
  return Math.hypot(Math.max(0, Math.abs(a) - (ride.car ? 5.4 : 2.7)),
    Math.max(0, Math.abs(b) - (ride.car ? 2.7 : 1)));
}

// Require an actual walking step toward a ride. A passing car, looking
// around, a descent or a change of survey must never trigger a takeover.
export function approached(list, from, to, blocked) {
  const mx = to.x - from.x, mz = to.z - from.z;
  if (Math.hypot(mx, mz) < .001) return;
  let best, nearest = 1.65;
  for (const r of list) {
    if (r.actor === blocked) continue;
    const d = distance(r, to.x, to.z);
    const toward = mx * (r.x - from.x) + mz * (r.z - from.z);
    if (d < nearest && (d < distance(r, from.x, from.z) || (d === 0 && toward > 0))) {
      best = r;
      nearest = d;
    }
  }
  return best;
}
