// Look through a photographer's lens without leaving the town. The viewfinder
// borrows the visitor's camera, lines it up with a photograph and hands it
// back. It never changes the visitor's own place, which stays in Controls.
import * as THREE from 'three';
import { clamp, inside, lerp, smooth } from './kit.js';
import { wallHeight } from './buildings.js';
import { aim, cameraFor, fitPrint, lensOn } from './lens.js';

const radians = Math.PI / 180;
const REACH = 900;  // Feet. Anything farther dissolves.
const TURN = 2;     // Radians. Spinning farther than this loses the visitor.
const NEAR = 60;    // Feet. Closer than this, people coming and going would catch the eye.
const glide = t => t * t * t * (t * (t * 6 - 15) + 10);
const settle = t => 1 - (1 - t) ** 3;
const sway = t => (1 - Math.cos(Math.PI * t)) / 2;
const blend = (a, b, t) => a * (b / a) ** t;

// Ease in and out over the ends of a long crossing. A steady pace through
// the middle keeps the camera from spinning fastest above the landmark.
function cruise(seconds) {
  const edge = seconds > 10 ? .23 : .275;
  const ramp = t => .5 * (t - edge / Math.PI * Math.sin(Math.PI * t / edge)) / (1 - edge);
  return t => t < edge ? ramp(t) : t > 1 - edge ? 1 - ramp(1 - t) : (t - .5 * edge) / (1 - edge);
}

/** The visitor's usual lens, as a vertical field of view. */
export const usualLens = () => innerWidth < innerHeight ? 58 : 45;

export class Viewfinder {
  /**
   * `still` covers the town with its last frame during a dissolve. `area` is
   * the room for a photograph on the screen and `plate` the photograph itself.
   * `overlay` paints that photograph into the last frame. `returned` runs when
   * the visitor has the camera back. `crossings` aim the tour at landmarks
   * between photographs where the shortest turn would lose sight of town.
   * `punctual` tells whether everybody can walk to their place in a picture in
   * so many seconds.
   */
  constructor({ renderer, scene, camera, controls, terrain, sun, atlas, still, area, plate, overlay, returned, crossings = [], punctual = () => true }) {
    Object.assign(this, { renderer, scene, camera, controls, terrain, sun, atlas, still, area, plate, overlay, returned, crossings, punctual });
    this.view = null;     // the photograph in the viewfinder
    this.move = null;     // the camera on its way to it, or back
    this.operator = null; // the photographer who has stepped out of the way
    this.cover = 0;       // how much of the last frame still shows
    this.pace = 0;
    this.touring = false; // the guided tour flies the whole way, at its own pace
    this.lent = work => this.asVisitor(work);
  }

  /** True while the camera is not simply the visitor's own. */
  get active() { return !!(this.view || this.move); }

  // ---- Lining up ----------------------------------------------------------

  /** Fit the print into the room on the screen, in its own proportions. */
  fit(view, now = false) {
    if (view) this.framed = view;
    if (!this.framed) return;
    const room = this.area.getBoundingClientRect();
    if (!room.width || !room.height) return;
    this.goal = fitPrint(this.framed, room);
    if (now || !this.rect) this.setFrame(this.goal);
  }

  setFrame(rect) {
    this.rect = { ...rect };
    for (const side in rect) this.plate.style[side] = rect[side] + 'px';
  }

  /** The camera for a photograph, lined up with its place on the screen. */
  pose(view) {
    view = cameraFor(view, this.town?.year);
    const [x, z, above] = view.position;
    return {
      p: new THREE.Vector3(x, this.terrain.height(x, z) + above, z),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(view.pitch * radians, -view.bearing * radians, (view.roll || 0) * radians, 'YXZ')),
      ...lensOn(view, this.rect, this.screen()), near: view.near ?? .15,
    };
  }

  /** The canvas as laid out, which a phone's toolbars can make differ from the window. */
  screen() {
    const { clientWidth: width, clientHeight: height } = this.controls.el;
    return { width, height };
  }

  /** The visitor's own camera, wherever Controls last had it. */
  own() {
    const { controls: c, camera, last } = this, { width, height } = this.screen();
    return {
      p: last ? new THREE.Vector3(...c.at) : camera.position.clone(),
      q: last ? new THREE.Quaternion().setFromEuler(new THREE.Euler(c.tip, c.heading, 0, 'YXZ')) : camera.quaternion.clone(),
      focal: .5 / Math.tan(usualLens() * radians / 2),
      cx: .5 + c.offsetX / width, cy: .5 + c.offsetY / height, near: last ? c.near : camera.near,
    };
  }

  /** Work something out from there while the camera is still on its way, such as what a drag has hold of. */
  asVisitor(work) {
    const { last } = this;
    this.apply(this.own());
    try {
      return work();
    } finally {
      this.apply(last);
    }
  }

  apply(pose) {
    const { camera } = this, { width, height } = this.screen();
    camera.position.copy(pose.p);
    camera.quaternion.copy(pose.q);
    camera.fov = 2 * Math.atan(.5 / pose.focal) / radians;
    camera.near = pose.near;
    camera.setViewOffset(width, height, width * (.5 - pose.cx), height * (.5 - pose.cy), width, height);
    camera.updateMatrixWorld();
    this.last = pose;
    this.controls.lent = this.lent;
  }

  // ---- Moving -------------------------------------------------------------

  /** Go to a photograph. Resolves true on arrival, or false if interrupted. */
  look(view) {
    this.interrupt();
    this.fit(view, true);
    if (!this.renderer) return Promise.resolve(true);
    if (!this.held) this.hold();
    const { from } = this, to = this.pose(view), path = this.hidden ? null : this.route(from, to, view, this.view);
    if (!path && !this.cover) this.freeze();
    this.view = view;
    this.operator = view.id;
    this.atlas.style.visibility = 'hidden';
    // From farther away, dissolve to a step behind the lens and settle into it.
    const back = new THREE.Vector3(0, 0, 4).applyQuaternion(to.q).add(to.p);
    const step = !path && !view.inside && !view.elevated && this.route({ ...to, p: back }, to, view);
    this.move = path ? { from, to, ease: glide, ...path } : step ? { from: { ...to, p: back }, to, ...step, seconds: .75, ease: settle } : null;
    if (this.move) this.apply(this.advance(this.move, 0));
    else this.apply(to);
    this.reveal(path ? path.dissolve ?? .24 : this.controls.still ? .2 : .45);
    return new Promise(resolve => { this.arrive = resolve; });
  }

  /** Hand the camera back to the visitor, wherever Controls now stands. */
  leave() {
    this.interrupt();
    this.framed = null;
    if (!this.renderer) return;
    if (!this.held) {
      if (!this.view && !this.touring) return;
      this.hold();
    }
    const c = this.controls, { view } = this;
    if (!c.map) c.update(0); // sets the camera to the visitor's own place
    const to = !c.map && this.own(), path = !to || this.hidden || !(view || this.touring) ? null : this.route(this.from, to, view);
    if (!path && !this.cover) {
      this.apply(this.from);
      this.freeze();
    }
    this.view = null;
    this.atlas.style.visibility = '';
    this.move = path ? { from: this.from, to, ease: glide, ...path } : null;
    if (path) this.apply(this.advance(this.move, 0));
    this.reveal(this.move ? this.move.dissolve ?? .24 : this.controls.still ? .2 : .45);
    if (!this.move) this.finish();
  }

  interrupt() {
    const { arrive } = this;
    this.arrive = null;
    arrive?.(false);
  }

  finish() {
    this.move = this.last = this.operator = this.controls.lent = null;
    this.sun.shadow.needsUpdate = true;
    this.returned();
  }

  /**
   * A short path through open air: straight if possible, otherwise dropping
   * more steeply over the roofs. Without one, the views dissolve instead.
   */
  route(a, b, view, last) {
    if (this.touring) return this.flight(a, b, [view, last]);
    const far = a.p.distanceTo(b.p), turn = a.q.angleTo(b.q);
    if (this.controls.still || far > REACH || turn > TURN) return null;
    for (const [part, up] of [[.5, .5], [.35, .75], [.15, .9], [.02, .96]]) {
      const bend = this.bend(a.p, b.p, part, up);
      if (this.open(a.p, bend, b.p, [view])) return { bend, seconds: clamp(.65 + far * .011 + turn * .3, .7, 1.9) };
      if (Math.abs(a.p.y - b.p.y) < 8) return null;
    }
    return null;
  }

  /** Where a path bends: `part` of the way along from its lower end, and `up` of the way to its higher one. */
  bend(a, b, part, up) {
    const [low, high] = a.y < b.y ? [a, b] : [b, a];
    return new THREE.Vector3(lerp(low.x, high.x, part), lerp(low.y, high.y, up), lerp(low.z, high.z, part));
  }

  /**
   * One flight all the way, for the guided tour: up over the roofs, turning as
   * it goes, and down again. The camera only ever moves through the live town.
   * Whatever has to fade, such as a photograph or the last survey, does so
   * before it sets off: update() waits for that.
   */
  flight(a, b, views) {
    if (this.controls.still) return null;
    const { passing: before } = this, aged = this.was !== this.town;
    // In mid-flight, leave from a little farther along the old course. Setting off from here would pull the camera back.
    if (before) a = this.ahead(before, .5);
    // Follow the same landmark in either direction. A new destination
    // chosen partway there takes the short turn from the current heading.
    const [to, from] = views, e = facing(a.q), f = facing(b.q);
    const betweenStops = !before && from && to && from !== to;
    const via = betweenStops && this.crossings.find(({ between }) => between.includes(from.id) && between.includes(to.id));
    const yaw = via ? -via.bearing * radians : e.y + around(e.y, f.y) / 2;
    const sweep = around(e.y, yaw) + around(yaw, f.y);
    const pan = around(e.y, yaw) - sweep / 2;
    const far = a.p.distanceTo(b.p), turn = via ? Math.abs(sweep) : a.q.angleTo(b.q);
    const rise = Math.max(0, clamp((far - 80) * .2, 0, 170) - Math.abs(a.p.y - b.p.y) / 2);
    let seconds = far + turn < .1 ? .3 : clamp(Math.max(1 + Math.sqrt(far) * .105, .5 + turn * 1.35), 1.4, via ? 5.5 : 4.8);
    if (betweenStops) {
      // Give a wide pan enough time even if the next tripod is close by.
      const degrees = Math.abs(around(e.y, f.y)) / radians;
      seconds = via?.seconds ?? Math.max(seconds, degrees * .037, Math.min(7.4, far / 196));
    } else if (!before && !from && to?.id === 'rail' && a.p.y > 200 && far < 360) {
      seconds = 3.4; // descend from the opening view along the tracks
    }
    // Swing round what the camera faces on the way, instead of passing over it.
    const way = b.p.clone().sub(a.p).setY(0).normalize();
    const out = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).projectOnPlane(way).multiplyScalar(Math.min(far * .4, 120) * smooth(0, 1.5, turn));
    if (via?.midpoint) {
      // At Zion, pass between the church and the water tower. A quadratic
      // curve travels half the control point's offset at its midpoint.
      const [x, z] = via.midpoint;
      out.set(2 * x - a.p.x - b.p.x, 0, 2 * z - a.p.z - b.p.z);
    }
    // If a lens is close to a wall, try a higher arc or a steeper climb at either end.
    for (const [part, up, more, swing] of [
      [.5, .5, 0, 1], [.5, .5, 15, 1], [.5, .5, 0, 0], [.5, .5, 15, 0],
      [.35, .75, 0, 0], [.15, .9, 0, 0], [.02, .96, 0, 0], [.94, .5, 0, 0],
      [.5, .5, 40, 0], [.5, .5, 80, 0], [.5, .5, 140, 0],
    ]) {
      const bend = this.bend(a.p, b.p, part, up).addScaledVector(out, swing);
      bend.y += 2 * ((via?.rise ?? rise) + more);
      if (this.open(a.p, bend, b.p, views)) {
        // From afar nobody sees the people of a photograph come and go, so let them change halfway there.
        // Nearby they change under the fade, or on landing if the camera is moving already.
        const swap = aged ? 0 : far > NEAR ? .5 : before ? 1 : 0;
        // Someone who can't walk to the picture in time has to change places under the last frame.
        if (swap && this.plain && (!to || this.punctual(to.id, seconds))) this.uncover();
        // Nothing can cover them in mid-flight. Turning back to people in full view, take a little longer.
        if (before && to && this.set?.view?.id === to.id) while (seconds < 6 && !this.punctual(to.id, seconds)) seconds += .2;
        // Let the wooden bank give way to the brick bank before moving back.
        const dissolve = aged ? (far < NEAR ? 1.1 : .6) : this.cover ? .3 : 0;
        const ease = via?.cruise ? cruise(seconds) : sway;
        const overlook = via ? 1 : views.every(v => v && !v.elevated) ? smooth(100, 160, rise) : 0;
        return { from: a, bend, seconds, ease, dissolve, swap, set: this.set, overlook, via, sweep, pan,
          tour: true, dip: Math.min(.22, 1.2 * (rise + more) / Math.max(far, 1)), lit: this.lit, before, rate: before?.rate };
      }
    }
    return null;
  }

  open(a, bend, b, views) {
    const { site, terrain } = this.controls, { survey } = this.town, p = new THREE.Vector3();
    const n = Math.ceil((a.distanceTo(bend) + bend.distanceTo(b)) / 1.5) || 1;
    for (let i = 0; i <= n; i++) {
      along(p, a, bend, b, i / n);
      if (p.y < terrain.height(p.x, p.z) + 1) return false;
      const wall = site.at(p.x, p.z, true);
      if (!wall) continue;
      const building = survey.buildings[wall.index], up = p.y - building.spot.y;
      if (wall.part.porch) {
        if (up > 7.5 && up < 14) return false; // the canopy itself
      } else if (views.some(v => v?.stand_on === building.id && !v.inside)) {
        // Keep above the roof under the tripod, and out of a cupola beside it.
        const { position } = views.find(v => v?.stand_on === building.id);
        if (p.y < terrain.height(...position) + position[2] - 2.5) return false;
        const { top, poly } = building.tower || {};
        if (poly && up < top + 3 && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([x, z]) => inside(poly, p.x + x, p.z + z))) return false;
      } else if (up < Math.max(building.spot.top, wallHeight(building, wall.part) + 6) + 3) return false;
    }
    return true;
  }

  // ---- Dissolving ---------------------------------------------------------

  /** Note where the camera is and keep the present frame on the screen, photograph included, while the town changes behind it. */
  hold() {
    if (!this.renderer) return;
    const { move } = this, flying = this.touring && move?.tour && !this.resting;
    this.from = this.last || this.own();
    this.passing = flying ? move : null; // caught in mid-flight
    this.set = this.cast;
    if (!this.held) {
      this.was = this.town;
      this.plain = !this.cover && !this.view; // no photograph on the screen, nor another frame
    }
    this.held = true;
    if (!flying) this.freeze(); // a flight carries on through the live town
  }

  freeze() {
    const { still, renderer, controls } = this, { width, height } = renderer.domElement;
    this.hidden = controls.map && !this.active; // coming from the paper map
    if (still.width !== width || still.height !== height) {
      Object.assign(still, { width, height });
      this.cover = 0;
    }
    const g = still.getContext('2d');
    // Another dissolve may be under way. Carry on from what shows now.
    g.globalAlpha = 1 - this.cover;
    if (this.hidden) g.drawImage(this.atlas, 0, 0, width, height);
    else {
      this.paint();
      g.drawImage(renderer.domElement, 0, 0);
    }
    g.globalAlpha = 1;
    if (this.view) this.overlay(g, width / this.screen().width, this.rect);
    this.cover = 1;
    this.pace = 0;
    still.style.opacity = 1;
    still.hidden = false;
  }

  /** Show the live town again if the next view never came. */
  release() {
    if (this.held) this.reveal(.3);
  }

  /** Fit a new window. A frame kept from the old one would be out of proportion. */
  resize() {
    this.fit(null, true);
    if (!this.renderer || !this.cover) return;
    if (this.last) this.apply(this.view && !this.move ? this.pose(this.view) : this.last);
    if (this.held) this.hold();
    else this.uncover();
  }

  uncover() {
    this.cover = 0;
    this.still.hidden = true;
    this.still.width = this.still.height = 0;
  }

  reveal(seconds) {
    this.held = this.hidden = false;
    this.pace = 1 / seconds;
    this.fresh = true;
    this.sun.shadow.needsUpdate = true;
  }

  // ---- Every frame --------------------------------------------------------

  update(dt) {
    if (this.goal && this.rect && this.framed) {
      const next = {}, ease = this.controls.still ? 1 : 1 - Math.exp(-dt * 12);
      let far = 0;
      for (const side in this.goal) {
        far = Math.max(far, Math.abs(this.goal[side] - this.rect[side]));
        next[side] = lerp(this.rect[side], this.goal[side], ease);
      }
      if (far) this.setFrame(far < .3 ? this.goal : next);
    }
    if (!this.renderer) return;
    // Loading a survey stalls the first frame. Don't skip ahead to make up for it.
    if (this.fresh) dt = 0;
    this.fresh = false;
    const { move, controls: c } = this;
    if (move && !this.view) {
      // On the way back the visitor may choose a ride or the map instead.
      if (c.riding || c.map) return this.finish();
      c.update(0);
    }
    if (move) {
      // The tour's camera never moves under an old frame.
      const step = move.tour && this.cover ? 0 : dt;
      // Taking hold of the town brings a long flight in sooner.
      if (move.tour && (c.touches.size || c.keys.size)) move.rush = true;
      move.rate = lerp(move.rate ?? 1, move.brake ? 0 : move.rush ? 3 : 1, 1 - Math.exp(-step * 6));
      move.to = this.view ? this.pose(this.view) : this.own();
      this.apply(this.advance(move, step * move.rate));
      if (!this.view && move.swap === .5 && move.t >= .5) this.operator = null;
      if (move.t === 1) {
        if (this.view) this.move = null;
        else if (!this.operator) this.finish();
        else {
          // The photographer comes back once the camera is out of the way.
          this.freeze();
          this.finish();
          this.reveal(.24);
        }
      }
    } else if (this.view) this.apply(this.pose(this.view));
    if (this.cover && this.pace) {
      this.cover = Math.max(0, this.cover - dt * this.pace);
      this.still.style.opacity = this.cover;
      if (!this.cover) this.uncover();
    }
    if (this.view && !this.move && !this.cover) {
      const { arrive } = this;
      this.arrive = null;
      arrive?.(true);
    }
  }

  /** The camera a moment further along a move. */
  advance(move, dt) {
    move.t = Math.min(1, (move.t || 0) + dt / move.seconds);
    const { from: a, to: b, bend, before } = move, s = move.ease(move.t), pose = mix(a, b, s);
    along(pose.p, a.p, bend, b.p, s);
    if (!move.tour) return pose;
    // Turn like someone looking round, level and never head over heels, and look down a little from the top.
    const e = facing(a.q), f = facing(b.q), arc = Math.sin(Math.PI * s);
    let pitch = lerp(e.x, f.x, s) - move.dip * arc;
    // A church photographer's lens points up. On a long crossing, open
    // out over the streets, then ease back into the next print's framing.
    if (move.overlook) {
      const t = move.overlook * arc, { top, height } = this.rect;
      pose.focal = blend(pose.focal, Math.min(pose.focal, .5 / Math.tan(usualLens() * radians / 2)), t);
      pose.cy = lerp(pose.cy, (top + height / 2) / this.screen().height, t);
      pitch = lerp(pitch, move.via ? move.via.pitch * radians : -.56, t);
    }
    const yaw = move.via ? move.sweep * s + move.pan * arc : around(e.y, f.y) * s;
    pose.q.setFromEuler(new THREE.Euler(pitch, e.y + yaw, lerp(e.z, f.z, s), 'YXZ'));
    pose.near = Math.max(pose.near, (pose.p.y - this.terrain.height(pose.p.x, pose.p.z) - 8) * .04);
    if (!before) return pose;
    // Another stop was chosen in mid-flight. Bend from the old course into the new one.
    move.age = (move.age || 0) + dt;
    if (move.age >= 1) move.before = null;
    return mix(this.advance(before, dt), pose, smooth(0, 1, move.age));
  }

  /** Where a move will be in a moment, without moving it. */
  ahead(move, dt) {
    const copy = m => m && { ...m, before: copy(m.before) };
    return this.advance(copy(move), dt * (move.rate ?? 1));
  }

  /** Where the sharpest shadows belong: at the photograph or the visitor, and below the camera on a long flight. */
  focus() {
    const { move, last, controls } = this, view = this.view && cameraFor(this.view, this.town.year);
    const rest = view ? { x: view.position[0], z: view.position[1], reach: 500 } : controls.focus();
    if (!move?.tour) return this.lit = rest;
    const { x: tip, y: heading } = facing(last.q), high = last.p.y - this.terrain.height(last.p.x, last.p.z);
    const now = controls.focus({ high, tip, heading, walking: high < 10 }), s = move.t;
    const [a, b, t] = s < .5 && move.lit ? [move.lit, now, smooth(0, .5, s)] : [now, rest, smooth(.5, 1, s)];
    return this.lit = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), reach: lerp(a.reach, b.reach, t) };
  }

  /** Is the camera standing still? */
  get resting() {
    const { move } = this;
    return !move || !!this.cover || move.rate < .02 || !move.t && !move.before;
  }

  /** Bring a flight of the tour to rest in the air, as long as that is `wanted`. Then it carries on. */
  async rest(wanted) {
    while (this.move?.tour && !this.resting && wanted()) {
      this.move.brake = true;
      await new Promise(requestAnimationFrame);
    }
    if (!this.move?.tour) return;
    this.move.brake = false;
    if (wanted()) this.fresh = true; // the new town will stall the next frame
  }

  /** The photograph to pose for, and the seconds until the camera gets there. None are left once it has. */
  get due() {
    const { view, move } = this;
    return view && { scene: view.id, left: move ? (1 - move.t) * move.seconds : 0 };
  }

  /** The photograph whose people are in the street just now, if any, and the photographer out of the way. */
  get cast() {
    const { move, view, operator } = this;
    return move?.t < move?.swap ? move.set : { view, operator };
  }

  /**
   * Set the scene after the town's own update. In the viewfinder are the
   * people of this photograph, without photographers, passing traffic or
   * other pictures' groups. Deciding afresh each frame leaves nobody missing.
   */
  stage(life) {
    const { view, operator } = this.cast;
    life.moving.visible = !view;
    for (const q of life.photographers.children) if (view || q.userData.view.id === operator) q.visible = false;
    if (!view) return;
    for (const q of life.people) q.visible = true;
    for (const q of life.staged.children) q.visible = q.userData.view.id === view.id && !life.site.displaced.has(q.userData.perch);
  }

  paint() {
    const { renderer, scene, camera, view } = this, exposure = renderer.toneMappingExposure;
    // A room needs a longer exposure than the street outside.
    if (view?.inside) renderer.toneMappingExposure = exposure * 2.4;
    try {
      this.darkroom.develop(scene, camera, this.sun, view?.inside);
    } finally {
      renderer.toneMappingExposure = exposure;
    }
  }

  // ---- Places to stand ----------------------------------------------------

  /** Just behind the photographer, or in the air or street outside a view from a roof or room. */
  behind(view, { compact, people }) {
    view = cameraFor(view, this.town.year);
    const c = this.controls, [x, z, lens] = view.position, yaw = -view.bearing * radians, from = offset(view);
    if (view.inside) {
      let step = 0;
      while (step < 60 && !c.free(...from(-step, 0), 3)) step += 2;
      const [a, b] = c.clear(...from(-step - 24, 0));
      return c.stand(a, b, yaw, .08);
    }
    if (view.overlook) {
      const { from: [ahead, right, up], toward } = compact && view.overlook.narrow || view.overlook;
      const [a, b] = from(ahead, right), [p, q] = from(...toward), high = lens + up, across = Math.hypot(a - p, b - q);
      return c.hover({ x: p, z: q, dist: Math.hypot(across, high), pitch: Math.atan2(high, across), yaw: Math.atan2(a - p, b - q) });
    }
    if (people) {
      // Look past the camera at the people posing for it.
      const [a, b] = c.clear(...(compact ? from(-22, 7) : from(-11.5, 5))), mean = i => people.reduce((n, q) => n + q.at[i], 0) / people.length;
      const near = Math.atan2(a - x, b - z), far = Math.atan2(a - mean(0), b - mean(1));
      return c.stand(a, b, near + Math.atan2(Math.sin(far - near), Math.cos(far - near)) * .55, -.06);
    }
    const dist = lens > 6.5 ? 20 : 16, [a, b] = c.clear(x + dist * Math.sin(yaw + 1.17), z + dist * Math.cos(yaw + 1.17));
    c.stand(a, b, Math.atan2(a - x, b - z), -.11);
  }

  /** On open ground a step to one side of the tripod, still facing the picture. */
  beside(view, life) {
    view = cameraFor(view, this.town.year);
    const c = this.controls, [x, z] = view.position, { yaw, look } = aim(view), from = offset(view);
    const things = [...life.fixtures.filter(q => q.x !== undefined), ...life.placed.filter(q => q.long < 34 && !q.way)];
    const open = ([a, b]) => c.free(a, b, 2.4) && c.free((a + x) / 2, (b + z) / 2, 1)
      && things.every(q => Math.hypot(q.x - a, q.z - b) > Math.min(q.half || q.r || 1, 6) + 2);
    const spots = [[2.5, 4.5], [2.5, -4.5], [0, 6], [0, -6], [6, 7], [6, -7], [-3, 8], [-3, -8], [-10, 5], [-10, -5], [-16, 0]].map(q => from(...q));
    const [a, b] = spots.find(open) || c.clear(x, z);
    c.stand(a, b, yaw, clamp(look, -.3, .3));
  }
}

/** A place some feet ahead of the lens and to its right. */
function offset(view) {
  const [x, z] = view.position, yaw = -view.bearing * radians;
  return (ahead, right) => [x - Math.sin(yaw) * ahead + Math.cos(yaw) * right, z - Math.cos(yaw) * ahead - Math.sin(yaw) * right];
}

/** Turn, tilt and roll. */
const facing = q => new THREE.Euler().setFromQuaternion(q, 'YXZ');
/** The shorter way round from one heading to another. */
const around = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** A camera part of the way from one to another. */
function mix(a, b, s) {
  return {
    p: a.p.clone().lerp(b.p, s), q: a.q.clone().slerp(b.q, s),
    focal: blend(a.focal, b.focal, s), near: blend(a.near, b.near, s), cx: lerp(a.cx, b.cx, s), cy: lerp(a.cy, b.cy, s),
  };
}

function along(p, a, bend, b, t) {
  const u = 1 - t;
  return p.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(bend, 2 * u * t).addScaledVector(b, t * t);
}
