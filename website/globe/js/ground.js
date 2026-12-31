// The globe itself: sea with engraved shorelines, land with its hills, rivers and the borders of the year.
import * as THREE from '/eureka/vendor/three-0.188.0.min.js';
import { vector, unproject, smooth } from './geo.js';
import { SLOTS, sheet, select } from './relief.js';
import { inYear } from '/borders/js/geo.js';
import { Lines, bytes, rgb, shared } from './lines.js';
import { decode, prepareChart, triangles } from './chart.js';

const PAPER = '#efe7d6', SEA = '#d2dedb', LAND = '#f6eedd', INK = '#5d5347';
// The border map's colors, a little darker, because here they are thin bands like the ones on old hand-colored maps
const COUNTRY = { de: '#5f97de', dd: '#5f97de', pl: '#e0708f', cr: '#e0708f', ru: '#349b78', at: '#c4a92c', tr: '#b06d2e', ro: '#8872bd' };

// Every pixel finds its own spot on a perfect sphere, so the sea and the hills stay exact however large the triangles are
export const SPOT = /* glsl */`
    precision highp float;
    uniform vec3 uEye; uniform float uHeight, uPixel, uRatio; uniform vec2 uSize; uniform mat4 uFrame, uLens;
    const float PI = 3.141592653589793;
    // The ray from the eye through this pixel. Returns false if it misses the globe.
    bool spot(out vec3 p, out float miss, out vec3 ray) {
        vec4 view = uLens * vec4(gl_FragCoord.xy / uSize * 2. - 1., .5, 1.);
        ray = normalize(mat3(uFrame) * (view.xyz / view.w));
        float b = dot(uEye, ray), c = uHeight * (2. + uHeight);
        miss = b * b - c;
        if (miss < 0. || b > 0.) return false;
        p = uEye + ray * (c / (-b + sqrt(miss)));
        return true;
    }
    vec2 degrees_(vec3 p) { return vec2(atan(p.x, p.z), asin(clamp(p.y / length(p), -1., 1.))) * 180. / PI; }
    // 1 in the middle of a picture that covers part of the world, fading to 0 at its edges
    float within(vec2 at, vec4 box) {
        vec2 e = min(at - box.xy, box.zw - at);
        return smoothstep(0., 1.5, min(e.x, e.y));
    }
    vec2 uv(vec2 at, vec4 box) { return (at - box.xy) / (box.zw - box.xy); }`;

const SHORE = /* glsl */`
    // Lines beside the shore, spaced for the zoom and thinning out toward open water
    float engraved(float km, float gap, float px) {
        float n = km / gap, line = abs(fract(n) - .5) * gap / px;
        float w = mix(.62, .3, clamp(n / 9., 0., 1.)) * uRatio;
        return step(.5, n) * smoothstep(w + .6, w - .4, (.5 * gap / px) - line) * smoothstep(10., 1.5, n);
    }
    vec3 shoreline(vec3 color, vec3 ink, float km, float px, float slant) {
        float level = log2(max(px * 5.5 * uRatio, .35)), whole = floor(level), part = level - whole;
        float gap = exp2(whole);
        float lines = mix(engraved(km, gap, px), engraved(km, gap * 2., px), smoothstep(.55, 1., part));
        color = mix(color, ink, lines * .5 * smoothstep(.1, .3, slant));
        color *= 1. - .1 * exp(-km / (px * 26. * uRatio));
        return color;
    }`;

const seaShader = /* glsl */`${SPOT}${SHORE}
    uniform sampler2D uWorld, uEurope; uniform vec4 uWorldBox, uEuropeBox; uniform vec3 uPaper, uSea, uInk;
    float shore(vec2 at) {
        float v = texture2D(uWorld, uv(at, uWorldBox)).r, near = within(at, uEuropeBox);
        if (near > 0.) v = mix(v, texture2D(uEurope, uv(at, uEuropeBox)).r, near);
        return 800. * v * v;
    }
    void main() {
        vec3 p, ray; float miss;
        vec2 screen = gl_FragCoord.xy / uSize;
        vec3 paper = uPaper * (1.02 - .1 * length(screen - vec2(.45, .6)));
        bool hit = spot(p, miss, ray);
        if (!hit) {
            // A soft shadow around the edge of the globe
            float d = sqrt(max(0., dot(uEye, uEye) - pow(dot(uEye, ray), 2.))) - 1.;
            gl_FragColor = vec4(paper * (1. - .22 * exp(-max(d, 0.) * 26.)), 1.);
            return;
        }
        vec2 at = degrees_(p);
        float slant = max(-dot(normalize(p), ray), .08), px = uPixel * length(p - uEye) / slant * 6371.;
        vec3 color = uSea;
        float km = shore(at);
        color = shoreline(color, uInk, km, px, slant);
        // Meridians and parallels every ten degrees
        vec2 g = abs(fract(at / 10. + .5) - .5) * 10. * 111. * vec2(max(cos(at.y * PI / 180.), .02), 1.) / px;
        float grid = (abs(at.y) < 80.5 ? 1. - smoothstep(0., 1.1 * uRatio, g.x) : 0.) + 1. - smoothstep(0., 1.1 * uRatio, g.y);
        color = mix(color, uInk, .13 * min(grid, 1.));
        color *= mix(.72, 1.02, smoothstep(0., .75, -dot(normalize(p), ray)));
        gl_FragColor = vec4(mix(paper * .8, color, smoothstep(0., .006, miss)), 1.);
    }`;

const landShader = /* glsl */`${SPOT}
    #ifdef REGIONAL_SEA
        ${SHORE}
        uniform sampler2D uDistance;
        uniform vec3 uInk;
    #endif
    #ifdef LOCAL
        uniform vec4 uRegion;
        uniform float uOpacity;
    #endif
    uniform sampler2D uSheets[${SLOTS}];
    uniform vec4 uBounds[${SLOTS}];
    uniform float uBlend[${SLOTS}];
    float finer(float base, vec2 xy, sampler2D image, vec4 bounds, float amount) {
        if (amount <= 0.) return base;
        vec2 t = uv(xy, bounds);
        vec2 margin = min(t, 1. - t);
        float weight = smoothstep(0., .13, min(margin.x, margin.y));
        return mix(base, texture2D(image, t).r, amount * weight);
    }
    uniform sampler2D uWorld, uEurope, uAmerica; uniform vec4 uWorldBox, uEuropeBox, uAmericaBox; uniform vec3 uLand; uniform float uFlat; varying vec3 vAt;
    #ifdef TINT
        // The border map paints each piece of land in the color of its state, with stripes for an occupier
        // (alpha 1) or a lattice for contested land (alpha 2), and lightens land that just changed hands.
        varying vec4 vFill, vMark;
        uniform float uFlash;
        float stripe(float along, float half_) {
            float d = (.5 - abs(fract(along / (10. * uRatio)) - .5)) * 10. * uRatio * .7071;
            return clamp(half_ * uRatio + .5 - d, 0., 1.);
        }
    #endif
    void main() {
        vec3 p, ray; float miss;
        if (!spot(p, miss, ray) || distance(p, vAt) > .12) discard;
        vec2 at = degrees_(p);
        float hill = texture2D(uWorld, uv(at, uWorldBox)).r, e = within(at, uEuropeBox), a = within(at, uAmericaBox);
        if (e > 0.) hill = mix(hill, texture2D(uEurope, uv(at, uEuropeBox)).r, e);
        if (a > 0.) hill = mix(hill, texture2D(uAmerica, uv(at, uAmericaBox)).r, a);
        if (uFlat == 0. && uBlend[0] > 0. && abs(at.y) < 75.) {
            vec2 xy = vec2(at.x, degrees(asinh(tan(radians(at.y)))));
            // WebGL requires constant indices for the samplers.
            ${Array.from({ length: SLOTS }, (_, i) =>
                `hill = finer(hill, xy, uSheets[${i}], uBounds[${i}], uBlend[${i}]);`).join('\n')}
        }
        float h = (hill - .5) * 2. * (1. - uFlat);
        #ifdef TINT
            vec3 land = vFill.rgb;
            float kind = floor(vMark.a * 255. + .5);
            if (kind == 1.) land = mix(land, vMark.rgb, .72 * stripe(gl_FragCoord.x - gl_FragCoord.y, 1.3));
            if (kind == 2.) land = mix(land, vMark.rgb, max(stripe(gl_FragCoord.x - gl_FragCoord.y, .5), stripe(gl_FragCoord.x + gl_FragCoord.y, .5)));
        #else
            vec3 land = uLand;
        #endif
        vec3 color = land * (1. + .05 * max(h, 0.));
        color = mix(color, vec3(.52, .42, .3), clamp(-h * .75, 0., .62));
        #ifdef TINT
            color = mix(color, vec3(1., .988, .961), .7 * uFlash * vFill.a);
        #endif
        vec2 g = abs(fract(at / 10. + .5) - .5) * 10. * 111. * vec2(max(cos(at.y * PI / 180.), .02), 1.) / (uPixel * length(p - uEye) * 6371.);
        color = mix(color, vec3(.36, .33, .28), .07 * (1. - smoothstep(0., 1.1 * uRatio, min(g.x, g.y))));
        color *= mix(.74, 1., smoothstep(0., .75, -dot(normalize(p), ray)));
        float alpha = 1.;
        #ifdef LOCAL
            vec2 d = uv(at, uRegion);
            d = min(d, 1. - d);
            float feather = uRegion.z - uRegion.x > 6. ? .045 : .12;
            alpha = uOpacity * smoothstep(0., feather, min(d.x, d.y));
            #ifdef REGIONAL_SEA
                // Match the engraving on the world map until individual
                // distance samples would become visible at close range.
                float slant = max(-dot(normalize(p), ray), .08);
                float px = uPixel * length(p - uEye) / slant * 6371.;
                float v = texture2D(uDistance, uv(at, uRegion)).r;
                // Don't blend a stripe of paper into open sea along the
                // rectangle where both local ground and water fade out.
                if (uFlat == 0.) {
                    alpha *= 1. - smoothstep(.01, .05, v);
                } else {
                    float lines = smoothstep(.25, .8, px * uRatio) * smoothstep(0., .025, v);
                    color = mix(color, shoreline(color, uInk, 800. * v * v, px, slant), lines);
                }
            #endif
        #endif
        gl_FragColor = vec4(color, alpha);
    }`;

const image = (name, onLoad) => {
    const t = new THREE.TextureLoader().load(import.meta.resolve(`/globe/data/${name}.webp`), onLoad);
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    return t;
};

function mesh({ at, index }, material, order) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const m = new THREE.Mesh(geometry, material);
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
}

// The far side of the globe is dropped pixel by pixel: earcut doesn't promise which way a triangle faces.
// A flat triangle runs a little below the sphere, so only a wide gap means that it belongs to the far side.
const landVertex = `varying vec3 vAt;
    #ifdef TINT
        // Each piece of land reads its colors from two rows of texels, one texel for each piece
        attribute float area;
        uniform sampler2D uFills, uMarks;
        varying vec4 vFill, vMark;
    #endif
    void main() {
        vAt = position;
        #ifdef TINT
            ivec2 texel = ivec2(int(area) % TINT, int(area) / TINT);
            vFill = texelFetch(uFills, texel, 0);
            vMark = texelFetch(uMarks, texel, 0);
        #endif
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    }`;

function thin(points, km) {
    let last = points[0];
    return points.filter((p, i) => {
        if (i && i < points.length - 1 && 6371 * Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < km) return false;
        last = p;
        return true;
    });
}

async function mapFile(name, signal) {
    const r = await fetch(import.meta.resolve('/globe/data/' + name + '.json'), { signal });
    if (!r.ok) throw new Error(name + ' ' + r.status);
    return r;
}
const mapData = async name => (await mapFile(name)).json();

// Cache only the textures needed now, and let each arrive independently.
class Relief {
    constructor(redraw) {
        this.redraw = redraw;
        this.sheets = [];
        this.loading = 0;
        this.textures = new Array(SLOTS).fill(null);
        this.bounds = Array.from({ length: SLOTS }, () => new THREE.Vector4());
        this.blend = new Float32Array(SLOTS);
        this.uniforms = { uSheets: { value: this.textures }, uBounds: { value: this.bounds }, uBlend: { value: this.blend } };
        mapData('relief').then(data => {
            this.sheets = data.map(sheet);
            redraw();
        }).catch(error => console.warn('Local relief unavailable', error));
    }

    update(view, time) {
        const wanted = select(this.sheets, view.now);
        this.blend.fill(0);
        this.textures.fill(null);
        for (const { item } of wanted) {
            if (this.loading >= SLOTS) break;
            if (!item.texture) {
                this.loading++;
                item.texture = new THREE.TextureLoader().load(import.meta.resolve('/globe/data/relief-' + item.name + '.webp'), () => {
                    this.loading--;
                    item.loaded = performance.now();
                    this.redraw();
                }, undefined, () => {
                    this.loading--;
                    item.failed = true;
                    item.texture.dispose();
                    item.texture = null;
                    this.redraw();
                    console.warn('Local relief unavailable', item.name);
                });
                // The source is grayscale. One channel also keeps the GPU cache small.
                item.texture.format = THREE.RedFormat;
            }
        }
        // Keep the previous level under a finer sheet while it downloads
        // and fades in, without requesting extra files or using extra slots.
        const active = wanted.filter(w => w.item.loaded);
        if (active.length < SLOTS && wanted.some(w => !w.item.loaded || !view.calm && time - w.item.loaded < 280)) {
            const ready = this.sheets.filter(item => item.loaded && (view.calm || time - item.loaded >= 280));
            for (const w of select(ready, view.now)) {
                if (!active.some(a => a.item === w.item)) active.push(w);
                if (active.length === SLOTS) break;
            }
            active.sort((a, b) => b.item.resolution - a.item.resolution);
        }
        let slot = 0;
        for (const { item, alpha } of active) {
            const fade = view.calm ? 1 : smooth(0, 280, time - item.loaded);
            if (fade < 1) this.redraw();
            if (!fade) continue;
            this.textures[slot] = item.texture;
            this.bounds[slot].fromArray(item.box);
            this.blend[slot++] = alpha * fade;
        }
        for (const item of this.sheets) {
            if (!item.loaded || active.some(w => w.item === item)) continue;
            item.texture.dispose();
            item.texture = null;
            item.loaded = null;
        }
    }
}

// A closer hydrography layer replaces all the coarse ink in its window.
// Covering the old lines also lets a river change shape without doubling.
function waterways(scene, surface, { name, bounds, regional, level, osm, data }, redraw) {
    const { fill, banks, rivers, dense } = data;
    const region = new THREE.Vector4(...bounds), layers = [];
    const [w, s, e, n] = bounds;
    const cells = [];
    for (let x = w; x < e; x += .25) for (let y = s; y < n; y += .25) {
        cells.push([[x, y, .25, 0, 0, .25, -.25, 0, 0, -.25]]);
    }
    // Each finer chart covers the ink beneath it. The journey maps come
    // last so the estuaries and ferries keep their local detail.
    const order = !regional ? 4.7 : level === 'detail' ? 4.4 : 4.1;
    const areas = [mesh(triangles(cells, 1), surface(LAND, 0, region), order), mesh(fill, surface(SEA, 1, region), order + .1)];
    const distance = regional && osm ? image('sea-' + name, redraw) : null;
    if (distance) {
        distance.format = THREE.RedFormat;
        for (const { material } of areas) {
            material.defines.REGIONAL_SEA = 1;
            material.uniforms.uDistance = { value: distance };
            material.uniforms.uInk = { value: rgb('#4f6d70') };
        }
    }
    const ink = (paths, color, opacity, limit) => {
        if (!paths.a.length) return;
        const m = new Lines(paths, { order: order + .2, region, color });
        layers.push({ m, opacity, limit });
    };
    ink(banks, '#5e8186', .77, regional ? 4600 : 400);
    ink(rivers[2], '#547f8c', .95, regional ? 3200 : 450);
    ink(rivers[1], '#65909a', .9, regional ? 950 : 350);
    // Mountain catchments have thousands of short streams. Reveal those
    // later than the more widely spaced tributaries on the plains.
    ink(rivers[0], '#79969b', .70, regional ? 360 : dense ? 84 : 140);
    const objects = [...areas, ...layers.map(l => l.m)];
    scene.add(...objects);
    return {
        hide() {
            for (const m of objects) m.visible = false;
        },
        draw(alpha, span, scale) {
            for (const m of areas) {
                m.visible = true;
                m.material.uniforms.uOpacity.value = alpha;
            }
            // Limit density by screen space, especially on narrow phones.
            const width = Math.max(span, 720 / scale);
            for (const { m, opacity, limit } of layers) {
                m.u.uOpacity.value = alpha * opacity * (1 - smooth(limit * .48, limit, width));
                m.u.uWiden.value = -.32 * smooth(60, 210, width);
                m.visible = m.u.uOpacity.value > 0;
            }
        },
        dispose() {
            scene.remove(...objects);
            distance?.dispose();
            for (const m of objects) {
                m.geometry.dispose();
                m.material.dispose();
            }
        },
    };
}

class Water {
    constructor(scene, surface, redraw) {
        Object.assign(this, { scene, surface, redraw });
        this.regions = [];
        this.visible = new Set();
        this.recent = new Set();
        this.queue = Promise.resolve();
        mapData('water').then(data => {
            this.regions = data.map(sheet);
            redraw();
        }).catch(error => console.warn('Local waterways unavailable', error));
    }

    release(item) {
        this.recent.delete(item);
        clearTimeout(item.release);
        item.layer?.dispose();
        item.layer = item.data = item.release = null;
    }

    leave(item) {
        if (this.recent.has(item)) return;
        item.request?.abort();
        item.request = item.bytes = null;
        if (!item.layer && !item.data) return;
        if (!item.regional) return this.release(item);
        // Keep two charts for a quick return. A long pan should not retain
        // the geometry of every river it crossed.
        item.layer?.hide();
        this.recent.add(item);
        item.release = setTimeout(() => this.release(item), 5000);
        if (this.recent.size > 2) this.release(this.recent.values().next().value);
    }

    prepare(bytes) {
        if (this.worker === undefined) {
            try {
                this.worker = new Worker(new URL('./water-worker.js', import.meta.url), { type: 'module' });
            } catch {
                this.worker = null;
            }
        }
        if (!this.worker) return prepareChart(bytes);
        return new Promise((resolve, reject) => {
            this.worker.onmessage = ({ data }) => {
                this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null;
                if (data.error) reject(new Error(data.error));
                else resolve(data);
            };
            this.worker.onerror = this.worker.onmessageerror = () => {
                // A browser may support WebGL but block a module worker.
                this.worker.terminate();
                this.worker = null;
                resolve(null);
            };
            this.worker.postMessage(bytes, [bytes]);
        });
    }

    async load(item) {
        const request = item.request = new AbortController();
        try {
            const file = await mapFile('water-' + item.name, request.signal);
            const bytes = await file.arrayBuffer();
            if (request.signal.aborted) return;
            // Keep only one job in the worker. A canceled chart drops its
            // bytes immediately instead of delaying a later view.
            item.bytes = bytes;
            const job = this.queue.then(() => {
                if (request.signal.aborted) return;
                const pending = item.bytes;
                item.bytes = null;
                return this.prepare(pending);
            });
            // A broken chart must not stop subsequent jobs or leave the
            // previous geometry attached to the tail of the queue.
            this.queue = job.then(() => {}, () => {});
            const chart = await job;
            if (request.signal.aborted) return;
            item.request = null;
            item.data = chart;
            this.redraw();
        } catch (error) {
            if (request.signal.aborted) return;
            item.request = null;
            item.failed = true;
            this.redraw();
            console.warn('Waterways unavailable', item.name, error);
        }
    }

    update(view, time) {
        const wanted = select(this.regions, view.now);
        this.visible.clear();
        let osm = false;
        for (const item of this.regions) {
            const entry = wanted.find(w => w.item === item);
            if (!entry) {
                this.leave(item);
                continue;
            }
            if (this.recent.delete(item)) {
                clearTimeout(item.release);
                item.release = null;
            }
            if (!item.layer) {
                if (!item.data) {
                    if (!item.request) this.load(item);
                    continue;
                }
                item.layer = waterways(this.scene, this.surface, item, this.redraw);
                item.data = null; // The meshes now own the coordinates.
                item.loaded = time;
            }
            const fade = view.calm ? 1 : smooth(0, 300, time - item.loaded);
            if (fade < 1) this.redraw();
            item.layer.draw(entry.alpha * fade, view.now.span, view.scale);
            if (entry.alpha * fade > .42) this.visible.add(item.name);
            osm ||= item.osm;
        }
        return osm;
    }
}

export class Ground {
    /** The border map paints its own land and coasts, and leaves out the close waterways, which would cover them */
    constructor(scene, base, redraw, { land = true, coast = true, water = true, america = true } = {}) {
        this.scene = scene;
        this.redraw = redraw;
        const box = b => ({ value: new THREE.Vector4(...b) }), frame = { uFrame: { value: new THREE.Matrix4() }, uLens: { value: new THREE.Matrix4() } };
        this.frame = frame;
        const sea = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
            uniforms: {
                ...shared, ...frame, uWorld: { value: image('sea-world', redraw) }, uEurope: { value: image('sea-europe', redraw) },
                uWorldBox: box(base.sea.world), uEuropeBox: box(base.sea.europe), uPaper: { value: rgb(PAPER) }, uSea: { value: rgb(SEA) }, uInk: { value: rgb('#4f6d70') },
            },
            vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: seaShader, depthTest: false, depthWrite: false,
        }));
        sea.frustumCulled = false;
        sea.renderOrder = 0;
        this.relief = new Relief(redraw);
        const relief = { ...this.relief.uniforms, uWorld: { value: image('relief-world', redraw) }, uEurope: { value: image('relief-europe', redraw) }, uAmerica: { value: image('relief-america', redraw) },
            uWorldBox: box(base.relief.world), uEuropeBox: box(base.relief.europe), uAmericaBox: box(base.relief.america) };
        // `tint` gives the land the colors of the border map: { width, uniforms } with uFills, uMarks and uFlash
        const surface = (color, flat, region = null, tint = null) => new THREE.ShaderMaterial({
            defines: { ...region ? { LOCAL: 1 } : {}, ...tint ? { TINT: tint.width } : {} }, transparent: !!region, forceSinglePass: true,
            uniforms: { ...shared, ...frame, ...relief, uRegion: { value: region }, uOpacity: { value: 1 }, uLand: { value: rgb(color) }, uFlat: { value: flat }, ...tint?.uniforms },
            vertexShader: landVertex, fragmentShader: landShader,
            depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        });
        this.surface = surface;
        this.water = water ? new Water(scene, surface, redraw) : null;
        const line = list => decode(list, base.unit).map(vector);
        scene.add(sea, mesh(triangles(base.lakes, base.unit), surface(SEA, 1), 2));
        if (land) scene.add(mesh(triangles(base.land, base.unit), surface(LAND, 0), 1));
        this.coast = coast ? new Lines(base.coast.map(l => ({ points: line(l), width: 1.1 })), { order: 4, color: INK }) : null;
        if (coast) scene.add(this.coast);
        scene.add(new Lines(base.shores.map(l => ({ points: line(l), width: .9 })), { order: 4, color: '#4f6d70', opacity: .8 }));
        this.rivers = base.rivers.map(({ width, lines }) => {
            const m = new Lines(lines.map(l => ({ points: line(l), width: [0, .9, 1.2, 1.7][width] })), { order: 3, color: '#6f97a3', opacity: .9 });
            scene.add(m);
            return m;
        });
        this.america = !america ? [] : base.america.map(({ from, lines }) => {
            const m = new Lines(lines.map(l => { const points = line(l); let d = 0; return { points, km: points.map((p, i) => i ? d += 6371 * Math.hypot(...p.map((v, k) => v - points[i - 1][k])) : 0), width: 1.1 }; }),
                { order: 5, color: '#7b6a55', opacity: .8, pattern: 1 });
            scene.add(m);
            return { from, mesh: m };
        });
        this.bands = new Lines([], { order: 5, own: true, pattern: 3 });
        this.borders = new Lines([], { order: 6, color: '#5a4c3e', opacity: .75 });
        scene.add(this.bands, this.borders);
        this.when = null;
    }

    /** Europe's borders come from the border map, whose lines are kept in its own projection, in tenths of a kilometer with y pointing up */
    europe(map, story) {
        this.names = story.names;
        this.arcs = map.arcs.map((deltas, i) => {
            const points = [];
            for (let k = 0, x = 0, y = 0; k < deltas.length; k += 2) points.push(vector(unproject((x += deltas[k]) / 10, -(y += deltas[k + 1]) / 10)));
            return { points, left: map.sides[2 * i], right: map.sides[2 * i + 1] };
        });
        this.owners = year => map.regions.map(({ h }) => {
            let at = 0;
            while (at + 3 < h.length && h[at + 3] <= year - 1700) at += 3;
            return map.units[h[at + 1]]?.[0];
        });
        const year = this.when;
        this.when = null;
        if (year != null) this.year(year);
    }

    name(code, year) { return this.names && inYear(this.names[code], year); }

    /** `detail` is the least distance in kilometers between two points of a colored band. A band beside a wriggling line would fray. */
    year(year, detail = this.detail ?? 10) {
        if (year === this.when && detail === this.detail) return;
        this.when = year;
        this.detail = detail;
        for (const { from, mesh } of this.america) mesh.visible = year >= from;
        if (!this.arcs) return;
        const owner = this.owners(year), bands = [], lines = [];
        for (const { points, left, right } of this.arcs) {
            const a = owner[left], b = owner[right];
            if (left < 0 || right < 0 || a === b) continue;
            lines.push({ points, width: 1.1 });
            const smooth = thin(points, detail);
            if (COUNTRY[a]) bands.push({ points: smooth, width: 6, side: -1, color: bytes(COUNTRY[a], .6) });
            if (COUNTRY[b]) bands.push({ points: smooth, width: 6, side: 1, color: bytes(COUNTRY[b], .6) });
        }
        this.bands.set(bands);
        this.borders.set(lines);
        this.redraw();
    }

    /** From far away the lines grow finer. Small rivers and Europe's borders wait until the view is close enough. */
    update(view, time) {
        const { camera, now: { span }, scale } = view;
        this.relief.update(view, time);
        this.osm = this.water?.update(view, time) ?? false;
        this.detailed = this.relief.blend.some(weight => weight > 0) || Boolean(this.water?.regions.some(r => r.layer && !r.release));
        const far = smooth(Math.log(2500), Math.log(12000), Math.log(span));
        if (this.coast) {
            this.coast.u.uWiden.value = -.55 * far;
            this.coast.u.uOpacity.value = .85 - .3 * far;
        }
        // Leave the fine outline in place when the colored edges would
        // cover the ridge or river that forms the boundary.
        const close = 1 - smooth(35, 210, span);
        const borders = 1 - smooth(Math.log(4800), Math.log(8500), Math.log(span));
        this.bands.u.uWiden.value = -3.5 * close;
        this.bands.u.uOpacity.value = borders * (1 - .45 * close);
        this.borders.u.uOpacity.value = .75 * borders;
        this.frame.uFrame.value.copy(camera.matrixWorld);
        this.frame.uLens.value.copy(camera.projectionMatrixInverse);
        this.year(this.when, 2 ** Math.round(Math.log2(11 / scale)));
        this.rivers.forEach((m, i) => { m.visible = span < [900, 3200, 9000][i]; });
        for (const { mesh } of this.america) mesh.u.uDash.value = 2 ** Math.round(Math.log2(10 / scale));
    }
}
