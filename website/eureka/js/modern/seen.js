// Buildings of 2026 drawn from street views and the August visit (docs/eureka.md).
// Outlines and heights start with the lidar. Details were judged by eye from the
// pictures, to about a foot. Sides that no picture shows are plain.
// Heights are feet above the ground beside the building. Places along a wall are plan feet: east for a wall that
// faces north or south, and south for one that faces east or west.
import { Wall, clockwise, lerp, rgb, shade } from '../kit.js';
import { VISIT } from './visit.js';
import { chimney } from '../carpentry.js';
import { cover, offset, planes, profile } from './roofs.js';
import { SKIN as S, WHITE } from './looks.js';
import { BRONZE, CEMENT, SILVER, VINYL, door, overhead, pane, ring, sash, stoop } from './openings.js';

const FACING = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }, IRON = [.13, .13, .14], FLAT = [[0, 0], [1, 0], [1, 1], [0, 1]];
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** One wall, with places along it given in plan feet. */
class Side {
  constructor(front, wall) { this.h = front; this.m = front.m; this.w = wall; this.g = front.g; }
  s(v) { const { q, r } = this.w; return Math.abs(r[0]) > Math.abs(r[1]) ? (v - q[0]) / r[0] : (v - q[1]) / r[1]; }
  span(a, b) { const p = this.s(a), q = this.s(b); return p < q ? [p, q] : [q, p]; }
  /** A flat piece of another material. `turn` tilts its boards, in degrees. */
  skin(a, b, y0, y1, layer, color, { off = .05, turn = 0, ao = 1 } = {}) {
    const [s0, s1] = this.span(a, b), c = Math.cos(turn * Math.PI / 180), n = Math.sin(turn * Math.PI / 180);
    this.h.covers.push({ w: this.w, s0, s1, y0: this.g + y0, y1: this.g + y1, off });
    this.w.quad(this.m, s0, s1, this.g + y0, this.g + y1, off, layer, color, ao, [[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([u, v]) => [u * c - v * n, u * n + v * c]));
  }
  block(a, b, y0, y1, deep, color, { layer = S.paint, from = 0, under = true } = {}) { const [s0, s1] = this.span(a, b); this.w.block(this.m, s0, s1, this.g + y0, this.g + y1, deep, layer, color, from, { under }); }
  /** Draw an opening once every covering is up, on a wall moved out far enough for its lowest pane, `off`, to stand in front of them. */
  opening(v, y, wide, high, off, draw) {
    this.h.openings.push(() => {
      const { w } = this, s = this.s(v), y0 = this.g + y, [a, b] = [s - wide / 2, s + wide / 2].map((u) => w.plan(u)); let out = 0;
      for (const c of this.h.covers) {
        if (c.w.n[0] * w.n[0] + c.w.n[1] * w.n[1] < .9999 || c.y1 <= y0 + .05 || c.y0 >= y0 + high - .05) continue;
        const [p, q] = [a, b].map(([x, z]) => (x - c.w.q[0]) * c.w.r[0] + (z - c.w.q[1]) * c.w.r[1]), d = (c.w.q[0] - a[0]) * w.n[0] + (c.w.q[1] - a[1]) * w.n[1] + c.off;
        if (q > c.s0 + .05 && p < c.s1 - .05 && d < .7) out = Math.max(out, d + .025 - off);
      }
      const move = ([x, z]) => [x + w.n[0] * out, z + w.n[1] * out]; draw(out > 0 ? new Wall(move(w.p), move(w.q)) : w, s, y0);
    });
  }
  sash(v, y, wide, high, o = {}) { this.opening(v, y, wide, high, .02, (w, s, y0) => sash(this.m, w, s, y0, wide, high, o)); }
  door(v, y = .3, o = {}) { this.opening(v, y, (o.wide ?? 3) * (o.twin ? 2 : 1), o.high ?? 6.75, .05, (w, s, y0) => door(this.m, w, s, y0, o)); }
  overhead(v, y, wide, high, o = {}) { this.opening(v, y, wide, high, .03, (w, s, y0) => overhead(this.m, w, s, y0, wide, high, o)); }
  /** Glass in a grid of bars. */
  glaze(v, y, wide, high, { frame = VINYL, trim = frame, glass = 'dark', cols = 1, rows = 1, bar = .12, edge = .24, deep = .13, off = .05 } = {}) {
    this.opening(v, y, wide, high, off, (w, s, y0) => {
      const { m } = this, a = s - wide / 2, b = s + wide / 2, y1 = y0 + high; pane(m, w, a, b, y0, y1, off, glass);
      for (let i = 0; i <= cols; i++) { const c = Math.min(b - bar / 2, Math.max(a + bar / 2, a + wide * i / cols)); w.quad(m, c - bar / 2, c + bar / 2, y0, y1, off + .03, S.paint, frame); }
      for (let i = 0; i <= rows; i++) { const c = Math.min(y1 - bar / 2, Math.max(y0 + bar / 2, y0 + high * i / rows)); w.quad(m, a, b, c - bar / 2, c + bar / 2, off + .032, S.paint, frame); }
      if (edge) ring(m, w, a, b, y0, y1, edge, off + deep, trim);
    });
  }
  /** A window closed up with boards. */
  boarded(v, y, wide, high, color, trim) { const s = this.s(v), a = s - wide / 2, b = s + wide / 2; this.w.quad(this.m, a, b, this.g + y, this.g + y + high, .05, S.stucco, color); ring(this.m, this.w, a, b, this.g + y, this.g + y + high, .1, .1, trim); this.w.block(this.m, a - .3, b + .3, this.g + y - .35, this.g + y, .35, S.concrete, trim); }
  /** A glazed opening with a round head. */
  arch(v, y, wide, high, { frame = VINYL, glass = 'dark', cols = 2, trim = frame, sunk = .04 } = {}) {
    this.opening(v, y, wide, high, sunk, (w, s, y0) => {
      const { m } = this, r = wide / 2, k = y0 + high - r, n = 10, at = (i, f = 1) => [s + Math.cos(i / n * Math.PI) * r * f, k + Math.sin(i / n * Math.PI) * r * f];
      const list = [[s - r, y0], [s + r, y0], ...Array.from({ length: n + 1 }, (_, i) => at(i))]; m.face(list.map(([u, v_]) => w.at(u, v_, sunk)), list.map(([u, v_]) => [((u - s + r) / wide * .46 + (glass === 'blinds' ? .52 : .02)) * 8, ((v_ - y0) / high * .46 + (glass === 'blinds' ? .52 : .02)) * 8]), S.window, [1, 1, 1]);
      for (let i = 0; i < n; i++) m.beam(w.at(...at(i), sunk + .08), w.at(...at(i + 1), sunk + .08), .22, S.paint, trim); for (const u of [s - r, s + r]) m.beam(w.at(u, y0, sunk + .08), w.at(u, k, sunk + .08), .22, S.paint, trim); w.block(m, s - r - .2, s + r + .2, y0 - .25, y0, .25, S.paint, trim);
      for (let i = 1; i < cols; i++) { const u = s - r + wide * i / cols; w.quad(m, u - .06, u + .06, y0, k, sunk + .04, S.paint, frame); } w.quad(m, s - r, s + r, k - .07, k + .07, sunk + .045, S.paint, frame); for (const i of [n * .3, n * .5, n * .7]) m.beam(w.at(s, k, sunk + .05), w.at(...at(i), sunk + .05), .1, S.paint, frame);
    });
  }
  /** A skirt of shingles or metal that leans out from the wall. `ends` say how far each end leans with it, in plan order. */
  skirt(a, b, y0, y1, out, color, { layer = S.asphalt, ends = [0, 0], fascia = shade(color, .7), back = false } = {}) {
    const { m, w, g } = this, p = this.s(a), q = this.s(b), [s0, s1, e0, e1] = p < q ? [p, q, ...ends] : [q, p, ends[1], ends[0]], l = Math.hypot(out, y1 - y0), A = (s, y, o) => w.at(s, g + y, o);
    m.face([A(s0 - e0, y0, out), A(s1 + e1, y0, out), A(s1, y1, .06), A(s0, y1, .06)], [[s0 - e0, 0], [s1 + e1, 0], [s1, l], [s0, l]], layer, color);
    m.face([A(s0 - e0, y0, 0), A(s1 + e1, y0, 0), A(s1 + e1, y0, out), A(s0 - e0, y0, out)], [[0, 0], [1, 0], [1, 1], [0, 1]], S.paint, shade(fascia, .8), .55);
    m.face([A(s0 - e0, y0 - .3, out), A(s1 + e1, y0 - .3, out), A(s1 + e1, y0, out), A(s0 - e0, y0, out)], [[0, 0], [1, 0], [1, .3], [0, .3]], S.paint, fascia);
    for (const [s, e, k] of [[s0, -e0, 1], [s1, e1, -1]]) { const t = [A(s + e, y0, 0), A(s + e, y0, out), A(s, y1, .06)]; m.face(k > 0 ? t : [t[1], t[0], t[2]], k > 0 ? [[0, 0], [out, 0], [0, l]] : [[out, 0], [0, 0], [0, l]], layer, shade(color, .94)); }
    if (back) m.face([A(s1, y0, -.3), A(s0, y0, -.3), A(s0, y1, -.3), A(s1, y1, -.3)], FLAT, S.membrane, [.6, .6, .6]); if (back) m.face([A(s0, y1, .06), A(s1, y1, .06), A(s1, y1, -.3), A(s0, y1, -.3)], FLAT, S.paint, fascia);
  }
  /** Lettering, centered on v. */
  sign(v, y, wide, high, text, o = {}) { const s = this.s(v); this.h.signs?.panel(this.m, this.w, s - wide / 2, s + wide / 2, this.g + y, this.g + y + high, o.off ?? .12, text, o); }
  /** A gable of masonry, or any other flat outline: points of [place, height]. */
  plate(points, layer, color, off = .05) { const list = points.map(([v, y]) => [this.s(v), y]); let a = 0; list.forEach(([u, y], i) => { const [p, q] = list[(i + 1) % list.length]; a += u * q - p * y; }); if (a < 0) list.reverse(); this.m.face(list.map(([u, y]) => this.w.at(u, this.g + y, off)), list.map(([u, y]) => [u, y]), layer, color); }
  steps(v, y, o = {}) { const s = this.s(v); stoop(this.m, this.w, s, this.g + y, this.h.ground(...this.w.plan(s, (o.deep ?? 3.6) + 1)), o); }
}

/** What the drawings below have to hand. */
class Front {
  constructor(builder, t) { Object.assign(this, { covers: t.walls.map((w) => ({ w, s0: 0, s1: w.len, y0: -Infinity, y1: Math.max(...w.line.map(([, y]) => y)), off: 0 })), openings: [], builder, t, m: builder.m, signs: builder.signs, g: t.main.mean, ground: (x, z) => builder.ground(x, z) }); }
  /** A wall that the outline has, by the way it faces and its part. */
  wall(way, part = 0) { const n = FACING[way], q = this.t.parts[part]; return new Side(this, this.t.walls.filter((w) => w.part === q && w.n[0] * n[0] + w.n[1] * n[1] > .9).reduce((a, w) => (!a || w.len > a.len ? w : a), null)); }
  /** A plane of its own: facing `way` at plan foot c, from a to b. */
  side(way, c, a, b) { const p = { s: [[b, c], [a, c]], n: [[a, c], [b, c]], e: [[c, a], [c, b]], w: [[c, b], [c, a]] }[way]; return new Side(this, new Wall(...p)); }
  box(x0, z0, x1, z1, y0, y1, color, { layer = S.paint, ...o } = {}) { this.m.prism(rect(x0, z0, x1, z1), this.g + y0, this.g + y1, layer, color, o); }
  /** A box whose foot follows the ground. */
  stand(x0, z0, x1, z1, high, color, o = {}) { const g = Math.min(...rect(x0, z0, x1, z1).map((p) => this.ground(...p))) - this.g; this.box(x0, z0, x1, z1, g - .4, g + high, color, o); }
  bar(a, b, wide, color, layer = S.paint) { this.m.beam([a[0], this.g + a[1], a[2]], [b[0], this.g + b[1], b[2]], wide, layer, color); }
  chimney(x, z, y0, y1, wide = 1.8, color = rgb(0xb0573f)) { chimney(this.m, x, z, this.g + y0, this.g + y1, wide, color); }
  /** A smaller body with its own roof: a dormer, a porch or an addition. Heights as in the survey. `from` is where its walls start. */
  body(p, { wall = S.lap, color = WHITE, roof = S.asphalt, cover: tone = [.6, .6, .58], trim = VINYL, over = .8, from = -3.4, open = false } = {}) {
    const { m, g } = this, poly = clockwise(p.poly), top = planes({ ...p, poly }, g), inner = offset(poly, poly.map(() => -over));
    if (!open) inner.forEach((a, i) => { const w = new Wall(a, inner[(i + 1) % inner.length]), line = profile(w, top), list = [[0, g + from], [w.len, g + from], ...line.slice().reverse()]; m.face(list.map(([s, y]) => w.at(s, y)), list.map(([s, y]) => [s, y - g]), wall, color); if (wall === S.lap || wall === S.wide) for (const [q, r] of [[-.02, .34], [w.len - .34, w.len + .02]]) w.quad(m, q, r, g + from, Math.min(line[0][1], line.at(-1)[1]), .05, S.paint, trim); });
    cover(m, poly, top, roof, tone); cover(m, poly, top, S.paint, trim, { drop: .4, under: true, ao: .6 });
    poly.forEach((a, i) => { const w = new Wall(a, poly[(i + 1) % poly.length]), line = profile(w, top); for (let j = 1; j < line.length; j++) { const [[s0, y0], [s1, y1]] = [line[j - 1], line[j]]; m.face([w.at(s0, y0 - .42), w.at(s1, y1 - .42), w.at(s1, y1), w.at(s0, y0)], [[s0, 0], [s1, 0], [s1, .4], [s0, .4]], S.paint, trim); } });
  }
  /** Boards or iron along a line of [east, height, south] points. */
  rail(points, { high = 3, rows = 2, color = IRON, wide = .12, posts = 5 } = {}) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / posts)), at = (f, up) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f) + up, lerp(a[2], b[2], f)];
      for (let k = 0; k <= n; k++) this.bar(at(k / n, 0), at(k / n, high), wide * 1.2, color); for (let r = 1; r <= rows; r++) this.bar(at(0, high * r / rows), at(1, high * r / rows), wide, color);
    }
  }
}

const STUCCO = rgb(0xe0ceb3), SALMON = rgb(0xa26c58), CEDAR = rgb(0x8e5736), SHINGLE = rgb(0x604335), UMBER = rgb(0x53403a), TAN = rgb(0xb5a999), BLIND = rgb(0x998568);
const YELLOW = rgb(0xe5cf98), RED = rgb(0xb5583c), PALE = rgb(0xe8e0cc), GREEN = rgb(0xbebc93), LEMON = rgb(0xf1e6b3), DARK = rgb(0x4b423c), GOLD = rgb(0xbba57a);

/** The corner building that is probably the old Mewing & Isaak store: a stuccoed upper floor under a bracketed cornice, and an office below behind cedar and shingles. */
function store(h) {
  const E = h.side('e', -34.4, -126.5, -49.8), south = h.side('s', -49.8, -82, -34.4), N = h.side('n', -120.2, -59.6, -34.4), n = -120.2;
  // the old front is one lot wide. The white box beside it came later
  south.block(-59.6, -34.4, 15, 29, .3, STUCCO, { layer: S.stucco }); south.skin(-66.9, -59.6, 15, 26.4, S.ribbed, WHITE, { off: .08 });
  const cornice = (w, a, b) => { w.block(a, b, 26.5, 27.1, .55, SALMON); w.block(a, b, 27.1, 28.2, .95, shade(SALMON, .95)); w.block(a, b, 28.2, 28.7, 1.35, SALMON); w.block(a, b, 28.7, 29.2, 1.7, shade(SALMON, 1.05)); };
  cornice(south, -59.9, -32.8); cornice(E, -48.2, n - .4);
  const bracket = (w, a, b) => { w.block(a, b, 25.2, 26.2, .7, SALMON); w.block(a, b, 26.2, 27.4, 1.15, shade(SALMON, .95)); w.block(a, b, 27.4, 29.35, 1.8, shade(SALMON, .97)); }; bracket(south, -60, -59); bracket(south, -35.3, -34.2); bracket(E, -49.7, -50.8); bracket(E, n + 1, n - .1);
  // Repeating pressed fans under the lip of the cornice.
  for (const [w, a, b] of [[south, -58.8, -35.4], [E, n + 1, -51]]) {
    const count = Math.round(b - a);
    for (let i = 0; i < count; i++) {
      const s = w.s(a + (i + .5) * (b - a) / count);
      for (const d of [-.34, 0, .34]) h.m.beam(w.w.at(s, h.g + 27.16, .99), w.w.at(s + d, h.g + (d ? 27.5 : 27.7), .99), .09, S.paint, shade(SALMON, .6));
    }
  }
  E.block(n + 1.2, n, 13, 26, .3, SALMON); N.block(-34.4, -35.4, 15.4, 26, .25, SALMON);
  for (const x of [-51.8, -49.2, -42.8, -40.3]) south.block(x - 1.15, x + 1.15, 17.8, 24.4, .06, BLIND, { layer: S.stucco, from: .3 }); south.block(-53.2, -47.8, 24.4, 24.7, .15, STUCCO, { from: .3 }); south.block(-44.2, -38.9, 24.4, 24.7, .15, STUCCO, { from: .3 });
  E.sash(-57, 16.8, 2.2, 6.9, { trim: VINYL, glass: 'curtains' }); for (const z of [-64.4, -71.7, -78.9, -93.4, -99.9, -113.7]) E.boarded(z, 16.6, 2.1, 7.1, BLIND, shade(STUCCO, .86));
  // cedar round the ground floor, its bay windows and the shingled skirt over it
  south.skin(-82, -34.4, -.85, 2.5, S.deck, CEDAR, { off: .12, turn: 90 });
  for (let i = 0; i < 6; i++) {
    const x = -82 + 7 * i;
    south.skin(x, x + 7, 2.5, 9.4, S.lap, CEDAR, { off: .12, turn: i % 2 ? -45 : 45 });
  }
  south.block(-82, -40, 2.36, 2.56, .24, shade(CEDAR, .7)); south.skin(-40, -34.4, -.6, 9.4, S.ribbed, shade(CEDAR, .96), { off: .14 }); south.block(-82, -34.4, -.6, .5, .2, shade(CEDAR, .7)); E.skin(-49.8, -55.4, -.6, 9.4, S.ribbed, CEDAR, { off: .12 });
  for (const x of [-73.2, -49.9]) { south.block(x - 2.3, x + 2.3, 3, 8, 1, shade(CEDAR, .74), { from: .1 }); const bay = h.side('s', -48.7, x - 2.3, x + 2.3); bay.glaze(x, 3.4, 4.1, 4.2, { frame: shade(CEDAR, .8), cols: 3, rows: 3, glass: 'curtains', edge: .15, bar: .09 }); }
  south.glaze(-61.5, 3.6, 1.9, 4.1, { frame: shade(CEDAR, .8), glass: 'blinds', off: .16 }); south.block(-39.8, -35.4, -.3, .2, 1.2, CEMENT, { layer: S.concrete });
  south.skin(-39.1, -36.1, -.1, 7.2, S.paint, shade(CEDAR, .62), { off: .15 }); h.side('s', -49.6, -40, -35).door(-37.6, 1.06, { color: rgb(0xdcdcd4), trim: shade(CEDAR, .66), glass: 'none', high: 6.58 });
  south.sign(-37.6, 7.99, 3.4, .8, '802 G Avenue', { off: .3, back: '#6d1f1d', ink: '#ecd9a0', face: 'Georgia, serif' }); south.sign(-43.2, 4.4, 4.25, 1.75, 'Eureka Realty', { off: .24, back: '#982833', edge: '#e7c9a1', ink: '#f6f0e6', sub: 'COMPANY', face: 'Georgia, serif' });
  south.sign(-43.2, 6.75, 4.25, 1.15, 'LAW OFFICE', { off: .24, back: '#86232c', ink: '#f6f0e6', face: 'Georgia, serif' });
  for (const x of [-46.1, -40.45]) south.block(x - .25, x + .25, 6.4, 7.6, .5, rgb(0x8a6a35), { from: .12 });
  E.glaze(-52.6, 1.4, 4.4, 7.2, { frame: shade(CEDAR, .7), cols: 1, rows: 1, off: .16 }); E.glaze(-62.2, 3.5, 4.9, 4.8, { frame: rgb(0x55504a), rows: 2 });
  south.skirt(-82, -34.4, 9.3, 17.2, 2.5, SHINGLE, { ends: [0, 2.5] }); E.skirt(-55.6, -49.8, 9.3, 17.2, 2.5, SHINGLE, { ends: [3, 2.5] }); south.block(-82, -34.4, 17.1, 17.4, .36, SILVER);
  // the enclosed stairs up the east side
  const x = -30.1, a = -68, b = -91, S0 = h.side('s', a, -34.4, x), side = h.side('e', x, b, a), N0 = h.side('n', b, -34.4, x);
  side.plate([[a, -1], [b, -1], [b, 16.3], [-85.6, 16.3], [a, 7.7]], S.stucco, STUCCO, 0); S0.skin(-34.4, x, -1, 7.7, S.stucco, STUCCO, { off: 0 }); N0.skin(-34.4, x, -1, 16.3, S.stucco, STUCCO, { off: 0 });
  const slab = (z0, y0, z1, y1) => { const m = h.m, P = (X, y, z) => [X, h.g + y, z], l = Math.hypot(z1 - z0, y1 - y0); m.face([P(-34.4, y0, z0), P(x + .6, y0, z0), P(x + .6, y1, z1), P(-34.4, y1, z1)], [[0, 0], [4.9, 0], [4.9, l], [0, l]], S.asphalt, rgb(0x4b423d)); m.face([P(x + .6, y0 - .4, z0), P(x + .6, y1 - .4, z1), P(x + .6, y1, z1), P(x + .6, y0, z0)], FLAT, S.paint, SALMON); };
  slab(a + .8, 7.6, -85.6, 16.6); slab(-85.6, 16.6, b - .5, 16.5); S0.block(-34.4, x + .6, 7.1, 7.6, .8, SALMON); N0.block(-34.4, x + .6, 16.1, 16.5, .5, SALMON);
  S0.door(-32.4, .2, { color: VINYL, trim: VINYL, glass: 'none', wide: 2.9, high: 6.5 }); N0.door(-32.4, .2, { color: rgb(0x8a5a34), trim: UMBER, glass: 'none', wide: 2.7, high: 6.4 }); side.glaze(-88.2, 12.7, 3, 1.6, { frame: UMBER, cols: 2, edge: .32 });
  // The patched roof edge and the floodlight under the cornice.
  for (const x of [-55, -40.5]) south.block(x - 1.5, x + 1.5, 16.6, 17.2, .22, SILVER, { from: .29 });
  south.block(-38.4, -37.2, 25, 26, 1.2, SILVER, { from: .3 });
  south.block(-38.3, -37.3, 25.1, 25.8, .08, BRONZE, { from: 1.5 });
  // ribbed siding, a skirt of its own and a deck at the back
  const z1 = -126.5, back = h.side('n', z1, -50.4, -34.2); h.box(-50.4, z1, -34.4, n, -3, 15.3, STUCCO, { layer: S.stucco, topLayer: S.membrane, topColor: [.6, .6, .58] });
  E.skin(b, z1, -.6, 9, S.ribbed, TAN, { off: .2 }); E.block(b, z1, -2.6, 2.1, .3, rgb(0x635654), { layer: S.bin });
  E.skin(z1, -118, -2.6, 2.1, S.stucco, rgb(0xd3bb94), { off: .38 });
  for (const z of [-95, -103]) {
    const y = h.ground(-32.8, z) - h.g + .35;
    h.box(-34, z - 1.3, -31.6, z + 1.3, y - .45, y, SILVER);
    h.box(-33.9, z - 1.1, -31.7, z + 1.1, y, y + 2.2, shade(SILVER, .67), { layer: S.ribbed });
    h.m.cylinder(-32.8, z, h.g + y + 2.2, h.g + y + 2.3, .87, .87, 12, S.paint, IRON);
  }
  back.skin(-44.4, -34.2, -2.8, 9, S.ribbed, TAN, { off: .1 }); back.block(-44.4, -34.2, -2.8, 2.1, .2, rgb(0x8d6b5b), { layer: S.bin });
  E.skirt(z1, b, 8.7, 13.1, 2.3, UMBER, { ends: [2.3, 0] }); back.skirt(-43, -34.2, 8.7, 13.1, 2.3, UMBER, { ends: [2.2, 2.3] }); for (const z of [-99, -110.5]) E.glaze(z, 4.1, 4.9, 3.5, { frame: UMBER, cols: 3, off: .25 });
  h.rail([[-50.2, 15.3, z1 + .2], [-34.6, 15.3, z1 + .2], [-34.6, 15.3, n - .2]], { high: 3.3, rows: 2 });
  // Grade falls more than three feet from the storefront to the rear steps.
  const base = h.ground(-44, z1 - 11) - h.g, deck = base + 3.5;
  back.door(-41.6, deck, { color: rgb(0x5a463c), trim: UMBER, glass: 'full', high: 6.6 });
  back.door(-48.1, base + .28, { color: VINYL, trim: TAN, glass: 'none', high: 6.6 });
  h.box(-47, z1 - 7, -34.6, z1, deck - .5, deck, rgb(0x7a5a4a), { layer: S.deck, bottom: true });
  for (const x of [-46.8, -41, -34.9]) h.bar([x, base - .5, z1 - 6.8], [x, deck, z1 - 6.8], .4, UMBER);
  const boards = { rows: 3, wide: .32, color: rgb(0x7b5647) };
  h.rail([[-46.8, deck, z1], [-46.8, deck, z1 - 6.8]], boards);
  h.rail([[-41, deck, z1 - 6.8], [-34.9, deck, z1 - 6.8], [-34.9, deck, z1]], boards);
  for (let i = 0; i < 4; i++) {
    const y = deck - (i + 1) * .7;
    h.box(-46.4, z1 - 8 - i, -41.4, z1 - 7 - i, y - .25, y, rgb(0x8c7a68), { layer: S.deck, bottom: true });
  }
  h.wall('n', 4).glaze(-55, 18.2, 2.8, 3.1, { frame: UMBER, glass: 'blinds' });
  // The wooden supports beneath the stair treads.
  for (const xx of [-46.2, -41.6]) h.bar([xx, base, z1 - 11], [xx, deck - .3, z1 - 7], .29, UMBER);
  const shed = h.wall('n', 3);
  for (const x of [-75.4, -65.6]) shed.overhead(x, h.ground(x, -137) - h.g + .1, 8, 6.8);
  h.side('e', -50.4, z1, n).door(-123.4, 15.5, { color: UMBER, trim: UMBER, glass: 'full', wide: 2.6, high: 6.3 });
}

/** A one-storey front of dark brick with white diamonds. */
function clinic(h) {
  const w = h.wall('s'), W = VINYL; w.block(-119.2, -84.2, 12.1, 12.5, .25, PALE, { layer: S.concrete }); w.plate([[-109, 16.5], [-94.5, 16.5], [-97, 17.7], [-101.7, 18.4], [-106.5, 17.7]], S.brick, rgb(0x8f6a58), .02);
  for (const [a, b] of [[[-109, 16.6], [-106.5, 17.8]], [[-106.5, 17.8], [-101.7, 18.5]], [[-101.7, 18.5], [-97, 17.8]], [[-97, 17.8], [-94.5, 16.6]]]) h.bar([a[0], a[1], -51.7], [b[0], b[1], -51.7], .4, PALE);
  for (const [x, y] of [[-113, 14.2], [-107.4, 14.2], [-101.7, 15.7], [-96, 14.2], [-90.4, 14.2], [-113, 10.2], [-90.4, 10.2]]) w.plate([[x - .55, y], [x, y - .55], [x + .55, y], [x, y + .55]], S.paint, W, .07);
  for (const x of [-118.6, -110.7, -92.6, -85]) {
    w.block(x - .66, x + .66, 16.5, 17.25, .5, rgb(0x745343), { layer: S.brick });
    w.block(x - .8, x + .8, 17.25, 17.5, .6, PALE);
  }
  for (const z of [-56, -65, -73]) h.wall('w').sash(z, 3.2, 2.8, 4.1, { glass: 'blinds' });
  h.chimney(-109, -70, 12, 20.7, 1.9, rgb(0x834d39));
  for (const x of [-119, -84.6]) w.block(x - .3, x + .3, -.6, 16.8, .35, rgb(0x8f6a58), { layer: S.brick }); for (const x of [-116.4, -87.2]) w.door(x, .4, { color: rgb(0xe9e6dd), trim: W, glass: 'half', high: 7.6 });
  for (const [x, k] of [[-110, 4.4], [-102.2, 2], [-94.6, 4.4]]) { w.glaze(x, 2.8, k, 5.4, { frame: W, trim: W, glass: 'blinds', cols: 1 }); w.block(x - k / 2 - .4, x + k / 2 + .4, 2.3, 2.65, .35, PALE, { layer: S.concrete }); } w.skin(-119, -84.6, -.6, 1.1, S.brick, rgb(0x6d5145), { off: .06 });
}
function falseFront(h) {
  // The narrow second roof is an open passage to the right of the shop.
  const w = h.side('s', -49.8, -150.1, -129);
  w.block(-150.1, -129, -.8, 13.1, .36, WHITE, { layer: S.lap, from: -.36 });
  w.block(-150.3, -128.8, 12.9, 13.2, .54, VINYL, { from: -.3 });
  w.sash(-141.6, 2.5, 2.4, 5.1, { glass: 'blinds' });
  w.glaze(-136.5, 4, 4.2, 2.4, { glass: 'curtains' });
  w.door(-131.6, h.ground(-131.6, -49) - h.g + .1, { glass: 'half' });
  const passage = h.t.parts[1].p, soffit = passage.height - .6;
  passage._soffit = h.g + soffit;
  h.m.prism(passage.poly, passage._soffit, h.g + passage.height, S.paint, VINYL, { bottom: true, topLayer: S.membrane });
  for (const z of [-51, -62.5, -75.4]) h.bar([-120.5, -.8, z], [-120.5, soffit, z], .32, VINYL);
  h.chimney(-141, -80, 9, 15, 1.7);
}
/** A gabled house with an open porch under a hipped roof. */
function cottage(h) {
  const w = h.wall('s'), out = -72.4; h.body({ poly: rect(-181, -80.5, -158, out), height: 8.3, top: 10.9, roof_shape: 'shed', falls: 180 }, { open: true, cover: rgb(0xaaa9a4) }); h.box(-180.4, -79, -158.6, out - .3, -.6, .8, CEMENT, { layer: S.concrete });
  for (const x of [-180, -173, -166, -159]) h.bar([x, .8, out - .8], [x, 8, out - .8], .42, VINYL); for (const x of [-172, -166.4]) w.sash(x, 11.4, 2.7, 4.4, { glass: 'blinds' }); w.glaze(-169.2, 18.6, 1, 1.3, {}); w.glaze(-175.8, 2.7, 3.6, 4.4, { glass: 'curtains', rows: 2 }); w.door(-168.6, .9, { color: rgb(0xb7a48c), glass: 'full', high: 6.6 }); w.sash(-161.8, 3.4, 3, 3.4, { style: 'slider', glass: 'curtains' });
  const side = h.wall('w'); side.sash(-90, 2.8, 2.7, 4.4); side.sash(-98, 2.8, 2.7, 4.4); h.wall('e').sash(-92, 2.8, 2.7, 4.4); h.chimney(-169.3, -101, 18, 26, 2);
}
/** Stucco under a hipped roof, with a wide dormer over a glassed-in porch. */
function hipped(h) {
  const TRIM = rgb(0x75848f), ROOF = rgb(0xb0b0aa), porch = { poly: rect(-222.6, -68, -194.6, -58.4), height: 8.5, top: 11.6, roof_shape: 'shed', falls: 180 }; h.body(porch, { wall: S.stucco, color: WHITE, cover: ROOF, over: 1 });
  h.body({ poly: rect(-217, -84, -202, -60.6), height: 20, top: 23.4, roof_shape: 'hip', ridge: [[-209.5, -84], [-209.5, -67]] }, { wall: S.stucco, color: WHITE, cover: ROOF, over: 1, from: 10 }); const up = h.side('s', -61.5, -216, -203); for (const x of [-212.4, -206.6]) up.glaze(x, 13.6, 5.2, 5.4, { frame: TRIM, glass: 'curtains' });
  const p = h.side('s', -59.4, -221.6, -195.6); for (const [x0, n] of [[-217.6, 3], [-201.6, 3]]) for (let i = 0; i < n; i++) p.glaze(x0 + (i - 1) * 2.75, 2.5, 2.1, 4.9, { frame: VINYL, trim: TRIM, glass: 'curtains', rows: 2, edge: .3 }); p.door(-209.4, .8, { color: VINYL, trim: TRIM, glass: 'half', high: 6.7, wide: 3.2 });
  for (const [way, c] of [['w', -221.6], ['e', -195.6]]) h.side(way, c, -66, -59.4).glaze(-62.4, 2.5, 3.4, 4.9, { frame: VINYL, trim: TRIM, glass: 'curtains', cols: 2, rows: 2, edge: .3 });
  for (const [a, b] of [[-223, -212], [-206.8, -193.4]]) h.box(a, -58.9, b, -56.2, -.9, 1.1, RED, { layer: S.brick, topLayer: S.paint, topColor: rgb(0x6b5a45) }); h.box(-212, -59.4, -206.8, -56.4, -.9, .6, CEMENT, { layer: S.concrete });
  const west = h.wall('w'); h.body({ poly: rect(-226.6, -84, -221, -74), height: 9, top: 11, roof_shape: 'shed', falls: 270 }, { wall: S.stucco, color: WHITE, cover: ROOF, over: .5 }); h.side('w', -226.1, -83.5, -74.5).glaze(-79, 2.6, 5, 5, { frame: VINYL, trim: TRIM, glass: 'curtains', cols: 2 }); west.sash(-69.4, 2.8, 2.2, 5, { trim: TRIM }); west.sash(-69.4, 12, 2, 2.6, { trim: TRIM });
  const east = h.wall('e'); for (const z of [-73, -88]) { east.sash(z, 3, 2.8, 4.6, { trim: TRIM }); east.sash(z, 12, 2.6, 3.8, { trim: TRIM }); } h.wall('n').sash(-204, 12, 2.6, 3.8, { trim: TRIM });
  const gate = h.wall('s', 1); gate.overhead(-228.7, .1, 7.6, 6.4, { color: rgb(0x8d9ba5), trim: TRIM, lights: true }); h.chimney(-211.5, -87, 20, 29.6, 2.5); h.bar([-214.6, 24, -88], [-214.6, 36, -88], .14, IRON); h.bar([-216.4, 34.5, -88], [-212.8, 34.5, -88], .1, IRON);
}
/** The senior center: ribbed walls under a deep band of brown metal. */
function senior(h) {
  const BROWN = rgb(0x6d463f), CREAM = rgb(0xd8caa9), s = h.side('s', -51, 34.5, 61.4), w = h.side('w', 34.5, -129.8, -51), n = h.side('n', -129.8, 34.5, 61.4), o = { layer: S.ribbed, back: true, fascia: VINYL };
  s.skirt(34.5, 61.4, 13.8, 22.4, 1.7, BROWN, { ...o, ends: [1.7, 0] }); w.skirt(-129.8, -51, 13.8, 22.4, 1.7, BROWN, { ...o, ends: [1.7, 1.7] }); n.skirt(34.5, 61.4, 13.8, 22.4, 1.7, BROWN, { ...o, ends: [1.7, 0] });
  s.skin(34.5, 61.4, -.6, 14, S.ribbed, CREAM, { off: .03 }); s.skin(45, 49.8, .1, 8.6, S.paint, shade(CREAM, .5), { off: .06 }); s.door(47.4, .2, { color: rgb(0xcfc0a0), trim: shade(CREAM, .8), glass: 'half', high: 7.2, wide: 3.4 }); for (const x of [39.4, 55.4]) s.glaze(x, 3, 5, 4.9, { frame: BRONZE, trim: VINYL, edge: .3 });
  s.sign(47.6, 10, 8.6, 2.2, 'SENIOR CENTER', { back: '#e8dcc0', ink: '#5a4326', edge: '#5a4326', off: .2 }); h.bar([34.4, 13.6, -51], [34.4, 0, -50.9], .3, VINYL);
  for (const z of [-71, -77.8, -118.6]) w.sash(z, 3.4, 2, z < -100 ? 3 : 5.4, { glass: 'curtains' }); for (const z of [-113.6, -120.8]) w.sash(z, 10, 2, 3, { glass: 'dark' }); h.stand(31, -98.6, 33.8, -95.8, 3.4, rgb(0x5d5f5e), { layer: S.bin });
  for (const z of [-68.6, -61.4]) { const g = h.ground(32.4, z) - h.g; h.box(31.4, z - 2.8, 33, z + 2.8, g + 1.3, g + 1.5, rgb(0x74402f), { layer: S.deck, bottom: true }); h.box(33, z - 2.8, 33.25, z + 2.8, g + 1.7, g + 3, rgb(0x74402f), { layer: S.deck, bottom: true }); for (const k of [-2.2, 2.2]) h.bar([32.2, g - .2, z + k], [32.2, g + 1.4, z + k], .3, IRON); }
  const rear = h.wall('w', 1); rear.door(-134, .4, { color: VINYL, glass: 'half' }); rear.sash(-146, 4, 2.4, 3, { glass: 'curtains' }); h.chimney(41, -88, 18, 26.2, 2.6);
}
/** Orange brick over a white shopfront with round-headed openings. */
function copper(h) {
  const w = h.side('s', -51, 61.4, 84.5), C = rgb(0xcf8a66), L = rgb(0xdc9f7c); w.block(61.4, 84.5, 11.6, 21.8, .15, C, { layer: S.brick }); w.block(61.3, 84.6, 21.2, 21.9, .55, L, { layer: S.brick }); w.block(61.4, 84.5, 20.4, 20.8, .35, L, { layer: S.brick }); for (let x = 62.4; x < 84; x += 1.5) w.block(x - .35, x + .35, 20.8, 21.2, .4, L, { layer: S.brick }); w.block(61.4, 84.5, 13.4, 13.8, .3, L, { layer: S.brick });
  // Five small brick crosses, three above the inset panel and two inside it.
  for (const [x, y] of [[67, 19], [73, 19], [79, 19], [67, 16], [79, 16]]) {
    const accent = shade(C, .56);
    w.block(x - .22, x + .22, y - .56, y + .56, .22, accent);
    w.block(x - .56, x + .56, y - .17, y + .17, .23, accent);
  }
  w.skin(61.4, 84.5, -.6, 11.6, S.block, [1, 1, .97], { off: .1 }); for (const x of [65.4, 80.4]) { w.arch(x, 2.2, 4, 7.6, { frame: VINYL, trim: rgb(0x9a5a42), sunk: .14 }); } w.skin(69.6, 76.4, 0, 9.6, S.paint, rgb(0x6d5b4e), { off: .13 }); h.side('s', -50.8, 61.4, 84.5).door(73, .9, { color: rgb(0x6b4a3a), glass: 'full', high: 7 }); w.steps(73, 1, { wide: 5, deep: 2, rail: true }); w.sign(73, 10, 9, 1.3, 'THE COPPER PENNY', { ink: '#8a4a22', off: .14 });
}
/** 716 G Avenue. The air conditioner sits in the transom above a solid door. */
function lowBrick(h) {
  const w = h.wall('s', 1), C = rgb(0xb9705c);
  w.block(84.5, 108.6, 15.6, 16.1, .3, shade(C, 1.1), { layer: S.brick });
  w.block(84.5, 108.6, 9.45, 10.05, .08, shade(C, 1.18), { layer: S.brick });
  w.glaze(94, 2.6, 9.6, 6.6, { frame: SILVER, cols: 2, glass: 'blinds' });
  w.door(104.6, .25, { color: VINYL, glass: 'none' });
  w.glaze(104.6, 7.45, 3.2, 1.65, { cols: 2 });
  w.block(103, 104.7, 7.5, 9, 1.45, VINYL);
  for (let i = 0; i < 9; i++) w.block(103.1, 104.6, 7.6 + .15 * i, 7.7 + .15 * i, 1.49, IRON);
}

/** Barber pole and dish on the ribbed white front next door. */
function whiteShop(h) {
  const w = h.wall('s');
  w.skin(108.6, 133.3, 0, 21.7, S.ribbed, WHITE);
  for (const x of [114.5, 117.6, 126, 129.1]) w.sash(x, 13.4, 2.6, 4.1, { glass: 'dark' });
  w.skin(109, 133, -.5, 1.9, S.ribbed, rgb(0xd0463c), { off: .09 });
  w.glaze(113, 2, 6.2, 6.8, { cols: 2, frame: VINYL, glass: 'blinds' });
  w.door(118.3, .4, { color: VINYL, glass: 'half' });
  w.glaze(124.6, 2, 7, 6.8, { cols: 2, frame: VINYL, glass: 'blinds' });
  w.door(130.6, .4, { color: VINYL, glass: 'full' });
  w.block(109, 133, 9, 9.25, .32, VINYL);
  h.wall('w').sash(-74, 13.4, 2.6, 4.4, { glass: 'dark' });
  const x = 120.4, z = -49.8;
  for (const y of [5.4, 7.9]) h.bar([x, y, -51], [x, y, z], .15, IRON);
  h.m.cylinder(x, z, h.g + 5.3, h.g + 8, .34, .34, 12, S.paint, VINYL);
  for (let k = 0; k < 60; k++) {
    const at = i => [x + .35 * Math.cos(i * .42), 5.5 + .038 * i, z + .35 * Math.sin(i * .42)];
    h.bar(at(k), at(k + 1), .15, k % 30 < 15 ? rgb(0x31516a) : RED);
  }
  h.bar([118, 14, -51], [119.4, 16.7, -48.5], .16, IRON);
  for (let i = 0; i < 18; i++) {
    const rim = a => [119.4 + 1.2 * Math.cos(a), h.g + 16.8 + Math.sin(a), -48.2 - .4 * Math.sin(a)];
    const points = [[119.4, h.g + 16.8, -48.6], rim(i * Math.PI / 9), rim((i + 1) * Math.PI / 9)];
    h.m.face(points, [[0, 0], [1, 0], [0, 1]], S.paint, SILVER);
    h.m.face(points.reverse(), [[0, 0], [1, 0], [0, 1]], S.paint, SILVER);
  }
}

/** A plain white front with the name standing on its canopy. */
function straub(h) {
  const w = h.side('s', -50.9, 133.3, 170.6); w.skin(133.3, 170.6, -.6, 10.6, S.stucco, rgb(0xd8d2c2), { off: .03 }); for (const [a, b] of [[135, 149], [157, 169.6]]) { w.block(a, b, 0, 2, .2, rgb(0xcfc7b4), { layer: S.concrete }); w.glaze((a + b) / 2, 2.1, b - a - .4, 7.2, { frame: SILVER, cols: 3, glass: 'goods' }); } w.skin(149.6, 156.4, .1, 9.6, S.paint, rgb(0x57534d), { off: .05 }); w.door(153, .3, { color: SILVER, trim: SILVER, glass: 'full', high: 7.4, twin: true });
  h.side('s', -42.3, 133, 170.6).sign(159, 11, 20, 2.3, 'S T R A U B S', { ink: '#2f2f31', off: .08, weight: 800 }); for (let x = 150; x < 169; x += 3) h.bar([x, 10.8, -42.6], [x, 12.6, -44.6], .12, IRON);
}

/** Buff stucco with a stepped false front, and old brick down the east side. */
function obenauer(h) {
  const Y = rgb(0xe9d3a2), z = 50.6, steps = [[32.5, 39.2, 17.4], [39.2, 56.4, 20.9], [56.4, 62.3, 17.4], [62.3, 64.3, 13.4]]; for (const [a, b, y] of steps) { h.box(a, z, b, z + 1.2, -.9, y, Y, { layer: S.stucco }); h.box(a - .15, z - .2, b + .15, z + 1.4, y, y + .3, shade(Y, .94), { layer: S.stucco }); }
  const n = h.side('n', z, 32.5, 64.3), w = h.side('w', 32.6, 51.1, 188.7), e = h.side('e', 64, 51.1, 188.7); n.glaze(47.2, 4, 10.4, 5.4, { frame: rgb(0xd8c9a4), trim: shade(Y, .85), cols: 2, glass: 'curtains' }); h.box(43.4, z - 1, 46.2, z, 4.1, 5.8, [.85, .84, .8], { layer: S.bin });
  n.sign(48.2, 11.6, 8.6, 4.1, 'OBENAUER', { back: '#b3282c', ink: '#f7f2e4', sub: 'SAND · GRAVEL · CONSTRUCTION', face: 'Georgia, serif', edge: '#4a1a1a' });
  w.skin(51.1, 188.7, -.9, 11.7, S.stucco, YELLOW, { off: .04 }); for (const v of [57, 66, 77, 90]) w.glaze(v, 8.4, 1.9, 1.9, { frame: shade(YELLOW, .7), glass: v === 57 ? 'blinds' : 'dark' }); for (const v of [66, 78, 84.6, 100, 128, 152]) w.sash(v, 2.6, 2.4, 4.4, { trim: PALE, glass: 'dark' });
  e.skin(54.5, 150, -.9, 11.7, S.brick, rgb(0xb57462), { off: .05 }); e.skin(150, 188.7, -.9, 11.7, S.stucco, YELLOW, { off: .04 }); e.door(57.6, .5, { color: rgb(0xb8794a), trim: PALE, glass: 'full' }); for (const v of [68, 82, 110, 132]) { e.skin(v - 2.4, v + 2.4, 2, 9, S.brick, rgb(0xe8cf9e), { off: .08 }); if (v !== 82) e.sash(v, 3.4, 2.8, 4.2, { glass: 'dark', trim: PALE }); } e.door(156, .4, { color: VINYL, glass: 'none' }); e.sash(170, 4, 2.6, 3.6, { glass: 'dark' }); h.chimney(48, 104, 16, 26, 2.2, rgb(0x8f4f3e));
}
function postOffice(h) {
  const n = h.side('n', 49.9, 134.6, 172.9), ways = h.side('n', 49.7, 134.6, 172.9), w = h.wall('w'), C = rgb(0x55504a); for (const [way, c, a, b] of [['n', 49.8, 134, 173.4], ['w', 134.4, 49.4, 120.8], ['e', 173.1, 49.4, 120.8]]) h.side(way, c, a, b).block(a, b, 11.3, 12.6, .7, C);
  for (const [a, b, v] of [[135.4, 143, 139.4], [163.6, 171.6, 167.4]]) { n.glaze((a + b) / 2, .3, b - a, 8, { frame: BRONZE, cols: 2, off: .06 }); ways.door(v + 1.4, .3, { color: BRONZE, trim: BRONZE, glass: 'full', wide: 3.2, high: 7 }); } h.side('w', 134.5, 50, 60).glaze(53.4, .4, 6, 7.6, { frame: BRONZE, cols: 2 });
  n.sign(153.4, 6.7, 17, 2.5, 'UNITED STATES POST OFFICE', { sub: 'EUREKA, SOUTH DAKOTA 57437', ink: '#26334f', off: .2 }); for (const v of [74, 98]) w.glaze(v, 7.4, 3, 1.4, { frame: BRONZE });
}

/** The funeral chapel: siding with green trim and round-headed windows. */
function chapel(h) {
  const e = h.wall('e'), n = h.wall('n'), shut = (w, v) => { for (const k of [-3.5, 3.5]) w.block(v + k - .75, v + k + .75, 2.2, 7, .1, rgb(0x3d4a4a), { layer: S.lap }); };
  e.arch(94, 2.2, 4.8, 7.4, { cols: 3 }); e.arch(72.6, .4, 6, 11, { cols: 2, trim: VINYL }); e.sign(72.6, 8.2, 4.2, 1.2, 'CHAPEL', { back: '#3a3f42', ink: '#f0ede4', off: .2, face: 'Georgia, serif' }); h.side('e', -42.9, 63, 118).door(72.6, .4, { color: BRONZE, trim: BRONZE, glass: 'full', high: 7, wide: 3.2 }); e.glaze(90.4, 14.4, 1.3, 1.8, {}); e.steps(72.6, .5, { wide: 7, rail: true });
  n.arch(-52.4, 2, 5, 7.6, { cols: 3 }); shut(n, -52.4); n.sign(-68, 5, 14, 2.9, 'LIEN STRAUB–CARLSEN', { sub: 'CHAPEL', ink: '#33363a', face: 'Georgia, serif', off: .14 });
  for (const [a, b, y0, y1, c] of [[-89.4, -86.2, 2, 5, 0xa09078], [-86.2, -80, 1.2, 7.4, 0x7d6a58], [-80, -78.4, 3, 5.6, 0xb6a68e], [-84.6, -81.6, 4.4, 6.6, 0xc0b49e]]) n.block(a - 1.6, b - 1.6, y0, y1, .16 + (c === 0xc0b49e ? .08 : 0), rgb(c), { layer: S.block }); for (const v of [-104, -112]) n.sash(v, 3, 3, 4.2, { glass: 'blinds' }); const s = h.wall('s'); for (const v of [-56, -76, -98]) s.sash(v, 3, 3, 4.2, { glass: 'blinds' });
  h.stand(-36.6, 57, -35.8, 60.4, 2.6, rgb(0x9a958c), { layer: S.concrete });
}
/** The old theater: a plastered panel with pale bands, blocks of glass and a flat marquee over red tile. */
function theater(h) {
  const n = h.side('n', 51.5, -174.6, -133.3), P = rgb(0xb07d6e), L = rgb(0xd9ccb4), T = rgb(0x9f3a35), CREAM = rgb(0xe4d8bb); n.skin(-173.6, -134.3, 9.4, 25.4, S.stucco, P, { off: .06 });
  for (const [a, b, y] of [[-172.6, -135.2, 23.2], [-172.6, -137, 20.4]]) n.block(a, b, y, y + .45, .1, L); for (const [x, y] of [[-135.4, 23.4], [-137.2, 20.6], [-172.4, 23.4]]) n.block(x - .22, x + .22, 10.6, y, .1, L); n.skin(-172.2, -137.4, 20.9, 23.1, S.brick, shade(P, 1.12), { off: .08 });
  for (const x of [-143, -169]) { n.skin(x - 3.4, x + 3.4, 11.4, 18, S.paint, L, { off: .1 }); n.glaze(x, 12.2, 5, 4.9, { frame: [.8, .82, .82], glass: 'blinds', cols: 5, rows: 5, bar: .16, edge: 0, off: .13 }); } n.door(-161.4, 10.5, { color: rgb(0xd9d6cc), trim: L, glass: 'none', wide: 2.6, high: 6.4 }); h.rail([[-159.4, 10.4, 49.6], [-153, 10.4, 49.6]], { high: 3, rows: 2, posts: 3 });
  h.box(-174.2, 44.4, -132.8, 51.6, 9.2, 10.2, rgb(0xd5d3cb), { bottom: true }); h.side('n', 44.3, -174.2, -132.8).block(-174.2, -132.8, 9.5, 9.8, .06, rgb(0x8e8e8a));
  n.skin(-145, -133.4, -.6, 9.2, S.paint, T, { off: .14 }); for (let x = -145; x < -133; x += 1.66) n.block(x - .03, x + .03, -.4, 9.2, .02, shade(T, .7), { from: .14 }); for (let y = 1; y < 9; y += 1.66) n.block(-145, -133.4, y - .03, y + .03, .02, shade(T, .7), { from: .14 }); h.side('e', -133.2, 47.4, 52).block(47.6, 51.6, -.6, 9.2, .02, T); n.glaze(-136.6, 2.6, 2.6, 5, { frame: SILVER, glass: 'blinds', off: .18 }); n.arch(-141.8, 4.4, 2.2, 2.2, { cols: 1, trim: rgb(0x7a1f1d), sunk: .18 });
  n.skin(-168.4, -145, -.6, 9.2, S.paint, rgb(0x4a3230), { off: .1 }); n.glaze(-149, 2.2, 5.6, 5.6, { frame: rgb(0x5f4a46), cols: 2, off: .14 }); for (const x of [-154.6, -159.4, -164.2]) h.side('n', 51.3, -170, -150).door(x, .2, { color: CREAM, trim: shade(CREAM, .9), glass: 'full', wide: 3.6, high: 7.2 });
  n.skin(-174.4, -168.4, -.6, 9.2, S.ribbed, rgb(0x5d4a40), { off: .12 }); n.glaze(-171.4, 5.6, 2.8, 1.9, { frame: SILVER, glass: 'blinds', off: .16 }); h.side('e', -133.4, 51.6, 75.6).glaze(64, 14, 2.4, 2.8, { frame: PALE }); for (const [x, z] of [[-138, 72], [-170, 73]]) h.chimney(x, z, 24, 28.6, 2.4, rgb(0x9a5b42));
}
/** Lyric Lanes, the bowling alley: buff brick with a bowler in silhouette. */
function lanes(h) {
  const n = h.side('n', 51.5, -235.8, -174.6), F = rgb(0x6d3b39), C = rgb(0xdcc595), m = h.m; n.block(-235.8, -174.6, 12.2, 12.7, .2, shade(C, .8), { layer: S.brick }); n.block(-235.8, -174.6, 9.9, 10.2, .1, shade(C, .85), { layer: S.brick }); n.skin(-212.8, -198.6, 3.2, 11.6, S.brick, shade(C, 1.1), { off: .06 }); n.skin(-232, -216, 7.4, 11.4, S.brick, shade(C, 1.08), { off: .06 }); n.skin(-183.6, -177.4, 6.7, 9.4, S.brick, shade(C, 1.08), { off: .06 });
  n.glaze(-180, 3.6, 4.7, 2.8, { frame: F, glass: 'blinds', edge: .3 }); n.glaze(-188.4, .2, 6, 8.2, { frame: F, cols: 3, edge: .35 }); h.side('n', 51.3, -236, -174).door(-188.4, .2, { color: rgb(0x7c4238), trim: F, glass: 'half', wide: 3.1, high: 6.9 }); n.glaze(-195.4, .5, 1.6, 7.6, { frame: F, rows: 1, edge: .3 }); n.glaze(-222.7, 2.9, 11.8, 4.1, { frame: F, cols: 2, bar: .5, edge: .4, glass: 'curtains' });
  n.sign(-189.8, 9, 14, 2.4, 'LYRIC LANES', { back: '#ded9cc', ink: '#3a2f3f', edge: '#4a3b50', face: 'Georgia, serif', weight: 800, off: .22 }); for (let i = -2; i <= 2; i++) { const s = n.s(-189.8) + i * .62; m.beam(n.w.at(s, h.g + 11.2, .26), n.w.at(s + i * .3, h.g + 12.5 - Math.abs(i) * .16, .26), .3, S.paint, i % 2 ? [.93, .92, .88] : rgb(0xd9793a), .06); }
  // the bowler leans into his throw, with the ball behind him
  const K = [.10, .10, .11], c = n.s(-206), P = (a, y) => n.w.at(c + a, h.g + y, .12), limb = (a, b, r) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l * r / 2, (b[1] - a[1]) / l * r / 2], q = [[a[0] - u[0] + u[1], a[1] - u[1] - u[0]], [b[0] + u[0] + u[1], b[1] + u[1] - u[0]], [b[0] + u[0] - u[1], b[1] + u[1] + u[0]], [a[0] - u[0] - u[1], a[1] - u[1] + u[0]]]; m.face(q.map((p) => P(...p)), q, S.paint, K); }; limb([-.3, 6.4], [-.1, 8.6], 1); limb([-.5, 5.9], [-.2, 6.8], 1); limb([-.15, 8.5], [-2.2, 7.7], .42); limb([-2.2, 7.7], [-3, 7.9], .3); limb([.2, 8.4], [2, 8], .42); limb([2, 8], [2.9, 7.9], .34); limb([-.4, 6.3], [-1.2, 4.9], .62); limb([-1.2, 4.9], [-1.7, 3.6], .46); limb([-1.7, 3.6], [-2.4, 3.5], .3); limb([0, 6.3], [1.2, 5.3], .6); limb([1.2, 5.3], [2.3, 3.9], .44); limb([2.3, 3.9], [2.9, 4], .3);
  for (const [a, y, r] of [[-.15, 9.35, .46], [3.3, 7.8, .5]]) { const list = Array.from({ length: 14 }, (_, i) => [a + Math.cos(i / 7 * Math.PI) * r, y + Math.sin(i / 7 * Math.PI) * r]); m.face(list.map((q) => P(...q)), list, S.paint, K); }
  for (const way of ['e', 'w']) { const z0 = 47.6, z1 = 51.2, w = h.side(way, way === 'e' ? -213 : -213.7, z0, z1); w.skin(z0, z1, 6.6, 12.2, S.paint, rgb(0xe9e4d2), { off: .03 }); w.sign((z0 + z1) / 2, 10.6, 3.2, 1.2, 'LYRIC', { ink: '#5a2f2c', off: .06, face: 'Georgia, serif' }); w.sign((z0 + z1) / 2, 7, 3.1, .7, 'RESTAURANT', { ink: '#5a2f2c', off: .06 }); } h.box(-213.7, 47.6, -213, 51.2, 6.55, 12.25, rgb(0xb9b3a2), { bottom: true });
}
/** A white garage of concrete block with rooms upstairs. */
function blockGarage(h) { const s = h.wall('s'), e = h.wall('e'); s.overhead(-99.6, .1, 8.4, 6.9, { lights: true }); s.overhead(-89.6, .1, 8, 6.9); for (const x of [-99, -90.4]) s.sash(x, 11, 2.6, 4.2, { glass: 'dark', trim: shade(WHITE, .9) }); for (const z of [-230, -241, -251.4]) { e.glaze(z, 12.2, 3.6, 2.2, { frame: rgb(0x8f8a80), cols: 2 }); e.glaze(z, 3.4, 3, 1.5, { frame: rgb(0x8f8a80), cols: 2 }); } }
/** Pale blue metal with a scalloped awning round its corner window. */
function blueShop(h) {
  const s = h.side('s', -267, -79, -46), e = h.side('e', -46, -327, -267); for (const [w, a, b] of [[s, -58, -46], [e, -276, -267]]) { w.skin(a, b, .2, 7.2, S.paint, VINYL, { off: .05 }); w.glaze((a + b) / 2, 2.6, Math.abs(b - a) - 1, 4, { frame: SILVER, cols: 3 }); w.block(a, b, 14.1, 14.8, .3, VINYL); }
  s.block(-79, -46, 14, 14.8, .25, VINYL); e.block(-327, -267, 14, 14.8, .25, VINYL); s.skirt(-61, -46, 7.4, 9.4, 4.4, VINYL, { layer: S.seam, ends: [0, 4.4], fascia: rgb(0xd9d9d5) }); e.skirt(-279, -267, 7.4, 9.4, 4.4, VINYL, { layer: S.seam, ends: [0, 4.4], fascia: rgb(0xd9d9d5) }); s.door(-70, .4, { color: rgb(0xd5dee6), glass: 'none' });
}

/** The house on the raised lot at G Avenue and 9th Street: white siding, a dark hipped roof and a closed-in porch, on a lot well above the sidewalk. */
function cornerHouse(h) {
  const n = h.wall('n'), p = h.wall('n', 1), w = h.wall('w'), s = h.wall('s'), e = h.wall('e'), GRAY = rgb(0x777e7c);
  const glass = 'screen', casing = { trim: GRAY, frame: SILVER, glass };
  for (const x of [-316, -302.6]) n.sash(x, 11.8, 2.5, 2.9, { trim: WHITE, frame: WHITE, glass });
  // Irregular chips along the lower edges of the wide boards. The
  // enclosed porch has far more paint left than the east and west walls.
  const rand = h.t.rnd;
  for (const wall of [w, e, s, p]) {
    for (let i = 0; i < (wall === p ? 18 : 108); i++) {
      const u = rand.range(.48, wall.w.len - 1.6);
      const y = h.g + 1.62 + Math.floor(rand() ** 1.7 * (wall === p ? 8 : 14));
      for (let j = 0; j < 4; j++) {
        const a = u + rand.range(-.12, .96), b = a + rand.range(.08, .48), top = y + rand.range(.06, .42);
        const points = [[a, y], [b, y + .04], [b - .04, top], [a + .04, (y + top) / 2]];
        h.m.face(points.map(([x, h]) => wall.w.at(x, h, .012 + j * .002)), points, S.weathered, shade(WHITE, rand.range(.76, 1.2)));
      }
    }
  }
  p.glaze(-303.6, 4.4, 4, 2.5, { frame: GRAY, glass, edge: .3 });
  p.door(-310.4, 2.25, { color: rgb(0x2f2c2a), trim: rgb(0x4a4540), glass: 'full', high: 6.7 });
  p.glaze(-316.6, 2.6, 3.8, 4.8, { frame: GRAY, glass, edge: .3 });
  p.block(-318.5, -314.7, 6.12, 6.28, .16, GRAY);
  p.steps(-310.4, 2.25, { wide: 4.6, deep: 1.6, rail: true, color: rgb(0x70684e) });
  for (const x of [-311.4, -310.9, -310.4, -309.9, -309.4]) p.block(x - .04, x + .04, 2.5, 8.85, .09, IRON, { from: .16 });
  for (const y of [3, 6.35, 8.55]) p.block(-311.8, -309, y, y + .12, .09, IRON, { from: .17 });
  p.block(-313, -312.4, 7.3, 8.5, .5, BRONZE);
  p.block(-312.9, -312.5, 7.5, 8.2, .12, PALE, { from: .5 });
  p.block(-322.2, -297.6, 10.1, 10.7, .48, shade(GRAY, .65));
  w.glaze(83.8, 3.6, 5.8, 5.3, { frame: GRAY, cols: 3, glass, edge: .3 }); w.glaze(96.6, 4.6, 4.6, 4.6, { frame: GRAY, cols: 2, glass, edge: .3 }); s.glaze(-306.4, 3.8, 2.6, 2.6, { frame: GRAY, glass }); s.door(-301.2, 1.2, { color: VINYL, glass: 'half', high: 6.6 }); s.steps(-301.2, 1.3, { wide: 5, rail: false }); s.glaze(-301.6, 12, 2.4, 2.4, { cols: 2, glass, frame: GRAY });
  e.sash(86, 4.1, 2.6, 3.3, casing); e.sash(97, 3.6, 2.6, 4.2, casing);
  s.block(-315.4, -315, 1, 15.8, .25, GRAY); s.block(-315.9, -314.5, 4, 5.6, .45, GRAY);
  const [cx, cz, width, height] = h.t.shared.chimney;
  h.chimney(cx, cz, 22, height, width, rgb(0x796955));
  const g = Math.min(h.ground(-326.4, 62), h.ground(-326.4, 110)) - h.g;
  h.box(-327, 62, -326, 110, g - .6, g + 1.1, rgb(0x5e4b44), { layer: S.brick });
}

/** Zion Lutheran Church: a buttressed brick church with its belfry on the north front. */
function zion(h) {
  const m = h.m, C = h.t.hand.color, D = rgb(0x80594c), L = rgb(0xd9ccb2), TINT = [.86, .92, .98], x0 = -673, x1 = -656.6, z0 = 80.4, z1 = 95, top = 57;
  h.g = h.t.parts[11].mean; // the front steps are lower than the hall’s floor
  // Leaded lancets under a pointed arch. The belfry openings have louvers instead.
  const tall = (w, v, y, wide, high, louver = false) => {
    const s = w.s(v), r = wide / 2, k = h.g + y + high, bottom = h.g + y, head = wide * .59;
    const crown = (d) => k + head * Math.sqrt(1 - Math.abs(d / r) ** 1.38);
    const shape = [[s - r, bottom], [s + r, bottom]];
    for (let j = 8; j >= -8; j--) shape.push([s + r * j / 8, crown(j * r / 8)]);
    const glass = shape.map(([x, z]) => w.w.at(x, z, .14));
    m.face(glass, shape.map(([x, z]) => [(x - s + r) * .5, (z - bottom) * .5]), S.paint, louver ? IRON : rgb(0x799491));
    const line = (a, b, width, color, off) => m.beam(w.w.at(...a, off), w.w.at(...b, off), width, S.paint, color);
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i], b = shape[(i + 1) % shape.length];
      line(a, b, .54, shade(C, .7), .12);
      line(a, b, .18, VINYL, .36);
    }
    if (louver) {
      for (let z = bottom + .32; z < k + head; z += .4) {
        const d = z < k ? r : r * (1 - ((z - k) / head) ** 2) ** (1 / 1.38);
        line([s - d, z], [s + d, z], .12, SILVER, .28);
      }
    } else {
      const panes = wide >= 7 ? 4 : 2;
      for (let i = 0; i < panes; i++) {
        const a = s - r + wide * i / panes, b = a + wide / panes, c = (a + b) / 2;
        if (i) line([a, bottom], [a, crown(a - s)], .2, WHITE, .27);
        for (const x of [a, b]) {
          const q = [(x + c) / 2, k + head * .16];
          line([x, k - .8], q, .12, WHITE, .26); line(q, [c, k + head * .41], .12, WHITE, .26);
        }
        for (let z = bottom + .85; z < k; z += .85) line([a, z], [b, z], .048, shade(TINT, .5), .2);
        line([c, bottom], [c, k + head * .41], .05, shade(TINT, .6), .21);
      }
      line([s - r, bottom + 2], [s + r, bottom + 2], .16, WHITE, .25);
    }
    w.w.block(m, s - r - .4, s + r + .4, bottom - .5, bottom, .4, S.concrete, L);
  };
  const gable = (w, a, b, eave, peak) => { const c = (a + b) / 2; for (const [p, q] of [[a, c], [b, c]]) { const u = w.s(p), v = w.s(q); m.beam(w.w.at(u, h.g + eave + .3, .1), w.w.at(v, h.g + peak + .5, .1), 1, S.concrete, L, .4); } };
  // the belfry
  h.box(x0, z0, x1, z1, -1, 5.4, D, { layer: S.brick, top: false }); h.box(x0 + .1, z0 + .1, x1 - .1, z1 - .1, 5.4, top, C, { layer: S.brick, topLayer: S.membrane, topColor: [.5, .5, .5] });
  const faces = [['n', z0 + .1, x0, x1], ['s', z1 - .1, x0, x1], ['w', x0 + .1, z0, z1], ['e', x1 - .1, z0, z1]].map(([way, c, a, b]) => [h.side(way, c, a, b), a, b, (a + b) / 2]);
  for (const [w, a, b, c] of faces) { for (const y of [38.4, 54]) w.block(a, b, y, y + .7, .35, L, { layer: S.concrete }); for (let v = a + 1.2; v < b - .6; v += 1.5) w.block(v - .35, v + .35, 53, 54, .3, shade(C, .8), { layer: S.brick }); for (const v of [a + .9, b - .9]) w.block(v - .9, v + .9, 0, 50, .5, C, { layer: S.brick }); for (const d of [-2.55, 2.55]) tall(w, c + d, 39.4, 4.1, 7.3, true); w.block(a, b, top - .1, top + .6, .2, L, { layer: S.concrete }); }
  for (const x of [x0 + .9, x1 - .9]) for (const z of [z0 + .9, z1 - .9]) { h.box(x - .95, z - .95, x + .95, z + .95, top - 5, top + 3, C, { layer: S.brick }); m.cylinder(x, z, h.g + top + 3, h.g + top + 5, 1.2, .1, 4, S.concrete, L); }
  { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = h.g + top; m.cylinder(x, z, y, y + 21, 5.6, .15, 8, S.asphalt, rgb(0x5a4740)); m.beam([x, y + 20.5, z], [x, y + 25, z], .22, S.paint, IRON); m.beam([x - 1.1, y + 23.6, z], [x + 1.1, y + 23.6, z], .22, S.paint, IRON); }
  // the front, and the side toward 10th Street
  const mid = (x0 + x1) / 2, n = h.side('n', z0 - .1, x0, x1), tread = rgb(0x383437);
  n.door(mid, 6.14, { twin: true, color: rgb(0x673d31), trim: BRONZE, glass: 'none', high: 7.1 });
  for (const x of [mid - 1.42, mid + 1.42]) n.glaze(x, 10.8, 1.95, 1.28, { frame: BRONZE, cols: 3, rows: 2, edge: .1, off: .23 });
  n.plate([[mid - 3, 13.35], [mid + 3, 13.35], [mid + 3, 14.8], [mid, 16], [mid - 3, 14.8]], S.paint, rgb(0x728786), .2);
  n.block(mid - .08, mid + .08, 13.3, 16, .28, L);
  for (const sign of [-1, 1]) {
    const x = mid + sign * 3.65;
    n.block(x - .51, x + .51, 5.9, 15.6, .55, L, { layer: S.concrete });
    h.bar([x, 15.3, 79.9], [mid, 16.6, 79.9], 1, L, S.concrete);
    h.bar([mid + sign * 5, 18.1, 79.8], [mid, 20.3, 79.8], .26, L);
  }
  n.block(mid - .16, mid + .16, 20, 22, .53, L);
  n.block(mid - .75, mid + .75, 21, 21.3, .54, L);
  tall(n, mid, 23.2, 5.9, 8.3);
  // Broad dark steps, two center rails and sloping stone caps on the cheek walls.
  h.box(x0 + 1.4, 77, x1 - 1.4, z0, -1, 6.1, tread);
  for (let i = 0; i < 12; i++) {
    const inset = i < 2 ? .12 : 1.4, y = (i + 1) * 6.1 / 12, z = 65 + i;
    h.box(x0 + inset, z, x1 - inset, z + 1, -1, y, tread, { layer: S.concrete });
    h.box(x0 + inset, z - .04, x1 - inset, z + .15, y - .06, y + .03, L);
  }
  for (const sign of [-1, 1]) {
    const x = mid + sign * 7.45;
    for (let i = 0; i < 13; i++) {
      const y = Math.min(8.6, 3.6 + i * .5);
      h.box(x - .7, 67 + i, x + .7, 68 + i, -1, y, D, { layer: S.brick });
    }
    h.bar([x, 3.7, 67], [x, 8.8, 77], 1.48, L, S.concrete);
    h.box(x - .8, 77, x + .8, 80.3, 8.6, 9.2, L);
    for (const a of [mid + sign * 3.4, mid + sign * 6.55]) h.rail([[a, 1.1, 67], [a, 6.1, 77], [a, 6.1, 79.8]], { rows: 1, wide: .14 });
  }
  const W = h.wall('w', 2), T = h.wall('w', 5), E = h.wall('e', 2), Q = h.wall('e', 6);
  for (const [a, b] of [[-688.9, x0], [x1, -641.4]]) {
    const front = h.side('n', 81.5, a, b);
    tall(front, (a + b) / 2, 10, 4.6, 12.6);
    front.skin(a, b, -1, 5.15, S.brick, D);
    front.block(a, b, 5.15, 6, .36, L, { layer: S.concrete });
  }
  for (const v of [84.6, 104, 114]) tall(W, v, 9.6, 3.6, 9.6); W.door(91, 1.4, { color: rgb(0xe6e2d8), trim: L, glass: 'half', high: 6.8 }); W.steps(91, 1.5, { wide: 5, deep: 3 }); W.block(87.8, 94.4, 8.8, 9.4, 1.6, L, { layer: S.concrete }); for (const v of [81.4, 87.6, 97.6, 109, 119.6]) W.block(v - .8, v + .8, -1, 25, .9, C, { layer: S.brick }); for (const v of [100, 104, 112, 116]) W.glaze(v, 1.2, 2.4, 2.6, { glass: 'blinds' });
  tall(T, 138, 8.6, 10, 11.5); gable(T, 120.8, 155.4, 29.3, 42.4); for (const v of [122, 154.2]) T.block(v - 1, v + 1, -1, 27, 1, C, { layer: S.brick }); for (const v of [129, 135, 141, 147]) T.glaze(v, 1.2, 2.8, 2.8, { glass: 'blinds' }); T.skin(120.9, 155.3, -1, 5.2, S.brick, D, { off: .06 }); W.skin(81, 120.7, -1, 5.2, S.brick, D, { off: .06 });
  E.skin(81.5, 120.7, -1, 5.2, S.brick, D);
  for (const [a, b] of [[81.5, 86.15], [89.85, 120.7]]) E.block(a, b, 5.2, 6, .4, L, { layer: S.concrete });
  for (const v of [82, 96, 108, 119.5]) {
    E.block(v - .75, v + .75, -1, 26, .95, C, { layer: S.brick });
    E.block(v - .85, v + .85, 26, 26.6, 1.08, L);
  }
  for (const v of [88, 102, 114]) tall(E, v, v === 88 ? 13 : 9.6, v === 88 ? 3.2 : 4.4, v === 88 ? 8 : 11.5);
  E.door(88, 2, { color: PALE, trim: BRONZE, glass: 'none', high: 6.8 });
  E.steps(88, 2, { wide: 6.6, rail: true });
  for (const v of [99, 104, 112, 117]) E.glaze(v, 1, 2.4, 2.8, { cols: 3, rows: 3, frame: SILVER });
  tall(Q, 136, 9, 9, 10.5);
  const back = h.wall('w', 1); if (back.w.len > 12) for (const v of [160, 166]) tall(back, v, 9.6, 3.2, 9);
  // the low hall to the east
  h.g = h.t.main.mean;
  const hall = h.wall('n', 0);
  for (const v of [-628, -617, -606]) {
    for (const y of [1, 9]) hall.glaze(v, y, 6.4, 5.2, { frame: VINYL, cols: 3, glass: 'blinds' });
  }
  hall.door(-596, .4, { color: VINYL, trim: VINYL, glass: 'full', twin: true });
  const wing = h.wall('n', 3), other = h.wall('n', 4);
  for (const w of [wing, other]) w.block(w === wing ? -571 : -582, w === wing ? -559 : -571, 7, 7.64, .46, BRONZE);
  wing.block(-571, -570.32, 2.6, 19, .48, BRONZE);
  for (const y of [1.4, 10]) other.glaze(-585, y, 2.9, 5.4, { frame: WHITE });
}

/** Pale yellow siding under a gambrel roof, with a glassed-in porch. */
function gambrel(h) {
  const e = h.wall('e');
  // Opposing diagonals meet above the porch.
  for (const sign of [-1, 1]) for (let y = 12; y < 26.6; y += 1.1) {
    const extent = Math.min(10, (26.8 - y) * .86);
    h.m.beam(e.w.at(e.s(-.3), h.g + y, .018), e.w.at(e.s(-.3 + sign * extent), h.g + y + .55 * extent, .018), .06, S.paint, shade(LEMON, .7));
  }
  for (const v of [-4.8, 4]) e.sash(v, 14.95, 2.6, 3.2, { glass: 'screen' });
  e.sash(-.3, 21.4, 1.5, 2.2, { glass: 'dark', style: 'fixed' });
  h.g = h.t.parts[2].mean;
  h.body({ poly: [[-774, 13.2], [-775.9, -11.6], [-785.4, -10.9], [-783.6, 13.9]], height: 9.5, top: 12, roof_shape: 'hip', ridge: [[-780, -5], [-779.1, 7]] }, { color: LEMON, cover: rgb(0x55595a), over: 1 }); const p = new Side(h, new Wall([-776.81, -10.75], [-775.03, 12.45]));
  for (const v of [7.3, -5.4]) p.glaze(v, 2.6, 7.55, 5.25, { glass: 'screen', cols: 3, bar: .26, trim: WHITE });
  p.door(1, 1.55, { color: VINYL, glass: 'half', high: 6.6 });
  p.steps(1, 1.6, { wide: 5, rail: true });
  h.g = h.t.main.mean;
  h.body({ poly: rect(-810, 11, -801, 16.8), height: 9.4, top: 11, roof_shape: 'hip' }, { color: LEMON, cover: rgb(0x55595a), over: .55 });
  h.side('s', 16.25, -809, -802).sash(-805.5, 3, 3.2, 5, { trim: shade(GREEN, .8) });
  for (const way of ['n', 's']) { const w = h.wall(way); for (const x of [-797, -789]) { w.sash(x, 2.8, 2.6, 4.4, { glass: 'screen' }); } } h.chimney(-800, 1.2, 24, 31, 1.9);
}
/** Pale green siding with a white metal roof and a wide glassed-in porch. */
function bungalow(h) {
  const e = h.wall('e'); h.body({ poly: rect(-790, -89.6, -777, -60.8), height: 8.6, top: 13, roof_shape: 'gable', ridge: [[-790, -75.2], [-777, -75.2]] }, { color: GREEN, cover: [.95, .95, .94], roof: S.seam, over: 1.2 }); const p = h.side('e', -778.2, -88.4, -62); for (const [a, k] of [[-66.6, 7.6], [-83.6, 7.6]]) p.glaze(a, 2.6, k, 4.6, { cols: 3, bar: .4, glass: 'curtains', edge: .4 }); p.door(-75.2, .8, { color: VINYL, glass: 'half', high: 6.6 }); p.steps(-75.2, .9, { wide: 5, rail: false });
  for (const [way, c] of [['s', -62], ['n', -88.4]]) h.side(way, c, -789, -778.2).glaze(-783.6, 2.6, 7, 4.6, { cols: 3, bar: .4, glass: 'curtains', edge: .4 }); for (const v of [-77, -73.4]) e.sash(v, 14.6, 3.2, 3.6, { glass: 'curtains' }); e.glaze(-75.2, 20.4, 1, 1.4, {});
  for (const way of ['s', 'n']) { const w = h.wall(way); for (const x of [-795, -806, -815]) w.sash(x, 2.8, 2.7, 4.2, { glass: 'curtains' }); }
}
/** A square two-storey house in pale green, with one front door above the other. */
function square(h) {
  const GREEN = h.t.hand.color, T = h.t.hand.trim, n = h.wall('n'), w = h.wall('w'), e = h.wall('e'), o = { trim: T, glass: 'screen' };
  for (const x of [-301.2, -312.8]) n.sash(x, 14, 2.5, 3, o);
  n.sash(-299.3, 3.2, 2.6, 5, o);
  n.sash(-314.5, 3.2, 3.2, 5, o);
  n.door(-307, 10.6, { trim: T, color: VINYL, glass: 'half', high: 6.4, wide: 2.7 });
  n.block(-312.4, -301.4, 9.55, 10.25, .4, rgb(0x665d53));
  for (const x of [-312.2, -301.6]) n.block(x - .08, x + .08, 10.25, 13.25, .13, SILVER);
  const slab = h.ground(-323.7, -736.7) - h.g + .15;
  h.box(-323.7, -736.7, -291.6, -730, -.65, slab, CEMENT, { layer: S.concrete });
  for (let i = 0; i < 2; i++) n.block(-310.1, -303.9, slab, slab + .8 - i * .4, 1.9 + i, shade(CEMENT, .9), { layer: S.concrete });
  n.door(-307, slab + .8, { trim: T, color: VINYL, glass: 'full', high: 6.35 });
  // Short central gable over the back landing, with stairs on two sides.
  h.body({ poly: rect(-309.4, -694, -301.8, -685.85), height: 11.8, top: 16.5, roof_shape: 'gable', ridge: [[-305.6, -694], [-305.6, -685.85]] },
    { color: GREEN, cover: rgb(0xa6a49f), trim: T, over: .7, from: 10.2 });
  const rear = h.wall('s', 1), planks = rgb(0x8a7662);
  const base = h.ground(-298, -680) - h.g, deck = base + 2.5;
  rear.sash(-313.2, base + 4.6, 2.6, 3.4, o);
  rear.door(-297.7, deck, { color: WHITE, glass: 'half', high: 6.6 });
  h.side('s', -686.55, -309, -302).glaze(-305.6, 12, 2.1, 2.3, { trim: T });
  h.box(-306.6, -687.4, -294, -681.8, deck - .5, deck, planks, { layer: S.deck, bottom: true });
  for (const x of [-306.3, -300, -294.3]) h.bar([x, base - .55, -682.1], [x, deck - .4, -682.1], .42, planks);
  for (let i = 0; i < 3; i++) {
    const y = deck - (i + 1) * .625;
    h.box(-307.6 - i, -685.7, -306.6 - i, -682, y - .23, y, planks, { layer: S.deck, bottom: true });
    h.box(-298, -681.8 + i, -294, -680.8 + i, y - .23, y, planks, { layer: S.deck, bottom: true });
  }
  for (const z of [-685.5, -682.3]) h.bar([-309.4, base, z], [-306.4, deck - .3, z], .29, planks);
  for (const x of [-297.7, -294.3]) h.bar([x, base, -679], [x, deck - .3, -682.1], .29, planks);
  for (const z of [-723, -709.6]) {
    w.sash(z, 14, 2.5, 3, o);
    w.sash(z, z < -720 ? 3.8 : 2.8, 2.6, z < -720 ? 3.2 : 5, o);
  }
  for (const z of [-695.5, -690]) h.wall('w', 1).sash(z, base + 4.6, 2.7, 3.2, o);
  // the bay window that the maps of 1913 and 1921 already show
  h.body({ poly: [[-292, -719.4], [-287.4, -716.6], [-287.4, -708.4], [-292, -705.6]], height: 9.4, top: 11.8, roof_shape: 'shed', falls: 90 }, { color: GREEN, cover: rgb(0xa5a7a2), trim: T, over: .5 }); const bay = h.side('e', -287.9, -716.3, -708.7); bay.skin(-716.2, -708.8, .6, 3.1, S.paint, T); for (const z of [-714.4, -712.5, -710.6]) bay.skin(z - .7, z + .7, 1, 2.7, S.paint, GREEN, { off: .08 }); bay.sash(-712.5, 3.7, 2.6, 4.7, o); for (const [p, q] of [[[-291.65, -718.6], [-287.9, -716.3]], [[-287.9, -708.7], [-291.65, -706.4]]]) { const side = new Side(h, new Wall(p, q)); side.skin(p[0], q[0], .6, 3.1, S.paint, T); for (const x of [-290.7, -288.9]) side.skin(x - .6, x + .6, 1, 2.7, S.paint, GREEN, { off: .08 }); side.sash(-289.8, 3.7, 2, 4.7, o); } for (const z of [-722.6, -710.7]) e.sash(z, 14, 2.5, 3, o); e.sash(-723.1, 3.2, 2.6, 5, o); h.wall('s').sash(-298, 14, 2.5, 3, o); h.chimney(-308, -716, 26, 32, 1.7, rgb(0x4c4643));
}
/** A small white house with bright blue trim. */
function blueTrim(h) {
  const B = rgb(0x5f97cf), n = h.wall('n', 1); h.body({ poly: rect(-251.6, -751.4, -243.4, -744.4), height: 7.6, top: 9.6, roof_shape: 'gable', ridge: [[-247.5, -751.4], [-247.5, -744.4]] }, { wall: S.lap, color: [.93, .92, .89], cover: rgb(0x9b9b95), over: .4 }); h.side('n', -751, -251.2, -243.8).door(-247.5, .6, { color: VINYL, trim: B, glass: 'full', high: 6.4 }); n.glaze(-255.4, 3.6, 2.2, 3, { frame: VINYL, trim: B, glass: 'curtains', edge: .4 });
  for (const p of [0, 1]) { const w = h.wall('w', p); w.glaze(p ? -738 : -720, 3.6, 2.4, 3, { trim: B, glass: 'curtains', edge: .4 }); } h.wall('e', 0).glaze(-722, 3.6, 2.4, 3, { trim: B, glass: 'curtains', edge: .4 }); h.chimney(-249, -734, 12, 18, 1.9, rgb(0xc9c0b0));
}
/** The white house beside the lake, with a dormer and a blue foundation. */
function lakeside(h) {
  h.body({ poly: rect(-1344, 82, -1334, 94), height: 16.2, top: 19, roof_shape: 'hip' }, { wall: S.wide, color: WHITE, cover: rgb(0xaaadab), from: 11 }); const s = h.wall('s'), w = h.wall('w'), e = h.wall('e'), n = h.wall('n'); h.side('s', 93.2, -1344, -1334).glaze(-1339, 13, 4.6, 2.6, { cols: 2 });
  for (const x of [-1350, -1329]) s.sash(x, 3.6, 4.2, 4.6, { style: 'slider', glass: 'curtains' }); s.door(-1339, 1.6, { glass: 'half' }); s.steps(-1339, 1.6, {}); for (const z of [77, 88]) { w.sash(z, 3.6, 3, 4.6, { glass: 'curtains' }); e.sash(z, 3.6, 3, 4.6, { glass: 'curtains' }); } n.sash(-1339, 3.8, 3, 4, {});
}

/** The museum: a long hall of tan metal with a maroon entry set into its corner. */
function museum(h) {
  const M = rgb(0x7a2c31), s = h.side('s', 791.9, -3405, -3337), w = h.side('w', -3404.9, 697, 792); s.skin(-3405, -3390, -.6, 12.4, S.ribbed, M, { off: .05 }); w.skin(777, 792, -.6, 12.4, S.ribbed, M, { off: .05 }); s.door(-3397, .3, { color: BRONZE, trim: BRONZE, glass: 'full', twin: true, high: 7.2 }); w.glaze(784, 3, 5, 5, { frame: BRONZE, cols: 2 });
  s.sign(-3355, 8.6, 26, 2, 'EUREKA PIONEER MUSEUM', { ink: '#3a2a1e', off: .14 }); w.door(746, .3, { color: VINYL, glass: 'none' }); w.glaze(752, 4, 3.4, 2.6, { frame: VINYL, cols: 2 }); w.skin(741, 757, -.6, 11, S.ribbed, shade(GOLD, .62), { off: .04 }); for (const v of [716, 770]) h.bar([-3405.3, 0, v], [-3405.3, 12.6, v], .35, DARK); const back = h.wall('w', 2); back.door(575, .3, { color: VINYL, glass: 'none' });
}
/** The little chapel on the museum’s grounds. */
function littleChapel(h) {
  const s = h.wall('s'), w = h.wall('w'), e = h.wall('e'), m = h.m, T = rgb(0x4e5256), x = -3503, z = 672, y = h.g + 13; for (const v of [-3507, -3499]) { s.arch(v, 2.4, 2.4, 5, { trim: T, glass: 'blinds', cols: 1 }); } s.arch(-3503, .6, 3.2, 7, { trim: T, cols: 1 }); s.door(-3503, .5, { color: VINYL, trim: VINYL, glass: 'half', high: 5.6, wide: 2.6 }); for (const v of [659, 668]) { w.arch(v, 2.6, 2, 4.6, { trim: T, cols: 1 }); e.arch(v, 2.6, 2, 4.6, { trim: T, cols: 1 }); }
  h.box(x - 1.9, z - 1.9, x + 1.9, z + 1.9, 11, 17, WHITE, { layer: S.lap }); m.cylinder(x, z, y + 4, y + 11.4, 2, .1, 4, S.seam, [.72, .74, .74]); m.beam([x, y + 11, z], [x, y + 14, z], .12, S.paint, IRON); m.beam([x - 1.2, y + 13, z], [x + 1.2, y + 13, z], .12, S.paint, IRON); h.chimney(-3503, 657, 12, 17, 1.6);
}
function schoolhouse(h) { const s = h.wall('s'), w = h.wall('w'), e = h.wall('e'); s.sash(-3485.6, 3.2, 2.6, 4.4, { glass: 'curtains' }); s.door(-3479.4, .6, { glass: 'half' }); for (const v of [658, 664, 670]) { w.sash(v, 3.2, 2.4, 4.4, { glass: 'curtains' }); e.sash(v, 3.2, 2.4, 4.4, { glass: 'curtains' }); } h.chimney(-3481, 660, 13, 19, 1.8); }
function earthHouse(h) { const s = h.wall('s'), w = h.wall('w'); s.sash(-3431, 2.8, 2.4, 3.2); s.sash(-3419.6, 2.8, 2.4, 3.2); s.door(-3425.4, .4, { glass: 'half', high: 6.2 }); w.door(670, .4, { glass: 'none', high: 6 }); for (const v of [652, 661]) w.sash(v, 2.8, 2.2, 3); h.chimney(-3425.4, 662, 10, 14.6, 1.6, rgb(0xa0604c)); }

/** The school: a classroom wing striped with concrete panels, and a barrel-roofed gymnasium in a low ring of rooms. */
function school(h) {
  const { builder, t } = h, P = rgb(0xd3d0c4), e = h.side('e', -398.8, 190.6, 390.6), F = BRONZE, stripe = (v, wide = 9) => { e.block(v - wide / 2, v + wide / 2, 1.6, 22.4, .12, P, { layer: S.concrete }); for (const y of [2.8, 14.2]) e.glaze(v, y, wide - .8, 5.6, { frame: F, cols: 2, rows: 2, glass: 'blinds', bar: .22, edge: .1, off: .18 }); e.skin(v - wide / 2 + .4, v + wide / 2 - .4, 10.6, 11.6, S.paint, rgb(0xc2c4c0), { off: .16 }); };
  for (const v of [203, 222, 241, 260, 312, 331, 350, 369, 383]) stripe(v, v > 380 ? 7 : 9); e.block(278, 296, 10.2, 22.6, 1.4, P, { layer: S.concrete }); const out = h.side('e', -397.4, 270, 300); for (const v of [283, 291]) out.glaze(v, 14.4, 2.2, 6, { frame: F, glass: 'blinds' }); out.sign(287, 11.4, 13, 1.2, 'EUREKA ELEMENTARY', { ink: '#3a3a3a', off: .06 }); e.glaze(287, .2, 17, 9.8, { frame: F, cols: 5, rows: 2, bar: .3 }); h.side('e', -398.5, 270, 300).door(287, .2, { twin: true, color: F, trim: F, glass: 'full', high: 7.4 }); e.block(190.6, 390.6, 22.8, 23.9, .5, rgb(0x4b4a48));
  const ring_ = h.side('e', -396.8, 50.8, 168.5), north = h.side('n', 50.7, -546, -397); ring_.g = north.g = t.parts[3].mean; ring_.block(50.8, 168.5, 9.4, 10.6, .5, rgb(0x55534f)); north.block(-546, -396.9, 9.4, 10.6, .5, rgb(0x55534f)); ring_.glaze(62, 3.2, 6, 3.6, { frame: PALE, cols: 2, glass: 'blinds' }); ring_.door(74, .3, { color: rgb(0x7a7f80), trim: F, glass: 'none' }); for (const v of [83, 90]) ring_.glaze(v, 3, 2.4, 4, { frame: F }); for (const v of [104, 141]) ring_.glaze(v, .3, 12, 7.8, { frame: F, cols: 4, rows: 2 }); ring_.glaze(122, 3.4, 16, 3.8, { frame: F, cols: 5 }); ring_.block(98, 147, 8.4, 9.2, 5, PALE);
  for (const [v, k] of [[-412, 3.4], [-450, 3.4], [-482, 3.4]]) north.glaze(v, 2.8, k, 4.6, { frame: F, rows: 2 }); for (const v of [-430, -466]) north.door(v, .3, { color: rgb(0x55585a), trim: F, glass: 'none' }); const gym = h.wall('e', 2); for (const v of [110, 134]) gym.glaze(v, 19, 3.4, 3.4, { frame: rgb(0x9a9c98), cols: 2 }); gym.skin(112, 131, 16, 24, S.brick, rgb(0xa87a5c), { off: .06 });
  // The side of the gym facing the church has two panels of glass block
  // alternating with small lights in painted surrounds.
  const west = h.side('w', -545.5, 51, 100);
  west.g = t.parts[6].mean;
  for (const z of [58, 69, 80, 91]) {
    if (z === 58 || z === 80) {
      west.skin(z - 2.7, z + 2.7, 3.2, 8, S.paint, rgb(0x996653));
      west.glaze(z, 4.1, 2.9, 2.1, { frame: SILVER });
    } else {
      west.glaze(z, 3.2, 5.2, 4.9, { cols: 7, rows: 7, frame: SILVER, bar: .07 });
      west.block(z - .45, z + .45, 5.1, 6.5, .26, BRONZE);
    }
    west.block(z - 2.8, z + 2.8, 2.9, 3.15, .36, P);
  }
  west.block(51, 100, 11.7, 12.55, .4, BRONZE);
  t.metal = F; for (const w of t.out) { const [x, z] = w.plan(w.len / 2); if (w.len < 14 || x > -405 || w.part === t.parts[6] && w.n[0] < -.8 || w.n[1] < -.8 && z < 60 || w.part === t.parts[2]) continue; builder.bands(t, w); }
}

const brick = (color, more) => ({ wall: 'brick', color, ...more });
/** `hand` dresses the walls and roof as in looks.js. `dress` gives single walls or parts another material, and `skip` leaves out parts that are drawn here instead. */
export const SEEN = {
  ...VISIT,
  'main-310': { hand: { wall: 'stucco', color: STUCCO, trim: SALMON, parapet: false, roofs: ['ribbed', [.72, .75, .76]], dress: { 1: ['ribbed', TAN], 2: ['ribbed', TAN], 3: ['ribbed', TAN], s0: ['ribbed', WHITE], w0: ['ribbed', TAN], n0: ['ribbed', TAN], s1: ['ribbed', WHITE] } }, draw: store, view: { x: -49, z: -69, dist: 103, pitch: .18, yaw: .56, stand: [-8, -19, .74, .16] } },
  'g-804': { hand: { wall: 'stucco', color: rgb(0xefece3), face: 'brick', faceColor: rgb(0x795348) }, draw: clinic },
  'g-808': { hand: { wall: 'lap', color: WHITE, over: .22, skip: [1] }, draw: falseFront, view: { x: -127, z: -52, dist: 76, pitch: .16, yaw: -.23 } }, 'main-306': { hand: { wall: 'lap', color: WHITE, skip: [3] }, draw: cottage }, 'house-214w-94n': { hand: { wall: 'stucco', color: WHITE, trim: VINYL, skip: [3] }, draw: hipped },
  'g-720': { hand: { wall: 'ribbed', color: rgb(0xcdbf9d), trim: rgb(0x6d463f), parapet: false, over: 0, roofs: ['membrane', [.62, .62, .6]], dress: { 1: ['ribbed', rgb(0xbcb29b)] } }, draw: senior },
  'g-718': { hand: brick(rgb(0xcf8a66)), draw: copper }, 'main-313': { hand: brick(rgb(0xb9705c)), draw: lowBrick }, 'main-314-315': { hand: { wall: 'block', color: WHITE }, draw: whiteShop }, 'main-316': { hand: { wall: 'wide', color: WHITE }, draw: straub },
  'second-302-304': { hand: { wall: 'stucco', color: YELLOW, parapet: false, roofs: ['seam', [.70, .75, .77]] }, draw: obenauer }, 'g-709': { hand: { wall: 'ribbed', color: rgb(0xb9bbb3), parapet: false, over: 0 }, draw: postOffice },
  '8th-702': { hand: { wall: 'lap', color: rgb(0xd2c7b6), trim: rgb(0x55735c), roof: 'asphalt', over: 1.5 }, draw: chapel }, 'g-805': { hand: brick(rgb(0xb98a72), { skip: [2] }), draw: theater }, 'g-807': { hand: brick(rgb(0xdcc595), { dress: { 1: ['block', WHITE], 2: ['wide', WHITE] } }), draw: lanes },
  'garage-95w-241n': { hand: { wall: 'block', color: WHITE }, draw: blockGarage }, 'f-801': { hand: { wall: 'ribbed', color: rgb(0xb4cbe0), trim: VINYL }, draw: blueShop },
  'main-401-b': { hand: { wall: 'wide', color: rgb(0xeeeee9), trim: rgb(0xd7d9d5), fascia: rgb(0x484946), base: rgb(0x604d44), flatRoof: rgb(0x484744) }, draw: cornerHouse }, 'g-909': { hand: brick(rgb(0x9e705d), { trim: VINYL, over: .6, base: rgb(0x80594c), footing: 'brick', skip: [11] }), draw: zion, view: { x: -661, z: 91, dist: 244, pitch: .32, yaw: 2.88, stand: [-664.8, -26, Math.PI, .26] } },
  'fourth-110': { hand: { wall: 'lap', color: LEMON, skip: [2] }, draw: gambrel, view: { x: -784, z: .1, dist: 73, pitch: .13, yaw: 1.1, stand: [-737, 17, 1.19, .16] } }, 'house-802w-75n': { hand: { wall: 'lap', color: GREEN, roof: 'seam', skip: [1] }, draw: bungalow },
  'third-103': { hand: { wall: 'lap', color: rgb(0xb0c39d), trim: rgb(0xefe6d2), roofTone: rgb(0x777776) }, draw: square, view: { x: -307, z: -726, dist: 83, pitch: .17, yaw: 2.5, stand: [-307, -773, Math.PI, .14] } }, 'first-ave-307': { hand: { wall: 'lap', color: [.93, .92, .89] }, draw: blueTrim }, 'house-1339w-83s': { hand: { wall: 'wide', color: WHITE, base: rgb(0x7f8fd0) }, draw: lakeside },
  'j-1708': { hand: { wall: 'ribbed', color: GOLD, trim: DARK, roofs: ['seam', [.86, .88, .88]] }, draw: museum }, 'j-1708-c': { hand: { wall: 'lap', color: WHITE }, draw: littleChapel }, 'j-1708-d': { hand: { wall: 'lap', color: WHITE }, draw: schoolhouse }, 'j-1708-b': { hand: { wall: 'stucco', color: rgb(0xb19a7a) }, draw: earthHouse },
  '9th-706': { hand: brick(rgb(0xc6946f), { base: rgb(0xc6946f), footing: 'brick' }), draw: school },
};
export function dressed(builder, t) { const front = new Front(builder, t); SEEN[t.b.id].draw(front); for (const draw of front.openings) draw(); }
