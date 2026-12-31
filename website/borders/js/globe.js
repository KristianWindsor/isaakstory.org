// The globe of the border map: the land in the colors of its states in one year, with their borders, on the
// sea and hills of the migration globe. Europe comes from map.json and the rest of the world from world.json.
import * as THREE from '/eureka/vendor/three-0.188.0.min.js';
import { View } from '/globe/js/view.js';
import { Ground, SPOT } from '/globe/js/ground.js';
import { Lines, bytes, shared, pixelStep } from '/globe/js/lines.js';
import { vector, unproject, dot, RADIUS } from '/globe/js/geo.js';
import { project } from './geo.js';
import { COLORS, EDGES, NEUTRAL, NONE, GRAY, SHORE } from './map.js';

const DENSE = 100; // map.json steps longer than 10 km are split, as in scripts/build-borders-world.py
const SEA = '#d2dedb'; // the globe's
const WIDE = 2048; // texels in a row of the color tables
const LIMIT = 2 * Math.sin(1.5 * Math.PI / 180); // triangles are cut until no side is longer than 3°
const EDGE = -2, BEYOND = -3; // sides of an arc in world.json: the date line or pole, and map.json beyond

/** map.json's steps, with the long ones split exactly as the build script splits them */
function dense(deltas) {
    const out = [];
    let x = 0, y = 0;
    for (let i = 0; i < deltas.length; i += 2) {
        const nx = x + deltas[i], ny = y + deltas[i + 1];
        if (i) {
            const n = Math.ceil(Math.hypot(nx - x, ny - y) / DENSE);
            for (let k = 1; k < n; k++) out.push([x + (nx - x) * k / n, y + (ny - y) * k / n]);
        }
        out.push([nx, ny]);
        x = nx;
        y = ny;
    }
    return out;
}

function decode(deltas, unit) {
    const out = [];
    for (let i = 0, x = 0, y = 0; i < deltas.length; i += 2) out.push([(x += deltas[i]) / unit, (y += deltas[i + 1]) / unit]);
    return out;
}

/** A ring from its arcs, without the point where two arcs meet twice */
function join(refs, arcs) {
    const out = [];
    for (const a of refs) {
        const points = a >= 0 ? arcs[a] : [...arcs[~a]].reverse();
        for (const p of points) {
            const last = out.at(-1);
            if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
        }
    }
    return out;
}

const area2 = ring => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]); return s / 2; };

function inside([x, y], ring) {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
}

/** Rings filled even-odd, as map.json has them, sorted into outlines with their holes */
function nest(rings) {
    const sorted = rings.map(r => ({ r, size: Math.abs(area2(r)), outer: true, holes: [] })).sort((a, b) => b.size - a.size);
    for (const [i, ring] of sorted.entries()) {
        // A point of the ring that doesn't touch the bigger ones decides which of them it lies in
        const parent = sorted.slice(0, i).reverse().find(o => {
            const probe = ring.r.find(p => !o.r.some(q => q[0] === p[0] && q[1] === p[1]));
            return probe && inside(probe, o.r);
        });
        if (parent?.outer) { ring.outer = false; parent.holes.push(ring.r); }
    }
    return sorted.filter(s => s.outer).map(s => [s.r, ...s.holes]);
}

/** Triangles on the sphere for flat rings, with every side longer than LIMIT cut in half until it fits */
function triangulate(shapes, toVector, area, out) {
    for (const [outer, ...holes] of shapes) {
        const v2 = r => r.map(([x, y]) => new THREE.Vector2(x, y));
        const faces = THREE.ShapeUtils.triangulateShape(v2(outer), holes.map(v2));
        const points = [outer, ...holes].flat().map(toVector), base = out.points.length;
        // triangulateShape drops a last point equal to the first, so number the points as it does
        let offset = 0;
        const index = [];
        for (const ring of [outer, ...holes]) {
            const closed = ring.length > 2 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1];
            for (let k = 0; k < ring.length - (closed ? 1 : 0); k++) index.push(offset + k);
            offset += ring.length;
        }
        for (const p of index) out.points.push(points[p]);
        let tris = faces.map(f => [base + f[0], base + f[1], base + f[2]]);
        const cache = new Map();
        const mid = (a, b) => {
            const key = a < b ? a * 4194304 + b : b * 4194304 + a;
            let m = cache.get(key);
            if (m === undefined) {
                const p = out.points[a], q = out.points[b], s = [p[0] + q[0], p[1] + q[1], p[2] + q[2]], n = Math.hypot(...s);
                m = out.points.push([s[0] / n, s[1] / n, s[2] / n]) - 1;
                cache.set(key, m);
            }
            return m;
        };
        const long = (a, b) => { const p = out.points[a], q = out.points[b]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > LIMIT; };
        for (let pass = 0; pass < 12; pass++) {
            let cut = false;
            const next = [];
            for (const [a, b, c] of tris) {
                const ab = long(a, b), bc = long(b, c), ca = long(c, a);
                if (!ab && !bc && !ca) { next.push([a, b, c]); continue; }
                cut = true;
                const x = ab && mid(a, b), y = bc && mid(b, c), z = ca && mid(c, a);
                if (ab && bc && ca) next.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]);
                else if (ab && bc) next.push([a, x, c], [x, b, y], [x, y, c]);
                else if (bc && ca) next.push([a, b, y], [a, y, z], [z, y, c]);
                else if (ca && ab) next.push([a, x, z], [x, b, c], [x, c, z]);
                else if (ab) next.push([a, x, c], [x, b, c]);
                else if (bc) next.push([a, b, y], [a, y, c]);
                else next.push([a, b, z], [z, b, c]);
            }
            tris = next;
            if (!cut) break;
        }
        while (out.area.length < out.points.length) out.area.push(area);
        for (const t of tris) out.index.push(...t);
    }
}

/** Points of a line on the globe, with the distance along it, for dashes */
function line(points) {
    let d = 0;
    return { points, km: points.map((p, i) => i ? d += RADIUS * Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2]) : 0) };
}

/** Fewer points for a colored band: one beside a wriggling line would fray */
function thin(points, km) {
    let last = points[0];
    const limit = km / RADIUS;
    return points.filter((p, i) => {
        if (i && i < points.length - 1 && Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < limit) return false;
        last = p;
        return true;
    });
}

const same = (u, v) => u && v && u.own === v.own && u.title === v.title && u.by === v.by && u.how === v.how;

export class Globe {
    /** `atlases`: the Atlas of map.json and that of world.json, in this order */
    constructor(stage, canvas, base, [europe, world], redraw) {
        Object.assign(this, { stage, canvas, europe, world });
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        this.scene = new THREE.Scene();
        this.view = new View(stage, canvas, redraw, { tilt: false, closest: 70 });
        this.ground = new Ground(this.scene, base, redraw, { land: false, coast: false, water: false, america: false });
        this.year = null;

        // Every piece of land of both maps, numbered in one list: map.json's first
        this.pieces = [...europe.regions.map((_, i) => ({ atlas: europe, index: i })), ...world.regions.map((_, i) => ({ atlas: world, index: i }))];
        const rows = Math.ceil(this.pieces.length / WIDE);
        const table = () => {
            const t = new THREE.DataTexture(new Uint8Array(WIDE * rows * 4), WIDE, rows);
            t.needsUpdate = true;
            return t;
        };
        this.fills = table();
        this.marks = table();
        this.keys = table();
        this.flashing = { value: 0 };
        this.build();
        this.material = this.ground.surface('#f6eedd', 0, null, { width: WIDE, uniforms: { uFills: { value: this.fills }, uMarks: { value: this.marks }, uFlash: this.flashing } });
        const land = new THREE.Mesh(this.geometry, this.material);
        land.frustumCulled = false;
        land.renderOrder = 1;
        this.scene.add(land);

        // The names find room on a small picture of the land, in which each piece has the color of its name
        this.picture = new THREE.Scene();
        const names = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
            defines: { WIDE },
            uniforms: { ...shared, ...this.ground.frame, uKeys: { value: this.keys } },
            vertexShader: `attribute float area; uniform sampler2D uKeys; varying vec4 vKey; varying vec3 vAt;
                void main() {
                    vAt = position;
                    vKey = texelFetch(uKeys, ivec2(int(area) % WIDE, int(area) / WIDE), 0);
                    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
                }`,
            fragmentShader: `${SPOT}
                varying vec4 vKey; varying vec3 vAt;
                void main() {
                    vec3 p, ray; float miss;
                    if (!spot(p, miss, ray) || distance(p, vAt) > .12) discard;
                    gl_FragColor = vKey;
                }`,
            depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending,
        }));
        names.frustumCulled = false;
        this.picture.add(names);
        this.target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });

        // map.json's lakes, some of which the globe's own map lacks, such as Lake Van
        const lakes = { points: [], area: [], index: [] }, lakeShores = [];
        for (const deltas of europe.data.lakes) {
            const ring = dense(deltas);
            triangulate(nest([ring]), ([x, y]) => vector(unproject(x / 10, -y / 10)), 0, lakes);
            const shore = ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring : [...ring, ring[0]];
            lakeShores.push({ points: shore.map(([x, y]) => vector(unproject(x / 10, -y / 10))), width: .7 });
        }
        const water = new THREE.BufferGeometry();
        water.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lakes.points.flat()), 3));
        water.setIndex(new THREE.BufferAttribute(new Uint32Array(lakes.index), 1));
        const lake = new THREE.Mesh(water, this.ground.surface(SEA, 1));
        lake.frustumCulled = false;
        lake.renderOrder = 2;
        this.lakeShores = new Lines(lakeShores, { order: 4, color: SHORE, opacity: .8 });
        this.scene.add(lake, this.lakeShores);

        this.coast = new Lines(this.coastLines, { order: 4, color: SHORE, opacity: .9 });
        this.inner = new Lines([], { order: 5, color: '#3d2f22', opacity: .5, pattern: 1 });
        this.status = new Lines([], { order: 5.1, color: '#3d2f22', opacity: .7 });
        this.bands = new Lines([], { order: 5.2, own: true, pattern: 3 });
        this.borders = new Lines([], { order: 6, color: '#30241a', opacity: .92 });
        this.scene.add(this.coast, this.inner, this.status, this.bands, this.borders);
    }

    build() {
        const { europe, world } = this, out = { points: [], area: [], index: [] };
        const toVector = ([x, y]) => vector(unproject(x / 10, -y / 10));
        // map.json, in its own kilometers
        const eArcs = europe.data.arcs.map(dense);
        europe.data.regions.forEach(({ r }, i) => triangulate(nest(r.map(ring => join(ring, eArcs))), toVector, i, out));
        // world.json, in degrees
        const unit = world.data.unit, wArcs = world.data.arcs.map(a => decode(a, unit));
        const offset = europe.regions.length;
        world.data.regions.forEach(({ r }, i) => triangulate(nest(r.map(ring => join(ring, wArcs))), vector, offset + i, out));
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.points.flat()), 3));
        g.setAttribute('area', new THREE.BufferAttribute(new Float32Array(out.area), 1));
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(out.index), 1));
        this.geometry = g;

        // The lines. Each knows the pieces on its two sides, -1 for the sea
        const arcs = [], coast = [];
        const eSides = europe.data.sides, wSides = world.data.sides;
        const seam = [];
        world.data.arcs.forEach((_, i) => {
            const left = wSides[2 * i], right = wSides[2 * i + 1], points = wArcs[i];
            if (left === EDGE || right === EDGE) return;
            if (left >= 0 && right >= 0) return arcs.push({ ...line(points.map(vector)), left: offset + left, right: offset + right, inner: true });
            if (left === -1 || right === -1) return coast.push({ ...line(points.map(vector)), width: 1 });
            // The world's piece is on one side, and map.json's pieces follow each other along the other
            const own = offset + (left >= 0 ? left : right), out = left >= 0 ? 1 : -1;
            let run = null;
            for (let k = 0; k + 1 < points.length; k++) {
                const [x0, y0] = points[k], [x1, y1] = points[k + 1];
                const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1;
                // 0.002° to the side, about 200 m
                const probe = [mx + out * dy / n * .002, my - out * dx / n * .002];
                const e = europe.at(project(...probe));
                if (!run || run.e !== e) {
                    if (run) seam.push(run);
                    run = { e, points: [points[k]] };
                }
                run.points.push(points[k + 1]);
            }
            if (run) seam.push(run);
            for (const r of seam.splice(0)) {
                const sides = r.e < 0 ? null : out > 0 ? { left: own, right: r.e } : { left: r.e, right: own };
                if (sides) arcs.push({ ...line(r.points.map(vector)), ...sides, seam: true });
                else coast.push({ ...line(r.points.map(vector)), width: 1 });
            }
        });
        // map.json's coasts, without the steps along world.json
        europe.data.arcs.forEach((_, i) => {
            const left = eSides[2 * i], right = eSides[2 * i + 1], points = eArcs[i];
            if (left >= 0 && right >= 0) return arcs.push({ ...line(points.map(toVector)), left, right, inner: true });
            let run = [];
            const flush = () => { if (run.length > 1) coast.push({ ...line(run.map(toVector)), width: 1 }); run = []; };
            const out = left >= 0 ? 1 : -1;
            for (let k = 0; k + 1 < points.length; k++) {
                const [x0, y0] = points[k], [x1, y1] = points[k + 1];
                const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy) || 1;
                // 200 m to the side, in map.json's units
                const [lon, lat] = unproject((x0 + x1) / 20 + out * dy / n * .2, -((y0 + y1) / 20 - out * dx / n * .2));
                const land = world.at([lon, -lat]) >= 0;
                if (land) { flush(); continue; }
                if (!run.length) run.push(points[k]);
                run.push(points[k + 1]);
            }
            flush();
        });
        this.arcs = arcs;
        this.coastLines = coast;
    }

    /** The colors and lines of a year. Land that changed hands during it can flash */
    show(year, flash = false) {
        this.year = year;
        const { pieces, europe, world } = this;
        const e = europe.year(year), w = world.year(year), before = Math.max(1700, year - 1), last = [europe.year(before), world.year(before)];
        const fills = this.fills.image.data, marks = this.marks.image.data;
        this.units = pieces.map(({ atlas, index }) => {
            const [u, t] = (atlas === europe ? e : w)[index];
            return { unit: atlas.units[u], territory: t, atlas };
        });
        this.units.forEach(({ unit }, i) => {
            const own = unit?.own, by = unit?.by, fill = !unit ? NONE : COLORS[own] ?? NEUTRAL;
            const [r, g, b] = bytes(fill);
            const { atlas, index } = pieces[i], [u] = (atlas === europe ? last[0] : last[1])[index], old = atlas.units[u];
            const changed = unit && (old?.own !== own || old?.by !== by) ? 255 : 0;
            fills.set([r, g, b, changed], i * 4);
            const mark = own === 'cz0' ? [...bytes(GRAY).slice(0, 3), 2] : by ? [...bytes(EDGES[by] ?? GRAY).slice(0, 3), 1] : [0, 0, 0, 0];
            marks.set(mark, i * 4);
        });
        this.fills.needsUpdate = this.marks.needsUpdate = true;
        if (flash) this.startFlash();
        this.lines();
    }

    startFlash() {
        cancelAnimationFrame(this.flashTimer);
        const started = performance.now(), step = now => {
            this.flashing.value = Math.max(0, 1 - (now - started) / 1100);
            this.view.redraw();
            if (this.flashing.value) this.flashTimer = requestAnimationFrame(step);
        };
        this.flashing.value = 1;
        this.flashTimer = requestAnimationFrame(step);
    }

    /** Borders between states, thinner lines inside one, and the colored band just inside each border of a main country */
    lines(detail = this.detail ?? 10) {
        this.detail = detail;
        const borders = [], status = [], inner = [], bands = [];
        for (const arc of this.arcs) {
            const a = this.units[arc.left], b = this.units[arc.right], u = a.unit, v = b.unit;
            if (!u && !v) continue;
            // Where the two files meet, a state that goes on in the other file draws no line, whatever its title there
            if (arc.seam && u?.own === v?.own) continue;
            if (a.atlas === b.atlas ? a.unit === b.unit : same(u, v)) {
                if (arc.inner && a.territory !== b.territory) inner.push(arc);
                continue;
            }
            if (u && v && u.own === v.own && u.title === v.title) { status.push(arc); continue; }
            borders.push(arc);
            if (u?.own === v?.own) continue;
            const smooth = COLORS[u?.own] || COLORS[v?.own] ? thin(arc.points, detail) : null;
            if (COLORS[u?.own]) bands.push({ points: smooth, width: 5, side: -1, color: bytes(EDGES[u.own], .95) });
            if (COLORS[v?.own]) bands.push({ points: smooth, width: 5, side: 1, color: bytes(EDGES[v.own], .95) });
        }
        this.borders.set(borders.map(a => ({ points: a.points, width: 1 })));
        this.status.set(status.map(a => ({ points: a.points, width: .9 })));
        this.inner.set(inner.map(a => ({ points: a.points, km: a.km, width: .9 })));
        this.bands.set(bands);
    }

    /** Before each frame: line widths for the zoom, and finer bands when close */
    update(time) {
        const { view } = this, k = view.scale;
        this.ground.update(view, time, this.renderer);
        const detail = 2 ** Math.round(Math.log2(8 / k));
        if (detail !== this.detail && this.year != null) this.lines(detail);
        const step = pixelStep(view);
        for (const m of [this.coast, this.lakeShores, this.inner, this.status, this.borders]) m.simplify(step);
        this.borders.u.uWiden.value = Math.min(.7, -.1 + k * .45);
        this.inner.u.uDash.value = 6.5 / k;
        const far = Math.min(1, Math.max(0, (Math.log(view.now.span) - Math.log(2500)) / (Math.log(12000) - Math.log(2500))));
        this.coast.u.uWiden.value = -.3 * far;
        this.bands.u.uWiden.value = -2 * far;
    }

    render() {
        this.renderer.render(this.scene, this.view.camera);
    }

    /**
     * Names for the pieces of land, as numbers from 1, drawn small: one number for each piece in `keyOf(i)`, or 0.
     * Returns the number in each cell of `size` pixels, top row first.
     */
    cells(keyOf, size) {
        const { view, renderer, target } = this, w = Math.ceil(view.width / size), h = Math.ceil(view.height / size);
        const data = this.keys.image.data;
        for (let i = 0; i < this.pieces.length; i++) {
            const k = keyOf(i);
            data[i * 4] = k & 255;
            data[i * 4 + 1] = k >> 8 & 255;
            data[i * 4 + 2] = 0;
            data[i * 4 + 3] = k ? 255 : 0;
        }
        this.keys.needsUpdate = true;
        if (target.width !== w || target.height !== h) target.setSize(w, h);
        const size0 = shared.uSize.value.clone();
        shared.uSize.value.set(w, h);
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(this.picture, view.camera);
        const pixels = new Uint8Array(w * h * 4);
        renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
        renderer.setRenderTarget(null);
        shared.uSize.value.copy(size0);
        const cells = new Int32Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = ((h - 1 - y) * w + x) * 4;
            cells[y * w + x] = pixels[i + 3] ? pixels[i] | pixels[i + 1] << 8 : 0;
        }
        return { cells, w, h };
    }

    /** The screen position of a point [longitude, latitude], or null beyond the horizon */
    toScreen(at) { return this.screenOf(vector(at)); }

    /** The same for a point of the globe given as a vector */
    screenOf(p) {
        const { view } = this;
        if (dot(p, view.eye) < 1) return null;
        const v = new THREE.Vector3(...p).project(view.camera);
        return [(v.x + 1) / 2 * view.width, (1 - v.y) / 2 * view.height];
    }

    /** The piece of land under a point of the canvas, with the spot as [longitude, latitude] */
    pick(x, y) {
        const p = this.view.pick(x, y);
        if (!p) return null;
        const lon = Math.atan2(p[0], p[2]) * 180 / Math.PI, lat = Math.asin(Math.max(-1, Math.min(1, p[1]))) * 180 / Math.PI;
        return { at: [lon, lat], ...this.at([lon, lat]) };
    }

    /** The number in the list of pieces of a region of either atlas */
    pieceOf({ atlas, region }) { return atlas === this.europe ? region : this.europe.regions.length + region; }

    /** The piece of land at [longitude, latitude]: its atlas and its number there, or atlas null at sea */
    at([lon, lat]) {
        const e = this.europe.at(project(lon, lat));
        if (e >= 0) return { atlas: this.europe, region: e };
        const w = this.world.at([lon, -lat]);
        return w >= 0 ? { atlas: this.world, region: w } : { atlas: null, region: -1 };
    }
}
