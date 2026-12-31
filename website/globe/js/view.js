// Where the camera looks. A view is a point on the ground, the width of the visible ground in kilometers
// and the tilt in degrees. North is always up.
import * as THREE from '/eureka/vendor/three-0.188.0.min.js';
import { RADIUS, vector, lonLat, between, angle, clamp, mix, ease, smooth, cross, dot, unit } from './geo.js';
import { shared } from './lines.js';

export const WIDEST = 17000, CLOSEST = 6;
export const WHOLE = { lon: -34, lat: 44, span: 12600, tilt: 0 };
const FOV = 28, HALF = Math.tan(FOV / 2 * Math.PI / 180);

/** The tilt that suits a distance when the visitor is steering */
export const restTilt = span => 50 * (1 - smooth(Math.log(60), Math.log(3500), Math.log(span)));

/** A flight between two views rises on the way, so both ends stay in sight on a long one */
export function flight(from, to) {
    const a = vector([from.lon, from.lat]), b = vector([to.lon, to.lat]), way = angle(a, b) * RADIUS;
    const u = Math.log(from.span), v = Math.log(to.span), peak = Math.log(Math.min(WIDEST, Math.max(from.span, to.span, way * 1.25)));
    const rise = Math.max(0, peak - Math.max(u, v));
    const time = clamp(900 + 330 * Math.log2(1 + way / Math.min(from.span, to.span)) + 260 * Math.abs(u - v), 900, 4200);
    return {
        time,
        at(t) {
            const e = ease(t), s = Math.exp(mix(u, v, e) + rise * Math.sin(Math.PI * e) ** 2);
            const [lon, lat] = lonLat(between(a, b, ease(clamp((t - .06) / .88))));
            const level = clamp((Math.log(s) - Math.max(u, v)) / 2);
            return { lon, lat, span: s, tilt: mix(from.tilt, to.tilt, e) * (1 - level) };
        },
    };
}

export class View {
    /** The border map keeps north straight up and stops farther out than the journey */
    constructor(stage, canvas, redraw, { tilt = true, closest = CLOSEST, widest = WIDEST } = {}) {
        Object.assign(this, { stage, canvas, closest, widest });
        this.rest = tilt ? restTilt : () => 0;
        this.redraw = redraw;
        this.camera = new THREE.PerspectiveCamera(FOV, 1, .001, 10);
        this.now = { ...WHOLE };
        this.free = { x: 0, y: 0, width: 1, height: 1 }; // the part of the canvas that no panel covers
        this.steer();
    }

    resize(width, height, free, ratio) {
        this.width = width;
        this.height = height;
        this.free = free;
        this.ratio = ratio;
        this.apply();
    }

    /** Pixels for each kilometer at the center of the view */
    get scale() {
        // Leave room for both poles at world scale, keeping the closer views framed as before.
        const aspect = mix(1.3, 1.1, smooth(8000, WHOLE.span, this.now.span));
        return Math.min(this.free.width, this.free.height * aspect) / this.now.span;
    }

    apply() {
        const { camera, now, width: w, height: h, free } = this;
        const n = vector([now.lon, now.lat]), north = unit([0, 1, 0].map((v, i) => v - n[1] * n[i])), tilt = now.tilt * Math.PI / 180;
        const far = h / (2 * HALF) / (this.scale * RADIUS), c = Math.cos(tilt), s = Math.sin(tilt);
        const eye = n.map((v, i) => v + far * (c * v - s * north[i])), up = n.map((v, i) => c * north[i] + s * v);
        camera.position.set(...eye);
        camera.up.set(...up);
        camera.lookAt(...n);
        const height = dot(eye, eye) ** .5 - 1;
        camera.near = Math.max(1e-5, height * .2);
        camera.far = far + 2.5;
        camera.aspect = w / h;
        camera.setViewOffset(w, h, w / 2 - free.x - free.width / 2, h / 2 - free.y - free.height / 2, w, h);
        camera.updateMatrixWorld();
        this.eye = eye;
        this.far = far;
        shared.uEye.value.set(...eye);
        shared.uHeight.value = height;
        shared.uSize.value.set(w * this.ratio, h * this.ratio);
        shared.uRatio.value = this.ratio;
        shared.uPixel.value = 2 * HALF / (h * this.ratio); // the size of a pixel at a distance of 1
    }

    set(view) {
        Object.assign(this.now, view);
        this.now.span = clamp(this.now.span, this.closest, this.widest);
        this.now.lat = clamp(this.now.lat, -78, 82);
        this.apply();
    }

    /** Screen position of a vector, or null beyond the horizon */
    project(p) {
        if (dot(p, this.eye) < 1) return null;
        const v = new THREE.Vector3(...p).project(this.camera);
        return v.z > 1 ? null : { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height };
    }

    /** The spot on the ground under a point of the canvas */
    pick(x, y) {
        const d = new THREE.Vector3(x / this.width * 2 - 1, 1 - y / this.height * 2, .5).unproject(this.camera).sub(this.camera.position).normalize().toArray();
        const b = dot(this.eye, d), miss = b * b - dot(this.eye, this.eye) + 1;
        if (miss < 0) return null;
        const t = -b - Math.sqrt(miss);
        return unit(this.eye.map((v, i) => v + t * d[i]));
    }

    /** Resolves true on arrival, or false if something else takes over */
    fly(to, { instant = false } = {}) {
        this.stop();
        if (instant) { this.set(to); this.redraw(); return Promise.resolve(true); }
        const f = flight({ ...this.now }, { ...this.now, ...to });
        return this.play(f.time, t => this.set(f.at(t)));
    }

    /** The zoom buttons. Quick clicks add up. */
    step(factor) {
        const span = clamp((this.move?.goal ?? this.now.span) * factor, this.closest, this.widest);
        this.fly({ span, tilt: this.rest(span) }, { instant: this.calm });
        if (this.move) this.move.goal = span;
    }

    /** Run a movement. Any other movement, or the visitor's hand on the globe, ends it. */
    play(time, step) {
        this.stop();
        return new Promise(done => {
            const move = { start: null, time, step, done };
            this.move = move;
            this.redraw();
        });
    }

    stop() {
        const { move } = this;
        this.move = this.spin = null;
        move?.done(false);
    }

    /** One frame. Returns true while something moves. */
    tick(time) {
        const { move, spin } = this;
        if (move) {
            move.start ??= time;
            const t = clamp((time - move.start) / move.time);
            move.step(t);
            if (t === 1 && this.move === move) { this.move = null; move.done(true); }
            return true;
        }
        if (spin) {
            const dt = Math.min(50, time - (spin.time ?? time - 16));
            spin.time = time;
            this.drag(spin.x * dt, spin.y * dt);
            const slow = Math.exp(-dt / 220);
            spin.x *= slow;
            spin.y *= slow;
            if (Math.hypot(spin.x, spin.y) < .02) this.spin = null;
            return true;
        }
        return false;
    }

    drag(dx, dy) {
        const km = 1 / this.scale, tilt = Math.cos(this.now.tilt * Math.PI / 180), turn = 180 / Math.PI / RADIUS;
        this.set({
            lon: ((this.now.lon - dx * km * turn / Math.max(.25, Math.cos(this.now.lat * Math.PI / 180)) + 540) % 360) - 180,
            lat: this.now.lat + dy * km * turn / Math.max(.45, tilt),
        });
    }

    /** Zoom, keeping the spot under the pointer in place */
    zoom(factor, x = this.free.x + this.free.width / 2, y = this.free.y + this.free.height / 2) {
        const before = this.pick(x, y), { span, tilt } = this.now, to = clamp(span * factor, this.closest, this.widest);
        // Leave a tilt that a stop asked for behind little by little
        const rest = this.rest(to), pull = clamp(Math.abs(Math.log(to / span)) * 1.4);
        this.set({ span: to, tilt: mix(tilt, rest, pull) });
        const after = before && this.pick(x, y);
        if (!after || to > 9000) return;
        const [a, b] = [lonLat(before), lonLat(after)];
        let east = a[0] - b[0];
        if (Math.abs(east) > 180) east -= Math.sign(east) * 360;
        this.set({ lon: this.now.lon + clamp(east, -20, 20), lat: this.now.lat + clamp(a[1] - b[1], -20, 20) });
    }

    steer() {
        const { stage, canvas } = this, held = new Map();
        let last = null, speed = null, moved = 0;
        const hold = () => {
            const p = [...held.values()], x = p.reduce((s, q) => s + q.x, 0) / p.length, y = p.reduce((s, q) => s + q.y, 0) / p.length;
            return { x, y, apart: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
        };
        const at = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
        // The whole stage listens, so that a drag, a pinch or the wheel also works on top of a pin
        stage.addEventListener('pointerdown', e => {
            if (e.button || e.target.closest('#zoom')) return;
            held.set(e.pointerId, at(e));
            last = hold();
            speed = { x: 0, y: 0, time: e.timeStamp };
            if (held.size === 1) moved = 0;
        });
        stage.addEventListener('pointermove', e => {
            if (!held.has(e.pointerId)) return;
            held.set(e.pointerId, at(e));
            const next = hold(), dx = next.x - last.x, dy = next.y - last.y;
            moved += Math.hypot(dx, dy) + Math.abs(next.apart - last.apart);
            if (moved < 4) return;
            if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
            if (this.move || this.spin) this.stop();
            this.drag(dx, dy);
            if (last.apart && next.apart) this.zoom(last.apart / next.apart, next.x, next.y);
            const dt = Math.max(1, e.timeStamp - speed.time), k = Math.min(1, dt / 60);
            speed = { x: mix(speed.x, dx / dt, k), y: mix(speed.y, dy / dt, k), time: e.timeStamp };
            last = next;
            this.redraw();
        });
        const release = e => {
            if (!held.delete(e.pointerId)) return;
            if (held.size) { last = hold(); return; }
            if (moved >= 4 && speed && e.timeStamp - speed.time < 60 && !this.calm && Math.hypot(speed.x, speed.y) > .1) { this.spin = { x: speed.x, y: speed.y }; this.redraw(); }
        };
        stage.addEventListener('pointerup', release);
        stage.addEventListener('pointercancel', release);
        // A drag that began on a pin doesn't open it
        stage.addEventListener('click', e => { if (moved >= 4 && e.detail && !e.target.closest('#zoom')) { e.stopPropagation(); e.preventDefault(); } }, true);
        stage.addEventListener('wheel', e => {
            e.preventDefault();
            this.stop();
            const p = at(e), size = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1;
            this.zoom(Math.exp(clamp(e.deltaY * size, -120, 120) * (e.ctrlKey ? .01 : .0028)), p.x, p.y);
            this.redraw();
        }, { passive: false });
        canvas.addEventListener('keydown', e => {
            const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key], zoom = { '+': .75, '=': .75, '-': 1 / .75, _: 1 / .75 }[e.key];
            if (e.ctrlKey || e.metaKey || e.altKey || !step && !zoom) return;
            e.preventDefault();
            this.stop();
            if (step) this.drag(...step); else this.zoom(zoom);
            this.redraw();
        });
    }
}
