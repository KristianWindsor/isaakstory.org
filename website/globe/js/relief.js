// Each sheet is a shaded, north-up section of the AWS Terrain Tiles grid. The ground bakes the sheets into
// square tiles that suit the screen (see `Tiles` below). The water charts are chosen with `select`.
import { smooth } from './geo.js';

// Four adjoining close charts can meet over a regional and continental one.
export const SLOTS = 6;
export const mercator = lat => Math.asinh(Math.tan(lat * Math.PI / 180)) * 180 / Math.PI;

// A sheet fades into the coarser ones beneath it over this part of its width at each edge, but not at the
// date line, where the sheet on the other side goes on.
const FEATHER = .13;

export function sheet(entry) {
    const { bounds: [w, s, e, n], width = 1, feather = FEATHER } = entry;
    const box = [w, mercator(s), e, mercator(n)];
    const fade = [w > -179.999 ? 1 : 0, 1, e < 179.999 ? 1 : 0, 1];
    // Where the sheet shows at least at 95%, and at least at half strength
    const within = share => {
        const fx = share * feather * (e - w), fy = share * feather * (box[3] - box[1]);
        return [w + fade[0] * fx, box[1] + fy, e - fade[2] * fx, box[3] - fy];
    };
    return { ...entry, box, feather, fade, inner: within(.87), half: within(.5), resolution: (e - w) / width };
}

// ---- Tiles. The relief in view is baked from the sheets into the tiles of a Web Mercator quadtree. Each
// tile has TILE × TILE texels, chosen so that one texel covers about one pixel of the screen. Coordinates
// are "mercator degrees": longitude, and the Mercator y of the latitude in the same units.
export const TILE = 254, DEEPEST = 13;
// Leans toward the finer level, so that hills stay sharp. A screen too large for the atlas gets coarser
// tiles. The land shader gets the same number.
export const BIAS = .2;
/** Mercator degrees per texel of a tile at level z */
export const texel = z => 360 / (TILE * 2 ** z);
/** The level, as a fraction, at which a tile's texel measures `size` mercator degrees */
export const levelOf = size => Math.log2(360 / (TILE * size));
export const tileBox = (z, x, y) => {
    const size = 360 / 2 ** z;
    return [x * size - 180, y * size - 180, (x + 1) * size - 180, (y + 1) * size - 180];
};
export const tileKey = (z, x, y) => (z * 8192 + y) * 8192 + x;
// A tile uses no sheet more than this many times finer than its texels
const SHARPEST = 6;

const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** The rectangles of `rects` that `cut` leaves uncovered */
function subtract(rects, cut) {
    const out = [];
    for (const r of rects) {
        if (!overlaps(r, cut)) { out.push(r); continue; }
        const [x0, y0, x1, y1] = r, cx0 = Math.max(x0, cut[0]), cx1 = Math.min(x1, cut[2]);
        if (cut[1] > y0) out.push([x0, y0, x1, cut[1]]);
        if (cut[3] < y1) out.push([x0, cut[3], x1, y1]);
        const ya = Math.max(y0, cut[1]), yb = Math.min(y1, cut[3]);
        if (cx0 > x0) out.push([x0, ya, cx0, yb]);
        if (cx1 < x1) out.push([cx1, ya, x1, yb]);
    }
    return out;
}

const CELL = 4; // mercator degrees per square of the index
export class Tiles {
    constructor(sheets) {
        this.sheets = sheets;
        this.cells = new Map();
        for (const item of sheets) {
            const [w, s, e, n] = item.box;
            for (let i = Math.floor((w + 180) / CELL); i <= Math.floor((e + 180) / CELL); i++) {
                for (let j = Math.floor((s + 180) / CELL); j <= Math.floor((n + 180) / CELL); j++) {
                    const k = j * 1000 + i;
                    if (!this.cells.has(k)) this.cells.set(k, []);
                    this.cells.get(k).push(item);
                }
            }
        }
        this.cache = new Map();
    }

    near(x, y) { return this.cells.get(Math.floor((y + 180) / CELL) * 1000 + Math.floor((x + 180) / CELL)) ?? []; }

    /** The finest resolution of the sheets that show at a point, or Infinity */
    finest(x, y) {
        let best = Infinity;
        for (const item of this.near(x, y)) {
            if (item.failed || item.resolution >= best) continue;
            const [w, s, e, n] = item.half;
            if (x > w && x < e && y > s && y < n) best = item.resolution;
        }
        return best;
    }

    /** The deepest level worth baking at a point: finer tiles would only enlarge the data */
    deepest(x, y) {
        const finest = this.finest(x, y);
        return finest === Infinity ? -1 : Math.min(DEEPEST, Math.max(0, Math.round(levelOf(finest) + .4)));
    }

    /**
     * The sheets a tile is baked from, coarsest first, or null if no sheet reaches it. Each part of the tile
     * takes the coarsest sheet that is still as fine as the tile, or else the finest one there is, and the
     * coarser ones beneath where it fades. A sheet that others hide, or one much finer than the tile, whose
     * detail the tile couldn't hold, is left out.
     */
    sources(z, x, y) {
        const key = tileKey(z, x, y);
        if (this.cache.has(key)) return this.cache.get(key);
        const box = tileBox(z, x, y), size = texel(z), seen = new Set(), candidates = [];
        for (let i = Math.floor((box[0] + 180) / CELL); i <= Math.floor((box[2] + 180) / CELL); i++) {
            for (let j = Math.floor((box[1] + 180) / CELL); j <= Math.floor((box[3] + 180) / CELL); j++) {
                for (const item of this.cells.get(j * 1000 + i) ?? []) {
                    // Far out, a sheet much finer than the tile would cost a download for little
                    if (seen.has(item) || item.failed || item.resolution < size / SHARPEST || !overlaps(item.box, box)) continue;
                    seen.add(item);
                    candidates.push(item);
                }
            }
        }
        // First the sheets as fine as the tile, the coarsest level first, the finer sheet of one level first,
        // then the coarser sheets, finest first
        const enough = item => item.resolution <= size * 1.05, level = item => Math.round(Math.log2(item.resolution));
        const order = candidates.sort((a, b) => enough(b) - enough(a)
            || (enough(a) && level(b) - level(a)) || a.resolution - b.resolution);
        const used = [];
        let open = [box];
        for (const item of order) {
            if (!open.some(r => overlaps(r, item.box))) continue;
            used.push(item);
            open = subtract(open, item.inner);
            if (!open.length) break;
        }
        // Drawn coarsest first, so that the finer sheets lie on top
        const result = used.length ? used.sort((a, b) => b.resolution - a.resolution || (a.name < b.name ? -1 : 1)) : null;
        this.cache.set(key, result);
        return result;
    }

    /**
     * The tiles that a view needs, from points of the screen: `x` and `y` in mercator degrees, `size` the
     * mercator degrees that one pixel covers there, and `weight` how much the point matters. Coarser tiles
     * if there are more than `room`. Returns the tiles, most wanted first, the range of levels the pixels ask
     * for, and the bias that chose them.
     */
    plan(points, room = Infinity) {
        for (let bias = BIAS; ; bias--) {
            const result = this.planned(points, bias);
            if (result.tiles.length <= room || bias < BIAS - 4) return result;
        }
    }

    planned(points, bias) {
        const tiles = new Map();
        let low = DEEPEST, high = 0;
        for (const { x, y, size, weight } of points) {
            if (!(size > 0)) continue;
            const want = Math.min(DEEPEST, Math.max(0, Math.floor(levelOf(size) + bias + .5)));
            low = Math.min(low, want);
            high = Math.max(high, want);
            const z = Math.min(want, this.deepest(x, y));
            if (z < 0) continue;
            const n = 2 ** z, tx = ((Math.floor((x + 180) / 360 * n) % n) + n) % n, ty = Math.min(n - 1, Math.max(0, Math.floor((y + 180) / 360 * n)));
            const key = tileKey(z, tx, ty), tile = tiles.get(key);
            if (tile) tile.weight += weight;
            else if (this.sources(z, tx, ty)) tiles.set(key, { key, z, x: tx, y: ty, weight });
        }
        return { tiles: [...tiles.values()].sort((a, b) => b.weight - a.weight), low: Math.min(low, high), high, bias };
    }

    /** Call when a sheet fails, so that tiles are planned without it */
    forget() { this.cache.clear(); }
}

/** The water charts for a view, coarsest first. Ignore a chart if a finer one
 * covers even the tilted edges of the view. Distance is negative inside it. */
export function select(sheets, { lon, lat, span }) {
    if (span >= 3000 || Math.abs(lat) >= 70) return [];
    const y = mercator(lat), km = 111.195 * Math.cos(lat * Math.PI / 180);
    const wanted = [];
    let cover = null;
    for (const item of sheets) {
        if (item.failed) continue;
        const [w, s, e, n] = item.box;
        const size = Math.min(e - w, n - s) * km;
        const outside = Math.max(w - lon, lon - e, s - y, y - n) * km;
        const regional = item.regional || e - w >= 13;
        const near = regional ? smooth(.17, .43, size / span) : smooth(.43, .82, size / span);
        const far = regional ? smooth(1650, 3000, span) : smooth(1100, 1900, span);
        // A large regional chart carries the main rivers. At a closer
        // scale replace it with just the nearby, more detailed charts.
        const level = item.level === 'detail' ? 1 - smooth(300, 650, span)
            : item.level === 'overview' ? smooth(175, 375, span) : 1;
        const alpha = (1 - far) * near * level * (1 - smooth(.40, .80, outside / span));
        if (alpha <= .01) continue;
        // Match the feather in the ground and line shaders. Deep inside
        // one chart, exclude neighbors at the same scale as well as parents.
        const feather = item.regional ? .045 : .12;
        const margin = Math.min(Math.min(lon - w, e - lon) - feather * (e - w),
            Math.min(y - s, n - y) - feather * (n - s)) * km;
        if (alpha === 1 && margin > 1.6 * span && (!cover || item.resolution < cover.item.resolution
            || item.resolution === cover.item.resolution && margin > cover.margin)) {
            cover = { item, margin };
        }
        // Prefer the center and avoid giving slots to the faded edge of a sheet.
        const score = alpha + smooth(.4, 0, outside / span) + smooth(-.05, .15, margin / span);
        wanted.push({ item, alpha, score });
    }
    const candidates = wanted.filter(w => !cover || w.item === cover.item || w.item.resolution < cover.item.resolution - 1e-9)
        .sort((a, b) => b.score - a.score || a.item.resolution - b.item.resolution);
    return candidates.slice(0, SLOTS).sort((a, b) => b.item.resolution - a.item.resolution);
}
