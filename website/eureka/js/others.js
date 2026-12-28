// Other visitors who ride through the same year. multiplayer/server.php passes the place of each ride on to everyone
// else there. Only places travel: what a crash moves stays in one's own town. Riding never depends on this. As long
// as the service can't be reached, one has the town to oneself.
import { RIGS } from './figures.js';
import { clamp, lerp } from './kit.js';
import { Motion, follow, lock } from './motion.js';
import { Mount } from './mount.js';
import { Trail } from './ride-effects.js';

// All times are in milliseconds.
const PACE = 95;       // between two reports of a ride that moves
const REST = 1000;     // and of one that stands
const HAND = 120;      // how long a report is kept in hand, so that the next one is there when it's needed
const CARRY = 300;     // how long a ride goes on without news
const GONE = 5000;     // until a ride is over that one hears nothing more of
const ASK = 15000;     // between two messages that ask for an answer, to know that the line still works
const ANSWER = 8000;   // how long to wait for one
const SOON = 1000;     // until the first try to get a lost line back. Each one after that waits twice as long
const SELDOM = 120000; // at most

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const round = (v, places) => +v.toFixed(places);

/** A local preview keeps the service 1,000 ports above the site. */
function address() {
  const { protocol, hostname, port } = location;
  return protocol.replace('http', 'ws') + '//' + hostname + (port && ':' + (+port + 1000)) + '/eureka/live';
}

/** Somebody else's ride. A report is [time, east, south, heading, speed, steering], by the clock of its rider. */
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

  hear(report, now) {
    this.heard = now;
    const last = this.reports.at(-1), late = now - report[0];
    if (last?.[0] >= report[0]) return;
    if (last) report[3] = last[3] + angle(report[3] - last[3]);
    // A ride that stood while the line was stuck sets off here only now.
    if (last?.[4] === 0 && this.time > report[0]) this.time = report[0];
    // Reports don't all take equally long. Go by the slowest of late, within reason. A new ride goes by the
    // fastest, because old reports pile up while a page builds the town. How the two clocks differ doesn't
    // matter, because it is much the same every time.
    this.best = Math.min(late, (this.best ?? late) + .1);
    this.lag = this.age < 1 ? this.best : Math.min(Math.max(late, this.lag - 3), this.best + 400);
    this.reports.push(report);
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
    let [, x, z, heading, pace, steer] = next ? last.map((v, i) => lerp(v, next[i], clamp(passed / (next[0] - last[0]), 0, 1))) : last;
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
    m.wheelAngle = lock(Math.abs(pace)) * steer;
    m.sway(dt, speed, (m.yaw - yaw) / (dt || 1) * pace);
    this.model.update(m, .55, false, still);
    if (!still) this.trail.update(dt, m, this.life);
  }

  dispose() {
    this.model.dispose();
    this.trail.dispose();
  }
}

export class Others {
  constructor() {
    this.rides = new Map();
    this.next = 0;
    this.wait = SOON * 4;
    // Leave the town while the page is hidden. A new network needs a new line.
    document.addEventListener('visibilitychange', () => this.hangUp());
    addEventListener('online', () => this.hangUp());
  }

  /** Show who rides in this year. Whoever was seen in the last one stays there. */
  visit(year, life) {
    this.clear();
    Object.assign(this, { year, life });
    this.ask(performance.now());
  }

  /** Once per frame, with one's own ride if there is one. */
  update(dt, now, riding, still) {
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
  }

  call(now) {
    let line;
    try { line = new WebSocket(address()); }
    catch { return this.lost(); } // no such port, or a browser without WebSockets
    this.line = line;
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

  /** Tell the others where one's own ride is, from its first movement until one gets off. */
  report(now, { motion: m, chosen }) {
    if (!m) {
      if (this.out) this.say({ ride: null });
      this.out = null;
      return;
    }
    if (!this.out && !m.speed && !m.turn) return;
    if (!this.out) this.since = now; // each ride has a clock of its own, so that nobody can link two of them
    const place = [round(m.x, 2), round(m.z, 2), round(angle(m.yaw), 4), round(m.speed, 2), round(m.steer, 2)];
    if (this.out && now - this.told < (place.join() === this.out ? REST : PACE)) return;
    this.out = place.join();
    this.told = now;
    this.say({ ride: [m.car ? chosen.actor.name : 'saddle', chosen.actor.own, Math.round(now - this.since), ...place] });
  }

  /** News of the rides that have moved and of those that are over, or just the year as an answer. */
  hear({ year, rides = [], gone = [] }, now) {
    this.heard = now;
    this.wait = SOON;
    if (year !== this.year) return; // from the town just left
    for (const [id, kind, own, ...report] of rides) {
      // A later version may tell more or less than this one knows how to draw.
      if (report.length !== 6 || !report.every(Number.isFinite)) continue;
      // Cars have changed since, and horses have gone.
      if (this.life.meet ? !RIGS[kind]?.car?.modern : kind !== 'auto' && kind !== 'saddle') continue;
      if (!this.rides.has(id)) this.rides.set(id, new Ride(this.life, kind, own, report));
      this.rides.get(id).hear(report, now);
    }
    for (const id of gone) this.part(id);
  }

  part(id) {
    this.rides.get(id)?.dispose();
    this.rides.delete(id);
  }

  clear() {
    for (const id of [...this.rides.keys()]) this.part(id);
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
    this.line = null;
    this.next = 0;
    line?.close();
    this.clear();
  }
}
