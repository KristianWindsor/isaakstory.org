// Buildings that need their own treatment: the Mewing & Isaak store (from the early store photograph), grain
// elevators, the depot, City Hall, the brick school and college, lumber sheds and a house being framed.
import { LAYER as L, rgb, shade, clamp, lerp, area, centroid, bounds, gridAngle, rectangles, clockwise, Frame, Wall, walls, inside } from './kit.js';
import { agency, bank, eurekaBank, hotel, rollerMill, straub } from './businesses.js';
import { church } from './churches.js';
import { brickSchool, frameSchool } from './schools.js';
import { college } from './college.js';
import { hardwareInterior } from './interior.js';
import { marketBuilding } from './market.js';
import { gable, gableLight, hip, leanTo, sash, door, barnDoor, spaced, post, chimney, cornice, bell } from './carpentry.js';

const CREAM = rgb(0xe9e4d3), IRON = rgb(0xdedbcb), RAW = [1, 0.97, 0.92];

const jubileeForms = {
  hotel, bank, eurekaBank, straub, agency, bowman, fireHall, mill: rollerMill, brickSchool, frameSchool,
  zion: church, catholic: church, congregational: church, baptist: church, reformed: church,
};

/** Whether a building has a form of its own in some year, drawn to fit its place on the map. */
export const dressed = (looks, b) => !!(looks[b.id]?.jubilee || looks[b.id]?.marketFront || looks[b.id]?.onPosts || b.tower || ['depot', 'bandstand', 'construction'].includes(b.kind) || ['main-310', 'market-130-131', 'g2-school-1'].includes(b.id));

/** Returns true when the building was drawn here. */
export function landmark(t, b, rnd) {
  const detail = t.looks[b.id]?.jubilee;
  if (detail?.years.includes(t.year)) {
    jubileeForms[detail.form](t, b, rnd, detail.form);
    return true;
  }
  const front = t.looks[b.id]?.marketFront?.[t.year];
  if (front) { marketBuilding(t, b, rnd, front); return true; }
  if (b.id === 'main-310') { store(t, b, rnd); return true; }
  if (t.looks[b.id]?.onPosts?.includes(t.year)) { raisedGranary(t, b, rnd); return true; }
  if (b.tower) { elevator(t, b, rnd); return true; }
  if (b.kind === 'depot') { depot(t, b, rnd); return true; }
  if (b.id === 'market-130-131') { cityHall(t, b, rnd); return true; }
  if (b.id === 'g2-school-1') { college(t, b); return true; }
  if (b.kind === 'bandstand') { bandstand(t, b); return true; }
  if (b.kind === 'construction' && /erected/.test(b.use)) { framing(t, b); return true; }
  if (b.kind === 'lumber' && /shed/i.test(b.use)) { lumberShed(t, b, rnd); return true; }
  return false;
}

// The probable granary on posts in the wheat market photograph. Its
// long south side and east gable face the open ground by the railway.
function raisedGranary(t, b, rnd) {
  const m = t.m, p = b.parts[0], rect = bounds(p.poly), f = new Frame();
  const look = t.look(b, p, rnd), { foot, floor } = t.level(p.poly, 3.6), top = floor + 12;
  const trim = rgb(0x957655);
  Object.assign(look, { wall: L.weathered, trim, edge: trim, soffit: trim, wallColor: [.72, .67, .58] });
  const [, east, south] = t.shell(f.rect(rect), floor, floor, top, look);
  gable(m, f, rect, top, 'u', .69, look);
  m.prism(f.rect(rect), floor - .36, floor, L.plank, trim, { bottom: true });
  for (const w of walls(f.rect(rect))) {
    const n = Math.round(w.len / 8);
    for (let i = 0; i < n; i++) {
      const a = .28 + i * (w.len - .56) / n, b = a + (w.len - .56) / n;
      m.beam(w.at(a, foot, -.3), w.at(a, floor, -.3), .57, L.paint, trim);
      for (const [start, end] of [[a,b], [b,a]]) {
        m.beam(w.at(start, foot + .8, -.2), w.at(end, floor - .35, -.2), .24, L.paint, trim);
      }
    }
  }
  for (const s of [12, 38]) sash(m, south, s, floor + 4, 2, 4.4, { trim, bars: 3, glass: 'dark' });
  for (const w of [south, east]) barnDoor(m, w, w.len / 2, floor, 5, 8, { color: rgb(0x453e34), trim });
}

/**
 * The Mewing & Isaak store. Window, stair, shopfront and pediment positions were measured on the early
 * photograph against the plan on the surveys (24½ x 71½ ft). The walk is 0.25 ft below the floor `y`. The 28 ft
 * printed on the surveys is taken from the street.
 */
function store(t, b, rnd) {
  const m = t.m, year = t.year, parts = b.parts, main = parts.find((p) => (p.storeys || 1) >= 2) || parts[0], [x0, z0, x1, z1] = bounds(main.poly);
  const lv = t.level([[x0, z0], [x1, z1], [x0, z1], [x1, z0]], 0.8), y = lv.floor, top = y + 25, wide = x1 - x0, deep = z1 - z0;
  const rect = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [north, east, south, west] = walls(rect);
  const metal = [0.98, 0.965, 0.9], trim = rgb(0xece6d4), dark = rgb(0x5b4836), W = L.pressed, P = L.paint;
  const goods = (w, a, c, y0, y1, off, uv = [0.5, 0, 1, 0.5], tone = 1) => w.quad(m, a, c, y0, y1, off, L.window, [tone, tone, tone], 1, [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]].map(([p, q]) => [p * 8, q * 8]));
  const shopTop = y + 12.3, band = y + 15.35, eave = y + 22.35;
  for (const w of [north, west, east, south]) w.quad(m, 0, w.len, lv.foot, y - 0.1, 0.02, L.stone, [0.75, 0.73, 0.7], [0.5, 0.5, 0.8, 0.8]);
  for (const w of [north, west, east]) w.quad(m, 0, w.len, y - 0.1, eave, 0, W, metal, [0.8, 0.8, 1, 1]);
  south.quad(m, 0, wide, shopTop, eave, 0, W, metal);
  // pressed-metal entablature between the floors, frieze and main cornice, on the two street sides
  for (const w of [south, east]) {
    w.block(m, 0, w.len, shopTop, shopTop + 0.75, 0.12, P, shade(trim, 0.95)); w.block(m, 0, w.len, shopTop + 0.75, shopTop + 1.25, 0.42, P, trim); w.block(m, 0, w.len, shopTop + 1.25, band - 0.55, 0.12, P, shade(trim, 0.95)); w.block(m, -0.1, w.len + 0.1, band - 0.55, band, 0.6, P, trim);
    for (let s = 1.2; s < w.len; s += 4.7) w.block(m, s - 0.5, s + 0.5, shopTop + 1.4, band - 0.65, 0.24, P, shade(trim, 0.9));
    w.block(m, 0, w.len, eave - 0.45, eave - 0.1, 0.24, P, trim);
  }
  for (const w of [south, east, north, west]) {
    w.quad(m, 0, w.len, eave - 0.1, top - 0.9, 0.05, P, shade(trim, 0.97));
    if (w === west || w === north) { w.block(m, 0, w.len, top - 1, top, 0.35, P, trim); continue; }
    const n = Math.round(w.len / 1.5); for (let i = 0; i < n; i++) { const s = ((i + 0.5) * w.len) / n; w.block(m, s - 0.42, s + 0.42, eave + 1.05, eave + 1.65, 0.2, P, shade(trim, 0.88)); }
    w.block(m, -0.8, w.len + 0.8, top - 0.95, top - 0.45, 1.15, P, shade(trim, 0.95)); w.block(m, -1.1, w.len + 1.1, top - 0.45, top, 1.5, P, trim);
  }
  // The roof symbol changes between surveys. For the open circle we choose tin over slate.
  const covering = main.roof === 'composition' ? L.composition : L.tin;
  m.face([[x0, top - 3.4, z0], [x0, top - 0.6, z1], [x1, top - 0.6, z1], [x1, top - 3.4, z0]], [[0, 0], [0, deep], [wide, deep], [wide, 0]], covering, [0.92, 0.92, 0.9]);
  for (const [xx, s] of [[x0 + 0.4, 1], [x1 - 0.4, -1]]) { const q = s > 0 ? [[xx, top - 3.5, z1], [xx, top - 3.5, z0], [xx, top, z0], [xx, top, z1]] : [[xx, top - 3.5, z0], [xx, top - 3.5, z1], [xx, top, z1], [xx, top, z0]]; m.face(q, [[0, 0], [deep, 0], [deep, 3], [0, 3]], L.tin, [0.8, 0.8, 0.78]); }
  // corner pilasters, consoles and ball finials
  const corner = (w, s, balls) => { w.block(m, s - 0.42, s + 0.42, y, top - 1, 0.2, P, trim, 0, { under: false }); for (let i = 0; i < 4; i++) w.block(m, s - 0.42, s + 0.42, eave - 0.6 + i * 0.75, eave + 0.2 + i * 0.75, 0.35 + i * 0.34, P, shade(trim, 0.94 + (i % 2) * 0.05)); if (balls) { const [a, , c] = w.at(s, 0, 1); m.beam([a, top, c], [a, top + 0.65, c], 0.85, P, trim); m.cylinder(a, c, top + 0.65, top + 0.95, 0.16, 0.16, 6, P, trim); m.cylinder(a, c, top + 0.95, top + 1.25, 0.18, 0.34, 8, P, trim, { cap: false }); m.cylinder(a, c, top + 1.25, top + 1.65, 0.34, 0.1, 8, P, trim); } };
  corner(south, 0.5, true); corner(south, wide - 0.5, true); corner(east, 0.5, true); corner(east, deep - 0.5, true);
  // The later corner photograph shows the finials without the name panel.
  const finish = t.looks[b.id];
  if (!finish.plainCornice.includes(year)) {
    // name block over the middle of the front
    const c0 = wide / 2 - 3.85, c1 = wide / 2 + 3.85, pb = -0.4, cap = top + 2.45, apex = top + 4.6;
    south.block(m, c0, c1, top, cap, 0.9, P, trim, pb); south.block(m, c0 - 0.85, c1 + 0.85, cap, cap + 0.35, 1.35, P, trim, pb - 0.1);
    { const a = south.at(c0 - 0.85, cap + 0.35, pb + 1.2), c = south.at(c1 + 0.85, cap + 0.35, pb + 1.2), p = south.at(wide / 2, apex, pb + 1.2), A = south.at(c0 - 0.85, cap + 0.35, pb), C = south.at(c1 + 0.85, cap + 0.35, pb), Q = south.at(wide / 2, apex, pb);
      m.face([a, c, p], [[0, 0], [8, 0], [4, 2]], P, trim); m.face([C, A, Q], [[0, 0], [8, 0], [4, 2]], P, trim); m.face([a, p, Q, A], [[0, 0], [4, 0], [4, 1], [0, 1]], P, shade(trim, 0.9)); m.face([p, c, C, Q], [[0, 0], [4, 0], [4, 1], [0, 1]], P, shade(trim, 0.9));
      m.beam([a[0], a[1], a[2]], p, 0.3, P, shade(trim, 0.95), 0.34); m.beam(c, p, 0.3, P, shade(trim, 0.95), 0.34);
      // fluted quarter-rounds each side of the name
      for (const [c, a0] of [[c1 + 0.05, 0], [c0 - 0.05, Math.PI / 2]]) for (let i = 0; i < 7; i++) { const q = (k, r) => { const a = a0 + (k / 7) * (Math.PI / 2); return south.at(c + Math.cos(a) * r, top + Math.sin(a) * r, 0.42); }, tri = [south.at(c, top, 0.42), q(i, 1.75), q(i + 1, 1.75)], uv = [[0, 0], [1, 0], [1, 1]]; m.face(tri, uv, P, shade(trim, i % 2 ? 0.98 : 0.78)); m.face(tri.slice().reverse(), uv, P, shade(trim, 0.8)); } }
    if (t.signs) {
      t.signs.board(m, south, c0 + 0.4, c1 - 0.4, top + 0.55, top + 2, pb + 0.95, 'MEWING & ISAAK', null, 'metal');
      t.signs.board(m, south, wide / 2 - 1.25, wide / 2 + 1.25, cap + 0.45, cap + 1.25, pb + 1.24, t.looks[b.id].inscription, null, 'metal');
    }
  }
  if (finish.roofPoles.includes(year)) {
    // Positions and heights follow the later corner photograph, assuming masts 2 ft in from the walls.
    // The connections are estimates. No call sign is visible.
    const front = [x0 + 20.6, y + 63.5, z1 - 2], rear = [x1 - 2, y + 37, z1 - 49], side = [x0 + 10.7, y + 37.3, z1 - 2];
    for (const [x, h, z] of [front, rear, side]) {
      m.cylinder(x, z, top - 3, h, .14, .075, 6, P, dark);
    }
    const cable = rgb(0x45392f);
    m.beam(front, rear, .052, P, cable);
    m.beam(front, side, .042, P, cable);
    m.beam([side[0], top + 2.4, side[2]], [side[0] + 3, top + .1, side[2]], .21, P, dark);
  }
  // shopfront: 5½ ft window, 9 ft splayed entrance, 5½ ft window (distances from the west corner)
  const sill = y + 2.5, head = y + 8.8, inset = 2.6;
  const light = (w, a, c, off) => { const frame = (s0, s1, p, q, d = 0.08) => w.block(m, s0, s1, p, q, d, P, dark, off, { under: false }); goods(w, a, c, sill, head, off); goods(w, a, c, head + 0.35, shopTop, off, [0.05, 0.05, 0.45, 0.2], 1.35); frame(a, c, head, head + 0.35); frame(a, c, sill - 0.12, sill + 0.12); for (const s of [a, (a + c) / 2, c]) frame(s - 0.08, s + 0.08, sill, shopTop); for (const s of [head + 0.55, shopTop - 0.3]) w.quad(m, a, c, s, s + 0.16, off + 0.05, P, rgb(0x8d5a34)); w.block(m, a, c, y, sill, 0.05, P, shade(trim, 0.82), off, { under: false }); w.quad(m, a + 0.3, c - 0.3, y + 0.5, sill - 0.45, off + 0.08, P, shade(trim, 0.72)); };
  light(south, 1.5, 7.2, -0.15); light(south, 17.5, 23.1, -0.15);
  for (const s of [0.6, 7.7, 17, wide - 0.6]) { south.block(m, s - 0.42, s + 0.42, y, shopTop, 0.18, P, trim, 0, { under: false }); south.block(m, s - 0.55, s + 0.55, shopTop - 1.1, shopTop - 0.1, 0.3, P, shade(trim, 0.92)); }
  { const a = 8.2, c = 16.6, a1 = a + 1.6, c1b = c - 1.6, D = (s, h, o) => south.at(s, h, -o);
    m.face([D(a, y, 0), D(c, y, 0), D(c1b, y, inset), D(a1, y, inset)], [[0, 0], [8, 0], [7, 4], [1, 4]], L.plank, [0.9, 0.87, 0.82], 0.75);
    m.face([D(a1, shopTop, inset), D(c1b, shopTop, inset), D(c, shopTop, 0), D(a, shopTop, 0)], [[0, 0], [8, 0], [7, 4], [1, 4]], P, shade(trim, 0.75), 0.6);
    for (const [s0, o0, s1, o1] of [[a, 0, a1, inset], [c1b, inset, c, 0]]) { const v = new Wall([D(s1, 0, o1)[0], D(s1, 0, o1)[2]], [D(s0, 0, o0)[0], D(s0, 0, o0)[2]]); light(v, 0.1, v.len - 0.1, 0); }
    const v = new Wall([D(c1b, 0, inset)[0], D(c1b, 0, inset)[2]], [D(a1, 0, inset)[0], D(a1, 0, inset)[2]]); v.quad(m, 0, v.len, y, shopTop, 0, P, shade(trim, 0.7), 0.7); door(m, v, v.len / 2, y, 3.5, 11.6, { trim: shade(trim, 0.86), color: rgb(0x6d4a30), transom: 3.2 }); }
  // rolled-out canvas awning, as in the photograph
  { const n = 1, a = 0.7, c = wide - 0.7, out = 1.7, P4 = [south.at(a, shopTop - 0.55, out), south.at(c, shopTop - 0.55, out), south.at(c, shopTop + 0.35, 0.45), south.at(a, shopTop + 0.35, 0.45)], uv = [[0, 0], [wide, 0], [wide, 2], [0, 2]]; m.face(P4, uv, L.stucco, CREAM); m.face(P4.slice().reverse(), uv, L.stucco, shade(CREAM, 0.7), 0.6); m.beam(P4[0], P4[1], 0.16, P, shade(CREAM, 0.8)); }
  // upper windows: two pairs on Main, a row of narrow ones on Second
  const glass = ['curtains', 'shade', 'dark'];
  for (const s of [7.8, 17]) { for (const d of [-1.24, 1.24]) sash(m, south, s + d, y + 15.55, 2.24, 6.2, { trim, bars: 1, glass: rnd.pick(glass), plain: true }); for (const d of [-2.5, 2.5]) south.block(m, s + d - 0.16, s + d + 0.16, y + 15.45, y + 21.85, 0.14, P, trim); south.block(m, s - 0.12, s + 0.12, y + 15.55, y + 21.75, 0.12, P, trim); south.block(m, s - 2.7, s + 2.7, y + 21.75, y + 22.05, 0.26, P, trim); south.block(m, s - 2.7, s + 2.7, y + 15.3, y + 15.55, 0.3, P, trim); }
  const F = (s) => s; // the east wall reads left to right from the front corner back
  const win = (s, wd = 2.1) => sash(m, east, F(s), y + 15.55, wd, 6.2, { trim, bars: 1, glass: rnd.pick(glass) });
  for (const s of [7.1, 14.2, 21.5, 28.8, 43.7, 50.4, 64.8]) win(s);
  door(m, east, 36, y + 13.25, 2.4, 8.5, { trim, color: dark, transom: 1.5 }); door(m, east, 57.5, y + 13.25, 2.4, 8.5, { trim, color: dark, transom: 1.5 });
  sash(m, east, 50.3, y + 2.9, 2.3, 6.6, { trim, bars: 1, glass: 'dark' }); door(m, east, 65.2, y, 3.9, 10, { trim, color: dark, transom: 2.4 });
  goods(east, 1.25, 4.1, sill, head, 0.04); goods(east, 1.25, 4.1, head + 0.35, shopTop, 0.04, [0.05, 0.05, 0.45, 0.2], 1.35); for (const s of [0.65, 5]) { east.block(m, s - 0.42, s + 0.42, y, shopTop, 0.18, P, trim, 0, { under: false }); east.block(m, s - 0.55, s + 0.55, shopTop - 1.1, shopTop - 0.1, 0.3, P, shade(trim, 0.92)); } east.block(m, 1.1, 4.3, y, sill, 0.08, P, shade(trim, 0.84)); east.block(m, 1.1, 4.3, head, head + 0.35, 0.12, P, dark);
  for (const s of [8, 17.5, 27, 36.5, 46, 55.5, 64]) sash(m, west, deep - s, y + 15.55, 2.2, 6.2, { trim, bars: 1, glass: rnd.pick(glass) });
  if (!parts.some((p) => p !== main && bounds(p.poly)[2] > x0 - 3 && bounds(p.poly)[0] < x0 - 8)) for (const s of [30, 52]) sash(m, west, deep - s, y + 3.4, 2.4, 5.4, { trim, bars: 1, glass: 'dark' });
  sash(m, north, wide * 0.25, y + 15.55, 2.2, 6, { trim, bars: 1 }); sash(m, north, wide * 0.75, y + 15.55, 2.2, 6, { trim, bars: 1 }); door(m, north, wide * 0.72, y, 3.2, 7, { trim, color: dark, light: false });
  // the outside stair Henry Straub built, and its long landing
  { const g = t.ground(x1 + 2, z1 - 12), o1 = 4.2, rail = shade(trim, 0.97), y2 = y + 13.25, s0 = year < 1910 ? 15.6 : 12.7, s1 = 33.4, s2 = 68.7, n = 20, tread = rgb(0xb9b0a0);
    for (let i = 0; i < n; i++) { const a = lerp(s0, s1, i / n), h = lerp(g, y2, (i + 1) / n); east.block(m, a, a + (s1 - s0) / n + 0.12, h - 0.16, h, o1 - 0.1, L.plank, tread, 0.05); }
    for (const o of [0.12, o1]) m.beam(east.at(s0 - 0.4, g + 0.1, o), east.at(s1, y2 - 0.35, o), 0.18, P, rail, 1);
    east.block(m, s1, s2, y2 - 0.75, y2, o1, P, rail, 0.05); east.quad(m, s1, s2, y2 + 0.001, y2 + 0.002, 0, P, rail);
    m.face([east.at(s1, y2 + 0.02, o1), east.at(s2, y2 + 0.02, o1), east.at(s2, y2 + 0.02, 0.05), east.at(s1, y2 + 0.02, 0.05)], [[0, 0], [38, 0], [38, 4], [0, 4]], L.plank, tread);
    const balusters = (p, q, k) => { m.beam([p[0], p[1] + 3, p[2]], [q[0], q[1] + 3, q[2]], 0.2, P, rail, 0.16); m.beam([p[0], p[1] + 0.35, p[2]], [q[0], q[1] + 0.35, q[2]], 0.1, P, rail, 0.1); for (let i = 0; i <= k; i++) { const u = i / k, c = [lerp(p[0], q[0], u), lerp(p[1], q[1], u), lerp(p[2], q[2], u)], main_ = i % 12 === 0 || i === k; m.beam(c, [c[0], c[1] + (main_ ? 3.4 : 3), c[2]], main_ ? 0.34 : 0.09, P, rail); } };
    balusters(east.at(s0 - 0.2, g + 0.5, o1), east.at(s1, y2, o1), 30); balusters(east.at(s1, y2, o1), east.at(s2, y2, o1), 56); balusters(east.at(s2, y2, o1), east.at(s2, y2, 0.1), 5);
    for (const s of [s1 + 0.6, s1 + 14, s1 + 27, s2 - 0.4]) { m.beam(east.at(s, y2 - 0.7, o1 - 0.2), east.at(s, y2 - 4.4, 0.1), 0.24, P, rail); }
    if (t.signs && year < 1910) t.signs.board(m, east, s1 + 0.4, s1 + 11, y2 + 1, y2 + 2.6, o1 + 0.34, 'ROCK ISLAND PLOWS', null, 'plow'); }
  chimney(m, x0 + 4, z0 + 17, top - 3, top + 2.4, 1.8); t.smoke.push({ x: x0 + 4, y: top + 2.6, z: z0 + 17, size: 1, id: t.index });
  if (t.looks[b.id].hardwareInterior.includes(year)) hardwareInterior(m, x0, x1, z0, z1, y);
  { // Where the people in the photographs stand
    const g = t.ground(x1 + 2, z1 - 12), foot = year < 1910 ? 15.6 : 12.7, top = 33.4, steps = 20;
    t.levels = { floor: y, stairs: (z) => { const s = clamp((z1 - z - foot) / (top - foot), 0, .9999); return lerp(g, y + 13.25, (Math.floor(s * steps) + 1) / steps); } };
  }
  // later additions and the shed at the back keep the general rules
  const look = { ...t.look(b, main, rnd), wall: W, wallColor: metal, trim, masonry: false, door: dark, roof: covering, roofColor: [0.9, 0.9, 0.88], flat: true }, info = { b, look, face: [0, 1], main, lv: { ...lv }, rnd, top: y + 14 };
  b._main = main; b._face = [0, 1];
  for (const p of parts) {
    if (p === main) continue;
    const q = bounds(p.poly);
    if (p.porch) { canopy(t, q, y, trim, year > 1915); continue; }
    if (q[3] > z1 - 6 && q[2] - q[0] > 14) { // the one-storey western half, drawn from 1913
      const shopInfo = { ...info, b: { ...b, kind: 'store', use: '' }, main: { ...p, storeys: 1, height: 12.4 }, look: { ...look, plainSides: true } }; t.shop(shopInfo, { ...p, storeys: 1, height: 12.4 });
    } else t.wing(info, p);
  }
}

/** Sweeping metal canopy on posts. The duck-hunt photograph shows its curved end panel with the store's name. */
function canopy(t, [x0, z0, x1, z1], y, trim, named) {
  const m = t.m, P = L.paint, deep = z1 - z0, low = y + 8.3, n = 8, top = (u) => low + 1 + 4.5 * Math.pow(1 - u, 1.35), panel = rgb(0x6d736b), curve = [];
  for (let i = 0; i <= n; i++) curve.push([z0 + (deep * i) / n, top(i / n)]);
  for (let i = 0; i < n; i++) {
    const [za, ya] = curve[i], [zb, yb] = curve[i + 1], q = [[x0 - 0.3, yb, zb], [x1 + 0.3, yb, zb], [x1 + 0.3, ya, za], [x0 - 0.3, ya, za]], uv = [[0, i + 1], [x1 - x0, i + 1], [x1 - x0, i], [0, i]];
    m.face(q, uv, L.tin, [0.9, 0.9, 0.88]); m.face(q.map(([a, b, c]) => [a, b - 0.12, c]).reverse(), uv, L.batten, rgb(0xb9b5a8), 0.6);
  }
  for (const [x, west] of [[x0, true], [x1, false]]) { const c = curve.map(([z, h]) => [x, h - 0.06, z]), pts = west ? [[x, low, z0], [x, low, z1], ...c.slice().reverse()] : [[x, low, z0], ...c, [x, low, z1]]; m.face(pts, pts.map((q) => [q[2], q[1]]), P, panel); m.face([pts[0], ...pts.slice(1).reverse()], pts.map((q) => [q[2], q[1]]), P, shade(panel, 0.7), 0.6); }
  m.prism([[x0 - 0.15, z1 - 0.35], [x1 + 0.15, z1 - 0.35], [x1 + 0.15, z1 + 0.1], [x0 - 0.15, z1 + 0.1]], low - 0.45, low + 1, P, trim, { bottom: true });
  const posts = named ? 5 : Math.max(2, Math.round((x1 - x0) / 9)); for (let i = 0; i <= posts; i++) { const x = lerp(x0 + 0.3, x1 - 0.3, i / posts); m.prism([[x - 0.2, z1 - 0.5], [x + 0.2, z1 - 0.5], [x + 0.2, z1 - 0.1], [x - 0.2, z1 - 0.1]], y - 1, low, P, rgb(0x4e4a42), { top: false }); }
  if (!named || !t.signs) return;
  const end = new Wall([x0, z1], [x0, z0]); t.signs.board(m, end, 0.25, 2.8, low + 2, low + 3.05, 0.08, "ISAAK'S", null, 'awning'); t.signs.board(m, end, 0.25, deep * 0.76, low + 0.2, low + 1.75, 0.08, '5 & 10¢ STORE', null, 'awning');
}

/** Grain elevator: tall crib or frame body, cupola with the leg and spouts, attached sheds.
 *  `measured` in data/looks.json gives heights from a photograph, in feet above the ground at the middle of the body.
 *  Its `plan` is one outline for a body and sheds under a single roof, `cupola` the middle of the cupola,
 *  and `turned` a cupola whose ridge runs across its longer side. */
function elevator(t, b, rnd) {
  const own = t.looks[b.id]?.measured, seen = own?.years.includes(t.year) ? own : null;
  const m = t.m, main = seen?.plan ? { ...b.parts[0], poly: seen.plan } : b.parts[0], iron = main.wall === 'iron', low = b.eaves < 24;
  const paint = iron ? null : rnd.pick([[L.weathered, shade(RAW, 1.2)], [L.weathered, shade(RAW, 1.05)], [L.clapboard, rgb(0x8d4434)], [L.clapboard, rgb(0x97503d)], [L.clapboard, rgb(0xd9d0ba)]]);
  const look = t.look(b, main, rnd); if (paint && !t.looks[b.id]?.paint) { [look.wall, look.wallColor] = paint; look.trim = look.wall === L.weathered ? shade(look.wallColor, 0.84) : rgb(0xe4ddcb); }
  const f = new Frame(gridAngle(main.poly), ...main.poly[0]), r = bounds(f.poly(main.poly)), wu = r[2] - r[0], wv = r[3] - r[1], along = wu > wv ? 'u' : 'v', span = Math.min(wu, wv), lv = t.level(main.poly, 1.6), grade = t.ground(...centroid(main.poly)), usual = seen?.pitch ?? (low ? 0.5 : 0.62);
  if (seen) lv.floor = lv.foot + 1.2; // the siding runs down to the ground
  const eave = seen ? grade + seen.eaves : lv.floor + b.eaves - (low ? 0 : 1);
  const rectPoly = f.rect(r), list = t.shell(rectPoly, lv.foot, lv.floor, eave, look), style = { ...look, edge: look.trim, soffit: shade(look.wallColor, 0.7), barge: false };
  const c = b.tower, [px, pz] = centroid(c.poly), [qx, qz] = seen?.cupola ?? [px, pz], cr = bounds(f.poly(c.poly.map(([x, z]) => [x + qx - px, z + qz - pz]))), cu = cr[2] - cr[0], cv = cr[3] - cr[1], crown = cu > cv === !seen?.turned ? 'u' : 'v';
  const axis = t.looks[b.id]?.ridgeWithCupola?.includes(t.year) ? crown : along;
  const slope = seen?.ridge ? (seen.ridge - seen.eaves) * 2 / (axis === 'u' ? wv : wu) : usual;
  const hipped = b.roof_shape === 'hip', ridge = hipped ? hip(m, f, r, eave, 0.55, style, { over: 1 }) : gable(m, f, r, eave, axis, slope, style, { over: 0.9 });
  const half = (seen?.turned ? Math.max(cu, cv) : Math.min(cu, cv)) / 2, rise = half * 0.6, cTop = Math.max((seen ? grade + seen.top : lv.floor + c.top) - rise, ridge + 1.5);
  // the cupola rises through the roof
  const cp = walls(f.rect(cr)), from = eave - 1.5;
  for (const w of cp) {
    w.quad(m, 0, w.len, from, cTop, 0, look.wall, look.wallColor); for (const [a, q] of [[-0.05, 0.36], [w.len - 0.36, w.len + 0.05]]) w.block(m, a, q, from, cTop, 0.08, L.paint, look.trim, 0, { under: false });
    if (t.looks[b.id]?.blankEastGable && w.n[0] > .9) continue;
    const single = t.looks[b.id]?.singleSouthWindow && w.n[1] > .9;
    const wy = Math.max(cTop - (single ? 8.2 : 5.2), ridge + .6);
    if (w.len > 4.5 && cTop - wy > 3) {
      const centers = single ? [.45] : w.len > 14 ? [.25, .75] : [.5];
      for (const s of centers) sash(m, w, s * w.len, wy, 2.2, Math.min(single ? 2.4 : 3.4, cTop - wy - .8), { trim: look.trim, bars: 2, glass: 'dark' });
    }
  }
  if (c.roof === 'hip') hip(m, f, cr, cTop, 0.6, style, { over: 0.7 }); else gable(m, f, cr, cTop, crown, 0.6, style, { over: 0.7 });
  // The name in the 1937 view is painted on the south wall of the crib.
  const lettering = t.looks[b.id]?.lettering;
  if (lettering?.years.includes(t.year)) {
    const south = list.find(w => w.n[1] > .9);
    t.signs?.board(m, south, 1.2, south.len - 1.2, eave - 6, eave - 3, .12, lettering.text, null, 'grain');
  }
  // track side: loading spout and a row of small doors; gable windows
  const [tx, tz] = [0.9629, -0.2698], [cx, cz] = centroid(main.poly), d = 0.9629 * (cx - 663) - 0.2698 * cz, sgn = d < 0 ? 1 : -1;
  for (const w of list) {
    const trackSide = (w.n[0] * tx + w.n[1] * tz) * sgn > 0.9;
    if (trackSide) { const s = w.len * 0.5, y0 = lv.floor + Math.min((seen?.eaves ?? b.eaves) * 0.62, 24), p = w.at(s, y0, 0.2), q = w.at(s, Math.min(y0 - 1, Math.max(lv.floor + 13, y0 - 8)), 5.5); m.beam(p, q, 0.75, L.tin, [0.75, 0.74, 0.7]); w.block(m, s - 0.9, s + 0.9, y0 - 0.9, y0 + 0.9, 0.3, L.paint, look.trim); if (t.open(w, w.len * 0.24)) barnDoor(m, w, w.len * 0.24, lv.floor + 2.4, 4.4, 6.4, { color: shade(look.wallColor, 0.9), trim: look.trim, sliding: true, layer: look.wall === L.corrugated ? L.batten : look.wall }); }
    else if (Math.abs(w.n[0] * tx + w.n[1] * tz) < 0.3 && b.eaves > 14 && t.open(w, w.len / 2, 6)) sash(m, w, w.len / 2, eave - 1.5, 2.2, Math.min(3.2, ridge - eave - 2.6 + 2), { trim: look.trim, bars: 2, glass: 'dark' });
  }
  t.ridge = null;
  const info = { b: { ...b, kind: 'elevator', form: 'elevator' }, look, face: [-0.963 * sgn, 0.27 * sgn], main, lv: { foot: lv.foot, floor: lv.floor - 1.1 }, rnd, top: eave };
  for (const p of b.parts.slice(1)) if (!seen?.plan) {
    if (p.porch) t.canopy(info.b, p, rnd, look);
    else if (t.looks[b.id]?.evenEaves?.includes(t.year)) { // one roof line with the main body
      t.shell(p.poly, lv.foot, lv.floor, eave, look);
      gable(m, f, bounds(f.poly(p.poly)), eave, along, slope, style, { over: 0.9 });
    } else t.wing({ ...info, main: { ...main, height: seen?.eaves ?? b.eaves } }, p); }
}

/** Combination depot with living rooms over the office, wide bracketed eaves toward the track. */
function depot(t, b, rnd) {
  const m = t.m, ochre = rgb(0xcaa564), trim = rgb(0x6d2f22), base = { wall: L.clapboard, wallColor: ochre, trim, door: trim, roof: L.shingle, roofColor: rgb(0x7f6a5a), masonry: false, edge: trim, soffit: shade(ochre, 0.9), barge: true, flat: false };
  const tall = b.parts.find((p) => p.storeys >= 2), low = b.parts.filter((p) => !p.porch && p !== tall && Math.abs(area(p.poly)) > 300)[0], lv = t.level(tall.poly.concat(low ? low.poly : []), 1.4), face = [0.9629, -0.2698];
  const body = (p, h, over, pitch) => {
    const f = new Frame(gridAngle(p.poly), ...p.poly[0]), q = rectangles(f.poly(p.poly))[0], list = t.shell(f.rect(q), lv.foot, lv.floor, lv.floor + h, base);
    for (const w of list) w.block(m, 0, w.len, lv.floor + 3.1, lv.floor + 3.4, 0.12, L.paint, trim, 0, { under: false });
    for (const w of list) { w.quad(m, 0.4, w.len - 0.4, lv.floor, lv.floor + 3.1, 0.03, L.batten, shade(ochre, 0.82)); }
    const along = q[2] - q[0] > q[3] - q[1] ? 'u' : 'v', y = gable(m, f, q, lv.floor + h, along, pitch, base, { over, rake: over * 0.5 });
    if (over > 2) for (const w of list) { if (Math.abs(w.n[0] * face[0] + w.n[1] * face[1]) < 0.7) continue; for (const s of spaced(w.len, 8, 1)) { m.beam(w.at(s, lv.floor + h - 3.6, 0.1), w.at(s, lv.floor + h - 1.7, over - 0.5), 0.3, L.paint, trim); m.beam(w.at(s, lv.floor + h - 3.8, 0.12), w.at(s, lv.floor + h - 0.6, 0.12), 0.3, L.paint, trim); } }
    return { list, y, f, q, along };
  };
  const A = body(tall, 19.5, 2.8, 0.4), B = low && body(low, 12, 3.4, 0.42);
  for (const w of A.list) {
    const track = w.n[0] * face[0] + w.n[1] * face[1];
    // The station view on p. 257 has light hoods standing out from the siding.
    if (w.n[0] * .2698 + w.n[1] * .9629 > .9) {
      for (const s of [w.len * .31, w.len * .72]) {
        for (const y of [3, 12]) {
          sash(m, w, s, lv.floor + y, 2.8, 5, { trim, bars: 1, glass: 'curtains' });
          w.block(m, s - 1.95, s + 1.95, lv.floor + y + 5, lv.floor + y + 5.5, .55, L.paint, CREAM);
        }
      }
      continue;
    }
    for (const s of spaced(w.len, 8, 5)) { if (t.open(w, s)) sash(m, w, s, lv.floor + 12, 2.6, 4.8, { trim, bars: 2, glass: 'curtains' }); }
    if (track > 0.8) { // telegrapher's bay
      const c = w.len / 2, y0 = lv.floor, out = 2.6, bay = clockwise([w.plan(c - 4.5), w.plan(c - 3, out), w.plan(c + 3, out), w.plan(c + 4.5)]);
      m.prism(bay, y0, y0 + 10.2, L.clapboard, ochre, { top: false }); m.prism(clockwise([w.plan(c - 5.1), w.plan(c - 3.3, out + 0.6), w.plan(c + 3.3, out + 0.6), w.plan(c + 5.1)]), y0 + 10.2, y0 + 10.7, L.paint, trim);
      for (const v of walls(bay)) if (v.n[0] * face[0] + v.n[1] * face[1] > 0.3) for (const s of v.len > 4 ? [v.len * 0.28, v.len * 0.72] : [v.len / 2]) sash(m, v, s, y0 + 3.4, v.len > 4 ? 2.2 : 1.5, 5, { trim, bars: 2, glass: 'dark', plain: v.len < 4 });
      for (const s of [c - 9, c + 9]) if (s > 2 && s < w.len - 2) door(m, w, s, y0, 3, 7, { trim, color: trim, transom: 1.2 });
    } else for (const s of spaced(w.len, 9, 6)) if (t.open(w, s)) sash(m, w, s, lv.floor + 3.5, 2.6, 5, { trim, bars: 2, glass: 'dark' });
  }
  if (B) for (const w of B.list) { const track = Math.abs(w.n[0] * face[0] + w.n[1] * face[1]); if (track > 0.8) for (const s of [w.len * 0.3, w.len * 0.74]) barnDoor(m, w, s, lv.floor, 7, 8, { color: shade(ochre, 0.72), trim, sliding: true }); }
  if (t.signs) { const w = A.list.find((q) => Math.abs(q.n[0] * face[0] + q.n[1] * face[1]) < 0.4 && t.open(q, q.len / 2, 5)); if (w) t.signs.board(m, w, w.len / 2 - 5, w.len / 2 + 5, lv.floor + 9, lv.floor + 10.8, 0.16, 'EUREKA', null, 'dark'); }
  const [cx, cz] = centroid(tall.poly); chimney(m, cx, cz, A.y - 3, A.y + 3, 1.9, [1, 0.95, 0.9], A.f.angle); t.smoke.push({ x: cx, y: A.y + 3.2, z: cz, size: 1.1, id: t.index });
  const info = { b, look: base, face, main: tall, lv, rnd, top: lv.floor + 19.5 };
  for (const p of b.parts) if (p !== tall && p !== low && !p.porch && Math.abs(area(p.poly)) < 300) t.wing(info, p);
  t.ridge = null;
}

/** Bowman's yard office from the southeast. The window high in the gable and
 *  the outside door beside it distinguish the south end from the street front. */
function bowman(t, b, rnd) {
  const m = t.m, f = new Frame(), [main, wing] = b.parts, plan = bounds(main.poly);
  const [x0, z0, x1, z1] = plan, x = (x0 + x1) / 2, lv = t.level(main.poly, .75);
  const grade = t.ground(x, z1), up = h => grade + h, trim = rgb(0xf1e9d6);
  const look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: rgb(0xe1d6ba),
    trim, edge: trim, soffit: shade(trim, .8), roofColor: rgb(0x968775) };
  const list = t.shell(main.poly, lv.foot, lv.floor, up(9.3), look);
  const wall = (a, c) => list.find(w => w.n[0] * a + w.n[1] * c > .9);
  const south = wall(0, 1), east = wall(1, 0), north = wall(0, -1);
  const window = (w, s, y, wide, high) => sash(m, w, s, up(y), wide, high, { trim, bars: 2, glass: 'dark' });
  const entry = (w, s) => {
    door(m, w, s, lv.floor, 2.8, 7.1, { trim, color: rgb(0x543829) });
    t.steps(w, s, lv);
  };
  gable(m, f, plan, up(9.3), 'v', .93, look, { over: .55, rake: .6 });
  window(south, south.len / 2, 3.4, 2.1, 4.7);
  window(south, south.len / 2, 10.6, 1.8, 2.8);
  window(south, south.len - 4.1, 4, 1, 1.8);
  entry(east, 2.8);
  window(east, 13.2, 3, 1.8, 4.3);
  entry(north, 4);
  window(north, north.len - 5, 2.6, 4, 5.1);
  chimney(m, x + 1, z0 + 11, up(15), up(21), 1.5);
  const side = bounds(wing.poly), slope = .14, low = up(7.9);
  const room = t.shell(wing.poly, lv.foot, lv.floor, low, look, { skip: w => w.n[0] < 0 });
  leanTo(m, f, side, low + slope * (side[2] - x1), 'u-', slope, look);
  for (const w of room) {
    if (w.n[1] > 0) window(w, w.len / 2, 1.8, 2.1, 5.5);
    if (w.n[0] > 0) window(w, w.len / 2, 2.1, 4.6, 4.9);
  }
}

/** The hose house beside City Hall, seen up close from the north. */
function fireHall(t, b, rnd) {
  const m = t.m, f = new Frame(), main = b.parts[0], r = bounds(main.poly), lv = t.level(main.poly, .85);
  const trim = rgb(0xefe7d3), look = { ...t.look(b, main, rnd), wall: L.clapboard, wallColor: rgb(0xded2b8),
    trim, edge: trim, soffit: shade(trim, .7), roofColor: rgb(0x867967) };
  const top = t.ground(r[0], r[1]) + (t.year === 1913 ? 18.5 : main.height ?? main.height_from[1]);
  const list = t.shell(main.poly, lv.foot, lv.floor, top, look);
  hip(m, f, r, top, .54, look, { over: 1.35 });
  chimney(m, r[0] + 11, r[1] + 7, top + 1, top + 7.8, 1.5);
  for (const w of list) {
    w.block(m, 0, w.len, top - .6, top, .6, L.paint, trim);
    const west = w.n[0] < -.9;
    for (const s of west ? spaced(w.len, 7, 4) : [w.len / 2 - 4, w.len / 2 + 4]) {
      if (t.open(w, s)) sash(m, w, s, top - 8, 2.9, 5.9, { trim, bars: 1, glass: 'dark' });
    }
    if (west) {
      barnDoor(m, w, w.len * .32, lv.floor - .45, 10, 9, { color: rgb(0x864638), trim });
      door(m, w, w.len * .76, lv.floor, 3.2, 7.4, { trim, color: look.door, transom: 1.2 });
      t.steps(w, w.len * .76, lv);
    }
  }
  for (const p of b.parts.slice(1)) t.wing({ b, main, look, lv, top, face: t.facing(b), rnd }, p);
}

/** City Hall and Opera House. The hip roof is a probable match in the 1892 wheat market view. */
function cityHall(t, b, rnd) {
  const m = t.m, solid = b.parts.filter((p) => !p.porch), u = solid.map((p) => bounds(p.poly)).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]), f = new Frame(0), h = solid[0].height || (solid[0].height_from && solid[0].height_from[1]) || 28;
  const look = { ...t.look(b, solid[0], rnd), wall: L.clapboard, wallColor: rgb(0xe8e2d0), trim: rgb(0xf2eee2), roof: L.shingle, roofColor: rgb(0x8d7f70), masonry: false, door: rgb(0x5a3d2b) }, poly = f.rect(u), lv = t.level(poly, 1.2), top = lv.floor + h, list = t.shell(poly, lv.foot, lv.floor, top, look), style = { ...look, edge: look.trim, soffit: shade(look.trim, 0.9) };
  hip(m, f, u, top, 0.5, style, { over: 2, deck: 0 });
  const later = t.looks[b.id].belfry.includes(t.year);
  const mz = (u[1] + u[3]) / 2, dz = later ? 11 : 5.5, g = [u[0] + (later ? 1 : 5), mz - dz, u[0] + 19, mz + dz]; gable(m, f, g, top + 1.8, 'u', 0.7, { ...style, barge: true }, { over: 0.8, ends: [true, false] });
  if (later) {
    // The small gable behind the engine house faces the photographer.
    // Its round opening and the slender pole show above the nearer roof.
    const center = (u[0] + u[2]) / 2;
    gable(m, f, [center - 13, u[1], center + 13, u[1] + 20], top, 'v', .69, style, { over: .9, ends: [true, false] });
    const north = list.find(w => w.n[1] < -.9);
    gableLight(m, north, north.len / 2, top + 5.5, 1.48, 1.48, look.trim, look.door);
    m.cylinder(center - 3.3, u[1] + 5, top + 4, top + 29, .15, .09, 7, L.paint, look.trim);
  }
  // The belfry: on the roof in the lumber-yard photograph of the 1890s, and in Market Street looking south, between 1907 and 1922,
  // with pinnacles at the corners and a tall spike. Only the later picture shows the bell in the open stage.
  // From the south-facing postcard, the stage sits over the west gable.
  const x = u[0] + 4.85, stage = top + 9.5, cap = top + 15.2;
  m.prism(f.rect([x - 3.4, mz - 3.4, x + 3.4, mz + 3.4]), top + 1, stage, L.clapboard, look.wallColor);
  m.prism(f.rect([x - 3.75, mz - 3.75, x + 3.75, mz + 3.75]), stage - .4, stage, L.paint, look.trim);
  for (const a of [-3, 3]) for (const c of [-3, 3]) post(m, x + a, mz + c, stage, cap, look.trim, .33);
  hip(m, f, [x - 3.7, mz - 3.7, x + 3.7, mz + 3.7], cap, 1.3, style, { over: .7 });
  for (const a of [-3.4, 3.4]) for (const c of [-3.4, 3.4]) post(m, x + a, mz + c, cap, cap + 3.2, look.trim, .32);
  m.cylinder(x, mz, cap + 4.4, top + 30.5, .17, .07, 6, L.paint, look.trim);
  if (later) bell(m, x, mz, cap - 2.65, 1.32, cap - .12);
  // Three stacks in the yard print. The pair at the east is nearest the photographer.
  for (const [cx, cz] of [[u[0] + 10, u[3] - 10], [u[2] - 6, u[3] - 8], [u[2] - 6, u[1] + 9]]) {
    chimney(m, cx, cz, top + 1, top + 11, 1.9);
  }
  for (const w of list) {
    const street = w.n[0] < -0.8 || w.n[1] > 0.8, west = w.n[0] < -0.8;
    for (const s of spaced(w.len, 7.4, 4.6)) {
      if (!t.open(w, s)) continue;
      if (!later || !west) sash(m, w, s, lv.floor + 15.8, 2.9, 7.6, { trim: look.trim, bars: 2, glass: 'shade', hood: true });
      if (west && Math.abs(s - w.len / 2) < 3.8) continue;
      sash(m, w, s, lv.floor + 2.8, street ? 3.4 : 2.8, 7, { trim: look.trim, bars: 2, glass: street ? 'goods' : 'dark', hood: true });
    }
    if (later && west) {
      for (const s of [-23, -14.4, -11.6, -1.4, 1.4, 11.6, 14.4, 23]) {
        sash(m, w, w.len / 2 + s, lv.floor + 15.8, 2.35, 7.6, { trim: look.trim, bars: 1, glass: 'shade' });
      }
      const center = w.len / 2;
      w.quad(m, center - 10.8, center + 10.8, top - .35, top + 1.8, 0, L.clapboard, look.wallColor);
      const oculus = w.at(center, top + 4.7, -.96);
      const ring = Array.from({ length: 16 }, (_, i) => [oculus[0], oculus[1] + Math.sin(i * Math.PI / 8) * 1.35, oculus[2] + Math.cos(i * Math.PI / 8) * 1.35]);
      m.face(ring, ring.map(() => [0, 0]), L.paint, look.door);
    }
    if (west) { door(m, w, w.len / 2, lv.floor, 6, 8.4, { trim: look.trim, color: look.door, double: true, transom: 2 }); t.steps(w, w.len / 2, lv); }
    w.block(m, 0, w.len, lv.floor + 13, lv.floor + 13.6, 0.3, L.paint, look.trim);
  }
  if (t.signs && !later) { const w = list.find((q) => q.n[0] < -0.8); t.signs.board(m, w, w.len / 2 - 8, w.len / 2 + 8, lv.floor + 11.2, lv.floor + 12.9, 0.2, t.year >= 1898 && t.year < 1920 ? 'OPERA HOUSE' : t.year < 1898 ? 'CITY HALL' : 'TOWN HALL', rnd, 'white'); }
  t.smoke.push({ x: u[2] - 6, y: top + 11.2, z: u[3] - 8, size: 1.1, id: t.index });
}

function bandstand(t, b) {
  const m = t.m, p = b.parts[0], [cx, cz] = centroid(p.poly), q = bounds(p.poly), r = (q[2] - q[0] + q[3] - q[1]) / 4, g = t.ground(cx, cz), two = t.year >= 1913, white = rgb(0xeeeadd), green = rgb(0x55705a), deck = g + (two ? 11 : 3), top = deck + 9.5, at = (i, k = 1) => { const a = ((i + 0.5) / 8) * Math.PI * 2; return [cx + Math.cos(a) * r * k, cz + Math.sin(a) * r * k]; };
  const ring = Array.from({ length: 8 }, (_, i) => at(i));
  if (!two) m.prism(ring, g - 0.5, deck, L.batten, shade(white, 0.85), { topLayer: L.plank, topColor: [0.9, 0.88, 0.84] }); else m.prism(ring, deck - 0.8, deck, L.paint, white, { topLayer: L.plank, topColor: [0.9, 0.88, 0.84], bottom: true });
  for (let i = 0; i < 8; i++) { const [x, z] = at(i, 0.95), [x1, z1] = at(i + 1, 0.95); post(m, x, z, two ? g - 0.5 : deck, top, white, 0.2, two); if (i !== 2 || two) { for (const h of [0.5, 3]) m.beam([x, deck + h, z], [x1, deck + h, z1], 0.16, L.paint, white); for (let k = 1; k < 7; k++) { const u = k / 7; m.beam([lerp(x, x1, u), deck + 0.5, lerp(z, z1, u)], [lerp(x, x1, u), deck + 3, lerp(z, z1, u)], 0.08, L.paint, white); } } m.beam([x, top - 0.3, z], [x1, top - 0.3, z1], 0.25, L.paint, green, 0.5); }
  for (let i = 0; i < 8; i++) { const [x, z] = at(i, 1.18), [x1, z1] = at(i + 1, 1.18), l = Math.hypot(x1 - x, z1 - z); m.face([[x1, top - 0.2, z1], [x, top - 0.2, z], [cx, top + r * 0.75, cz]], [[0, 0], [l, 0], [l / 2, r * 1.4]], L.shingle, rgb(0x7a6b5c)); m.face([[x, top - 0.2, z], [x1, top - 0.2, z1], [cx, top + r * 0.6, cz]], [[0, 0], [l, 0], [l / 2, r * 1.3]], L.paint, shade(white, 0.7), 0.6); }
  m.beam([cx, top + r * 0.7, cz], [cx, top + r * 0.75 + (two ? 8 : 5), cz], 0.2, L.paint, white);
}

/** "Building being erected", 1893: a balloon frame with studs, joists and rafters. */
function framing(t, b) {
  const m = t.m, poly = b.parts[0].poly, f = new Frame(gridAngle(poly), ...poly[0]), r = bounds(f.poly(poly)), lv = t.level(poly, 1), pine = rgb(0xd9b679), h = (b.parts[0].storeys || 1) >= 2 ? 19 : 11, W = (a, y0, c, y1, w = 0.34) => { const p = f.from(...a), q = f.from(...c); m.beam([p[0], y0, p[1]], [q[0], y1, q[1]], w, L.paint, pine, 0.18); };
  m.prism(poly, lv.foot, lv.floor, L.stone, [0.9, 0.88, 0.84], { topLayer: L.plank, topColor: [1.15, 1.0, 0.8].map((v) => Math.min(1, v)) });
  for (const w of walls(f.rect(r))) { const n = Math.round(w.len / 1.8); for (let i = 0; i <= n; i++) { const s = (w.len * i) / n; m.beam(w.at(s, lv.floor, -0.2), w.at(s, lv.floor + h, -0.2), 0.17, L.paint, pine, 0.34); } for (const y of [0.1, h, ...(h > 15 ? [h / 2] : [])]) m.beam(w.at(0, lv.floor + y, -0.2), w.at(w.len, lv.floor + y, -0.2), 0.34, L.paint, pine, 0.2); m.beam(w.at(0.3, lv.floor + 0.3, -0.05), w.at(Math.min(8, w.len), lv.floor + h - 0.4, -0.05), 0.12, L.paint, pine, 0.5); }
  const along = r[2] - r[0] > r[3] - r[1], n = Math.round((along ? r[2] - r[0] : r[3] - r[1]) / 2), mid = along ? (r[1] + r[3]) / 2 : (r[0] + r[2]) / 2, half = along ? (r[3] - r[1]) / 2 : (r[2] - r[0]) / 2, top = lv.floor + h + half * 0.6;
  for (let i = 0; i <= n * 0.6; i++) { const s = (along ? r[0] : r[1]) + ((along ? r[2] - r[0] : r[3] - r[1]) * i) / n; for (const e of [-1, 1]) { const a = along ? [s, mid + e * (half + 0.8)] : [mid + e * (half + 0.8), s], c = along ? [s, mid] : [mid, s]; W(a, lv.floor + h - 0.5, c, top, 0.17); } }
  { const a = along ? [r[0], mid] : [mid, r[1]], c = along ? [lerp(r[0], r[2], 0.62), mid] : [mid, lerp(r[1], r[3], 0.62)]; W(a, top, c, top, 0.17); }
}

/** The three stretches along Main share a back wall but step in and out
 *  on the yard side. No one stretch spans the length of the shed. */
function bowmanSheds(t, p, rnd, look) {
  const m = t.m, f = new Frame(), { floor, foot } = t.level(p.poly, .25);
  const wood = rgb(0x84654c), top = floor + 15, loft = floor + 8.3;
  const style = { ...look, wall: L.batten, wallColor: wood, trim: wood, edge: wood, soffit: shade(wood, .55) };
  const north = bounds(p.poly)[1];
  const bays = t.shell(p.poly, foot, floor, top, style, { skip: w => w.n[1] > .9 });
  for (const w of bays.filter(w => w.n[1] > .9)) {
    const [x0, south] = w.plan(0), x1 = w.plan(w.len)[0], depth = south - north;
    // Keep one ridge direction across all three sections.
    gable(m, f, [x0, north, x1, south], top, 'u', .4, style, { over: 1.8, rake: .2 });
    m.prism(f.rect([x0, north, x1, south]), foot, floor, L.plank, RAW);
    m.prism(f.rect([x0, north, x1, south]), loft - .45, loft, L.plank, shade(RAW, .6), { bottom: true });
    w.quad(m, 0, w.len, floor, top, .08 - depth, L.batten, shade(wood, .47));
    for (const [s, dir] of [[0, 1], [w.len, -1]]) {
      const edge = w.plan(s, -.06), end = w.plan(s, .08 - depth);
      const inner = dir === 1 ? new Wall(end, edge) : new Wall(edge, end);
      inner.quad(m, 0, inner.len, floor, top, .03, L.batten, shade(wood, .6));
    }
    const n = Math.round(w.len / 11), width = w.len / n;
    for (let i = 0; i <= n; i++) {
      const s = clamp(i * width, .28, w.len - .28);
      post(m, ...w.plan(s, -.42), floor, top, wood, .3, true);
      for (const k of [-1, 1]) if (i + k >= 0 && i + k <= n) {
        m.beam(w.at(s, top - 2.6, -.42), w.at(s + k * 2.25, top - .35, -.42), .32, L.weathered, RAW);
      }
      if (i === n) continue;
      for (const [base, max] of [[floor, 6.8], [loft, 5.5]]) {
        const a = width * i + .65, end = a + width - 1.3, inset = rnd.range(.8, 3.2);
        const pile = [w.plan(a, -inset), w.plan(end, -inset), w.plan(end, 1 - depth), w.plan(a, 1 - depth)];
        m.prism(pile, base, base + rnd.range(2, max), L.stack, shade(RAW, rnd.range(.55, .88)), { topLayer: L.plank, ao0: .45 });
      }
    }
    w.block(m, 0, w.len, top - .65, top, .45, L.weathered, RAW, -.55);
  }
}

/** Long lumber shed, open toward its yard, with boards stacked in the bays. */
function lumberShed(t, b, rnd) {
  const m = t.m, face = t.facing(b);
  for (const p of b.parts) {
    if (p.porch) { t.canopy({ ...b, form: 'warehouse' }, p, rnd, t.look(b, p, rnd)); continue; }
    const look = t.look(b, p, rnd), f = new Frame(gridAngle(p.poly), ...p.poly[0]), rects = rectangles(f.poly(p.poly)), lv = t.level(p.poly, 0.4), h = p.height || ((p.storeys || 1) >= 2 ? 18 : 13), top = lv.floor + h, r = rects[0], u = r[2] - r[0], v = r[3] - r[1], along = u > v ? 'u' : 'v';
    if (!look.masonry && look.wall !== L.corrugated) { look.wall = L.batten; look.wallColor = rnd.pick([rgb(0x8a4a38), rgb(0x9a8a74), rgb(0xa89a84)]); look.trim = rgb(0xe2dac6); }
    if (t.looks[b.id]?.openYard === 's') {
      bowmanSheds(t, p, rnd, look);
      continue;
    }
    // open side: whichever long side has the clearer yard, never the street front
    const list = walls(p.poly), long = list.filter((w) => w.len > Math.max(u, v) * 0.7), score = (w) => { let s = 0; for (const k of [0.2, 0.5, 0.8]) for (const d of [3, 12, 24]) if (!t.site.at(...w.plan(w.len * k, d))) s++; return s - 6 * Math.max(0, w.n[0] * face[0] + w.n[1] * face[1]); }, openSide = long.length > 1 ? long.reduce((a, w) => (!a || score(w) > score(a) ? w : a), null) : null;
    t.shell(p.poly, lv.foot, lv.floor, top, look, { skip: (w) => openSide && w.p === openSide.p || openSide && Math.abs(w.p[0] - openSide.p[0]) + Math.abs(w.p[1] - openSide.p[1]) < 0.01 });
    const style = { ...look, edge: look.trim, soffit: [0.5, 0.45, 0.38] };
    for (const q of rects) gable(m, f, q, top, q[2] - q[0] > q[3] - q[1] ? 'u' : 'v', 0.42, style, { over: 1 });
    if (openSide) { const w = openSide, n = Math.max(2, Math.round(w.len / 11)); for (let i = 0; i <= n; i++) { const [x, z] = w.plan(clamp((w.len * i) / n, 0.35, w.len - 0.35), -0.35); post(m, x, z, lv.foot, top, look.trim, 0.3, true); } w.block(m, 0, w.len, top - 1.6, top, 0.05, look.wall, look.wallColor, -0.1); w.quad(m, 0, w.len, lv.foot, lv.floor, 0, L.stone, [0.8, 0.78, 0.74]);
      const inner = Math.min(10, Math.min(u, v) * 0.6); for (let i = 0; i < n; i++) { if (rnd() < 0.18) continue; const s0 = (w.len * i) / n + 0.9, s1 = (w.len * (i + 1)) / n - 0.9, H = rnd.range(3, h - 4); m.prism(clockwise([w.plan(s0, -1.2), w.plan(s1, -1.2), w.plan(s1, -inner), w.plan(s0, -inner)]), lv.floor, lv.floor + H, L.stack, [1, 0.97, 0.9], { ao0: 0.55, ao1: 0.8 }); }
      m.face([w.at(0, lv.floor + 0.02, 0), w.at(w.len, lv.floor + 0.02, 0), w.at(w.len, lv.floor + 0.02, -Math.min(u, v)), w.at(0, lv.floor + 0.02, -Math.min(u, v))], [[0, 0], [w.len, 0], [w.len, 20], [0, 20]], L.plank, [0.6, 0.55, 0.5], 0.5); }
  }
  t.ridge = null;
}
