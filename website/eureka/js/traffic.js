import { RIGS } from './figures.js';
import { distanceToEdge, inside } from './kit.js';

// An actor's origin is the centre of its vehicle. In a team the horses are
// forward of that origin and offset to either side of the tongue.
export function rides(life) {
  const result = [];
  for (const actor of life.actors) {
    if (actor.claimed && !actor.parked) continue;
    if (actor.path && life.moving?.visible === false) continue; // out of the scene for now
    const { x, z, dx, dz, name } = actor;
    if (name === 'auto') result.push({ actor, x, z, dx, dz, car: true });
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
      [x * r.dx + z * r.dz, d.x * r.dx + d.z * r.dz, r.car ? 5.6 : 3.3],
      [z * r.dx - x * r.dz, d.z * r.dx - d.x * r.dz, r.car ? 2.9 : 1.15],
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

const carSamples = [-3.1, 0, 3.1], horseSamples = [-1.7, 0, 1.9];

// Signed clearance from a sample center to an actor's footprint.
function gap(q, half, width, x, z) {
  x -= q.x;
  z -= q.z;
  return Math.max(Math.abs(x * q.dx + z * q.dz) - half, Math.abs(z * q.dx - x * q.dz) - width);
}

export function touchesPerson({ car, x, z, yaw }, q, margin = 0) {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  return (car ? carSamples : horseSamples).some(u =>
    gap(q, q.half ?? .5, q.width ?? .7, x + dx * u, z + dz * u) < (car ? 2.65 : 1) + margin);
}

// Use exactly the same footprint for driving and restoring the original
// lots. A jump can deflect a loose house, but standing walls stay solid.
export function touchesWall(site, car, x, z, yaw, contact, original = false) {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw), radius = car ? 2.65 : 1;
  function wall(px, pz) {
    const part = site.at(px, pz, true, original);
    if (part && contact) Object.assign(contact, { building: part.index, x: px, z: pz });
    return part;
  }
  for (const u of car ? carSamples : horseSamples) {
    for (const side of [-radius, 0, radius]) {
      const px = x + dx * u - dz * side, pz = z + dz * u + dx * side;
      if (wall(px, pz) || (u && wall(px + Math.sign(u) * dx * radius, pz + Math.sign(u) * dz * radius))) return true;
    }
  }
  return false;
}

// Nearby obstacles only. Sample an oriented footprint for the walls and
// porches. Other actors use circles along the length of each vehicle.
export function obstacles(life, motion, bounds) {
  const { car, x, z } = motion, blocks = [];
  const radius = car ? 2.65 : 1;
  const discs = car ? carSamples : horseSamples;
  for (const q of life.actors) {
    if (q.flying || (q.claimed && !q.parked)) continue;
    if (Math.abs(q.x - x) > 54 || Math.abs(q.z - z) > 54) continue;
    const { long, horses } = RIGS[q.name];
    if (horses) {
      // A narrow gap at the hitch is real. Test the wagon and each horse
      // separately so the unhitched animal can turn away from its partner.
      if (q.name !== 'saddle') {
        const buggy = q.name === 'buggy';
        blocks.push({ q, half: buggy ? 2.7 : 5.2, width: buggy ? 2.3 : 2.65 });
      }
      for (const [u, v] of horses) {
        if (q.unhitched?.has(v)) continue;
        const horse = { x: q.x + u * q.dx - v * q.dz, z: q.z + u * q.dz + v * q.dx, dx: q.dx, dz: q.dz };
        blocks.push({ q: horse, half: 2.75, width: 1 });
      }
    } else {
      blocks.push({ q, half: long / 2, width: long > 24 ? 4.7 : long <= 2 ? .7 : 2.65 });
    }
  }
  // Include people posing for a photograph and neighbors out in the street.
  for (const q of life.fixtures) {
    if (!q.flying && Math.abs(q.x - x) < 54 && Math.abs(q.z - z) < 54) blocks.push({ q, half: q.half, width: q.width });
  }
  const features = life.survey.features.filter(f => {
    if (f.type === 'fence') return distanceToEdge(f.line, x, z, false) < 25;
    return f.type === 'pile' || f.type === 'watertower' || f.type === 'reservoir';
  });
  return (a, b, yaw, contact) => {
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    if (a < bounds.x0 || a > bounds.x1 || b < bounds.z0 || b > bounds.z1) return false;
    if (touchesWall(life.site, car, a, b, yaw, contact)) return false;
    for (const u of discs) {
      const cx = a + dx * u, cz = b + dz * u;
      for (const { q, half, width } of blocks) {
        if (q.person && motion.lift > (q.lift || 0) + (q.tall || 6)) continue;
        const distance = gap(q, half, width, cx, cz);
        if (distance >= radius) continue;
        // Reject a new overlap, but allow separation from passing traffic.
        const ox = motion.x - Math.sin(motion.yaw) * u;
        const oz = motion.z - Math.cos(motion.yaw) * u;
        if (distance < gap(q, half, width, ox, oz)) {
          if (contact && q.person) contact.person = q;
          return false;
        }
      }
      for (const f of features) {
        if (f.type === 'pile' && inside(f.poly, cx, cz)) return false;
        if (f.type === 'fence' && distanceToEdge(f.line, cx, cz, false) < radius) return false;
        if (f.at && Math.hypot(cx - f.at[0], cz - f.at[1]) < (f.across || f.tank[0]) / 2 + radius) return false;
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
