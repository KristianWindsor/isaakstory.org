// The globe itself: sea with engraved shorelines, land with its hills, rivers and the borders of the year.
import * as THREE from '/eureka/vendor/three-0.188.0.min.js';
import { vector, unproject, smooth } from './geo.js';
import { inYear } from '/borders/js/geo.js';
import { Lines, bytes, rgb, shared } from './lines.js';

const PAPER = '#efe7d6', SEA = '#d2dedb', LAND = '#f6eedd', INK = '#5d5347';
// The border map's colors, a little darker, because here they are thin bands like the ones on old hand-colored maps
const COUNTRY = { de: '#5f97de', dd: '#5f97de', pl: '#e0708f', cr: '#e0708f', ru: '#349b78', at: '#c4a92c', tr: '#b06d2e', ro: '#8872bd' };

// Every pixel finds its own spot on a perfect sphere, so the sea and the hills stay exact however large the triangles are
const SPOT = /* glsl */`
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

const seaShader = /* glsl */`${SPOT}
    uniform sampler2D uWorld, uEurope; uniform vec4 uWorldBox, uEuropeBox; uniform vec3 uPaper, uSea, uInk;
    float shore(vec2 at) {
        float v = texture2D(uWorld, uv(at, uWorldBox)).r, near = within(at, uEuropeBox);
        if (near > 0.) v = mix(v, texture2D(uEurope, uv(at, uEuropeBox)).r, near);
        return 800. * v * v;
    }
    // Lines beside the shore, spaced for the zoom and thinning out toward open water
    float engraved(float km, float gap, float px) {
        float n = km / gap, line = abs(fract(n) - .5) * gap / px;
        float w = mix(.62, .3, clamp(n / 9., 0., 1.)) * uRatio;
        return step(.5, n) * smoothstep(w + .6, w - .4, (.5 * gap / px) - line) * smoothstep(10., 1.5, n);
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
        float level = log2(max(px * 5.5 * uRatio, .35)), whole = floor(level), part = level - whole;
        float gap = exp2(whole);
        float lines = mix(engraved(km, gap, px), engraved(km, gap * 2., px), smoothstep(.55, 1., part));
        color = mix(color, uInk, lines * .5 * smoothstep(.1, .3, slant));
        color *= 1. - .1 * exp(-km / (px * 26. * uRatio));
        // Meridians and parallels every ten degrees
        vec2 g = abs(fract(at / 10. + .5) - .5) * 10. * 111. * vec2(max(cos(at.y * PI / 180.), .02), 1.) / px;
        float grid = (abs(at.y) < 80.5 ? 1. - smoothstep(0., 1.1 * uRatio, g.x) : 0.) + 1. - smoothstep(0., 1.1 * uRatio, g.y);
        color = mix(color, uInk, .13 * min(grid, 1.));
        color *= mix(.72, 1.02, smoothstep(0., .75, -dot(normalize(p), ray)));
        gl_FragColor = vec4(mix(paper * .8, color, smoothstep(0., .006, miss)), 1.);
    }`;

const landShader = /* glsl */`${SPOT}
    uniform sampler2D uWorld, uEurope, uAmerica; uniform vec4 uWorldBox, uEuropeBox, uAmericaBox; uniform vec3 uLand; uniform float uFlat; varying vec3 vAt;
    void main() {
        vec3 p, ray; float miss;
        if (!spot(p, miss, ray) || distance(p, vAt) > .12) discard;
        vec2 at = degrees_(p);
        float hill = texture2D(uWorld, uv(at, uWorldBox)).r, e = within(at, uEuropeBox), a = within(at, uAmericaBox);
        if (e > 0.) hill = mix(hill, texture2D(uEurope, uv(at, uEuropeBox)).r, e);
        if (a > 0.) hill = mix(hill, texture2D(uAmerica, uv(at, uAmericaBox)).r, a);
        float h = (hill - .5) * 2. * (1. - uFlat);
        vec3 color = uLand * (1. + .05 * max(h, 0.));
        color = mix(color, vec3(.52, .42, .3), clamp(-h * .75, 0., .62));
        vec2 g = abs(fract(at / 10. + .5) - .5) * 10. * 111. * vec2(max(cos(at.y * PI / 180.), .02), 1.) / (uPixel * length(p - uEye) * 6371.);
        color = mix(color, vec3(.36, .33, .28), .07 * (1. - smoothstep(0., 1.1 * uRatio, min(g.x, g.y))));
        color *= mix(.74, 1., smoothstep(0., .75, -dot(normalize(p), ray)));
        gl_FragColor = vec4(color, 1.);
    }`;

const image = (name, onLoad) => {
    const t = new THREE.TextureLoader().load(`/globe/data/${name}.webp`, onLoad);
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    return t;
};

export function decode(list, size) {
    const out = [];
    for (let i = 0, x = 0, y = 0; i < list.length; i += 2) out.push([(x += list[i]) / size, (y += list[i + 1]) / size]);
    return out;
}

/** Triangles for polygons that were already cut into small cells */
function mesh(pieces, size, material, order) {
    const at = [], index = [];
    for (const rings of pieces) {
        const [outer, ...holes] = rings.map(r => decode(r, size).map(([x, y]) => new THREE.Vector2(x, y)));
        const start = at.length / 3;
        for (const f of THREE.ShapeUtils.triangulateShape(outer, holes)) index.push(f[0] + start, f[1] + start, f[2] + start);
        for (const v of [outer, ...holes].flat()) at.push(...vector([v.x, v.y]));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    const m = new THREE.Mesh(geometry, material);
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
}

// The far side of the globe is dropped pixel by pixel: earcut doesn't promise which way a triangle faces.
// A flat triangle runs a little below the sphere, so only a wide gap means that it belongs to the far side.
const landVertex = `varying vec3 vAt;
    void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;

function thin(points, km) {
    let last = points[0];
    return points.filter((p, i) => {
        if (i && i < points.length - 1 && 6371 * Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < km) return false;
        last = p;
        return true;
    });
}

export class Ground {
    constructor(scene, base, redraw) {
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
        const relief = { uWorld: { value: image('relief-world', redraw) }, uEurope: { value: image('relief-europe', redraw) }, uAmerica: { value: image('relief-america', redraw) },
            uWorldBox: box(base.relief.world), uEuropeBox: box(base.relief.europe), uAmericaBox: box(base.relief.america) };
        const surface = (color, flat) => new THREE.ShaderMaterial({
            uniforms: { ...shared, ...frame, ...relief, uLand: { value: rgb(color) }, uFlat: { value: flat } }, vertexShader: landVertex,
            fragmentShader: landShader,
            depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        });
        const line = list => decode(list, base.unit).map(vector);
        scene.add(sea, mesh(base.land, base.unit, surface(LAND, 0), 1), mesh(base.lakes, base.unit, surface(SEA, 1), 2));
        this.coast = new Lines(base.coast.map(l => ({ points: line(l), width: 1.1 })), { order: 4, color: INK });
        scene.add(this.coast);
        scene.add(new Lines(base.shores.map(l => ({ points: line(l), width: .9 })), { order: 4, color: '#4f6d70', opacity: .8 }));
        this.rivers = base.rivers.map(({ width, lines }) => {
            const m = new Lines(lines.map(l => ({ points: line(l), width: [0, .9, 1.2, 1.7][width] })), { order: 3, color: '#6f97a3', opacity: .9 });
            scene.add(m);
            return m;
        });
        this.america = base.america.map(({ from, lines }) => {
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
        this.cities = story.cities;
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
    update(camera, span, scale) {
        const far = smooth(Math.log(2500), Math.log(12000), Math.log(span));
        this.coast.u.uWiden.value = -.55 * far;
        this.coast.u.uOpacity.value = .85 - .3 * far;
        for (const [m, most] of [[this.bands, 1], [this.borders, .75]]) m.u.uOpacity.value = most * (1 - smooth(Math.log(4800), Math.log(8500), Math.log(span)));
        this.frame.uFrame.value.copy(camera.matrixWorld);
        this.frame.uLens.value.copy(camera.projectionMatrixInverse);
        this.year(this.when, 2 ** Math.round(Math.log2(11 / scale)));
        this.rivers.forEach((m, i) => { m.visible = span < [900, 3200, 9000][i]; });
        for (const { mesh } of this.america) mesh.u.uDash.value = 2 ** Math.round(Math.log2(10 / scale));
    }
}
