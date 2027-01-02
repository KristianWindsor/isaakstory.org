import { clamp, lerp, smooth, distanceToEdge } from './kit.js';
import { rides, aimedAt, obstacles, roadAt, clearStart, touches, touchesWall } from './traffic.js';
import { Motion, approached, mph } from './motion.js';
import { Mount, park, take } from './mount.js';
import { SEAT } from './horse.js';
import { Trail } from './ride-effects.js';
import { RideSound } from './ride-sound.js';
import { Crash } from './crash.js';
import { landscape } from './town-physics.js';

const $ = id => document.getElementById(id);
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const directions = { go: ['w', 'arrowup'], back: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'] };

export class Riding {
  constructor(controls, streets, invalidateShadow) {
    this.c = controls;
    this.streets = streets;
    this.invalidateShadow = invalidateShadow;
    this.sound = new RideSound();
    this.pointers = new Map();
    // A click on the horn or camera mustn't steal the Space brake. Tab
    // navigation still focuses buttons for activation with Enter or Space.
    $('ride').addEventListener('click', e => {
      if (e.detail && this.motion) controls.el.focus({ preventScroll: true });
    });
    this.buttons = [...$('ride').querySelectorAll('[data-control]')];
    for (const b of this.buttons) {
      b.onpointerdown = e => {
        e.preventDefault();
        this.enableAudio();
        b.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId, b.dataset.control);
      };
      b.onlostpointercapture = b.onpointerup = b.onpointercancel = e => this.pointers.delete(e.pointerId);
    }
    $('dismount').onclick = () => this.leave();
    $('town-reset').onclick = () => this.endCrash();
    $('jump').onclick = () => this.crash?.jump(this.motion);
    $('follow-house').onclick = () => {
      if (!this.crash) return;
      this.crash.follow();
      if (this.crash.following) this.first = false;
      $('seat').setAttribute('aria-pressed', this.first);
    };
    $('boost').onclick = () => { this.flatOut = !this.flatOut; };
    $('seat').onclick = () => {
      if (this.crash?.begun) this.crash.tracking = false;
      this.first = !this.first;
      this.look = this.tilt = 0;
      $('seat').setAttribute('aria-pressed', this.first);
    };
    $('call').onclick = () => { this.enableAudio(); this.sound.call(this.motion.car); };
    $('sound').onclick = () => {
      this.sound.muted = !this.sound.muted;
      if (this.sound.muted) this.sound.stop();
      else this.enableAudio();
      $('sound').setAttribute('aria-pressed', !this.sound.muted);
    };
    // Resume audio from a gesture if the browser suspended it on entry.
    addEventListener('keydown', e => {
      if (!this.motion || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === ' ' && e.target.tagName === 'BUTTON') return;
      if (!e.repeat) this.enableAudio();
      const action = { escape: 'dismount', e: 'dismount', c: 'seat', h: 'call', m: 'sound' }[key]
        || (this.crash?.begun && { f: 'follow-house', j: 'jump', r: 'town-reset' }[key]);
      if (action || [' ', '/', '-', '+', '='].includes(key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (action && !e.repeat) $(action).click();
        else if (key === ' ') controls.keys.add(key);
      }
    }, true);
    addEventListener('blur', () => {
      this.pointers.clear();
      if (this.motion) {
        this.motion.speed = this.motion.side = this.motion.turn = 0;
        this.sound.stop();
      }
    });
    controls.addEventListener('touch', () => this.stopFollowing());
  }

  enableAudio() {
    if (!this.motion) return;
    try {
      this.sound.start(this.motion.car);
      if (this.sound.ctx?.state === 'suspended') this.sound.ctx.resume().catch(() => {});
    } catch {
      this.sound.stop();
    }
  }

  // Tapping the horse or car on a phone is still a walk, including the
  // approach to a moving target. Tapping from the air has no effect here.
  approach(life, town, x, y) {
    const ray = this.c.rayAt(x, y);
    const target = aimedAt(life, rides(life), ray, Math.min(170, town.pick(ray)?.t ?? Infinity));
    if (!target) return false;
    this.stopFollowing();
    this.follow = target;
    this.c.stroll(target.x, target.z);
    return true;
  }

  stopFollowing() {
    if (this.follow) {
      this.follow.actor.waiting = false;
      this.follow = null;
    }
  }

  reset() {
    this.leave();
    this.stopFollowing();
    this.blocked = null;
  }

  /** A building of somebody else's has come back. Don't leave anyone inside its walls. */
  makeWay(life) {
    const c = this.c, m = this.motion;
    life.wreckage.returned = false;
    if (m) {
      if (!touchesWall(life.site, m.car, m.x, m.z, m.yaw)) return;
      Object.assign(m, this.crash?.lastClear);
      m.speed = m.side = 0;
      clearStart(life, m, c.box);
    } else if (c.walking && !c.flight && !c.free(c.view.x, c.view.z)) {
      c.stop();
      const [x, z] = c.clear(c.view.x, c.view.z);
      for (const v of [c.view, c.goal]) Object.assign(v, { x, z });
    }
  }

  /** Something of somebody else's crashes or lands. */
  notice(what, x, z) {
    if (this.motion) this.sound.far(what, Math.hypot(x - this.motion.x, z - this.motion.z));
  }

  update(dt, life, panel) {
    const c = this.c;
    if (life?.wreckage?.returned) this.makeWay(life);
    if (this.motion) {
      this.drive(dt);
      return;
    }
    if (!life || !c.walking || c.flight || panel) {
      this.stopFollowing();
      c.update(dt);
      return;
    }
    const from = { x: c.view.x, z: c.view.z };
    c.update(dt);
    if (!c.walking || c.flight) return;
    if (!this.follow && from.x === c.view.x && from.z === c.view.z) return;
    const list = rides(life);
    if (this.blocked && (performance.now() > this.unlockAt || this.follow)) this.blocked = null;
    if (this.follow) {
      const match = list.find(t => t.actor === this.follow.actor && t.offset === this.follow.offset);
      if (!c.path || !match) this.stopFollowing();
      else {
        // Let a tapped vehicle pull up as the visitor reaches it. Otherwise
        // the walk controller slows to a stroll just behind the moving car.
        match.actor.waiting = Math.hypot(match.x - c.view.x, match.z - c.view.z) < 32;
        c.path.x = match.x;
        c.path.z = match.z;
      }
    }
    const chosen = approached(list, from, c.view, this.blocked);
    if (chosen) this.enter(life, chosen);
  }

  enter(life, ride, directions = null) {
    const c = this.c;
    this.directions = directions;
    this.life = life;
    this.chosen = ride;
    this.stopFollowing();
    this.blocked = null;
    this.flatOut = this.first = false;
    this.quietHit = -Infinity;
    this.look = this.tilt = 0;
    this.time = 0;
    this.clearance = 0;
    this.start = c.pose();
    this.roads = this.streets.filter(s => s.since <= life.survey.year);
    const snow = life.survey.year === 1904;
    this.motion = new Motion(ride, snow);
    this.enableAudio();
    this.cameraYaw = this.motion.yaw;
    // The cars of 2026 bring their own model. Their traffic takes them in and out.
    this.model = life.mount?.(ride) ?? new Mount(life, ride);
    if (!c.still) {
      this.trail = new Trail(life, snow);
      this.land = landscape((x, z) => life.h(x, z), c.box);
    }
    if (life.take) life.take(ride);
    else take(life, ride);
    clearStart(life, this.motion, c.box);
    this.invalidateShadow();
    c.stop();
    c.advance = c.wound = 0;
    c.riding = this;
    c.el.classList.remove('point');
    $('tooltip').hidden = $('hint').hidden = true;
    $('ride').hidden = false;
    $('seat').setAttribute('aria-pressed', false);
    $('call').textContent = ride.car ? 'Horn' : 'Neigh';
    $('call').title = $('call').textContent + ' (H)';
    $('call').setAttribute('aria-label', $('call').textContent);
    $('ride-message').textContent = matchMedia('(pointer: coarse)').matches
      ? 'Hold ↑ to go. Hold ↓ to brake and back up.'
      : 'Arrows or WASD to move · Shift for more · Space to brake · C for view · H for ' + (ride.car ? 'horn' : 'neigh');
    c.el.focus({ preventScroll: true });
    this.drive(0);
  }

  leave() {
    const m = this.motion;
    if (!m) return;
    this.endCrash();
    const c = this.c, dx = -Math.sin(m.yaw), dz = -Math.cos(m.yaw);
    const actor = { name: m.car ? this.chosen.actor.name : 'saddle', own: this.chosen.actor.own,
      x: m.x, z: m.z, dx, dz, claimed: true };
    // Reuse the slot on subsequent mounts of an already parked ride.
    const old = this.chosen.actor;
    if (!old.mesh) this.life.actors[this.life.actors.indexOf(old)] = actor;
    else this.life.actors.push(actor);
    if (this.life.leave) this.life.leave(actor);
    else park(this.life, actor);
    this.blocked = actor;
    this.unlockAt = performance.now() + 1100;
    this.model.dispose();
    this.trail?.dispose();
    this.sound.stop(true);
    this.invalidateShadow();
    for (const q of this.life.movers) q.waiting = false;
    this.model = this.life = this.trail = this.land = this.motion = this.chosen = this.quietPerson = null;
    this.pointers.clear();
    c.keys.clear();
    c.touches.clear();
    c.riding = null;
    $('ride').hidden = true;
    c.el.focus({ preventScroll: true });
    c.camera.fov = innerWidth < innerHeight ? 58 : 45;
    // Step onto the clear side, looking back at the parked ride.
    const gap = m.car ? 13 : 10;
    for (const side of [1, -1, 0]) {
      const x = m.x - dz * gap * side - (side ? 0 : dx * 9);
      const z = m.z + dx * gap * side - (side ? 0 : dz * 9);
      if (side && !c.free(x, z, 3)) continue;
      c.walkTo(x, z, Math.atan2(x - m.x, z - m.z), .42, -.08);
      break;
    }
  }

  drag(dx, dy) {
    this.look = clamp(this.look - dx * .005, -Math.PI, Math.PI);
    this.tilt = clamp(this.tilt - dy * .004, -.45, .72);
  }

  drive(dt) {
    const c = this.c, m = this.motion, life = this.life;
    this.time += dt;
    const pressed = {};
    for (const b of this.buttons) {
      const key = b.dataset.control;
      pressed[key] = directions[key].some(k => c.keys.has(k)) || [...this.pointers.values()].includes(key);
      b.classList.toggle('down', pressed[key]);
    }
    const boost = this.flatOut || c.keys.has('shift');
    const drive = Number(pressed.go) - Number(pressed.back);
    const steer = Number(pressed.left) - Number(pressed.right);
    const brake = c.keys.has(' ') || (pressed.go && pressed.back);
    const clear = obstacles(life, m, c.box, c.still);
    m.update(dt, { drive, steer, brake, boost, still: c.still, playing: !!this.crash?.houses.length }, clear, this.model.slope || 0);
    if (this.quietPerson && !touches(m, this.quietPerson, 1)) this.quietPerson = null;
    if (m.crash && !c.still) {
      this.crash ??= new Crash(this);
      this.crash.launch(this);
    } else if (m.crash?.thing) {
      // Reduced motion keeps the person in place. Holding the throttle
      // against them should sound only once until the ride pulls away.
      m.speed = m.side = m.turn = 0;
      if (this.quietPerson !== m.crash.thing) this.sound.scream();
      this.quietPerson = m.crash.thing;
    } else if (m.crash) {
      this.quietHit = this.time;
      this.sound.crash(m.car, true);
      m.impact = 0;
    }
    // Somebody else's building can be hit as well, even if nothing here has been knocked loose yet.
    if (!c.still && life.wreckage?.houses.size) this.crash ??= new Crash(this);
    this.crash?.advance(dt, this);
    if (this.crash?.begun && $('play').hidden) $('play').hidden = false;
    // Step out of the driver's seat to watch, but not for every sign and sapling.
    if (this.first && this.crash?.following) {
      this.first = false;
      $('seat').setAttribute('aria-pressed', false);
    }
    for (const q of life.movers) {
      const x = m.x - q.x, z = m.z - q.z;
      q.waiting = !q.claimed && x * q.dx + z * q.dz > 0 && Math.hypot(x, z) < (q.name === 'auto' ? 16 : 24);
    }
    const road = roadAt(this.roads, m.x, m.z);
    this.model.update(m, road ? .55 : 1.5, this.first, c.still);
    this.trail?.update(dt, m, life);
    this.sound.update(m, drive && !brake);
    this.camera(dt);
    this.crash?.frame(this, dt);
    this.display(road, boost);
  }

  endCrash() {
    if (!this.crash) return;
    this.sound.endCrash();
    this.crash.dispose();
    const m = this.motion;
    if (!this.crash.canRestore(m)) {
      Object.assign(m, this.crash.lastClear);
      m.speed = m.side = 0;
    }
    m.lift = m.vy = 0;
    m.turns = Math.ceil(m.turns);
    this.crash = null;
    this.invalidateShadow();
    $('play').hidden = true;
    $('ride-message').textContent = '';
  }

  camera(dt) {
    const c = this.c, m = this.motion;
    const fast = smooth(0, m.car ? m.form.flat - 4 : 62, Math.abs(m.speed));
    if (!c.touches.size && Math.abs(m.speed) > 1) {
      this.look *= Math.exp(-dt * 4);
      this.tilt *= Math.exp(-dt * 4);
    }
    this.cameraYaw += angle(m.yaw - this.cameraYaw) * (c.still ? 1 : 1 - Math.exp(-dt * 9));
    const yaw = (this.first ? m.yaw : this.cameraYaw) + this.look;
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    const ground = this.model.position.y;
    let x, y, z, pitch;
    if (this.first) {
      const { left, forward, height, pitch: tip } = m.form?.seat ?? { left: 0, forward: .4, height: SEAT + 2.44, pitch: -.16 };
      x = m.x - Math.cos(m.yaw) * left - Math.sin(m.yaw) * forward;
      z = m.z + Math.sin(m.yaw) * left - Math.cos(m.yaw) * forward;
      y = ground + (m.lift || 0) + height;
      pitch = tip - this.tilt + this.model.slope;
      if (!c.still) y += m.car ? this.model.body.position.y * .5 : (this.model.rider.position.y - SEAT) * .36;
    } else {
      // Pull in at walls, raising the view in a confined alley.
      const range = (m.car ? m.form.range : 21) + (c.still ? 0 : fast * 6);
      let d = 2;
      while (d < range && c.free(m.x - dx * (d + 1), m.z - dz * (d + 1), 1)) d++;
      // Clear the wagon and driver when unhitching a horse. Ease down once
      // the wagon falls behind, without swinging the camera through the seat.
      const q = this.chosen.actor;
      if (q.parked) {
        const gap = Math.hypot(q.x - m.x, q.z - m.z);
        const height = (1 - smooth(range - 2, range + 6, gap)) * 10;
        this.clearance = Math.max(height, this.clearance - dt * 9);
      }
      const lift = clamp((range - d) / range, 0, 1) * 7 + this.clearance;
      x = m.x - dx * d;
      z = m.z - dz * d;
      y = Math.max(ground + 10.4 + lift + this.tilt * d * .7 + (m.lift || 0) * .72, this.life.h(x, z) + 4);
      pitch = -Math.atan2(y - ground - (m.lift || 0) - (m.car ? 3.3 : 4.8), d * 1.3);
    }
    const t = c.still ? 1 : smooth(0, .48, this.time);
    c.camera.fov = (innerWidth < innerHeight ? 70 : this.first ? 71 : 55) + (c.still ? 0 : fast * 12);
    const dest = [x, y, z];
    const p = this.start.p.map((v, i) => lerp(v, dest[i], t));
    if (!this.first) p[1] += Math.sin(t * Math.PI) * 4;
    c.set(p, this.start.yaw + angle(yaw - this.start.yaw) * t, lerp(this.start.look, pitch, t));
    if (this.first) {
      c.camera.near = .16;
      c.camera.updateProjectionMatrix();
    }
    for (const v of [c.view, c.goal]) Object.assign(v, { x: m.x, z: m.z, yaw: m.yaw });
  }

  display(road, boost) {
    const m = this.motion;
    const put = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
    if (this.crash?.begun) {
      put('ride-message', this.crash.message);
      if ($('follow-house').getAttribute('aria-pressed') !== String(this.crash.following)) {
        $('follow-house').setAttribute('aria-pressed', this.crash.following);
      }
    }
    else if (this.time - this.quietHit < 1.5) put('ride-message', 'The building has filed a complaint.');
    else if (this.time > 5) put('ride-message', this.directions?.(m) || '');
    const rail = !road && this.life.survey.tracks?.find((t) => t.outer && distanceToEdge(t.line, m.x, m.z, false) < 7); // out on the line past the surveys
    put('street', road ? (this.life.survey.year < 1913 && road.older) || road.name || 'Gravel road' : rail?.name || 'Open ground');
    put('speed', String(Math.round(mph(m.speed))));
    put('gear', m.speed < -.1 ? 'Reverse' : Math.abs(m.speed) < .1 ? (m.form?.modern ? 'Park' : m.car ? 'Idle' : 'Whoa') :
      m.form?.modern ? 'Drive' : m.car ? (m.gear === 1 ? 'Low gear' : 'High gear') : m.gait.name);
    $('needle').style.transform = 'rotate(' + (-116 + 232 * Math.min(1.04, mph(m.speed) / (m.car ? m.form.dial : 45))) + 'deg)';
    if ($('boost').getAttribute('aria-pressed') !== String(boost)) $('boost').setAttribute('aria-pressed', boost);
  }
}
