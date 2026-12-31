// The family's routes on the ground, and the ship, train or wagon that travels them.
import * as THREE from '../../eureka/vendor/three-0.188.0.min.js';
import { RADIUS, along, vector, dot, cross, unit, smooth } from './geo.js';
import { Lines, Band, shared } from './lines.js';
import { model } from './models.js';

const STYLE = { // pattern and widths in pixels
    known: { pattern: 0, width: 3.6 }, plausible: { pattern: 1, width: 3.4 }, unknown: { pattern: 2, width: 4 },
};
// Screen sizes in pixels. A rider is modeled in the same units as a wagon horse.
const LENGTH = { ship: 110, rail: 132, wagon: 115, oxwagon: 119, rider: 175, walk: 58, handcart: 79, steamer: 95, ferry: 95, tender: 92, iceberg: 46,
    car: 92, bus: 98, van: 100, streamliner: 140, ferryboat: 100, carferry: 118 };
const STACK = { ship: [.02, .35], rail: [.47, .2], steamer: [.15, .36], tender: [-.15, .36], ferryboat: [0, .44], carferry: [-.12, .37] };
const PARTY = { column: ['wagon', 'handcart', 'wagon'], caravan: ['oxwagon', 'oxwagon', 'oxwagon'] };

// Average over a short stretch of track so a train doesn't whip around a tight bend.
function bearing(route, km, point, radius) {
    const at = d => along(route.points, route.km, d).point;
    const a = at(km - radius), b = at(km + radius);
    const direction = b.map((v, i) => v - a[i]), out = dot(direction, point);
    return unit(direction.map((v, i) => v - out * point[i]));
}

export class Tracks {
    constructor(scene, journey) {
        this.scene = scene;
        this.tracks = new Map(journey.routes.map(r => {
            const { pattern, width } = STYLE[r.certainty], color = journey.color(r), line = [{ points: r.points, km: r.km, width }];
            const total = r.km.at(-1), parts = [];
            if (r.corridor) parts.push(new Band(r.points, r.km, t => r.corridor * Math.min(1, .35 + 5 * Math.min(t, 1 - t)), color, 8));
            if (pattern === 0) parts.push(new Lines(line.map(l => ({ ...l, width: width + 3 })), { order: 9, color: '#fffaf0' }));
            else if (pattern === 1) parts.push(new Lines(line.map(l => ({ ...l, width: width + 2.6 })), { order: 9, color: '#fffaf0', opacity: .8 }));
            else parts.push(new Lines(line.map(l => ({ ...l, width: width + 2.6 })), { order: 9, color: '#fffaf0', pattern: 2 }));
            parts.push(new Lines(line, { order: 10, color, pattern }));
            parts.forEach(p => { p.visible = false; scene.add(p); });
            return [r.id, { route: r, parts, total, shown: 0 }];
        }));
        this.movers = {};
        this.sun = new THREE.DirectionalLight('#fff4de', 2.6);
        scene.add(this.sun, this.sun.target, new THREE.HemisphereLight('#ffffff', '#b9a98c', 1.7));
        this.smoke = Array.from({ length: 6 }, () => {
            const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#8b857c', transparent: true, depthWrite: false }));
            m.renderOrder = 31;
            m.visible = false;
            scene.add(m);
            return m;
        });
    }

    /** strength: { route id: 0 to 1 }. Anything not named is hidden. */
    show(strength) {
        for (const [id, t] of this.tracks) {
            t.shown = strength[id] ?? 0;
            this.reach(id, Infinity);
        }
    }

    /** Draw a route only as far as the traveler has come */
    reach(id, km) {
        const t = this.tracks.get(id);
        for (const p of t.parts) {
            p.visible = t.shown > 0 && km > 0;
            p.u.uTo.value = km === Infinity ? 1e9 : km;
            const band = p instanceof Band;
            p.u.uOpacity.value = band ? t.shown ** 1.5 * .2 : t.shown;
            if (!band) p.u.uWiden.value = t.shown < .6 ? -1.2 : 0;
        }
    }

    get visible() { return [...this.tracks.values()].filter(t => t.shown > 0).map(t => t.route); }

    /** The lead traveler is always at the end of the freshly drawn line. */
    travel(route, km, mode) {
        this.now = null;
        this.ice = null;
        if (!route) return;
        const party = (PARTY[mode] ?? [mode]).map((kind, i) => ({
            kind, mover: this.movers[kind + i] ??= this.make(kind),
        }));
        this.now = { mode, party, route, km, ...along(route.points, route.km, km) };
        const ice = route.fixes && route.via?.find(v => v.name.startsWith('Iceberg'));
        if (ice) {
            const point = vector(route.line[ice.at]);
            this.ice = { mover: this.movers.iceberg ??= this.make('iceberg'), point, heading: along(route.points, route.km, route.km[route.at[ice.at]]).heading };
        }
    }

    make(kind) {
        const m = model(kind);
        m.visible = false;
        this.scene.add(m);
        return m;
    }

    place(mover, { point, heading }, length, view, { aside = 0, roll = 0 } = {}) {
        mover.visible = dot(point, view.eye) > 1;
        if (!mover.visible) return 0;
        const side = cross(point, heading), away = Math.hypot(...point.map((v, i) => v - view.eye[i]));
        const size = length * shared.uPixel.value * view.ratio * away;
        const x = new THREE.Vector3(...side), y = new THREE.Vector3(...point), z = new THREE.Vector3(...heading);
        mover.matrixAutoUpdate = false;
        mover.matrix.makeBasis(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(roll)).scale(new THREE.Vector3(size, size, size))
            .setPosition(...point.map((v, i) => v + side[i] * aside * size));
        mover.updateMatrixWorld(true);
        const screen = view.project(point);
        if (screen && !aside) {
            const { x, y } = screen, w = Math.min(74, length * .57);
            this.clearance.push([x - w, y - 64, x + w, y + w * .7]);
        }
        return size;
    }

    update(view, time, calm) {
        this.clearance = [];
        const dash = 2 ** Math.round(Math.log2(22 / view.scale)), dots = 2 ** (Math.round(2 * Math.log2(12 / view.scale)) / 2); // in kilometers, for some 22 and 12 pixels
        for (const { parts, route, shown } of this.tracks.values()) if (shown) for (const p of parts) {
            if (p.u.uDash) p.u.uDash.value = route.certainty === 'unknown' ? dots : dash;
            if (p.u.uFade) {
                p.u.uFade.value = 64 / view.scale;
                // A broad uncertainty band can fill the whole valley up close.
                p.u.uOpacity.value = shown ** 1.5 * (.2 - .16 * smooth(.1, .5, route.corridor / view.now.span));
            }
        }
        for (const m of Object.values(this.movers)) m.visible = false;
        for (const s of this.smoke) s.visible = false;
        const { now } = this;
        if (!now) return;
        const { party, route, km, point } = now;
        const small = Math.min(1, view.free.width / 620, view.free.height / 390) * .45 + .55;
        const scale = party.length > 1 ? small * .76 : small;
        const length = LENGTH[party[0].kind] * scale;
        const heading = bearing(route, km, point, .22 * length / view.scale);
        const water = ['ship', 'steamer', 'ferry', 'tender', 'ferryboat', 'carferry'].includes(now.mode);
        const size = this.place(party[0].mover, { point, heading }, length, view, { roll: water && !calm ? Math.sin(time / 640) * .05 : 0 });
        if (this.ice) this.place(this.ice.mover, this.ice, LENGTH.iceberg * small, view, { aside: -1.1 });
        if (!size) return;
        const seconds = calm ? 0 : time / 1000;
        // The team stands still on the ferry deck.
        party[0].mover.pose(now.mode === 'ferry' ? 0 : seconds);
        // Space the wagons along the curve in model lengths. Let each enter
        // the picture as it leaves the origin instead of stacking them there.
        for (let i = 1; i < party.length; i++) {
            const { mover, kind } = party[i], gap = 1.03 * size * RADIUS;
            const d = km - i * gap;
            if (d < 0) break;
            const here = along(route.points, route.km, d);
            this.place(mover, here, LENGTH[kind] * scale * Math.min(1, d / (.3 * gap)), view);
            mover.pose(seconds + i * .23);
        }
        const p = new THREE.Vector3(...point), back = new THREE.Vector3(...heading), east = new THREE.Vector3(0, 1, 0).cross(p).normalize(), north = p.clone().cross(east);
        this.sun.target.position.copy(p);
        this.sun.position.copy(p).addScaledVector(p, 1).addScaledVector(east, -.7).addScaledVector(north, .35);
        if (calm || !STACK[now.mode]) return;
        const [z, y] = STACK[now.mode];
        this.smoke.forEach((s, i) => {
            const t = (time / 1900 + i / this.smoke.length) % 1;
            s.visible = true;
            s.position.copy(p).addScaledVector(back, (z - t * .5) * size).addScaledVector(p, (y + t * .13) * size);
            s.scale.setScalar((.018 + t * .05) * size);
            s.material.opacity = .62 * (1 - t) * Math.min(1, t * 8);
        });
    }
}
