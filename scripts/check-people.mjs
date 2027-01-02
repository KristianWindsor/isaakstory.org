// The people, horses and wagons in the photographs move about until the camera comes. This runs the towns
// for a while and checks that nobody walks through anything or jumps, and that everybody is exactly on their
// mark when the camera arrives.
//   deno run --allow-read --allow-write --allow-env scripts/check-people.mjs [year ...]
import process from 'node:process';
import { data, withScripts } from './town-scripts.mjs';

const asked = process.argv.slice(2).map(Number), years = [1893, 1898, 1904, 1913, 1921].filter(y => !asked.length || asked.includes(y));
const canvas = () => { const painter = new Proxy({}, { get: (own, key) => own[key] ?? (key === 'measureText' ? s => ({ width: String(s).length * 10 }) : /ImageData$/.test(key) ? (...size) => { const [w, h] = size.slice(-2); return { data: new Uint8ClampedArray(w * h * 4 || 4), width: w, height: h }; } : () => ({ addColorStop() {} })), set: (own, key, value) => { own[key] = value; return true; } }); return { width: 1, height: 1, getContext: () => painter }; };
Object.assign(globalThis, { document: { createElement: canvas, getElementById: () => null }, matchMedia: () => ({ matches: false }) });

const faults = new Set(), fail = text => { if (faults.size < 40) faults.add(text); }, STEP = .05;
const count = { people: 0, wagons: 0, walkers: 0, arrivals: 0 };

await withScripts(async load => {
  const [{ Town }, { Life }, { Terrain }, { addPhotographers }, { rides }, { take }, { Surroundings }] = await Promise.all(['town.js', 'life.js', 'ground.js', 'photographs.js', 'traffic.js', 'mount.js', 'things.js'].map(load));
  const { views } = data('views'), skins = { color: null, relief: null, mean: [] }, terrain = new Terrain(data('terrain'));
  const { datedScenes } = await load('scenes.js');
  const place = { ...data('town'), looks: data('looks').buildings, continuity: data('continuity').buildings, scenes: datedScenes(data('scenes').scenes, views) };
  for (const year of years) for (const density of [1, .5]) {
    const survey = data(year), photos = views.filter(v => v.years.includes(year)), town = new Town(survey, place, terrain, skins), life = new Life(survey, place, terrain, town, skins, { density, photos });
    addPhotographers(life, photos);
    const { players, bustle } = life, here = `${year}${density < 1 ? ' on a phone' : ''}`, scenes = [...life.photographed.keys()];
    for (const photo of photos) {
      if (photo.inside || photo.elevated) continue;
      const [x, z] = (photo.cameras?.[year] ?? photo).position;
      const operator = life.photographers.children.find(p => p.userData.view === photo);
      if (operator?.position.x !== x || operator.position.z !== z || !life.posts.some(([a, b]) => a === x && b === z)) {
        fail(`${here}: misplaced photographer or tripod for ${photo.id}`);
      }
    }
    // Photographed cars can stand in the street even when the album is closed.
    for (const scene of place.scenes) if (scene.years.includes(year)) {
      for (const item of scene.things || []) if (item.kind === 'touring car' && life.inTraffic(...item.at)) {
        fail(`${here}: traffic passes through a car in ${scene.view}`);
      }
    }
    const names = new Map(players.list.map(p => [p, `${p.kind} ${p.index} of ${p.scene}`]));
    if (density === 1) { count.people += players.list.length; count.wagons += bustle.rigs.length; count.walkers += bustle.walkers.length; }
    const wagons = scenes.flatMap(s => life.photographed.get(s));
    const state = () => [...players.list.flatMap(p => [p.x, p.y, p.z, p.yaw, p.phase, p.stride, p.relax, p.look, p.nod, p.bow, p.lean]), ...wagons.flatMap(q => [q.x, q.z, q.dx, q.dz, ...q.m.elements]), ...bustle.walkers.flatMap(q => [q.x, q.z, q.dx, q.dz])];
    const same = (a, b) => a.every((n, i) => Object.is(n, b[i]) || Math.abs(n - b[i]) < 1e-9);
    const drawn = state();
    if (drawn.some(n => !Number.isFinite(n))) fail(`${here}: somebody has no place`);

    // `on` counts from the ground, so a change to the ground or to a floor leaves people in the air or up to their ankles in a step
    if (density === 1) {
      const placed = scenes.flatMap(view => { const s = place.scenes.find(q => q.view === view); return ['people', 'others', 'things'].flatMap(k => (s[k] || []).filter(o => o.on > 0 && !o.seated && (o.building || o.on < 3)).map(o => ({ view, o, benches: (s.things || []).filter(b => b !== o && b.kind === 'bench') }))); });
      for (const q of placed) if (q.o.positions?.[year]) q.o = { ...q.o, at: q.o.positions[year] };
      const above = new Map(placed.map(q => [q, []]));
      for (const { geometry } of town.children) if (geometry?.index) {
        const { array: p } = geometry.attributes.position, { array: index } = geometry.index;
        for (let i = 0; i < index.length; i += 3) {
          const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
          if (Math.abs(d) > 1e-6) for (const q of placed) {
            const [x, z] = q.o.at, u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
            if (u >= 0 && v >= 0 && u + v <= 1) above.get(q).push(u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1] - life.h(x, z));
          }
        }
      }
      for (const [{ view, o, benches }, floors] of above) if (!benches.some(b => { const a = b.heading * Math.PI / 180, x = o.at[0] - b.at[0], z = o.at[1] - b.at[1]; return Math.abs(x * Math.cos(a) + z * Math.sin(a)) < b.long / 2 + 1 && Math.abs(z * Math.cos(a) - x * Math.sin(a)) < 1.5; })) {
        const floor = Math.max(...floors.filter(h => h < o.on + 1.5), 0); // the top step, not one hidden under it
        if (!(Math.abs(floor - o.on) < .16)) fail(`${here}: ${o.who || o.kind} at ${o.at} of ${view} should stand ${floor.toFixed(2)} feet up, not ${o.on}`);
        count.footings = (count.footings || 0) + 1;
      }
    }

    // Time standing still, for whoever asks for less motion
    life.update(0, 5, { x: 0, z: 0 });
    if (!same(drawn, state())) fail(`${here}: something moves without time passing`);

    /** Is this place inside a wagon or its team? */
    const inWagon = (q, x, z) => {
      const a = x - q.x, b = z - q.z, along = a * q.dx + b * q.dz;
      if (Math.abs(b * q.dx - a * q.dz) >= 2.2) return false;
      // A saddle horse is centered on its mark. A buggy has one horse
      // 6.4 feet ahead of the seat. Both are shorter than a farm team.
      if (q.name === 'saddle') return Math.abs(along) < 4;
      if (q.name === 'buggy') return along > -3.5 && along < 10.5;
      return q.name === 'idle' ? Math.abs(along) < 5 : Math.abs(along - 3.7) < 9.6;
    };
    const close = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    let last = null;
    const watch = (hurry, crowded) => {
      const now = new Map([...players.list, ...wagons, ...bustle.walkers].map(p => [p, [p.x, p.z, p.yaw ?? Math.atan2(p.dz, p.dx)]]));
      if (last) for (const [p, [x, z, yaw]] of now) {
        const [a, b, was] = last.get(p), turn = Math.abs(Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was))), far = Math.hypot(x - a, z - b) / STEP;
        if (far > hurry * (p.rig || wagons.includes(p) ? 1.5 : 1)) fail(`${here}: ${names.get(p) || p.name} moves at ${far.toFixed(1)} feet per second`);
        if (turn > .45) fail(`${here}: ${names.get(p) || p.name} spins round by ${turn.toFixed(1)} in a moment`);
      }
      last = now;
      if (!crowded) return;
      for (const p of players.list) {
        if (p.rig || p.y - life.h(p.x, p.z) > 3.5 || Math.hypot(p.x - p.mark.x, p.z - p.mark.z) < .3) continue;
        if (!p.building && !p.stroll && p.on > .8) fail(`${here}: ${names.get(p)} steps off into the air`);
        if (!p.building && life.site.at(p.x, p.z, true)) fail(`${here}: ${names.get(p)} walks into a building at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        for (const q of wagons) if (inWagon(q, p.x, p.z)) fail(`${here}: ${names.get(p)} walks into a wagon at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        for (const o of players.groups.get(p.scene)) if (o !== p && !o.stroll && !o.rig && close(o, p) < Math.min(.95, Math.hypot(o.mark.x - p.mark.x, o.mark.z - p.mark.z) * .8)) fail(`${here}: ${names.get(p)} and ${names.get(o)} bump into each other`);
      }
      for (const q of bustle.walkers) for (const w of wagons) if (inWagon(w, q.x, q.z)) fail(`${here}: somebody of the town walks into a wagon at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
      for (const [i, q] of wagons.entries()) if (q.course) for (const [j, o] of wagons.entries()) if (i !== j && close(o, q) < 32) for (const u of [-5, 0, 6, 12.5]) for (const v of [-2, 2]) if (o.name !== 'idle' && inWagon(o, q.x + q.dx * u - q.dz * v, q.z + q.dz * u + q.dx * v) && !(inWagon(o.mark || o, 1e6, 0))) fail(`${here}: wagons ${i} and ${j} run into each other`);
    };

    // The town goes about its business, with a visitor somewhere out of the way
    const eye = { x: 5000, z: 5000 };
    for (let t = 0; t < (density < 1 ? 20 : 90); t += STEP) { life.update(STEP, 5, eye); watch(4.6, Math.round(t / STEP) % 4 === 0); }
    if (players.list.some(p => p.spots?.length) && same(drawn, state())) fail(`${here}: nobody moves`);

    // Every photograph, reached in different times
    for (const scene of scenes) for (const time of density < 1 ? [4] : [1.2, 4, 9]) {
      const punctual = life.punctual(scene, time), group = players.groups.get(scene) || [], rigs = life.photographed.get(scene);
      last = null;
      watch(0, false);
      for (let t = time; t > 1e-9; t -= STEP) { life.update(STEP, 5, eye, { scene, left: t }); if (punctual) watch(9.5, false); }
      life.update(STEP, 5, eye, { scene, left: 0 });
      if (punctual) watch(9.5, false);
      for (const p of group) {
        const off = p.rig ? 0 : Math.max(Math.abs(p.x - p.mark.x), Math.abs(p.y - p.mark.y), Math.abs(p.z - p.mark.z), Math.abs(p.yaw - p.mark.yaw));
        if (off > 1e-6 || [p.stride, p.relax, p.look, p.nod, p.bow, p.lean].some(Boolean)) fail(`${here}: ${names.get(p)} isn't on the mark after ${time} seconds`);
        if (p.rig && Math.hypot(p.x - p.mark.x, p.y - p.mark.y, p.z - p.mark.z) > 1e-3) fail(`${here}: ${names.get(p)} has shifted on the wagon`);
      }
      for (const [i, q] of rigs.entries()) if (q.mark && Math.hypot(q.x - q.mark.x, q.z - q.mark.z) + Math.abs(q.dx - q.mark.dx) + Math.abs(q.dz - q.mark.dz) > 1e-6) fail(`${here}: wagon ${i} of ${scene} isn't on its mark after ${time} seconds`);
      const held = state();
      for (let i = 0; i < 20; i++) life.update(STEP, 5, eye, { scene, left: 0 });
      if (!same(held, state())) fail(`${here}: something moves while ${scene} is open`);
      count.arrivals++;
      last = null;
      watch(0, false);
      for (let t = 0; t < 12; t += STEP) { life.update(STEP, 5, eye); watch(4.6, false); }
    }

    // The camera turns back soon after it has set off for somewhere else. viewfinder.js gives it more time if somebody needs it.
    for (const scene of scenes) for (const out of [.5, 1.5, 2.5]) {
      for (const left of [1, 0]) life.update(STEP, 5, eye, { scene, left });
      last = null;
      watch(0, false);
      for (let t = 0; t < out; t += STEP) { life.update(STEP, 5, eye, { scene: 'elsewhere', left: 4 - t }); watch(4.6, false); }
      let time = 1.4;
      while (time < 6 && !life.punctual(scene, time)) time += .2;
      if (time >= 6) fail(`${here}: somebody at ${scene} can't get back in time`);
      else for (let t = time; t > 1e-9; t -= STEP) { life.update(STEP, 5, eye, { scene, left: t }); watch(9.5, false); }
      count.back = Math.max(count.back || 0, time);
    }

    // Flying debris has to find the wagons where they are now, not where they stood when the crash began.
    const around = new Surroundings(life);
    for (let t = 0; t < 30; t += STEP) life.update(STEP, 5, eye);
    for (const [i, q] of wagons.entries()) if (q.course && ![...around.near(q.x, q.z, 2)].some(([thing, moves]) => thing === q && moves)) fail(`${here}: a crash doesn't find wagon ${i}`);

    // A wagon on its round stops for a rider in its way, though the camera is farther back and higher up.
    const round = wagons.find(q => q.course && !q.course.up);
    if (round) {
      for (let t = 0; t < 90 && !(round.speed > 2); t += STEP) life.update(STEP, 5, eye);
      const rider = { x: round.x + round.dx * 22, z: round.z + round.dz * 22 };
      for (let t = 0; t < 20; t += STEP) life.update(STEP, 20, eye, null, rider);
      if (round.speed || close(round, rider) < 9) fail(`${here}: a wagon drives into a rider`);
    }

    // A ride knocks the baby carriage away. Whoever walked with it stops, and still poses for the photograph.
    const carriage = players.list.find(p => p.stroll && !p.person);
    if (carriage) {
      const { stroll, scene } = carriage, party = players.groups.get(scene).filter(p => p.stroll && p.person);
      for (let t = 0; t < 60 && !(stroll.s > 5 && stroll.speed > 2); t += STEP) life.update(STEP, 5, eye);
      carriage.flying = true;
      for (let t = 0; t < 3; t += STEP) life.update(STEP, 5, eye);
      const before = party.map(p => [p.x, p.z, p.phase]);
      for (let t = 0; t < 3; t += STEP) life.update(STEP, 5, eye);
      if (party.some((p, i) => [p.x, p.z, p.phase].some((n, k) => n !== before[i][k]))) fail(`${here}: the women walk on without their carriage`);
      for (const left of [3, 2, 1, 0]) life.update(STEP, 5, eye, { scene, left });
      if (party.some(p => close(p, p.mark) > 1e-6)) fail(`${here}: the women miss their marks without their carriage`);
      carriage.flying = false;
    }

    // A visitor rides off on a horse while its wagon is away from its mark. Whoever stands on the wagon stays on it.
    const carried = players.list.find(p => p.rig?.course?.total > 8 && rides(life).some(r => r.actor === p.rig)); // nobody rides an ox
    if (carried) {
      const { rig, scene } = carried, from = [carried.x - rig.x, carried.z - rig.z];
      for (let t = 0; t < 60 && close(rig, rig.mark) < 3; t += STEP) life.update(STEP, 5, eye);
      const ride = rides(life).find(r => r.actor === rig);
      if (!ride || close(rig, rig.mark) < 3) fail(`${here}: no wagon to take a horse from`);
      else {
        take(life, ride);
        const { x, z } = rig;
        for (const left of [2, 1, 0]) life.update(STEP, 5, eye, { scene, left });
        if (close(rig, { x, z }) > 1e-6 || Math.hypot(carried.x - rig.x, carried.z - rig.z) > Math.hypot(...from) + .5) fail(`${here}: ${names.get(carried)} doesn't stay on the wagon`);
        count.taken = (count.taken || 0) + 1;
      }
    }
    life.dispose?.();
  }
});
if (faults.size) { console.error([...faults].join('\n')); process.exit(1); }
console.log(`Followed ${count.people} people and things from the photographs, ${count.wagons} of their wagons and ${count.walkers} townspeople. Everybody was in place at ${count.arrivals} arrivals${count.taken ? `, and nobody fell off a wagon that lost a horse` : ''}.`);
