// Aerial photographs of today's ground, from the U.S. Geological Survey's public map tiles.
// Nothing is requested until a view of today is drawn.
const SERVER = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile';
const LAST = 16, AT_ONCE = 8, KEEP = 500;

export function aerial(onChange) {
    const tiles = new Map();
    let queue = [], loading = 0, loaded = 0, failed = 0;

    function next() {
        while (loading < AT_ONCE && queue.length) {
            const key = queue.shift();
            if (tiles.has(key)) continue;
            const [z, x, y] = key.split('/'), image = new Image();
            loading++;
            tiles.set(key, { image, ready: false });
            image.crossOrigin = 'anonymous';
            image.onload = () => { tiles.get(key).ready = true; loaded++; done(); };
            // Worth another try after a while
            image.onerror = () => { failed++; done(); setTimeout(() => tiles.delete(key), 8000); };
            image.src = `${SERVER}/${z}/${y}/${x}`;
        }
    }
    function done() {
        loading--;
        if (tiles.size > KEEP) for (const [key, tile] of tiles) {
            if (tiles.size <= KEEP * .8) break;
            if (tile.ready) tiles.delete(key);
        }
        next();
        onChange();
    }

    return {
        // Returns how many are still missing. Draws the photographs under a view whose corners are given as fractions of the world
        draw(ctx, { left, top, size, width, height, ratio }) {
            const z = Math.max(8, Math.min(LAST, Math.round(Math.log2(size * ratio / 256) - .2))), n = 2 ** z, step = size / n;
            const wanted = [];
            let missing = 0;
            for (let x = Math.floor(left * n); x * step < left * size + width; x++) for (let y = Math.floor(top * n); y * step < top * size + height; y++) {
                const px = x * step - left * size, py = y * step - top * size, key = `${z}/${x}/${y}`;
                if (tiles.get(key)?.ready) { ctx.drawImage(tiles.get(key).image, px, py, step + .6, step + .6); continue; }
                missing++;
                if (!tiles.has(key)) wanted.push([Math.hypot(px + step / 2 - width / 2, py + step / 2 - height / 2), key]);
                for (let up = 1; up < 6; up++) {
                    const parent = tiles.get(`${z - up}/${x >> up}/${y >> up}`), part = 256 / 2 ** up;
                    if (!parent?.ready) continue;
                    ctx.drawImage(parent.image, (x % 2 ** up) * part, (y % 2 ** up) * part, part, part, px, py, step + .6, step + .6);
                    break;
                }
            }
            wanted.sort((a, b) => a[0] - b[0]);
            queue = [...wanted.map(w => w[1]), ...queue.filter(key => !wanted.some(w => w[1] === key))].slice(0, 120);
            next();
            return missing;
        },
        get broken() { return failed > 2 && !loaded; },
        get busy() { return loading > 0; },
    };
}
