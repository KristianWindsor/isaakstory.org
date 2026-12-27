// Look through a photographer's lens without leaving the town. The viewfinder
// borrows the visitor's camera, lines it up with a photograph and hands it
// back. It never changes the visitor's own place, which stays in Controls.
import * as THREE from 'three';
import { clamp, inside, lerp } from './kit.js';
import { wallHeight } from './buildings.js';
import { aim, fitPrint, lensOn } from './lens.js';

const radians = Math.PI / 180;
const REACH = 900;  // Feet. Anything farther dissolves.
const TURN = 2;     // Radians. Spinning farther than this loses the visitor.
const glide = t => t * t * t * (t * (t * 6 - 15) + 10);
const settle = t => 1 - (1 - t) ** 3;
const blend = (a, b, t) => a * (b / a) ** t;

/** The visitor's usual lens, as a vertical field of view. */
export const usualLens = () => innerWidth < innerHeight ? 58 : 45;

export class Viewfinder {
  /**
   * `still` covers the town with its last frame during a dissolve. `area` is
   * the room for a photograph on the screen and `plate` the photograph itself.
   * `overlay` paints that photograph into the last frame. `returned` runs when
   * the visitor has the camera back.
   */
  constructor({ renderer, scene, camera, controls, terrain, sun, atlas, still, area, plate, overlay, returned }) {
    Object.assign(this, { renderer, scene, camera, controls, terrain, sun, atlas, still, area, plate, overlay, returned });
    this.view = null;     // the photograph in the viewfinder
    this.move = null;     // the camera on its way to it, or back
    this.operator = null; // the photographer who has stepped out of the way
    this.cover = 0;       // how much of the last frame still shows
    this.pace = 0;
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
    const { from } = this, to = this.pose(view), path = this.hidden ? null : this.route(from, to, view);
    this.view = view;
    this.operator = view.id;
    this.atlas.style.visibility = 'hidden';
    // From farther away, dissolve to a step behind the lens and settle into it.
    const back = new THREE.Vector3(0, 0, 4).applyQuaternion(to.q).add(to.p);
    const step = !path && !view.inside && !view.elevated && this.route({ ...to, p: back }, to, view);
    this.move = path ? { from, ...path, ease: glide } : step ? { from: { ...to, p: back }, ...step, seconds: .75, ease: settle } : null;
    if (this.move) this.apply(this.move.from);
    else this.apply(to);
    this.reveal(path ? .24 : this.controls.still ? .2 : .45);
    return new Promise(resolve => { this.arrive = resolve; });
  }

  /** Hand the camera back to the visitor, wherever Controls now stands. */
  leave() {
    this.interrupt();
    this.framed = null;
    if (!this.renderer) return;
    if (!this.held) {
      if (!this.view) return;
      this.hold();
    }
    const c = this.controls, { view } = this;
    this.view = this.move = null;
    this.atlas.style.visibility = '';
    if (!c.map) {
      c.update(0); // sets the camera to the visitor's own place
      const to = this.own(), path = this.hidden || !view ? null : this.route(this.from, to, view);
      if (path) {
        this.move = { from: this.from, ...path, ease: glide };
        this.apply(this.from);
      }
    }
    this.reveal(this.move ? .24 : this.controls.still ? .2 : .45);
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
  route(a, b, view) {
    const far = a.p.distanceTo(b.p), turn = a.q.angleTo(b.q);
    if (this.controls.still || far > REACH || turn > TURN) return null;
    const [low, high] = a.p.y < b.p.y ? [a.p, b.p] : [b.p, a.p];
    for (const [along, up] of [[.5, .5], [.35, .75], [.15, .9], [.02, .96]]) {
      const bend = new THREE.Vector3(lerp(low.x, high.x, along), lerp(low.y, high.y, up), lerp(low.z, high.z, along));
      if (this.open(a.p, bend, b.p, view)) return { bend, seconds: clamp(.65 + far * .011 + turn * .3, .7, 1.9) };
      if (high.y - low.y < 8) return null;
    }
    return null;
  }

  open(a, bend, b, view) {
    const { site, terrain } = this.controls, { survey } = this.town, p = new THREE.Vector3();
    const lens = terrain.height(...view.position) + view.position[2];
    const n = Math.ceil((a.distanceTo(bend) + bend.distanceTo(b)) / 1.5) || 1;
    for (let i = 0; i <= n; i++) {
      along(p, a, bend, b, i / n);
      if (p.y < terrain.height(p.x, p.z) + 1) return false;
      const wall = site.at(p.x, p.z, true);
      if (!wall) continue;
      const building = survey.buildings[wall.index], up = p.y - building.spot.y;
      if (wall.part.porch) {
        if (up > 7.5 && up < 14) return false; // the canopy itself
      } else if (building.id === view.stand_on && !view.inside) {
        // Keep above the roof under the tripod, and out of a cupola beside it.
        if (p.y < lens - 2.5) return false;
        const { top, poly } = building.tower || {};
        if (poly && up < top + 3 && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([x, z]) => inside(poly, p.x + x, p.z + z))) return false;
      } else if (up < Math.max(building.spot.top, wallHeight(building, wall.part) + 6) + 3) return false;
    }
    return true;
  }

  // ---- Dissolving ---------------------------------------------------------

  /** Keep the present frame on the screen, photograph included, while the town changes behind it. */
  hold() {
    if (!this.renderer) return;
    const { still, renderer, controls } = this, { width, height } = renderer.domElement;
    this.from = this.last || this.own();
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
    this.held = true;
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
      move.t = Math.min(1, (move.t || 0) + dt / move.seconds);
      const s = move.ease(move.t), a = move.from, b = this.view ? this.pose(this.view) : this.own();
      this.apply({
        p: along(new THREE.Vector3(), a.p, move.bend, b.p, s), q: a.q.clone().slerp(b.q, s),
        focal: blend(a.focal, b.focal, s), near: blend(a.near, b.near, s), cx: lerp(a.cx, b.cx, s), cy: lerp(a.cy, b.cy, s),
      });
      if (move.t === 1) {
        if (this.view) this.move = null;
        else {
          // The photographer comes back once the camera is out of the way.
          this.hold();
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

  /**
   * Set the scene after the town's own update. In the viewfinder are the
   * people of this photograph, without photographers, passing traffic or
   * other pictures' groups. Deciding afresh each frame leaves nobody missing.
   */
  stage(life) {
    const { view } = this;
    life.moving.visible = !view;
    for (const q of life.photographers.children) if (view || q.userData.view.id === this.operator) q.visible = false;
    if (!view) return;
    for (const q of life.people) q.visible = true;
    for (const q of life.staged.children) q.visible = q.userData.view.id === view.id && !life.site.displaced.has(q.userData.perch);
  }

  paint() {
    const { renderer, scene, camera, view } = this, exposure = renderer.toneMappingExposure;
    // A room needs a longer exposure than the street outside.
    if (view?.inside) renderer.toneMappingExposure = exposure * 2.25;
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.toneMappingExposure = exposure;
    }
  }

  // ---- Places to stand ----------------------------------------------------

  /** Just behind the photographer, or in the air or street outside a view from a roof or room. */
  behind(view, { compact, people }) {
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
    const c = this.controls, [x, z] = view.position, { yaw, look } = aim(view), from = offset(view);
    const things = [...life.fixtures.filter(q => q.x !== undefined), ...life.placed.filter(q => q.long < 34)];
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

function along(p, a, bend, b, t) {
  const u = 1 - t;
  return p.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(bend, 2 * u * t).addScaledVector(b, t * t);
}
