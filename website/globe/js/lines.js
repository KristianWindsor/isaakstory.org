// Lines with a constant width on screen. Each piece between two points is one stretched rectangle, and the
// part of a line beyond the horizon is dropped, because nothing on the globe hides it.
import * as THREE from '../../eureka/vendor/three-0.188.0.min.js';
import { RADIUS } from './geo.js';

/** Shared by every material on the globe */
export const shared = {
    uEye: { value: new THREE.Vector3() }, uHeight: { value: 1 }, uSize: { value: new THREE.Vector2(1, 1) },
    uPixel: { value: 1 }, uRatio: { value: 1 },
};

const CORNERS = new Float32Array([0, -1, 1, -1, 1, 1, 0, 1]);

const vertex = /* glsl */`
    attribute vec2 corner;
    attribute vec3 a, b;
    attribute vec2 along;
    attribute vec4 tint;
    attribute vec2 shape; // width in pixels, side: -1 left, 0 both, 1 right
    #ifdef LOCAL
        uniform vec4 uRegion;
        varying float vFade;
    #endif
    uniform vec3 uEye; uniform vec2 uSize; uniform float uRatio, uWiden;
    varying vec2 vAt; varying float vLength, vHalf; varying vec2 vAlong; varying vec4 vTint;
    void main() {
        #ifdef LOCAL
            vec3 pt = mix(a, b, corner.x);
            vec2 ll = degrees(vec2(atan(pt.x, pt.z), asin(pt.y)));
            vec2 d = (ll - uRegion.xy) / (uRegion.zw - uRegion.xy);
            d = min(d, 1. - d);
            vFade = smoothstep(0., uRegion.z - uRegion.x > 6. ? .045 : .12, min(d.x, d.y));
        #endif
        vec4 p = projectionMatrix * viewMatrix * vec4(a, 1.), q = projectionMatrix * viewMatrix * vec4(b, 1.);
        gl_Position = vec4(2., 2., 2., 1.);
        if (dot(a, uEye) < 1. || dot(b, uEye) < 1. || p.w < 1e-5 || q.w < 1e-5) return;
        vec2 s = p.xy / p.w * uSize * .5, e = q.xy / q.w * uSize * .5, way = e - s;
        float l = length(way);
        way = l > 1e-4 ? way / l : vec2(1., 0.);
        vec2 across = vec2(-way.y, way.x);
        float w = (shape.x + uWiden) * uRatio * .5, pad = w + 1.;
        vec2 at = vec2(mix(-pad, l + pad, corner.x), corner.y * pad);
        vec2 px = s + way * at.x + across * (at.y - shape.y * w);
        vAt = at; vLength = l; vHalf = w; vAlong = along; vTint = tint;
        gl_Position = vec4(px / uSize * 2., 0., 1.);
    }`;

const fragment = /* glsl */`
    precision highp float;
    #ifdef LOCAL
        varying float vFade;
    #endif
    uniform float uFrom, uTo, uDash, uOpacity; uniform int uPattern; // 0 solid, 1 dashes, 2 dots, 3 without round ends
    uniform vec3 uColor; uniform float uOwn;
    varying vec2 vAt; varying float vLength, vHalf; varying vec2 vAlong; varying vec4 vTint;
    void main() {
        float t = clamp(vAt.x / max(vLength, 1e-4), 0., 1.), d = mix(vAlong.x, vAlong.y, t), alpha;
        if (d > uTo || d < uFrom) discard;
        float perPixel = max(vAlong.y - vAlong.x, 1e-9) / max(vLength, 1e-4);
        if (uPattern == 2) {
            float from = (mod(d, uDash) - uDash * .5) / perPixel;
            if (vAt.x < 0. || vAt.x > vLength) discard;
            alpha = clamp(vHalf + .5 - length(vec2(from, vAt.y)), 0., 1.);
        } else {
            float over = max(-vAt.x, vAt.x - vLength);
            if (uPattern == 3) alpha = clamp(vHalf + .5 - abs(vAt.y), 0., 1.) * step(over, 0.);
            else alpha = clamp(vHalf + .5 - length(vec2(max(over, 0.), vAt.y)), 0., 1.);
            if (uPattern == 1) {
                float from = (abs(mod(d, uDash) - uDash * .5) - uDash * .29) / perPixel;
                alpha *= clamp(.5 - from, 0., 1.);
            }
        }
        #ifdef LOCAL
            alpha *= vFade;
        #endif
        if (alpha < .004) discard;
        gl_FragColor = vec4(mix(uColor, vTint.rgb, uOwn), alpha * uOpacity * mix(1., vTint.a, uOwn));
    }`;

// For each line, the points kept when no step may be shorter than a distance
const kept = new WeakMap();
function keep(points, step) {
    let levels = kept.get(points);
    if (!levels) kept.set(points, levels = new Map());
    let index = levels.get(step);
    if (!index) {
        index = [0];
        const limit = step / RADIUS;
        for (let i = 1, last = points[0]; i < points.length; i++) {
            const p = points[i];
            if (i === points.length - 1 || Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) >= limit) {
                index.push(i);
                last = p;
            }
        }
        levels.set(step, index);
    }
    return index;
}

/** The kilometers that a pixel of the screen covers at the middle of the view, rounded to a power of 2, or 0 when close */
export function pixelStep(view) {
    const km = 2 ** Math.round(Math.log2(1 / (view.scale * view.ratio)));
    return km < .5 ? 0 : km;
}

/** Pack one instance per segment. The water worker can send these buffers
 * straight to the renderer without rebuilding the point arrays on the page.
 * With `step`, points closer than that many kilometers to the last one kept are left out. */
export function packLines(lines, step = 0) {
    const pick = step ? lines.map(l => keep(l.points, step)) : null;
    const n = lines.reduce((sum, l, j) => sum + Math.max(0, (pick ? pick[j] : l.points).length - 1), 0);
    const a = new Float32Array(n * 3), b = new Float32Array(n * 3), along = new Float32Array(n * 2), shape = new Float32Array(n * 2), tint = new Uint8Array(n * 4);
    let i = 0;
    lines.forEach(({ points, km, color, width = 1, side = 0 }, j) => {
        const index = pick?.[j], count = index ? index.length : points.length;
        for (let k = 0; k + 1 < count; k++, i++) {
            const p = index ? index[k] : k, q = index ? index[k + 1] : k + 1;
            a.set(points[p], i * 3);
            b.set(points[q], i * 3);
            if (km) along.set([km[p], km[q]], i * 2);
            shape.set([width, side], i * 2);
            if (color) tint.set(color, i * 4);
        }
    });
    return { a, b, along, shape, tint };
}

export class Lines extends THREE.Mesh {
    /** lines: [{ points: [vector, …], km?, color?: [r, g, b, a], width, side? }] */
    constructor(lines, { order = 0, color = '#000', opacity = 1, pattern = 0, own = false, region = null } = {}) {
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.setAttribute('corner', new THREE.BufferAttribute(CORNERS, 2));
        geometry.setIndex([0, 1, 2, 0, 2, 3]);
        const material = new THREE.ShaderMaterial({
            defines: region ? { LOCAL: 1 } : {},
            vertexShader: vertex, fragmentShader: fragment, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
            uniforms: {
                ...shared, uRegion: { value: region }, uFrom: { value: -1e9 }, uTo: { value: 1e9 }, uDash: { value: 100 }, uOpacity: { value: opacity },
                uPattern: { value: pattern }, uColor: { value: rgb(color) }, uOwn: { value: own ? 1 : 0 }, uWiden: { value: 0 },
            },
        });
        super(geometry, material);
        this.frustumCulled = false;
        this.renderOrder = order;
        this.step = 0;
        this.set(lines);
    }

    /** New lines, or buffers that packLines made */
    set(lines) {
        this.source = Array.isArray(lines) ? lines : null;
        this.packed = new Map();
        this.show(this.source ? this.pack(this.step) : lines);
    }

    pack(step) {
        let packed = this.packed.get(step);
        if (!packed) {
            packed = packLines(this.source, step);
            if (this.packed.size > 2) this.packed.delete(this.packed.keys().next().value);
            this.packed.set(step, packed);
        }
        return packed;
    }

    /**
     * Leave out points closer than `step` kilometers to the last one kept, or none with 0. From far away,
     * steps shorter than a pixel only pile up on top of each other, which costs the GPU much more than it shows.
     */
    simplify(step) {
        if (step === this.step) return;
        this.step = step;
        if (!this.source) return;
        // Fewer points of the same lines: hidden lines stay hidden
        const visible = this.visible;
        this.show(this.pack(step));
        this.visible &&= visible;
    }

    show({ a, b, along, shape, tint }) {
        const n = a.length / 3;
        const g = this.geometry, put = (name, data, size, normal = false) => g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size, normal));
        g.dispose();
        put('a', a, 3); put('b', b, 3); put('along', along, 2); put('shape', shape, 2); put('tint', tint, 4, true);
        g.instanceCount = n;
        this.visible = n > 0;
    }

    get u() { return this.material.uniforms; }
}

/** The colors here go to the screen as written, without three.js's conversion */
export function rgb(hex) {
    const n = parseInt(hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&').slice(1) : hex.slice(1), 16);
    return new THREE.Vector3((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255);
}
export const bytes = (hex, alpha = 1) => [...rgb(hex).toArray().map(v => Math.round(v * 255)), Math.round(alpha * 255)];

/** A soft band on the ground. `width(t)` gives kilometers at a fraction of the way. */
export class Band extends THREE.Mesh {
    constructor(points, km, width, color, order) {
        const n = points.length, at = new Float32Array(n * 6), edge = new Float32Array(n * 4), index = [];
        const v = (p) => new THREE.Vector3(...p);
        // Keep the inside of a bend from folding over. Limit the band's
        // half-width by the local radius and taper into and out of turns.
        const half = km.map((d, i) => {
            const w = width(d / km[n - 1]) / 2;
            if (!i || i === n - 1) return w;
            const before = v(points[i]).sub(v(points[i - 1])), after = v(points[i + 1]).sub(v(points[i]));
            return Math.min(w, .4 * (km[i + 1] - km[i - 1]) / before.angleTo(after));
        });
        for (let i = 1; i < n; i++) half[i] = Math.min(half[i], half[i - 1] + .4 * (km[i] - km[i - 1]));
        for (let i = n - 2; i >= 0; i--) half[i] = Math.min(half[i], half[i + 1] + .4 * (km[i + 1] - km[i]));
        for (let i = 0; i < n; i++) {
            const p = v(points[i]), way = v(points[Math.min(n - 1, i + 1)]).sub(v(points[Math.max(0, i - 1)])).normalize();
            const across = new THREE.Vector3().crossVectors(p, way).normalize().multiplyScalar(half[i] / RADIUS);
            at.set([...p.clone().add(across).normalize().toArray(), ...p.clone().sub(across).normalize().toArray()], i * 6);
            edge.set([-1, km[i], 1, km[i]], i * 4);
            if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
        geometry.setAttribute('edge', new THREE.BufferAttribute(edge, 2));
        geometry.setIndex(index);
        super(geometry, new THREE.ShaderMaterial({
            transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
            uniforms: { ...shared, uColor: { value: rgb(color) }, uOpacity: { value: 1 }, uTo: { value: 1e9 }, uFade: { value: 1 } },
            vertexShader: `attribute vec2 edge; varying vec2 vEdge; varying float vUp; uniform vec3 uEye;
                void main() { vEdge = edge; vUp = dot(position, uEye) - 1.; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
            fragmentShader: `precision highp float; varying vec2 vEdge; varying float vUp; uniform vec3 uColor; uniform float uOpacity, uTo, uFade;
                void main() {
                    if (vUp < 0. || vEdge.y > uTo) discard;
                    float opacity = uOpacity * smoothstep(0., uFade, uTo - vEdge.y);
                    gl_FragColor = vec4(uColor, opacity * (1. - smoothstep(.55, 1., abs(vEdge.x))));
                }`,
        }));
        this.frustumCulled = false;
        this.renderOrder = order;
    }
    get u() { return this.material.uniforms; }
}
