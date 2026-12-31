// Two visitors of /eureka/ see each other ride. This tests the page's side without a browser: the clock, the network
// and the service are stand-ins, so that every delay is known. scripts/check-multiplayer.php tests the real service,
// and scripts/check-shared-crashes.mjs the buildings that visitors knock over together.
import { withScripts } from './town-scripts.mjs';

let clock = 0;
const lines = [], events = {}, listen = (type, use) => { (events[type] ??= []).push(use); };
class Line {
  constructor(address) { Object.assign(this, { address, readyState: 0, said: [], answers: true }); lines.push(this); }
  send(text) {
    const message = JSON.parse(text);
    this.said.push(message);
    if (message.year && this.answers) this.hear({ year: message.year });
    this.relay?.(message);
  }
  close() { if (this.readyState < 2) this.readyState = 2; }
  open() { this.readyState = 1; this.onopen(); }
  hear(news) { this.onmessage({ data: JSON.stringify(news) }); }
  end() { this.readyState = 3; this.onclose(); }
}
const globals = { performance: { now: () => clock }, WebSocket: Line, document: { hidden: false, addEventListener: listen }, addEventListener: listen, innerHeight: 800, devicePixelRatio: 1,
  location: { protocol: 'http:', hostname: 'localhost', port: '8000' } };
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
Math.random = () => .5;

function check(pass, message) {
  if (!pass) throw new Error(message);
}

await withScripts(async load => {
  const [{ Others }, { Motion }, { Life }, { MODELS }, { BufferGeometry, Group, MeshBasicMaterial }] =
    await Promise.all(['others.js', 'motion.js', 'modern/life.js', 'modern/cars.js', 'three.js'].map(load));
  const FRAME = 1000 / 60, ON_FOOT = {}, OPEN = () => true;
  const town = (year, rest) => ({ survey: { year }, plain: new MeshBasicMaterial(), moving: new Group(), h: (x, z) => x * .01 + z * .02, add(...parts) { this.moving.add(...parts); }, casting: [], casts(mesh) { this.casting.push(mesh); }, ...rest });
  const drive = (car = true) => ({ motion: new Motion({ x: 0, z: 0, dx: 1, dz: 0, car }), chosen: { actor: { name: car ? 'auto' : 'grain', own: 0x995435 } } });
  /** Let time pass, frame by frame. */
  function pass(seconds, frame) {
    for (let i = 0; i < Math.round(seconds * 60); i++) { clock += FRAME; frame(clock, i); }
  }
  function visit(year = 1913, life = town(year)) {
    const others = new Others();
    others.visit(year, life);
    others.update(0, clock, ON_FOOT);
    return [others, lines.at(-1), life];
  }

  // The first words, and where they go
  const [solo, line] = visit();
  check(line.address === 'ws://localhost:9000/eureka/live' && !line.said.length, 'A preview keeps the service 1,000 ports higher');
  line.open();
  check(JSON.stringify(line.said) === '[{"year":1913}]', 'Say which year this is');
  location = { protocol: 'https:', hostname: 'isaakstory.org', port: '' };
  visit();
  check(lines.at(-1).address === 'wss://isaakstory.org/eureka/live', 'The site itself has the service beside it');

  // One's own ride is reported from its first movement until one gets off
  const own = drive(), reports = () => line.said.splice(0).filter(m => 'ride' in m);
  const ride = (others, riding, input, seconds) => pass(seconds, now => { riding.motion.update(FRAME / 1000, { drive: 0, steer: 0, ...input }, OPEN, 0); others.update(FRAME / 1000, now, riding); });
  ride(solo, own, {}, 3);
  check(!reports().length, 'Nobody has set off yet');
  ride(solo, own, { drive: 1, steer: 1 }, 5);
  let told = reports();
  const m = own.motion, [kind, color, time, x, z, yaw, speed, steer] = told.at(-1).ride;
  check(told.length >= 48 && told.length <= 52, 'Report ten times a second: ' + told.length);
  check(kind === 'auto' && color === 0x995435 && told[0].ride[2] === 0 && Number.isInteger(time) && time > 4850 && time <= 5000, 'Kind, color and the time since it set off: ' + time);
  check(Math.hypot(x - m.x, z - m.z) < 6 && Math.cos(yaw - m.yaw) > .98 && Math.abs(speed - m.speed) < 2 && steer === 1, 'and the place');
  check(Math.abs(m.yaw) > 4 && told.every(({ ride }) => Math.abs(ride[5]) <= 3.1416), 'A heading stays a heading after a full circle');
  ride(solo, own, { brake: true }, 4);
  reports();
  ride(solo, own, {}, 10);
  told = reports();
  check(told.length >= 9 && told.length <= 11 && told.at(-1).ride[6] === 0, 'A ride that stands is reported once a second: ' + told.length);
  pass(1, now => solo.update(FRAME / 1000, now, ON_FOOT));
  check(JSON.stringify(reports()) === '[{"ride":null}]', 'Say once that the ride is over');
  ride(solo, drive(false), { drive: 1 }, .1);
  check(reports()[0].ride.slice(0, 3).join() === `saddle,${0x995435},0`, 'The next ride has nothing in common with the last one');

  // A network between two pages, which keeps the order but not the pace. `hold` stops it until then. The rider's
  // clock may run too fast, `haste` times.
  function connect(delay, haste = 1) {
    const [a, from] = visit(), [b, to] = visit(), mail = [];
    const post = news => mail.push({ at: Math.max(mail.at(-1)?.at ?? 0, clock + delay()), news: { year: 1913, ...news } });
    from.relay = ({ ride }) => { if (ride) post({ rides: [[7, ...ride.slice(0, 2), ride[2] * haste, ...ride.slice(3)]], gone: [] }); };
    to.relay = () => post({});
    to.answers = false;
    from.open();
    to.open();
    return { a, b, hold: 0, deliver(most = Infinity) { while (most-- && mail[0]?.at <= clock && clock >= this.hold) to.hear(mail.shift().news); } };
  }
  // The same course for a car and a horse, over a good and a bad network
  let seed = 1;
  const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [car, delay, late, far] of [[true, () => 20, 300, .3], [false, () => 20, 300, .3], [true, () => 40 + 110 * chance() ** 2, 420, .3]]) {
    const net = connect(delay), riding = drive(car), was = [], shown = [];
    const circle = { drive: 1, steer: 1 }, brake = { brake: true };
    const course = i => [{ drive: 1 }, circle, circle, circle, { drive: 1, steer: -1, boost: true }, { drive: 1 }, { brake: true, steer: 1 }, { drive: -1 }, { drive: 1, steer: -1 }, brake, brake][Math.floor(i / 90)];
    pass(16.5, (now, i) => {
      riding.motion.update(FRAME / 1000, { drive: 0, steer: 0, ...course(i) }, OPEN, 0);
      net.a.update(FRAME / 1000, now, riding);
      net.deliver();
      net.b.update(FRAME / 1000, now, ON_FOOT);
      was.push({ ...riding.motion });
      const seen = net.b.rides.get(7)?.motion;
      if (seen) shown.push({ i, ...seen });
    });
    // Where along the way that the rider took is the ride shown, and how far beside it?
    const name = car ? 'car' : 'horse', delays = [], misses = [];
    for (const s of shown.slice(20)) {
      let near = Infinity, ago = 0;
      for (let k = s.i; k > Math.max(0, s.i - 60); k--) {
        const p = was[k - 1], q = was[k], dx = q.x - p.x, dz = q.z - p.z, t = Math.min(1, Math.max(0, ((s.x - p.x) * dx + (s.z - p.z) * dz) / (dx * dx + dz * dz || 1)));
        const off = Math.hypot(p.x + dx * t - s.x, p.z + dz * t - s.z);
        if (off < near) [near, ago] = [off, s.i - k + 1 - t];
      }
      misses.push(near);
      if (Math.abs(s.speed) > 20) delays.push(ago * FRAME);
    }
    const slow = Math.max(...delays), off = Math.max(...misses);
    check(slow < late, `The ${name} is shown up to ${slow.toFixed(0)} ms late`);
    check(off < far, `The ${name} is shown up to ${off.toFixed(2)} feet beside its path`);
    for (let k = 1; k < shown.length; k++) {
      const p = shown[k - 1], q = shown[k], step = Math.hypot(q.x - p.x, q.z - p.z) * 60, most = Math.max(...was.slice(Math.max(0, q.i - 45), q.i).map(w => Math.hypot(w.speed, w.side, w.turn * 5)));
      check(step < most * 1.25 + 3, `The ${name} jumps at ${step.toFixed(0)} feet per second in frame ${q.i} instead of ${most.toFixed(0)}`);
      check(Math.abs(q.yaw - p.yaw) * 60 < 4, `The ${name} spins around in frame ${q.i}`);
    }
    const velocity = shown.slice(1).map((q, k) => [(q.x - shown[k].x) * 60, (q.z - shown[k].z) * 60]);
    const jolt = Math.max(...velocity.slice(1).map(([u, v], k) => Math.hypot(u - velocity[k][0], v - velocity[k][1])));
    check(jolt < 4, `The ${name} jolts by ${jolt.toFixed(1)} feet per second between two frames`);
    const end = shown.at(-1), last = was.at(-1);
    check(Math.hypot(end.x - last.x, end.z - last.z) < .02 && Math.abs(Math.sin(end.yaw - last.yaw)) < .001 && end.speed === 0, `The ${name} comes to rest where it stands`);
    check(car ? end.travel > 100 && Math.abs(end.travel - last.travel) < 4 : end.gait.name === 'Walk' && shown.some(s => s.gait.name === 'Gallop'), `The ${name} moves its wheels or legs`);
  }

  // A ride drives up, stands for a while and sets off again. The network stops for some seconds, once while it rides
  // and once while it stands. The ride goes on a little, waits and catches up without a leap
  const stall = (from, seconds) => {
    const net = connect(() => 20), riding = drive(), was = [], seen = [];
    pass(15, (now, i) => {
      if (i === from) net.hold = now + seconds * 1000;
      riding.motion.update(FRAME / 1000, { drive: Number(i < 30 || i > 290), steer: 0, brake: i >= 30 && i <= 290 }, OPEN, 0);
      net.a.update(FRAME / 1000, now, riding);
      net.deliver();
      net.b.update(FRAME / 1000, now, ON_FOOT);
      was.push(riding.motion.x);
      seen.push(net.b.rides.get(7)?.motion.x);
    });
    const steps = seen.slice(1).map((v, i) => (v - seen[i]) * 60), left = was.at(-1) - seen.at(-1);
    check(steps.slice(20).every(v => v > -.1 && v < 56 * 4.2), 'Never go back or leap: ' + Math.max(...steps.slice(20)).toFixed(0));
    check(left < 30, 'Catch up within a few seconds: ' + left);
    return { was, seen, steps };
  };
  const { was, seen, steps } = stall(480, 3);
  check(seen.slice(290, 480).every((v, i) => v >= was[290 + i - 15] - .01), 'Set off without a further delay');
  check(steps.slice(530, 650).every(v => v < .1), 'Wait for news');
  stall(270, 2);

  // A clock that runs twenty times too fast doesn't fill the memory
  const hasty = connect(() => 20, 20), fast = drive();
  pass(20, now => {
    fast.motion.update(FRAME / 1000, { drive: 1, steer: 1 }, OPEN, 0);
    hasty.a.update(FRAME / 1000, now, fast);
    hasty.deliver();
    hasty.b.update(FRAME / 1000, now, ON_FOOT);
  });
  check(hasty.b.rides.get(7).reports.length < 100, 'Reports pile up: ' + hasty.b.rides.get(7).reports.length);

  // The page freezes while it builds the town of another year, and again a little later. A slow phone draws only two
  // frames a second. Reports pile up each time, and a frame may be drawn after the first of them. They don't make
  // the ride late
  const late = (net, draws) => {
    const racer = drive(), was = [], ago = [];
    pass(8, (now, i) => {
      racer.motion.update(FRAME / 1000, { drive: 1, steer: 0 }, OPEN, 0);
      net.a.update(FRAME / 1000, now, racer);
      was.push(racer.motion.x);
      if (!draws(i)) return;
      net.deliver(net.drawn ? Infinity : 2); // the year and the first report
      net.b.update(Math.min(.1, (now - (net.drawn ?? now - FRAME)) / 1000), now, ON_FOOT);
      net.drawn = now;
      const x = net.b.rides.get(7)?.motion.x;
      if (x !== undefined) ago[i] = (i - was.findLastIndex(w => w <= x + .01)) * FRAME;
    });
    return ago;
  };
  const frozen = late(connect(() => 20), i => i >= 150 && (i < 300 || i >= 390));
  check(Math.max(...frozen.slice(151, 300)) < 300, 'After a freeze the ride is late by ' + Math.max(...frozen.slice(151, 300)).toFixed(0) + ' ms');
  check(Math.max(...frozen.slice(400)) < 700, 'After another one by ' + Math.max(...frozen.slice(400)).toFixed(0) + ' ms');
  const slow = late(connect(() => 20), i => i % 30 === 0).filter(v => v !== undefined).slice(4);
  check(Math.max(...slow) < 900, 'With two frames a second the ride is late by ' + Math.max(...slow).toFixed(0) + ' ms');

  // News of rides, and of other years
  const [others, far, life] = visit(), parts = () => life.moving.children.length;
  const at = (id, kind = 'auto', time = 1000) => [id, kind, 1, time, 5, 6, 0, 0, 0, 0, 0];
  far.open();
  far.hear({ year: 1913, rides: [at(1), at(2, 'saddle')], gone: [] });
  far.hear({ year: 1913, rides: [at(1, 'auto', 2000)], gone: [] });
  others.update(FRAME / 1000, clock, ON_FOOT);
  check(others.rides.size === 2 && parts() === 4 && others.rides.get(1).motion.x === 5, 'A car and a horse, each with its trail, also after two reports at once');
  check(life.casting.length === 8, 'The bodies, the riders and four wheels throw a shadow');
  far.hear({ year: 1913, rides: [at(3)], gone: [1] });
  check([...others.rides.keys()].join() === '2,3' && parts() === 4, 'One sets off and one stops');
  pass(4, now => others.update(FRAME / 1000, now, ON_FOOT));
  far.hear({ year: 1913, rides: [at(3)], gone: [] });
  pass(2, now => others.update(FRAME / 1000, now, ON_FOOT));
  check([...others.rides.keys()].join() === '3' && parts() === 2, 'Nobody stands around whom one hears nothing more of');
  far.hear({ year: 1921, rides: [at(4)], gone: [3] });
  far.hear({ year: 1913, rides: [at(5, 'k5'), at(6, 'grain'), at(7, 'toString')], gone: [] });
  check([...others.rides.keys()].join() === '3', 'No news from elsewhere, and no ride that this year doesn’t have');
  const odd = [[4, 'auto', 1, 1000], [...at(4), 9], ...[3, 4, 5, 6, 7, 8, 9, 10].map(i => Object.assign(at(4), { [i]: i % 2 ? null : '7' }))];
  far.hear({ year: 1913, rides: [...odd, ...odd.map(([, ...rest]) => [3, ...rest])], gone: [] });
  pass(1, now => others.update(FRAME / 1000, now, ON_FOOT));
  const { x: east, z: south, yaw: heading } = others.rides.get(3).motion;
  check(others.rides.size === 1 && east === 5 && south === 6 && heading === 0, 'A ride told in another way does no harm');
  const { error } = console;
  console.error = () => {};
  others.rides.get(3).update = () => { throw new Error('as a test'); };
  others.update(FRAME / 1000, clock, ON_FOOT);
  console.error = error;
  check(!others.rides.size && !parts() && !life.casting.length, 'A ride that fails is taken out of the town, its shadow too, and the town goes on');
  far.hear({ year: 1913, rides: [at(3)], gone: [] });
  const fleet = { kind: name => ({ spec: MODELS[name], body: new BufferGeometry(), wheel: new BufferGeometry(), material: new MeshBasicMaterial() }) };
  const modern = town(2026, { fleet, meet: Life.prototype.meet, paved: () => true });
  far.said.length = 0;
  far.answers = false;
  others.visit(2026, modern);
  check(!others.rides.size && !parts() && JSON.stringify(far.said) === '[{"year":2026}]', 'Another year, and nobody comes along');
  far.hear({ year: 1913, rides: [at(3)], gone: [] });
  far.hear({ year: 2026, rides: [at(8, 'auto'), at(9, 'saddle'), at(10, 'k5')], gone: [] });
  check([...others.rides.keys()].join() === '10' && modern.moving.children.length === 3, 'Only cars of today in 2026, each with its shade and trail');
  others.update(0, clock, ON_FOOT);
  const wheels = () => others.rides.get(10).model.wheels.instanceMatrix.array.join(), rest = wheels();
  far.hear({ year: 2026, rides: [[10, 'k5', 1, 1500, 5, 0, 0, 12, 0, 0, 0]], gone: [] });
  pass(.7, now => others.update(FRAME / 1000, now, ON_FOOT));
  check(wheels() !== rest && !fleet.ride, 'They turn their wheels, and one’s own traffic doesn’t stop for them');

  // The line breaks. Everyone else is gone until it's back, and one's own ride goes on
  const count = lines.length, rider = drive();
  ride(others, rider, { drive: 1 }, 1);
  far.end();
  check(!others.rides.size && !modern.moving.children.length, 'Nobody is left standing in the street');
  ride(others, rider, { drive: 1 }, .9);
  check(lines.length === count, 'Not at once');
  ride(others, rider, { drive: 1 }, .2);
  check(lines.length === count + 1, 'but after a second');
  lines.at(-1).open();
  ride(others, rider, { drive: 1 }, .1);
  check(lines.at(-1).said[0].year === 2026 && lines.at(-1).said[1].ride[0] === 'auto', 'Say the year again, then the ride');
  lines.at(-1).end();

  // No service at all: a few tries, then hardly any
  const tries = [lines.length];
  for (let i = 0; i < 10; i++) {
    pass(60, now => { others.update(FRAME / 1000, now, ON_FOOT); if (lines.at(-1).readyState === 0) lines.at(-1).end(); });
    tries.push(lines.length);
  }
  check(tries[1] - tries[0] <= 6 && tries[10] - tries[4] <= 4, 'Don’t bother the site: ' + tries);

  // A line that no longer answers, a hidden page and another network
  others.wait = 1000;
  events.online.at(-1)();
  others.update(0, clock, ON_FOOT);
  const quiet = lines.at(-1);
  quiet.open();
  pass(31, now => others.update(FRAME / 1000, now, ON_FOOT));
  check(quiet.said.length === 3 && quiet.readyState === 1, 'Ask again every 15 seconds');
  quiet.answers = false;
  pass(24, now => others.update(FRAME / 1000, now, ON_FOOT));
  check(quiet.readyState === 2 && others.line !== quiet, 'and hang up if nobody answers');
  pass(2, now => others.update(FRAME / 1000, now, ON_FOOT));
  const back = lines.at(-1);
  check(back !== quiet, 'Then try again');
  back.open();
  document.hidden = true;
  events.visibilitychange.at(-1)();
  pass(60, now => others.update(FRAME / 1000, now, ON_FOOT));
  check(back.readyState === 2 && lines.at(-1) === back, 'A hidden page leaves the town');
  document.hidden = false;
  events.visibilitychange.at(-1)();
  others.update(0, clock, ON_FOOT);
  check(lines.at(-1) !== back, 'and comes back at once');
  back.onmessage({ data: '{"year":2026,"rides":[[11,"k5",1,1,1,1,1,1,1,0,0]]}' });
  check(!others.rides.size, 'An old line has nothing more to say');

  // A browser that won’t even try doesn’t stop the town
  WebSocket = null;
  const [alone] = visit();
  pass(5, now => alone.update(FRAME / 1000, now, rider));
  check(!alone.line && alone.next > clock, 'Go on alone, and try again later');
});
console.log('Checked that visitors of Eureka see each other ride, over good and bad networks and without one.');
