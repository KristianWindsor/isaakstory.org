// Camera: a map you can drag, turn, tilt and zoom, which becomes a walk through the streets when you come right down.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './kit.js';
import { SOUTH } from './cemetery-plan.js';

const TOWN = { x0: -2600, x1: 2700, z0: -4600, z1: SOUTH }; // include the road to Zion and a mile of railway north of town
const EYE = 5.6, LOW = 62, HIGH = 5200, TAU = Math.PI * 2, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const turn = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

/** Look down the tracks toward the first photograph. Other surveys open over Main. */
export function startView(year) {
  if (year !== 1893) return { x: 0, z: -25, dist: 605, yaw: -.83, pitch: .335 };
  return innerWidth < innerHeight
    ? { x: 585, z: 383, dist: 838, yaw: .565, pitch: .334 }
    : { x: 499, z: 354, dist: 840, yaw: .651, pitch: .311 };
}

export class Controls extends EventTarget {
  constructor(camera, element, terrain) {
    super(); this.camera = camera; this.el = element; this.terrain = terrain; this.site = null; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.map = false; this.offsetX = this.offsetY = 0;
    this.view = { x: 0, z: 0, dist: 900, yaw: 0.6, pitch: 0.7 }; this.goal = { ...this.view }; this.walking = false; this.look = 0; this.lookGoal = 0;
    this.keys = new Set(); this.touches = new Map(); this.flight = null; this.slide = { x: 0, z: 0 }; this.path = null; this.box = { ...TOWN };
    const on = (t, f, o) => element.addEventListener(t, f, o);
    on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.up(e)); on('pointercancel', (e) => { this.touches.delete(e.pointerId); this.pinch = null; this.grab = null; this.stop(); }); on('lostpointercapture', (e) => this.touches.delete(e.pointerId));
    on('wheel', (e) => { e.preventDefault(); this.wheel(e); }, { passive: false }); on('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (/^arrow|^[wasdqerf+=\-]$/.test(k) && !(e.target.closest && e.target.closest('[data-keys]'))) { e.preventDefault(); this.keys.add(k); this.stop(); } if (k === 'shift') this.keys.add(k); });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { this.keys.clear(); this.touches.clear(); });
  }
  say(name, detail) { this.dispatchEvent(new CustomEvent(name, { detail })); }
  stop() {
    if (this.flight && this.walking) {
      // Interrupting a descent should leave us on open ground at the destination.
      this.flight.done();
    }
    if (this.flight) { this.flight = null; this.goal = { ...this.view }; } this.path = null; this.slide.x = this.slide.z = 0; }
  mapScale() { return innerHeight / this.view.dist; }
  setMap(enabled) {
    this.stop();
    if (this.walking) {
      this.walking = false;
      this.say('mode', { walking: false });
      this.view.dist = 280;
    }
    if (!enabled) this.view.dist = Math.min(this.view.dist, HIGH);
    this.map = enabled;
    this.goal = { ...this.view };
    this.place();
  }
  /** Ground point under a screen position. */
  ground(cx, cy, limit = 9000) {
    if (this.map) {
      const k = this.mapScale();
      return new THREE.Vector3(this.view.x + (cx - innerWidth / 2 - this.offsetX) / k, 0, this.view.z + (cy - innerHeight / 2 - this.offsetY) / k);
    }
    const r = this.el.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2); ray.setFromCamera(ndc, this.camera);
    let h = this.terrain.height(this.view.x, this.view.z);
    for (let i = 0; i < 4; i++) { plane.constant = -h; if (!ray.ray.intersectPlane(plane, hit) || hit.distanceTo(ray.ray.origin) > limit) return null; h = this.terrain.height(hit.x, hit.z); }
    return hit.clone();
  }
  /** The same from the visitor's own place, while a photograph still has the camera. */
  under(cx, cy, limit) { return this.lent && !this.map ? this.lent(() => this.ground(cx, cy, limit)) : this.ground(cx, cy, limit); }
  rayAt(cx, cy) { const r = this.el.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2); ray.setFromCamera(ndc, this.camera); return ray.ray; }

  down(e) {
    this.el.setPointerCapture?.(e.pointerId); this.el.focus?.({ preventScroll: true }); this.stop();
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), button: e.button, turn: e.button === 2 || e.button === 1 || e.shiftKey, moved: 0, type: e.pointerType });
    this.grab = this.walking ? null : this.under(e.clientX, e.clientY); this.last = null; this.pinch = null; this.say('touch');
  }
  move(e) {
    const p = this.touches.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') this.say('hover', { x: e.clientX, y: e.clientY }); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
    if (this.riding) {
      if (this.touches.size === 1) this.riding.drag(dx, dy);
      return;
    }
    if (this.touches.size === 1) {
      if (p.moved < (p.type === 'mouse' ? 4 : 9)) return;
      if (this.walking) { this.goal.yaw += dx * 0.0042; this.lookGoal = clamp(this.lookGoal + dy * 0.0036, -1.1, 1.2); }
      else if (p.turn && !this.map) this.rotate(-dx * 0.0052, dy * 0.0042);
      else this.drag(e.clientX, e.clientY);
      this.say('moved');
    } else if (this.touches.size === 2) this.two();
  }
  drag(cx, cy) {
    if (!this.grab) { this.grab = this.under(cx, cy); return; }
    const now = this.under(cx, cy, 12000); if (!now) return;
    let dx = this.grab.x - now.x, dz = this.grab.z - now.z; const most = this.view.dist * 0.35, l = Math.hypot(dx, dz); if (l > most) { dx *= most / l; dz *= most / l; }
    this.view.x += dx; this.view.z += dz; this.keep(this.view); this.goal.x = this.view.x; this.goal.z = this.view.z; const t = performance.now(), dt = this.last ? Math.max(8, t - this.last) / 1000 : 0.016; this.last = t; this.slide.x = lerp(this.slide.x, dx / dt, 0.35); this.slide.z = lerp(this.slide.z, dz / dt, 0.35); this.place();
  }
  two() {
    const [a, b] = [...this.touches.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), was = this.pinch; this.pinch = { mx, my, d, ang }; if (!was) return;
    if (d < 5 || was.d < 5) return;
    const k = was.d / d;
    if (this.map) {
      this.zoom(k, mx, my, true);
      this.view.x += (was.mx - mx) / this.mapScale();
      this.view.z += (was.my - my) / this.mapScale();
      this.keep(this.view);
      this.goal = { ...this.view };
      return;
    }
    if (this.walking) { this.squeeze = (this.squeeze || 1) * k; if (this.squeeze > 1.16) { this.squeeze = 1; this.rise(); } return; }
    this.zoom(k, mx, my, true); this.goal.yaw = this.view.yaw = this.view.yaw + turn(ang - was.ang); const dy = my - was.my; if (Math.abs(dy) > Math.abs(d - was.d) * 0.6) this.rotate(0, dy * 0.0046); else this.goal.pitch = this.view.pitch; this.say('moved');
  }
  up(e) {
    const p = this.touches.get(e.pointerId); this.touches.delete(e.pointerId); if (!p) return; this.pinch = null; this.squeeze = 1;
    if (this.touches.size === 1) { const [q] = this.touches.values(); this.grab = this.walking ? null : this.under(q.x, q.y); this.last = null; q.moved = 99; return; }
    if (p.moved < (p.type === 'mouse' ? 4 : 9) && performance.now() - p.t < 700 && !p.turn) this.say('tap', { x: e.clientX, y: e.clientY, type: p.type });
    if (!this.last || performance.now() - this.last > 60 || p.turn) this.slide.x = this.slide.z = 0;
  }
  wheel(e) {
    if (this.riding) return;
    this.stop(); const s = e.deltaMode === 1 ? 18 : 1, k = Math.exp(clamp(e.deltaY * s, -140, 140) * (e.ctrlKey ? 0.009 : 0.0021)); if (this.walking) { if (k > 1) this.wound = (this.wound || 0) + Math.log(k); else this.advance = Math.min(60, (this.advance || 0) - Math.log(k) * 70); if (this.wound > 0.32) { this.wound = 0; this.rise(); } return; } this.zoom(k, e.clientX, e.clientY); this.say('moved');
  }
  /** Zoom toward the point under the pointer. */
  zoom(k, cx, cy, now = false) {
    const g = this.goal, was = g.dist; if (!this.map && k < 1 && was <= LOW * 1.02) { if (!now || k < 0.985) this.land(cx, cy); return; }
    g.dist = clamp(g.dist * k, this.map ? 105 : LOW, this.map ? HIGH * Math.max(1, innerHeight / innerWidth) : HIGH); const q = 1 - g.dist / was, p = cx === undefined ? null : this.under(cx, cy, this.view.dist * 5);
    if (p && (k < 1 || this.map)) { g.x += (p.x - g.x) * q; g.z += (p.z - g.z) * q; this.keep(g); } if (!this.map) g.pitch = this.tilt(g.pitch, g.dist, was);
    if (now) { this.view.dist = g.dist; this.view.x = g.x; this.view.z = g.z; }
  }
  /** Coming down flattens the view toward the horizon; going up tips it toward a map. */
  tilt(p, dist, was) { const natural = (d) => lerp(0.2, 0.95, smooth(4.2, 8, Math.log(d))); return clamp(p + (natural(dist) - natural(was)) * 0.9, this.lowest(dist), 1.5); }
  lowest(dist) { return Math.max(0.05, Math.asin(clamp(9 / dist, 0, 0.6))); }
  rotate(yaw, pitch) { this.goal.yaw += yaw; if (this.walking) this.lookGoal = clamp(this.lookGoal - pitch, -1.1, 1.2); else this.goal.pitch = clamp(this.goal.pitch + pitch, this.lowest(this.goal.dist), 1.5); }
  /** Set how far the view may go. The ride shares the box, so change it in place. */
  fence(box = TOWN) { Object.assign(this.box, box); this.keep(this.view); this.keep(this.goal); }
  keep(v) { v.x = clamp(v.x, this.box.x0, this.box.x1); v.z = clamp(v.z, this.box.z0, this.box.z1); }
  free(x, z, r = 1.7) { if (!this.site) return true; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this.site.at(x + a, z + b)) return false; return true; }
  /** Nearest open ground to a point. */
  clear(x, z) { if (this.free(x, z, 3)) return [x, z]; for (let r = 4; r < 160; r += 4) for (let a = 0; a < 16; a++) { const p = x + Math.cos((a / 16) * TAU) * r, q = z + Math.sin((a / 16) * TAU) * r; if (this.free(p, q, 3)) return [p, q]; } return [x, z]; }

  /** Step down into the street. */
  land(cx, cy) { const p = cx === undefined ? null : this.under(cx, cy, 900), [x, z] = this.clear(p ? p.x : this.view.x, p ? p.z : this.view.z); this.walkTo(x, z, this.view.yaw); }
  walkTo(x, z, yaw = this.view.yaw, seconds = 1.5, look = 0) {
    this.stop(); if (this.still) seconds = 0.01;
    [x, z] = this.clear(x, z); const from = this.pose(), to = { p: [x, this.terrain.height(x, z) + EYE, z], yaw, look }; this.flight = { kind: 'pose', from, to, t: 0, seconds, done: () => { this.view.x = this.goal.x = x; this.view.z = this.goal.z = z; this.view.yaw = this.goal.yaw = yaw; this.look = this.lookGoal = look; } };
    if (!this.walking) { this.walking = true; this.say('mode', { walking: true }); } this.advance = 0; this.wound = 0;
  }
  /** Take up a place at once, without a flight. The photographs bring the camera there themselves. */
  stand(x, z, yaw, look = 0) {
    this.stop();
    if (!this.walking) { this.walking = true; this.say('mode', { walking: true }); }
    Object.assign(this.view, { x, z, yaw }); this.goal = { ...this.view }; this.look = this.lookGoal = look; this.advance = this.wound = 0;
  }
  hover(view) {
    this.stop();
    if (this.walking) { this.walking = false; this.say('mode', { walking: false }); }
    this.view = { ...this.view, ...view }; this.keep(this.view); this.goal = { ...this.view };
  }
  /** Leave the street for the air, keeping the same heading. */
  rise(dist = 210) {
    if (!this.walking) return; const v = this.view, dirx = -Math.sin(v.yaw), dirz = -Math.cos(v.yaw), g = { x: v.x + dirx * 60, z: v.z + dirz * 60, dist, yaw: v.yaw, pitch: 0.42 }; this.keep(g); const from = this.pose(); this.walking = false; this.say('mode', { walking: false }); this.view = { ...g }; this.goal = { ...g };
    this.flight = { kind: 'pose', from, to: this.orbit(g), t: 0, seconds: this.still ? 0.01 : 1.1, done: () => {} };
  }
  orbit(v) { const y = this.terrain.height(v.x, v.z) + clamp(v.dist * 0.02, 4, 12), c = Math.cos(v.pitch), x = v.x + Math.sin(v.yaw) * c * v.dist, z = v.z + Math.cos(v.yaw) * c * v.dist; let h = y + Math.sin(v.pitch) * v.dist; const floor = this.terrain.height(x, z) + 6, q = this.site && this.site.at(x, z), over = q ? this.terrain.height(x, z) + (q.top || 26) + 5 : floor; if (h < over) h = over; return { p: [x, h, z], yaw: v.yaw, look: -Math.atan2(h - y, c * v.dist) }; }
  pose() { return { p: this.lent ? [...this.at] : this.camera.position.toArray(), yaw: this.heading ?? this.view.yaw, look: this.tip ?? 0 }; }
  /** Fly to a view; long trips climb on the way so the visitor keeps their bearings. */
  fly(to, seconds) {
    const g = { ...this.goal, ...to }; this.keep(g); if (this.walking) { this.walking = false; this.say('mode', { walking: false }); }
    if (this.map) { this.stop(); this.goal = g; if (this.still) this.view = { ...g }; return; }
    const from = this.pose(), end = this.orbit(g), d = Math.hypot(end.p[0] - from.p[0], end.p[2] - from.p[2]); this.view = { ...g }; this.goal = { ...g }; this.slide.x = this.slide.z = 0; this.path = null;
    this.flight = { kind: 'pose', from, to: end, t: 0, seconds: this.still ? 0.01 : seconds ?? clamp(1.1 + d / 900, 1.3, 3.6), climb: clamp((d - 250) * 0.22, 0, 420), done: () => {} };
  }
  /** Walk along the ground to a point the visitor tapped. */
  stroll(x, z) { this.path = { x, z, stuck: 0 }; }

  update(dt) {
    dt = Math.min(dt, 0.06); const k = this.keys, has = (...a) => a.some((q) => k.has(q)), fast = has('shift') ? 2.6 : 1;
    if (this.flight) {
      const f = this.flight; f.t += dt / f.seconds; const t = clamp(f.t, 0, 1), s = t * t * t * (t * (t * 6 - 15) + 10), p = f.from.p.map((v, i) => lerp(v, f.to.p[i], s)); p[1] += (f.climb || 0) * Math.sin(Math.PI * s);
      this.set(p, f.from.yaw + turn(f.to.yaw - f.from.yaw) * s, lerp(f.from.look, f.to.look, s) - (f.climb ? Math.sin(Math.PI * s) * 0.12 : 0)); if (t >= 1) { this.flight = null; f.done(); this.say('arrived'); } this.say('moved'); return;
    }
    const v = this.view, g = this.goal, ease = 1 - Math.exp(-dt * 11);
    if (this.walking) {
      if (has('-')) { this.rise(); return; }
      let f = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0), side = (has('d') ? 1 : 0) - (has('a') ? 1 : 0); const spin = (has('arrowleft', 'q') ? 1 : 0) - (has('arrowright', 'e') ? 1 : 0); g.yaw += spin * dt * 1.6; if (this.push) { f += this.push.y; side += this.push.x; }
      if (this.advance > 0) { f += 1.6; this.advance -= dt * 34; } if (f || side) this.path = null;
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw); let mx = fx * f - fz * side, mz = fz * f + fx * side, speed = 13 * fast;
      if (this.path) { const px = this.path.x - v.x, pz = this.path.z - v.z, l = Math.hypot(px, pz); if (l < 1.5 || this.path.stuck > 0.6) this.path = null; else { mx = px / l; mz = pz / l; speed = clamp(l * 1.1, 9, 46); } }
      const l = Math.hypot(mx, mz); if (l > 0.01) { mx = (mx / Math.max(1, l)) * speed * dt; mz = (mz / Math.max(1, l)) * speed * dt; const x0 = v.x, z0 = v.z; if (this.free(v.x + mx, v.z)) v.x += mx; if (this.free(v.x, v.z + mz)) v.z += mz; if (this.path && Math.hypot(v.x - x0, v.z - z0) < Math.hypot(mx, mz) * 0.3) this.path.stuck += dt; this.keep(v); g.x = v.x; g.z = v.z; this.say('moved'); }
      v.yaw += (g.yaw - v.yaw) * ease; this.look += (this.lookGoal - this.look) * ease; this.set([v.x, this.terrain.height(v.x, v.z) + EYE, v.z], v.yaw, this.look); return;
    }
    const yaw = this.map ? 0 : v.yaw;
    const f = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0), side = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0), pan = g.dist * 0.75 * dt * fast; g.x += (-Math.sin(yaw) * f + Math.cos(yaw) * side) * pan; g.z += (-Math.cos(yaw) * f - Math.sin(yaw) * side) * pan;
    if (!this.map) { g.yaw += ((has('q') ? 1 : 0) - (has('e') ? 1 : 0)) * dt * 1.3; if (has('r')) this.rotate(0, dt * 0.8); if (has('f')) this.rotate(0, -dt * 0.8); }
    if (has('+', '=')) this.zoom(Math.exp(-dt * 1.6)); if (has('-')) this.zoom(Math.exp(dt * 1.6));
    if (!this.still && !this.touches.size && (this.slide.x || this.slide.z)) { v.x += this.slide.x * dt; v.z += this.slide.z * dt; const q = Math.exp(-dt * 5.5); this.slide.x *= q; this.slide.z *= q; if (Math.hypot(this.slide.x, this.slide.z) < 2) this.slide.x = this.slide.z = 0; this.keep(v); g.x = v.x; g.z = v.z; }
    this.keep(g); if (!isFinite(g.dist)) return; const was = v.x + v.z + v.dist + v.yaw * 100 + v.pitch * 100; v.x += (g.x - v.x) * ease; v.z += (g.z - v.z) * ease; v.dist *= Math.pow(g.dist / v.dist, ease); v.yaw += (g.yaw - v.yaw) * ease; v.pitch += (g.pitch - v.pitch) * ease; if (Math.abs(was - (v.x + v.z + v.dist + v.yaw * 100 + v.pitch * 100)) > 0.02) this.say('moved'); this.place();
  }
  place() { if (this.map) return; const o = this.orbit(this.view); this.set(o.p, o.yaw, o.look); }
  set(p, yaw, look) {
    const c = this.camera; this.at = p; c.position.set(...p); c.rotation.set(look, yaw, 0, 'YXZ'); this.heading = yaw; this.tip = look; this.high = p[1] - this.terrain.height(p[0], p[2]);
    c.near = this.near = clamp(this.high * 0.05, 0.7, 60); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  /** Spot the visitor is looking at, and how wide an area matters there. */
  focus({ high, tip, heading: yaw, walking } = this) { const y = Math.max(high, 5), t = Math.max(0.06, -(tip ?? 0)), d = Math.min(walking ? 190 : 2600, y / Math.tan(t)), p = this.camera.position; return { x: p.x - Math.sin(yaw) * d * (walking ? 0.8 : 0.85), z: p.z - Math.cos(yaw) * d * (walking ? 0.8 : 0.85), reach: walking ? 230 : clamp(Math.hypot(d, y) * 0.62, 190, 2100) }; }
}
export { EYE, LOW, HIGH };
