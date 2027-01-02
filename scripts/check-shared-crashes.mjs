// Three visitors knock over the same buildings of Eureka in 1913. Each page has a real town with its own physics, but no
// browser. The clock and the network are stand-ins. So is the service, by the same rules as multiplayer/server.php,
// which scripts/check-multiplayer.php tests.
import process from 'node:process';
import { data, withScripts } from './town-scripts.mjs';

let clock = 0, seed = Number(process.argv[2] || 1); // another number makes for another course of events
const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const canvas = () => {
  const painter = new Proxy({}, {
    get: (own, key) => own[key] ?? (key === 'measureText' ? (s) => ({ width: String(s).length * 10 })
      : /ImageData$/.test(key) ? (...size) => { const [w, h] = size.slice(-2); return { data: new Uint8ClampedArray(w * h * 4 || 4), width: w, height: h }; }
      : () => ({ addColorStop() {} })),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  return { width: 1, height: 1, getContext: () => painter };
};

/** The service, and lines to it that take a while in both directions but keep the order. Like the real one, it saves up
 *  the news for 40 ms. */
class Service {
  constructor(delay) { Object.assign(this, { delay, most: 16, lines: new Set(), mail: [], at: 0, owners: new Map(), reports: new Map(), changed: new Map(), rides: 0, told: 0 }); this.fresh(); }
  fresh() { this.news = { moved: new Set(), gone: new Map(), hands: new Set(), loose: new Set() }; }
  post(line, way, message) {
    const at = Math.max(line[way] ?? 0, clock + this.delay());
    line[way] = at;
    this.mail.push({ at, line, way, message: JSON.stringify(message) });
  }
  deliver() {
    const due = this.mail.filter((m) => m.at <= clock).sort((a, b) => a.at - b.at);
    this.mail = this.mail.filter((m) => m.at > clock);
    for (const { line, way, message } of due) {
      if (way === 'down') { if (line.readyState === 1) line.onmessage({ data: message }); } else if (this.lines.has(line)) this.hear(line, JSON.parse(message));
    }
    if (clock >= this.told + 40) this.tell();
  }
  tell() {
    const { moved, gone, hands, loose } = this.news, news = { year: 1913 };
    this.told = clock;
    this.fresh();
    for (const line of this.lines) {
      if (!line.year) continue;
      const lists = {
        rides: [...moved].filter((l) => l !== line && l.ride).map((l) => [l.ride, ...l.last]),
        gone: [...gone].filter(([, l]) => l !== line).map(([ride]) => ride),
        hands: [...hands].filter((index) => this.changed.get(index)[1] !== line).map((index) => [index, this.owners.get(index)?.ride ?? 0]),
        loose: [...loose].filter((index) => this.owners.has(index) && this.owners.get(index) !== line).map((index) => this.reports.get(index)),
      };
      const said = Object.entries(lists).filter(([, list]) => list.length);
      if (said.length) this.post(line, 'down', { ...news, ...(lists.hands.length && { at: this.at }), ...Object.fromEntries(said) });
    }
  }
  change(index, line) {
    this.changed.set(index, [++this.at, line]);
    this.news.hands.add(index);
  }
  restore(line) { for (const [index, owner] of [...this.owners]) if (owner === line) { this.owners.delete(index); this.reports.delete(index); this.change(index, line); } }
  hear(line, { year, ride, at, loose = [], reset }) {
    if (year) {
      if (line.year) { this.post(line, 'down', { year }); return; }
      this.tell();
      line.year = year;
      this.post(line, 'down', { year, start: this.at, hands: [...this.owners].map(([index, owner]) => [index, owner.ride]), loose: [...this.reports.values()] });
    }
    if (reset) this.restore(line);
    if (ride === null) this.leave(line);
    if (!ride) return;
    if (!line.ride && [...this.lines].filter((l) => l.ride).length >= this.most) {
      if (!line.refused) this.post(line, 'down', { year: 1913, full: true });
      line.refused = true;
      return;
    }
    line.refused = false;
    line.ride ??= ++this.rides;
    line.last = ride;
    this.news.moved.add(line);
    for (const [index, ...report] of loose) {
      if (this.owners.get(index) !== line) {
        const [when, by] = this.changed.get(index) ?? [0];
        if (at < when && by !== line) continue;
        this.owners.set(index, line);
        this.change(index, line);
      }
      this.reports.set(index, [index, ride[2], ...report]);
      this.news.loose.add(index);
    }
  }
  leave(line) {
    this.restore(line);
    if (line.ride) this.news.gone.set(line.ride, line);
    line.ride = null;
  }
}
let service;
class Line {
  constructor() { this.readyState = 0; }
  open() { this.readyState = 1; service.lines.add(this); this.onopen(); }
  send(text) { service.post(this, 'up', JSON.parse(text)); }
  close() { if (this.readyState < 2) { this.readyState = 3; service.lines.delete(this); service.leave(this); } }
}
const globals = { performance: { now: () => clock }, WebSocket: Line, document: { hidden: false, addEventListener() {}, createElement: canvas, getElementById: () => null }, addEventListener() {},
  matchMedia: () => ({ matches: false }), innerHeight: 800, innerWidth: 1200, devicePixelRatio: 1, location: { protocol: 'http:', hostname: 'localhost', port: '8000' } };
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

function check(pass, message) {
  if (!pass) throw new Error(message);
}

await withScripts(async (load) => {
  const [{ Town }, { Life }, { Terrain }, { Crash }, { landscape }, { Others }, { Motion }, { between }, { Riding }] = await Promise.all(
    ['town.js', 'life.js', 'ground.js', 'crash.js', 'town-physics.js', 'others.js', 'motion.js', 'wreckage.js', 'riding.js'].map(load));
  const FRAME = 1 / 60, box = { x0: -2500, x1: 2500, z0: -2500, z1: 2500 };

  // Something that bounces between two reports is shown where it was, in every direction and at every moment.
  for (const g of [0, 64]) for (const [v, w] of [[-80, 70], [60, -20], [-5, 30], [25, 25]]) for (const hit of [.02, .05, .09]) {
    const span = .1, path = (t) => t < hit ? v * t - g * t * t / 2 : v * hit - g * hit * hit / 2 + w * (t - hit) - g * (t - hit) ** 2 / 2;
    const speed = (t) => t < hit ? v - g * t : w - g * (t - hit);
    if (v === w && g) continue; // nothing hits it just to leave it as it was
    for (let t = 0; t <= span; t += .01) {
      const { at } = between(0, v, path(span), speed(span), t, span, g);
      check(Math.abs(at - path(t)) < .02, `At ${t.toFixed(2)} s it is shown ${(at - path(t)).toFixed(2)} ft off`);
    }
  }

  const { views } = data('views'), looks = data('looks').buildings, continuity = data('continuity').buildings, skins = { color: null, relief: null, mean: [] };
  const { datedScenes } = await load('scenes.js');
  const place = { ...data('town'), looks, continuity, scenes: datedScenes(data('scenes').scenes, views) };
  const calm = { scream() {}, crash() {}, land() {} };

  /** One visitor's page. */
  class Page {
    constructor() {
      const survey = data(1913), terrain = new Terrain(data('terrain'));
      this.town = new Town(survey, place, terrain, skins);
      this.life = new Life(survey, place, terrain, this.town, skins, { density: .2, photos: views.filter((v) => v.years.includes(1913)) });
      Page.land ??= landscape((x, z) => this.life.h(x, z), box);
      this.before = this.record();
      this.shadows = 0;
      this.others = new Others(() => { this.shadows++; });
      this.riding = {};
      this.others.visit(1913, this.life);
    }
    record() { return this.town.children.filter((o) => o.geometry).map((o) => o.geometry.index.array.slice()); }
    whole() { return !this.town.flying.size && !this.town.site.displaced.size && this.record().every((a, i) => a.every((v, k) => v === this.before[i][k])) && this.town.children.length === this.before.length; }
    connect() { this.others.next = 0; this.others.update(0, clock, this.riding); this.others.line.open(); }
    mount(x = 1500, z = 1500) {
      const motion = new Motion({ x, z, dx: 1, dz: 0, car: true });
      this.riding = { motion, chosen: { actor: { name: 'auto', own: 0x995435 } }, life: this.life, land: Page.land, c: { box }, cameraYaw: 0, sound: calm, invalidateShadow: () => { this.shadows++; } };
    }
    leave() { this.reset(); this.riding = {}; }
    reset() { this.riding.crash?.dispose(); this.riding.crash = null; }
    /** Run into a building that stands. */
    ram(index, vx = 120, vz = 30) {
      const { x, z } = this.plan(index), m = this.riding.motion;
      Object.assign(m, { x: x - 45, z, crash: { building: index, car: true, x: x - 12, z: z - 3, vx, vz }, impact: 125 });
      this.riding.crash ??= new Crash(this.riding);
      this.riding.crash.launch(this.riding);
      m.crash = null;
    }
    plan(index) { return this.life.wreckage.plans[index]; }
    /** Everything that is loose here, by number: the model's place, and whether it's this visitor's. */
    get loose() {
      const list = new Map();
      for (const { model } of this.life.wreckage.houses.values()) list.set(model.body.plan.index, { at: model.position, turn: model.quaternion, mine: false });
      for (const model of this.riding.crash?.houses ?? []) list.set(model.body.plan.index, { at: model.position, turn: model.quaternion, mine: true });
      return list;
    }
    frame() {
      const { riding, others } = this;
      if (riding.motion) {
        riding.motion.speed = this.rolling || !others.out && !this.parked ? 1 : 0; // it has to set off once
        if (this.life.wreckage.houses.size) riding.crash ??= new Crash(riding);
        riding.crash?.advance(FRAME, riding);
      }
      others.update(FRAME, clock, riding, false, !!this.tour);
      if (others.line?.readyState === 0 && !this.offline) others.line.open();
      if (Page.tidy && riding.crash?.begun && others.quiet(clock)) this.reset(); // as main.js does
      check(this.town.site.displaced.size === (this.tour ? 0 : this.loose.size), 'The empty lots are those of the loose buildings');
    }
  }
  const pages = [new Page(), new Page(), new Page()], [ann, ben, eve] = pages;
  const { error } = console;
  console.error = (...what) => { error(...what); throw new Error('Something went wrong on a page'); };
  function pass(seconds, before, after) {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      clock += 1000 * FRAME;
      service.deliver();
      before?.(i);
      for (const page of pages) page.frame();
      after?.(i);
    }
  }
  /** Do all pages have the same buildings loose, in the same places, and each with one owner? */
  function agree(when, list = pages) {
    const all = list.map((page) => page.loose), numbers = [...all[0].keys()].sort((a, b) => a - b);
    for (const loose of all) check([...loose.keys()].sort((a, b) => a - b).join() === numbers.join(), `${when}: not the same buildings are loose: ${all.map((l) => [...l.keys()].join()).join(' | ')}`);
    for (const index of numbers) {
      const seen = all.map((loose) => loose.get(index));
      check(seen.filter((s) => s.mine).length === 1, `${when}: building ${index} has ${seen.filter((s) => s.mine).length} owners`);
      for (const { at, turn } of seen) check(at.distanceTo(seen[0].at) < .3 && turn.angleTo(seen[0].turn) < .05, `${when}: building ${index} is ${at.distanceTo(seen[0].at).toFixed(1)} ft off`);
    }
    return numbers;
  }
  const settle = (seconds = 40) => { let quiet = 0; for (let i = 0; i < seconds * 4 && quiet < 6; i++) { pass(.25); quiet = pages.every((p) => (p.riding.crash?.houses ?? []).every((h) => h.body.sleepState === 2)) ? quiet + 1 : 0; } };

  service = new Service(() => 20 + 40 * chance());
  for (const page of pages) page.connect();
  pass(.5);
  // A free-standing building of about the usual size, and two more at some distance from it
  const { plans } = ann.life.wreckage, alone = plans.filter((p) => p.mass > .9 && p.mass < 1.3 && plans.every((q) => q === p || Math.hypot(p.x - q.x, p.z - q.z) > p.radius + q.radius + 15));
  const [house, second, third] = [alone[0], ...alone.slice(1).filter((p) => Math.hypot(p.x - alone[0].x, p.z - alone[0].z) > 500)];

  // Inspect the moving shadow pass before the main scene updates the meshes.
  // Look a little way off, far enough to test the fit of the shadow camera.
  const { Sun } = await load('light.js'), sun = new Sun(2048);
  function checkShadow(page, model) {
    const [wall] = model.children, paint = wall.material;
    let passes = 0;
    const renderer = {
      setRenderTarget() {},
      render(scene, camera) {
        passes++;
        check(model.children.every(m => !m.castShadow && scene.children.includes(m)), 'The whole building casts only a moving shadow');
        const center = model.position.clone().setFromMatrixPosition(wall.matrixWorld);
        check(center.equals(model.position), 'The shadow follows the building on this very frame');
        const { x, y, z } = center.project(camera);
        check(Math.max(Math.abs(x), Math.abs(y)) < .85 && Math.abs(z) < 1, 'The shadow fits inside the map');
      },
    };
    const { x, z } = model.position;
    page.life.prepare(renderer, { position: model.position }, sun, { x: x - 200, z, reach: 150 });
    check(passes === 1 && wall.material === paint, 'One moving shadow pass, then the usual paint');
  }

  // Ann knocks it loose. Ben, who rides as well, and Eve, who walks, see it fly just as it does.
  ann.mount();
  ben.mount(1500, 1700);
  pass(.5);
  const flown = [], seen = [], { index } = house;
  let first;
  ann.ram(index);
  pass(6, null, (i) => {
    const own = ann.loose.get(index), copy = eve.loose.get(index);
    flown.push(own.at.clone());
    if (i < 90) checkShadow(ann, ann.riding.crash.houses[0]);
    if (!copy) return;
    if (i < 90) checkShadow(eve, eve.life.wreckage.houses.get(index).model);
    first ??= i;
    seen.push({ i, at: copy.at.clone() });
  });
  check(first * FRAME < .45, `Eve sees it ${(first * FRAME).toFixed(2)} s late`);
  let off = 0, behind = 0;
  for (const { i, at } of seen) {
    let near = Infinity, ago;
    for (let k = i; k >= Math.max(1, i - 40); k--) {
      const p = flown[k - 1], way = flown[k].clone().sub(p), t = Math.min(1, Math.max(0, at.clone().sub(p).dot(way) / (way.lengthSq() || 1))), miss = p.clone().addScaledVector(way, t).distanceTo(at);
      if (miss < near) [near, ago] = [miss, i - k + 1 - t];
    }
    off = Math.max(off, near);
    if (i < 120) behind = Math.max(behind, ago * FRAME);
  }
  check(Math.max(...flown.map((p) => p.y)) - house.y > 25, 'It flies up');
  check(off < 1.5, `Eve sees it up to ${off.toFixed(1)} ft beside its path`);
  check(behind < .45, `and up to ${behind.toFixed(2)} s late`);
  for (let k = 1; k < seen.length; k++) check(seen[k].at.distanceTo(seen[k - 1].at) < 200 * FRAME * 1.6 + .5, 'It leaps');
  check([ann, eve].every(p => p.shadows > 0 && p.shadows < 6), 'The flight does not keep redrawing the town');
  settle();
  agree('At rest');
  check(pages.every(page => !page.town.flying.size), 'The building leaves the moving shadow map at rest');
  for (const model of [ann.riding.crash.houses[0], eve.life.wreckage.houses.get(index).model]) {
    check(model.children.every(m => m.castShadow), 'The resting building casts a fixed shadow again');
  }

  /** Put a ride somewhere without running anything over on the way. */
  function park(page, x, z) {
    Object.assign(page.riding.motion, { x, z, yaw: -Math.PI / 2, lift: 0, vy: 0 });
    if (page.riding.crash) page.riding.crash.physics.ready = false;
  }

  // Ben runs into it where it lies. Now it's his, and Ann sees that.
  const strike = (page, index, speed = 110) => {
    const { at } = page.loose.get(index), m = page.riding.motion, from = at.x - 60, z = at.z;
    park(page, from, z);
    pass(.1);
    pass(1.2, (i) => { m.x = from + speed * i * FRAME; });
  };
  const lay = ann.loose.get(index).at.clone();
  check(!ben.riding.crash.houses.length && !ben.riding.crash.hits, 'Nothing of Ben’s is loose');
  strike(ben, index);
  check(ben.loose.get(index).mine && !ann.loose.get(index).mine && ben.riding.crash.hits, 'Ben has taken it over');
  settle();
  check(agree('After Ben’s hit').includes(index) && ann.loose.get(index).at.distanceTo(lay) > 15, 'It has moved for everyone');
  strike(ann, index);
  settle();
  agree('After Ann’s hit');
  check(ann.loose.get(index).mine, 'and Ann can take it back');

  // Ann’s building flies into Ben’s. It bounces off, and his is pushed aside by his own reckoning.
  ben.ram(second.index);
  settle();
  park(ann, 1500, 1500);
  park(ben, 1500, 1700);
  const { at: pile } = ben.loose.get(second.index), struck = ben.riding.crash.houses.find((h) => h.body.plan.index === second.index).body;
  const body = ann.riding.crash.houses.find((h) => h.body.plan.index === index).body;
  body.wakeUp();
  body.position.set(pile.x - 70, pile.y + 14, pile.z);
  body.velocity.set(110, 5, 0);
  check(struck.sleepState === 2, 'Ben’s lies still');
  let woken = false;
  pass(2, null, () => { woken ||= struck.sleepState !== 2; });
  settle();
  agree('After one fell on another');
  check(woken && ann.loose.get(index).at.distanceTo(pile) > 5, 'Ben’s feels nothing, or hers ends up inside it');
  check(ann.loose.get(index).mine && ben.loose.get(second.index).mine, 'Each keeps their own');

  // Two riders hit the same standing building at the same moment. One of them gets it.
  ann.ram(third.index, 120, 20);
  ben.ram(third.index, -110, 60);
  pass(1);
  check(ann.loose.get(third.index).mine !== ben.loose.get(third.index).mine, 'Only one can have it');
  settle();
  agree('After both have hit it');

  // Resetting puts back one's own. Whoever takes the tour sees the town whole, and all of it again afterwards.
  eve.tour = true;
  pass(.1);
  check(eve.whole(), 'The tour shows the town as it was');
  const mine = [...ann.loose].filter(([, l]) => l.mine).map(([i]) => i), kept = [...ann.loose.keys()].filter((i) => !mine.includes(i));
  ann.reset();
  pass(.5);
  check(mine.length && kept.length && [...ben.loose.keys()].sort().join() === kept.sort().join(), 'Ann’s buildings have gone home and Ben’s haven’t');
  check(ben.life.wreckage.returned, 'Somebody could stand in the walls');
  eve.tour = false;
  pass(.5);
  agree('After the tour');

  // Whoever loses the line has only their own buildings. Back on it, they see the others again.
  ann.ram(index);
  settle();
  const line = ann.others.line;
  ann.offline = true;
  line.close();
  line.onclose();
  pass(.2);
  check([...ann.loose.values()].every((l) => l.mine) && ann.loose.has(index) && !ben.loose.has(index), 'Alone with one’s own buildings');
  pass(2);
  ann.offline = false;
  pass(3);
  settle();
  agree('Back on the line');

  // The same if the service notices only just before the page is back that the old line is gone. Its buildings going home
  // must not reach the page after it has reported them anew.
  // If the service notices even later, they go home on every page.
  for (const gap of [2, 1, 0]) {
    const old = ann.others.line, close = old.close;
    old.close = function () { this.readyState = 3; };
    ann.others.hangUp();
    old.close = close;
    ann.others.update(0, clock, ann.riding);
    ann.others.line.open();
    const due = service.mail.at(-1).at;
    pass(1, () => { if (service.lines.has(old) && clock >= due - 20 * gap) { service.lines.delete(old); service.leave(old); } });
    settle(); // something may have lain on what went home
    agree(`Back in time (${gap})`);
    check(ann.loose.has(index) === gap > 0, gap ? 'Ann keeps her building' : 'It goes home with the old line');
  }
  ann.ram(index);
  settle();

  // A building flies into somebody who has taken a car but hasn't set off. It's theirs, and everyone hears so.
  eve.parked = true;
  eve.mount(1400, 1400);
  pass(.3);
  check(!eve.others.out && !eve.riding.crash.begun, 'Eve hasn’t set off');
  const parkedBy = eve.riding.crash.physics, flying = ann.riding.crash.houses.find((h) => h.body.plan.index === index).body;
  flying.wakeUp();
  flying.position.set(1370, ann.life.h(1370, 1400) + 12, 1400);
  flying.velocity.set(90, 0, 0);
  pass(3);
  check(eve.loose.get(index).mine && parkedBy.loose.has(index), 'It has hit Eve’s car');
  check(eve.riding.crash.begun, 'so she can put it back');
  settle();
  agree('After it hit a parked car');
  eve.parked = false;

  // Pushing somebody else's building gently is enough to take it over, and to be offered to put it back.
  eve.leave();
  pass(.5);
  ann.ram(index, 60, 15); // a Model T's blow, which leaves the house in the open
  settle();
  eve.mount(1400, 1400);
  pass(.5);
  {
    const { at } = eve.loose.get(index), m = eve.riding.motion;
    park(eve, at.x - 60, at.z);
    pass(.1);
    pass(12, () => { if (!eve.loose.get(index).mine) m.x += 6 * FRAME; });
    check(eve.loose.get(index).mine && !eve.riding.crash.hits, 'A push is enough');
    check(eve.riding.crash.begun, 'What one has pushed can be put back');
  }
  settle();
  agree('After a push');
  eve.leave();
  pass(.5);

  // What lies on somebody else's building comes to rest there. Once that one goes home, it falls.
  ann.reset();
  ben.reset();
  pass(.5);
  park(ann, 1500, 1500);
  ann.ram(index);
  ben.ram(second.index);
  settle();
  park(ann, 1500, 1500);
  park(ben, 1500, 1700);
  const top = ann.riding.crash.houses.find((h) => h.body.plan.index === index), upper = top.body, lower = ann.loose.get(second.index);
  for (const height of [22, 24, 26, 28]) {
    upper.wakeUp();
    upper.position.set(lower.at.x, lower.at.y + height, lower.at.z);
    upper.quaternion.copy(lower.turn);
    upper.velocity.set(0, 0, 0);
    upper.angularVelocity.set(0, 0, 0);
    for (let second = 0; second < 25 && upper.sleepState !== 2; second++) pass(1);
    if (upper.position.y > lower.at.y + 12) break;
  }
  if (upper.position.y > lower.at.y + 12) {
    check(upper.sleepState === 2, 'What lies on another building trembles');
    const { y } = upper.position;
    ben.reset();
    // Catch the first fall. Four seconds later it may have bounced back up.
    let fell = false;
    pass(4, null, () => {
      if (!fell && upper.position.y < y - 4) {
        checkShadow(ann, top);
        fell = true;
      }
    });
    check(fell, 'It hangs in the air');
  }
  ben.reset();
  settle();
  agree('After the pile');

  // Nobody is left inside the walls of a building that has come back: neither whoever walks there nor a car.
  pass(.5);
  for (const riding of [false, true]) {
    const { x, z } = ann.plan(index), { site } = ben.life, spot = { x, z }, moved = { x: x + 60, z };
    ann.reset();
    pass(.5);
    check(ben.life.wreckage.returned && site.at(x, z, true), 'The building is back');
    const m = new Motion({ x, z, dx: 1, dz: 0, car: true }), c = { box, walking: true, view: spot, goal: { ...spot }, stop() {}, free: (x, z) => !site.at(x, z, true), clear: () => [moved.x, moved.z] };
    Riding.prototype.makeWay.call({ c, motion: riding ? m : null, crash: { lastClear: moved } }, ben.life);
    const now = riding ? m : c.view;
    check(!site.at(now.x, now.z, true) && !ben.life.wreckage.returned, riding ? 'The car stands inside the walls' : 'Somebody is walled in');
    ann.ram(index);
    settle();
  }

  // The year is too full for Ben. Nobody hears of what he knocks loose, not even Ann, whose building he takes. Once he
  // puts everything back he sees it as she does, and once there is room everyone sees his.
  ben.leave();
  ann.reset();
  pass(.5);
  service.most = 1;
  ann.ram(index);
  settle();
  ben.mount(1500, 1700);
  ben.ram(second.index);
  strike(ben, index);
  settle();
  check(ben.loose.get(index).mine && ann.loose.get(index).mine && !ann.loose.has(second.index), 'Ben is on his own');
  park(ben, 1500, 1700);
  ben.reset();
  pass(2); // a ride that stands still is reported once a second, and its buildings are shown along with it
  agree('After Ben has put back what nobody knew of');
  ben.ram(second.index);
  settle();
  check(!ann.loose.has(second.index), 'Still no room for Ben');
  service.most = 16;
  pass(7);
  check(agree('Once there is room').includes(second.index), 'Now everyone sees his building');
  ben.leave();
  pass(.5);
  ben.mount(1500, 1700);

  // Half a minute of chaos on a bad network, then peace. However it went, everyone must agree on it.
  let hits = 0, taken = 0;
  service.delay = () => 30 + 270 * chance() ** 2;
  eve.mount(1400, 1400);
  for (let round = 0; round < 24; round++) {
    const page = pages[Math.floor(chance() * 3)], act = chance(), standing = plans.filter((p) => !page.town.site.displaced.has(p.index));
    if (act < .08) page.reset();
    else if (act < .16) { page.leave(); pass(.3); page.mount(1500, 1500); }
    else if (act < .55 || !page.loose.size) {
      // Mostly the same few, so that several want them
      const some = standing.filter((p) => alone.indexOf(p) >= 0 && alone.indexOf(p) < 6), from = some.length && chance() < .7 ? some : standing;
      page.ram(from[Math.floor(chance() * from.length)].index);
      hits++;
    }
    else {
      const [number, { mine }] = [...page.loose][Math.floor(chance() * page.loose.size)];
      strike(page, number);
      if (!mine) taken++;
    }
    pass(chance() * .6);
  }
  settle(60);
  pass(2);
  const loose = agree('After the chaos');
  check(hits > 3 && taken && loose.length, `Not much of a chaos: ${hits} hits, ${taken} taken over, ${loose.length} loose`);

  // Once nobody has moved for a minute, the town is whole again, although all of them are still there. A single rider who
  // still moves keeps everything as it is.
  ann.ram(index);
  settle();
  Page.tidy = true;
  const roll = (page) => { page.rolling = true; pass(.5); page.rolling = false; };
  roll(ann);
  pass(15);
  roll(ben);
  pass(50);
  check(agree('While somebody moves').includes(index), 'Nothing is put back within a minute of Ben’s last move');
  pass(12);
  for (const page of pages) check(page.whole() && page.riding.motion, 'After a minute of quiet the town is whole');
  check(!service.owners.size, 'and the service knows');
  roll(ann);
  ann.ram(index);
  settle();
  check(agree('After the quiet').includes(index), 'It can be knocked over again');
  Page.tidy = false;

  // In the end everyone gets off, and every town is as it was.
  for (const page of pages) page.leave();
  pass(2);
  for (const page of pages) {
    check(page.whole(), 'Every building is back on its lot');
    page.others.leave();
    page.town.dispose();
  }
  check(!service.owners.size, 'The service has nothing left either');
  console.log(`Three visitors of 1913 knocked over buildings together, took ${taken + 2} from each other and agreed on where all of them lay.`);
});
