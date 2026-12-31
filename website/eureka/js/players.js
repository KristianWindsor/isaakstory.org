// The people of the photographs. They stroll, turn to each other and shift their weight until the camera comes.
// Each has a mark, which is the place, the direction and the pose in the picture. While a camera is on its way,
// where somebody stands follows from the time it still needs, so that everybody is on their mark when it arrives.
//
// A figure is drawn once, posed on its mark and facing +x. A small texture says where it is now and how its limbs
// are bent, and the graphics card does the rest. `stance` repeats that sum for the few that a crash knocks loose.
import * as THREE from 'three';
import { clamp, distanceToEdge, inside, lerp, seeded, smooth } from './kit.js';
import { RIGS } from './figures.js';
import { FlyingMesh } from './loose.js';
import { PART } from './posed.js';

const WALK = 3.1, HASTE = 6.2; // feet per second: a stroll, and the most that nobody would notice
const POSE = .35;               // the seconds kept for taking up the pose
const HIP = 2.95, KNEE = 1.55, SHOULDER = 4.5, NECK = 4.9; // in the figure's own feet, before `scale`
const ROOM = 1.5, SPREAD = 9;  // how close people pass each other, and how far they stray
const TAU = Math.PI * 2, X = new THREE.Vector3();
const around = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** How much of a turn somebody makes in a moment. Turning right round takes over half a second. */
export const turning = (far, dt, rate) => clamp(far * Math.min(1, dt * rate), -6 * dt, 6 * dt);

/** How the texture moves a vertex. `limb` is the person, the part of the body and how far a seat has lowered it. */
export const PLAY = /* glsl */`
attribute vec3 limb, ease, easeNormal; uniform highp sampler2D uPlayers;
void bend( inout vec2 p, inout vec2 n, vec2 pivot, float a ) {
  mat2 r = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ); p = pivot + r * ( p - pivot ); n = r * n;
}
void play( inout vec3 p, inout vec3 n ) {
  int who = int( limb.x + 0.5 ), part = int( limb.y + 0.5 );
  vec4 at = texelFetch( uPlayers, ivec2( 0, who ), 0 ), go = texelFetch( uPlayers, ivec2( 1, who ), 0 ), mood = texelFetch( uPlayers, ivec2( 2, who ), 0 );
  float k = go.w, size = max( k, 0.1 ), side = part == 2 || part == 4 ? 1.0 : -1.0, low = limb.z, turn = go.x + ( side > 0.0 ? 3.14159265 : 0.0 ), swing = go.y * sin( turn );
  if ( part == 7 ) bend( p.xy, n.xy, ease.xy, - go.x );
  else { p += ease * go.z; n = normalize( mix( n, easeNormal, go.z ) + 1e-5 ); }
  if ( part == 1 || part == 2 ) {
    float knee = - 1.5 * go.y * max( 0.0, cos( turn ) ) * ( 1.0 - smoothstep( ${KNEE - .2} * size, ${KNEE + .2} * size, p.y ) );
    bend( p.xy, n.xy, vec2( 0.05 * k, ${KNEE} * k ), knee ); bend( p.xy, n.xy, vec2( 0.0, ${HIP} * k ), swing );
  } else if ( part == 3 || part == 4 ) bend( p.xy, n.xy, vec2( 0.0, ${SHOULDER} * k + low ), - 0.8 * swing * go.z );
  else if ( part == 5 ) { bend( p.xy, n.xy, vec2( 0.0, ${NECK} * k + low ), mood.y ); bend( p.xz, n.xz, vec2( 0.0 ), mood.x ); }
  else if ( part == 6 ) p.x += max( 0.0, ${HIP} * k - p.y ) * 0.7 * tan( go.y * sin( go.x ) ) * clamp( - p.z / ( 0.3 * size ), - 1.0, 1.0 );
  if ( part != 7 ) { p.y -= ${HIP} * k * ( 1.0 - cos( go.y * sin( go.x ) ) ); p.xz += mood.zw * max( 0.0, p.y + low ); }
  float c = cos( at.w ), s = sin( at.w );
  p = vec3( p.x * c - p.z * s, p.y, p.x * s + p.z * c ) * step( 0.001, k ) + at.xyz; n.xz = vec2( n.x * c - n.z * s, n.x * s + n.z * c );
}
`;

/** One person or thing in a photograph. */
class Player {
  constructor(cast, index, o) {
    Object.assign(this, { cast, index, ...o }); // mark: { x, y, z, yaw }
    this.random = seeded('player' + index + this.scene);
    this.person = this.kind !== 'prop';
    this.half = this.width = this.person ? .6 : 1.2;
    this.home();
  }

  /** On the mark, exactly as in the photograph. */
  home() {
    const { x, y, z, yaw } = this.mark;
    Object.assign(this, { x, y, z, yaw, dx: 1, dz: 0, phase: 0, stride: 0, relax: 0, look: 0, nod: 0, lean: 0, bow: 0, swing: 0, going: false, goal: null, wait: this.random.range(1, 6) });
    this.mood = { yaw, look: 0, nod: 0, relax: 0 };
  }

  get lift() { return this.y - this.cast.life.h(this.x, this.z); }
  /** It moves about, so a crash looks for it every time and a parked ride need not wait for it. */
  get path() { return this.spots?.length || this.stroll || this.rig?.course; }

  toggle() { this.cast.write(this); }
  model(life, body) { return this.cast.loose(this, body); }
}

export class Players {
  constructor(life) {
    this.life = life;
    this.list = [];
    this.groups = new Map(); // by the photograph they are in
    this.time = 0;
    this.texture = new THREE.DataTexture(new Float32Array(12), 3, 1, THREE.RGBAFormat, THREE.FloatType);
  }

  add(o) {
    const p = new Player(this, this.list.length, o);
    this.list.push(p);
    if (!this.groups.has(p.scene)) this.groups.set(p.scene, []);
    this.groups.get(p.scene).push(p);
    return p;
  }

  /** Everybody has been placed. Find out where they can go. `rooms` has what is in their way, and the floors of porches. */
  ready(rooms) {
    const { life, list } = this;
    this.texture.dispose();
    this.texture = new THREE.DataTexture(new Float32Array(Math.max(1, list.length) * 12), 3, Math.max(1, list.length), THREE.RGBAFormat, THREE.FloatType);
    life.acting.userData.uniforms.uPlayers.value = this.texture;
    for (const [scene, group] of this.groups) {
      const people = group.filter(p => p.person), taken = [];
      for (const p of people) {
        // Somebody to talk to
        p.near = people.filter(q => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 6.5 && Math.abs(q.y - p.y) < 1.5)
          .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 3);
        // Someone up on a step or a bench stays there. `floors` tells how far a porch goes.
        if (p.stay || p.rig || p.stroll || p.on > .8 && !p.building) continue;
        p.spots = this.spots(p, people, taken, rooms.get(scene));
        for (const spot of p.spots) taken.push([p, [p.mark.x, p.mark.z], spot]);
        if (p.spots[1]) taken.push([p, ...p.spots]);
      }
    }
    for (const p of list) this.write(p);
  }

  /** Two places nearby that somebody can walk to from their mark and between, without bumping into anyone. */
  spots(p, people, taken, { solid = [], room } = {}) {
    const { life } = this, { mark, random } = p, found = [], reach = p.stray ?? SPREAD, off = q => Math.hypot(q.x - mark.x, q.z - mark.z), floor = p.building && room?.[p.building];
    if (p.building && !floor) return found;
    // Only what stands within reach can be in the way.
    const rooted = life.rooted.filter(q => off(q) < SPREAD + 2 + (q.half || 1)), placed = life.placed.filter(q => off(q) < reach + 2 + Math.hypot(q.long, q.wide) / 2);
    const others = people.filter(q => q !== p).map(q => ({ at: q.mark, from: off(q.mark) })).filter(q => q.from < reach + ROOM + 1);
    const free = (x, z) => !life.inTraffic(x, z) && (floor ? x > floor[0] && x < floor[2] && z > floor[1] && z < floor[3] : !life.site.at(x, z, true))
      && solid.every(q => Math.hypot(q.x - x, q.z - z) > q.r) && rooted.every(q => !hits(q, x, z, .8))
      && placed.every(q => { const a = x - q.x, b = z - q.z; return Math.abs(a * q.dx + b * q.dz) > q.long / 2 + .8 || Math.abs(b * q.dx - a * q.dz) > q.wide / 2 + .3; });
    const clear = (a, b) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .7) || 1;
      for (let i = 0; i <= n; i++) {
        const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n);
        // Someone may start out in a crowd, as long as every step leads out of it.
        if (i && !free(x, z)) return false;
        for (const { at, from } of others) { const d = Math.hypot(at.x - x, at.z - z); if (d < ROOM && d < from + .05 * i) return false; }
      }
      return taken.every(([q, c, d]) => q === p || apart(a, b, c, d) > ROOM);
    };
    for (let i = 0; i < 60 && found.length < 2; i++) {
      const a = random() * TAU, d = random.range(3.2, reach), spot = [mark.x + Math.cos(a) * d, mark.z + Math.sin(a) * d];
      if (clear([mark.x, mark.z], spot) && (!found.length || Math.hypot(spot[0] - found[0][0], spot[1] - found[0][1]) > 3 && clear(found[0], spot))) found.push(spot);
    }
    return found;
  }

  // ---- Every frame --------------------------------------------------------

  /**
   * `due` is the photograph that the camera is on its way to and the seconds that leaves, or 0 once it is there.
   * `seen` tells whether a scene's people were on the screen until now.
   */
  update(dt, due, seen, eye) {
    if (due?.scene !== this.due?.scene || !due) this.left = null;
    const fresh = due && due.scene !== this.due?.scene;
    // The first time anyone looks, they are already about.
    if (dt && !this.begun) {
      this.begun = true;
      for (const p of this.list) if (p.spots?.length && p.random() < .6) this.put(p, p.random.pick(p.spots));
    }
    if (fresh) this.call(due, seen(due.scene));
    this.due = due;
    const held = due && !due.left;
    if (dt) this.time += dt;
    this.frame = (this.frame || 0) + 1;
    for (const [scene, group] of this.groups) {
      const mine = due?.scene === scene;
      for (const p of group) {
        if (p.flying) continue;
        if (p.rig) this.ride(p);
        if (mine) this.approach(p, dt, due.left, this.left ?? due.left);
        else if (dt && !held) this.live(p, dt, eye);
        this.write(p);
      }
    }
    this.left = due ? due.left : null;
    this.texture.needsUpdate = true;
  }

  /** Can everybody get to their marks in time without running? */
  punctual(scene, seconds) {
    return (this.groups.get(scene) || []).every(p => p.flying || this.away(p) * 1.25 <= HASTE * Math.max(0, seconds - POSE));
  }
  away(p) { return p.stroll ? p.stroll.left(p.stroll.s) : p.rig ? 0 : Math.hypot(p.x - p.mark.x, p.z - p.mark.z); }

  /** A camera sets off for this photograph. Whoever is out of its sight, or too far, starts from where a stroll brings them there in time. */
  call({ scene, left }, visible) {
    const time = Math.max(0, left - POSE), reach = WALK * time / 1.25, moved = new Set();
    for (const p of this.groups.get(scene) || []) {
      if (p.flying) continue;
      if (p.stroll) {
        const { stroll } = p;
        if (moved.has(stroll) || visible && stroll.left(stroll.s) * 1.25 <= HASTE * time) continue;
        moved.add(stroll);
        stroll.s = stroll.total - Math.min(reach, stroll.total * .8);
        stroll.wait = stroll.posed = 0;
      } else if (p.spots?.length && (!visible || this.away(p) * 1.25 > HASTE * time)) {
        const [x, z] = p.random.pick(p.spots), { mark } = p, d = Math.hypot(x - mark.x, z - mark.z), t = p.random() < .75 ? Math.min(1, reach * p.random.range(.6, 1) / d) : 0;
        this.put(p, [lerp(mark.x, x, t), lerp(mark.z, z, t)]);
        if (t) p.yaw = Math.atan2(mark.z - p.z, mark.x - p.x);
        p.relax = t ? 1 : p.relax;
      }
    }
  }

  put(p, [x, z]) {
    Object.assign(p, { x, z, goal: null, stride: 0, wait: p.random.range(.5, 5) });
    this.stand(p);
    p.yaw = p.mood.yaw = p.random() * TAU;
    p.relax = p.mood.relax = 1;
  }

  /** The height of the ground, or of the porch, under somebody. */
  stand(p) { p.y = p.building ? p.mark.y : this.life.h(p.x, p.z) + p.on; }

  /** On the way to the mark, with `left` seconds to go and `before` at the last frame. */
  approach(p, dt, left, before) {
    const { stroll, mark } = p, step = before - left;
    if (!left) {
      p.home();
      if (stroll) Object.assign(stroll, { s: 0, posed: 1 });
      if (p.rig) this.ride(p);
      return;
    }
    if (step <= 0) { // the camera hasn't set off yet
      p.stride *= Math.exp(-dt * 6);
      if (dt) this.idle(p, dt, !!stroll);
      return;
    }
    // Whatever is a share of the time left comes out even at the end.
    const share = Math.min(1, step / before), near = left < .55;
    if (stroll) {
      if (this.leads(p)) {
        const togo = stroll.left(stroll.s);
        if (togo) this.along(stroll, togo * Math.min(1, 1.25 * share));
      }
      stroll.posed = Math.max(stroll.posed, 1 - left / 1.4);
      const heading = this.follow(p);
      this.pace(p, p.moved, step, near ? 0 : 1);
      p.yaw += left < .9 ? around(p.yaw, mark.yaw) * share : turning(around(p.yaw, heading), step, 8);
    } else if (p.spots?.length) {
      const a = mark.x - p.x, b = mark.z - p.z, togo = Math.hypot(a, b), time = Math.max(step, before - .3);
      p.goal = null;
      // Wait for the moment when a stroll gets there in time.
      if (togo > .01 && (p.going ||= togo * 1.25 >= WALK * .9 * time)) {
        const part = Math.min(1, 1.25 * step / time);
        p.x += a * part; p.z += b * part;
        this.pace(p, togo * part, step, 1);
        if (!near) { this.face(p, Math.atan2(b, a), step, 7); p.relax += (1 - p.relax) * Math.min(1, step * 5); }
      } else {
        this.pace(p, 0, step, 1);
        if (!near) this.idle(p, step);
      }
      this.stand(p);
    } else if (!near) this.idle(p, step);
    if (!near) return;
    // The last moment is for turning to the camera and taking up the pose.
    if (!stroll) p.yaw += around(p.yaw, mark.yaw + p.swing) * share;
    for (const key of ['relax', 'look', 'nod', 'lean', 'bow', 'stride']) p[key] *= 1 - share;
  }

  /** The first of a party to take a step in this frame moves the whole party along. */
  leads({ stroll }) {
    if (stroll.frame === this.frame) return false;
    stroll.frame = this.frame;
    return true;
  }
  /** Over the first steps away from the marks they give up the places they had in the photograph. */
  along(stroll, far) {
    stroll.s += far;
    stroll.posed = Math.max(0, stroll.posed - far / 8);
  }

  /** Nobody is taking a picture. */
  live(p, dt, eye) {
    p.going = false;
    if (p.stroll) {
      const { stroll } = p;
      if (this.leads(p)) {
        stroll.wait -= dt;
        // They stop if a ride knocks one of them down, and don't set out while the camera is flying off. It may turn back.
        const stay = !stroll.s && this.due || this.groups.get(p.scene).some(q => q.stroll === stroll && q.flying);
        if (stay) stroll.speed = 0;
        else if (stroll.wait < 0) {
          stroll.speed = Math.min(2.7, (stroll.speed || 0) + dt * 2.5);
          this.along(stroll, stroll.speed * dt);
          if (stroll.s >= stroll.total) stroll.s = this.due ? 0 : stroll.s - stroll.total;
          if (stroll.wait < -stroll.until) { stroll.wait = p.random.range(2, 5); stroll.until = p.random.range(9, 22); stroll.speed = 0; }
        }
      }
      const heading = this.follow(p);
      this.pace(p, p.moved, dt, 1);
      p.yaw += turning(around(p.yaw, heading), dt, p.moved ? 5 : 1.5);
      p.relax += (1 - p.relax) * Math.min(1, dt * 4);
      this.idle(p, dt, true);
      return;
    }
    if (p.goal) {
      const a = p.goal[0] - p.x, b = p.goal[1] - p.z, togo = Math.hypot(a, b), heading = Math.atan2(b, a);
      this.face(p, heading, dt, 5);
      const ahead = Math.max(0, Math.cos(around(p.yaw, heading))) ** 2;
      p.speed = Math.min(p.speed + dt * 5, p.gait, Math.sqrt(togo * 5) + .15) * (ahead > .3 ? 1 : 0);
      const moved = Math.min(togo, p.speed * ahead * dt);
      if (togo) { p.x += a / togo * moved; p.z += b / togo * moved; }
      this.stand(p);
      this.pace(p, moved, dt, 1);
      p.relax += (1 - p.relax) * Math.min(1, dt * 5);
      p.look *= Math.exp(-dt * 3);
      if (togo < .05) { p.goal = null; p.wait = p.random.range(1.5, 8); }
      return;
    }
    this.pace(p, 0, dt, 1);
    if (p.spots?.length && (p.wait -= dt) < 0) {
      const from = p.spots.concat([[p.mark.x, p.mark.z]]).filter(([x, z]) => Math.hypot(x - p.x, z - p.z) > 1);
      p.goal = p.random.pick(from);
      p.gait = p.random.range(2.3, 3.6);
      p.speed = 0;
    } else this.idle(p, dt, false, eye);
  }

  /** Look about, turn to a neighbor, shift from one foot to the other. */
  idle(p, dt, walking, eye) {
    if (!p.person) return;
    const { mood, random } = p;
    if ((p.change = (p.change ?? random.range(0, 3)) - dt) < 0) {
      p.change = random.range(1.6, 6);
      const other = p.near?.length && random() < .62 ? random.pick(p.near) : null, visitor = !other && eye && random() < .5 && Math.hypot(eye.x - p.x, eye.z - p.z) < 24;
      const toward = other || (visitor ? eye : null), heading = toward ? Math.atan2(toward.z - p.z, toward.x - p.x) : p.mark.yaw + random.range(-1, 1);
      // Someone sitting, holding on or riding turns only their head.
      if (!p.fixed && !walking && random() < .7) mood.yaw = heading + random.range(-.35, .35);
      mood.look = clamp(around(p.fixed || walking ? p.yaw : mood.yaw, heading), -1, 1) * (random() < .8 ? 1 : 0);
      mood.nod = random.range(-.16, .08);
      mood.relax = random() < .55 ? 1 : 0;
      mood.lean = random.range(-.022, .022);
      mood.bow = random.range(-.012, .02);
    }
    if (!p.fixed && !walking) {
      const far = around(p.yaw, mood.yaw), turn = clamp(far, -2.2 * dt, 2.2 * dt);
      p.yaw += turn;
      // Turning takes a few small steps.
      if (Math.abs(far) > .25) { p.phase += dt * 8; p.stride += (.1 - p.stride) * Math.min(1, dt * 8); }
      p.relax += (mood.relax - p.relax) * Math.min(1, dt * 2.5);
    }
    const k = Math.min(1, dt * 3), t = this.time + p.index * 1.7;
    p.look += (mood.look - p.look) * k;
    p.nod += (mood.nod + .035 * Math.sin(t * 2.3) * Math.sin(t * .37) - p.nod) * k;
    p.lean += ((mood.lean || 0) - p.lean) * Math.min(1, dt * 1.6);
    p.bow += ((mood.bow || 0) + .004 * Math.sin(t * 1.4) - p.bow) * Math.min(1, dt * 1.6);
  }

  face(p, heading, dt, rate) { p.yaw += turning(around(p.yaw, heading), dt, rate); p.mood.yaw = p.yaw; }

  /** Swing the legs as far as somebody moves, so that a foot stays where it is set down. */
  pace(p, moved, dt, share) {
    if (!dt) return;
    if (!p.person) { p.phase += moved / (p.wheel || 1); return; }
    const speed = Math.abs(moved) / dt, most = p.long ? .3 : .46, want = Math.min(most, .12 + speed * .095) * Math.min(1, speed / .8) * share;
    p.stride += (want - p.stride) * Math.min(1, dt * 9);
    if (p.stride > .02) p.phase += moved / (4 * HIP * p.scale * Math.sin(Math.max(p.stride, .12))) * TAU;
  }

  /** Someone on a wagon goes where it goes. */
  ride(p) {
    const { rig, at } = p;
    if (rig.flying) return;
    // A wagon stays where it stood when a visitor rode off on one of its horses.
    const m = rig.claimed ? this.life.pose(rig.x, rig.z, rig.dx, rig.dz, RIGS[rig.name].long, rig.lift) : rig.m;
    if (!m) return;
    X.fromArray(at).applyMatrix4(m);
    Object.assign(p, { x: X.x, y: X.y, z: X.z, swing: around(p.angle, Math.atan2(rig.dz, rig.dx)) });
    p.yaw = p.mark.yaw + p.swing;
  }

  /** Someone strolling with others keeps their place in the party, or the one in the photograph as far as they are `posed`. Returns the way they face. */
  follow(p) {
    const { stroll } = p, posing = smooth(0, 1, stroll.posed), was = [p.x, p.z], [a, b] = p.beside, [c, d] = p.walks || p.beside, v = lerp(d, b, posing), { x, z, dx, dz } = stroll.at(stroll.s + lerp(c, a, posing));
    p.x = x - dz * v; p.z = z + dx * v;
    p.moved = Math.hypot(p.x - was[0], p.z - was[1]);
    this.stand(p);
    const way = Math.atan2(dz, dx);
    return way + around(way, p.mark.yaw) * posing;
  }

  // ---- Drawing ------------------------------------------------------------

  write(p) {
    const a = this.texture.image.data;
    if (a.length < (p.index + 1) * 12) return;
    a.set([p.x, p.y, p.z, p.yaw, p.phase, p.stride, p.relax, p.flying ? 0 : p.scale, p.look, p.nod, p.bow, p.lean], p.index * 12);
    this.texture.needsUpdate = true;
  }

  /** The same sum as PLAY, for one vertex. */
  stance(p, position, normal, [, part, low], ease, easeNormal) {
    const k = p.scale, side = part === 2 || part === 4 ? 1 : -1, turn = p.phase + (side > 0 ? Math.PI : 0), swing = p.stride * Math.sin(turn), at = position, n = normal;
    const bend = (q, i, j, a, b, angle) => { const c = Math.cos(angle), s = Math.sin(angle), x = q[i] - a, y = q[j] - b; q[i] = a + x * c - y * s; q[j] = b + x * s + y * c; };
    const both = (i, j, a, b, angle) => { bend(at, i, j, a, b, angle); bend(n, i, j, 0, 0, angle); };
    if (part === PART.wheel) both(0, 1, ease[0], ease[1], -p.phase);
    else for (let i = 0; i < 3; i++) { at[i] += ease[i] * p.relax; n[i] = lerp(n[i], easeNormal[i], p.relax); }
    if (part === 1 || part === 2) {
      both(0, 1, .05 * k, KNEE * k, -1.5 * p.stride * Math.max(0, Math.cos(turn)) * smooth((KNEE + .2) * k, (KNEE - .2) * k, at[1]));
      both(0, 1, 0, HIP * k, swing);
    } else if (part === 3 || part === 4) both(0, 1, 0, SHOULDER * k + low, -.8 * swing * p.relax);
    else if (part === PART.head) { both(0, 1, 0, NECK * k + low, p.nod); both(0, 2, 0, 0, p.look); }
    else if (part === PART.hem) at[0] += Math.max(0, HIP * k - at[1]) * .7 * Math.tan(p.stride * Math.sin(p.phase)) * clamp(-at[2] / (.3 * k), -1, 1);
    if (part !== PART.wheel) {
      at[1] -= HIP * k * (1 - Math.cos(p.stride * Math.sin(p.phase)));
      const up = Math.max(0, at[1] + low);
      at[0] += p.bow * up; at[2] += p.lean * up;
    }
    both(0, 2, 0, 0, p.yaw);
    at[0] += p.x; at[1] += p.y; at[2] += p.z;
  }

  /** Somebody as they stand just now, in the town's own feet. */
  posed(p) {
    const { mesh, start, count, firstIndex, indices } = p.range, from = mesh.geometry, g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(from.attributes)) g.setAttribute(name, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize, a.normalized));
    g.setIndex(new THREE.BufferAttribute(from.index.array.slice(firstIndex, firstIndex + indices).map(i => i - start), 1));
    const { position, normal, limb, ease, easeNormal } = g.attributes, read = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)];
    for (let i = 0; i < count; i++) {
      const at = read(position, i), n = read(normal, i);
      this.stance(p, at, n, read(limb, i), read(ease, i), read(easeNormal, i));
      position.setXYZ(i, ...at); normal.setXYZ(i, ...n);
    }
    for (const name of ['limb', 'ease', 'easeNormal']) g.deleteAttribute(name);
    return g;
  }

  loose(p, body) {
    const { life } = this, geometry = this.posed(p), mesh = new THREE.Mesh(geometry, life.plain);
    return new FlyingMesh(life, body, { mesh, start: 0, count: p.range.count, firstIndex: 0, indices: p.range.indices });
  }

  dispose() { this.texture.dispose(); }
}

/** A walk that leads round to where it began. A party on it is on its marks at 0. */
export class Stroll {
  constructor(points, at) {
    this.points = points.concat([points[0]]);
    this.run = [0];
    for (let i = 1; i < this.points.length; i++) this.run.push(this.run[i - 1] + Math.hypot(this.points[i][0] - this.points[i - 1][0], this.points[i][1] - this.points[i - 1][1]));
    this.total = this.run.at(-1);
    this.from = 0;
    let best = Infinity;
    for (let s = 0; s < this.total; s += .1) { const [x, z] = this.place(s), d = Math.hypot(x - at[0], z - at[1]); if (d < best) { best = d; this.from = s; } }
    Object.assign(this, { s: 0, posed: 1, wait: 3, until: 12 }); // `posed` is 1 in the photograph and 0 on the way
  }
  place(s) {
    s = ((s % this.total) + this.total) % this.total;
    let i = 1;
    while (this.run[i] < s) i++;
    const t = (s - this.run[i - 1]) / (this.run[i] - this.run[i - 1] || 1), a = this.points[i - 1], b = this.points[i];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  }
  at(s) {
    const [x, z] = this.place(s + this.from), a = this.place(s + this.from + 1.6), b = this.place(s + this.from - 1.6), l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    return { x, z, dx: (a[0] - b[0]) / l, dz: (a[1] - b[1]) / l };
  }
  /** How far it still is to the marks. */
  left(s) { return s > 1e-9 ? this.total - s : 0; }
}

/** Does somebody at this place touch a post, a fence or a tree? */
export function hits(q, x, z, margin) {
  if (q.circle) return Math.hypot(q.x - x, q.z - z) < q.circle + margin;
  return (q.feet || [q]).some(f => { const { dx = 1, dz = 0, half = .5, width = half } = f, a = x - f.x, b = z - f.z; return Math.abs(a * dx + b * dz) < half + margin && Math.abs(b * dx - a * dz) < width + margin; });
}

/** How near two straight paths come to each other. */
function apart(a, b, c, d) {
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
  return Math.min(distanceToEdge([a, b], ...c, false), distanceToEdge([a, b], ...d, false), distanceToEdge([c, d], ...a, false), distanceToEdge([c, d], ...b, false));
}
