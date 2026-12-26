// Find room for names. A small copy of the map holds a number per cell for the area it
// belongs to. For each area, the best cell has the most free space around it for its text.
export const CELL = 6;
// Cells that already hold a name, a marker or a button
export const USED = -2;

// The color that stands for an area on the small map. Where pieces of one area meet, the canvas leaves a faint
// seam that shifts the color by a step, so these are four steps apart. Red gives the number, the rest confirm it.
export const code = id => [id, id * 23 + (id >> 6) * 11 + 40, id * 29 + 17].map(v => (v & 63) * 4 + 2);
const index = (r, g, b) => r >> 2 << 12 | g >> 2 << 6 | b >> 2;

export function readCells(ctx, w, h, count) {
    const ids = new Map(Array.from({ length: count }, (_, id) => [index(...code(id)), id]));
    const px = ctx.getImageData(0, 0, w, h).data, cells = new Int16Array(w * h).fill(-1);
    for (let i = 0; i < cells.length; i++)
        if (px[4 * i + 3] > 200) cells[i] = ids.get(index(px[4 * i], px[4 * i + 1], px[4 * i + 2])) ?? -1;
    return cells;
}

// wanted: Map of id -> { lines, width, height, max, min } with the text's size in pixels at 1px type
export function findRoom(cells, w, h, wanted) {
    const left = new Int16Array(cells.length), up = new Int16Array(cells.length);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        left[i] = x && cells[i - 1] === cells[i] ? left[i - 1] + 1 : 0;
        up[i] = y && cells[i - w] === cells[i] ? up[i - w] + 1 : 0;
    }
    const right = new Int16Array(cells.length), down = new Int16Array(cells.length), best = new Map();
    for (let y = h - 1, i = cells.length - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) {
        right[i] = x < w - 1 && cells[i + 1] === cells[i] ? right[i + 1] + 1 : 0;
        down[i] = y < h - 1 && cells[i + w] === cells[i] ? down[i + w] + 1 : 0;
        const want = wanted.get(cells[i]);
        if (!want) continue;
        const across = Math.min(left[i], right[i]) + .5, along = Math.min(up[i], down[i]) + .5;
        const size = 2 * CELL * Math.min(across / want.width, along / want.height);
        // a little credit for sitting in the middle of the area
        const score = Math.min(size, want.max) + .02 * Math.min(across, 3 * along);
        const list = best.get(cells[i]) ?? best.set(cells[i], []).get(cells[i]);
        if (list.length < 24 || score > list.at(-1).score) {
            list.push({ score, x, y, size });
            list.sort((a, b) => b.score - a.score);
            if (list.length > 24) list.pop();
        }
    }
    const found = new Map();
    for (const [id, list] of best) {
        const want = wanted.get(id);
        for (const { x, y, size } of list) {
            // the rows above and below may be narrower, so shrink until nearly all of the box fits. It may
            // cross a border a little, but never another name
            let s = Math.min(want.max, size * .92);
            for (; s >= want.min; s *= .9) {
                const rx = Math.max(0, Math.round(want.width * s / 2 / CELL)), ry = Math.max(0, Math.round(want.height * s / 2 / CELL));
                let inside = 0, all = 0;
                for (let yy = y - ry; yy <= y + ry; yy++) for (let xx = x - rx; xx <= x + rx; xx++) {
                    const cell = xx >= 0 && xx < w && yy >= 0 && yy < h ? cells[yy * w + xx] : USED;
                    all++;
                    if (cell === id) inside++; else if (cell === USED) inside = -Infinity;
                }
                if (inside / all > .93) break;
            }
            if (s >= want.min && s > (found.get(id)?.size ?? 0)) found.set(id, { x: (x + .5) * CELL, y: (y + .5) * CELL, size: s });
        }
    }
    return found;
}

// Boxes already taken on the map
export class Taken {
    boxes = [];

    free(x0, y0, x1, y1) {
        return !this.boxes.some(b => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]);
    }

    // How much of a box is taken
    covered(x0, y0, x1, y1) {
        return this.boxes.reduce((sum, b) => sum + Math.max(0, Math.min(x1, b[2]) - Math.max(x0, b[0])) * Math.max(0, Math.min(y1, b[3]) - Math.max(y0, b[1])), 0);
    }

    add(x0, y0, x1, y1) {
        this.boxes.push([x0, y0, x1, y1]);
    }
}
