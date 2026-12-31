// Hills and mountains under the colors. The globe's grayscale relief is reprojected once into the map's
// projection, and its shadows are drawn in brown over the land, as on the globe.
import { unproject } from '/globe/js/geo.js';
import { project } from './geo.js';

// The globe's relief sheets with their bounds, west, south, east and north, from "relief" in
// website/globe/data/base.json. `km` is the size of a pixel once reprojected.
export const SHEETS = [
    { file: 'relief-world', box: [-180.0417, -90.0417, 179.9583, 89.9583], km: 8 },
    { file: 'relief-europe', box: [-13.0083, 40.9917, 37.0083, 61.0083], km: 1.6 },
];
const SHADOW = [133, 107, 77]; // the globe's shadow color
const FADE = 1.5; // degrees over which the European sheet fades into the world one

const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// How far a point is inside a box, as 0 at its edge to 1 at FADE degrees in
const inside = (lon, lat, [w, s, e, n]) => smooth(Math.min(lon - w, e - lon, lat - s, n - lat) / FADE);

async function pixels(file) {
    const response = await fetch(import.meta.resolve(`/globe/data/${file}.webp`));
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    const image = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(image.width, image.height), ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const rgba = ctx.getImageData(0, 0, image.width, image.height).data, gray = new Uint8Array(image.width * image.height);
    for (let i = 0; i < gray.length; i++) gray[i] = rgba[i * 4];
    return { gray, w: image.width, h: image.height };
}

// The part of a box of longitudes and latitudes that falls inside the frame, in map kilometers
function extent([w, s, e, n], frame) {
    const xs = [], ys = [];
    for (let i = 0; i <= 40; i++) {
        const lon = Math.max(-60, w) + (Math.min(100, e) - Math.max(-60, w)) * i / 40, lat = Math.max(20, s) + (Math.min(80, n) - Math.max(20, s)) * i / 40;
        for (const [x, y] of [project(lon, Math.max(20, s)), project(lon, Math.min(80, n)), project(Math.max(-60, w), lat), project(Math.min(100, e), lat)]) {
            xs.push(x);
            ys.push(y);
        }
    }
    return [Math.max(frame[0], Math.min(...xs)), Math.max(frame[1], Math.min(...ys)), Math.min(frame[2], Math.max(...xs)), Math.min(frame[3], Math.max(...ys))];
}

// One sheet in map kilometers: an image of shadows and where it goes. `under` is a finer sheet to leave room for
async function reproject({ file, box, km }, frame, under) {
    const { gray, w: sw, h: sh } = await pixels(file);
    const [x0, y0, x1, y1] = under ? frame : extent(box, frame), w = Math.ceil((x1 - x0) / km), h = Math.ceil((y1 - y0) / km);
    // Longitudes and latitudes on a coarse grid, filled in between for the middle of each pixel. The projection is smooth enough
    const G = 16, gw = Math.ceil(w / G) + 1, gh = Math.ceil(h / G) + 1, grid = new Float64Array(gw * gh * 2);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const [lon, lat] = unproject(x0 + i * G * km, y0 + j * G * km);
        grid[(j * gw + i) * 2] = lon;
        grid[(j * gw + i) * 2 + 1] = lat;
    }
    const out = new ImageData(w, h), data = out.data, [west, south, east, north] = box;
    const su = sw / (east - west), sv = sh / (north - south);
    for (let y = 0; y < h; y++) {
        if (y % 128 === 127) await new Promise(r => setTimeout(r)); // let the page respond
        const gj = Math.min(gh - 2, Math.floor((y + .5) / G)), fy = (y + .5) / G - gj;
        for (let x = 0; x < w; x++) {
            const gi = Math.min(gw - 2, Math.floor((x + .5) / G)), fx = (x + .5) / G - gi, a = (gj * gw + gi) * 2, b = a + gw * 2;
            const lon = (grid[a] * (1 - fx) + grid[a + 2] * fx) * (1 - fy) + (grid[b] * (1 - fx) + grid[b + 2] * fx) * fy;
            const lat = (grid[a + 1] * (1 - fx) + grid[a + 3] * fx) * (1 - fy) + (grid[b + 1] * (1 - fx) + grid[b + 3] * fx) * fy;
            const weight = under ? 1 - inside(lon, lat, under) : inside(lon, lat, box);
            if (weight <= 0) continue;
            // Bilinear sample, where the middle gray of flat land and sea casts no shadow
            const u = Math.min(sw - 1.001, Math.max(0, (lon - west) * su - .5)), v = Math.min(sh - 1.001, Math.max(0, (north - lat) * sv - .5));
            const i0 = Math.floor(u), j0 = Math.floor(v), du = u - i0, dv = v - j0, k = j0 * sw + i0;
            const value = (gray[k] * (1 - du) + gray[k + 1] * du) * (1 - dv) + (gray[k + sw] * (1 - du) + gray[k + sw + 1] * du) * dv;
            const shade = Math.min(.62, Math.max(0, -(value / 255 - .5) * 2 * .75));
            if (shade <= 0) continue;
            const p = (y * w + x) * 4;
            data[p] = SHADOW[0];
            data[p + 1] = SHADOW[1];
            data[p + 2] = SHADOW[2];
            data[p + 3] = Math.round(255 * shade * weight);
        }
    }
    const canvas = new OffscreenCanvas(w, h);
    canvas.getContext('2d').putImageData(out, 0, 0);
    return { canvas, box: [x0, y0, x0 + w * km, y0 + h * km] };
}

// Both sheets, coarsest first. The world sheet leaves the European one's area to it
export function loadRelief(frame) {
    const [world, europe] = SHEETS;
    return Promise.all([reproject(world, frame, europe.box), reproject(europe, frame)]);
}
