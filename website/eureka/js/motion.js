// Motion is in the same feet and seconds as the town. Yaw zero faces north.
// Top speeds are those of the real vehicles. Every ride pulls away livelier than in life.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const follow = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
export const mph = fps => Math.abs(fps) * 3600 / 5280;
/** How far the front wheels turn at this speed. The steering tightens at a crawl. */
export const lock = v => .58 / (1 + (v / 37) ** 2);

// How a car takes up room and handles, in feet and seconds. This is the
// Model T of the older surveys: 38 mph without Shift and with it 44, about
// as fast as its 20 horsepower would take it. It needs every bit of that
// to knock the first building loose, and `again` of it for the next ones.
// A slow ride's blow counts for more (`punch`, see town-physics.js), so its
// buildings fly as high as ever. The cars of 2026 bring their own figures.
export const FORD = {
  reach: 5.6, side: 2.9, step: [5.4, 2.7], discs: [-3.1, 0, 3.1], radius: 2.65, base: 8.3, rear: 4.15, track: 2.34, sway: 1,
  cruise: 56, flat: 64.5, hit: 74, again: .75, punch: 1.36, back: 15, power: 23, boost: 26, brake: 46, dial: 50, range: 25,
  seat: { left: .87, forward: -.32, height: 5.24, pitch: -.165 },
};
export const formOf = car => car ? (car.base ? car : FORD) : null;

/** What weighs no more than this never stops a ride and flies at any speed: people, signs, hydrants and
 *  saplings. An average building weighs 1. */
export const LIGHT = .1;
/** The share of the speed for a building at which something of this mass comes loose. */
const gives = mass => mass <= LIGHT ? 0 : Math.min(1, .25 + mass * .5);
/** The share of its speed that a ride keeps when it knocks something of this mass loose. As in Rocket League, it hits
 *  like something much heavier than what it hits, so it hardly slows: nine tenths through an average building. */
export const keeps = mass => Math.max(.8, 1 / (1 + .12 * mass));
/** A car bounces back off what it can't knock loose with this share of its speed, unless it came slower than `SOFT`. */
const BOUNCE = .3, SOFT = 8;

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
    this.form = formOf(car);
    this.snow = snow;
    this.speed = this.side = this.steer = this.turn = 0;
    this.lift = this.vy = 0;
    this.turns = 0; // somersaults so far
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

  step(dt, { drive, steer, brake, boost, playing, still }, clear, slope) {
    const car = this.car, form = this.form, speed = this.speed, v = Math.abs(speed);
    const grip = this.snow ? .74 : 1;
    const max = car ? (boost ? form.flat : form.cruise) : boost ? 64 : 41;
    const reverse = car ? form.back : 5;
    const slowing = drive * speed < 0;
    const drag = car ? 5 + v * .06 : 12 + v * .18;
    const power = car ? (boost ? form.boost : form.power) : (boost ? 30 : 17);
    const target = brake ? 0 : drive * (drive < 0 ? reverse : max);
    let rate = brake ? (car ? form.brake : 38) : slowing ? 40 : !drive ? drag :
      v > Math.abs(target) ? 20 : form?.pull ? form.pull(v) : power * (1 - .63 * v / Math.abs(target)); // a car of 2026 pulls as hard as a real one
    if (car && this.shift > 0 && !slowing && !brake) rate *= .18;
    rate = Math.max(2, rate * grip - (drive && !brake ? Math.sign(drive) * slope * 32 : 0));
    this.speed += clamp(target - speed, -rate * dt, rate * dt);

    // Rear traction falls away under braking.
    this.steer = follow(this.steer, steer, steer ? 7 : 11, dt);
    this.wheelAngle = lock(v) * this.steer;
    const turn = car ? this.speed * Math.tan(this.wheelAngle) / form.base * (brake ? 1.58 : 1) :
      this.steer * (2.6 / (1 + v / 56));
    this.turn = follow(this.turn, turn, car ? 9 : 13, dt);
    const lateral = this.turn * this.speed;
    this.side = follow(this.side, car ? clamp(lateral * (brake ? .42 : .092) / grip, -32, 32) : 0, 7 * grip, dt);
    const yaw = this.yaw + this.turn * dt;
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    const lean = car ? this.side - form.rear * this.turn : 0;
    const vx = (dx * this.speed - dz * lean) * dt, vz = (dz * this.speed + dx * lean) * dt;
    const x = this.x + vx, z = this.z + vz;

    // Record only the original sweep. The lateral probes below are for
    // sliding along a wall and mustn't trigger another impact.
    // The lighter something is, the less speed it takes to send it flying.
    // Only the first building requires a full-speed run. With reduced
    // motion everything but a person is as solid as a wall.
    const contact = {};
    const launchSpeed = (car ? form.hit : 64) * (playing && drive > 0 ? form?.again ?? .38 : .85);
    const open = clear(x, z, yaw, contact), { thing, mass, building } = contact;
    if (open) {
      this.x = x;
      this.z = z;
      this.yaw = yaw;
    } else if (thing ? (thing.person || !still) && v > launchSpeed * gives(mass) : building != null && speed >= launchSpeed) {
      // Keep the velocity at contact, including a sideways skid, and where the ride was and which way it faced. What
      // it hits flies from the middle of the ride through its own middle, so a glancing hit sends it wide.
      this.crash = { ...contact, car, vx: dx * speed - dz * lean, vz: dz * speed + dx * lean, from: { x: this.x, z: this.z }, ahead: { x: dx, z: dz } };
      if (thing) {
        this.speed *= keeps(mass);
        return;
      }
      // The crash decides how fast the ride goes on.
      this.impact = v;
      this.speed = this.side = this.turn = this.steer = 0;
      this.pitch = this.roll = this.wheelAngle = 0;
      return;
    } else {
      // Slide along a fence or storefront. Keep reverse usable at a dead end.
      const moved = Math.hypot(vx, vz);
      if (Math.abs(vx) > moved * .63 && clear(x, this.z, this.yaw)) this.x = x;
      else if (Math.abs(vz) > moved * .63 && clear(this.x, z, this.yaw)) this.z = z;
      else {
        if (contact.building != null) this.wall = true;
        this.impact = Math.max(this.impact, v);
        // A car bounces back, as in Rocket League. A horse stops, and so does everything with reduced motion.
        this.speed = car && !still && v > SOFT ? -Math.sign(speed) * v * BOUNCE : 0;
      }
      this.speed *= Math.exp(-4 * dt);
      this.turn = this.side = 0;
    }

    this.sway(dt, speed, lateral);
    if (form?.tops) {
      // An automatic. Flat out it changes up at the top of each gear; otherwise early, as in everyday driving, and coasting it takes
      // the highest gear that keeps the engine turning over. So a car that cruises holds one steady note.
      const early = boost && drive > 0 ? 1 : drive && !brake ? .5 : .3;
      let gear = this.gear;
      while (gear < form.tops.length && v > form.tops[gear - 1] * early) gear++;
      while (gear > 1 && v < form.tops[gear - 2] * early * .7) gear--;
      this.gear = gear;
      // Pulling away the converter slips and the engine runs ahead. Under way its speed follows the road's, gear by gear.
      const idle = form.idle ?? 760, span = form.span ?? 2500, slip = drive && !brake ? span * (.05 + .23 * Math.max(0, 1 - v / 25)) : 0;
      this.revs = follow(this.revs, idle + slip + span * v / Math.min(form.flat * 1.1, form.tops[gear - 1]), 9, dt);
    } else if (car) {
      // Two forward ratios with a short interruption of torque during the shift.
      this.shift = Math.max(0, this.shift - dt);
      const gear = v > 23 ? 2 : v < 16 ? 1 : this.gear;
      if (gear !== this.gear) this.shift = .15;
      this.gear = gear;
      const rpm = 390 + v * (gear === 1 ? 63 : 25) + (drive && !brake ? 260 : 0);
      this.revs = follow(this.revs, rpm * (this.shift ? .78 : 1), 10, dt);
    }
  }

  // What the movement does to the wheels, the springs and the horse's legs. They
  // follow the acceleration rather than key presses. `before` is the last speed.
  sway(dt, before, lateral) {
    const { car, form, speed } = this, v = Math.abs(before);
    this.travel += speed * dt;
    const acceleration = (speed - before) / (dt || 1);
    this.pitch = follow(this.pitch, clamp(acceleration * .002 * (form?.sway ?? 1), -.10, .085), 8, dt);
    this.roll = follow(this.roll, clamp(lateral * (car ? .0021 * form.sway : -.0048), -.18, .18), 7, dt);
    if (car) return;
    this.gait = gaits[v < 8 ? 0 : v < 18 ? 1 : v < 33 ? 2 : 3];
    this.phase += Math.min(2.65, v / this.gait.length) * dt;
  }
}

function distance(ride, x, z) {
  const a = (x - ride.x) * ride.dx + (z - ride.z) * ride.dz;
  const b = (z - ride.z) * ride.dx - (x - ride.x) * ride.dz;
  const [half, width] = formOf(ride.car)?.step ?? [2.7, 1];
  return Math.hypot(Math.max(0, Math.abs(a) - half), Math.max(0, Math.abs(b) - width));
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
