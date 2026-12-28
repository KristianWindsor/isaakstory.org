// Each sheet is a shaded, north-up section of the AWS Terrain Tiles grid.
// Select by the ground covered by the view, independent of the screen resolution.
import { smooth } from './geo.js';

// Four adjoining close sheets can meet over a regional and continental sheet.
export const SLOTS = 6;
const mercator = lat => Math.asinh(Math.tan(lat * Math.PI / 180)) * 180 / Math.PI;

export function sheet(entry) {
    const { bounds: [w, s, e, n], width = 1 } = entry;
    const box = [w, mercator(s), e, mercator(n)];
    return { ...entry, box, resolution: (e - w) / width };
}

// Near a join, several broad maps may cover the center while the next
// mountain range needs a different close sheet. Sample farther north to
// allow for the camera tilt. Each pick should add detail somewhere in view.
const samples = [-.48, -.24, 0, .36, .8].flatMap(y => [-.65, -.34, 0, .34, .65].map(x => [x, y]));
function acrossView(candidates, lon, lat, span) {
    const best = new Float64Array(samples.length), chosen = [];
    const maps = candidates.map(({ item, alpha }) => {
        const [w, s, e, n] = item.box;
        const pixelsPerDegree = 1 / item.resolution;
        return samples.map(([dx, dy]) => {
            const x = (lon + span * dx - w) / (e - w), y = (lat + span * dy - s) / (n - s);
            const fade = smooth(0, .13, Math.min(x, 1 - x, y, 1 - y));
            return alpha * fade * pixelsPerDegree * (dx || dy ? 1 : 4);
        });
    });
    while (chosen.length < SLOTS) {
        let pick = 0, most = -1;
        for (let i = 0; i < maps.length; i++) {
            let gain = 0;
            for (let j = 0; j < best.length; j++) gain += Math.max(0, maps[i][j] - best[j]);
            if (gain > most) { most = gain; pick = i; }
        }
        chosen.push(candidates.splice(pick, 1)[0]);
        const added = maps.splice(pick, 1)[0];
        for (let j = 0; j < best.length; j++) best[j] = Math.max(best[j], added[j]);
    }
    return chosen;
}

/** Coarsest first. Ignore a sheet if a finer one covers even the tilted
 * edges of the view. Distance is negative inside the sheet. */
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
        const near = regional ? smooth(.17, .43, size / span)
            : item.width ? smooth(.24, .95, size / span) : smooth(.43, .82, size / span);
        const far = regional ? smooth(1650, 3000, span) : smooth(1100, 1900, span);
        // A large regional chart carries the main rivers. At a closer
        // scale replace it with just the nearby, more detailed charts.
        const level = item.level === 'detail' ? 1 - smooth(300, 650, span)
            : item.level === 'overview' ? smooth(175, 375, span) : 1;
        const alpha = (1 - far) * near * level * (1 - smooth(.40, .80, outside / span));
        if (alpha <= .01) continue;
        // Match the feather in the ground and line shaders. Deep inside
        // one chart, exclude neighbors at the same scale as well as parents.
        const feather = item.width ? .13 : item.regional ? .045 : .12;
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
    const layers = candidates.length > SLOTS && candidates[0].item.width
        ? acrossView(candidates, lon, y, span / km) : candidates.slice(0, SLOTS);
    return layers.sort((a, b) => b.item.resolution - a.item.resolution);
}
