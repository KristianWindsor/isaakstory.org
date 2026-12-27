import { RIGS } from './figures.js';
import { distanceToEdge } from './kit.js';
import { LIGHT, formOf } from './motion.js';
import { massOf } from './things.js';

// An actor's origin is the centre of its vehicle. In a team the horses are
// forward of that origin and offset to either side of the tongue.
export function rides(life) {
  const result = [];
  for (const actor of life.actors) {
    if (actor.flying || (actor.claimed && !actor.parked)) continue;
    const { x, z, dx, dz, name } = actor;
    if (RIGS[name].car) result.push({ actor, x, z, dx, dz, car: RIGS[name].car });
    for (const [along, offset] of RIGS[name].horses || []) {
      if (actor.unhitched?.has(offset)) continue;
      result.push({ actor, offset, x: x + along * dx - offset * dz, z: z + along * dz + offset * dx, dx, dz, car: false });
    }
  }
  return result;
}

// Intersect a walking tap with a vehicle in its own frame, before allowing
// the tap to select a building on the other side of the street.
export function aimedAt(life, list, ray, limit) {
  let nearest = limit, result;
  for (const r of list) {
    const x = ray.origin.x - r.x, z = ray.origin.z - r.z;
    const y = ray.origin.y - life.h(r.x, r.z), d = ray.direction;
    const axes = [
      [x * r.dx + z * r.dz, d.x * r.dx + d.z * r.dz, r.car ? r.car.reach : 3.3],
      [z * r.dx - x * r.dz, d.z * r.dx - d.x * r.dz, r.car ? r.car.side : 1.15],
      [y - 3.4, d.y, 3.4],
    ];
    let start = 0, end = nearest;
    for (const [a, v, w] of axes) {
      if (Math.abs(v) < 1e-7) {
        if (Math.abs(a) > w) end = -1;
      } else {
        const l = (-w - a) / v, h = (w - a) / v;
        start = Math.max(start, Math.min(l, h));
        end = Math.min(end, Math.max(l, h));
      }
    }
    if (start < end) { nearest = start; result = r; }
  }
  return result;
}

// The discs that stand for the visitor's own ride, along its length.
const discsOf = car => car ? formOf(car) : { discs: [-1.7, 0, 1.9], radius: 1 };

// Signed clearance from a sample center to a footprint.
function gap({ q, half, width }, x, z) {
  x -= q.x;
  z -= q.z;
  if (q.circle) return Math.hypot(x, z) - q.circle;
  return Math.max(Math.abs(x * q.dx + z * q.dz) - half, Math.abs(z * q.dx - x * q.dz) - width);
}

// The room that a thing takes up on the ground. A narrow gap at the hitch is
// real. Give the wagon and each horse their own footprint so the unhitched
// animal can turn away from its partner.
function footprints(q) {
  if (q.feet) return q.feet.map(f => ({ q: { x: f.x, z: f.z, dx: f.dx ?? 1, dz: f.dz ?? 0 }, half: f.half, width: f.width }));
  if (q.half || q.person && !RIGS[q.name]) return [{ q, half: q.half ?? .5, width: q.width ?? .7 }];
  const { long, horses, car } = RIGS[q.name];
  if (!horses) return [{ q, half: long / 2, width: car ? car.side - .25 : long > 24 ? 4.7 : long <= 2 ? .7 : 2.65 }];
  const team = horses.filter(([, v]) => !q.unhitched?.has(v)).map(([u, v]) => (
    { q: { x: q.x + u * q.dx - v * q.dz, z: q.z + u * q.dz + v * q.dx, dx: q.dx, dz: q.dz }, half: 2.75, width: 1 }));
  if (q.name === 'saddle') return team;
  const buggy = q.name === 'buggy';
  return [{ q, half: buggy ? 2.7 : 5.2, width: buggy ? 2.3 : 2.65 }, ...team];
}

/** What a jump must clear. */
const height = q => (q.lift || 0) + (q.tall || (q.person ? 6 : RIGS[q.name]?.long > 24 ? 14 : 8));

export function touches({ car, x, z, yaw }, thing, margin = 0) {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const { discs, radius } = discsOf(car), feet = footprints(thing);
  return discs.some(u => feet.some(f => gap(f, x + dx * u, z + dz * u) < radius + margin));
}

// Use exactly the same footprint for driving and restoring the original
// lots. A jump can deflect a loose house, but standing walls stay solid.
export function touchesWall(site, car, x, z, yaw, contact, original = false) {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw), { discs, radius } = discsOf(car);
  function wall(px, pz) {
    const part = site.at(px, pz, true, original);
    if (part && contact) Object.assign(contact, { building: part.index, x: px, z: pz });
    return part;
  }
  for (const u of discs) {
    for (const side of [-radius, 0, radius]) {
      const px = x + dx * u - dz * side, pz = z + dz * u + dx * side;
      if (wall(px, pz) || (u && wall(px + Math.sign(u) * dx * radius, pz + Math.sign(u) * dz * radius))) return true;
    }
  }
  return false;
}

// Nearby obstacles only. Sample an oriented footprint for the walls and
// porches. Everything else uses circles along the length of the ride. With
// `still`, for reduced motion, signs and saplings stay put and let rides by.
export function obstacles(life, motion, bounds, still = false) {
  const { car, x, z } = motion, blocks = [];
  const { discs, radius } = discsOf(car);
  const add = thing => {
    const reach = 54 + (thing.half || 0);
    if (Math.abs(thing.x - x) > reach || Math.abs(thing.z - z) > reach) return;
    if (thing.flying || (thing.claimed && !thing.parked)) return;
    const mass = massOf(thing), top = height(thing);
    if (still && mass <= LIGHT && !thing.person) return;
    for (const foot of footprints(thing)) blocks.push({ thing, mass, top, foot });
  };
  life.actors.forEach(add);
  // Trees, poles and tanks, people posing for a photograph and neighbors out in the street.
  life.fixtures.forEach(add);
  return (a, b, yaw, contact) => {
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    if (a < bounds.x0 || a > bounds.x1 || b < bounds.z0 || b > bounds.z1) return false;
    if (touchesWall(life.site, car, a, b, yaw, contact)) return false;
    for (const u of discs) {
      const cx = a + dx * u, cz = b + dz * u;
      for (const { thing, mass, top, foot } of blocks) {
        if (motion.lift > top) continue;
        const distance = gap(foot, cx, cz);
        if (distance >= radius) continue;
        // Reject a new overlap, but allow separation from passing traffic.
        const ox = motion.x - Math.sin(motion.yaw) * u;
        const oz = motion.z - Math.cos(motion.yaw) * u;
        if (distance < gap(foot, ox, oz)) {
          if (contact) Object.assign(contact, { thing, mass, x: cx, z: cz });
          return false;
        }
      }
    }
    return true;
  };
}

export function roadAt(streets, x, z) {
  let road, distance = Infinity;
  for (const s of streets) {
    for (const line of s.lines) {
      const d = distanceToEdge(line, x, z, false);
      if (d < s.width / 2 && d < distance) { road = s; distance = d; }
    }
  }
  return road;
}

// Some animated traffic paths brush the edge of a building or tower. Start
// just clear of it rather than trapping the visitor between collision checks.
export function clearStart(life, motion, bounds) {
  const clear = obstacles(life, motion, bounds);
  const { x, z, yaw } = motion;
  if (clear(x, z, yaw)) return;
  for (let r = 1; r <= 18; r++) {
    for (let i = 0; i < 16; i++) {
      const a = yaw + i * Math.PI / 8;
      const px = x + r * Math.cos(a), pz = z - r * Math.sin(a);
      if (clear(px, pz, yaw)) {
        motion.x = px;
        motion.z = pz;
        return;
      }
    }
  }
}
