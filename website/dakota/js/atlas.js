// Draws the county twice, as an atlas of 1880 and as it looks today, with a curtain between the two.
import { aerial } from './aerial.js';
import { inside, isNeighbor, onMosel, samePerson, surname, unpack } from './data.js';

const SERIF = '"Hoefler Text", Baskerville, "Palatino Linotype", Palatino, Georgia, serif';
const INK = '#35271a', RED = '#9b2c1a', BLUE = '#1d5c88', PAPER = '#f4ead1', WATER = '#8fb3b8';
export const TINTS = { isaak: '#e3a21a', russia: '#e58f74', german: '#7f9ad0', nordic: '#6fb8ab', british: '#a9c37e', american: '#c9a3c4', none: '#cdbb9a' };
const EDGES = { isaak: '#9a5b00', russia: '#b54a30', german: '#48619c', nordic: '#357a6c', british: '#5f8135', american: '#855a80', none: '#8a7654' };
// Behind a name that crosses the line between two tracts
const HALOS = { isaak: '#ecc774cc', russia: '#e9b69bcc', german: '#b7bcbecc', nordic: '#afc9afcc', british: '#c7d09dcc', american: '#dac0b9cc', none: '#dfd0b2cc' };

// World positions are pixels at zoom 12, counted from a corner near the county
const BASE = 256 * 2 ** 12;
const mercator = (lon, lat) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];
const CORNER = mercator(-98.2, 43.6);
export const world = ([lon, lat]) => { const [x, y] = mercator(lon, lat); return [(x - CORNER[0]) * BASE, (y - CORNER[1]) * BASE]; };
const earth = (x, y) => [(x / BASE + CORNER[0]) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (y / BASE + CORNER[1])))) * 180 / Math.PI];
const trace = (path, points, close) => { points.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](...world(p))); if (close) path.closePath(); return path; };

// An acre in world units around the middle of the county
const ACRE = 4046.86 / (40075016.7 * Math.cos(43.33 * Math.PI / 180) / BASE) ** 2;
// The smooth path between two views, by van Wijk and Nuij
function flight([ax, ay, aw], [bx, by, bw]) {
    const dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy, rho = Math.SQRT2;
    if (d2 < 1e-6) { const s = Math.log(bw / aw) / rho; return { length: Math.abs(s), at: t => [ax + t * dx, ay + t * dy, aw * Math.exp(rho * t * s)] }; }
    const d = Math.sqrt(d2), b0 = (bw * bw - aw * aw + 4 * d2) / (4 * aw * d), b1 = (bw * bw - aw * aw - 4 * d2) / (4 * bw * d);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), length = (r1 - r0) / rho;
    return { length, at(t) { const s = rho * t * length + r0, u = aw / (2 * d) * (Math.cosh(r0) * Math.tanh(s) - Math.sinh(r0)); return [ax + u * dx, ay + u * dy, aw * Math.cosh(r0) / Math.cosh(s)]; } };
}

export function atlas(canvas, { data, county, addresses, relief }, { onSelect, onMove, onHover, onPhotos }) {
    const SHIP = new Path2D('M-8 2.5H8L5.5 7H-5.5Z M.6 1.5V-8L7 1.5Z M-.8 1.5V-6L-6 1.5Z');
    const ctx = canvas.getContext('2d'), measure = document.createElement('canvas').getContext('2d');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let broken = false, small = null;
    const photos = aerial(() => { redraw(); if (photos.broken !== broken) onPhotos(broken = photos.broken); });
    let width = 0, height = 0, dirty = false, moving = null, lit = null, selected = null, showLater = false, below = 0;
    const cam = { x: 0, y: 0, k: 1 };
    const curtain = { at: 1, to: 1 };

    // Shapes
    const parcels = data.parcels.map(p => {
        const rings = p.grant.shape.map(unpack), path = new Path2D();
        rings.forEach(ring => trace(path, ring, true));
        const xs = rings.flat().map(q => world(q)), box = [Math.min(...xs.map(q => q[0])), Math.min(...xs.map(q => q[1])), Math.max(...xs.map(q => q[0])), Math.max(...xs.map(q => q[1]))];
        const [cx, cy, hw, hh] = p.grant.label.map(n => n / 1e5), [x0, y0] = world([cx - hw, cy + hh]), [x1, y1] = world([cx + hw, cy - hh]);
        return Object.assign(p, { rings, path, box, at: [(x0 + x1) / 2, (y0 + y1) / 2], room: [x1 - x0, y1 - y0], fits: new Map(), tint: p.h ? p.h.isaak ? 'isaak' : p.h.origin ?? 'none' : 'none' });
    });
    const order = { later: 0, reserve: 0, early: 1, shared: 2, also: 3, colony: 3, home: 4 };
    const stacked = [...parcels].sort((a, b) => order[a.kind] - order[b.kind]), named = stacked.filter(p => !['later', 'reserve'].includes(p.kind)).reverse();
    // Ground granted twice carries one name, the likeliest home's
    const taken = new Set();
    for (const p of named) { const spot = p.at.map(n => Math.round(n / 2)).join(); p.hidden = taken.has(spot); taken.add(spot); }
    // The land is drawn by township, so that a close view leaves the others out
    const blocks = {}, block = id => blocks[id] ??= { box: [1e9, 1e9, -1e9, -1e9], outline: new Path2D(), grid: new Path2D(), parcels: [] };
    const widen = (box, [a, b, d, e]) => { box[0] = Math.min(box[0], a); box[1] = Math.min(box[1], b); box[2] = Math.max(box[2], d); box[3] = Math.max(box[3], e); };
    for (const p of stacked) {
        const b = p.block = block(p.id.split('-', 2).join('-'));
        widen(b.box, p.box); b.parcels.push(p);
        if (p.kind !== 'reserve') b.outline.addPath(p.path);
    }
    const lines = new Path2D(), edge = new Path2D(), river = new Path2D(), creeks = new Path2D(), streets = new Path2D(), highways = new Path2D(), towns = new Path2D();
    const numbers = county.sections.map(([t, r, s, ...flat]) => { const ring = unpack(flat); const w = ring.map(world), b = block(`${t}-${r}`); trace(b.grid, ring, true); w.forEach(q => widen(b.box, [...q, ...q])); return { s, at: [Math.min(...w.map(q => q[0])), Math.min(...w.map(q => q[1]))] }; });
    const townships = county.townships.map(t => {
        const rings = t.shape.map(unpack), path = new Path2D();
        rings.forEach(ring => { trace(path, ring, true); trace(lines, ring, true); });
        const w = rings[0].map(world), xs = w.map(q => q[0]), ys = w.map(q => q[1]);
        return { ...t, path, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    });
    county.county.forEach(ring => trace(edge, unpack(ring), true));
    county.rivers.forEach(ring => trace(river, unpack(ring), true));
    county.streams.forEach(s => s.lines.forEach(line => trace(creeks, unpack(line))));
    county.roads.forEach(road => road.points.forEach(line => trace(road.main ? highways : streets, line)));
    county.towns.forEach(t => t.shape.forEach(ring => trace(towns, unpack(ring), true)));
    const brooks = county.streams.flatMap(s => s.lines.map(line => ({ name: s.name, points: unpack(line).map(world) })));
    const dots = addresses.map(a => ({ ...a, spot: world(a.at) }));
    const places = Object.entries(data.towns).map(([name, at]) => ({ name, spot: world(at) }));
    const newer = county.towns.map(t => ({ name: t.name, spot: world(unpack(t.at)[0]) }));
    // In 1880 the county's northern third was still counted as Armstrong County
    const corner = (t, score) => t.shape.flatMap(ring => unpack(ring).map(world)).reduce((a, b) => score(b) > score(a) ? b : a);
    const divide = townships.filter(t => t.t === 98).sort((a, b) => a.box[0] - b.box[0]).flatMap(t => [corner(t, q => -q[0] - q[1]), corner(t, q => q[0] - q[1])]);

    // Paper colored by the shaded ground
    const ground = document.createElement('canvas'), [west, south, east, top] = county.relief, [gx0, gy0] = world([west, top]), [gx1, gy1] = world([east, south]);
    ground.width = relief.naturalWidth; ground.height = relief.naturalHeight;
    const g = ground.getContext('2d');
    g.fillStyle = PAPER; g.fillRect(0, 0, ground.width, ground.height);
    g.globalCompositeOperation = 'multiply'; g.drawImage(relief, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    for (const [x, y] of [[1, 0], [0, 1]]) {
        const fade = g.createLinearGradient(0, 0, ground.width * x, ground.height * y);
        fade.addColorStop(0, 'transparent'); fade.addColorStop(.035, '#000'); fade.addColorStop(.965, '#000'); fade.addColorStop(1, 'transparent');
        g.fillStyle = fade; g.fillRect(0, 0, ground.width, ground.height);
    }

    const view = { get cam() { return cam; }, get zoom() { return 12 + Math.log2(cam.k); } };
    const screen = (c, [x, y]) => [(x - c.x) * c.k + c.w / 2, (y - c.y) * c.k + (c.h - (c.below ?? 0)) / 2];
    const unscreen = (c, px, py) => [(px - c.w / 2) / c.k + c.x, (py - (c.h - (c.below ?? 0)) / 2) / c.k + c.y];
    const visible = (c, [x0, y0, x1, y1]) => { const [a, b] = unscreen(c, 0, 0), [d, e] = unscreen(c, c.w, c.h); return x1 > a && x0 < d && y1 > b && y0 < e; };
    function inWorld(ctx, c, draw) {
        const [ox, oy] = screen(c, [0, 0]);
        ctx.save(); ctx.transform(c.k, 0, 0, c.k, ox, oy); draw(1 / c.k); ctx.restore();
    }
    const wide = (text, font) => { measure.font = font; return measure.measureText(text).width; };

    // The largest lettering that fits a tract: on one line, on two, or turned on its side
    function fit(p, k) {
        const step = Math.round(Math.log2(k) * 6), known = p.fits.get(step);
        if (known !== undefined) return known;
        const scale = 2 ** (step / 6), [w, h] = p.room.map(n => n * scale - 4), all = p.name.split(' '), parts = [];
        parts.push([p.name]);
        if (all.length > 1) parts.push([all.slice(0, -1).join(' '), all.at(-1)]);
        if (all.length > 2) parts.push([all[0], all.slice(1).join(' ')], all.length === 3 ? all : [all.slice(0, 2).join(' '), all.slice(2).join(' ')]);
        parts.push([p.short ??= surname(p.name.replace(/ and others$/, ''))]);
        let best = null;
        for (const rows of parts) for (const upright of [false, true]) {
            const marked = rows.length === 1 && !upright && p.kind === 'home' && (onMosel(p.h) || isNeighbor(p.h)) ? 26 : 0, [long, high] = upright ? [h, w] : [w - marked, h];
            const size = Math.min(17, long / Math.max(...rows.map(r => wide(r, `${p.h?.isaak ? 'bold ' : ''}10px ${SERIF}`))) * 10, high / (rows.length * 1.12));
            const worth = size * (rows.join(' ').length < p.name.length ? .7 : 1) * (upright ? .8 : 1);
            if (size >= 7.4 && (!best || worth > best.worth + .01)) best = { rows, upright, size, worth };
        }
        p.fits.set(step, best);
        return best;
    }
    // Adjoining land of one person carries the name once, across the widest part, as in an old atlas
    function nameLand() {
        const near = (p, q) => {
            const gap = [0, 1].map(i => Math.max(p.box[i], q.box[i]) - Math.min(p.box[i + 2], q.box[i + 2]));
            return gap[0] < 2 && gap[1] < -4 || gap[1] < 2 && gap[0] < -4;
        };
        const kin = p => p.kind === 'home' || p.kind === 'also' ? p.h.id : ['shared', 'early'].includes(p.kind) ? `${p.kind} ${p.name}` : p.id;
        const list = [], done = new Set();
        for (const p of named) if (!p.hidden && !done.has(p)) {
            const group = [p];
            for (const q of group) for (const r of named) if (!r.hidden && !done.has(r) && !group.includes(r) && kin(r) === kin(p) && samePerson(r.name, p.name) && near(q, r)) group.push(r);
            const best = group.length > 1 && across(p, group), pieces = best ? best.pieces : [p];
            pieces.forEach(q => done.add(q));
            list.push({ ...p, ...(best && { at: best.at, room: best.room }), fits: new Map(), pieces, box: pieces.slice(1).reduce((box, q) => { widen(box, q.box); return box; }, [...p.box]) });
        }
        return list;
    }
    // The part of several tracts that holds the largest lettering, if it reaches well into two or more
    function across(p, group) {
        const cuts = [0, 1].map(i => group.flatMap(q => q.rings.flat().map(spot => world(spot)[i])).sort((a, b) => a - b).filter((n, j, all) => !j || n - all[j - 1] > 3));
        const [xs, ys] = cuts, on = (x, y) => group.find(q => inside(q.rings, earth(x, y)));
        const cells = ys.slice(1).map((y1, j) => xs.slice(1).map((x1, i) => on((xs[i] + x1) / 2, (ys[j] + y1) / 2)));
        let best = null;
        for (let i = 0; i < xs.length - 1; i++) for (let m = i; m < xs.length - 1; m++) for (let j = 0; j < ys.length - 1; j++) for (let n = j; n < ys.length - 1; n++) {
            const under = new Map(), w = xs[m + 1] - xs[i], h = ys[n + 1] - ys[j];
            let whole = true;
            for (let y = j; whole && y <= n; y++) for (let x = i; x <= m; x++) {
                const q = cells[y][x];
                if (!q) { whole = false; break; }
                under.set(q, (under.get(q) ?? 0) + (xs[x + 1] - xs[x]) * (ys[y + 1] - ys[y]));
            }
            const pieces = group.filter(q => under.get(q) > q.grant.acres * ACRE * .24);
            // The name belongs on the likeliest home first of all
            const share = under.get(p) / (w * h);
            if (!whole || pieces.length < 2 || pieces[0] !== p || share < .4) continue;
            const spot = { at: [(xs[i] + xs[m + 1]) / 2, (ys[j] + ys[n + 1]) / 2], room: [w - 1.5, h - 1.5], pieces }, worth = (fit({ ...p, ...spot, fits: new Map() }, 3)?.worth ?? 0) * (.7 + .3 * Math.min(1, share * 2));
            if (worth && (!best || worth > best.worth + .3 || worth > best.worth - .3 && w * h > best.room[0] * best.room[1])) best = { ...spot, worth };
        }
        return best;
    }
    const labels = nameLand();

    function letter(ctx, text, x, y, { size = 12, color = INK, halo, style = '', align = 'center', spacing = 0 } = {}) {
        ctx.font = `${style} ${size}px ${SERIF}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.letterSpacing = `${spacing}px`;
        if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * .24); ctx.lineJoin = 'round'; ctx.strokeText(text, x, y); }
        ctx.fillStyle = color; ctx.fillText(text, x, y);
        ctx.letterSpacing = '0px';
    }
    // A name set along a creek, letter by letter
    function follow(ctx, c, { name, points }) {
        const p = points.map(q => screen(c, q)).filter((q, i, all) => !i || Math.hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1]) > 0);
        const run = [0]; for (let i = 1; i < p.length; i++) run.push(run[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
        ctx.font = `italic 12.5px ${SERIF}`;
        const widths = [...name].map(ch => ctx.measureText(ch).width + 1.6), length = widths.reduce((a, b) => a + b, 0);
        const at = d => { let i = run.findIndex(r => r >= d); i = Math.max(1, i); const f = (d - run[i - 1]) / (run[i] - run[i - 1]); return [p[i - 1][0] + f * (p[i][0] - p[i - 1][0]), p[i - 1][1] + f * (p[i][1] - p[i - 1][1])]; };
        for (let start = 60; start + length < run.at(-1); start += 620) {
            const a = at(start), b = at(start + length);
            if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) > c.w || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) > c.h || Math.hypot(b[0] - a[0], b[1] - a[1]) < length * .8) continue;
            const back = a[0] > b[0];
            let d = back ? start + length : start;
            ctx.fillStyle = '#2f6470'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
            [...name].forEach((ch, i) => {
                const mid = d + (back ? -1 : 1) * widths[i] / 2, q0 = at(Math.max(0, mid - 14)), q1 = at(Math.min(run.at(-1), mid + 14)), q = [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2];
                ctx.save(); ctx.translate(...q); ctx.rotate(Math.atan2(q1[1] - q0[1], q1[0] - q0[0]) + (back ? Math.PI : 0)); ctx.fillText(ch, 0, -4); ctx.restore();
                d += (back ? -1 : 1) * widths[i];
            });
        }
    }

    const bright = p => !lit || p.claims.some(c => lit.has(c.h)) || p.h && lit.has(p.h);
    const strong = { home: .92, colony: .68, also: .38, shared: .38, early: .34 }, strength = p => p.late ? .68 : strong[p.kind];
    let plainly = new Map(), dimmed = new Map();
    function paint(block) {
        const known = lit ? dimmed : plainly;
        if (!known.has(block)) known.set(block, mix(block));
        return known.get(block);
    }
    function mix(block) {
        const layers = {};
        for (const p of block.parcels) if (strong[p.kind]) {
            const key = `${p.tint}|${bright(p) || p.h?.isaak ? strength(p) : .1}`;
            (layers[key] ??= new Path2D()).addPath(p.path);
        }
        return layers;
    }

    // The atlas page. It pauses between its parts, so that a moving map can spread them over several frames.
    function* layThen(ctx, c, { small = false } = {}) {
        const z = 12 + Math.log2(c.k), near = Object.values(blocks).filter(b => visible(c, b.box)), px = 1 / c.k;
        ctx.fillStyle = PAPER; ctx.fillRect(0, 0, c.w, c.h);
        const [x0, y0] = screen(c, [gx0, gy0]), [x1, y1] = screen(c, [gx1, gy1]);
        ctx.globalAlpha = Math.max(.4, Math.min(1, 1 - (z - 12) * .3)); ctx.drawImage(ground, x0, y0, x1 - x0, y1 - y0); ctx.globalAlpha = 1;
        for (const b of near) {
            inWorld(ctx, c, () => {
                ctx.lineJoin = 'round'; ctx.globalCompositeOperation = 'multiply';
                for (const [key, path] of Object.entries(paint(b))) {
                    const [tint, alpha] = key.split('|');
                    ctx.globalAlpha = +alpha * .8; ctx.fillStyle = TINTS[tint]; ctx.fill(path);
                    if (z > 11.3) { ctx.globalAlpha = +alpha * .5; ctx.strokeStyle = EDGES[tint]; ctx.lineWidth = Math.min(3.4, .8 * c.k) * px; ctx.stroke(path); }
                }
            });
            yield;
        }
        inWorld(ctx, c, () => {
            ctx.lineJoin = 'round';
            ctx.fillStyle = WATER; ctx.fill(river); ctx.strokeStyle = '#4c7f89'; ctx.lineWidth = .8 * px; ctx.stroke(river);
            ctx.strokeStyle = '#5f929c'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(.8, Math.min(2.4, .5 + (z - 10) * .4)) * px; ctx.stroke(creeks);
        });
        yield;
        for (const b of near) inWorld(ctx, c, () => {
            ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            if (z > 11.6) { ctx.globalAlpha = Math.min(.75, (z - 11.6) * .7); ctx.strokeStyle = INK; ctx.lineWidth = .55 * px; ctx.stroke(b.outline); }
            ctx.globalAlpha = Math.min(.5, .22 + Math.max(0, z - 11) * .1); ctx.strokeStyle = INK; ctx.lineWidth = .6 * px; ctx.setLineDash(z > 11.6 ? [4 * px, 3 * px] : []); ctx.stroke(b.grid);
        });
        yield;
        inWorld(ctx, c, () => {
            ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.globalAlpha = .85; ctx.lineWidth = (z > 12 ? 1.7 : 1.1) * px; ctx.stroke(lines);
            ctx.globalAlpha = .3; ctx.strokeStyle = RED; ctx.lineWidth = 9 * px; ctx.stroke(edge);
            ctx.globalAlpha = 1; ctx.strokeStyle = INK; ctx.lineWidth = 2 * px; ctx.stroke(edge);
            ctx.strokeStyle = RED; ctx.lineWidth = 2.2 * px; ctx.setLineDash([12 * px, 4 * px, 2 * px, 4 * px]);
            ctx.beginPath(); divide.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](...q)); ctx.stroke(); ctx.setLineDash([]);
        });
        yield;
        if (z > 12.7) for (const brook of brooks) { follow(ctx, c, brook); yield; }
        if (z > 13.1 && !small) for (const n of numbers) {
            const [x, y] = screen(c, n.at);
            if (x > -20 && x < c.w && y > -20 && y < c.h) letter(ctx, n.s, x + 9, y + 9, { size: 10, color: '#7b6648', style: 'italic' });
        }
        if (!small) for (const t of townships) if (visible(c, t.box)) {
            const [ax, ay] = screen(c, t.box), [bx, by] = screen(c, t.box.slice(2)), x = (ax + bx) / 2, y = (ay + by) / 2, w = bx - ax;
            const size = Math.min(26, w / 9);
            ctx.globalAlpha = lit ? .5 : Math.max(0, Math.min(1, (13 - z) * 1.6));
            if (ctx.globalAlpha > .02 && z < 13) {
                const rows = t.now.toUpperCase().split(' AND ');
                rows.forEach((row, i) => letter(ctx, row, x, y - 8 + (i - (rows.length - 1) / 2) * size * 1.05, { size: Math.min(size, w / row.length * .95), spacing: size * .16, color: '#5b3a22', halo: 'rgba(244,234,209,.75)' }));
                letter(ctx, `T. ${t.t} N., R. ${t.r} W.`, x, y + size * rows.length / 2 + 6, { size: Math.max(9, size * .5), style: 'italic', color: '#5b3a22', halo: 'rgba(244,234,209,.75)' });
            }
            ctx.globalAlpha = 1;
        }
        yield;
        const [rx, ry] = screen(c, world([-98.075, 43.187]));
        if (z > 10.8 && !small) ['YANKTON', 'RESERVATION'].forEach((row, i) => letter(ctx, row, rx, ry + i * 15, { size: 11.5, spacing: 2, color: '#6a5238', halo: PAPER }));

        const beside = new Set(lit && !small ? data.living.filter(h => (onMosel(h) || isNeighbor(h) || h.isaak) && h.home.grant) : []);
        // Farm names give way to the name of a colony or town
        let written = 0;
        const taken = places.map(t => { const [x, y] = screen(c, t.spot); return [x - 8, y - 11, x + 14 + wide(t.name, `bold ${z > 12 ? 17 : 14.5}px ${SERIF}`), y + 11]; });
        if (z > 11.7 || lit) for (const p of labels) if (visible(c, p.box) && p.pieces.some(q => bright(q) || q.h?.isaak || q === selected?.parcel)) {
            const label = fit(p, c.k);
            if (!label || lit && z < 13 && (label.size < 9.5 || beside.has(p.h))) continue;
            const [x, y] = screen(c, p.at), sure = p.kind === 'colony' || p.kind === 'home' && !p.weak;
            const tall = label.rows.length * label.size * .55, half = Math.max(...label.rows.map(row => row.length)) * label.size * .24, [w, h] = label.upright ? [tall, half] : [half, tall];
            if (taken.some(b => x - w < b[2] && x + w > b[0] && y - h < b[3] && y + h > b[1])) continue;
            ctx.save(); ctx.translate(x, y); if (label.upright) ctx.rotate(-Math.PI / 2);
            label.rows.forEach((row, i) => letter(ctx, row, 0, (i - (label.rows.length - 1) / 2) * label.size * 1.08, { size: label.size, style: p.h?.isaak ? 'bold' : sure ? '' : 'italic', color: sure ? '#2a1c10' : '#6d553b', halo: p.pieces.length > 1 ? HALOS[p.tint] : undefined }));
            ctx.restore();
            if (++written % 25 === 0) yield;
        }
        if (showLater && z > 12.4) for (const p of stacked) if (p.kind === 'later' && visible(c, p.box)) {
            const label = fit(p, c.k), [x, y] = screen(c, p.at);
            if (label) { ctx.save(); ctx.translate(x, y); if (label.upright) ctx.rotate(-Math.PI / 2); label.rows.forEach((row, i) => letter(ctx, row, 0, (i - (label.rows.length - 1) / 2) * label.size * 1.08, { size: label.size, style: 'italic', color: '#a2927a' })); ctx.restore(); }
        }
    }
    // What keeps its size or its place in the window while the map moves
    function overThen(ctx, c, { small = false } = {}) {
        const z = 12 + Math.log2(c.k);
        if (z < 11.6 && !small) {
            const [lx, ly] = screen(c, divide[0]);
            letter(ctx, 'ARMSTRONG COUNTY', Math.max(lx, 0) + 12, ly - 12, { size: 12.5, spacing: 2.5, align: 'left', color: RED, halo: PAPER });
            letter(ctx, 'HUTCHINSON COUNTY', Math.max(lx, 0) + 12, ly + 13, { size: 12.5, spacing: 2.5, align: 'left', color: RED, halo: PAPER });
        }
        for (const t of places) { const [x, y] = screen(c, t.spot); town(ctx, x, y, t.name, INK, PAPER, z, c.w); }
        marks(ctx, c, z, { small });
    }
    function town(ctx, x, y, name, color, halo, z, width) {
        ctx.fillStyle = color; for (const [i, j] of [[-5, -4], [1, -4], [-5, 2], [1, 2]]) ctx.fillRect(x + i, y + j, 4, 4);
        const right = x > width - 90;
        letter(ctx, name, x + (right ? -10 : 10), y, { size: z > 12 ? 17 : 14.5, align: right ? 'right' : 'left', color, halo, style: 'bold' });
    }

    // Ships and rings mark the Isaaks' shipmates and old neighbors
    function marks(ctx, c, z, { small = false, modern = false } = {}) {
        // Lettering already on the map: the township names, unless they have faded
        const boxes = modern || small || lit || z > 12.4 ? [] : townships.map(t => { const [x, y] = screen(c, [(t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2]), s = Math.min(26, (t.box[2] - t.box[0]) * c.k / 9); return [x - 3.6 * s, y - 8 - s, x + 3.6 * s, y + s * 1.1]; });
        const free = (x, y, w, h) => { const b = [x, y, x + w, y + h]; if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false; boxes.push(b); return true; };
        const marked = data.living.filter(h => (h.isaak || onMosel(h) || isNeighbor(h)) && spots(h).length && (!lit || lit.has(h) || h.isaak))
            .sort((a, b) => !!b.isaak - !!a.isaak || isNeighbor(b) - isNeighbor(a));
        for (const h of marked) {
            const p = data.parcel[h.home.grant ?? h.land[0]?.[0]], size = Math.max(.55, Math.min(1, (z - 9.6) / 3.2));
            const [x, y] = z > 12.5 && p ? screen(c, [p.at[0] + p.room[0] / 2, p.at[1] - p.room[1] / 2]).map((n, i) => n + (i ? 9 : -9)) : screen(c, spots(h)[0]);
            if (x < -30 || y < -30 || x > c.w + 30 || y > c.h + 30) continue;
            const mosel = onMosel(h), near = isNeighbor(h);
            if (mosel || near) {
                ctx.beginPath(); ctx.arc(x, y, 9.5 * size, 0, 7); ctx.fillStyle = mosel ? BLUE : '#fffaf0'; ctx.fill();
                ctx.lineWidth = near ? 3 * size : 1.2; ctx.strokeStyle = near ? RED : '#fff'; ctx.stroke();
                if (mosel) { ctx.save(); ctx.translate(x, y); ctx.scale(.66 * size, .66 * size); ctx.fillStyle = '#fff'; ctx.fill(SHIP); ctx.restore(); }
            }
            boxes.push([x - 8, y - 8, x + 8, y + 8]);
        }
        if (small || z > 13 || !lit && z > 12.6) return;
        // Too far out for lettering on the land, so the names stand beside it
        for (const h of marked) {
            if (!lit && !h.isaak) continue;
            const [x, y] = screen(c, spots(h)[0]), name = h.isaak ? h.name : surname(h.name), w = wide(name, `bold 13px ${SERIF}`);
            for (const [dx, dy] of [[12, 0], [-12 - w, 0], [-w / 2, -17], [-w / 2, 17], [-w / 2, -30], [-w / 2, 34]]) if (free(x + dx, y + dy - 7, w, 14)) { letter(ctx, name, x + dx, y + dy, { size: 13, align: 'left', style: 'bold', color: modern ? h.isaak ? '#ffd766' : '#fff' : h.isaak ? '#7d4300' : INK, halo: modern ? 'rgba(20,24,14,.8)' : '#fff7e2' }); break; }
        }
    }

    function underNow(ctx, c, ratio) {
        const size = BASE * c.k, [ox, oy] = unscreen(c, 0, 0);
        ctx.fillStyle = '#3c4433'; ctx.fillRect(0, 0, c.w, c.h);
        return photos.draw(ctx, { left: ox / BASE + CORNER[0], top: oy / BASE + CORNER[1], size, width: c.w, height: c.h, ratio });
    }
    function* layNow(ctx, c, { small = false } = {}) {
        const z = 12 + Math.log2(c.k);
        inWorld(ctx, c, px => {
            ctx.lineJoin = 'round';
            if (z > 11) { ctx.globalAlpha = small ? 0 : .6; ctx.strokeStyle = '#fff'; ctx.lineWidth = (z > 13 ? 2 : 1) * px; ctx.stroke(streets); }
            ctx.globalAlpha = .9; ctx.strokeStyle = '#ffd766'; ctx.lineWidth = (small ? 0 : z > 13 ? 3 : 2) * px; if (!small) ctx.stroke(highways);
            ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * px; ctx.stroke(edge);
            if (lit) { const path = new Path2D(); for (const p of named) if (bright(p)) path.addPath(p.path); ctx.fillStyle = 'rgba(255,196,64,.3)'; ctx.fill(path); ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 1.6 * px; ctx.stroke(path); }
        });
        if (small) return;
        yield;
        let written = 0;
        if (z > 12.1) for (const p of labels) if (p.kind === 'home' && visible(c, p.box) && bright(p.pieces[0])) {
            const label = fit(p, c.k);
            if (!label) continue;
            inWorld(ctx, c, px => { ctx.strokeStyle = p.h.isaak ? '#ffc440' : 'rgba(255,255,255,.55)'; ctx.lineWidth = (p.h.isaak ? 2.4 : 1) * px; p.pieces.forEach(q => ctx.stroke(q.path)); });
            const [x, y] = screen(c, p.at);
            ctx.save(); ctx.translate(x, y); if (label.upright) ctx.rotate(-Math.PI / 2);
            label.rows.forEach((row, i) => letter(ctx, row, 0, (i - (label.rows.length - 1) / 2) * label.size * 1.08, { size: label.size, style: p.h.isaak ? 'bold' : '', color: p.h.isaak ? '#ffd766' : '#fff', halo: 'rgba(20,24,14,.75)' }));
            ctx.restore();
            if (++written % 25 === 0) yield;
        }
        yield;
        if (z > 13) for (const d of dots) {
            const [x, y] = screen(c, d.spot);
            if (x < 0 || y < 0 || x > c.w || y > c.h) continue;
            ctx.beginPath(); ctx.arc(x, y, z > 14 ? 4 : 2.6, 0, 7); ctx.fillStyle = '#ff6b4a'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
            if (z > 14.1) letter(ctx, d.number, x + 8, y, { size: 13, align: 'left', color: '#fff', halo: 'rgba(20,24,14,.85)' });
        }
    }
    function overNow(ctx, c) {
        const z = 12 + Math.log2(c.k);
        if (z > 11.2) { const signs = []; for (const road of signed) if (visible(c, road.box)) roadName(ctx, c, road, signs); }
        for (const t of newer) { const [x, y] = screen(c, t.spot); if (z < 14) letter(ctx, t.name, x, y, { size: z > 12 ? 19 : 15, style: 'bold', color: '#fff', halo: 'rgba(20,24,14,.8)' }); }
        const [mx, my] = screen(c, places[0].spot);
        if (lit) marks(ctx, c, z, { modern: true });
        letter(ctx, 'Site of Milltown', mx, my, { size: 14, style: 'italic', color: '#ffd766', halo: 'rgba(20,24,14,.8)' });
    }
    function roadName(ctx, c, road, signs) {
        // Streets are named near the right edge and avenues near the top, like the index of an atlas
        const across = road.name.endsWith('St'), aim = across ? c.w - 110 : 92, i = across ? 0 : 1;
        let best = null;
        for (const line of road.spots) for (let n = 1; n < line.length; n++) {
            const a = screen(c, line[n - 1]), b = screen(c, line[n]);
            if ((a[i] - aim) * (b[i] - aim) > 0 || a[i] === b[i]) continue;
            const f = (aim - a[i]) / (b[i] - a[i]), x = a[0] + f * (b[0] - a[0]), y = a[1] + f * (b[1] - a[1]);
            if (x > 0 && x < c.w && y > 0 && y < c.h) best = [x, y];
        }
        if (!best) return;
        ctx.font = `600 11.5px system-ui, sans-serif`;
        const w = ctx.measureText(road.name).width + 10;
        if (signs.some(q => Math.abs(q[0] - best[0]) < (q[2] + w) / 2 + 8 && Math.abs(q[1] - best[1]) < 26)) return;
        signs.push([...best, w]);
        ctx.fillStyle = road.main ? '#ffd766' : 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.roundRect(best[0] - w / 2, best[1] - 9, w, 18, 4); ctx.fill();
        ctx.fillStyle = '#26301c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(road.name, best[0], best[1] + .5);
    }
    county.roads.forEach(road => { road.spots = road.points.map(line => line.map(world)); road.box = [1e9, 1e9, -1e9, -1e9]; road.spots.flat().forEach(q => widen(road.box, [...q, ...q])); });
    const signed = [...county.roads].sort((a, b) => b.main - a.main);

    function drawSelection(ctx, c, now) {
        if (!selected) return;
        inWorld(ctx, c, px => {
            ctx.lineJoin = 'round';
            const glow = now ? '#ffd766' : RED;
            for (const p of selected.others) { ctx.setLineDash([7 * px, 4 * px]); ctx.strokeStyle = glow; ctx.lineWidth = 2 * px; ctx.stroke(p.path); }
            ctx.setLineDash([]);
            if (selected.parcel) { ctx.strokeStyle = now ? 'rgba(0,0,0,.5)' : '#fff7e2'; ctx.lineWidth = 7 * px; ctx.stroke(selected.parcel.path); ctx.strokeStyle = glow; ctx.lineWidth = 3.4 * px; ctx.stroke(selected.parcel.path); }
            else if (selected.township && !selected.others.length) { ctx.strokeStyle = glow; ctx.lineWidth = 3 * px; ctx.setLineDash([10 * px, 6 * px]); ctx.stroke(selected.township.path); ctx.setLineDash([]); }
        });
        if (selected.town) { const [x, y] = screen(c, selected.town); ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.strokeStyle = now ? '#ffd766' : RED; ctx.lineWidth = 3; ctx.stroke(); }
        if (selected.address) { const [x, y] = screen(c, selected.address.spot); ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fillStyle = '#ff6b4a'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
    }

    // The land and its names are drawn on sheets larger than the window. While the map moves, the sheets
    // slide and stretch, and a fresh one is drawn a little at a time. The far sheet shows the whole county
    // and fills the edges until then.
    const sheets = {};
    let job = null, spare = null, stamp = 0, last = '', moved = 0, waiting = 0;
    const density = () => Math.min(2, devicePixelRatio || 1);
    const change = () => { stamp++; redraw(); };
    function begin(kind) {
        const canvas = job?.canvas ?? spare ?? document.createElement('canvas');
        spare = null;
        let ratio = density(), c;
        if (kind === 'far') {
            const [a, b, d, e] = whole;
            ratio = 1; c = { x: (a + d) / 2, y: (b + e) / 2, k: 1700 / (d - a), w: 1900, h: Math.ceil((e - b) * 1700 / (d - a) + 200) };
        } else {
            const grow = Math.max(1.12, Math.min(1.6, Math.sqrt(12e6 / (width * height * ratio ** 2)))), [x, y] = unscreen({ ...cam, w: width, h: height, below }, width / 2, height / 2);
            c = { x, y, k: cam.k, w: Math.ceil(width * grow * ratio) / ratio, h: Math.ceil(height * grow * ratio) / ratio };
        }
        canvas.width = Math.round(c.w * ratio); canvas.height = Math.round(c.h * ratio);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        job = { kind, canvas, c, stamp, steps: kind === 'now' ? layNow(ctx, c) : layThen(ctx, c, { small: kind === 'far' }) };
    }
    function work(budget) {
        const until = performance.now() + budget;
        while (job) {
            if (job.steps.next().done) { const { kind, canvas, c, stamp } = job; spare = sheets[kind]?.canvas ?? null; sheets[kind] = { canvas, c, stamp }; job = null; }
            else if (performance.now() > until) return;
        }
    }
    const covers = (s, c, spareRoom = 0) => {
        const [a, b] = screen(c, unscreen(s.c, 0, 0)), [d, e] = screen(c, unscreen(s.c, s.c.w, s.c.h));
        return a <= .5 - spareRoom * c.w && b <= .5 - spareRoom * c.h && d >= c.w - .5 + spareRoom * c.w && e >= c.h - .5 + spareRoom * c.h;
    };
    const old = (s, c, still) => { const k = c.k / s.c.k; return still ? k !== 1 || !covers(s, c) : k > 1.5 || k < .67 || !covers(s, c, .02); };
    function lay(s, c, ratio) {
        const k = c.k / s.c.k, at = screen(c, unscreen(s.c, 0, 0)), [x, y] = k === 1 ? at.map(n => Math.round(n * ratio) / ratio) : at;
        ctx.drawImage(s.canvas, x, y, s.c.w * k, s.c.h * k);
    }

    function draw() {
        dirty = false;
        if (!width || !height) return;
        const ratio = density(), c = { ...cam, w: width, h: height, below }, x = Math.round(curtain.at * width), time = performance.now(), now = [cam.x, cam.y, cam.k].join();
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); stamp++; }
        if (now !== last) { last = now; moved = time; }
        const shown = [x > 0 && 'then', x < width && 'now'].filter(Boolean), still = time - moved > 110;
        // A new filter or window size shows at once
        for (const kind of shown) if (sheets[kind]?.stamp !== stamp) { begin(kind); work(Infinity); }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        const half = (from, to, paintHalf) => { if (to <= from) return; ctx.save(); ctx.beginPath(); ctx.rect(from, 0, to - from, height); ctx.clip(); paintHalf(); ctx.restore(); };
        half(0, x, () => {
            if (!covers(sheets.then, c)) { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, width, height); if (sheets.far?.stamp === stamp) lay(sheets.far, c, ratio); }
            lay(sheets.then, c, ratio); overThen(ctx, c); drawSelection(ctx, c, false);
        });
        half(x, width, () => { underNow(ctx, c, ratio); lay(sheets.now, c, ratio); overNow(ctx, c); drawSelection(ctx, c, true); });
        if (small?.missing) small.paint(true);
        onMove(c);
        if (job && (job.stamp !== stamp || job.kind !== 'far' && !shown.includes(job.kind))) { spare ??= job.canvas; job = null; }
        if (!job) {
            const next = shown.find(kind => old(sheets[kind], c, still)) ?? (still && x > 0 && sheets.far?.stamp !== stamp && 'far');
            if (next) begin(next);
        }
        if (job) { work(still ? 10 : 4); redraw(); }
        else if (!still) { clearTimeout(waiting); waiting = setTimeout(redraw, 120); }
    }
    function redraw() { if (!dirty) { dirty = true; requestAnimationFrame(() => dirty && draw()); } }

    const limit = () => {
        cam.k = Math.max(least(), Math.min(2 ** 5, cam.k));
        const [a, b, d, e] = whole;
        cam.x = Math.max(a, Math.min(d, cam.x)); cam.y = Math.max(b, Math.min(e, cam.y));
    };
    const whole = [Math.min(...townships.map(t => t.box[0])), Math.min(...townships.map(t => t.box[1])), Math.max(...townships.map(t => t.box[2])), Math.max(...townships.map(t => t.box[3]))];
    const frame = ([a, b, d, e], margin = 24, most = 14.4) => ({ x: (a + d) / 2, y: (b + e) / 2, k: Math.min((width - margin * 2) / Math.max(1, d - a), (height - below - margin * 2) / Math.max(1, e - b), 2 ** (most - 12)) });
    const least = () => frame(whole, 0).k * .8;
    function go(to, { fast = false, slow = 1 } = {}) {
        cancelAnimationFrame(moving); moving = null;
        if (fast || calm.matches || !width) { Object.assign(cam, to); limit(); redraw(); return; }
        const path = flight([cam.x, cam.y, width / cam.k], [to.x, to.y, width / to.k]), time = Math.max(350, Math.min(2800, path.length * 850)) * slow, start = performance.now();
        const step = now => {
            const t = Math.min(1, Math.max(0, now - start) / time), s = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, [x, y, w] = path.at(s);
            Object.assign(cam, t === 1 ? to : { x, y, k: width / w });
            draw();
            moving = t < 1 ? requestAnimationFrame(step) : null;
        };
        moving = requestAnimationFrame(step);
    }
    const halt = () => { cancelAnimationFrame(moving); moving = null; };
    const zoomAt = (factor, px = width / 2, py = (height - below) / 2) => {
        halt();
        const c = { ...cam, w: width, h: height, below }, [wx, wy] = unscreen(c, px, py);
        cam.k = Math.max(least(), Math.min(2 ** 5, cam.k * factor));
        cam.x = wx - (px - width / 2) / cam.k; cam.y = wy - (py - (height - below) / 2) / cam.k;
        limit(); redraw();
    };

    // The likeliest home under a point, then any other land there
    function hit(px, py) {
        const c = { ...cam, w: width, h: height, below }, at = unscreen(c, px, py), lonlat = earth(...at);
        for (const t of places) { const [x, y] = screen(c, t.spot); if (curtain.at * width > px && Math.abs(px - x) < 14 && Math.abs(py - y) < 14) return { town: t.name }; }
        if (12 + Math.log2(cam.k) > 13 && px > curtain.at * width) { const d = dots.find(d => { const [x, y] = screen(c, d.spot); return Math.hypot(x - px, y - py) < 12; }); if (d) return { address: d }; }
        const under = parcels.filter(p => at[0] >= p.box[0] && at[0] <= p.box[2] && at[1] >= p.box[1] && at[1] <= p.box[3] && inside(p.rings, lonlat));
        return under.length ? { parcel: under.reduce((a, b) => order[b.kind] - order[a.kind] > 0 || order[b.kind] === order[a.kind] && b.grant.acres < a.grant.acres ? b : a) } : null;
    }
    const under = at => parcels.filter(p => inside(p.rings, at)).sort((a, b) => order[b.kind] - order[a.kind])[0];

    // One finger or the mouse drags, two fingers pinch, a tap selects
    const fingers = new Map();
    let drag = null, speed = [0, 0];
    const local = e => { const box = canvas.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
    canvas.addEventListener('pointerdown', e => {
        halt(); canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, local(e));
        drag = { from: local(e), moved: fingers.size > 1, last: performance.now() }; speed = [0, 0]; onHover(null);
    });
    canvas.addEventListener('pointermove', e => {
        const now = local(e), was = fingers.get(e.pointerId);
        if (!was) { if (e.pointerType === 'mouse') onHover(hit(...now), now); return; }
        if (fingers.size === 1) {
            if (!drag.moved && Math.hypot(now[0] - drag.from[0], now[1] - drag.from[1]) < 6) return;
            const time = performance.now(), dt = Math.max(1, time - drag.last), d = [now[0] - was[0], now[1] - was[1]];
            drag.moved = true; drag.last = time; speed = speed.map((v, i) => v * .6 + d[i] / dt * .4); canvas.classList.add('dragging');
            cam.x -= d[0] / cam.k; cam.y -= d[1] / cam.k; fingers.set(e.pointerId, now); limit(); redraw();
        } else {
            const other = [...fingers].find(([id]) => id !== e.pointerId)[1], mid = p => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2], gap = p => Math.hypot(p[0] - other[0], p[1] - other[1]);
            const m0 = mid(was), m1 = mid(now);
            cam.x -= (m1[0] - m0[0]) / cam.k; cam.y -= (m1[1] - m0[1]) / cam.k;
            zoomAt(gap(now) / Math.max(1, gap(was)), ...m1); fingers.set(e.pointerId, now);
        }
    });
    const lift = e => {
        if (!fingers.delete(e.pointerId) || fingers.size) return;
        canvas.classList.remove('dragging');
        if (e.type === 'pointerup' && !drag.moved) { onSelect(hit(...local(e))); return; }
        if (performance.now() - drag.last > 60 || calm.matches) return;
        let time = performance.now();
        const glide = now => {
            const dt = Math.min(40, now - time); time = now; speed = speed.map(v => v * .994 ** dt);
            cam.x -= speed[0] * dt / cam.k; cam.y -= speed[1] * dt / cam.k; limit(); draw();
            moving = Math.hypot(...speed) > .02 ? requestAnimationFrame(glide) : null;
        };
        moving = requestAnimationFrame(glide);
    };
    canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
    canvas.addEventListener('pointerleave', () => onHover(null));
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(2 ** (-e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? .012 : .0032)), ...local(e)); }, { passive: false });
    canvas.addEventListener('dblclick', e => zoomAt(2, ...local(e)));
    canvas.addEventListener('keydown', e => {
        const by = { ArrowLeft: [-90, 0], ArrowRight: [90, 0], ArrowUp: [0, -90], ArrowDown: [0, 90] }[e.key];
        if (by) { halt(); cam.x += by[0] / cam.k; cam.y += by[1] / cam.k; limit(); redraw(); }
        else if (e.key === '+' || e.key === '=') zoomAt(1.5); else if (e.key === '-') zoomAt(1 / 1.5); else return;
        e.preventDefault();
    });

    // Where a household can be drawn: its farm, else its village, else other land
    const spots = h => h.home.grant ? [data.parcel[h.home.grant].at] : h.home.town ? [world(data.towns[h.home.town])] : h.land.slice(0, 1).map(([id]) => data.parcel[id].at);
    const around = list => { const boxes = list.map(p => p.box); return boxes.length ? [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))] : null; };
    return {
        view, redraw,
        get township() { return townships.find(t => cam.x > t.box[0] && cam.x < t.box[2] && cam.y > t.box[1] && cam.y < t.box[3]); },
        // When the window's middle moves by a shift, the land stays where it was on the screen, unless the whole county shows
        resize(w, h, covered = 0, shift = 0) {
            if (w !== width || h !== height) stamp++;
            if (shift && cam.k > least() * 1.7) { halt(); cam.x += shift / cam.k; }
            width = w; height = h; below = covered; limit(); redraw();
        },
        // Bring selected land out from under the panel
        uncover() {
            const x = selected?.parcel && screen({ ...cam, w: width, h: height, below }, selected.parcel.at)[0];
            if (x < 60) go({ x: cam.x + (x - width * .2) / cam.k, y: cam.y, k: cam.k });
        },
        light(households) { if (!lit && !households) return; lit = households; dimmed = new Map(); change(); },
        later(on) { showLater = on; change(); },
        zoom: factor => { const k = Math.max(least(), Math.min(2 ** 5, cam.k * factor)); go({ x: cam.x, y: cam.y, k }); },
        county: options => go(frame(whole), options),
        select({ h, parcel, address }) {
            const owner = h ?? (parcel?.kind === 'also' ? parcel.h : null), land = (owner?.land ?? []).map(([id]) => data.parcel[id]), home = parcel ?? data.parcel[h?.home.grant];
            selected = { parcel: home, others: land.filter(p => p !== home), township: h && townships.find(t => t.t === h.t && t.r === h.r), town: h && !home && h.home.town && world(data.towns[h.home.town]), address: address && dots.find(d => d.id === address.id) };
            if (lit) change(); else redraw();
        },
        // Fly to the selection, unless it's already in plain sight
        show({ always = false, ...options } = {}) {
            const s = selected, box = s.parcel?.box ?? around(s.others) ?? (s.town ? [...s.town, ...s.town] : s.township?.box);
            if (!box) return;
            const c = { ...cam, w: width, h: height, below }, a = screen(c, box), b = screen(c, box.slice(2)), z = 12 + Math.log2(cam.k);
            if (!always && z > 12.9 && z < 15.5 && a[0] > 30 && a[1] > 50 && b[0] < width - 30 && b[1] < height - below - 20) return;
            const to = frame(box, 60, s.parcel || s.town ? 13.7 : 13.2);
            go({ ...to, k: Math.max(to.k, Math.min(cam.k, 2 ** 3)) }, options);
        },
        fit(households, options) { const box = around(households.flatMap(h => { const [spot] = spots(h); return spot ? [{ box: [...spot, ...spot] }] : []; })); if (box) go(frame(box, Math.min(90, width * .14), 13), options); },
        point: h => { const [spot] = h ? spots(h) : []; return spot && screen({ ...cam, w: width, h: height, below }, spot); },
        under,
        curtain(at, { slide = false } = {}) {
            curtain.to = at;
            if (!slide || calm.matches) { curtain.at = at; redraw(); return; }
            const from = curtain.at, start = performance.now(), step = now => {
                if (curtain.to !== at) return;
                const t = Math.min(1, Math.max(0, now - start) / 650); curtain.at = from + (at - from) * (1 - (1 - t) ** 3);
                redraw(); if (t < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        },
        get open() { return curtain.at; },
        // Two small pictures of one piece of land
        pair(then, now, shape) {
            const parcel = shape, [a, b, d, e] = parcel.box, ratio = density();
            small = { missing: 0, paint(modern) {
                const node = modern ? now : then, w = node.clientWidth, h = node.clientHeight, x = node.getContext('2d');
                if (!w) return;
                node.width = w * ratio; node.height = h * ratio; x.setTransform(ratio, 0, 0, ratio, 0, 0);
                const c = { x: (a + d) / 2, y: (b + e) / 2, k: Math.min(w / (d - a), h / (e - b)) * .7, w, h }, was = lit;
                lit = null;
                if (modern) { this.missing = underNow(x, c, ratio); for (const _ of layNow(x, c, { small: true })); }
                else { for (const _ of layThen(x, c, { small: true })); overThen(x, c, { small: true }); }
                lit = was;
                inWorld(x, c, px => { x.strokeStyle = modern ? '#ffd766' : RED; x.lineWidth = 2.6 * px; x.stroke(parcel.path); });
                if (modern) for (const spot of dots) if (inside(parcel.rings, spot.at)) { const [sx, sy] = screen(c, spot.spot); x.beginPath(); x.arc(sx, sy, 4.5, 0, 7); x.fillStyle = '#ff6b4a'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); }
            } };
            const mine = small;
            requestAnimationFrame(() => { if (small === mine) { mine.paint(false); mine.paint(true); } });
        },
        forget() { small = null; },
    };
}
export const originTint = h => TINTS[h.isaak ? 'isaak' : h.origin ?? 'none'];
