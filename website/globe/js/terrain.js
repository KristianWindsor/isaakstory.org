// The hills of the globe at the detail the screen can show. The shaded sheets of relief.json are baked into
// the square tiles of a Web Mercator quadtree (see Tiles in relief.js), which wait in one large texture, the
// atlas. The land shader finds a pixel's tile through a small table, which holds a window of 64 × 64 tiles
// around the view at each level. So any number of sheets can show at once, every part of the view gets the
// same detail, and a pixel reads two textures however many sheets lie under it.
import * as THREE from '/eureka/vendor/three-0.188.0.min.js';
import { smooth } from './geo.js';
import { shared } from './lines.js';
import { TILE, Tiles, tileBox, mercator, sheet } from './relief.js';

export const WINDOW = 64, LEVELS = 10;
const SLOT = TILE + 2; // one texel of the neighbors on each side, so that filtering shows no seams
const NONE = 255;
const SHEETS = 12; // sheets held on the GPU at once, about 7 MB each
const KEEP = 4; // of those, sheets kept after use for a quick return
const ROOM = .7; // the share of the atlas that one view may fill
const FINER = 3; // levels of finer tiles that stand in while coarser ones are baked
const HURRY = .0015; // views per millisecond: moving faster, the globe downloads nothing new
const LOADS = 6; // downloads at once
const FADE = 250; // milliseconds in which a new tile fades in

// The background maps as the land shader reads them. Needs within() and uv() from SPOT.
export const BASE = /* glsl */`
    uniform sampler2D uWorld, uEurope, uAmerica; uniform vec4 uWorldBox, uEuropeBox, uAmericaBox;
    float base(vec2 at) {
        float hill = texture2D(uWorld, uv(at, uWorldBox)).r, e = within(at, uEuropeBox), a = within(at, uAmericaBox);
        if (e > 0.) hill = mix(hill, texture2D(uEurope, uv(at, uEuropeBox)).r, e);
        if (a > 0.) hill = mix(hill, texture2D(uAmerica, uv(at, uAmericaBox)).r, a);
        return hill;
    }`;

// The land shader's part, after BASE. relief() returns the shade of the hills at `at` (longitude and
// latitude), where `merc` is the Mercator y and `px` the kilometers one pixel covers.
export const TERRAIN = /* glsl */`
    // uLevels: the lowest and highest level a pixel may ask for, the last level of the table, and the
    // width of the atlas, which is 0 while no tile has been baked. uBias as in Tiles.plan().
    uniform sampler2D uAtlas, uPage; uniform vec4 uLevels; uniform vec2 uOrigin[${LEVELS}]; uniform float uBias;
    float tileShade(vec4 entry, vec2 n) {
        vec2 slot = floor(entry.rg * 255. + .5), local = fract(n * exp2(floor(entry.b * 255. + .5)));
        return texture2D(uAtlas, (slot * ${SLOT}. + 1. + local * ${TILE}.) / uLevels.w).r;
    }
    // The texel of the table for a level, or x = -1 outside its window
    ivec2 cellAt(float z, vec2 n) {
        int w = int(z - uLevels.x);
        float k = exp2(z);
        vec2 cell = floor(n * k) - uOrigin[w];
        cell.x = mod(cell.x, k);
        if (cell.x >= ${WINDOW}. || cell.y < 0. || cell.y >= ${WINDOW}.) return ivec2(-1);
        return ivec2(w * ${WINDOW} + int(cell.x), int(cell.y));
    }
    float relief(vec2 at, float merc, float px) {
        if (uLevels.w == 0. || abs(at.y) > 80.) return base(at);
        // The level whose texels match the pixel, as in Tiles.plan() in relief.js
        float size = px / (111.195 * cos(radians(at.y)));
        float z = clamp(floor(log2(360. / (${TILE}. * size)) + uBias + .5), uLevels.x, uLevels.y);
        vec2 n = vec2(at.x + 180., merc + 180.) / 360.;
        ivec2 cell = cellAt(z, n);
        vec4 entry = cell.x < 0 ? vec4(1.) : texelFetch(uPage, cell, 0);
        // Zooming out, finer tiles stand in until the tiles of this level are baked
        for (int k = 1; k <= ${FINER}; k++) {
            float level = entry.b == 1. ? -1. : floor(entry.b * 255. + .5);
            if (level >= z || z + float(k) > uLevels.z) break;
            ivec2 finer = cellAt(z + float(k), n);
            if (finer.x < 0) break;
            vec4 other = texelFetch(uPage, finer, 0);
            if (other.b < 1. && floor(other.b * 255. + .5) > level) { entry = other; cell = finer; }
        }
        if (entry.b == 1.) return base(at);
        float shade = tileShade(entry, n);
        if (entry.a < 1.) {
            // A new tile fades in over what was there before
            vec4 under = texelFetch(uPage, cell + ivec2(0, ${WINDOW}), 0);
            shade = mix(under.b == 1. ? base(at) : tileShade(under, n), shade, entry.a);
        }
        return shade;
    }`;

// Tiles are drawn in batches straight into the atlas: `position` in texels of the atlas, `place` in mercator degrees
const bakeVertex = /* glsl */`
    attribute vec2 place;
    varying vec2 vXY;
    void main() {
        vXY = place;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`;
const BATCH = 64; // tiles baked in one frame at most
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];

function quads(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BATCH * 18), 3));
    geometry.setAttribute('place', new THREE.BufferAttribute(new Float32Array(BATCH * 12), 2));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.filled = 0;
    return mesh;
}

/** Add a rectangle of the atlas, [x0, y0, x1, y1] in texels, showing `area` in mercator degrees */
function push(mesh, rect, area) {
    const p = mesh.geometry.attributes.position.array, q = mesh.geometry.attributes.place.array;
    CORNERS.forEach(([u, v], k) => {
        const i = mesh.filled * 6 + k;
        p.set([rect[u * 2], rect[v * 2 + 1], 0], i * 3);
        q.set([area[u * 2], area[v * 2 + 1]], i * 2);
    });
    mesh.filled++;
}

function finish(mesh) {
    const { position, place } = mesh.geometry.attributes;
    position.needsUpdate = place.needsUpdate = true;
    position.clearUpdateRanges();
    place.clearUpdateRanges();
    position.addUpdateRange(0, mesh.filled * 18);
    place.addUpdateRange(0, mesh.filled * 12);
    mesh.geometry.setDrawRange(0, mesh.filled * 6);
    mesh.visible = mesh.filled > 0;
}

export class Terrain {
    /** `background`: the uniforms of BASE, which the land shader shares */
    constructor(redraw, background) {
        this.redraw = redraw;
        this.background = background;
        this.tiles = null;
        this.resident = new Map(); // tile key → the tile, with its slot in the atlas and when it was baked and used
        this.frame = 0;
        this.loading = 0;
        this.version = 0; // counts changes to the baked tiles
        this.used = false; // whether the view shows any sheet
        this.page = new THREE.DataTexture(new Uint8Array(WINDOW * LEVELS * WINDOW * 2 * 4), WINDOW * LEVELS, WINDOW * 2);
        this.page.magFilter = this.page.minFilter = THREE.NearestFilter;
        this.uniforms = {
            uAtlas: { value: null }, uPage: { value: this.page }, uLevels: { value: new THREE.Vector4() }, uBias: { value: 0 },
            uOrigin: { value: Array.from({ length: LEVELS }, () => new THREE.Vector2()) },
        };
        fetch(import.meta.resolve('/globe/data/relief.json')).then(r => {
            if (!r.ok) throw new Error('relief ' + r.status);
            return r.json();
        }).then(data => {
            this.tiles = new Tiles(data.map(sheet));
            redraw();
        }).catch(error => console.warn('Local relief unavailable', error));
    }

    /** Make the atlas, and the meshes that draw into it */
    attach(renderer) {
        if (this.renderer) return;
        this.renderer = renderer;
        const size = renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048;
        this.columns = Math.floor(size / SLOT);
        this.atlas = new THREE.WebGLRenderTarget(size, size, {
            format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false,
            generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        });
        this.uniforms.uAtlas.value = this.atlas.texture;
        this.camera = new THREE.OrthographicCamera(0, size, size, 0, -1, 1);
        this.scene = new THREE.Scene();
        this.backdrop = quads(new THREE.ShaderMaterial({
            uniforms: this.background, vertexShader: bakeVertex, depthTest: false, depthWrite: false,
            fragmentShader: /* glsl */`precision highp float;
                varying vec2 vXY;
                float within(vec2 at, vec4 box) {
                    vec2 e = min(at - box.xy, box.zw - at);
                    return smoothstep(0., 1.5, min(e.x, e.y));
                }
                vec2 uv(vec2 at, vec4 box) { return (at - box.xy) / (box.zw - box.xy); }
                ${BASE}
                void main() { gl_FragColor = vec4(base(vec2(vXY.x, degrees(atan(sinh(radians(vXY.y)))))), 0., 0., 1.); }`,
        }));
        this.scene.add(this.backdrop);
        this.layers = [];
        this.reset();
        // The atlas is lost with the GPU's memory
        renderer.domElement.addEventListener('webglcontextrestored', () => this.reset());
    }

    /** A mesh for the parts of one sheet in a batch */
    layer(i) {
        if (!this.layers[i]) {
            const mesh = quads(new THREE.ShaderMaterial({
                uniforms: { uImage: { value: null }, uBox: { value: new THREE.Vector4() }, uFeather: { value: .13 }, uFade: { value: new THREE.Vector4() } },
                vertexShader: bakeVertex, transparent: true, depthTest: false, depthWrite: false,
                // A sheet fades out toward its edges over the coarser ones beneath it, as the land shader did when
                // it read the sheets itself. The image is stored as decoded, top row first.
                fragmentShader: /* glsl */`precision highp float;
                    varying vec2 vXY; uniform sampler2D uImage; uniform vec4 uBox, uFade; uniform float uFeather;
                    void main() {
                        // uFade is 0 for an edge at the date line, which doesn't fade
                        vec2 t = (vXY - uBox.xy) / (uBox.zw - uBox.xy), m = min(mix(vec2(1.), t, uFade.xy), mix(vec2(1.), 1. - t, uFade.zw));
                        gl_FragColor = vec4(texture2D(uImage, vec2(t.x, 1. - t.y)).r, 0., 0., smoothstep(0., uFeather, min(m.x, m.y)));
                    }`,
            }));
            this.scene.add(mesh);
            this.layers[i] = mesh;
        }
        return this.layers[i];
    }

    reset() {
        for (const item of this.tiles?.sheets ?? []) this.drop(item);
        this.resident.clear();
        this.free = Array.from({ length: this.columns ** 2 }, (_, i) => i).reverse();
        this.shown = this.drawn = null;
        this.version++;
        this.redraw();
    }

    /** Points across the free part of the screen, about 36 pixels apart, with the size of a pixel there */
    sample(view) {
        const { free, eye } = view, points = [], pixel = shared.uPixel.value;
        const nx = Math.ceil(free.width / 36) + 1, ny = Math.ceil(free.height / 36) + 1;
        const cx = free.x + free.width / 2, cy = free.y + free.height / 2, reach = Math.hypot(free.width, free.height) / 2;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
            const sx = free.x + free.width * i / (nx - 1), sy = free.y + free.height * j / (ny - 1), p = view.pick(sx, sy);
            if (!p) continue;
            const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], far = Math.hypot(...d);
            const slant = Math.max(-(p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / far, .08);
            const lat = Math.asin(Math.max(-1, Math.min(1, p[1]))) * 180 / Math.PI;
            if (Math.abs(lat) > 80) continue;
            // As in the land shader: between the size across the line of sight and the longer one along it
            const km = pixel * far * 6371 / Math.sqrt(slant);
            points.push({
                x: Math.atan2(p[0], p[2]) * 180 / Math.PI, y: mercator(lat), size: km / (111.195 * Math.cos(lat * Math.PI / 180)),
                weight: 2 - Math.hypot(sx - cx, sy - cy) / reach,
            });
        }
        return points;
    }

    /** A worker that decodes the sheets, or null where the browser has none that can */
    worker() {
        if (this.decoder !== undefined) return this.decoder;
        this.decoder = null;
        this.jobs = new Map();
        if (typeof OffscreenCanvas === 'undefined') return null;
        try {
            this.decoder = new Worker(new URL('./relief-worker.js', import.meta.url), { type: 'module' });
        } catch {
            return null;
        }
        this.decoder.onmessage = ({ data: { id, width, height, gray, error } }) => {
            const job = this.jobs.get(id);
            this.jobs.delete(id);
            if (!job) return;
            if (error) {
                // A browser that can't decode in a worker decodes on the page from now on
                console.warn('Relief decoded on the page:', error);
                this.retire();
                return this.decode(job.blob).then(job.resolve, job.reject);
            }
            // DataTextures are stored as given, top row first
            const texture = new THREE.DataTexture(gray, width, height, THREE.RedFormat, THREE.UnsignedByteType);
            texture.unpackAlignment = 1;
            // Once on the GPU, the page needs no copy: a lost context starts over with new downloads
            texture.onUpdate = () => { texture.image.data = null; };
            job.resolve(texture);
        };
        // A browser may block the worker: decode here instead
        this.decoder.onerror = () => this.retire();
        return this.decoder;
    }

    retire() {
        this.decoder?.terminate();
        this.decoder = null;
        const jobs = [...this.jobs.values()];
        this.jobs.clear();
        for (const job of jobs) this.decode(job.blob).then(job.resolve, job.reject);
    }

    /** A sheet's image as a texture of one channel, which keeps the GPU's copy small, top row first */
    decode(blob) {
        const worker = this.worker();
        if (worker) return blob.arrayBuffer().then(bytes => new Promise((resolve, reject) => {
            const id = this.job = (this.job ?? 0) + 1;
            this.jobs.set(id, { blob, resolve, reject });
            worker.postMessage({ id, bytes }, [bytes]);
        }));
        return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then(bitmap => {
            const texture = new THREE.Texture(bitmap);
            texture.format = THREE.RedFormat;
            texture.flipY = false;
            texture.onUpdate = () => bitmap.close();
            return texture;
        });
    }

    load(item) {
        const request = item.request = new AbortController();
        this.loading++;
        fetch(import.meta.resolve(`/globe/data/relief-${item.name}.webp`), { signal: request.signal })
            .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
            .then(blob => this.decode(blob))
            .then(texture => {
                if (request.signal.aborted) return texture.dispose();
                texture.generateMipmaps = true;
                texture.minFilter = THREE.LinearMipmapLinearFilter;
                texture.magFilter = THREE.LinearFilter;
                texture.needsUpdate = true;
                item.texture = texture;
            })
            .catch(error => {
                if (request.signal.aborted) return;
                item.failed = true;
                this.tiles.forget();
                this.shown = null;
                console.warn('Local relief unavailable', item.name, error);
            })
            .finally(() => {
                this.loading--;
                if (item.request === request) item.request = null;
                this.redraw();
            });
    }

    drop(item) {
        item.request?.abort();
        item.request = null;
        item.texture?.dispose();
        item.texture = null;
    }

    /** A free place in the atlas, or the place of the tile used longest ago */
    claim() {
        const slot = this.free.pop();
        if (slot !== undefined) return slot;
        let oldest = null;
        for (const t of this.resident.values()) if (t.used < this.frame && (!oldest || t.used < oldest.used)) oldest = t;
        if (!oldest) return undefined;
        this.resident.delete(oldest.key);
        return oldest.slot;
    }

    /** Draw tiles into the atlas in one pass: the background of each, then the sheets, coarsest first */
    bake(batch, time) {
        const { renderer } = this, sheets = new Map();
        this.backdrop.filled = 0;
        for (const { tile, sources, slot } of batch) {
            const [w, s, e, n] = tileBox(tile.z, tile.x, tile.y), pad = (e - w) / TILE, box = [w - pad, s - pad, e + pad, n + pad];
            const col = slot % this.columns, row = Math.floor(slot / this.columns), x = col * SLOT, y = row * SLOT;
            const texel = ([a, b, c, d]) => [x + (a - box[0]) / (box[2] - box[0]) * SLOT, y + (b - box[1]) / (box[3] - box[1]) * SLOT,
                x + (c - box[0]) / (box[2] - box[0]) * SLOT, y + (d - box[1]) / (box[3] - box[1]) * SLOT];
            push(this.backdrop, [x, y, x + SLOT, y + SLOT], box);
            for (const item of sources) {
                // Only the part over the tile, so that it stays inside the tile's place in the atlas. At the date
                // line the edge of the sheet carries on into the tile's border.
                const b = item.box, west = item.fade[0] ? b[0] : -Infinity, east = item.fade[2] ? b[2] : Infinity;
                const area = [Math.max(west, box[0]), Math.max(b[1], box[1]), Math.min(east, box[2]), Math.min(b[3], box[3])];
                if (area[0] >= area[2] || area[1] >= area[3]) continue;
                if (!sheets.has(item)) sheets.set(item, []);
                sheets.get(item).push([texel(area), area]);
            }
            // A tile fades in over coarser ones, but not over finer ones that stood in for it
            const finer = [...this.resident.values()].some(r => r.z > tile.z && r.x >> (r.z - tile.z) === tile.x && r.y >> (r.z - tile.z) === tile.y);
            this.resident.set(tile.key, { ...tile, slot, col, row, baked: finer ? -Infinity : time, used: this.frame });
        }
        finish(this.backdrop);
        // Every tile lists its sheets coarsest first, so one order for all of them keeps each tile's order
        const order = [...sheets.keys()].sort((a, b) => b.resolution - a.resolution || (a.name < b.name ? -1 : 1));
        for (const mesh of this.layers) mesh.visible = false;
        order.forEach((item, i) => {
            const mesh = this.layer(i), u = mesh.material.uniforms;
            mesh.filled = 0;
            for (const [rect, area] of sheets.get(item)) push(mesh, rect, area);
            finish(mesh);
            mesh.renderOrder = i + 1;
            u.uImage.value = item.texture;
            u.uBox.value.fromArray(item.box);
            u.uFeather.value = item.feather;
            u.uFade.value.fromArray(item.fade);
        });
        const autoClear = renderer.autoClear, target = renderer.getRenderTarget();
        renderer.autoClear = false;
        renderer.setRenderTarget(this.atlas);
        renderer.render(this.scene, this.camera);
        renderer.setRenderTarget(target);
        renderer.autoClear = autoClear;
        this.version++;
    }

    update(view, time, renderer) {
        this.frame++;
        if (!this.tiles || !renderer) return;
        this.attach(renderer);
        // The same view needs the same tiles
        const { lon, lat, span, tilt } = view.now, f = view.free, key = [lon, lat, span, tilt, f.x, f.y, f.width, f.height, shared.uPixel.value].join();
        if (this.shown?.key !== key) this.shown = { key, ...this.tiles.plan(this.sample(view), Math.floor(ROOM * this.columns ** 2)) };
        const { tiles, low, high, bias } = this.shown;
        this.used = tiles.length > 0;
        this.uniforms.uBias.value = bias;
        // A flight or a fast swipe would download the sheets of every view on the way. Wait until it slows.
        const last = this.last, moved = last ? Math.abs(Math.log(span / last.span)) + Math.hypot(((lon - last.lon + 540) % 360 - 180) * Math.cos(lat * Math.PI / 180), lat - last.lat) * 111.195 / span : 0;
        const hurry = last && time > last.time && moved / (time - last.time) > HURRY;
        this.last = { lon, lat, span, time };
        if (hurry) {
            clearTimeout(this.settle);
            this.settle = setTimeout(this.redraw, 150);
        }
        // The sheets that the most wanted tiles still need, up to what the GPU may hold
        const wanted = new Set(), waiting = [];
        for (const t of tiles) {
            const r = this.resident.get(t.key);
            if (r) { r.used = this.frame; continue; }
            const sources = this.tiles.sources(t.z, t.x, t.y);
            if (!sources) continue;
            const extra = sources.filter(s => !wanted.has(s));
            if (wanted.size + extra.length > SHEETS && waiting.length) continue;
            for (const s of extra) wanted.add(s);
            waiting.push({ tile: t, sources });
        }
        for (const item of wanted) {
            item.wanted = time;
            if (!hurry && !item.texture && !item.request && !item.failed && this.loading < LOADS) this.load(item);
        }
        // Bake the most wanted tiles whose sheets have all arrived
        const batch = [];
        for (const { tile, sources } of waiting) {
            if (batch.length === BATCH) break;
            if (sources.some(s => !s.texture && !s.failed)) continue;
            const slot = this.claim();
            if (slot === undefined) break;
            batch.push({ tile, sources: sources.filter(s => s.texture), slot });
        }
        if (batch.length) {
            this.bake(batch, time);
            // Come back for the tiles that wait, once these have made room for their sheets
            if (tiles.some(t => !this.resident.has(t.key))) this.redraw();
        }
        // Let go of the sheets that no tile waits for, keeping the few used last if there is room
        const idle = this.tiles.sheets.filter(s => (s.texture || s.request) && !wanted.has(s));
        for (const item of idle) if (item.request) this.drop(item);
        const kept = idle.filter(s => s.texture).sort((a, b) => b.wanted - a.wanted);
        for (const item of kept.slice(Math.max(0, Math.min(KEEP, SHEETS - wanted.size)))) this.drop(item);
        this.table(view, low, high, time);
    }

    /** Fill the table: at each level, a cell names the finest baked tile of that level or coarser */
    table(view, low, high, time) {
        const top = Math.min(high + FINER, low + LEVELS - 1);
        const data = this.page.image.data, origins = this.uniforms.uOrigin.value, row = WINDOW * LEVELS * 4;
        const cx = (view.now.lon + 180) / 360, cy = (mercator(Math.max(-85, Math.min(85, view.now.lat))) + 180) / 360;
        const corner = Array.from({ length: LEVELS }, (_, w) => {
            const k = 2 ** (low + w);
            return [k <= WINDOW ? 0 : Math.floor(cx * k) - WINDOW / 2, k <= WINDOW ? 0 : Math.floor(cy * k) - WINDOW / 2];
        });
        // Unchanged unless a window moved, a tile came or went, or one is still fading in
        const state = [low, high, this.version, ...corner.flat()].join();
        if (state === this.drawn) return;
        corner.forEach(([x, y], w) => origins[w].set(x, y));
        data.fill(NONE);
        let fading = false;
        // Coarsest first, so that the finer tiles write over them
        for (const t of [...this.resident.values()].sort((a, b) => a.z - b.z)) {
            const alpha = view.calm ? 255 : Math.round(255 * smooth(0, FADE, time - t.baked));
            if (alpha < 255) fading = true;
            for (let z = Math.max(low, t.z); z <= top; z++) {
                const w = z - low, k = 2 ** z, span = 2 ** (z - t.z), o = origins[w];
                const y0 = Math.max(0, t.y * span - o.y), y1 = Math.min(WINDOW, (t.y + 1) * span - o.y);
                if (y0 >= y1) continue;
                for (let c = 0; c < Math.min(WINDOW, k); c++) {
                    if (Math.floor((((o.x + c) % k) + k) % k / span) !== t.x) continue;
                    for (let y = y0; y < y1; y++) {
                        const at = y * row + (w * WINDOW + c) * 4;
                        if (alpha < 255) data.copyWithin(at + WINDOW * row, at, at + 4);
                        data[at] = t.col;
                        data[at + 1] = t.row;
                        data[at + 2] = t.z;
                        data[at + 3] = alpha;
                    }
                }
            }
        }
        this.page.needsUpdate = true;
        this.uniforms.uLevels.value.set(low, Math.min(high, top), top, this.resident.size ? this.atlas.width : 0);
        this.drawn = fading ? null : state;
        if (fading) this.redraw();
    }
}
