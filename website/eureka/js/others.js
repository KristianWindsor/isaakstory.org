// Other visitors who ride through the same year. multiplayer/server.php passes the place of each ride on to everyone
// else there, along with the buildings that it has knocked loose. wreckage.js shows those. People, wagons and trees
// that a crash moves stay in one's own town. Riding never depends on this. As long as the service can't be reached,
// one has the town to oneself.
import { RIGS } from './figures.js';
import { clamp, lerp } from './kit.js';
import { Motion, follow, lock } from './motion.js';
import { Mount, vault } from './mount.js';
import { Trail } from './ride-effects.js';
import { stateOf, wreckageOf } from './wreckage.js';

// All times are in milliseconds.
const PACE = 95;       // between two reports of a ride that moves, or whose buildings do
const REST = 1000;     // and of one that stands
const QUICK = 40;      // before the report of a building that has just been hit
const MOST = 60;       // buildings in one report
const REPEAT = 5000;   // between two reports of a building at rest, in case the service had no room for it before
const HAND = 120;      // how long a report is kept in hand, so that the next one is there when it's needed
const CARRY = 300;     // how long a ride goes on without news
const GONE = 5000;     // until a ride is over that one hears nothing more of
const QUIET = 60000;   // without anybody moving, until the town is put back
const ASK = 15000;     // between two messages that ask for an answer, to know that the line still works
const ANSWER = 8000;   // how long to wait for one
const SOON = 1000;     // until the first try to get a lost line back. Each one after that waits twice as long
const SELDOM = 120000; // at most

const ASLEEP = 2; // how cannon-es marks a body at rest
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const round = (v, places) => +v.toFixed(places);

/** Is a ride under way, going by two reports of its place, heading, speed and so on? Being put somewhere else, as when
 *  a building comes back where it stood, isn't moving. */
const moves = ([, , yaw, speed, , lift], last) => !last || speed !== 0 || lift !== 0 || Math.abs(yaw - last[2]) > 1e-3;

/** A local preview keeps the service 1,000 ports above the site. */
function address() {
  const { protocol, hostname, port } = location;
  return protocol.replace('http', 'ws') + '//' + hostname + (port && ':' + (+port + 1000)) + '/eureka/live';
}

/** Somebody else's ride. A report is [time, east, south, heading, speed, steering, height, somersaults], by the
 *  clock of its rider. */
class Ride {
  constructor(life, kind, own, [, x, z, yaw]) {
    const { car = false } = RIGS[kind], ride = { car, actor: { name: kind, own } };
    this.motion = new Motion({ x, z, dx: -Math.sin(yaw), dz: -Math.cos(yaw), car });
    this.life = life;
    this.model = life.meet?.(ride) ?? new Mount(life, ride);
    this.trail = new Trail(life, life.survey.year === 1904);
    life.moving.add(this.model, this.trail);
    this.reports = [];
    this.age = 0; // in seconds, as far as there was anything to see
  }

  /** Returns whether the ride has moved. */
  hear(report, now) {
    this.heard = now;
    const last = this.reports.at(-1), late = now - report[0];
    if (last?.[0] >= report[0]) return false;
    if (last) report[3] = last[3] + angle(report[3] - last[3]);
    // A ride that stood while the line was stuck sets off here only now.
    if (last?.[4] === 0 && this.time > report[0]) this.time = report[0];
    // Reports don't all take equally long. Go by the slowest of late, within reason. A new ride goes by the
    // fastest, because old reports pile up while a page builds the town. How the two clocks differ doesn't
    // matter, because it is much the same every time.
    this.best = Math.min(late, (this.best ?? late) + .1);
    this.lag = this.age < 1 ? this.best : Math.min(Math.max(late, this.lag - 3), this.best + 400);
    this.reports.push(report);
    return moves(report.slice(1), last?.slice(1));
  }

  update(dt, now, still) {
    const m = this.motion, { speed, yaw } = m, list = this.reports, [latest, , , , rolling] = list.at(-1);
    // Let the rider's clock run a little faster or slower where it is off. A ride may only leap while it's new, or
    // if it is hopelessly behind. Without news of a ride that moves, let it go on for a moment and then wait.
    const goal = now - this.lag - HAND, step = now - (this.now ?? now), behind = goal - (this.time ??= goal) - step;
    const leap = !this.age || behind > (this.age < 1 ? 300 : GONE), ease = leap ? Infinity : dt;
    this.now = now;
    this.age += dt;
    this.time += step + (leap ? behind : clamp(behind * Math.min(1, step / 400), -step, step * 3));
    if (rolling) this.time = Math.min(this.time, latest + CARRY);
    while (list[1]?.[0] <= this.time) list.shift();
    const [last, next] = list, passed = this.time - last[0];
    let [, x, z, heading, pace, steer, lift, turns] = next ? last.map((v, i) => lerp(v, next[i], clamp(passed / (next[0] - last[0]), 0, 1))) : last;
    if (!next && passed > 0) {
      x -= Math.sin(heading) * pace * passed / 1000;
      z -= Math.cos(heading) * pace * passed / 1000;
      if (passed >= CARRY) pace = 0;
    }
    m.x = follow(m.x, x, 20, ease);
    m.z = follow(m.z, z, 20, ease);
    m.yaw = follow(m.yaw, heading, 20, ease);
    m.speed = pace;
    m.steer = steer;
    m.lift = lift;
    m.turns = turns;
    m.wheelAngle = lock(Math.abs(pace)) * steer;
    m.sway(dt, speed, (m.yaw - yaw) / (dt || 1) * pace);
    this.model.update(m, .55, false, still);
    if (still) return;
    vault(this.model, m);
    this.trail.update(dt, m, this.life);
  }

  dispose() {
    this.model.dispose();
    this.trail.dispose();
  }
}

export class Others {
  /** `invalidateShadow` has the town's shadows drawn anew, and `notice` hears of crashes and landings nearby. */
  constructor(invalidateShadow, notice) {
    Object.assign(this, { invalidateShadow, notice });
    this.rides = new Map();
    this.next = 0;
    this.wait = SOON * 4;
    // Leave the town while the page is hidden. A new network needs a new line.
    document.addEventListener('visibilitychange', () => this.hangUp());
    addEventListener('online', () => this.hangUp());
  }

  /** Show who rides in this year. Whoever was seen in the last one stays there. */
  visit(year, life) {
    this.leave();
    Object.assign(this, { year, life, wreckage: wreckageOf(life), stirred: performance.now() });
    this.ask(performance.now());
  }

  /** Has no ride moved for a minute, neither the visitor's nor anybody else's? */
  quiet(now) {
    return now - this.stirred > QUIET;
  }

  /** Everything of theirs has to be gone before a town is taken down. */
  leave() {
    this.clear();
    this.year = this.life = this.wreckage = this.at = null;
  }

  /** Once per frame, with one's own ride if there is one. A `calm` town shows the riders but not what they break. */
  update(dt, now, riding, still, calm = still) {
    if (!this.life) return;
    if (!this.line) {
      if (now >= this.next && !document.hidden) this.call(now);
    } else if (this.asked > this.heard && now - this.asked > ANSWER) this.lost();
    else if (now - this.asked > ASK) this.ask(now);
    this.report(now, riding);
    for (const [id, ride] of this.rides) {
      if (now - ride.heard > GONE) this.part(id);
      else {
        // Whatever is wrong with somebody else's ride, the town goes on.
        try { ride.update(dt, now, still); }
        catch (error) { console.error(error); this.part(id); }
      }
    }
    try { this.wreckage.update(dt, this.rides, calm, this.invalidateShadow, this.notice); }
    catch (error) { console.error(error); this.wreckage.clear(); }
  }

  call(now) {
    let line;
    try { line = new WebSocket(address()); }
    catch { return this.lost(); } // no such port, or a browser without WebSockets
    this.line = line;
    this.at = null;
    this.full = false;
    this.heard = -Infinity;
    this.asked = now;
    line.onopen = () => { if (line === this.line) this.ask(performance.now()); };
    line.onmessage = ({ data }) => { if (line === this.line) this.hear(JSON.parse(data), performance.now()); };
    line.onclose = () => { if (line === this.line) this.lost(); };
  }

  say(message) {
    if (this.line?.readyState === 1) this.line.send(JSON.stringify(message));
  }

  ask(now) {
    this.asked = now;
    this.say({ year: this.year });
  }

  /** Tell the others where one's own ride is, from its first movement until one gets off, and what it has done. */
  report(now, { motion: m, chosen, crash }) {
    if (!m) {
      if (this.out) this.putBack({ ride: null });
      this.out = this.crash = this.place = null;
      return;
    }
    // The visitor has put everything back.
    if (this.crash && this.crash !== crash) this.putBack({ reset: true });
    this.crash = crash;
    // Somebody else's building may hit a ride before it has set off.
    if (!this.out && !m.speed && !m.turn && !crash?.houses.length) return;
    if (!this.out) this.since = now; // each ride has a clock of its own, so that nobody can link two of them
    const place = [round(m.x, 2), round(m.z, 2), round(angle(m.yaw), 4), round(m.speed, 2), round(m.steer, 2), round(m.lift, 2), round(m.turns, 3)];
    if (moves(place, this.place)) this.stirred = now;
    this.place = place;
    // `at` is what the page has heard of so far. The service needs it to tell who was the first to hit a building.
    // Until it has said where to begin, nobody hears of any.
    const { line, at } = this, moved = at === null ? [] : crash?.moved(line, now - REPEAT) ?? [];
    const pace = moved.some(body => body.known !== line) ? QUICK : moved.some(body => body.rested !== line) || place.join() !== this.out ? PACE : REST;
    if (this.out && now - this.told < pace) return;
    // Whatever nobody has heard of goes first, then what they heard of longest ago.
    const age = body => body.known === line ? body.told : -Infinity;
    const loose = moved.sort((a, b) => (age(a) > age(b)) - (age(a) < age(b))).slice(0, MOST);
    for (const body of loose) Object.assign(body, { known: line, told: now, rested: body.sleepState === ASLEEP ? line : null });
    this.out = place.join();
    this.told = now;
    this.say({ ride: [m.car ? chosen.actor.name : 'saddle', chosen.actor.own, Math.round(now - this.since), ...place], ...(loose.length && { at, loose: loose.map(stateOf) }) });
  }

  /** One's own buildings have gone home. If the year was too full for one's ride, the service may have left some of
   *  them with somebody else. Then hear from the beginning how things stand. */
  putBack(message) {
    if (this.full) this.hangUp();
    else this.say(message);
  }

  /** News of the rides that have moved and of those that are over, of the buildings that have changed hands and of
   *  those that have moved, or just the year as an answer. */
  hear({ year, start, full, at, rides = [], gone = [], hands = [], loose = [] }, now) {
    this.heard = now;
    this.wait = SOON;
    if (year !== this.year) return; // from the town just left
    if (start !== undefined) {
      // The first answer tells of everything that is loose. What came before it was from an earlier visit.
      this.wreckage.clear();
      this.at = start;
    }
    if (full) this.full = true;
    for (const [id, kind, own, ...report] of rides) {
      // A later version may tell more or less than this one knows how to draw.
      if (report.length !== 8 || !report.every(Number.isFinite)) continue;
      // Cars have changed since, and horses have gone.
      if (this.life.meet ? !RIGS[kind]?.car?.modern : kind !== 'auto' && kind !== 'saddle') continue;
      if (!this.rides.has(id)) this.rides.set(id, new Ride(this.life, kind, own, report));
      if (this.rides.get(id).hear(report, now)) this.stirred = now;
    }
    for (const id of gone) this.part(id);
    if (this.at === null) return;
    for (const [index, owner] of hands) this.wreckage.hand(index, owner);
    if (at !== undefined) this.at = at;
    for (const [index, ...report] of loose) if (report.length === 11 && report.every(Number.isFinite)) this.wreckage.hear(index, report);
  }

  part(id) {
    this.rides.get(id)?.dispose();
    this.rides.delete(id);
  }

  clear() {
    for (const id of [...this.rides.keys()]) this.part(id);
    this.wreckage?.clear();
  }

  /** The line is dead. Try again, soon at first and then less and less often. */
  lost() {
    this.hangUp();
    this.next = performance.now() + this.wait * (.75 + Math.random() / 2);
    this.wait = Math.min(this.wait * 2, SELDOM);
  }

  /** Close the line, if there is one, and open another with the next frame. */
  hangUp() {
    const { line } = this;
    this.line = this.at = null;
    this.next = 0;
    line?.close();
    this.clear();
  }
}
