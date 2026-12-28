// The buildings of 2026. Outline, heights, roof and roof color are measured. Walls, windows, doors and lettering
// are imagined from the building's use, except where a record describes the front (looks.js).
import { Wall, area, bounds, centroid, clamp, clockwise, lerp, rgb, seeded, shade } from '../kit.js';
import { chimney, spaced } from '../carpentry.js';
import { Site, oldPaint } from '../buildings.js';
import { along, cover, heightAt, offset, planes, profile, slope } from './roofs.js';
import { BRICKS, DOORS, HAND, HOUSES, KEPT, PAINT, SIGNS, SKIN as S, STEEL, WHITE, draw } from './looks.js';
import { BRONZE, CEMENT, SILVER, VINYL, awning, door, overhead, pane, ring, sash, shopfront, stoop } from './openings.js';
import { porch, recess, sheltered } from './porch.js';
import { SEEN, dressed } from './seen.js';

const SHOP = new Set(['store', 'bank', 'office', 'hall', 'hotel', 'fire', 'garage', 'lumber']), PLAIN = new Set(['warehouse', 'granary', 'garage', 'fire', 'lumber', 'elevator']);
const MEAN = { [S.asphalt]: 1.16, [S.seam]: 1.02, [S.membrane]: 1.03 }, FACE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }, STONE = rgb(0xd8d2c4), FASCIA = rgb(0xeeeeea);
const hex = (c) => rgb(parseInt(c.slice(1), 16)), size = (q) => q.area * Math.min(2, q.p.storeys || 1);

export class ModernBuilder {
  constructor(mesher, survey, ground, signs) {
    Object.assign(this, { m: mesher, survey, ground, signs, site: new Site(survey.buildings), smoke: [], doors: [], known: new Map(), hard: () => 0 });
  }
  /** A part with its roof planes and the lie of the ground round it. */
  part(p) {
    if (this.known.has(p)) return this.known.get(p);
    const poly = clockwise(p.poly), g = (this.raised(poly) ? offset(poly, poly.map(() => -1)) : poly).map(([x, z]) => this.ground(x, z)), mean = g.reduce((a, b) => a + b, 0) / g.length, q = { p, poly, mean, hi: Math.max(...g), lo: Math.min(...g), roof: planes(p, mean), area: Math.abs(area(poly)) };
    this.known.set(p, q); return q;
  }
  /** Whether a corner may lie on the edge of a raised lot, where the ground drops. */
  raised(poly) { return (this.survey.lots || []).some((l) => { const [x0, z0, x1, z1] = bounds(l.poly); return poly.some(([x, z]) => x > x0 - 2 && x < x1 + 2 && z > z0 - 2 && z < z1 + 2); }); }
  /** The roof standing just outside a wall, if there is one. */
  beside(w, s, out = .9) { const [x, z] = w.plan(s, out), q = this.site.at(x, z); return q && !q.part.open ? { y: heightAt(this.part(q.part).roof, x, z), index: q.index, part: q.part } : null; }
  /** True where a window from y up to the eaves would look into the open. */
  clear(w, s, half, y) { return [-half, 0, half].every((d) => s + d > .3 && s + d < w.len - .3 && [.9, 3.2].every((o) => { const n = this.beside(w, s + d, o + (w.inset || 0)); return !n || n.y < y - .4; })); }
  headroom(w, s, half) { return Math.min(along(w.line, s - half), along(w.line, s + half)); }

  raise(b) {
    const rnd = seeded(b.id), seen = SEEN[b.id], hand = seen?.hand || HAND[b.id] || {}, parts = b.parts.map((p) => this.part(p)), solid = parts.filter((q) => !q.p.open), main = (solid.length ? solid : parts).reduce((a, q) => (size(q) > size(a) ? q : a)), k = b.kind;
    const t = { b, rnd, hand, k, main, parts, walls: [], face: FACE[b.faces] || this.street(main) }; b._main = main.p;
    t.look = this.look(t); t.home = k === 'dwelling' || k === 'hotel' && main.p.storeys < 2 || k === 'shed' || k === 'autohouse' || k === 'bandstand';
    const rise = k === 'dwelling' ? (main.p.height > 10.4 ? 1.9 : 1.1) : k === 'church' || k === 'school' ? 1.2 : b.id === 'market-113-b' ? 3 : k === 'hotel' ? .7 : .3; t.floor = main.hi + rise;
    for (const [i, q] of parts.entries()) if (hand.skip?.includes(i)) continue; else if (q.p.open) this.shelter(t, q); else if (k === 'bandstand') this.gazebo(t, q); else this.body(t, q);
    if (k === 'bandstand') return; // all posts and roof
    t.out = t.walls.filter((w) => w.open && w.len > 3.2); t.front = hand.porch ? null : this.frontWall(t); if (hand.porch) porch(this, t);
    if (seen) dressed(this, t); else if (k === 'dwelling') this.house(t); else if (k === 'autohouse') this.carport(t); else if (k === 'church') this.church(t); else if (k === 'hotel') this.lodging(t);
    else if (k === 'shed') this.shed(t); else if (PLAIN.has(k) || k === 'stable') this.works(t); else this.shop(t);
  }

  /** Direction to the nearest street. */
  street(q) {
    const [x, z] = centroid(q.poly); let best = null;
    for (const s of this.survey.streets) for (let i = 1; i < s.line.length; i++) { const [a, b] = [s.line[i - 1], s.line[i]], u = b[0] - a[0], v = b[1] - a[1], f = clamp(((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1), 0, 1), p = a[0] + u * f - x, r = a[1] + v * f - z, d = Math.hypot(p, r); if (!best || d < best.d) best = { d, v: [p / d, r / d] }; }
    return best ? best.v : [0, 1];
  }

  look({ b, rnd, hand, k, main }) {
    const given = b.parts.map((p) => p.wall).find(Boolean), steel = PLAIN.has(k), l = { trim: VINYL, base: CEMENT };
    const [kept, paint] = [KEPT[b.id]].flat(), old = k === 'dwelling' && !given && !kept && !SEEN[b.id] && !Object.keys(hand).length && b.line && oldPaint(b); let wall = hand.wall || kept, color = hand.color || paint;
    if (old) [wall, color] = ['lap', old]; // a house of the old maps keeps its imagined paint
    if (!wall) {
      if (given === 'brick') wall = 'brick'; else if (given === 'concrete') wall = 'block'; else if (given === 'iron') wall = 'ribbed';
      else if (steel) wall = 'ribbed';
      else if (k === 'dwelling') wall = /Mobile/.test(b.use) ? 'ribbed' : draw(rnd, [['lap', 60], ['wide', 24], ['stucco', 9], ['brick', given ? 0 : 4]]);
      else if (k === 'autohouse' || k === 'shed') wall = main.area > 1400 ? 'ribbed' : draw(rnd, [['lap', 46], ['wide', 26], ['ribbed', 22], ['stucco', 4]]);
      else if (k === 'church') wall = draw(rnd, [['lap', 2], ['brick', 2]]); else wall = draw(rnd, [['brick', 34], ['stucco', 26], ['ribbed', 24], ['wide', 16]]);
    }
    if (!color) color = wall === 'brick' ? draw(rnd, BRICKS) : wall === 'ribbed' && k !== 'dwelling' ? draw(rnd, STEEL) : wall === 'block' ? draw(rnd, [[WHITE, 3], [PAINT.CREAM, 2], [[.86, .85, .83], 2]]) : wall === 'stucco' ? draw(rnd, [[PAINT.CREAM, 5], [WHITE, 3], [PAINT.ALMOND, 2], [PAINT.TAN, 1]]) : draw(rnd, HOUSES);
    if (k === 'elevator') { wall = 'ribbed'; color = b.id === 'f4-elevator-1' ? rgb(0xc9c8c2) : rgb(0xe3e5e4); }
    Object.assign(l, { wall: S[wall], color, masonry: ['brick', 'block', 'stucco'].includes(wall), steel: wall === 'ribbed' && k !== 'dwelling' });
    if (hand.base) l.base = hand.base; if (hand.trim) l.trim = hand.trim; else if (!l.steel && color !== WHITE && rnd() < .12) l.trim = PAINT.ALMOND; if (l.steel && !hand.trim) l.trim = draw(rnd, [[WHITE, 5], [shade(color, .62), 3], [rgb(0x5b4636), 1]]);
    l.door = rnd.pick(DOORS); l.over = hand.over ?? (k === 'dwelling' ? 1.35 : k === 'church' ? 1.1 : steel ? .7 : .8); l.brick = l.wall === S.brick;
    return l;
  }
  /** Covering and color of one roof. Bright roofs without a record are taken for metal. */
  roofLook(t, q) {
    if (t.hand.roofs) return { layer: S[t.hand.roofs[0]], color: t.hand.roofs[1] };
    const c = q.p.roof_color ? hex(q.p.roof_color) : [.5, .49, .46], bright = Math.min(...c), low = slope(q.roof) < .1, k = t.k;
    const layer = t.hand.roof ? S[t.hand.roof] : low ? S.membrane : q.p.roof === 'metal' ? S.seam : q.p.roof ? S.asphalt : PLAIN.has(k) || bright > .74 || (SHOP.has(k) && bright > .6) ? S.seam : S.asphalt;
    return { layer, color: shade(c, MEAN[layer] || 1) };
  }

  /** Walls and roof of one part. The surveyed outline is the edge of the roof, so open walls stand back under the eaves. */
  body(t, q) {
    const { look, k } = t, m = this.m, { p, poly, roof } = q, r = this.roofLook(t, q), low = r.layer === S.membrane, small = q.area < 130, high = Math.max(...poly.map(([x, z]) => heightAt(roof, x, z)));
    const flush = (SHOP.has(k) || k === 'school') && (low || look.masonry) && !['hotel', 'garage'].includes(k) || k === 'elevator', over = flush ? 0 : small ? Math.min(.6, look.over) : look.over, edges = poly.map((a, i) => new Wall(a, poly[(i + 1) % poly.length]));
    for (const w of edges) {
      let mine = 0, other = 0, tall = 0, cover = 0; const n = 6, eave = Math.min(heightAt(roof, ...w.plan(0)), heightAt(roof, ...w.plan(w.len)));
      for (let i = 0; i < n; i++) { const o = this.beside(w, w.len * (i + .5) / n); if (!o) continue; if (o.index === this.index) { mine++; if (o.y > eave + .2 || (Math.abs(o.y - eave) <= .2 && this.part(o.part).area > q.area)) tall++; } else other++; if (o.y > heightAt(roof, ...w.plan(w.len * (i + .5) / n)) - .25) cover++; }
      w.joined = mine >= n / 2; w.party = other >= n * .4; w.hidden = cover === n; w.into = w.joined && tall >= mine / 2;
    }
    const parapet = flush && t.hand.parapet !== false && (k !== 'elevator' || !p.top), thick = r.layer === S.seam ? .32 : small ? .36 : .52;
    // the boards along a roof stand a little in front of the wall below
    const wallBy = edges.map((w) => (w.joined ? (w.into ? .9 : 0) : w.party ? 0 : -Math.min(over, w.len * .2))), roofBy = edges.map((w) => (w.joined && w.into ? .9 : w.joined || w.party || flush ? (parapet ? 0 : .05) : .12)), under = t.hand.porch && sheltered(t.hand.porch, p), inner = offset(poly, wallBy).map((c) => (under ? recess(t.hand.porch, c) : c)), outer = offset(poly, roofBy), floor = Math.max(t.floor, q.hi + .25);
    // walls
    inner.forEach((a, i) => {
      const e = edges[i], w = new Wall(a, inner[(i + 1) % inner.length]); if (w.len < .4 || w.n[0] * e.n[0] + w.n[1] * e.n[1] < .5) return;
      const front = w.n[0] * t.face[0] + w.n[1] * t.face[1] > .8; w.line = profile(w, roof).map(([s, y]) => [s, y - (parapet ? 0 : .08)]);
      if (parapet && !e.joined) { const top = Math.max(...w.line.map((c) => c[1])); w.parapet = true; w.line = front ? [[0, Math.max(top, high) + (p.storeys > 1 ? 1.6 : 2)], [w.len, Math.max(top, high) + (p.storeys > 1 ? 1.6 : 2)]] : w.line.map(([s, y]) => [s, y + .7]); }
      Object.assign(w, { part: q, open: !e.joined && !e.party && !(under && front), front, floor, joined: e.joined, party: e.party, low: this.ground(...w.plan(w.len / 2, 1)), inset: Math.max(0, -wallBy[i]), porch: under && w.n[1] > .8 }); t.walls.push(w);
      if (!(e.hidden && !w.parapet)) this.wall(t, w, q);
    });
    // roof, underside and the boards along its edge
    const shift = (this.index * 7.3) % 8; cover(m, outer, roof, r.layer, r.color, { shift });
    if (parapet) return;
    if (over > .3) cover(m, outer, roof, S.paint, look.steel ? shade(look.trim, .9) : FASCIA, { drop: thick, under: true, ao: .5 });
    outer.forEach((a, i) => {
      if (edges[i].joined && edges[i].into) return; const w = new Wall(a, outer[(i + 1) % outer.length]); if (w.len < .3) return; const line = profile(w, roof);
      for (let j = 1; j < line.length; j++) { const [[s0, y0], [s1, y1]] = [line[j - 1], line[j]]; m.face([w.at(s0, y0 - thick), w.at(s1, y1 - thick), w.at(s1, y1), w.at(s0, y0)], [[s0, 0], [s1, 0], [s1, thick], [s0, thick]], S.paint, look.steel ? look.trim : k === 'dwelling' || k === 'autohouse' ? look.trim : FASCIA, .95); }
    });
    if (r.layer === S.asphalt && p.ridge && !small) { const [c, d] = p.ridge, y = Math.max(q.mean + (p.top || 0)); if (p.roof_shape !== 'arch') m.beam([c[0], y + .02, c[1]], [d[0], y + .02, d[1]], .62, S.paint, shade(r.color, .66), .1); }
  }

  /** One wall from the ground to the roof, with its foundation, corner boards and parapet cap. */
  wall(t, w, q) {
    const { look, hand } = t, m = this.m, floor = w.floor, front = w.front && hand.face, at = t.parts.indexOf(q), own = hand.dress && (hand.dress[(Math.abs(w.n[0]) > Math.abs(w.n[1]) ? (w.n[0] > 0 ? 'e' : 'w') : w.n[1] > 0 ? 's' : 'n') + at] || hand.dress[at]), layer = own ? S[own[0]] : front ? S[hand.face] : look.wall, color = own ? own[1] : front ? hand.faceColor : look.color, foot = q.lo - 1.2, sill = look.steel ? foot : Math.min(floor - .45, along(w.line, 0) - 1), low = look.steel && t.wainscot ? w.low + 3.4 : sill;
    if (sill > foot + .1) w.quad(m, -.05, w.len + .05, foot, sill, t.b.kind === 'dwelling' ? -.05 : .04, hand.footing ? S[hand.footing] : S.concrete, look.base, [.6, .6, .9, .9]);
    if (low > sill) w.quad(m, 0, w.len, sill, low, .02, layer, look.trim === WHITE ? shade(color, .62) : look.trim, [.65, .65, .9, .9], [[0, sill - floor], [w.len, sill - floor], [w.len, low - floor], [0, low - floor]]);
    const split = hand.upper || hand.band ? floor + 9 : 0, tall = Math.min(...w.line.map((c) => c[1])), pts = (y) => [[0, y], [w.len, y], ...w.line.slice().reverse()], put = (list, c, l = layer) => m.face(list.map(([s, y]) => w.at(s, y)), list.map(([s, y]) => [s + w.len * .37, y - floor]), l, c, list.map(([, y], i) => (i < 2 ? .82 : 1)));
    if (split && tall > split - 2.5) { const y = Math.min(split, tall - .4); put([[0, sill], [w.len, sill], [w.len, y], [0, y]], color); put(pts(y), hand.upper || color); w.block(m, 0, w.len, y - .35, y + .35, .12, S.paint, look.trim, 0); } else put(pts(low), color);
    if (hand.timber && w.line.length > 2) { const [a, b] = [Math.min(w.line[0][1], w.line.at(-1)[1]), w.line.reduce((p, c) => (c[1] > p[1] ? c : p))]; w.block(m, .2, w.len - .2, a - .3, a + .25, .1, S.paint, look.trim, 0); for (let s = 2.2; s < w.len - 1.5; s += 2.6) { const y = along(w.line, s) - .5; if (y > a + 1) w.block(m, s - .2, s + .2, a, Math.min(y, b[1]), .08, S.paint, look.trim, 0, { under: false }); } }
    if (!look.masonry && !front && !w.porch && w.len > 4) for (const [a, b] of [[-.02, .36], [w.len - .36, w.len + .02]]) { const y = Math.min(along(w.line, a), along(w.line, b)); w.quad(m, a, b, sill, y, .06, S.paint, look.trim); }
    if (w.parapet) { // a metal cap, and the back of the wall as seen over the roof
      const cap = front && hand.faceColor ? STONE : look.steel ? look.trim : rgb(0xc9c7c0);
      for (let j = 1; j < w.line.length; j++) { const [[s0, y0], [s1, y1]] = [w.line[j - 1], w.line[j]], P = (s, y, o) => w.at(s, y, o); m.face([P(s0, y0 + .12, .12), P(s1, y1 + .12, .12), P(s1, y1 + .12, -.75), P(s0, y0 + .12, -.75)], [[s0, 0], [s1, 0], [s1, 1], [s0, 1]], S.paint, cap); m.face([P(s0, y0 - .25, .12), P(s1, y1 - .25, .12), P(s1, y1 + .12, .12), P(s0, y0 + .12, .12)], [[s0, 0], [s1, 0], [s1, .4], [s0, .4]], S.paint, shade(cap, .94)); m.face([P(s1, y1 - 3, -.75), P(s0, y0 - 3, -.75), P(s0, y0 + .12, -.75), P(s1, y1 + .12, -.75)], [[s1, 0], [s0, 0], [s0, 3], [s1, 3]], S.concrete, [.84, .83, .8], .85); }
    }
  }

  /** The wall that holds the main entrance. */
  frontWall(t) {
    let best = null; for (const w of t.out) { const a = w.n[0] * t.face[0] + w.n[1] * t.face[1]; if (a < .7 || !this.clear(w, w.len / 2, 1.4, w.floor)) continue; const [x, z] = w.plan(w.len / 2), v = (x * t.face[0] + z * t.face[1]) * .35 + Math.min(w.len, 34) * .4 + (w.part === t.main ? 7 : 0) - (w.part.p.height < 7.6 ? 6 : 0); if (!best || v > best.v) best = { v, w }; }
    return best?.w || t.out.reduce((a, w) => (!a || w.len > a.len ? w : a), null);
  }
  /** The wall a car can drive up to: hard ground in front of it, and room for a door. */
  driveWall(t, walls, need = 9.6) {
    let best = null; for (const w of walls) { if (w.len < need || !this.clear(w, w.len / 2, 3.6, w.floor)) continue; let v = (w.line.length > 2 ? .6 : 0) + (w.n[0] * t.face[0] + w.n[1] * t.face[1] > .8 ? .7 : 0); for (const o of [5, 10, 16]) for (const s of [.35, .65]) { const [x, z] = w.plan(w.len * s, o); v += this.hard(x, z) * .5; if (this.site.at(x, z)) v -= .9; } if (!best || v > best.v) best = { v, w }; }
    return best;
  }

  house(t) {
    const { rnd, look, hand, main, b } = t, m = this.m, trim = hand.trim || look.trim, mobile = /Mobile/.test(b.use), entry = t.front, glass = () => draw(rnd, [['curtains', 5], ['blinds', 4], ['dark', 2]]), usual = { trim, frame: VINYL, shutters: hand.shutters || (!hand.wall && look.wall !== S.stucco && rnd() < .13 ? rnd.pick([rgb(0x2b2d31), rgb(0x2e4a3b), rgb(0x6b2f2b), rgb(0x34495e)]) : null) };
    let back = 0, drive = null;
    const wing = t.parts.filter((q) => q !== main && !q.p.open && q.area > 230 && q.area < 1100 && (q.p.storeys || 1) < 2);
    if (wing.length) { const d = this.driveWall(t, t.out.filter((w) => wing.includes(w.part)), 11); if (d && d.v > 2.1) drive = d.w; }
    for (const w of t.out) {
      const L = w.len, F = w.floor, lowest = this.headroom(w, L / 2, L / 2 - .1) - F, head = Math.min(6.9, lowest - .5), put = (s, wide, high, o = {}, y = F + head - high) => { if (this.clear(w, s, wide / 2 + .3, y) && this.headroom(w, s, wide / 2 + .3) > y + high + .3) sash(m, w, s, y, wide, high, { ...usual, glass: glass(), ...o, shutters: wide < 3.6 && high > 3 ? usual.shutters : null }); };
      if (w === drive) { this.doorway(t, w, L > 20 ? 16 : 9); continue; }
      if (head < 4.6) continue;
      if (w === entry) {
        const flip = rnd() < .5, d = hand.symmetric ? L / 2 : L < 10 ? L / 2 : L < 19 ? (flip ? L * .72 : L * .28) : L * (flip ? .58 : .42);
        door(m, w, d, F, { color: look.door, trim, high: Math.min(6.75, head), glass: rnd() < .6 ? 'half' : 'none' }); stoop(m, w, d, F, this.ground(...w.plan(d, 3)), { rail: rnd() < .7 }); this.hood(t, w, d, F, head);
        for (const [a, z] of [[1.2, d - 2.7], [d + 2.7, L - 1.2]]) { const room = z - a, c = (a + z) / 2; if (room < 3) continue; const big = hand.symmetric || (room > 6.6 && (flip ? c < d : c > d)); if (big && room > 6) { put(c, Math.min(room - 1.2, 7), 4.4, { style: 'picture' }); } else if (room > 11) for (const f of [.28, .74]) put(a + room * f, 3, 4.1); else put(c, Math.min(3.2, room - .6), 4.1); }
      } else {
        const behind = w.n[0] * t.face[0] + w.n[1] * t.face[1] < -.6;
        for (const s of spaced(L, 10.5, Math.min(5, L * .3))) {
          if (!back && w.part === main && L > 12 && rnd() < (behind ? .5 : .22)) { if (this.clear(w, s, 1.9, F)) { door(m, w, s, F, { color: VINYL, trim, high: Math.min(6.7, head) }); stoop(m, w, s, F, this.ground(...w.plan(s, 3)), { rail: false, wide: 4.2, deep: 3 }); back++; continue; } }
          const r = rnd(); if (r < .6) put(s, 2.9, 4.1); else if (r < .8) put(s, 3.4, 2.1, { style: 'slider' }); else if (r < .86) put(s, 5.4, 3.9, { style: 'slider' });
        }
        if (w.part === main && F - w.low > 1.5 && !mobile) for (const f of L > 20 ? [.24, .74] : [.5]) { const y = F - 1.32; if (this.clear(w, L * f, 1.3, w.low)) { pane(m, w, L * f - 1.2, L * f + 1.2, y, y + .74, -.02, 'dark'); } }
      }
      // upper storey, and rooms or a vent under a gable
      const peak = w.line.reduce((p, c) => (c[1] > p[1] ? c : p)), rise = peak[1] - F;
      if ((w.part.p.storeys || 1) >= 2 && lowest > 14) for (const s of spaced(L, 9.5, Math.min(5, L * .3))) { if (rnd() < .86) put(s, 2.9, 3.9, {}, F + Math.min(lowest - 4.6, 11.4)); }
      else if (w.line.length > 2 && rise > 14.2) { const y = F + 10.4, high = Math.min(3.9, rise - 11.9), pair = this.headroom(w, peak[0], 5.2) > y + high + .3; for (const d of pair ? [-2.6, 2.6] : [0]) put(peak[0] + d, high < 2.6 ? 2.2 : 2.7, high, high < 2.6 ? { style: 'fixed' } : {}, y); }
      else if (w.line.length > 2 && peak[1] - lowest - F > 3.4 && rnd() < .75) { const y = peak[1] - 3.1; w.quad(m, peak[0] - .6, peak[0] + .6, y, y + 1.6, .05, S.lap, shade(trim, .86)); ring(m, w, peak[0] - .6, peak[0] + .6, y, y + 1.6, .16, .1, trim); }
      if (hand.brace && w.line.length > 2) for (const f of [.04, .5, .96]) { const s = L * f, y = along(w.line, s) - .6; m.beam(w.at(s, y - 1.7, .1), w.at(s, y - .1, 1.5), .3, S.paint, trim); m.beam(w.at(s, y - .1, 0), w.at(s, y - .1, 1.6), .3, S.paint, trim); }
    }
    this.details(t);
  }
  /** Overhead door with its side door. */
  doorway(t, w, wide) {
    const { look, rnd } = t, m = this.m, y = w.low + .15, high = Math.min(7, along(w.line, w.len / 2) - y - .9, along(w.line, w.len / 2 - wide / 2) - y - .7), L = w.len, color = look.door === VINYL || rnd() < .75 ? VINYL : shade(look.color, 1.02);
    if (high < 5.6) return; const two = wide === 9 && L > 23, at = two ? [L * .27, L * .73] : [L > wide + 7 ? (rnd() < .5 ? wide / 2 + 2 : L - wide / 2 - 2) : L / 2];
    for (const s of at) overhead(m, w, s, y, wide, high, { color, trim: look.trim, lights: rnd() < .35 }); t.gate = { w, s: at[0], wide };
    if (!two && L > wide + 7) door(m, w, at[0] < L / 2 ? L - 3 : 3, y, { trim: look.trim, high: Math.min(6.6, high), glass: 'none' });
  }
  /** A small roof over the front door where a record gives one. */
  hood(t, w, s, F, head) {
    const { hand, look } = t, m = this.m; if (!hand.hood) return; const y = F + Math.min(7.3, head + .5), a = s - 2.7, b = s + 2.7, out = 2.6, c = rgb(0x6b655c);
    if (hand.hood === 'arch') { const n = 8, at = (i, o) => { const f = i / n * Math.PI; return w.at(s - Math.cos(f) * 2.4, y + Math.sin(f) * 1.5, o); }; for (let i = 0; i < n; i++) { m.face([at(i, out), at(i, 0), at(i + 1, 0), at(i + 1, out)].reverse(), [[0, 0], [1, 0], [1, 2], [0, 2]], S.paint, look.trim); m.face([at(i, out), at(i, 0), at(i + 1, 0), at(i + 1, out)], [[0, 0], [1, 0], [1, 2], [0, 2]], S.paint, shade(look.trim, .8), .7); } return; }
    const top = y + 1.7; for (const [p, q, flip] of [[a, s, 0], [s, b, 1]]) { const f = [w.at(p, flip ? top : y, out), w.at(q, flip ? y : top, out), w.at(q, flip ? y : top, 0), w.at(p, flip ? top : y, 0)]; m.face(f, [[0, 0], [3, 0], [3, out], [0, out]], S.asphalt, c); m.face(f.slice().reverse(), [[0, 0], [3, 0], [3, out], [0, out]], S.paint, shade(look.trim, .8), .6); }
    m.face([w.at(a + .3, y, out - .1), w.at(b - .3, y, out - .1), w.at(s, top - .15, out - .1)], [[0, 0], [5, 0], [2.5, 2]], look.wall, look.color); for (const q of [a + .35, b - .35]) m.beam(w.at(q, y - 2.2, .1), w.at(q, y, out - .3), .24, S.paint, look.trim);
  }
  /** Vents, pipes and chimneys on the roof, and an air conditioner beside the wall. */
  details(t) {
    const { rnd, main } = t, m = this.m, { p, roof } = main; if (!p.ridge || main.area < 400) return;
    const [a, b] = p.ridge, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 8) return; const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], side = n[0] * t.face[0] + n[1] * t.face[1] > 0 ? -1 : 1, at = (f, o) => { const x = lerp(a[0], b[0], f) + n[0] * o * side, z = lerp(a[1], b[1], f) + n[1] * o * side; return [x, z, heightAt(roof, x, z)]; };
    if (p.roof !== 'metal') for (const f of [.3, .7]) { const [x, z, y] = at(f, 1.7); m.prism([[x - .5, z - .5], [x + .5, z - .5], [x + .5, z + .5], [x - .5, z + .5]], y - .3, y + .42, S.paint, [.34, .33, .32]); }
    for (const [f, o] of [[rnd.range(.2, .8), 3.2], [rnd.range(.2, .8), 5]].slice(0, rnd() < .5 ? 1 : 2)) { const [x, z, y] = at(f, o); m.cylinder(x, z, y - .4, y + 1.2, .14, .14, 6, S.paint, [.82, .82, .8]); }
    const r = rnd(), [x, z, y] = at(rnd.range(.25, .75), 1.2); if (r < .2) chimney(m, x, z, y - 2, y + 2.6, 1.8, rgb(0xa8604c)); else if (r < .62) { m.cylinder(x, z, y - .5, y + 2.4, .3, .3, 8, S.seam, [.78, .78, .77]); m.cylinder(x, z, y + 2.4, y + 2.75, .46, .3, 8, S.seam, [.72, .72, .71]); }
    const w = t.out.find((q) => q !== t.front && q.part === main && q.len > 12 && q !== t.gate?.w); if (w && rnd() < .5) { const s = w.len * (rnd() < .5 ? .12 : .88), [cx, cz] = w.plan(s, 2.4); if (this.clear(w, s, 1.2, w.low) && !this.site.at(cx, cz)) { const g = this.ground(cx, cz), sq = [w.plan(s - 1.2, 1.2), w.plan(s + 1.2, 1.2), w.plan(s + 1.2, 3.6), w.plan(s - 1.2, 3.6)]; m.prism(sq, g - .2, g + .2, S.concrete, CEMENT); m.prism(sq, g + .2, g + 2.6, S.bin, [.72, .73, .7], { topLayer: S.paint, topColor: [.34, .35, .35] }); } }
  }

  carport(t) {
    const { rnd, look } = t, m = this.m, d = this.driveWall(t, t.out, 9.2), gate = d?.w || t.front; if (!gate) return;
    this.doorway(t, gate, gate.len >= 19.5 ? 16 : gate.len > 11 ? 9 : 8);
    for (const w of t.out) { if (w === gate || w.len < 9) continue; const F = w.low + .3, head = Math.min(6.6, along(w.line, w.len / 2) - F - .5); if (head < 5) continue; const s = w.len * rnd.range(.3, .7); if (!this.clear(w, s, 1.6, F + 1)) continue; const r = rnd(); if (r < .3) door(m, w, s, F, { trim: look.trim, high: head, glass: 'none' }); else if (r < .75) sash(m, w, s, F + head - 2.6, 2.6, 2.5, { trim: look.trim, glass: 'dark', style: rnd() < .5 ? 'slider' : 'hung' }); }
  }
  shed(t) {
    const { rnd, look } = t, m = this.m, w = t.front; if (!w || w.len < 5) return; const y = w.low + .25, L = w.len, high = Math.min(6.6, along(w.line, L / 2) - y - .5); if (high < 4.6) return;
    if (t.main.area > 420) { const d = this.driveWall(t, t.out, 11); if (d && high > 6) { this.doorway(t, d.w, d.w.len > 20 ? 16 : 9); return; } }
    if (L > 8 && rnd() < .6) door(m, w, L / 2, y, { trim: look.trim, wide: 2.6, high, twin: true, glass: 'none', color: rnd() < .5 ? VINYL : shade(look.color, .9) }); else door(m, w, L / 2, y, { trim: look.trim, high, glass: 'none' });
    for (const q of t.out) if (q !== w && q.len > 9 && rnd() < .6 && this.clear(q, q.len / 2, 1.4, q.low + 3)) { const top = along(q.line, q.len / 2) - .5; if (top > q.low + 5.4) sash(m, q, q.len / 2, Math.min(top - 2.4, q.low + 4.4), 2.4, 2.2, { trim: look.trim, glass: 'dark', style: 'slider' }); }
  }
  /** Metal buildings with tall overhead doors: warehouses, garages, the fire station, sheds for grain. */
  works(t) {
    const { rnd, look, k, b, main } = t, m = this.m, sign = SIGNS[b.id];
    if (k === 'stable') return this.barn(t); if (k === 'elevator') return this.elevator(t);
    const d = this.driveWall(t, t.out.filter((w) => w.part.area > 300), 12), gate = k === 'fire' || k === 'garage' ? t.front : d?.w || t.front; if (!gate) return;
    const L = gate.len, y = gate.low + .15, room = Math.min(along(gate.line, L * .25), along(gate.line, L * .75)) - y, big = k === 'granary' || main.area > 2600, wide = Math.min(big ? 14 : 12, L * .6), high = Math.min(big ? 14 : k === 'fire' ? 11 : 10.5, room - 1.6);
    const n = k === 'fire' ? Math.min(4, Math.floor((L - 4) / 15)) : k === 'garage' ? clamp(Math.floor((L - 8) / 16), 1, 4) : L > 62 ? 2 : 1, office = k === 'garage' && L > 34 ? 16 : 0, span = (L - office - 3) / n;
    if (high > 6) for (let i = 0; i < n; i++) { const s = office + 1.5 + span * (i + .5), wd = Math.min(wide, span - 1.6); if (wd > 7 && this.clear(gate, s, wd / 2, y + 1)) overhead(m, gate, s, y, wd, high, { color: k === 'fire' ? rgb(0xa9302a) : VINYL, trim: look.trim, lights: k === 'garage' || k === 'fire' || rnd() < .3 }); }
    if (office && this.clear(gate, office / 2, 6, y)) shopfront(m, gate, 1.6, office - .6, y, y + Math.min(8.2, room - 1.6), { at: .72, base: shade(look.color, .7), low: 2.4 });
    if (sign) { const top = Math.min(along(gate.line, L * .2), along(gate.line, L * .8)), tall = clamp((top - y - high - 1) * .8, 1.5, 3.2), text = sign[0].length + (sign[1] ? 2 : 0), wd = Math.min(L * .72, text * tall * .62), c = L / 2, base = Math.min(top - tall - .4, y + high + .7); if (base > y + 7) this.signs.panel(m, gate, c - wd / 2, c + wd / 2, base, base + tall, .16, sign[0], { sub: sign[1], back: sign[2] || null, ink: sign[3] || '#2b2b2b' }); }
    for (const w of t.out) {
      if (w === gate || w.len < 14) continue; const base = w.low + .2, top = this.headroom(w, w.len / 2, 4) - base; if (top < 7.4) continue;
      const s = w.len * rnd.range(.12, .24); if (rnd() < .5 && this.clear(w, s, 1.8, base)) door(m, w, s, base, { trim: look.trim, glass: 'none', color: rnd() < .5 ? VINYL : shade(look.color, .75) });
      if (k === 'garage' || k === 'fire' || rnd() < .4) for (const q of spaced(w.len, 18, 10)) if (Math.abs(q - s) > 4 && this.clear(w, q, 2, base + 3)) sash(m, w, q, base + Math.min(4.2, top - 3.2), 3.6, 2.6, { trim: look.trim, glass: 'dark', style: 'slider' });
      if (d && w.len > 40 && rnd() < .35 && this.clear(w, w.len * .55, 7, base + 1)) overhead(m, w, w.len * .55, base, 12, Math.min(12, top - 1.4), { trim: look.trim });
    }
  }
  /** A round-roofed barn with sliding doors and two ventilators. */
  barn(t) {
    const { look, main } = t, m = this.m, end = t.out.filter((w) => w.line.length > 2).sort((a, b) => b.n[0] * -1 - a.n[0] * -1)[0] || t.front, y = end.low, red = shade(look.color, .94), L = end.len, slide = (w, s, base, wide, high) => { w.block(m, s - wide / 2, s + wide / 2, base, base + high, .16, S.lap, red); ring(m, w, s - wide / 2 + .4, s + wide / 2 - .4, base + .4, base + high - .4, .4, .24, WHITE, { from: .16 }); w.block(m, s - wide * .6, s + wide * .9, base + high, base + high + .3, .3, S.paint, [.5, .5, .5]); };
    slide(end, L / 2, y + .3, 10, 9); slide(end, L / 2, y + 13.5, 7, 7); for (const w of t.out) if (w !== end) for (const s of spaced(w.len, 9, 5)) if (this.headroom(w, s, 1.2) > w.low + 8) sash(m, w, s, w.low + 4, 2.4, 2.6, { trim: WHITE, glass: 'dark', style: 'fixed' });
    const [a, b] = main.p.ridge || []; if (a) for (const f of [.28, .72]) { const x = lerp(a[0], b[0], f), z = lerp(a[1], b[1], f), top = main.mean + main.p.top; m.cylinder(x, z, top - .6, top + 2.4, .9, .9, 12, S.seam, [.8, .8, .78]); m.cylinder(x, z, top + 2.4, top + 4, 1.5, .1, 12, S.seam, [.74, .74, .73]); }
  }
  /** Grain elevators: tall steel-clad bins, a cupola, a drive shed and the leg that lifts the grain. */
  elevator(t) {
    const { b, look, main } = t, m = this.m;
    if (b.tower) { const c = b.tower, poly = clockwise(c.poly), roof = planes({ poly, height: c.eaves, top: c.top, roof_shape: 'gable', ridge: null }, main.mean); poly.forEach((a, i) => { const w = new Wall(a, poly[(i + 1) % 4]), line = profile(w, roof), list = [[0, main.mean + 36], [w.len, main.mean + 36], ...line.reverse()]; m.face(list.map(([s, y]) => w.at(s, y)), list, look.wall, look.color); if (w.len > 10) for (const f of [.3, .7]) pane(m, w, w.len * f - 1.1, w.len * f + 1.1, main.mean + 52, main.mean + 55, .04); }); cover(m, offset(poly, [1, 1, 1, 1]), roof, S.seam, rgb(0xb3ada4)); cover(m, offset(poly, [1, 1, 1, 1]), roof, S.paint, FASCIA, { drop: .3, under: true, ao: .5 }); }
    const low = t.out.filter((w) => w.part.p.height < 24 && w.len > 14).sort((p, q) => q.len - p.len), gate = this.driveWall(t, low, 14)?.w; if (gate) overhead(m, gate, gate.len / 2, gate.low + .1, Math.min(13, gate.len - 3), Math.min(13, along(gate.line, gate.len / 2) - gate.low - 1.4), { trim: look.trim });
    for (const q of t.parts) if (q.p.height > 70) { // the head house gives each tall block a rail, a leg and a spout
      const [x, z] = centroid(q.poly), y = q.mean + q.p.height; if (q.p.height < 100) { for (const [u, v] of q.poly.map((c, i) => [c, q.poly[(i + 1) % q.poly.length]])) m.beam([u[0], y + 3.4, u[1]], [v[0], y + 3.4, v[1]], .14, S.paint, [.8, .8, .78]); m.cylinder(x, z, y, y + 5, 1.6, 1.6, 10, S.seam, [.8, .81, .82]); m.cylinder(x, z, y + 5, y + 7, 1.6, .2, 10, S.seam, [.76, .77, .78]); } else { m.cylinder(x - 5, z, y, y + 12, .16, .1, 6, S.paint, [.7, .7, .7]); for (const w of q.poly.map((c, i) => new Wall(c, q.poly[(i + 1) % q.poly.length]))) if (w.len > 24) for (const f of [.25, .5, .75]) pane(m, w, w.len * f - 1.3, w.len * f + 1.3, y - 9, y - 5.6, .05); }
    }
  }

  church(t) {
    const { rnd, look, main, b, hand } = t, m = this.m, sign = SIGNS[b.id], front = t.front, brick = look.brick, stained = [[.62, .42, .30], [.42, .46, .62], [.60, .52, .30]];
    for (const w of t.out) {
      const F = w.floor, L = w.len, top = this.headroom(w, L / 2, Math.min(3, L / 2 - .1)) - F; if (top < 6) continue;
      if (w === front) {
        door(m, w, L / 2, F, { twin: true, color: rgb(0x5b3b28), trim: look.trim, glass: 'half', high: Math.min(7.4, top - 1.6) }); stoop(m, w, L / 2, F, this.ground(...w.plan(L / 2, 4)), { wide: 10, deep: 5 });
        const peak = w.line.reduce((p, c) => (c[1] > p[1] ? c : p)), rise = peak[1] - F; if (rise > 17) { const y = F + rise * .56, h = Math.min(7, rise * .27); m.beam(w.at(peak[0], y, .25), w.at(peak[0], y + h, .25), .42, S.paint, brick ? [.93, .92, .88] : rgb(0x5b3b28)); m.beam(w.at(peak[0] - h * .3, y + h * .66, .25), w.at(peak[0] + h * .3, y + h * .66, .25), .42, S.paint, brick ? [.93, .92, .88] : rgb(0x5b3b28)); }
        if (sign && L > 14) { const wd = Math.min(L - 3, sign[0].length * .92); this.signs.panel(m, w, L / 2 - wd / 2, L / 2 + wd / 2, F + Math.min(9.2, top - 1.8), F + Math.min(10.5, top - .5), .1, sign[0], { ink: brick ? '#efece2' : '#2c2c2c', face: 'Georgia, serif' }); }
        for (const f of L > 26 ? [.16, .84] : []) this.lancet(t, w, L * f, F + 2.8, 2.6, Math.min(8, top - 4), stained[1]);
      } else if (w.part.area > 500 || w.part.p.height > 14) for (const s of spaced(L, 10.5, Math.min(5.5, L * .5))) this.lancet(t, w, s, F + 2.6, 2.8, clamp(top - 4.2, 3, 10), rnd.pick(stained)); else for (const s of spaced(L, 10, Math.min(5, L * .5))) if (this.clear(w, s, 1.8, F + 2)) sash(m, w, s, F + Math.min(2.6, top - 4.4), 3, 4, { trim: look.trim, glass: 'blinds' });
    }
    if (hand.spire) { const [x, z, h] = hand.spire, y = Math.max(...t.parts.map((q) => (Math.abs(centroid(q.poly)[0] - x) < 14 && Math.abs(centroid(q.poly)[1] - z) < 16 ? q.mean + q.p.top : 0))) - 2.2, sq = (r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]; m.prism(sq(4), y - 5, y + 3, S.seam, [.80, .81, .82]); m.cylinder(x, z, y + 3, y + 3 + h, 4.6, .12, 8, S.seam, [.74, .76, .77]); m.beam([x, y + h + 2.6, z], [x, y + h + 6.6, z], .2, S.paint, [.85, .83, .72]); m.beam([x - 1.1, y + h + 5.4, z], [x + 1.1, y + h + 5.4, z], .2, S.paint, [.85, .83, .72]); }
    if (b.id === 'f-310') { // a square tower with battlements at the southwest corner
      const [x0, , , z1] = bounds(main.poly), g = main.mean, sq = [[x0 - 1, z1 - 13], [x0 + 12, z1 - 13], [x0 + 12, z1 + 1], [x0 - 1, z1 + 1]], top = g + 31; m.prism(sq, g - 1, top, S.brick, look.color, { topLayer: S.membrane, topColor: [.5, .5, .5] });
      sq.forEach((a, i) => { const w = new Wall(a, sq[(i + 1) % 4]); w.block(m, 0, w.len, top - 3.6, top - 3, .25, S.paint, STONE); for (let j = 0; j < 4; j++) { const s = w.len * (j * 2 + .5) / 7; w.block(m, s - w.len / 14, s + w.len / 14, top, top + 1.8, .9, S.brick, look.color, -.9); } this.lancet(t, w, w.len / 2, top - 11, 2.6, 5, stained[1]); });
    }
  }
  /** A tall church window with a pointed head and colored glass. */
  lancet(t, w, s, y, wide, high, tint) {
    if (!this.clear(w, s, wide / 2 + .3, y) || (w.line && this.headroom(w, s, wide / 2 + .4) < y + high + wide * .6)) return;
    const m = this.m, a = s - wide / 2, b = s + wide / 2, k = y + high, trim = t.look.trim, shape = [[a, y], [b, y], [b, k], [s + wide * .3, k + wide * .46], [s, k + wide * .68], [s - wide * .3, k + wide * .46], [a, k]];
    m.face(shape.map(([u, v]) => w.at(u, v, .03)), shape.map(([u, v]) => [((u - a) / wide * .46 + .02) * 8, ((v - y) / (high + wide) * .46 + .02) * 8]), S.window, tint.map((c) => c * 2.6)); w.quad(m, s - .06, s + .06, y, k + wide * .6, .05, S.paint, trim); for (const f of [.33, .66, 1]) w.quad(m, a, b, y + high * f - .05, y + high * f + .05, .05, S.paint, trim);
    w.block(m, a - .3, a, y, k, .13, S.paint, trim, 0, { under: false }); w.block(m, b, b + .3, y, k, .13, S.paint, trim, 0, { under: false }); w.block(m, a - .4, b + .4, y - .3, y, .24, S.paint, trim); for (const d of [-1, 1]) m.beam(w.at(s + d * (wide / 2 + .1), k - .1, .07), w.at(s, k + wide * .74, .07), .13, S.paint, trim, .3);
  }

  /** Motel rooms and flats: a door and a window for each. */
  lodging(t) {
    const { rnd, look, b, main } = t, m = this.m, sign = SIGNS[b.id], every = b.id === 'j-1403' ? 13 : 24, two = main.p.storeys >= 2;
    for (const w of t.out) {
      const F = w.floor, L = w.len, facing = w.n[0] * t.face[0] + w.n[1] * t.face[1] > .7, long = L > every * 1.6, top = this.headroom(w, L / 2, L / 2 - .2) - F, head = Math.min(6.9, top - .5); if (head < 5) continue;
      if (long && (facing || every === 13) && !two) for (let i = 0; i < Math.floor(L / every); i++) { const s = (L - Math.floor(L / every) * every) / 2 + every * (i + .5), d = i % 2 ? 1 : -1; if (this.clear(w, s, every * .36, F)) { door(m, w, s + d * every * .2, F, { color: look.door, trim: look.trim, high: Math.min(6.7, head), glass: 'none' }); sash(m, w, s - d * every * .14, F + head - 4.2, Math.min(5.6, every * .4), 4.1, { trim: look.trim, style: 'slider', glass: rnd() < .6 ? 'curtains' : 'blinds' }); } }
      else for (const s of spaced(L, 9.5, Math.min(5, L * .4))) for (let i = 0; i < (two ? 2 : 1); i++) { if (w === t.front && !i && Math.abs(s - L / 2) < 4.8) { if (Math.abs(s - L / 2) > .1 && s > L / 2) continue; door(m, w, L / 2, F, { twin: true, color: BRONZE, glass: 'full', trim: look.trim }); stoop(m, w, L / 2, F, this.ground(...w.plan(L / 2, 3)), { wide: 8 }); continue; } if (this.clear(w, s, 1.9, F + i * 9.6) && F + i * 9.6 + 6.9 < F + top) sash(m, w, s, F + i * 9.6 + 2.6, 3, 4.2, { trim: look.trim, glass: rnd.pick(['curtains', 'blinds', 'dark']) }); }
      if (sign && w === t.front && top > 8) this.signs.panel(m, w, L / 2 - 8, L / 2 + 8, F + 7.4, F + 9.2, .12, sign[0], { back: sign[2], ink: sign[3] });
    }
    this.details(t);
  }

  /** Shops, offices, halls, the school and the hospital. Every front on the street gets glass; other walls stay plain. */
  shop(t) {
    const { rnd, look, b, k, hand, main } = t, m = this.m, sign = SIGNS[b.id], fronts = t.out.filter((w) => w.n[0] * t.face[0] + w.n[1] * t.face[1] > .85 && w.len > 7 && w.part.area > 160), far = Math.max(...fronts.map((w) => { const [x, z] = w.plan(w.len / 2); return x * t.face[0] + z * t.face[1]; }));
    const line = fronts.filter((w) => { const [x, z] = w.plan(w.len / 2); return x * t.face[0] + z * t.face[1] > far - 7; }), style = hand.front || (k === 'school' || main.area > 9000 ? 'school' : ['bank', 'office', 'hall'].includes(k) ? 'office' : 'glass'), lead = line.reduce((a, w) => (!a || w.len * (w.part === main ? 1.4 : 1) > a.len * (a.part === main ? 1.4 : 1) ? w : a), null);
    // shelves in the shops, blinds in the clinics and offices, and the lights out in many of the rest
    const trade = b.use + ' ' + (sign || []).join(' '); t.room = /^former/i.test(trade) ? 'dark' : /store|shop|food|salon|market|dollar|lumber|parts/i.test(trade) ? 'goods' : /clinic|chamber|office|bank|city hall|library|church|realty|veterinary/i.test(trade) ? 'blinds' : draw(seeded(b.id + 'room'), [['dark', 4], ['goods', 3], ['blinds', 3]]);
    t.metal = rnd() < .45 ? BRONZE : SILVER; t.panel = draw(rnd, [[WHITE, 4], [PAINT.CREAM, 3], [PAINT.TAN, 2], [rgb(0x5b4636), 2], [rgb(0x41545f), 1], [PAINT.SAGE, 1]]);
    for (const w of t.out) {
      if (line.includes(w)) { if (style === 'school' && w.len < 60 && w !== lead) this.bands(t, w); else this.front(t, w, style, w === lead ? sign : null); continue; }
      const F = w.floor, L = w.len; if (L < 9) continue;
      if (style === 'school' || k === 'office' || main.area > 7000) { this.bands(t, w); continue; }
      const behind = w.n[0] * t.face[0] + w.n[1] * t.face[1] < -.6, s = L * rnd.range(.15, .3), top = this.headroom(w, L / 2, 3) - F;
      if (behind && top > 7.6 && this.clear(w, s, 1.8, F)) door(m, w, s, F, { color: shade(look.color, .7), trim: look.trim, glass: 'none' }); if (behind && top > 9.4 && L > 24 && this.clear(w, L * .68, 4.6, F)) overhead(m, w, L * .68, w.low + .1, 8, 8, { trim: look.trim });
      if (main.p.storeys >= 2 && w.part === main) for (const q of spaced(L, 14, 7)) if (rnd() < .7 && this.clear(w, q, 1.7, F + 12.6) && this.headroom(w, q, 1.6) > F + 17.6) sash(m, w, q, F + 13, 2.8, 4.2, { trim: look.trim, glass: rnd.pick(['blinds', 'curtains', 'dark']) });
      else if (!behind && rnd() < .5) for (const q of spaced(L, 24, 10)) if (this.clear(w, q, 2, F + 4) && top > 8) sash(m, w, q, F + 4.6, 3.4, 2.4, { trim: look.trim, glass: 'dark', style: 'fixed' });
    }
    for (const q of t.parts) if (q.area > 1500 && slope(q.roof) < .1) this.rooftop(t, q);
  }
  /** Rows of large windows: classrooms, wards and offices. */
  bands(t, w) {
    const { look, rnd, k } = t, m = this.m, F = w.floor, L = w.len, n = w.part.p.storeys >= 2 ? 2 : 1, top = Math.min(...w.line.map((c) => c[1])) - F, wide = k === 'school' ? 11 : 5, tall = k === 'school' ? 5.4 : 4.4;
    for (let i = 0; i < n; i++) for (const s of spaced(L, wide + (k === 'school' ? 7 : 8), wide * .75)) { const y = F + i * 11.4 + 2.9; if (y + tall > F + top - .8 || !this.clear(w, s, wide / 2 + .4, y) || rnd() < .06) continue; const a = s - wide / 2, b = s + wide / 2, c = Math.max(2, Math.round(wide / 2.8)); pane(m, w, a, b, y, y + tall, .02, rnd() < .5 ? 'blinds' : 'dark'); for (let j = 0; j <= c; j++) { const q = clamp(a + wide * j / c, a + .07, b - .07); w.quad(m, q - .07, q + .07, y, y + tall, .06, S.paint, t.metal || SILVER); } w.quad(m, a, b, y + tall * .3, y + tall * .3 + .12, .06, S.paint, t.metal || SILVER); ring(m, w, a, b, y, y + tall, .14, .09, t.metal || SILVER); w.block(m, a - .3, b + .3, y - .5, y - .14, .22, S.concrete, STONE); }
    if (look.brick && L > 30 && n > 1) w.block(m, 0, w.len, F + 10.4, F + 10.9, .1, S.concrete, STONE);
  }
  front(t, w, style, sign) {
    const { rnd, look, hand } = t, m = this.m, L = w.len, F = w.floor, top = Math.min(...w.line.map((c) => c[1])) - F, two = w.part.p.storeys >= 2 && top > 17, face = hand.faceColor || look.color, frame = t.metal, head = clamp(two ? 9.4 : top - 3.4, 7.6, 9.6), here = (s, half, y = F) => this.clear(w, s, half, y);
    let label = { y: Math.min(F + head + .5, F + top - 2), tall: clamp(top - head - 1, 1.4, 2.6), wide: L * .84, back: sign?.[2] || null, off: .1 };
    if (!here(L / 2, Math.min(3, L / 2 - .5))) return;
    if (style === 'school') { const at = L / 2; shopfront(m, w, at - 11, at + 11, F, F + 9, { frame, twin: true, glass: 'dark', low: .6 }); w.block(m, at - 14, at + 14, F + 9.6, F + 10.8, 9, S.paint, [.86, .86, .84]); for (const q of [at - 13, at + 13]) { const [x, z] = w.plan(q, 8.2); m.cylinder(x, z, this.ground(x, z) - .5, F + 9.6, .42, .42, 10, S.paint, [.82, .82, .8]); } this.bands(t, Object.assign(new Wall(w.plan(at - 15), w.plan(0)), { floor: F, part: w.part, line: [[0, F + top], [1e3, F + top]] })); this.bands(t, Object.assign(new Wall(w.plan(L), w.plan(at + 15)), { floor: F, part: w.part, line: [[0, F + top], [1e3, F + top]] })); label = { y: F + (top > 16 ? 12.6 : 11.1), tall: top > 16 ? 2.4 : Math.max(1.2, Math.min(2, top - 11.6)), wide: 26, back: null, off: .16 }; }
    else if (style === 'office' || style === 'tall' || style === 'bank') {
      const n = Math.max(1, Math.round((L - 9) / 9)), door_ = style === 'tall' ? [.3, .7] : [L > 40 ? .3 : .5];
      if (style === 'bank') { // three arched openings, the outer two bricked up, between stone pilasters
        for (const f of [.02, .335, .665, .98]) w.block(m, L * f - .9, L * f + .9, F - 2, F + top - 2.6, .4, S.concrete, STONE); w.block(m, 0, L, F + top - 2.6, F + top - 1.9, .8, S.concrete, STONE); for (let s = .6; s < L - .4; s += 1.1) w.block(m, s - .25, s + .25, F + top - 3.1, F + top - 2.6, .5, S.concrete, STONE);
        for (const [f, open] of [[.18, 0], [.5, 1], [.82, 0]]) { const s = L * f, r = Math.min(2.8, L * .11), arc = Array.from({ length: 9 }, (_, i) => [s + Math.cos(i / 8 * Math.PI) * r, F + 7.4 + Math.sin(i / 8 * Math.PI) * r]), list = [[s - r, open ? F : F + 1.6], [s + r, open ? F : F + 1.6], ...arc]; m.face(list.map(([u, v]) => w.at(u, v, .05)), list.map(([u, v]) => [u * 1.03, v - F]), open ? S.window : S.brick, open ? [1, 1, 1] : shade(face, .86)); arc.slice(1).forEach((q, i) => m.beam(w.at(...arc[i], .1), w.at(...q, .1), .2, S.concrete, STONE, .5)); }
        door(m, w, L / 2, F, { color: BRONZE, trim: BRONZE, glass: 'full', wide: 3.4 }); stoop(m, w, L / 2, F, w.low, { wide: 8, deep: 4 }); label = { y: F + top - 1.7, tall: 1.3, wide: L * .5, back: null, off: .1 };
      } else {
        // letters clear the canopy over the door, where the wall or a gable gives them room. A low front has only the letters
        const lid = Math.min(9.5, head + 1) + .35, room = this.headroom(w, L / 2, Math.min(13, L * .4)) - F, clear = room > lid + 2.6; if (clear) { label.y = F + lid; label.tall = Math.min(label.tall, room - lid - .4); }
        for (const f of door_) { shopfront(m, w, L * f - 3.6, L * f + 3.6, F, F + Math.min(8.4, head), { frame, glass: 'dark', at: .5, low: .7 }); if (clear || !sign) w.block(m, L * f - 4.6, L * f + 4.6, F + Math.min(8.8, head + .4), F + Math.min(9.5, head + 1), 3.6, S.paint, frame); }
        for (const s of spaced(L, L / (n + 1), 5)) if (door_.every((f) => Math.abs(s - L * f) > 6.4) && here(s, 2.6)) { const y = F + (style === 'tall' ? .5 : 2.6), h = style === 'tall' ? head - .6 : 4.6; pane(m, w, s - 2.4, s + 2.4, y, y + h, .02, 'blinds'); w.quad(m, s - .08, s + .08, y, y + h, .06, S.paint, frame); ring(m, w, s - 2.4, s + 2.4, y, y + h, .18, .1, frame); }
        if (two) for (const s of spaced(L, 9, 4.6)) if (here(s, 2, F + 12)) { pane(m, w, s - 1.9, s + 1.9, F + 13, F + 17.4, .02, 'blinds'); ring(m, w, s - 1.9, s + 1.9, F + 13, F + 17.4, .18, .1, frame); }
      }
    } else {
      const a = 1.1, z = L - 1.1, big = L > 58, glassy = big ? [L * .3, L * .7] : [a, z], panel = t.panel;
      if (style === 'solid') { for (const f of [.2, .82]) if (here(L * f, 3)) { pane(m, w, L * f - 3.4, L * f + 3.4, F + 2.4, F + 6.4, .02, 'dark'); ring(m, w, L * f - 3.4, L * f + 3.4, F + 2.4, F + 6.4, .22, .12, frame); } door(m, w, L / 2, F, { color: frame, trim: frame, glass: 'full' }); if (hand.band) for (const y of [head, head + 1.6]) w.block(m, 0, L, F + y, F + y + .7, .08, S.brick, shade(face, .62)); }
      else if (style === 'pair') { for (const [p, q, f] of [[.05, .47, .86], [.53, .95, .14]]) shopfront(m, w, L * p, L * q, F, F + head - .6, { frame, at: f, glass: t.room, base: shade(face, .8), baseLayer: S.brick }); }
      else shopfront(m, w, ...glassy, F, F + head, { frame, twin: L > 34, at: big ? .5 : rnd() < .55 ? .5 : rnd() < .5 ? .16 : .84, glass: t.room, base: look.masonry ? shade(face, .78) : panel, baseLayer: look.brick ? S.brick : S.paint, low: big ? .8 : 1.8 });
      if (!sign && style === 'glass' && rnd() < .5) w.block(m, .4, L - .4, F + head + .3, F + Math.min(head + 2.6, top - .6), .22, rnd() < .5 ? S.ribbed : S.wide, panel); else if (sign && style !== 'pair' && !hand.band) { w.block(m, .4, L - .4, F + head + .2, F + Math.min(head + 3, top - .4), .24, S.paint, sign[2] ? shade(face, .9) : panel); label.off = .3; label.y = F + head + .5; label.tall = clamp(Math.min(head + 3, top - .4) - head - .6, 1.2, 2.3); }
      const roll = rnd(), cloth = rnd.pick([rgb(0x7c2a26), rgb(0x24513a), rgb(0x2f4a68), rgb(0x5d6166)]); if (style === 'glass' && !big && roll < .34) awning(m, w, a - .5, z + .5, F + head - .9, F + head + 1.1, 3.4, S.paint, cloth); else if (style === 'glass' && roll < .52) { w.block(m, .2, L - .2, F + head - .1, F + head + .45, 4.6, S.paint, [.88, .88, .86]); for (const q of [L * .12, L * .88]) m.beam(w.at(q, F + head + .4, 4.3), w.at(q, Math.min(F + top, F + head + 3.6), .1), .1, S.paint, [.3, .3, .3]); }
      if (two) { const n = Math.max(2, Math.round((L - 3) / 6.4)), y = F + 13; for (let i = 0; i < n; i++) { const s = L * (i + .5) / n, blank = rnd() < .2; if (!here(s, 1.7, y) || F + top < y + 6) continue; if (blank) w.quad(m, s - 1.5, s + 1.5, y, y + 5.2, .04, S.wide, shade(panel, .95)); else sash(m, w, s, y, 3, 5.2, { trim: look.brick ? STONE : look.trim, frame: VINYL, glass: rnd.pick(['blinds', 'curtains', 'dark']) }); } }
      if (hand.deco) for (const [f, h] of [[.5, 2.4], [.38, 1.5], [.62, 1.5]]) w.block(m, L * f - L * .06, L * f + L * .06, F + top - .2, F + top + h, .5, S.brick, face, -.4);
    }
    if (sign && label.tall > .9) { const wide = Math.min(label.wide, Math.max(sign[0].length, (sign[1] || '').length * .5) * label.tall * (sign[1] ? .5 : .74) + 1.5); this.signs.panel(m, w, L / 2 - wide / 2, L / 2 + wide / 2, label.y, label.y + label.tall, label.off, sign[0], { sub: sign[1], back: label.back, ink: sign[3] || '#2b2b2b' }); }
  }
  /** Air handlers and vents on a flat roof. */
  rooftop({ rnd }, q) {
    const m = this.m, [x0, z0, x1, z1] = bounds(q.poly), n = clamp(Math.round(q.area / 3200), 1, 6);
    for (let i = 0, k = 0; i < 40 && k < n; i++) { const x = rnd.range(x0 + 8, x1 - 8), z = rnd.range(z0 + 8, z1 - 8), w = rnd.range(2.4, 4), d = rnd.range(2, 3); if (![[-w, -d], [w, -d], [w, d], [-w, d]].every(([a, b]) => { const s = this.site.at(x + a * 1.3, z + b * 1.3); return s && s.part === q.p; })) continue; const h = heightAt(q.roof, x, z); m.prism([[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]], h - .3, h + rnd.range(2.6, 4), S.paint, [.80, .81, .79], { topColor: [.62, .63, .62] }); k++; }
  }
  /** A garden pavilion: a roof on slender posts with a railing round the floor. */
  gazebo(t, q) {
    const m = this.m, { poly, roof } = q, r = this.roofLook(t, q), rim = offset(poly, poly.map(() => -.9)), y = q.hi + .7; cover(m, poly, roof, r.layer, r.color); cover(m, poly, roof, S.paint, FASCIA, { drop: .7, under: true, ao: .85 });
    m.prism(rim, q.lo - 1, y, S.concrete, CEMENT, { topLayer: S.deck, topColor: [.72, .66, .58] });
    rim.forEach((a, i) => {
      const b = rim[(i + 1) % rim.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)), at = (k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
      for (let k = 0; k < n; k++) { const [x, z] = at(k); m.beam([x, y - .2, z], [x, heightAt(roof, x, z) - .4, z], .42, S.paint, FASCIA); if (i || k) for (const h of [.5, 2.9]) m.beam([...[at(k)[0], y + h, at(k)[1]]], [at(k + 1)[0], y + h, at(k + 1)[1]], .16, S.paint, FASCIA); }
    });
  }
  /** A roof on posts, like the canopy over the fuel pumps. */
  shelter(t, q) {
    const m = this.m, { p, poly, roof } = q, r = this.roofLook(t, q), deep = 2.6, band = rgb(0xb3231f), inner = offset(poly, poly.map(() => -4)), fuel = /[Ff]uel/.test(t.b.use);
    cover(m, poly, roof, r.layer, r.color); cover(m, poly, roof, S.paint, FASCIA, { drop: deep, under: true, ao: .85 });
    poly.forEach((a, i) => { const w = new Wall(a, poly[(i + 1) % poly.length]), line = profile(w, roof), y = Math.min(...line.map((c) => c[1])); w.quad(m, 0, w.len, y - deep, y + .4, .02, S.paint, FASCIA); if (fuel) w.quad(m, 0, w.len, y - 1.7, y - .7, .05, S.paint, band); });
    for (const [x, z] of inner) m.beam([x, this.ground(x, z) - .5, z], [x, heightAt(roof, x, z) - 1, z], .8, S.paint, [.86, .86, .84]);
    if (fuel) { const [x, z] = centroid(poly); for (const d of [-8, 8]) { const g = this.ground(x + d, z), sq = (a, b) => [[x + d - a, z - b], [x + d + a, z - b], [x + d + a, z + b], [x + d - a, z + b]]; m.prism(sq(2, 4.6), g - .3, g + .5, S.concrete, CEMENT); m.prism(sq(.9, 1.6), g + .5, g + 6.6, S.paint, [.9, .9, .88]); for (const s of [-1, 1]) { const w = new Wall([x + d + s * .9, z - 1.5 * s], [x + d + s * .9, z + 1.5 * s]); w.quad(m, .2, 2.8, g + 5, g + 6.4, .03, S.paint, band); w.quad(m, .5, 2.5, g + 3.6, g + 4.7, .03, S.paint, [.1, .12, .13]); w.quad(m, .3, .7, g + 1.6, g + 3.3, .2, S.paint, [.12, .12, .12]); } } }
  }
}
