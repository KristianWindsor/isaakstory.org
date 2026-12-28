// Each sheet is a shaded, north-up section of the AWS Terrain Tiles grid.
// Select by the ground covered by the view, independent of the screen resolution.
import { smooth } from './geo.js';

export const SLOTS = 4;
const mercator = lat => Math.asinh(Math.tan(lat * Math.PI / 180)) * 180 / Math.PI;

export function sheet(entry) {
    const { bounds: [w, s, e, n], width = 1 } = entry;
    const box = [w, mercator(s), e, mercator(n)];
    return { ...entry, box, resolution: (e - w) / width };
}

/** At most four sheets, coarsest first. A small sheet enters the mix only
 * when it would fill a significant part of the map. */
export function select(sheets, { lon, lat, span }) {
    if (span >= 1900 || Math.abs(lat) >= 70) return [];
    const y = mercator(lat), km = 111.195 * Math.cos(lat * Math.PI / 180);
    const wanted = [];
    for (const item of sheets) {
        const [w, s, e, n] = item.box;
        const size = Math.min(e - w, n - s) * km;
        const outside = Math.max(w - lon, lon - e, s - y, y - n) * km;
        // A few distant river segments at the edge would be too small to
        // resolve. Wait longer to fetch those than the shaded relief.
        const near = item.width ? smooth(.24, .95, size / span) : smooth(.43, .82, size / span);
        const alpha = (1 - smooth(1100, 1900, span)) * near * (1 - smooth(.40, .80, outside / span));
        if (alpha > .01) wanted.push({ item, alpha, score: alpha + (outside <= 0 ? 2 : 0) });
    }
    return wanted.sort((a, b) => b.score - a.score || a.item.resolution - b.item.resolution)
        .slice(0, SLOTS).sort((a, b) => b.item.resolution - a.item.resolution);
}
