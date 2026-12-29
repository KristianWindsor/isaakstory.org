// One survey as a standing town: every mapped building and work, split into blocks so that only what is in view is drawn.
import * as THREE from 'three';
import { Mesher, centroid, bounds, area, inside } from './kit.js';
import { Builder, wallHeight } from './buildings.js';
import { comparison, settle } from './continuity.js';
import { works } from './works.js';
import { Signs } from './signs.js';
import { TownMaterial, depthMaterial, stateTexture } from './materials.js';
import { buildCemetery } from './cemetery.js';

export class Town extends THREE.Group {
  constructor(survey, town, terrain, skins, trades = { Builder, works }) {
    super();
    const ground = (x, z) => terrain.height(x, z), n = survey.buildings.length, cells = new Map(),
      older = town.scenes.filter((s) => s.years.includes(survey.year)).flatMap((s) => (s.before || []).map((b) => ({ ...b, view: s.view }))), signs = new (trades.Signs || Signs)();
    for (const b of survey.buildings) b.year = survey.year;
    settle(survey, town.continuity);
    this.survey = survey; this.year = survey.year; this.state = stateTexture(n + older.length);
    const mesher = (x, z) => { const k = Math.floor((x + 2000) / 700) * 100 + Math.floor((z + 2000) / 700); if (!cells.has(k)) cells.set(k, new Mesher(40000)); return cells.get(k); };
    const builder = new trades.Builder(null, survey, ground, signs, town.looks); builder.streets = town.streets.filter((s) => s.since <= survey.year).flatMap((s) => s.lines.map((line) => ({ line })));
    // Preserve the contiguous vertex range of each building in the batch.
    this.ranges = [];
    survey.buildings.forEach((b, i) => {
      const look = town.looks[b.id], shared = comparison(b, survey.year, town.looks);
      const [x, z] = centroid(b.parts[0].poly); builder.m = mesher(x, z); builder.m.id = i + 1; builder.index = i;
      const start = builder.m.n, firstIndex = builder.m.m;
      try { builder.raise(b, shared); } catch (e) { console.error('Could not raise', b.id, e); }
      this.ranges.push({ cell: builder.m, start, count: builder.m.n - start, firstIndex, indices: builder.m.m - firstIndex });
      const measured = b.tower && look?.measured?.years.includes(survey.year) ? look.measured : null; b.crown = measured?.top ?? b.tower?.top;
      const top = measured?.top ?? Math.max(...b.parts.map((p) => (p.porch ? 9 : wallHeight(b, p)))) + (b.tower ? b.tower.top - b.eaves : 7);
      this.state.image.data[(i + 1) * 4 + 3] = ground(x, z) - 1; b.spot = { x, z, y: ground(x, z), top, view: shared?.view ?? b._view };
      // Frame the photographed elevation, including spires and stacks
      // above the survey's wall height. Leave the plan coordinates alone.
      const viewFrom = look?.jubilee?.years.includes(survey.year) ? look.jubilee.viewFrom
        : look?.marketFront?.[survey.year] || look?.ridgeWithCupola?.includes(survey.year) ? look.viewFrom : null;
      if (viewFrom != null) b.spot.yaw = Math.PI * (1 - viewFrom / 180);
      if (viewFrom != null || shared) {
        for (let v = start; v < builder.m.n; v++) {
          b.spot.top = Math.max(b.spot.top, builder.m.pos[v * 3 + 1] - b.spot.y);
        }
      }
    });
    // What stood there when a photograph was taken, seen only while it is open. The maps don't show these in this year.
    const smoke = builder.smoke.length;
    older.forEach((b, i) => {
      const [x, z] = centroid(b.parts[0].poly), id = n + i + 1;
      builder.m = mesher(x, z); builder.m.id = id; builder.index = id - 1; builder.looks = { ...town.looks, [b.id]: b.look };
      builder.raise({ ...b, year: survey.year });
      this.state.image.data.set([1, 0, 1, ground(x, z) - 1], id * 4);
    });
    builder.smoke.length = smoke; builder.looks = town.looks;
    // Buildings that change with a photograph: those it lacks go, those it shows come.
    this.parted = town.scenes.filter((s) => s.years.includes(survey.year)).flatMap((s) => (s.without || []).map((id) => ({ view: s.view, index: survey.buildings.findIndex((b) => b.id === id) })))
      .filter((q) => q.index >= 0).concat(older.map((b, i) => ({ view: b.view, index: n + i, older: true })));
    // Low orbits must clear tall elevator heads as well as ordinary rooflines.
    for (const item of builder.site.items) item.top = survey.buildings[item.index].spot.top;
    const extra = new Mesher(60000), cuts = trades.works(extra, survey, ground, builder.site, town.looks, signs); cells.set('works', extra);
    // Keep the cemetery in its own batch so a view in town can cull it.
    const yard = survey.year >= 1898 && new Mesher(survey.year === 2026 ? 60000 : 14000);
    const memorials = yard && buildCemetery(yard, survey.year, ground, signs);
    if (yard) cells.set('cemetery', yard);
    signs.texture.needsUpdate = true; this.state.needsUpdate = true; this.site = builder.site; this.smoke = builder.smoke; this.levels = builder.levels;
    this.material = new TownMaterial(trades.skins || skins, this.state, signs.texture, false, trades.matter); this.depth = depthMaterial(this.state); this.triangles = 0;
    for (const m of cells.values()) {
      if (!m.m) continue;
      const mesh = new THREE.Mesh(m.geometry(), this.material);
      mesh.customDepthMaterial = this.depth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.geometry.computeBoundingSphere();
      this.triangles += m.m / 3;
      this.add(mesh);
      m.mesh = mesh;
    }
    this.things = cuts.on(extra.mesh); // what stands about and can be knocked loose
    if (yard) this.things.push(...memorials.on(yard.mesh));
    for (const range of this.ranges) {
      range.mesh = range.cell.mesh;
      delete range.cell;
    }
  }
  set(i, key, value) { const d = this.state.image.data, k = (i + 1) * 4 + { rise: 0, glow: 1, fade: 2 }[key]; if (d[k] !== value) { d[k] = value; this.state.needsUpdate = true; } }
  /** Fade out what the open photograph lacks and fade in what it shows. A town that has just been built starts that way.
   *  True when a shadow has come or gone, see depthMaterial. */
  arrange(view, step = 1) {
    let moved = false;
    for (const q of this.parted) {
      const goal = (q.view === view) === !!q.older ? 0 : 1, now = q.fade ?? +!!q.older;
      if (goal === now) continue;
      q.fade = this.arranged ? now + Math.sign(goal - now) * Math.min(step, Math.abs(goal - now)) : goal;
      this.set(q.index, 'fade', q.fade);
      if (now > .5 !== q.fade > .5) moved = true;
    }
    this.arranged = true;
    return moved;
  }
  /** First building hit by a ray; tested against the mapped plans, not the triangles. */
  pick(ray) {
    const o = ray.origin, d = ray.direction; let best = null;
    this.site.items.forEach((q) => {
      const b = this.survey.buildings[q.index], tall = q.part.porch ? 9 : wallHeight(b, q.part) + 4, [x0, z0, x1, z1] = q.box;
      // Allow a tap on the ground through a covered passage. Its roof is still selectable.
      const y0 = q.part._soffit ?? b.spot.y - 1;
      const y1 = b.spot.y + (b.tower && q.part === b.parts[0] ? b.crown : tall);
      let t0 = 0, t1 = 1e9; for (const [a, v, lo, hi] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]]) { if (Math.abs(v) < 1e-9) { if (a < lo || a > hi) return; continue; } let p = (lo - a) / v, r = (hi - a) / v; if (p > r) [p, r] = [r, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, r); if (t0 > t1) return; }
      if (best && t0 > best.t) return;
      for (let i = 0; i <= 12; i++) { const t = t0 + ((t1 - t0) * i) / 12; if (inside(q.poly, o.x + d.x * t, o.z + d.z * t)) { if (!best || t < best.t) best = { t, index: q.index, part: q.part }; return; } }
    });
    return best;
  }
  dispose() { for (const c of this.children) c.geometry.dispose(); this.state.dispose(); this.material.userData.uniforms.uSigns.value.dispose(); this.material.dispose(); this.depth.dispose(); }
}
