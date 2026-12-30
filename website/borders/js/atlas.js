// The map's data: regions that never split, each with a list of rulers by year.
import { inYear } from './geo.js';

const STEP = 0.1; // map.json counts in tenths of a kilometer
// The years on the map. A year shows the situation on 31 December
export const FIRST = 1700, LAST = 2026;

function points(deltas) {
    const p = new Float32Array(deltas.length);
    let x = 0, y = 0;
    for (let i = 0; i < deltas.length; i += 2) {
        p[i] = (x += deltas[i]) * STEP;
        p[i + 1] = -(y += deltas[i + 1]) * STEP;
    }
    return p;
}

function trace(path, p, close) {
    path.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
    if (close) path.closePath();
}

const shape = list => {
    const path = new Path2D();
    for (const deltas of list) trace(path, points(deltas), true);
    return path;
};

export class Atlas {
    constructor(map, story) {
        this.names = story.names;
        this.territories = map.territories;
        this.units = map.units.map(([own, title, by, how]) => ({ own, title, by, how }));
        const arcs = map.arcs.map(points);
        this.arcs = arcs.map((p, i) => {
            const path = new Path2D();
            trace(path, p);
            return { path, left: map.sides[2 * i], right: map.sides[2 * i + 1] };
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
        this.outside = shape(map.outside);
        this.lakes = shape(map.lakes);
        this.rivers = new Path2D();
        for (const deltas of map.rivers) trace(this.rivers, points(deltas));
        this.cache = new Map();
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

    // Who held one region, as [from, to, description] for each unbroken stretch
    history(region) {
        const rows = [];
        for (let year = FIRST; year <= LAST; year++) {
            const d = this.describe(region, year), key = d && [d.name, d.territory, d.how].join('|');
            if (rows.length && rows.at(-1).key === key) rows.at(-1).to = year;
            else rows.push({ key, from: year, to: year, ...d });
        }
        return rows.filter(row => row.key);
    }
}
