// Turns the surveyed plans into buildings. The data gives position, plan, storeys, printed heights,
// wall material and roof covering. Everything else (roof shape, windows, doors, paint) is chosen here
// from the building's use and period, with the building's id as the random seed. A building that stands on
// several surveys gets the same choices in all of them (continuity.js).
import {
  LAYER as L, seeded, rgb, shade, clamp, lerp, area, centroid, bounds, inside, distanceToEdge, gridAngle, rectangles, clockwise, Frame, Wall, walls,
} from './kit.js';
import { bell, gable, clippedGable, hip, leanTo, sash, door, barnDoor, spaced, post, chimney, cornice } from './carpentry.js';
import { landmark } from './landmarks.js';
import { shopDisplay } from './market.js';

const WHITE = rgb(0xf1eee4), OLD_WHITE = rgb(0xe2ddd0);
const HOUSE_PAINT = [WHITE, WHITE, WHITE, OLD_WHITE, rgb(0xe9dfc3), rgb(0xd8c79d), rgb(0xc9b27c), rgb(0xb9bfb8), rgb(0xa9b2a6), rgb(0xc7b7a0), rgb(0xaeb6bd)];
const SHOP_PAINT = [WHITE, OLD_WHITE, rgb(0xe6d9b8), rgb(0xcdb98c), rgb(0xb8a98d), rgb(0xa8b0a4), rgb(0x9da7ad), rgb(0xb98f6a), rgb(0x8e9a86)];
const TRIM = [WHITE, WHITE, rgb(0x5d6b58), rgb(0x6b4a36), rgb(0x4d5a63), rgb(0x7a3b2c)];
const BARN = [rgb(0x7c3a2b), rgb(0x86483a), rgb(0x6f4a37), rgb(0x9a8a74), rgb(0x8b7a66), rgb(0xa39a8a)];
const DOORS = [rgb(0x5a3d2b), rgb(0x3f4d3f), rgb(0x6a3428), rgb(0x4a4238), rgb(0x39474f)];
const ROOFS = [rgb(0x8d7f70), rgb(0x7d7063), rgb(0x978876), rgb(0x6f655a), rgb(0x857462), rgb(0x9b8f80)];
const RAW = [1, 0.97, 0.92], hex = (c) => rgb(parseInt(c.slice(1), 16));

const SHOPS = new Set(['store', 'saloon', 'bank', 'office', 'hotel', 'smithy', 'garage', 'hall', 'fire', 'power', 'creamery']);
const RAIL = Math.atan2(0.2698, 0.9629);
/** Animals and cars need their own doors. Any other change of use leaves the doors and windows as they were. */
const DRIVEN = new Set(['stable', 'livery', 'autohouse', 'garage', 'fire']);
const doorsFor = (b) => (DRIVEN.has(b.kind) ? b.kind : b.form || b.kind);

/** Answers "is there a building here?" for windows, walking and picking. */
export class Site {
  constructor(buildings, outline = part => part.poly) {
    this.cell = 24; this.map = new Map(); this.items = [];
    this.displaced = new Set();
    buildings.forEach((b, index) => b.parts.forEach((part) => {
      const poly = outline(part), item = { index, part, poly, box: bounds(poly) }, k = this.items.push(item) - 1;
      for (let i = Math.floor(item.box[0] / this.cell); i <= Math.floor(item.box[2] / this.cell); i++) for (let j = Math.floor(item.box[1] / this.cell); j <= Math.floor(item.box[3] / this.cell); j++) {
        const key = i * 4096 + j; if (!this.map.has(key)) this.map.set(key, []); this.map.get(key).push(k);
      }
    }));
  }
  near(x, z) { return this.map.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell)) || []; }
  /** The enclosed part standing at a point, if any. */
  at(x, z, porches = false, original = false) {
    for (const k of this.near(x, z)) {
      const q = this.items[k];
      if (!original && this.displaced.has(q.index)) continue;
      if ((porches || !q.part.porch) && x >= q.box[0] && x <= q.box[2] && z >= q.box[1] && z <= q.box[3] && inside(q.poly, x, z)) return q;
    }
    return null;
  }
}

/** Feet from floor to eaves. Printed heights win; otherwise the usual height for the storeys and use. */
export function wallHeight(b, p) {
  if (p.shown) return p.shown; // follows from a cornice measured in a photograph, see Builder.raise
  if (p.height) return p.height;
  if (p.height_from) return p.height_from[1];
  if (p.height_photo) return p.height_photo[1]; // [source, feet], measured in a photograph
  const n = p.storeys || 1, k = b.mostly || b.kind;
  if (k === 'church') return n >= 2 ? 14 + 7 * n : p.tall_as ? 14 : 11;
  if (k === 'dwelling') return n >= 2 ? 18.5 : n > 1 ? 12.5 : 9.8;
  if (k === 'stable' || k === 'livery') return n >= 2 ? 17 : n > 1 ? 12 : p.tall_as ? 12 : k === 'livery' ? 12 : 8.8;
  if (k === 'shed' || k === 'autohouse') return n >= 2 ? 15 : n > 1 ? 11 : 7.8;
  if (k === 'granary' || k === 'elevator' || k === 'warehouse' || k === 'coal' || k === 'lumber' || k === 'ice') return n >= 2 ? 20 : n > 1 ? 14 : p.tall_as ? 14 : 11.5;
  return n >= 3 ? 34 : n >= 2.5 ? 28 : n >= 2 ? 21.5 : n > 1 ? 15 : p.tall_as === 2 ? 18 : p.tall_as ? 15 : (b.since || b.year) < 1910 ? 10 : 11.5;
}

/** The paint the older years give a building of 2026 that still stands, or nothing if it was bare wood. */
export function oldPaint(b) {
  const { wall, wallColor } = Builder.prototype.look.call({ looks: {}, roll: Builder.prototype.roll }, { ...b, mostly: b.line.kind, since: +Object.keys(b.line.ids)[0], notes: [] }, {}, seeded(b.seed));
  return wall === L.clapboard ? wallColor : null;
}

export class Builder {
  constructor(mesher, survey, ground, signs, looks = {}) {
    this.looks = looks; this.m = mesher; this.year = survey.year; this.survey = survey; this.ground = ground; this.signs = signs;
    this.site = new Site(survey.buildings); this.smoke = []; this.doors = [];
  }

  all() {
    this.survey.buildings.forEach((b, i) => { this.m.id = i + 1; this.index = i; this.raise(b); });
    this.m.id = 0;
    return this;
  }

  /** Floor and footing levels: the floor clears the highest ground under the walls. */
  level(poly, rise) {
    let lo = Infinity, hi = -Infinity;
    for (const [x, z] of poly) { const g = this.ground(x, z); lo = Math.min(lo, g); hi = Math.max(hi, g); }
    return { foot: lo - 0.8, floor: hi + rise };
  }

  /** Ground level at the middle of a building's front. */
  grade(poly, face) {
    const [x0, z0, x1, z1] = bounds(poly);
    return this.ground((x0 + x1 + face[0] * (x1 - x0)) / 2, (z0 + z1 + face[1] * (z1 - z0)) / 2);
  }

  /** What a building takes from the one that still stands there, set by hand in data/looks.json. */
  stands(b) { const s = this.looks[b.id]?.stands; return s?.years.includes(this.year) ? s : null; }

  /** A random generator for one feature, so that a new wing or neighbor doesn't change the others. */
  roll(b, name) { return seeded((b.seed || b.id) + '/' + name); }

  look(b, p, rnd) {
    const wall = p.wall || 'frame', early = (b.since || this.year) < 1910, k = b.mostly || b.kind, note = (b.notes || []).join(' ');
    let layer = L.clapboard, color, trim = rnd.pick(TRIM);
    const plainFrame = k === 'stable' || k === 'shed' || k === 'autohouse' || k === 'livery' || k === 'ice' || k === 'coal' || k === 'lumber';
    { // painted or bare wood; drawn for every building, so that new cladding leaves the doors and roof alone
      if (k === 'granary' || k === 'warehouse' || k === 'elevator' || k === 'mill') { layer = rnd() < 0.7 ? L.weathered : L.clapboard; color = layer === L.weathered ? shade(RAW, rnd.range(0.92, 1.25)) : rnd.pick([OLD_WHITE, rgb(0xb98068), rgb(0xcab893)]); trim = shade(color, 0.86); }
      else if (plainFrame) { layer = rnd() < 0.6 ? L.batten : L.weathered; color = layer === L.weathered ? shade(RAW, rnd.range(0.85, 1.2)) : rnd.pick(BARN); trim = rnd() < 0.5 ? OLD_WHITE : shade(color, 0.8); if (k === 'autohouse') { layer = L.clapboard; color = rnd.pick(HOUSE_PAINT); trim = WHITE; } }
      else if (k === 'dwelling' || k === 'church' || k === 'school') { color = k === 'dwelling' ? rnd.pick(HOUSE_PAINT) : WHITE; if (k === 'dwelling' && early && rnd() < 0.13) { layer = L.weathered; color = shade(RAW, 1.2); } trim = color === WHITE || color === OLD_WHITE ? (rnd() < 0.55 ? WHITE : trim) : WHITE; }
      else { color = rnd.pick(SHOP_PAINT); trim = color === WHITE || color === OLD_WHITE ? trim : WHITE; }
      if (p.special && k === 'smithy') { layer = L.weathered; color = shade(RAW, 0.8); }
    }
    if (k === 'dwelling' && b.line?.paint) { layer = L.clapboard; color = hex(b.line.paint); trim = b.line.trim ? hex(b.line.trim) : WHITE; }
    const door = rnd.pick(DOORS), shingles = rnd.pick(ROOFS), tone = this.roll(b, 'tone');
    if (wall === 'iron') {
      layer = SHOPS.has(k) && early ? L.pressed : L.corrugated; color = layer === L.pressed ? rgb(0xd9d8cf) : [0.93, 0.95, 0.96]; trim = OLD_WHITE;
    } else if (wall === 'brick') { layer = L.brick; color = shade([1, 0.98, 0.95], tone.range(0.92, 1.08)); trim = rgb(0xd9cdb4); }
    else if (wall === 'tile') { layer = L.brick; color = [1.0, 0.92, 0.84].map((v) => clamp(v * 1.06, 0, 1)); trim = rgb(0xd9cdb4); }
    else if (wall === 'stone') { layer = L.stone; color = [1, 1, 1]; trim = OLD_WHITE; }
    else if (wall === 'concrete') { layer = L.concrete; color = [1, 0.99, 0.96]; trim = OLD_WHITE; }
    else if (wall === 'adobe') { layer = L.stucco; color = rgb(0xb59a74); trim = rgb(0x6b4a36); }
    if (/stuccoed/.test(note)) { layer = L.stucco; color = tone.pick([rgb(0xf0e6d2), rgb(0xe2dccf), rgb(0xd9cbb0)]); }
    if (/concrete block/.test(note) && wall === 'concrete') layer = L.concrete;
    // Appearances chosen by hand, with their reasons, in data/looks.json. `until` is the last survey before another building took the place.
    const set = this.looks[b.id];
    if (set && !p.wall && !(this.year > set.until)) { if (set.siding) layer = L[set.siding]; if (set.paint) color = hex(set.paint); if (set.trim) trim = hex(set.trim); }
    const cover = p.roof || 'shingle', laid = p.laid || cover; // `laid` is the covering that decided the slope
    return {
      wall: layer, wallColor: color, trim, door,
      roof: cover === 'metal' ? L.tin : cover === 'composition' ? L.composition : L.shingle,
      roofColor: cover === 'metal' ? shade([1, 1, 1], tone.range(0.85, 1.05)) : cover === 'composition' ? [1, 1, 1] : shingles,
      masonry: layer === L.brick || layer === L.stone || layer === L.concrete || layer === L.stucco, flat: laid === 'composition' || (laid === 'metal' && SHOPS.has(k)), low: laid === 'metal', plainSides: set?.plainSides,
    };
  }

  /** Plain walls up to `top`, on a footing, with corner boards on painted frame. */
  shell(poly, foot, floor, top, k, { corners = true, base = null, skip = null } = {}) {
    const m = this.m, list = walls(poly);
    list.forEach((w, i) => {
      if (skip && skip(w, i)) return;
      const f = base ?? (k.masonry ? k.wall : L.stone), fc = base === null && !k.masonry ? [0.8, 0.78, 0.74] : k.wallColor;
      w.quad(m, 0, w.len, foot, floor - 0.35, 0.05, f, fc, [0.55, 0.55, 0.8, 0.8]);
      w.quad(m, 0, w.len, floor - 0.35, top, 0, k.wall, k.wallColor, [0.78, 0.78, 1, 1]);
      if (!k.masonry && corners && w.len > 3) {
        w.block(m, 0, w.len, floor - 0.42, floor - 0.02, 0.09, L.paint, k.trim, 0, { under: false });
        for (const [a, b] of [[-0.06, 0.4], [w.len - 0.4, w.len + 0.06]]) w.block(m, a, b, floor - 0.1, top, 0.08, L.paint, k.trim, 0, { under: false });
      }
    });
    return list;
  }

  /** True when the outside of a wall is open to the air at s. */
  open(w, s, deep = 2.4) {
    for (const d of [0.7, deep]) { const [x, z] = w.plan(s, d); const q = this.site.at(x, z); if (q) return false; }
    return true;
  }
  openRun(w, a, b) { return this.open(w, a + 0.3) && this.open(w, (a + b) / 2) && this.open(w, b - 0.3); }

  /** Which way the building faces: from its address, else toward the nearest open side with a street. */
  facing(b) {
    const f = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[b.front || b.faces];
    if (f) return f;
    const [x, z] = centroid(b.parts[0].poly), s = 0.2698 * (x - 663) + 0.9629 * z, d = 0.9629 * (x - 663) - 0.2698 * z;
    if (d > -170 && d < 0) return [-0.963, 0.27];
    if (d >= 0 && d < 100) return [0.963, -0.27];
    let best = null;
    for (const t of this.streets || []) for (let i = 0; i + 1 < t.line.length; i++) {
      const q = t.line[i], r = t.line[i + 1], vx = r[0] - q[0], vz = r[1] - q[1], u = clamp(((x - q[0]) * vx + (z - q[1]) * vz) / (vx * vx + vz * vz), 0, 1);
      const ex = q[0] + vx * u - x, ez = q[1] + vz * u - z, l = Math.hypot(ex, ez) || 1;
      if (!best || l < best.l) best = { l, v: [ex / l, ez / l] };
    }
    return best ? best.v : [0, 1];
  }

  raise(b) {
    const rnd = seeded(b.seed || b.id), special = landmark(this, b, rnd), k = b.form || b.kind;
    if (special) return;
    const solid = b.parts.filter((p) => !p.porch), porches = b.parts.filter((p) => p.porch);
    if (!solid.length) { for (const p of porches) this.canopy(b, p, rnd, this.look(b, p, rnd)); return; }
    const main = solid.reduce((a, p) => (Math.abs(area(p.poly)) * (p.storeys || 1) > Math.abs(area(a.poly)) * (a.storeys || 1) ? p : a));
    const face = this.facing(b), look = this.look(b, main, rnd);
    const reference = this.stands(b);
    if (reference?.shingles && look.roof === L.shingle) look.roofColor = hex(reference.shingles);
    b._main = main; b._face = face;
    const shop = SHOPS.has(k);
    const lv = this.level(main.poly, k === 'dwelling' || k === 'church' || k === 'school' ? 1.5 : shop ? 0.85 : k === 'granary' || k === 'elevator' || (k === 'warehouse' && (b.since || this.year) < 1910) ? 2.2 : 0.35);
    // Reference heights are relative to the ground beneath the house.
    // Keep the floor clear of the high side on the older, sloping terrain.
    // A cornice in data/looks.json counts from the ground at the front, as the photographs show it.
    const cornice = shop && this.looks[b.id]?.cornice?.[this.year], grade = shop && this.grade(main.poly, face);
    if (cornice) main.shown = Math.max(8, grade + cornice - (look.masonry ? .6 : 3.4) - lv.floor);
    const seen = shop ? null : this.looks[b.id]?.measured; // walls and roof from a photograph
    if (seen?.years.includes(this.year)) { look.pitch = seen.pitch; lv.floor = lv.foot + 1.2; for (const p of solid) p.shown = this.ground(...centroid(main.poly)) + seen.eaves - lv.floor; }
    if (reference?.align1921) lv.floor = Math.max(lv.floor - 1, this.ground(...centroid(main.poly)) + 1.5);
    const info = { b, look, face, main, lv, grade, cornice: cornice && grade + cornice, top: lv.floor + wallHeight(b, main) };
    // `storefront` in looks.json gives a small office the false front a photograph shows, and `fronts` the other parts along the street that have one.
    const set = this.looks[b.id], more = set?.fronts?.[this.year] || [];
    info.display = set?.display?.[this.year];
    // The two contiguous parts of 237 Market have different walls and roofs but share one street front.
    if (info.display && more.length) {
      const [, north, east, south] = bounds([main, ...more.map(i => b.parts[i])].flatMap(p => p.poly));
      info.shared = new Wall([east, north], [east, south]);
    }
    if (shop && k !== 'office' && k !== 'power' && k !== 'creamery') this.shop(info, main);
    else if (k === 'office' && (Math.abs(area(main.poly)) > 330 || set?.storefront?.includes(this.year))) this.shop(info, main);
    else this.mass(info, main, true);
    for (const p of solid) if (p !== main) {
      if (more.includes(b.parts.indexOf(p))) this.shop({ ...info, main: p, look: this.look(b, p, rnd) }, p);
      else this.wing(info, p);
    }
    const bells = this.looks[b.id]?.bells;
    if (bells?.years.includes(this.year)) this.bells(info, bells);
    for (const p of porches) this.porch(info, p);
  }

  /** The main body of anything that is not a shop. */
  mass(info, p, principal) {
    const { b, look, lv } = info, m = this.m, k = b.form || b.kind;
    const cross = principal && this.stands(b)?.crossGable;
    const h = cross ? cross.eave - 1.5 : wallHeight(b, p), top = lv.floor + h, f = new Frame(gridAngle(p.poly), ...p.poly[0]), local = f.poly(p.poly), rects = rectangles(local);
    const list = this.shell(p.poly, lv.foot, lv.floor, top, look, { corners: k !== 'shed' || Math.abs(area(p.poly)) > 120 });
    const n = p.storeys || 1, pitch = k === 'dwelling' ? (n === 1.5 ? 0.86 : n >= 2 ? 0.62 : 0.62) : k === 'church' ? 0.95 : k === 'school' ? 0.55 : n === 1.5 ? 0.75 : 0.52;
    const slant = look.pitch || this.looks[b.id]?.pitch || (principal ? b.line?.roof : this.stands(b)?.wing)?.pitch || (look.low ? Math.min(pitch, 0.36) : pitch), style = { ...look, barge: k === 'dwelling' || k === 'church' || k === 'school', soffit: look.masonry ? rgb(0xcfc3a8) : shade(look.trim, 0.92), edge: look.trim };
    if (k === 'shed' || k === 'stable' || k === 'autohouse') { style.edge = shade(look.wallColor, 0.8); style.soffit = [0.42, 0.38, 0.33]; }
    const ridge = cross ? this.crossGable(info, top, style, cross) : this.roof(f, rects, top, slant, style, info, p, h);
    if (k === 'dwelling' && principal) this.stack(f, rects[0], ridge, info);
    this.openings(info, p, list, h, principal);
    // A name board standing on the top of one wall, as a photograph shows it: `sign` in looks.json
    const sign = principal ? this.looks[b.id]?.sign : null;
    if (sign?.years.includes(this.year)) {
      const [nx, nz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[sign.wall], w = list.find((q) => q.n[0] * nx + q.n[1] * nz > 0.9);
      if (w) { w.block(m, 0, w.len, top - 0.2, top + sign.high + 0.3, 0.2, L.paint, look.trim); this.signs?.board(m, w, 0.3, w.len - 0.3, top + 0.1, top + sign.high + 0.1, 0.22, sign.text, null, 'white'); }
    }
  }

  /** At 501 Pfeffer the long west gable runs all the way to the street.
   * The cross wing stops at the back of the porch. Keep the rear jog
   * on the two surveys that show it. */
  crossGable({ b, main }, top, look, roof) {
    const [west, north, east, south] = bounds(main.poly);
    const [join, back] = bounds(b.parts.find(p => p.porch).poly);
    const rear = Math.min(...main.poly.filter(([x]) => x === east).map(([, z]) => z));
    const mid = (west + join) / 2, f = new Frame();
    const ridge = gable(this.m, f, [west, north, join, south], top, 'v',
      (roof.ridge - roof.eave) / (mid - west), look, { over: .55, rake: .55 });
    gable(this.m, f, [mid, rear, east, back], top, 'u',
      2 * (roof.wing - roof.eave) / (back - rear), look, { over: .55, rake: .55, ends: [false, true] });
    return ridge;
  }

  /** Chimney near the ridge, or at its photographed position. */
  stack(f, r, ridge, { b, main, lv }) {
    const rnd = this.roll(b, 'chimney'), ref = this.stands(b), known = ref?.chimney;
    const u = lerp(r[0], r[2], rnd.range(0.3, 0.7)), v = lerp(r[1], r[3], 0.5) + (rnd() < 0.5 ? 0.9 : -0.9);
    const [x, south, width, tall] = known || f.from(u, v);
    // Keep the exterior stack against the north wall even on the slightly
    // shorter plans of 1893 and 1898.
    const z = ref?.crossGable ? Math.max(south, bounds(main.poly)[1] - width / 2) : south;
    const top = tall ? lv.floor - 1.5 + tall : ridge + rnd.range(1.9, 3);
    const bottom = ref?.crossGable ? lv.foot : ridge - 4;
    chimney(this.m, x, z, bottom, top, width || rnd.range(1.5, 1.9), shade([1, 0.96, 0.92], rnd.range(0.8, 1.1)), f.angle);
    if (rnd() < 0.55) this.smoke.push({ x, y: tall ? top : ridge + 2.8, z, size: rnd.range(0.7, 1.1), id: this.index });
  }

  /** Roof for a plan already divided into rectangles. Returns the highest ridge. */
  roof(f, rects, top, pitch, look, info, p, h) {
    const m = this.m, k = info.b.form || info.b.kind, seen = p === info.main ? info.b.line?.roof : this.stands(info.b)?.wing, wide = (r) => r[2] - r[0], deep = (r) => r[3] - r[1], small = Math.abs(area(p.poly)) < 150;
    const main = rects[0]; let high = top;
    if ((k === 'shed' && small && this.roll(info.b, 'lean')() < 0.6) || look.flat && k !== 'dwelling' && k !== 'church') {
      // low roof falling to the rear
      const [fu, fv] = [info.face[0] * f.c + info.face[1] * f.s, -info.face[0] * f.s + info.face[1] * f.c];
      const side = Math.abs(fu) > Math.abs(fv) ? (fu > 0 ? 'u+' : 'u-') : fv > 0 ? 'v+' : 'v-';
      const slope = look.flat ? 0.055 : 0.22, span = side[0] === 'u' ? wide(main) : deep(main);
      for (const r of rects) leanTo(m, f, r, top + span * slope, side, slope, look, { over: 0.7 });
      return top + span * slope;
    }
    const square = Math.min(wide(main), deep(main)) / Math.max(wide(main), deep(main)) > 0.84;
    if (seen ? seen.shape === 'hip' : (k === 'dwelling' && (p.storeys || 1) >= 2 && square && (info.b.since || this.year) >= 1904) || (k === 'school' && square)) {
      high = hip(m, f, main, top, seen ? pitch : 0.55, look, { over: seen ? 1.35 : 1.6 });
      for (const r of rects.slice(1)) high = Math.max(high, gable(m, f, this.trimWing(r, main, 'u'), top, wide(r) > deep(r) ? 'u' : 'v', 0.5, look, { over: 1.2 }));
      return high;
    }
    // ridge along the length; near-square plans turn their gable to the street
    let along = wide(main) > deep(main) ? 'u' : 'v';
    if (square) { const fu = Math.abs(info.face[0] * f.c + info.face[1] * f.s); along = fu > 0.7 ? 'u' : 'v'; }
    if (seen?.ridge) along = (seen.ridge === 'ew') === Math.abs(f.c) > Math.abs(f.s) ? 'u' : 'v'; // as it still stands
    const over = k === 'shed' ? 0.5 : k === 'dwelling' || k === 'church' ? 1.05 : 0.8;
    const ends = p === info.main && this.stands(info.b)?.ends; // hipped or clipped ends seen in a photograph
    if (ends) {
      const d = along === 'u' ? [f.c, f.s] : [-f.s, f.c], toward = ([x, z]) => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'e' : 'w') : z > 0 ? 's' : 'n');
      high = clippedGable(m, f, main, top, along, pitch, look, { over, rake: over * 0.75, clip: [ends[toward([-d[0], -d[1]])] || 0, ends[toward(d)] || 0] });
    } else high = gable(m, f, main, top, along, pitch, look, { over, rake: over * 0.75 });
    this.ridge = { along, rect: main, y: high, f, base: top };
    for (const r of rects.slice(1)) {
      const outU = Math.max(main[0] - r[0], r[2] - main[2]), outV = Math.max(main[1] - r[1], r[3] - main[3]), dir = outU > outV ? 'u' : 'v';
      const c = this.trimWing(r, main, dir), span = dir === 'u' ? deep(c) : wide(c), body = along === 'u' ? deep(main) : wide(main);
      const s = Math.min(pitch, ((high - top - 0.3) / (span / 2)) || pitch);
      high = Math.max(high, gable(m, f, c, top, dir, dir === along ? pitch * Math.min(1, body / span) : s, look, { over, rake: over * 0.75, ends: [r[0] < main[0] - 0.5 || dir === 'v' && r[1] < main[1] - 0.5, r[2] > main[2] + 0.5 || dir === 'v' && r[3] > main[3] + 0.5] }));
    }
    return high;
  }

  /** Run a wing's roof only as far as the middle of the main roof. */
  trimWing(r, main, dir) {
    const c = r.slice(), mu = (main[0] + main[2]) / 2, mv = (main[1] + main[3]) / 2;
    if (dir === 'u') { if (r[2] > main[2] + 0.5) c[0] = Math.max(c[0], mu); else if (r[0] < main[0] - 0.5) c[2] = Math.min(c[2], mu); }
    else if (r[3] > main[3] + 0.5) c[1] = Math.max(c[1], mv); else if (r[1] < main[1] - 0.5) c[3] = Math.min(c[3], mv);
    return c;
  }

  /** Smaller attached parts: lean-tos against a taller wall, or gabled wings. */
  wing(info, p) {
    if (p.bay) { this.bay(info, p); return; }
    const { b, main } = info, m = this.m, small = Math.abs(area(p.poly)), k = b.form || b.kind;
    const look = this.look(b, p, seeded((b.seed || b.id) + (p.wall === main.wall || (!p.wall && !main.wall) ? '' : p.wall)));
    if ((p.wall || 'frame') === (main.wall || 'frame')) { look.wall = info.look.wall; look.wallColor = info.look.wallColor; look.trim = info.look.trim; look.masonry = info.look.masonry; }
    const rnd = this.roll(b, 'wing');
    if (SHOPS.has(k) && look.wall === L.clapboard && small < 900 && rnd() < 0.5) { look.wall = L.weathered; look.wallColor = shade(RAW, rnd.range(0.95, 1.25)); look.trim = shade(look.wallColor, 0.85); }
    let h = wallHeight(b, p);
    const lv = this.level(p.poly, info.lv.floor - this.level(main.poly, 0).floor), f = new Frame(gridAngle(p.poly), ...p.poly[0]), local = f.poly(p.poly), r = bounds(local);
    lv.floor = Math.min(lv.floor, info.lv.floor);
    // find the side that touches a higher part of the same building
    let side = null, bestRun = 0;
    const sides = { 'v-': [[r[0], r[1]], [r[2], r[1]], [0, -1]], 'v+': [[r[0], r[3]], [r[2], r[3]], [0, 1]], 'u-': [[r[0], r[1]], [r[0], r[3]], [-1, 0]], 'u+': [[r[2], r[1]], [r[2], r[3]], [1, 0]] };
    for (const [name, [p0, p1, o]] of Object.entries(sides)) {
      let run = 0;
      for (let i = 0.5; i < 8; i++) {
        const [x, z] = f.from(lerp(p0[0], p1[0], i / 8) + o[0] * 1.6, lerp(p0[1], p1[1], i / 8) + o[1] * 1.6), q = this.site.at(x, z);
        if (q && q.index === this.index && q.part !== p && (wallHeight(b, q.part) >= h - 0.1 || q.part === main)) run += 1;
      }
      run *= Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (run > bestRun) { bestRun = run; side = name; }
    }
    const depth = side && side[0] === 'u' ? r[2] - r[0] : r[3] - r[1], width = side && side[0] === 'u' ? r[3] - r[1] : r[2] - r[0], mainTop = info.lv.floor + wallHeight(b, main);
    if (k === 'church' && (p.storeys >= 2 || p.height >= 28 || (small < 110 && p.storeys > 1.5))) { this.steeple(info, p, look); return; }
    if (side && (depth < 15 || look.flat) && (local.length < 6 || depth < 9)) {
      const same = Math.abs(h - wallHeight(b, main)) < 1.5, slope = look.flat ? 0.08 : same ? 0.24 : 0.3;
      let high = lv.floor + h + (same ? -0.3 : 1.2); high = Math.min(high, Math.max(mainTop - 0.4, lv.floor + h - 1));
      const eave = high - depth * slope, list = this.shell(p.poly, lv.foot, lv.floor, eave, look, { skip: null });
      leanTo(m, f, r, high, side, slope, { ...look, soffit: [0.5, 0.46, 0.4], edge: shade(look.trim, 0.95) }, { over: 0.7 });
      this.openings({ ...info, look, lv }, p, list, eave - lv.floor, false);
      return;
    }
    this.mass({ ...info, look, lv }, p, false);
  }

  /** A bay window: panels, a sash in each side and a small hipped roof against the wall. */
  bay(info, p) {
    const { b, look, lv } = info, m = this.m, sill = lv.floor + 1.9, top = lv.floor + 7.9, rise = 2.4, mine = (w) => this.site.at(...w.plan(w.len / 2, 1))?.index === this.index;
    const list = walls(p.poly), back = list.findIndex(mine); if (back < 0) return;
    this.shell(p.poly, lv.foot, lv.floor, top, look, { corners: false, skip: (w, i) => i === back });
    const sides = [1, 2, 3].map((i) => list[(back + i) % list.length]), inner = list[back], out = 0.7;
    for (const w of sides) {
      const wide = Math.min(2.6, w.len - 1.3);
      w.quad(m, 0, w.len, lv.floor - 0.35, sill, 0.05, L.paint, look.trim); const n = Math.max(1, Math.round(w.len / 1.8));
      for (let i = 0; i < n; i++) w.quad(m, w.len * i / n + 0.22, w.len * (i + 1) / n - 0.22, lv.floor + 0.1, sill - 0.4, 0.08, L.paint, look.wallColor);
      for (const [s, t] of [[0, 0.3], [w.len - 0.3, w.len]]) w.quad(m, s, t, sill, top, 0.05, L.paint, look.trim);
      if (wide > 1) sash(m, w, w.len / 2, sill + 0.35, wide, 4.7, { trim: look.trim, bars: 1, glass: this.roll(b, 'bay' + w.n[0].toFixed(1) + w.n[1].toFixed(1)).pick(['curtains', 'shade']) });
      w.quad(m, 0, w.len, top - 0.7, top, 0.06, L.paint, look.trim);
    }
    // eaves run round the three sides; the hips lean back to the wall of the house
    const [A, B, C, D] = [sides[0].p, sides[1].p, sides[2].p, sides[2].q], [ax, az] = inner.r, o = inner.n, go = (c, s, d) => [c[0] + ax * s - o[0] * d, c[1] + az * s - o[1] * d];
    const turn = Math.sign((A[0] - D[0]) * ax + (A[1] - D[1]) * az), run = Math.hypot(A[0] - D[0], A[1] - D[1]), low = [go(A, turn * out, 0), go(B, turn * out * 0.6, out), go(C, -turn * out * 0.6, out), go(D, -turn * out, 0)], high = [go(A, -turn * run * 0.2, 0), go(D, turn * run * 0.2, 0)];
    const at = (c, y) => [c[0], y, c[1]], roof = (list) => m.face(list.reverse(), list.map(([x, y, z]) => [x * ax + z * az, (y - top) * 1.6 + (x * o[0] + z * o[1])]), look.roof, look.roofColor);
    roof([at(low[0], top), at(low[1], top), at(high[0], top + rise)]); roof([at(low[1], top), at(low[2], top), at(high[1], top + rise), at(high[0], top + rise)]); roof([at(low[2], top), at(low[3], top), at(high[1], top + rise)]);
    m.prism(low, top - 0.32, top - 0.01, L.paint, look.trim, { bottom: true });
  }

  /** Doors and windows at places set by hand: feet east or south along the wall, and feet above the ground. */
  placed(info, list, windows, part) {
    const { b, look, lv } = info, m = this.m, ground = lv.floor - 1.5;
    for (const w of list) {
      const way = Math.abs(w.n[0]) > Math.abs(w.n[1]) ? (w.n[0] > 0 ? 'e' : 'w') : w.n[1] > 0 ? 's' : 'n', k = Math.abs(w.r[0]) > Math.abs(w.r[1]) ? 0 : 1;
      for (const [what, at, y, wide, high] of windows[way + (part || '')] || []) {
        const s = (at - w.q[k]) / w.r[k]; if (s < wide / 2 || s > w.len - wide / 2) continue;
        if (what === 'door') {
          door(m, w, s, ground + y, wide, high, { trim: look.trim, color: look.door });
          const sheltered = this.site.at(...w.plan(s, 1), true)?.part.porch;
          if (y < 3 && this.open(w, s) && !sheltered) this.steps(w, s, lv);
        } else {
          const glass = this.stands(b)?.align1921 ? 'screen' : this.roll(b, [way, part, at, y].join(' ')).pick(['curtains', 'curtains', 'shade', 'dark']);
          sash(m, w, s, ground + y, wide, high, { trim: look.trim, bars: 1, glass });
        }
      }
    }
  }

  /** Windows and doors by use. */
  openings(info, p, list, h, principal) {
    const { b, look, lv, face } = info, m = this.m, k = doorsFor(b), n = Math.max(1, Math.floor(p.storeys || 1)), per = n > 1 ? h / n : h;
    const side = (w) => (principal ? '' : 'wing ') + Math.round(Math.atan2(w.n[1], w.n[0]) * 4 / Math.PI + 4) % 8, roll = (w, ...at) => this.roll(b, [side(w), ...at].join(' '));
    const house = k === 'dwelling' || k === 'school' || k === 'office' || k === 'hotel' || k === 'depot', barn = k === 'stable' || k === 'livery';
    const store = k === 'granary' || k === 'warehouse' || k === 'elevator' || k === 'coal' || k === 'lumber' || k === 'ice';
    const front = list.reduce((a, w) => { const s = w.n[0] * face[0] + w.n[1] * face[1] + Math.min(w.len, 30) * 0.012; return !a || s > a.s ? { w, s } : a; }, null).w;
    const bars = (b.since || this.year) < 1905 ? 2 : 1, wide = k === 'school' ? 3.2 : 2.7, tall = k === 'school' ? 6 : 5;
    let doors = 0; const known = this.stands(b)?.windows;
    if (known) { this.placed(info, list, known, b.parts.filter((q) => !q.porch).indexOf(p)); this.ridge = null; return; }
    if (k === 'church') return this.nave(info, list, h, front, principal);
    for (const w of list.slice().sort((a, c) => side(a).localeCompare(side(c)))) { // in one order, wherever the outline starts
      if (w.len < 3) continue;
      const isFront = w === front, rnd = roll(w);
      if (house) {
        const entry = !isFront && !doors && !principal && w.len > 6 && rnd() < 0.5; let placed = false;
        for (let s = 0; s < n; s++) {
          const spots = spaced(w.len, w.len > 40 ? 9 : 7.6, w.len < 13 ? w.len * 0.3 : 4.6), y = lv.floor + s * per + (s ? 2.1 : 2.4), high = Math.min(s ? tall - 0.6 : tall, per - 3.1);
          const at = isFront && principal && s === 0 && spots.length ? (spots.length > 2 ? Math.floor(spots.length / 2) : rnd() < 0.5 ? 0 : spots.length - 1) : -1;
          spots.forEach((q, i) => {
            if (!this.open(w, q)) return;
            const own = roll(w, s, i);
            if (i === at) { door(m, w, q, lv.floor, 2.8, 6.7, { trim: look.trim, color: look.door, light: own() < 0.6 }); this.steps(w, q, lv); doors++; return; }
            if (entry && !placed && s === 0) { door(m, w, q, lv.floor, 2.6, Math.min(6.5, h - 0.6), { trim: look.trim, color: look.door, light: false }); this.steps(w, q, lv); placed = true; doors++; return; }
            if (!isFront && own() < 0.22) return;
            sash(m, w, q, y, wide, high, { trim: look.trim, bars, glass: own.pick(['curtains', 'curtains', 'shade', 'dark']), hood: look.masonry });
          });
          if (spots.length === 1 && at === 0 && w.len > 9) { const q = w.len * 0.24; if (this.open(w, q) && w.len / 2 - q > 3.4) sash(m, w, q, y, 2.4, high, { trim: look.trim, bars }); }
        }
      } else if (barn) {
        if (isFront && w.len > 8) { const dw = Math.min(w.len * 0.55, k === 'livery' ? 11 : 9), dh = Math.min(h - 0.5, k === 'livery' ? 10 : 8); if (this.open(w, w.len / 2)) barnDoor(m, w, w.len / 2, lv.floor - 0.3, dw, dh, { color: shade(look.wallColor, 0.9), trim: look.trim, layer: look.wall }); }
        else for (const q of spaced(w.len, 9, 4)) if (this.open(w, q) && h > 7) { w.quad(m, q - 0.85, q + 0.85, lv.floor + 4.6, lv.floor + 6.4, 0.05, L.window, [1, 1, 1], 1, [[0.1, 0.1], [0.4, 0.1], [0.4, 0.4], [0.1, 0.4]].map((c) => [c[0] * 8, c[1] * 8])); w.block(m, q - 1.05, q + 1.05, lv.floor + 6.4, lv.floor + 6.75, 0.14, L.paint, look.trim); w.block(m, q - 1.05, q + 1.05, lv.floor + 4.3, lv.floor + 4.6, 0.2, L.paint, look.trim); }
      } else if (store) {
        if (w.len > 14) {
          const q = isFront ? w.len / 2 : w.len * rnd.range(0.3, 0.7), dw = Math.min(8, w.len * 0.4), dh = Math.min(8, h - 1.4);
          if (this.open(w, q) && (isFront || rnd() < 0.55)) barnDoor(m, w, q, lv.floor, dw, dh, { color: shade(look.wallColor, 0.92), trim: shade(look.trim, 0.95), sliding: true, layer: look.wall === L.corrugated ? L.batten : look.wall });
        } else if (isFront && this.open(w, w.len / 2)) door(m, w, w.len / 2, lv.floor, 3, Math.min(6.8, h - 0.7), { trim: look.trim, color: look.door, light: false });
      } else if (k === 'autohouse') {
        if (isFront && this.open(w, w.len / 2)) barnDoor(m, w, w.len / 2, lv.floor - 0.25, Math.min(8, w.len - 1.6), Math.min(7.3, h - 0.4), { color: look.wallColor, trim: look.trim, layer: L.batten });
      } else if (k === 'shed' || k === 'construction') {
        if (isFront && this.open(w, w.len / 2) && w.len > 3.4) door(m, w, w.len / 2, lv.floor - 0.2, Math.min(2.6, w.len - 1), Math.min(6.2, h - 0.7), { trim: look.trim, color: shade(look.wallColor, 0.82), light: false });
        else if (w.len > 9 && this.open(w, w.len / 2)) sash(m, w, w.len / 2, lv.floor + 3, 2, 2.6, { trim: look.trim, bars: 2, glass: 'dark', plain: true });
      } else { // power house, mill, creamery and other works
        for (let s = 0; s < n; s++) for (const q of spaced(w.len, 10, 5)) {
          if (!this.open(w, q)) continue;
          if (isFront && s === 0 && Math.abs(q - w.len / 2) < 5.1 && !doors) { doors++; barnDoor(m, w, q, lv.floor, 6, Math.min(8, per - 1), { color: look.door, trim: look.trim }); continue; }
          sash(m, w, q, lv.floor + s * per + 3.2, 3, Math.min(5, per - 4.6), { trim: look.trim, bars: 3, glass: 'dark' });
        }
      }
    }
    // windows in the gable ends of 1½-storey houses, loft doors in barns
    const g = this.ridge;
    if (g && g.base === lv.floor + h && (house || barn)) {
      const [u0, v0, u1, v1] = g.rect, span = g.along === 'u' ? v1 - v0 : u1 - u0, rise = g.y - g.base;
      const ends = g.along === 'u' ? [[[u1, v0], [u1, v1]], [[u0, v1], [u0, v0]]] : [[[u1, v1], [u0, v1]], [[u0, v0], [u1, v0]]];
      for (const [p0, p1] of ends) {
        const w = new Wall(g.f.from(...p0), g.f.from(...p1)), half = (p.storeys || 1) === 1.5;
        if (!this.open(w, w.len / 2)) continue;
        if (barn) { if (rise > 4.5) barnDoor(m, w, w.len / 2, g.base - 0.6, 3.6, Math.min(4.4, rise - 0.8), { color: shade(look.wallColor, 0.88), trim: look.trim, layer: look.wall }); continue; }
        const y = g.base - (half ? 1.7 : -1.2), high = Math.min(half ? 4.6 : 2.6, rise * 0.72 + (half ? 1.7 : -1.2) - 0.4);
        if (high < 1.7) continue;
        if (half && span > 21) { for (const q of [w.len / 2 - 2.9, w.len / 2 + 2.9]) sash(m, w, q, y, 2.4, high * 0.92, { trim: look.trim, bars, glass: roll(w, 'gable', q > w.len / 2).pick(['curtains', 'shade']) }); }
        else sash(m, w, w.len / 2, y, half ? 2.6 : 1.8, high, { trim: look.trim, bars: half ? bars : 1, glass: half ? 'curtains' : 'dark' });
      }
    }
    this.ridge = null;
  }

  steps(w, s, lv, half = 1.9) {
    const g = this.ground(...w.plan(s, 2)), n = Math.max(1, Math.round((lv.floor - g) / 0.62));
    for (let i = 0; i < n; i++) { const y = lv.floor - 0.12 - i * ((lv.floor - g) / n); w.block(this.m, s - half, s + half, g - 0.6, y, 0.95 * (i + 1), L.plank, [0.86, 0.84, 0.8], 0, { under: false, ao: 0.85 }); }
  }

  /** Churches: tall windows down the sides, double doors to the street. */
  nave(info, list, h, front, principal) {
    const { look, lv } = info, m = this.m;
    this.ridge = null;
    for (const w of list) {
      if (w === front && principal) { if (this.open(w, w.len / 2)) { door(m, w, w.len / 2, lv.floor, 5, 7.6, { trim: look.trim, color: look.door, light: false, double: true, transom: 1.8 }); this.steps(w, w.len / 2, lv); } else for (const q of [w.len * 0.18, w.len * 0.82]) if (this.open(w, q) && w.len > 16) this.pointed(w, q, lv.floor + 3, 2.4, h - 5.4, look); continue; }
      if (w.len < 9) continue;
      const spots = spaced(w.len, 9.5, 5);
      for (const q of spots) if (this.open(w, q)) this.pointed(w, q, lv.floor + 2.9, 2.6, h - 5, look);
    }
  }
  /** Pointed church window. */
  pointed(w, s, y, wide, high, look) {
    const m = this.m, a = s - wide / 2, b = s + wide / 2, t = y + high, uv = (p) => p.map(([u, v]) => [((u - a) / wide) * 0.45 * 8 + 0.2, ((v - y) / (high + wide)) * 0.45 * 8 + 0.2]);
    const shape = [[a, y], [b, y], [b, t], [s, t + wide * 0.75], [a, t]];
    m.face(shape.map(([u, v]) => w.at(u, v, 0.04)), uv(shape), L.window, [1, 0.96, 0.86]);
    w.quad(m, s - 0.05, s + 0.05, y, t + wide * 0.7, 0.07, L.paint, look.trim);
    for (const f of [0.3, 0.62, 0.95]) w.quad(m, a, b, y + high * f - 0.04, y + high * f + 0.04, 0.07, L.paint, look.trim);
    w.block(m, a - 0.34, a, y, t, 0.13, L.paint, look.trim, 0, { under: false }); w.block(m, b, b + 0.34, y, t, 0.13, L.paint, look.trim, 0, { under: false });
    w.block(m, a - 0.45, b + 0.45, y - 0.24, y, 0.28, L.paint, look.trim);
    m.beam(w.at(a - 0.2, t - 0.1, 0.08), w.at(s, t + wide * 0.75 + 0.2, 0.08), 0.16, L.paint, look.trim, 0.36); m.beam(w.at(b + 0.2, t - 0.1, 0.08), w.at(s, t + wide * 0.75 + 0.2, 0.08), 0.16, L.paint, look.trim, 0.36);
  }
  /** Square church tower with a louvred belfry and spire. */
  steeple(info, p, look) {
    const { b, lv, face } = info, m = this.m, h = wallHeight(b, p), f = new Frame(gridAngle(p.poly), ...p.poly[0]), r = bounds(f.poly(p.poly)), top = lv.floor + h;
    const w = r[2] - r[0], d = r[3] - r[1], list = this.shell(p.poly, lv.foot, lv.floor, top, look);
    const front = list.reduce((a, q) => (!a || q.n[0] * face[0] + q.n[1] * face[1] > a.n[0] * face[0] + a.n[1] * face[1] ? q : a), null);
    for (const q of list) {
      if (q.len < 4) continue;
      const bw = Math.min(3.4, q.len * 0.45), by = top - 7.2;
      if (this.open(q, q.len / 2) || h > 18) { q.quad(m, q.len / 2 - bw / 2, q.len / 2 + bw / 2, by, by + 5, 0.05, L.paint, [0.16, 0.15, 0.14]); for (let i = 0; i < 6; i++) q.block(m, q.len / 2 - bw / 2, q.len / 2 + bw / 2, by + 0.15 + i * 0.82, by + 0.42 + i * 0.82, 0.2, L.paint, shade(look.trim, 0.94)); }
      if (q === front && this.open(q, q.len / 2)) { door(m, q, q.len / 2, lv.floor, Math.min(4.6, q.len - 2.4), 7.4, { trim: look.trim, color: look.door, light: false, double: true, transom: 1.6 }); this.steps(q, q.len / 2, lv); }
      else if (h > 24 && this.open(q, q.len / 2)) this.pointed(q, q.len / 2, lv.floor + 3, 2, 5, look);
      cornice(m, q, 0, q.len, top + 0.4, 1.5, 0.8, look.trim, { brackets: 0 });
    }
    const over = 0.7, a = [r[0] - over, r[1] - over, r[2] + over, r[3] + over], apex = f.from((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), spire = Math.max(w, d) * 1.7;
    const c = f.rect(a), s = { roof: look.roof, roofColor: look.roofColor };
    for (let i = 0; i < 4; i++) { const q = c[(i + 1) % 4], t = c[i], l = Math.hypot(q[0] - t[0], q[1] - t[1]), e = Math.hypot(spire, l / 2); m.face([[q[0], top + 0.4, q[1]], [t[0], top + 0.4, t[1]], [apex[0], top + 0.4 + spire, apex[1]]], [[0, 0], [l, 0], [l / 2, e]], s.roof, s.roofColor); }
    const y = top + 0.4 + spire; m.beam([apex[0], y - 0.4, apex[1]], [apex[0], y + 3.2, apex[1]], 0.18, L.paint, [0.75, 0.7, 0.55]);
    const v = front.r; m.beam([apex[0] - v[0] * 0.8, y + 2.2, apex[1] - v[1] * 0.8], [apex[0] + v[0] * 0.8, y + 2.2, apex[1] + v[1] * 0.8], 0.18, L.paint, [0.75, 0.7, 0.55]);
  }

  /** Open porch or, on a business street, a posted canopy over the walk. */
  porch(info, p) {
    const { b, look, lv, main } = info, m = this.m, k = b.form || b.kind;
    if (k !== 'dwelling' && k !== 'church' && k !== 'school') { this.canopy(b, p, null, look); return; }
    const f = new Frame(gridAngle(p.poly), ...p.poly[0]), local = f.poly(p.poly), rects = rectangles(local), g = this.level(p.poly, 0);
    const deck = lv.floor - 0.25, ceil = Math.min(lv.floor - 1.5 + (this.stands(b)?.porch || 9.8), lv.floor + wallHeight(b, main) - 0.7), roofLook = { ...look, soffit: rgb(0xb8c4c0), edge: look.trim };
    m.prism(p.poly, g.foot, deck - 0.25, L.batten, shade(look.trim, 0.72), { top: false, ao0: 0.4, ao1: 0.7 });
    m.prism(p.poly, deck - 0.25, deck, L.paint, shade(look.trim, 0.9), { topLayer: L.plank, topColor: rgb(0xb5aca0), ao1: 0.8 });
    const free = (w, s) => { const [x, z] = w.plan(s, 0.9), q = this.site.at(x, z, true); return !q; };
    const outer = walls(p.poly).filter((w) => w.len > 2 && free(w, w.len / 2));
    const done = [];
    for (const w of outer) {
      const n = Math.max(1, Math.round(w.len / 7.5));
      for (let i = 0; i <= n; i++) { const [x, z] = w.plan(clamp((w.len * i) / n, 0.35, w.len - 0.35), -0.35); if (done.some((q) => Math.hypot(q[0] - x, q[1] - z) < 1.4)) continue; done.push([x, z]); post(m, x, z, deck, ceil, look.trim); }
      w.block(m, 0, w.len, ceil - 0.65, ceil, 0.05, L.paint, look.trim, -0.4);
      w.quad(m, 0, w.len, ceil - 0.65, ceil, -0.55, L.paint, shade(look.trim, 0.8));
    }
    const longest = outer.reduce((a, w) => (!a || w.len > a.len ? w : a), null);
    if (longest) {
      // On the two aligned houses the steps lead to the ground-floor door.
      const ref = this.stands(b), door = ref?.align1921 && ref.windows?.[b.faces]?.find(([kind, , y]) => kind === 'door' && y < 3);
      const step = door && Math.abs(longest.r[0]) > .9 ? (door[1] - longest.q[0]) / longest.r[0] : longest.len * (longest.len > 12 ? .5 : .35);
      this.steps(longest, step, { floor: deck + .1 });
    }
    for (const r of rects) {
      const side = this.attached(f, r) || 'v-', depth = side[0] === 'u' ? r[2] - r[0] : r[3] - r[1];
      const pitch = this.stands(b)?.porchPitch ?? .2;
      leanTo(m, f, r, ceil + .35 + depth * pitch, side, pitch, { ...roofLook, wall: look.wall }, { over: 0.75 });
    }
  }
  /** Side of a rectangle that leans on this building. */
  attached(f, r) {
    let best = 0, side = null;
    for (const [name, a, b, o] of [['v-', [r[0], r[1]], [r[2], r[1]], [0, -1.5]], ['v+', [r[0], r[3]], [r[2], r[3]], [0, 1.5]], ['u-', [r[0], r[1]], [r[0], r[3]], [-1.5, 0]], ['u+', [r[2], r[1]], [r[2], r[3]], [1.5, 0]]]) {
      let run = 0; for (let i = 0.5; i < 6; i++) { const q = this.site.at(...f.from(lerp(a[0], b[0], i / 6) + o[0], lerp(a[1], b[1], i / 6) + o[1])); if (q && q.index === this.index) run++; }
      run *= Math.hypot(b[0] - a[0], b[1] - a[1]); if (run > best) { best = run; side = name; }
    }
    return side;
  }
  canopy(b, p, rnd, look) {
    const m = this.m, f = new Frame(gridAngle(p.poly), ...p.poly[0]), g = this.level(p.poly, 0), r = bounds(f.poly(p.poly)), side = this.attached(f, r) || 'v-', depth = side[0] === 'u' ? r[2] - r[0] : r[3] - r[1];
    const y = g.floor + 9.6, k = b.form || b.kind, raw = k === 'elevator' || k === 'granary' || k === 'warehouse';
    if (raw) { // driveway shed of a grain house: a roof on posts over a raised floor
      m.prism(p.poly, g.foot, g.floor + 3, L.weathered, shade(RAW, 0.85), { topLayer: L.plank, topColor: [0.85, 0.82, 0.78], ao0: 0.5 });
      for (const [x, z] of f.rect([r[0] + 0.4, r[1] + 0.4, r[2] - 0.4, r[3] - 0.4])) post(m, x, z, g.floor + 3, g.floor + 13, shade(RAW, 0.6), 0.28, true);
      leanTo(m, f, r, g.floor + 13 + depth * 0.3, side, 0.3, { ...look, edge: shade(look.wallColor, 0.8) }, { over: 0.8 });
      return;
    }
    const awning = this.looks[b.id]?.awning;
    const canvas = awning?.years.includes(this.year) && awning.posts;
    const slope = .12;
    if (!canvas) leanTo(m, f, r, y + depth * slope, side, slope, { roof: L.plank, roofColor: [0.9, 0.88, 0.85], wall: L.paint, wallColor: look.trim, edge: look.trim, soffit: rgb(0x9a9184) }, { over: 0.3 });
    const w = walls(p.poly).filter((q) => { const [x, z] = q.plan(q.len / 2, 1); return !this.site.at(x, z); }).reduce((a, q) => (!a || q.len > a.len ? q : a), null);
    if (w) { const n = Math.max(1, Math.round(w.len / 9)); for (let i = 0; i <= n; i++) { const [x, z] = w.plan(clamp((w.len * i) / n, 0.4, w.len - 0.4), -0.5); post(m, x, z, this.ground(x, z) - .3, canvas ? g.floor + awning.edge + .8 : y - .1, look.trim, .19); } }
  }

  /** An open bell turret on a ridge. `at` is its place and `top` its peak, in feet above the floor. */
  bells({ lv, look }, { at: [x, z], top, wide }) {
    const m = this.m, f = new Frame(), r = wide / 2, peak = lv.floor + top, eave = peak - wide * .665, base = peak - wide * 1.71;
    m.prism(f.rect([x - r, z - r, x + r, z + r]), base - 3.5, base, look.wall, look.wallColor);
    for (const [u, v] of f.rect([x - r + .2, z - r + .2, x + r - .2, z + r - .2])) post(m, u, v, base, eave, look.trim, .18, true);
    bell(m, x, z, base + .3, wide * .22, eave - .1);
    hip(m, f, [x - r, z - r, x + r, z + r], eave, 1.33, { ...look, edge: look.trim, soffit: shade(look.trim, .8) }, { over: .8 });
  }
  /** Business building: glazed shopfront under a false front or cornice, plain body behind. */
  shop(info, p) {
    const { b, look, lv, face } = info, m = this.m, k = b.form || b.kind, rnd = this.roll(b, 'shop'), h = wallHeight(b, p), n = Math.max(1, Math.floor(this.looks[b.id]?.floors?.[this.year] || p.storeys || 1));
    const f = new Frame(gridAngle(p.poly), ...p.poly[0]), local = f.poly(p.poly), rects = rectangles(local), list = walls(p.poly);
    const fu = face[0] * f.c + face[1] * f.s, fv = -face[0] * f.s + face[1] * f.c, dir = Math.abs(fu) > Math.abs(fv) ? (fu > 0 ? 'u+' : 'u-') : fv > 0 ? 'v+' : 'v-';
    // the front is the widest wall on the street side
    const reach = (w) => (w.p[0] + w.q[0]) / 2 * face[0] + (w.p[1] + w.q[1]) / 2 * face[1];
    const facing = list.filter((w) => w.n[0] * face[0] + w.n[1] * face[1] > 0.8), far = Math.max(...facing.map(reach));
    const fronts = facing.filter((w) => reach(w) > far - 5 && w.len > 4), front = fronts.reduce((a, w) => (!a || w.len > a.len ? w : a), null) || facing[0] || list[0];
    const printed = p.height || p.height_from, top = lv.floor + h, body = look.masonry || printed && n > 1 ? top - 1.6 : top;
    const party = look.masonry ? look : { ...look, wall: look.wall === L.clapboard && rnd() < 0.35 ? L.weathered : look.wall, wallColor: look.wall === L.clapboard ? shade(look.wallColor, 0.97) : look.wallColor };
    if (party.wall === L.weathered) party.wallColor = shade(RAW, 1.15);
    this.shell(p.poly, lv.foot, lv.floor, body, party, { skip: (w) => fronts.some((q) => q.p === w.p && q.q === w.q) || (Math.abs(w.p[0] - front.p[0]) < 0.01 && Math.abs(w.p[1] - front.p[1]) < 0.01) });
    // roof: low and falling to the rear under metal or composition, a gable hidden by the front under shingles
    const roofLook = { ...party, edge: shade(party.wallColor, 0.85), soffit: [0.5, 0.46, 0.4], barge: false, ridge: true };
    let crest = body;
    const main = rects[0], wide = dir[0] === 'u' ? main[3] - main[1] : main[2] - main[0], depth = dir[0] === 'u' ? main[2] - main[0] : main[3] - main[1];
    if (look.flat || wide > 46) {
      for (const r of rects) { const dd = dir[0] === 'u' ? r[2] - r[0] : r[3] - r[1], s = Math.min(0.04, 2.4 / dd); leanTo(m, f, r, body + 0.9, dir, s, { ...roofLook, roof: look.flat ? look.roof : L.composition }, { over: 0.4 }); }
      crest = body + 0.9;
    } else if (info.display === 'gable') {
      crest = gable(m, f, main, body, dir[0], .7, { ...roofLook, barge: true }, { over: .85, rake: .9 });
    } else {
      const rise = info.display && info.cornice ? clamp(info.cornice - body - .3, .5, 7.5) : 7.5;
      for (const r of rects) crest = Math.max(crest, gable(m, f, r, body, dir[0], Math.min(.42, rise / (wide / 2)), roofLook, { over: .6, rake: .5, cut: dir === 'u+' || dir === 'v+' ? [0, .52] : [.52, 0], inset: dir === 'u+' || dir === 'v+' ? [0, .3] : [.3, 0] }));
    }
    if (info.display) {
      if (!info.shared || p === b._main) shopDisplay(this, info, info.shared || front, body, crest);
    } else for (const w of fronts) this.front(info, w, w === front, crest, body, n);
    // rear and side openings
    for (const w of list) {
      if (fronts.includes(w) || w.len < 5) continue;
      const rear = w.n[0] * face[0] + w.n[1] * face[1] < -0.8, per = h / n, turn = w.n[0] * face[1] - w.n[1] * face[0] > 0 ? 'right' : 'left';
      for (let s = 0; s < n; s++) spaced(w.len, rear ? 8 : 12, rear ? 3.6 : 7).forEach((q, i) => {
        if (!this.open(w, q, 4) || !rear && look.plainSides) return;
        const own = this.roll(b, [rear ? 'rear' : turn, s, i].join(' '));
        if (rear && s === 0 && i === 0) { door(m, w, q, lv.floor, 3, 6.8, { trim: look.trim, color: look.door, light: false }); this.steps(w, q, lv); return; }
        if (s === 0 && !rear && k !== 'hotel' && own() < 0.6) return;
        sash(m, w, q, lv.floor + s * per + 2.8, 2.6, Math.min(4.8, per - 4), { trim: look.masonry ? rgb(0xd8ccb2) : look.trim, bars: 2, glass: own.pick(['dark', 'shade', 'curtains']), hood: look.masonry });
      });
    }
    this.ridge = null;
    const [x, z] = f.from(lerp(main[0], main[2], 0.5) + (dir[0] === 'u' ? (dir === 'u+' ? -depth * 0.28 : depth * 0.28) : wide * 0.3), lerp(main[1], main[3], 0.5) + (dir[0] === 'v' ? (dir === 'v+' ? -depth * 0.28 : depth * 0.28) : wide * 0.3));
    if (k !== 'garage') { chimney(m, x, z, body - 1, crest + 2.6, 1.7, [0.95, 0.9, 0.86], f.angle); if (this.roll(b, 'chimney')() < 0.5) this.smoke.push({ x, y: crest + 3, z, size: 1, id: this.index }); }
  }

  /** The street wall of a shop. */
  front(info, w, principal, crest, body, n) {
    const { b, look, lv } = info, m = this.m, k = doorsFor(b), rnd = (name) => this.roll(b, name), trim = look.trim, h = wallHeight(b, info.main), len = w.len;
    const printed = info.main.height || info.main.height_from, masonry = look.masonry, top = principal && info.cornice || Math.max(body + (masonry ? 2.2 : printed && n > 1 ? 1.6 : n > 1 ? 3 : 3.4), masonry ? 0 : Math.min(crest + 0.6, body + 6.5)), wall = look.wall === L.weathered ? L.clapboard : look.wall;
    const color = look.wall === L.weathered ? shade(look.wallColor, 1.05) : look.wallColor, per = n > 1 ? Math.min(h / n, 12.5) : h, shopTop = lv.floor + Math.min(per - 0.8, 10.6);
    const quad = (a, c, y0, y1, o = 0, l = wall, col = color, ao = 1) => w.quad(m, a, c, y0, y1, o, l, col, ao);
    // false front keeps its thickness where it rises over the roof
    const back = 0.55, A = (s, y) => w.at(s, y, 0), B = (s, y) => w.at(s, y, -back);
    m.face([B(len, body - 0.5), B(0, body - 0.5), B(0, top), B(len, top)], [[0, 0], [len, 0], [len, top - body], [0, top - body]], L.weathered, shade(RAW, 0.9), 0.9);
    m.face([B(0, body - 0.5), A(0, body - 0.5), A(0, top), B(0, top)], [[0, 0], [back, 0], [back, 4], [0, 4]], L.paint, shade(color, 0.92));
    m.face([A(len, body - 0.5), B(len, body - 0.5), B(len, top), A(len, top)], [[0, 0], [back, 0], [back, 4], [0, 4]], L.paint, shade(color, 0.92));
    m.face([A(0, top), A(len, top), B(len, top), B(0, top)], [[0, 0], [len, 0], [len, back], [0, back]], L.paint, trim);
    const works = k === 'smithy' || DRIVEN.has(k);
    const restaurant = principal && this.looks[b.id]?.restaurant?.includes(this.year);
    if (works || !principal || len < 9 || k === 'hall' || (k === 'hotel' && !restaurant)) {
      quad(0, len, lv.foot, lv.floor - 0.3, 0.04, masonry ? wall : L.stone, masonry ? color : [0.8, 0.78, 0.74], [0.55, 0.55, 0.8, 0.8]);
      quad(0, len, lv.floor - 0.3, top, 0, wall, color, [0.8, 0.8, 1, 1]);
      if (works && principal) {
        const dw = Math.min(k === 'garage' ? 12 : 9, len * 0.5), at = len * (len > 26 ? 0.36 : 0.5); barnDoor(m, w, at, lv.floor - 0.3, dw, Math.min(k === 'garage' ? 10 : 9, h - 1), { color: look.door, trim });
        for (const q of [len * 0.12, len * 0.68, len * 0.88]) if (Math.abs(q - at) > dw / 2 + 2.4) sash(m, w, q, lv.floor + 3, k === 'garage' ? 5 : 2.8, 5, { trim, bars: 3, glass: 'dark' });
      } else {
        const spots = spaced(len, 7.2, Math.min(4.6, len * 0.3)), mid = Math.floor(spots.length / 2);
        spots.forEach((q, i) => { if (i === mid && principal) { door(m, w, q, lv.floor, k === 'hall' ? 5.4 : 3.2, 7.4, { trim, color: look.door, transom: 1.4, double: k === 'hall' }); this.steps(w, q, lv); } else sash(m, w, q, lv.floor + 2.5, 2.9, Math.min(6, per - 4), { trim, bars: 2, glass: k === 'hotel' ? 'curtains' : 'goods', hood: masonry }); });
      }
    } else {
      // glazed shopfront with a recessed door between display windows
      const pier = Math.min(1.3, len * 0.07), sill = lv.floor + 2, head = shopTop - 1.7, inset = len > 15 ? 3.2 : 0.35, dw = 3.1, mid = len > 19 || rnd('door')() < 0.6 ? len / 2 : len * 0.72, e0 = mid - dw / 2 - (inset > 1 ? 1.2 : 0.4), e1 = mid + dw / 2 + (inset > 1 ? 1.2 : 0.4);
      quad(0, len, lv.foot, lv.floor - 0.05, 0.03, masonry ? wall : L.stone, masonry ? color : [0.72, 0.7, 0.66], [0.5, 0.5, 0.75, 0.75]);
      for (const [a, c] of [[0, pier], [len - pier, len]]) { quad(a, c, lv.floor - 0.05, shopTop, 0, masonry ? wall : L.paint, masonry ? color : trim); w.block(m, a + 0.12, c - 0.12, lv.floor, shopTop - 0.4, 0.16, masonry ? wall : L.paint, masonry ? color : shade(trim, 0.95), 0, { under: false }); }
      const bulk = rnd('bulkhead').pick([rgb(0x54402f), rgb(0x4a5647), rgb(0x6b3b2c), shade(trim, 0.86)]);
      const pane = (P, uv) => m.face(P, uv.map(([u, v]) => [u * 8, v * 8]), L.window, [1, 1, 1]);
      for (const [a, c] of [[pier, e0], [e1, len - pier]]) {
        if (c - a < 1.2) { quad(a, c, lv.floor, shopTop, 0, L.paint, trim); continue; }
        w.block(m, a, c, lv.floor, sill, 0.05, L.paint, bulk, 0, { under: false });
        const panels = Math.max(1, Math.round((c - a) / 3)); for (let i = 0; i < panels; i++) { const p0 = a + ((c - a) * (i + 0.12)) / panels, p1 = a + ((c - a) * (i + 0.88)) / panels; quad(p0, p1, lv.floor + 0.4, sill - 0.35, 0.075, L.paint, shade(bulk, 1.25)); }
        w.block(m, a, c, sill, sill + 0.22, 0.2, L.paint, trim);
        const lights = Math.max(1, Math.round((c - a) / 5.2));
        for (let i = 0; i < lights; i++) {
          const g0 = a + ((c - a) * i) / lights, g1 = a + ((c - a) * (i + 1)) / lights;
          pane([w.at(g0, sill, -0.12), w.at(g1, sill, -0.12), w.at(g1, head, -0.12), w.at(g0, head, -0.12)], [[0.5, 0], [1, 0], [1, 0.5], [0.5, 0.5]]);
          pane([w.at(g0, head + 0.3, -0.12), w.at(g1, head + 0.3, -0.12), w.at(g1, shopTop - 0.3, -0.12), w.at(g0, shopTop - 0.3, -0.12)], [[0.05, 0.05], [0.45, 0.05], [0.45, 0.15], [0.05, 0.15]]);
          for (const q of [g0, g1]) w.block(m, q - 0.12, q + 0.12, sill, shopTop, 0.1, L.paint, trim, -0.1, { under: false });
        }
        w.block(m, a, c, head, head + 0.3, 0.14, L.paint, trim, -0.1); w.block(m, a, c, shopTop - 0.3, shopTop, 0.1, L.paint, trim, -0.1);
      }
      // the recess
      const dark = shade(trim, 0.8), D = (s, y, o) => w.at(s, y, -o), d0 = mid - dw / 2, d1 = mid + dw / 2;
      m.face([D(e0, lv.floor, 0), D(e1, lv.floor, 0), D(d1, lv.floor, inset), D(d0, lv.floor, inset)], [[0, 0], [5, 0], [4, 3], [1, 3]], L.plank, [0.9, 0.88, 0.84], 0.7);
      m.face([D(d0, shopTop, inset), D(d1, shopTop, inset), D(e1, shopTop, 0), D(e0, shopTop, 0)], [[0, 0], [5, 0], [4, 3], [1, 3]], L.paint, dark, 0.6);
      for (const [s0, o0, s1, o1] of [[e0, 0, d0, inset], [d1, inset, e1, 0]]) {
        m.face([D(s0, lv.floor, o0), D(s1, lv.floor, o1), D(s1, sill, o1), D(s0, sill, o0)], [[0, 0], [3, 0], [3, 2], [0, 2]], L.paint, bulk, 0.75);
        m.face([D(s0, sill, o0), D(s1, sill, o1), D(s1, shopTop, o1), D(s0, shopTop, o0)], [[4, 0], [8, 0], [8, 4], [4, 4]], L.window, [0.92, 0.92, 0.92], 0.85);
      }
      const iw = new Wall(w.plan(len, -inset), w.plan(0, -inset)); // inner wall carries the door
      iw.quad(m, d0, d1, lv.floor, shopTop, 0, L.paint, dark, 0.7); door(m, iw, mid, lv.floor, dw - 0.7, 7, { trim: shade(trim, 0.92), color: look.door, transom: Math.max(0.6, shopTop - lv.floor - 8.2) });
      quad(0, len, shopTop, top, 0, wall, color);
      const canvas = rnd('awning'), hung = principal && this.looks[b.id]?.awning; // taken down for the winter
      if (hung?.years.includes(this.year)) this.awning(w, pier * 0.6, len - pier * 0.6, info.grade + hung.top, canvas, hung);
      else if (canvas() < 0.42 && this.year !== 1904 && this.year !== 1913) this.awning(w, pier * 0.6, len - pier * 0.6, shopTop + 0.2, canvas);
    }
    if (restaurant) {
      for (const middle of [.31, .72]) for (const offset of [-1.45, 1.45]) {
        sash(m, w, len * middle + offset, lv.floor + per + 2, 2.65, 6, { trim, bars: 1, glass: 'curtains', hood: true });
      }
      // The painted board over the door was repeated on a post at the walk.
      const edge = w.plan(len * .66, 7.5), inner = w.plan(len * .66, .45);
      m.beam(w.at(len * .66, info.grade, 7.5), w.at(len * .66, shopTop + 4, 7.5), .22, L.paint, trim);
      for (const face of [new Wall(inner, edge), new Wall(edge, inner)]) {
        face.block(m, 0, face.len, shopTop + 2.45, shopTop + 3.85, .09, L.paint, trim);
        this.signs?.board(m, face, 0, face.len, shopTop + 2.45, shopTop + 3.85, .11, 'RESTAURANT', null, 'white');
      }
    } else if (n > 1) for (let s = 1; s < n; s++) spaced(len, len > 34 ? 7.6 : 6.4, Math.min(4.2, len * 0.24)).forEach((q, i) => sash(m, w, q, lv.floor + s * per + 2, 2.8, Math.min(6, per - 4), { trim, bars: 2, glass: rnd(['front', s, i].join(' ')).pick(['curtains', 'shade', 'dark']), hood: true }));
    if (!masonry) for (const [a, c] of [[0, 0.7], [len - 0.7, len]]) w.block(m, a, c, n > 1 ? shopTop + 0.2 : lv.floor, top - 0.6, 0.14, L.paint, trim, 0, { under: false });
    // sign band and cornice
    const text = restaurant ? 'RESTAURANT' : principal ? signText(b) : '', bandTop = n > 1 ? shopTop + 2.5 : Math.min(top - 1.6, shopTop + 3.1), signH = clamp(len * 0.09, 1.3, 2.1);
    if (n > 1) { w.block(m, 0, len, shopTop, shopTop + 0.55, 0.34, L.paint, trim); }
    if (text && this.signs) {
      const wide = Math.min(len - 2.4, text.length * signH * 0.62 + 2), y1 = n > 1 ? shopTop + 0.75 + signH : bandTop, y0 = y1 - signH, a = len / 2 - wide / 2;
      if (wide > 3 && y1 < top - 0.8) { w.block(m, a - 0.12, a + wide + 0.12, y0 - 0.12, y1 + 0.12, 0.14, L.paint, shade(trim, 0.7)); this.signs.board(m, w, a, a + wide, y0, y1, 0.16, text, rnd('sign'), restaurant ? 'white' : undefined); }
    }
    const crown = rnd('cornice'), plain = this.looks[b.id]?.plainCornice?.includes(this.year), style = masonry ? 'corbel' : plain ? 'plain' : crown() < (n > 1 ? 0.85 : 0.5) ? 'bracket' : 'cap';
    if (style === 'corbel') { cornice(m, w, 0, len, top, 2.2, 0.75, rgb(0xcbbfa6), { brackets: 2.2, accent: shade(color, 0.8), layer: L.paint }); }
    else if (style === 'bracket') cornice(m, w, 0, len, top + 0.3, n > 1 ? 2.6 : 1.8, n > 1 ? 1.35 : 0.95, trim, { brackets: 2.8 });
    else { w.block(m, -0.15, len + 0.15, top - 0.35, top + 0.08, 0.42, L.paint, trim); if (style === 'cap' && crown() < 0.4 && len > 14) { const g = len * 0.22, u = 1.7; quad(g, len - g, top, top + u, 0, wall, color); w.block(m, g - 0.15, len - g + 0.15, top + u, top + u + 0.36, 0.4, L.paint, trim); m.face([w.at(len - g, top, -0.4), w.at(g, top, -0.4), w.at(g, top + u, -0.4), w.at(len - g, top + u, -0.4)], [[0, 0], [8, 0], [8, 2], [0, 2]], L.weathered, RAW); } }
  }

  /** `hung` gives an awning measured in a photograph: its top and lower edge above the ground, its reach, plain
   *  canvas and any `text` painted on the valance. */
  awning(w, a, c, y, rnd, hung) {
    const m = this.m, out = hung?.out ?? 6, drop = hung ? hung.top - hung.edge - .8 : 2.7, base = hung ? rgb(0xece6d6) : rnd.pick([rgb(0xe9e1cc), rgb(0xd9cdb0), rgb(0xe4ddd0)]), stripe = hung ? base : rnd.pick([rgb(0x8b3a2e), rgb(0x3f5a4c), rgb(0x3c4d66), base]), n = Math.max(2, Math.round((c - a) / 1.6));
    for (let i = 0; i < n; i++) {
      const s0 = a + ((c - a) * i) / n, s1 = a + ((c - a) * (i + 1)) / n, col = i % 2 ? stripe : base, P = [w.at(s0, y - drop, out), w.at(s1, y - drop, out), w.at(s1, y, 0.1), w.at(s0, y, 0.1)], uv = [[0, 0], [1, 0], [1, 6], [0, 6]];
      m.face(P, uv, L.stucco, col); m.face(P.slice().reverse(), uv, L.stucco, shade(col, 0.75), 0.7);
      const V = [w.at(s0, y - drop - 0.8, out), w.at(s1, y - drop - 0.8, out), P[1], P[0]]; m.face(V, uv, L.stucco, shade(col, 0.95)); m.face(V.slice().reverse(), uv, L.stucco, shade(col, 0.7));
    }
    for (const s of [a, c]) m.beam(w.at(s, y - drop, 0.05), w.at(s, y - drop, out), 0.08, L.paint, [0.2, 0.19, 0.18]);
    if (hung?.text) this.signs?.board(m, w, a + 0.5, c - 0.5, y - drop - 0.72, y - drop - 0.06, out + 0.03, hung.text, null, 'stencil');
  }
}

const QUIET = /vacant|warehouse|wareroom|storage|office|erected|to be a store|not marked|not in use|hall$|dwelling/i;
/** Lettering repeats the use or name printed on the survey; it is not a record of the real signs. */
export function signText(b) {
  const u = b.use;
  if (/^Hotel Knickerbocker|^Knickerbocker/.test(u)) return 'KNICKERBOCKER HOTEL';
  if (/Commercial House/.test(u)) return 'COMMERCIAL HOUSE';
  if (/Eureka Bazaar/.test(u)) return 'EUREKA BAZAAR';
  if (/Opera House/.test(u)) return 'OPERA HOUSE';
  if (/^(Livery|Feed and livery)/.test(u)) return 'LIVERY & FEED';
  if (/^Variety/.test(u)) return 'VARIETY STORE';
  if (/Electric light|Light & Power/.test(u)) return 'ELECTRIC LIGHT';
  if (/^Fire/.test(u)) return 'FIRE DEPT.';
  if (/^City Hall|^Town Hall/.test(u)) return 'CITY HALL';
  if (/^General (store|merch)/.test(u)) return 'GENERAL MERCHANDISE';
  if (/^Garage/.test(u)) return 'GARAGE';
  if (/^Post office/.test(u)) return 'POST OFFICE';
  if (/^Insurance/.test(u)) return 'INSURANCE';
  if (QUIET.test(u)) return '';
  return u.replace(/\s*\(.*$/, '').replace(/,? etc\.?/, '').replace(/,.*$/, '').replace(/ and /g, ' & ').toUpperCase();
}
export { WHITE, OLD_WHITE, RAW, ROOFS, HOUSE_PAINT, BARN, RAIL };
