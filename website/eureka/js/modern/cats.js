// How twelve cats spend a summer afternoon round the porch. Each follows its own small script (`live`) and picks places
// so that one usually lies in the woman's lap, a few sit on the railing and the rest are on the porch, the sidewalk and the lawn.
// Feet are planted where they land and the legs bend to match, so nobody skates.
import * as THREE from 'three';
import { clamp, lerp } from '../kit.js';
import { KEYS, POSES, STAND, posed } from './cat.js';

const TAU = Math.PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU), CELL = .5, FEET = ['fl', 'fr', 'hl', 'hr'], M = new THREE.Matrix4(), I = new THREE.Matrix4(), P = new THREE.Vector3();
/** How many cats belong in each kind of place. */
export const WANT = { lap: 1, rail: 3, porch: 3, walk: 3, lawn: 2 };
/** What cats do in each kind of place: [pose, chance, least seconds, most seconds]. */
const HABITS = {
  lap: [['loaf', 3, 14, 30], ['curl', 4, 30, 60], ['doze', 3, 20, 40], ['rest', 2, 10, 20]],
  rail: [['sit', 5, 6, 16], ['loaf', 3, 10, 22], ['wash', 2, 5, 9], ['doze', 1, 10, 20], ['stand', 1, 2, 4]],
  porch: [['sit', 3, 5, 12], ['loaf', 3, 9, 20], ['curl', 2, 18, 34], ['wash', 2, 5, 10], ['lick', 2, 5, 9], ['side', 2, 10, 20], ['scratch', 1, 2, 3.4]],
  walk: [['sit', 4, 4, 11], ['side', 3, 9, 20], ['wash', 3, 5, 10], ['lick', 2, 5, 9], ['loaf', 2, 8, 16], ['stand', 1, 1.5, 3.5], ['scratch', 1, 2, 3.4], ['sniff', 1, 1.5, 3]],
  lawn: [['sit', 3, 4, 10], ['crouch', 3, 4, 8], ['rest', 3, 8, 16], ['side', 2, 8, 18], ['sniff', 2, 2, 4], ['wash', 1, 5, 9]],
};
const LYING = new Set(['loaf', 'curl', 'doze', 'rest', 'side']), ASLEEP = new Set(['curl', 'doze']);

export class Cats {
  /** `porch` is the layout in plan feet with its floor `y`, `h` the height of the ground and `solid` whether something stands at a point of the ground. */
  constructor({ porch, h, solid, count = 12, rnd = Math.random, figures = null, sizes = [] }) {
    Object.assign(this, { porch, h, solid, rnd, figures, t: 0, play: 14, eye: null, ride: null, box: { x0: -345, x1: -279, z0: 304, z1: 359 } });
    const { posts, front, x1, rail, y } = porch, z = front - .3, e = x1 - .3;
    // The center upright divides the front sill. Cats can walk along the
    // side sill, but must hop down to change front bays.
    this.perches = [
      ...[posts[1] + 1.3, posts[2] - 1.25].map(x => ({ x, z, run: 0, yaw: 0, inner: [x, z - 1.35], outer: [x, z + 2.3] })),
      ...[front - 5.35, front - 2.25].map(z => ({ x: e, z, run: 1, yaw: Math.PI / 2, inner: [e - 1.35, z], outer: [e + 2.3, z] })),
    ].map(p => ({ ...p, y: y + rail }));
    this.map(); this.list = Array.from({ length: count }, (_, i) => this.cat(i, sizes[i] || 1));
    const kinds = Object.entries(WANT).flatMap(([k, n]) => Array(n).fill(k));
    this.list.forEach((c, i) => { const kind = kinds[i % kinds.length]; this.settle(c, kind); c.brain = this.live(c, kind); c.brain.next(); });
  }
  range(a, b) { return a + (b - a) * this.rnd(); }
  pick(list) { return list[Math.floor(this.rnd() * list.length)]; }
  draw(list, weight) { let n = this.rnd() * list.reduce((s, q) => s + weight(q), 0); for (const q of list) if ((n -= weight(q)) < 0) return q; return list[0]; }

  // ---- the place
  onPorch(x, z, by = 0) { const q = this.porch; return x > q.x0 - by && x < q.x1 + .12 + by && z > q.back - by && z < q.front + .12 + by; }
  floor(x, z) { const q = this.porch; if (this.onPorch(x, z)) return q.y; if (x > q.steps[0] && x < q.steps[1] && z >= q.front && z < q.front + q.tread + .1) return q.step; return this.h(x, z); }
  /** Whether a cat's middle can be at a point. */
  open(x, z) {
    const { box: b, porch: q } = this, way = x > q.steps[0] + .3 && x < q.steps[1] - .3; if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
    if (this.onPorch(x, z, .3)) return (way && z > q.front - 1 || x > q.x0 + .4 && x < q.x1 - .75 && z > q.back + .4 && z < q.front - .8) && !(Math.abs(x - q.chair[0]) < 1.35 && z > q.chair[1] - 2.2 && z < q.chair[1] + 2.25) && Math.hypot(x - q.table[0], z - q.table[1]) > .85;
    return !q.pots.some(([u, v, k]) => Math.hypot(x - u, z - v) < .62 * k) && !this.solid(x, z);
  }
  map() {
    const { x0, x1, z0, z1 } = this.box; this.nx = Math.round((x1 - x0) / CELL) + 1; this.nz = Math.round((z1 - z0) / CELL) + 1; this.grid = new Uint8Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.grid[j * this.nx + i] = this.open(x0 + i * CELL, z0 + j * CELL) ? 1 : 0;
  }
  clear(a, b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / .22); for (let i = 1; i < n; i++) if (!this.open(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n))) return false; return true; }
  /** The way from one point to another, round walls and cats that are sitting still. */
  path(c, from, to) {
    const { x0, z0 } = this.box, { nx, nz, grid } = this, still = this.list.filter((o) => o !== c && o.speed < .1 && !o.on), cell = ([x, z]) => { let best = -1, d = 9; const i0 = Math.round((x - x0) / CELL), j0 = Math.round((z - z0) / CELL); for (let j = j0 - 2; j <= j0 + 2; j++) for (let i = i0 - 2; i <= i0 + 2; i++) { if (i < 0 || j < 0 || i >= nx || j >= nz || !grid[j * nx + i]) continue; const q = Math.hypot(x0 + i * CELL - x, z0 + j * CELL - z); if (q < d) { d = q; best = j * nx + i; } } return best; };
    const a = cell(from), b = cell(to); if (a < 0 || b < 0) return null;
    const cost = new Map([[a, 0]]), back = new Map(), heap = [[0, a]], bx = b % nx, bz = Math.floor(b / nx), up = (q) => { let i = heap.push(q) - 1; while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const p = (i - 1) >> 1; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const down = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= heap[i][0]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return top; };
    while (heap.length) {
      const [, q] = down(); if (q === b) break; const i = q % nx, j = Math.floor(q / nx), g = cost.get(q);
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const s = i + u, t = j + v, n = t * nx + s; if (s < 0 || t < 0 || s >= nx || t >= nz || !grid[n] || (u && v && !(grid[j * nx + s] && grid[t * nx + i]))) continue;
        const x = x0 + s * CELL, z = z0 + t * CELL, near = n !== b && still.some((o) => Math.hypot(o.x - x, o.z - z) < .75) ? 5 : 0, w = g + Math.hypot(u, v) + near; if (w < (cost.get(n) ?? 1e9)) { cost.set(n, w); back.set(n, q); up([w + Math.hypot(s - bx, t - bz), n]); }
      }
    }
    if (a !== b && !back.has(b)) return null;
    const way = [to]; for (let q = back.get(b); q !== undefined && q !== a; q = back.get(q)) way.unshift([x0 + (q % nx) * CELL, z0 + Math.floor(q / nx) * CELL]);
    // straighten it where the view is open and no cat is in the way
    const out = [from], free = (p, q) => this.clear(p, q) && still.every((o) => { const u = q[0] - p[0], v = q[1] - p[1], k = clamp(((o.x - p[0]) * u + (o.z - p[1]) * v) / (u * u + v * v || 1), 0, 1); return Math.hypot(p[0] + u * k - o.x, p[1] + v * k - o.z) > .7 || k > .97; });
    for (let i = 0; i < way.length;) { let k = way.length - 1; while (k > i && !free(out.at(-1), way[k])) k--; out.push(way[k]); i = k + 1; }
    return out;
  }
  /** A free spot of a kind, not on top of another cat. */
  spot(c, kind) {
    const q = this.porch, inside = { porch: () => [this.range(q.x0 + .8, q.x1 - 1), this.range(q.back + .8, q.front - 1.1)], walk: () => [q.steps[1] + (this.rnd() + this.rnd() + this.rnd() - 1.35) * 17, this.range(q.front + 2.4, 357.8)], lawn: () => [this.range(q.x1 + 2, -285), this.range(328, 354)] }[kind];
    for (let i = 0; i < 40; i++) { const [x, z] = inside(); if (this.open(x, z) && this.list.every((o) => o === c || this.apart(o, x, z) > (this.rnd() < .15 ? 1 : 1.7))) return [x, z]; }
    return null;
  }
  apart(o, x, z) { return Math.min(Math.hypot(o.x - x, o.z - z), o.to ? Math.hypot(o.to[0] - x, o.to[1] - z) : 1e9); }

  // ---- one cat
  cat(i, size) { return { i, size, kind: '', on: null, x: 0, y: 0, z: 0, yaw: 0, tilt: 0, speed: 0, turn: 0, phase: this.rnd(), goal: 'sit', p: { ...STAND }, feet: FEET.map(() => ({ x: 0, y: 0, z: 0, up: false, from: [0, 0, 0], pitch: 0 })), look: { yaw: 0, pitch: 0, to: null, wait: 0 }, ear: [0, 0], earWait: this.range(1, 6), blink: this.range(1, 5), t: this.rnd() * 50, shy: i % 4 === 2, bold: i % 3 === 0, world: new THREE.Matrix4(), wiggle: 0, brain: null, busy: false, to: null }; }
  /** Put a cat somewhere at once, at rest. */
  settle(c, kind) {
    c.kind = kind; c.goal = this.draw(HABITS[kind], (q) => q[1])[0]; c.yaw = this.rnd() * TAU;
    if (kind === 'lap') { c.on = 'lap'; c.yaw = Math.PI / 2; c.goal = 'loaf'; } else if (kind === 'rail') { const q = this.pick(this.perches.filter((p) => !this.list?.some((o) => o.perch === p) && !this.taken?.has(p))); (this.taken ??= new Set()).add(q); c.perch = q; c.on = 'rail'; Object.assign(c, { x: q.x, z: q.z, y: q.y, yaw: q.yaw + (this.rnd() < .5 ? Math.PI : 0) }); c.goal = 'sit'; }
    else { const all = this.list; this.list = this.placed ??= []; const [x, z] = this.spot(c, kind) || [this.porch.steps[0] + 2, this.porch.front + 3]; this.list = all; Object.assign(c, { x, z, y: this.floor(x, z) }); this.placed.push(c); }
    Object.assign(c.p, POSES[c.goal]); this.frame(c); this.plant(c);
  }
  frame(c, lap) { if (c.on === 'lap') return c.world.copy(lap || I.identity()).multiply(M.makeRotationY(c.yaw).scale(P.setScalar(c.size))); return c.world.makeRotationY(c.yaw).multiply(M.makeRotationZ(c.tilt)).scale(P.setScalar(c.size)).setPosition(c.x, c.y, c.z); }
  under(c, x, z) { return c.on ? c.y : this.floor(x, z); }
  plant(c) { FEET.forEach((f, i) => { P.set(c.p[f + 'x'], c.p[f + 'y'], c.p[f + 'z'] * this.narrow(c)).applyMatrix4(c.world); Object.assign(c.feet[i], { x: P.x, y: P.y, z: P.z, up: false }); }); }
  narrow(c) { return c.on === 'rail' && c.goal !== 'side' ? .62 : 1; }

  // ---- what they do. Each step waits for the next frame and gets its length back.
  *rest(c, goal, seconds) { c.goal = goal; for (let t = 0; t < seconds;) t += yield; }
  *face(c, yaw, rate = 2.6) { for (let t = 0; t < 2.5 && Math.abs(wrap(yaw - c.yaw)) > .06;) { const dt = yield; t += dt; c.goal = 'stand'; c.turn = clamp(wrap(yaw - c.yaw) * 5, -rate, rate); c.yaw += c.turn * dt; } c.turn = 0; }
  /** Walk or run to a point. Gives up, and says so, if there is no way. */
  *go(c, to, speed = 2.1, near = .12) {
    let path = this.path(c, [c.x, c.z], to), i = 1, held = 0, tried = 0, best = 1e9, stuck = 0; if (!path) return false; c.to = to; c.goal = 'stand';
    while (i < path.length) {
      const dt = yield, [tx, tz] = path[i], last = i === path.length - 1, dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < (last ? near : .4)) { i++; best = 1e9; stuck = 0; continue; }
      const off = wrap(Math.atan2(-dz, dx) - c.yaw); let v = speed * clamp(Math.cos(off) * 1.1, .1, 1); if (last && speed < 9) v = Math.min(v, .35 + d * 2.2);
      // let another cat pass, for a moment
      const ahead = this.list.find((o) => { if (o === c || o.on || c.chasing === o) return false; const u = o.x - c.x, w = o.z - c.z, l = Math.hypot(u, w); return l < 1.15 && (u * dx + w * dz) / (l * d || 1) > .5 && (o.speed < .1 || o.i < c.i); });
      if (ahead && held < 1.1 && speed < 6) { held += dt; v = 0; if (held >= 1.1 && ahead.speed < .1 && tried++ < 2) { const again = this.path(c, [c.x, c.z], to); if (again) { path = again; i = 1; } } } else if (!ahead) held = Math.max(0, held - dt * .3);
      c.speed += clamp(v - c.speed, -16 * dt, (speed > 6 ? 26 : 7) * dt); c.turn = clamp(off * 6, -1, 1) * (speed > 6 ? 6.5 : 3.6) * Math.min(1, .4 + Math.abs(off)); if (Math.abs(off) < .02) c.turn = 0; c.yaw += clamp(c.turn * dt, -Math.abs(off), Math.abs(off));
      // On a tight turn beside the chair, steering toward the next waypoint
      // can cut through the table. Only take that shortcut if it is clear.
      const s = Math.min(c.speed * dt, d), x = c.x + Math.cos(c.yaw) * s, z = c.z - Math.sin(c.yaw) * s;
      if (this.open(x, z)) { c.x = x; c.z = z; }
      else if (this.open(c.x + dx / d * s, c.z + dz / d * s)) { c.x += dx / d * s; c.z += dz / d * s; }
      else { c.speed = c.turn = 0; c.to = null; return false; }
      // two side by side make room for each other
      for (const o of this.list) { if (o === c || o.on || o.air || o === c.chasing) continue; const u = c.x - o.x, w = c.z - o.z, l = Math.hypot(u, w); if (l > 1.05 || l < .01) continue; const k = (2.4 + c.speed * .9) * (1.05 - l) * dt / l, X = c.x + u * k, Z = c.z + w * k; if (this.open(X, Z)) { c.x = X; c.z = Z; } }
      if (d < best - .02) { best = d; stuck = 0; } else if (!ahead && (stuck += dt) > 2.5) { c.speed = c.turn = 0; c.to = null; return false; }
    }
    while (c.speed > .05) { const dt = yield; c.speed = Math.max(0, c.speed - 18 * dt); }
    c.speed = c.turn = 0; c.to = null; return true;
  }
  /** Gather, leap and land. `to` can move, like a lap. */
  *leap(c, to, on, land) {
    const a = to(); yield* this.face(c, Math.atan2(-(a[2] - c.z), a[0] - c.x), 4); c.look.to = a.slice(); c.look.wait = 1; c.wiggle = .5; yield* this.rest(c, 'crouch', this.range(.45, .8)); c.wiggle = 0;
    const from = [c.x, c.y, c.z], far = Math.hypot(a[0] - c.x, a[2] - c.z), rise = a[1] - c.y, time = .3 + .05 * far + .05 * Math.abs(rise), top = Math.max(0, rise) + .32; c.air = true; c.goal = 'leap'; c.speed = 0;
    for (let t = 0; t < 1;) { t = Math.min(1, t + (yield) / time); const b = to(), k = b[1] - from[1], v = 2 * top + 2 * Math.sqrt(Math.max(0, top * (top - k))); c.x = lerp(from[0], b[0], t); c.z = lerp(from[2], b[2], t); c.y = from[1] + v * t - (v - k) * t * t; c.tilt = clamp(Math.atan2(v - 2 * (v - k) * t, far + .8) * .55, -.6, .7); if (t > .6) c.goal = 'land'; }
    c.air = false; c.on = on; c.tilt = 0; land?.(); yield* this.rest(c, 'crouch', .28);
  }
  /** Leave a perch or the lap for the floor or the sidewalk. On her `knees` a cat has stood up to go. */
  *down(c, outside) {
    if (c.on === 'rail') { const q = c.perch, ways = (outside ? [q.outer, q.inner] : [q.inner, q.outer]).filter((p) => this.open(...p)), [x, z] = ways.find((p) => this.list.every((o) => o === c || this.apart(o, ...p) > 1.1)) || ways[0]; yield* this.leap(c, () => [x, this.floor(x, z), z], null); c.perch = null; }
    else if (c.on === 'lap') {
      const [x, , z] = this.lapAt(), [u, v] = [[x - 2.2, z + .9], [x + 2.2, z + .9]].map((p) => [p, Math.min(...this.list.map((o) => (o === c ? 9 : this.apart(o, ...p))))]).sort((a, b) => b[1] - a[1])[0][0]; c.on = 'knees'; [c.x, c.y, c.z] = this.lapAt(); c.yaw = wrap(c.yaw + this.lapYaw); this.frame(c); this.plant(c);
      yield* this.leap(c, () => [u, this.floor(u, v), v], null);
    }
  }
  /** Go to a kind of place. */
  *visit(c, kind) {
    const same = kind === 'rail' && c.on === 'rail'; c.kind = kind;
    if (same && c.perch.run) { // stroll along the side sill if the way is free
      const from = c.perch, ways = this.perches.filter((q) => q !== from && q.run === from.run && !this.list.some((o) => o !== c && o.perch && o.perch.run === q.run && Math.min(q.x, from.x) - .3 <= o.perch.x && o.perch.x <= Math.max(q.x, from.x) + .3 && Math.min(q.z, from.z) - .3 <= o.perch.z && o.perch.z <= Math.max(q.z, from.z) + .3)); if (!ways.length) return false;
      const q = c.perch = this.pick(ways); yield* this.face(c, Math.atan2(-(q.z - c.z), q.x - c.x)); for (; ;) { const dt = yield, d = Math.hypot(q.x - c.x, q.z - c.z); if (d < .05) break; c.goal = 'stand'; c.speed += clamp(Math.min(1.25, .2 + d * 2) - c.speed, -9 * dt, 4 * dt); const s = Math.min(d, c.speed * dt); c.x += (q.x - c.x) / d * s; c.z += (q.z - c.z) / d * s; } c.speed = 0; return true;
    }
    if (c.on) yield* this.down(c, kind === 'walk' || kind === 'lawn' || kind === 'friend');
    if (kind === 'lap') { const q = this.porch.chair, at = [q[0] + this.range(-.2, .2), q[1] + 2.75]; if (!(yield* this.go(c, at)) || this.list.some((o) => o !== c && (o.on === 'lap' || o.on === 'knees' || o.kind === 'lap' && o.air))) return false; yield* this.leap(c, () => this.lapAt(), 'lap', () => { c.yaw = wrap(c.yaw - this.lapYaw); }); yield* this.face(c, Math.PI / 2, 2.4); return true; }
    if (kind === 'rail') { const q = this.pick(this.perches.filter((p) => !this.list.some((o) => o.perch === p))); if (!q) return false; c.perch = q; if (!(yield* this.go(c, q.inner))) { c.perch = null; return false; } yield* this.leap(c, () => [q.x, q.y, q.z], 'rail'); yield* this.face(c, q.yaw + (Math.abs(wrap(q.yaw - c.yaw)) > Math.PI / 2 ? Math.PI : 0), 2); return true; }
    if (kind === 'friend') { const e = this.eye; for (let i = 0; e && i < 12; i++) { const a = this.rnd() * TAU, r = this.range(2.6, 4.2), x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r; if (this.open(x, z) && this.list.every((o) => o === c || this.apart(o, x, z) > 1.2)) return yield* this.go(c, [x, z], 2.8); } return false; }
    if (kind === 'porch' && this.rnd() < .3) { const b = this.pick(this.porch.bowls), at = [b[0] - .55, b[1] + .62]; if (this.list.every((o) => o === c || this.apart(o, ...at) > 1) && (yield* this.go(c, at))) { yield* this.face(c, Math.atan2(-(b[1] - c.z), b[0] - c.x)); yield* this.rest(c, 'sniff', this.range(5, 9)); return true; } }
    const at = this.spot(c, kind); if (!at) return false;
    // most of the time they walk, stop to look, and walk on
    const pause = this.rnd() < .4, way = pause && Math.hypot(at[0] - c.x, at[1] - c.z) > 9 && [lerp(c.x, at[0], .5), lerp(c.z, at[1], .5)]; if (way && this.open(...way) && (yield* this.go(c, way))) yield* this.rest(c, this.rnd() < .5 ? 'sniff' : 'stand', this.range(1, 2.4));
    return yield* this.go(c, at, this.rnd() < .22 ? 4.6 : this.range(1.8, 2.6));
  }
  *stay(c, kind) {
    const until = { lap: this.range(45, 100), rail: this.range(22, 60), porch: this.range(16, 50), walk: this.range(10, 34), lawn: this.range(10, 30), friend: this.range(7, 16) }[kind]; let t = 0, lying = LYING.has(c.goal);
    while (t < until) {
      if (kind === 'friend') { const e = this.eye; if (e) yield* this.face(c, Math.atan2(-(e.z - c.z), e.x - c.x)); yield* this.rest(c, 'sit', 4); t += 4; continue; }
      if (kind !== 'lap' && kind !== 'rail' && !lying && this.rnd() < .4) yield* this.face(c, c.yaw + this.range(-1.6, 1.6));
      const [goal, , a, b] = this.draw(HABITS[kind], (q) => q[1] * (q[0] === c.goal ? .3 : 1)), s = this.range(a, b); if (lying && !LYING.has(goal) && kind !== 'lap' && this.rnd() < .5) yield* this.rest(c, 'stretch', 1.8);
      yield* this.rest(c, goal, s); t += s; lying = LYING.has(goal);
    }
    if (lying && c.on !== 'lap') yield* this.rest(c, 'stretch', this.range(1.5, 2.2));
  }
  *live(c, kind) {
    c.busy = false; if (kind) yield* this.stay(c, kind);
    for (; ;) { const next = this.choose(c); if (yield* this.visit(c, next)) yield* this.stay(c, next); else { c.kind = c.on || (this.onPorch(c.x, c.z) ? 'porch' : 'walk'); yield* this.rest(c, 'sit', this.range(1.5, 4)); } }
  }
  /** Where to go next: mostly where cats are missing. */
  choose(c) {
    const count = {}; for (const o of this.list) if (o !== c) count[o.kind] = (count[o.kind] || 0) + 1;
    if (c.bold && this.eye && this.rnd() < .45 && !count.friend) return 'friend';
    return this.draw(Object.keys(WANT), (k) => { const short = WANT[k] - (count[k] || 0); if (k === 'lap') return short > 0 && c.on !== 'lap' ? 9 : 0; if (k === 'rail' && short < 0) return 0; return (short > 0 ? 3 * short : .25) * (k === c.kind ? .5 : 1); });
  }
  /** Give a cat on the ground another script, and let go of what the old one held. */
  interrupt(c, brain) { if (c.chasing) c.chasing.busy = false; Object.assign(c, { perch: null, to: null, chasing: null, busy: false, wiggle: 0, speed: 0, turn: 0, brain }); brain.next(); }
  /** One stalks another, which bolts when it comes too close. Then both pretend that nothing happened. */
  *hunt(c, prey) {
    c.busy = true; c.chasing = prey; yield* this.face(c, Math.atan2(-(prey.z - c.z), prey.x - c.x), 1.6); c.wiggle = 1; c.look.to = [prey.x, prey.y + .6, prey.z]; c.look.wait = 3; yield* this.rest(c, 'crouch', this.range(1.8, 3)); c.wiggle = 0;
    if (prey.on || prey.air) { prey.busy = false; c.chasing = null; yield* this.rest(c, 'sit', this.range(2, 5)); yield* this.live(c); return; } // it got away in the meantime
    this.interrupt(prey, this.bolt(prey, c));
    for (let i = 0; i < 5; i++) { const d = Math.hypot(prey.x - c.x, prey.z - c.z) || 1; if (d < 1.4 && prey.speed < 1) break; const k = Math.max(0, 1 - 1.3 / d), at = [lerp(c.x, prey.x, k), lerp(c.z, prey.z, k)], go = this.go(c, this.open(...at) ? at : [prey.x, prey.z], 11); let r = go.next(); for (let t = 0; !r.done && t < .45;) { const dt = yield; t += dt; r = go.next(dt); } }
    while (c.speed > .1) { const dt = yield; c.speed = Math.max(0, c.speed - 20 * dt); } c.speed = c.turn = 0; c.to = c.chasing = null; c.kind = this.onPorch(c.x, c.z) ? 'porch' : 'walk'; yield* this.rest(c, 'stand', 1); yield* this.rest(c, 'wash', this.range(5, 9)); yield* this.live(c);
  }
  *bolt(c, from) {
    c.busy = true; const far = [0, 1, 2, 3, 4, 5].map(() => this.spot(c, this.pick(['walk', 'lawn', 'porch']))).filter(Boolean).sort((a, b) => Math.hypot(b[0] - from.x, b[1] - from.z) - Math.hypot(a[0] - from.x, a[1] - from.z))[0];
    if (far) yield* this.go(c, far, 12); c.kind = this.onPorch(c.x, c.z) ? 'porch' : 'walk'; c.look.to = [from.x, (from.y || c.y) + .6, from.z]; c.look.wait = 3; yield* this.rest(c, 'crouch', 1.5); yield* this.rest(c, 'sit', this.range(3, 7)); yield* this.live(c);
  }
  /** Get out of the way of a car, up on the porch if there is room. */
  *flee(c) { c.busy = true; const at = this.spot(c, 'porch') || this.spot(c, 'lawn'); if (at) yield* this.go(c, at, 12); c.kind = 'porch'; do { yield* this.rest(c, 'crouch', 1.5); } while (this.ride && Math.hypot(this.ride.x - c.x, this.ride.z - c.z) < 30); yield* this.live(c); }

  lapAt() { return P.setFromMatrixPosition(this.lap || I.identity()).toArray(); }

  /** `lap` is where the woman's lap is now, `eye` a visitor on foot nearby and `ride` the car someone drives. */
  update(dt, { lap = null, eye = null, ride = null } = {}) {
    this.lap = lap; this.lapYaw = lap ? Math.atan2(-lap.elements[2], lap.elements[0]) : 0; this.eye = eye; this.ride = ride; this.t += dt; if (lap) for (const c of this.list) if (c.on === 'lap') [c.x, c.y, c.z] = this.lapAt();
    if ((this.play -= dt) < 0) { this.play = this.range(24, 48); const idle = this.list.filter((c) => !c.on && !c.air && !c.busy && !c.to && !ASLEEP.has(c.goal) && c.speed < .1), pairs = idle.flatMap((a) => idle.filter((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 14 && Math.hypot(a.x - b.x, a.z - b.z) > 3 && this.onPorch(a.x, a.z) === this.onPorch(b.x, b.z)).map((b) => [a, b])); if (pairs.length) { const [a, b] = this.pick(pairs); this.interrupt(a, this.hunt(a, b)); b.busy = true; } }
    for (const c of this.list) {
      if (!c.on && !c.air && !c.scared) {
        const near = ride && Math.hypot(ride.x - c.x, ride.z - c.z) < 19 && !this.onPorch(c.x, c.z), shy = c.shy && eye && !c.busy && Math.hypot(eye.x - c.x, eye.z - c.z) < 5; if (near || shy) { c.scared = 6; this.interrupt(c, near ? this.flee(c) : this.bolt(c, eye)); }
      }
      if (c.scared) c.scared = Math.max(0, c.scared - dt);
      c.brain.next(dt); this.show(c, dt);
    }
  }

  // ---- the body
  /** Where the eyes and ears turn: a visitor, a cat on the move, the woman or nothing much. */
  notice(c, dt) {
    const l = c.look; if ((l.wait -= dt) < 0) {
      const far = (q) => Math.hypot(q.x - c.x, q.z - c.z), moving = this.list.filter((o) => o !== c && o.speed > 1 && far(o) < 16), r = this.rnd(); l.wait = this.range(.8, 3.6);
      if (this.eye && far(this.eye) < 22 && r < .45) l.to = [this.eye.x, this.eye.y, this.eye.z]; else if (moving.length && r < .75) { const o = this.pick(moving); l.to = [o.x, o.y + .5, o.z]; } else if (r < .85) { const a = c.yaw + this.range(-1.2, 1.2); l.to = [c.x + Math.cos(a) * 9, c.y + this.range(-.6, 2.4), c.z - Math.sin(a) * 9]; } else l.to = null;
    }
    let yaw = 0, pitch = 0; if (l.to) { const [x, y, z] = l.to, d = Math.hypot(x - c.x, z - c.z) || 1; yaw = wrap(Math.atan2(-(z - c.z), x - c.x) - c.yaw - (c.on === 'lap' ? this.lapYaw : 0)); pitch = clamp(Math.atan2(y - c.y - .9, d), -.7, .75); if (Math.abs(yaw) > 2.2) yaw = pitch = 0; }
    const k = 1 - Math.exp(-dt * 7); l.yaw = lerp(l.yaw, clamp(yaw, -1.35, 1.35), k); l.pitch = lerp(l.pitch, pitch, k);
  }
  show(c, dt) {
    c.t += dt; const { p } = c, t = c.t, moving = c.speed > .12 || Math.abs(c.turn) > .3, fast = clamp((c.speed - 3) / 6, 0, 1), goal = POSES[c.goal], stand = c.goal === 'stand';
    // ease from one pose to the next, more slowly when lying down
    const k = 1 - Math.exp(-dt * (c.air ? 15 : LYING.has(c.goal) ? 3.4 : c.goal === 'crouch' ? 9 : 6)); for (const q of KEYS) p[q] = lerp(p[q], moving && stand ? lerp(POSES.walk[q], POSES.run[q], fast) : goal[q], k);
    if (c.on !== 'lap' && !c.air) { const cs = Math.cos(c.yaw), sn = -Math.sin(c.yaw), f = this.under(c, c.x + cs * .3, c.z + sn * .3), b = this.under(c, c.x - cs * .4, c.z - sn * .4), e = 1 - Math.exp(-dt * 13); c.y = lerp(c.y, c.on ? c.y : (f + b) / 2, e); c.tilt = lerp(c.tilt, Math.atan2(f - b, .7), e); }
    if ((c.on === 'lap' || c.on === 'knees') && !c.air) { const [x, y, z] = this.lapAt(); Object.assign(c, { x, y, z, tilt: 0 }); }
    this.frame(c, this.lap); this.step(c, dt, moving, fast); this.notice(c, dt); if (!this.figures) return;
    const q = { ...p }, sin = (hz, by = 0) => Math.sin(t * hz * TAU + by), g = c.goal, l = c.look, awake = !ASLEEP.has(g) && g !== 'side' && g !== 'lick' && g !== 'wash' && g !== 'sniff';
    q.py += .004 * sin(.45); q.tk += .07 * sin(.13, c.i) + (g === 'crouch' ? .16 * sin(.9) : 0); q.tw += .1 * sin(.09, c.i * 2);
    if (c.on === 'rail') { q.tp = lerp(q.tp, 1.15, moving ? .2 : .9); q.tk *= .35; q.tw *= .5; }
    if (awake) { q.hw += l.yaw * .8; q.nw += l.yaw * .3; q.hp += l.pitch * .8; q.np += l.pitch * .25; }
    if (moving) { const a = c.phase * TAU; q.pz += .012 * Math.sin(a) * (1 - fast); q.pw += .05 * Math.sin(a) * (1 - fast) + clamp(-c.turn * .07, -.3, .3); q.sw += clamp(c.turn * .07, -.3, .3); q.cw += clamp(c.turn * .08, -.35, .35); q.py += .01 * Math.sin(a * 2) + .06 * fast * Math.sin(a + 1); q.pp += .2 * fast * Math.sin(a); q.sp -= .34 * fast * Math.sin(a); q.cp -= .2 * fast * Math.sin(a); q.hp += .04 * Math.sin(a * 2); q.tk += .08 * Math.sin(a * .5); }
    if (g === 'wash') { const wipe = clamp(Math.sin(t * .9) * 3, 0, 1); q.hp += .1 * sin(2.6) * (1 - wipe); q.fry += .05 * sin(2.6) * (1 - wipe) + wipe * (.24 + .16 * sin(1.2)); q.frx += wipe * .05 * Math.cos(t * 1.2 * TAU); q.frz += wipe * .05; q.hr += wipe * (.3 + .12 * sin(1.2)); }
    if (g === 'lick') { q.hp += .13 * sin(2.3); q.np += .05 * sin(2.3); } if (g === 'sniff') q.hp += .07 * sin(2.8);
    if (g === 'scratch') { q.hry += .06 * sin(6); q.hrx += .04 * sin(6, 1.5); q.hr += .06 * sin(6); }
    if (c.wiggle) { q.pw += .1 * sin(2.4) * c.wiggle; q.pz += .02 * sin(2.4) * c.wiggle; }
    // ears flick and eyes blink
    if ((c.earWait -= dt) < 0) { c.earWait = this.range(1.5, 7); c.ear[this.rnd() < .5 ? 0 : 1] = 1; } c.ear = c.ear.map((v) => Math.max(0, v - dt * 4)); q.earL = .7 * Math.sin(c.ear[0] * Math.PI); q.earR = .7 * Math.sin(c.ear[1] * Math.PI);
    if ((c.blink -= dt) < -.16) c.blink = this.range(1.5, 7); if (c.blink < 0) q.shut = 1;
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), below = c.on ? (c.on === 'lap' ? () => .01 : null) : c.air ? null : (x, z) => (this.floor(c.x + (x * cs + z * sn) * c.size, c.z + (z * cs - x * sn) * c.size) - c.y) / c.size;
    I.copy(c.world).invert(); const feet = c.feet.map((f, i) => { if (c.on === 'lap') { const n = FEET[i]; return [q[n + 'x'], q[n + 'y'], q[n + 'z'], 0]; } P.set(f.x, f.y, f.z).applyMatrix4(I); const n = FEET[i]; return [P.x + q[n + 'x'] - p[n + 'x'], P.y + q[n + 'y'] - p[n + 'y'], P.z + q[n + 'z'] - p[n + 'z'], f.pitch]; });
    posed(this.figures, c.i, q, c.world, feet, below); this.figures.geometry.attributes.look2.array[c.i * 4 + 3] = clamp(q.shut, 0, 1);
  }
  /** Lift, swing and plant the feet. */
  step(c, dt, moving, fast) {
    const pace = Math.max(c.speed, Math.abs(c.turn) * .3), stride = (.62 + .27 * pace) * c.size, duty = lerp(.66, .3, clamp((pace - 1.5) / 9, 0, 1)), trot = clamp((pace - 3) / 1.5, 0, 1), bound = clamp((pace - 7) / 2, 0, 1), rate = pace / stride; if (moving) c.phase += rate * dt;
    c.feet.forEach((f, i) => {
      const n = FEET[i], ph = (c.phase + lerp(lerp([.25, .75, 0, .5][i], [.5, 1, 0, .5][i], trot), [.42, .55, 0, .1][i], bound)) % 1;
      if (c.on === 'lap') { P.set(c.p[n + 'x'], c.p[n + 'y'], c.p[n + 'z']).applyMatrix4(c.world); Object.assign(f, { x: P.x, y: P.y, z: P.z, up: false, pitch: 0 }); return; }
      if (moving && !c.air) {
        if (ph < duty) { if (f.up) { f.up = false; f.y = this.under(c, f.x, f.z); } f.pitch = lerp(f.pitch, 0, .4); P.set(STAND[n + 'x'], 0, STAND[n + 'z']).applyMatrix4(c.world); const d = Math.hypot(f.x - P.x, f.z - P.z), far = .72 * c.size; if (d > far) { f.x = lerp(P.x, f.x, far / d); f.z = lerp(P.z, f.z, far / d); } return; }
        const u = (ph - duty) / (1 - duty); if (!f.up) { f.up = true; f.from = [f.x, f.y, f.z]; }
        const wait = ((1 - u) * (1 - duty) + duty * .5) / rate, yaw = c.yaw + c.turn * Math.min(wait, .3), cs = Math.cos(yaw), sn = Math.sin(yaw), x = STAND[n + 'x'] * c.size, z = STAND[n + 'z'] * c.size * (c.on === 'rail' ? .5 : .8), s = c.speed * wait, tx = c.x + cs * (s + x) + sn * z, tz = c.z - sn * (s + x) + cs * z, e = u * u * (3 - 2 * u);
        f.x = lerp(f.from[0], tx, e); f.z = lerp(f.from[2], tz, e); f.y = lerp(f.from[1], this.under(c, tx, tz), e) + (.09 + .1 * fast) * Math.sin(Math.PI * u) * c.size; f.pitch = -.8 * Math.sin(Math.PI * Math.min(1, u * 1.3)); return;
      }
      f.up = false; P.set(c.p[n + 'x'], 0, c.p[n + 'z'] * this.narrow(c)).applyMatrix4(c.world); const lift = c.p[n + 'y'] * c.size, d = Math.hypot(P.x - f.x, P.z - f.z), k = 1 - Math.exp(-dt * (c.air ? 22 : 9)), y = c.air ? P.y + lift : this.under(c, P.x, P.z) + lift + Math.min(.09, d * .3);
      f.x = lerp(f.x, P.x, k); f.z = lerp(f.z, P.z, k); f.y = lerp(f.y, y, c.air ? k : Math.min(1, k * 2.2)); f.pitch = lerp(f.pitch, 0, k);
    });
  }
}
