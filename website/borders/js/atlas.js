// The map's data: regions that never split, each with a list of rulers by year. map.json holds Europe and
// world.json the rest of the world, in the same form.
import { inYear } from './geo.js';

// The years on the map. A year shows the situation on 31 December
export const FIRST = 1700, LAST = 2026;

export class Atlas {
    /**
     * map.json counts tenths of a kilometer in its own projection, and world.json parts of a degree, given by its
     * `unit`. The outlines are kept in those units with y pointing down: kilometers from geo.js's project(), or
     * longitude and minus latitude.
     */
    constructor(map, story) {
        this.data = map;
        this.names = story.names;
        this.territories = map.territories;
        this.units = map.units.map(([own, title, by, how]) => ({ own, title, by, how }));
        const step = map.unit ? 1 / map.unit : .1;
        const arcs = map.arcs.map(deltas => {
            const p = new Float32Array(deltas.length);
            for (let i = 0, x = 0, y = 0; i < deltas.length; i += 2) {
                p[i] = (x += deltas[i]) * step;
                p[i + 1] = -(y += deltas[i + 1]) * step;
            }
            return p;
        });
        this.regions = map.regions.map(({ r, h }) => {
            const path = new Path2D(), box = [1e9, 1e9, -1e9, -1e9];
            for (const ring of r) {
                let first = true;
                for (const i of ring) {
                    const p = arcs[i < 0 ? ~i : i], n = p.length;
                    for (let k = 0; k < n; k += 2) {
                        const at = i < 0 ? n - 2 - k : k, x = p[at], y = p[at + 1];
                        if (first) path.moveTo(x, y); else path.lineTo(x, y);
                        first = false;
                        if (x < box[0]) box[0] = x;
                        if (y < box[1]) box[1] = y;
                        if (x > box[2]) box[2] = x;
                        if (y > box[3]) box[3] = y;
                    }
                }
                path.closePath();
            }
            return { path, box, history: h };
        });
        // The regions whose boxes reach into each square of a grid, 2 degrees or 200 km wide, to find the one at a point
        this.size = map.unit ? 2 : 200;
        this.grid = new Map();
        this.regions.forEach(({ box }, i) => {
            for (let gx = Math.floor(box[0] / this.size); gx <= Math.floor(box[2] / this.size); gx++)
                for (let gy = Math.floor(box[1] / this.size); gy <= Math.floor(box[3] / this.size); gy++) {
                    const key = gx * 4096 + gy;
                    if (!this.grid.has(key)) this.grid.set(key, []);
                    this.grid.get(key).push(i);
                }
        });
        this.ctx = new OffscreenCanvas(1, 1).getContext('2d');
        this.cache = new Map();
    }

    /** The region at a point, in the units of the outlines, or -1 */
    at([x, y]) {
        const { ctx } = this, near = this.grid.get(Math.floor(x / this.size) * 4096 + Math.floor(y / this.size)) ?? [];
        return near.find(i => {
            const { box: b, path } = this.regions[i];
            return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && ctx.isPointInPath(path, x, y, 'evenodd');
        }) ?? -1;
    }

    // Every region's state in one year: [unit, territory] indexes, -1 for none
    year(y) {
        if (!this.cache.has(y)) {
            if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value);
            this.cache.set(y, this.regions.map(({ history: h }) => {
                let at = 0;
                while (at + 3 < h.length && h[at + 3] <= y - FIRST) at += 3;
                return [h[at + 1], h[at + 2]];
            }));
        }
        return this.cache.get(y);
    }

    name(unit, year) {
        return unit.title || inYear(this.names[unit.own], year) || '';
    }

    describe(region, year) {
        const [u, t] = this.year(year)[region], unit = this.units[u];
        if (!unit) return null;
        return { unit, name: this.name(unit, year), territory: this.territories[t], how: unit.how };
    }

    // Who held one region, as [from, to, description] for each unbroken stretch. Years when no state held it,
    // which happens only beyond Europe, have no name
    history(region) {
        const rows = [];
        for (let year = FIRST; year <= LAST; year++) {
            const d = this.describe(region, year), key = d ? [d.name, d.territory, d.how].join('|') : '';
            if (rows.length && rows.at(-1).key === key) rows.at(-1).to = year;
            else rows.push({ key, from: year, to: year, ...d });
        }
        return rows;
    }
}
