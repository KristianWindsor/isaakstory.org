// Draws one year of the atlas on a canvas and handles moving, zooming and picking.
import { inYear, project } from './geo.js';
import { CELL, Taken, USED, code, findRoom, readCells } from './labels.js';

// Muted tints of six hues, as on an old hand-colored atlas. Neighbors differ in lightness as well as hue, so that
// color-blind readers can tell them apart. Everyone else is neutral.
export const COLORS = {
    de: '#ce8886', dd: '#b87376', pl: '#c5e1f3', cr: '#c5e1f3', ru: '#97c5b8',
    at: '#dcc795', tr: '#ad9076', ro: '#a5a2cb',
};
// Deeper shades of the same hues, for the band inside each border and for stripes
export const EDGES = {
    de: '#9d5051', dd: '#8b4248', pl: '#78a1ba', cr: '#78a1ba', ru: '#4f8778',
    at: '#a38e58', tr: '#7b5d40', ro: '#6b6996',
};
// The globe's paper, sea and shore
const NEUTRAL = '#e9dfc8', OUTSIDE = '#f3ecdc', SEA = '#d2dedb', SHORE = '#4f6d70', RIVER = '#6f97a3';
const INK = '#2f2820', BROWN = '#3d2f22', QUIET = '#6a5d4e', HALO = 'rgba(251, 247, 238, .78)';
const GRAY = '#8f8576', RED = '#9b2c1a', DARK = '#4a2e10', PAPER = '#fffcf5';
// Labels for groups of small states. An empty one leaves them unnamed
const SHORT = { hre: 'Holy Roman Empire', ds: 'German states', is: '', ge: 'Georgia', ci: 'North Caucasus', ad: '', sm: '', li: '' };
// The mapped area in map kilometers: west, north, east, south
export const FRAME = [-2560, -2200, 2050, 1950];
const SEA_MARGIN = 240; // pixels of sea drawn beyond each side of the view, for panning
const FAMILIES = "Georgia, 'Times New Roman', serif";
// Browsers without spacing between letters leave the capitals tight
const SPACED = 'letterSpacing' in CanvasRenderingContext2D.prototype;

export const color = own => COLORS[own] ?? NEUTRAL;

// Diagonal stripes in the deeper color of the country in control, or a gray lattice for contested land
export function stripes(ctx, own, scale = 1) {
    const n = Math.round(10 * scale), tile = new OffscreenCanvas(n, n), c = tile.getContext('2d');
    c.strokeStyle = own === 'cz0' ? GRAY : EDGES[own] ?? GRAY;
    c.globalAlpha = own === 'cz0' ? 1 : .72;
    c.lineWidth = own === 'cz0' ? scale : 2.6 * scale;
    c.beginPath();
    for (const d of [-n, 0, n]) {
        c.moveTo(d - n / 2, n * 1.5);
        c.lineTo(d + n * 1.5, -n / 2);
        if (own === 'cz0') {
            c.moveTo(d - n / 2, -n / 2);
            c.lineTo(d + n * 1.5, n * 1.5);
        }
    }
    c.stroke();
    return ctx.createPattern(tile, 'repeat');
}

// Marks a family place with a ring of radius r, like the places on the globe
export function marker(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.lineWidth = 3 + r * .45;
    ctx.strokeStyle = HALO;
    ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.lineWidth = r * .4;
    ctx.strokeStyle = DARK;
    ctx.stroke();
}

// The family members who lived at a place: portraits, or initials, in rings of their colors, as on the globe.
// They stand on a short stem over the town at x, y, or without one are centered there. Returns the height of the
// middle of the faces and half the width of the row
export function group(ctx, x, y, people, r, faces, stem = true) {
    const step = r * 1.62, head = stem ? y - r - 11 : y, mid = x;
    const half = (people.length - 1) * step / 2 + r + 1.5;
    if (stem) {
        ctx.beginPath();
        ctx.moveTo(mid - r * .42, head + r * .5);
        ctx.lineTo(mid, y);
        ctx.lineTo(mid + r * .42, head + r * .5);
        ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = HALO;
        ctx.stroke();
        ctx.fillStyle = DARK;
        ctx.fill();
    }
    people.forEach((person, i) => {
        const cx = mid + (i - (people.length - 1) / 2) * step, image = faces?.get(person.id);
        ctx.save();
        ctx.shadowColor = 'rgba(40, 25, 8, .35)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(cx, head, r + 1.5, 0, 7);
        ctx.fillStyle = person.color;
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, head, r - 1.5, 0, 7);
        ctx.clip();
        ctx.fillStyle = '#efe4cd';
        ctx.fillRect(cx - r, head - r, 2 * r, 2 * r);
        if (image?.complete && image.naturalWidth) ctx.drawImage(image, cx - r + 1.5, head - r + 1.5, 2 * r - 3, 2 * r - 3);
        else {
            ctx.fillStyle = DARK;
            ctx.font = `${Math.round(r * 1.05)}px ${FAMILIES}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(person.initials ?? person.short[0], cx, head + 1);
        }
        ctx.restore();
    });
    return { head, half };
}

export class MapView {
    constructor(canvas, atlas, story) {
        Object.assign(this, { canvas, atlas, year: 1793, spot: null, flash: 0, patterns: new Map() });
        this.ctx = canvas.getContext('2d');
        this.small = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
        const place = item => ({ ...item, at: project(item.lon, item.lat) });
        this.cities = story.cities.map(place).sort((a, b) => a.rank - b.rank);
        this.places = story.places.map(place).map(p => ({ ...p, region: this.region(p.at) }));
        this.x = 0;
        this.y = 0;
        this.scale = .4; // pixels per kilometer
        this.controls();
        new ResizeObserver(() => this.resize()).observe(canvas);
        this.resize();
    }

    resize() {
        const { clientWidth: w, clientHeight: h } = this.canvas;
        if (!w || !h) return;
        this.w = w;
        this.h = h;
        const { left, top } = this.canvas.getBoundingClientRect();
        this.buttons = [...this.canvas.parentElement.querySelectorAll('button')].map(b => b.getBoundingClientRect())
            .map(b => [b.left - left - 3, b.top - top - 3, b.right - left + 3, b.bottom - top + 3]);
        this.dpr = Math.min(devicePixelRatio || 1, 2);
        this.canvas.width = w * this.dpr;
        this.canvas.height = h * this.dpr;
        this.patterns.clear();
        this.seaCache = null;
        if (this.box) this.fit(this.box); else this.draw();
    }

    // Show an area given as [west, north, east, south] in map kilometers
    fit(box) {
        this.box = box;
        const [x0, y0, x1, y1] = box;
        this.scale = Math.min(this.w / (x1 - x0), this.h / (y1 - y0));
        this.x = (x0 + x1) / 2;
        this.y = (y0 + y1) / 2;
        this.draw();
    }

    move(dx, dy) {
        this.look(this.x - dx / this.scale, this.y - dy / this.scale);
    }

    zoom(by, sx = this.w / 2, sy = this.h / 2) {
        const [x, y] = this.toMap(sx, sy), whole = Math.min(this.w / (FRAME[2] - FRAME[0]), this.h / (FRAME[3] - FRAME[1]));
        this.scale = Math.min(8, Math.max(whole, this.scale * by));
        this.look(x - (sx - this.w / 2) / this.scale, y - (sy - this.h / 2) / this.scale);
    }

    // Center the view on a point, which has to be on the map
    look(x, y) {
        this.box = null;
        this.x = Math.min(FRAME[2], Math.max(FRAME[0], x));
        this.y = Math.min(FRAME[3], Math.max(FRAME[1], y));
        this.draw();
    }

    toMap(sx, sy) { return [this.x + (sx - this.w / 2) / this.scale, this.y + (sy - this.h / 2) / this.scale]; }
    toScreen([x, y]) { return [(x - this.x) * this.scale + this.w / 2, (y - this.y) * this.scale + this.h / 2]; }

    // Towns down to this rank are named at the current zoom
    get rank() { return this.scale > 1 ? 3 : this.scale > .42 ? 2 : 1; }

    region([x, y]) {
        const { ctx } = this;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        return this.atlas.regions.findIndex(({ box: b, path }) =>
            x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && ctx.isPointInPath(path, x, y, 'evenodd'));
    }

    show(year, flash) {
        const before = this.year;
        this.year = year;
        if (flash && before !== year) this.startFlash();
        this.draw();
    }

    // Briefly lighten the land that changed hands during the year
    startFlash() {
        cancelAnimationFrame(this.flashing);
        const started = performance.now(), step = now => {
            this.flash = Math.max(0, 1 - (now - started) / 1100);
            this.draw();
            if (this.flash) this.flashing = requestAnimationFrame(step);
        };
        this.flash = 1;
        this.flashing = requestAnimationFrame(step);
    }

    draw() {
        this.queued ??= requestAnimationFrame(() => {
            this.queued = null;
            this.paint();
        });
    }

    paint() {
        const { ctx, atlas, year, scale: k, dpr } = this, state = atlas.year(year), view = this.visible();
        const matrix = new DOMMatrix([k * dpr, 0, 0, k * dpr, (this.w / 2 - this.x * k) * dpr, (this.h / 2 - this.y * k) * dpr]);
        const onScreen = path => { const p = new Path2D(); p.addPath(path, matrix); return p; };
        const px = 1 / k;
        const line = (path, style, width, dash = []) => {
            ctx.strokeStyle = style;
            ctx.lineWidth = width * px;
            ctx.setLineDash(dash.map(d => d * px));
            ctx.stroke(path);
        };

        // Sort the lines first: the colored bands follow the borders
        const coast = new Path2D(), border = new Path2D(), inner = new Path2D(), status = new Path2D(), bands = new Map();
        const add = (map, key, path) => { if (!map.has(key)) map.set(key, new Path2D()); map.get(key).addPath(path); };
        for (const { path, left, right } of atlas.arcs) {
            if (left < 0 || right < 0) { coast.addPath(path); continue; }
            const [a, ta] = state[left], [b, tb] = state[right];
            if (a !== b) {
                const u = atlas.units[a], v = atlas.units[b];
                if (u && v && u.own === v.own && u.title === v.title) status.addPath(path);
                else {
                    border.addPath(path);
                    for (const own of [u?.own, v?.own]) if (COLORS[own] && u?.own !== v?.own) add(bands, own, path);
                }
            } else if (ta !== tb) inner.addPath(path);
        }

        this.sea(coast);
        ctx.setTransform(matrix);
        ctx.lineJoin = ctx.lineCap = 'round';

        const fills = new Map(), over = new Map(), changed = new Path2D();
        const last = this.flash ? atlas.year(Math.max(1700, year - 1)) : null;
        for (const i of view) {
            const unit = atlas.units[state[i][0]], { path } = atlas.regions[i];
            if (!unit) continue;
            add(fills, COLORS[unit.own] ? unit.own : '', path);
            if (unit.own === 'cz0') add(over, 'cz0', path);
            if (unit.by) add(over, unit.by, path);
            if (last && last[i][0] !== state[i][0]) {
                const old = atlas.units[last[i][0]];
                if (old && (old.own !== unit.own || old.by !== unit.by)) changed.addPath(path);
            }
        }
        for (const [own, path] of fills) {
            ctx.fillStyle = color(own);
            ctx.fill(path, 'evenodd');
        }
        // A band of deeper color just inside each border
        for (const [own, path] of bands) {
            if (!fills.has(own)) continue;
            ctx.save();
            ctx.clip(fills.get(own), 'evenodd');
            line(path, EDGES[own], 9);
            ctx.restore();
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        for (const [own, path] of over) {
            if (!this.patterns.has(own)) this.patterns.set(own, stripes(ctx, own, dpr));
            ctx.fillStyle = this.patterns.get(own);
            ctx.fill(onScreen(path), 'evenodd');
        }
        ctx.setTransform(matrix);
        // The relief is about 1.6 km to a pixel, so it fades when zoomed in further than that
        ctx.globalAlpha = Math.max(.3, Math.min(1, 1 - (k - 1.5) / 4));
        for (const { canvas, box: [x0, y0, x1, y1] } of this.relief ?? []) ctx.drawImage(canvas, x0, y0, x1 - x0, y1 - y0);
        ctx.globalAlpha = 1;
        if (this.flash) {
            ctx.fillStyle = `rgba(255, 252, 245, ${.7 * this.flash})`;
            ctx.fill(changed, 'evenodd');
        }
        ctx.fillStyle = SEA;
        ctx.fill(atlas.lakes, 'evenodd');
        line(atlas.lakes, SHORE, .6);
        ctx.strokeStyle = RIVER;
        ctx.globalAlpha = .85;
        ctx.lineWidth = Math.min(1.5, .55 + k * .55) * px;
        ctx.stroke(atlas.rivers);
        ctx.globalAlpha = 1;

        line(coast, SHORE, .9);
        line(inner, 'rgba(61, 47, 34, .5)', .9, [3.5, 3]);
        line(status, 'rgba(61, 47, 34, .7)', .9);
        line(border, 'rgba(48, 36, 26, .92)', Math.min(1.7, .9 + k * .45));
        ctx.setLineDash([]);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.label(state, view);
        this.onpaint?.();
    }

    // The sea, with lines along the shore as on an engraved chart, and the land beyond the map. They don't
    // change with the year, so they are drawn once for a larger area, which panning then moves around
    sea(coast) {
        const { ctx, dpr, scale: k } = this, old = this.seaCache;
        const [x0, y0] = this.toMap(0, 0), [x1, y1] = this.toMap(this.w, this.h);
        clearTimeout(this.seaTimer);
        if (!old || old.dpr !== dpr || x0 < old.box[0] || y0 < old.box[1] || x1 > old.box[2] || y1 > old.box[3]) this.seaCache = this.drawSea(coast);
        // While zooming in, stretch the old picture, and draw it afresh once the zoom stops
        else if (old.scale !== k) this.seaTimer = setTimeout(() => { this.seaCache = null; this.draw(); }, 160);
        const { canvas, box, scale } = this.seaCache, [left, top] = this.toScreen(box);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (scale === k) ctx.drawImage(canvas, Math.round(left * dpr), Math.round(top * dpr));
        else ctx.drawImage(canvas, left * dpr, top * dpr, (box[2] - box[0]) * k * dpr, (box[3] - box[1]) * k * dpr);
    }

    drawSea(coast) {
        const { dpr, scale: k } = this, w = Math.ceil((this.w + 2 * SEA_MARGIN) * dpr), h = Math.ceil((this.h + 2 * SEA_MARGIN) * dpr);
        const [x0, y0] = this.toMap(-SEA_MARGIN, -SEA_MARGIN), box = [x0, y0, x0 + w / dpr / k, y0 + h / dpr / k];
        const canvas = this.seaCache?.canvas.width === w && this.seaCache.canvas.height === h ? this.seaCache.canvas : new OffscreenCanvas(w, h);
        const c = canvas.getContext('2d'), px = 1 / k;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = SEA;
        c.fillRect(0, 0, w, h);
        c.setTransform(k * dpr, 0, 0, k * dpr, -x0 * k * dpr, -y0 * k * dpr);
        c.lineJoin = c.lineCap = 'round';
        const shore = new Path2D();
        shore.addPath(coast);
        shore.addPath(this.atlas.outside);
        for (const [gap, strength] of [[19, .1], [13, .16], [7.5, .24]]) {
            for (const [style, width] of [[`rgba(79, 109, 112, ${strength})`, 2 * gap + 1], [SEA, 2 * gap - .8]]) {
                c.strokeStyle = style;
                c.lineWidth = width * px;
                c.stroke(shore);
            }
        }
        c.fillStyle = OUTSIDE;
        c.fill(this.atlas.outside, 'evenodd');
        return { canvas, box, scale: k, dpr };
    }

    visible() {
        const [x0, y0] = this.toMap(0, 0), [x1, y1] = this.toMap(this.w, this.h), list = [];
        this.atlas.regions.forEach(({ box: b }, i) => { if (b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0) list.push(i); });
        return list;
    }

    // Cells of the small map, numbered by the given key for each region
    cells(view, keyOf) {
        const { small, scale: k } = this, w = Math.ceil(this.w / CELL), h = Math.ceil(this.h / CELL);
        if (small.canvas.width !== w || small.canvas.height !== h) Object.assign(small.canvas, { width: w, height: h });
        small.setTransform(1, 0, 0, 1, 0, 0);
        small.clearRect(0, 0, w, h);
        small.setTransform(k / CELL, 0, 0, k / CELL, (this.w / 2 - this.x * k) / CELL, (this.h / 2 - this.y * k) / CELL);
        const paths = new Map();
        for (const i of view) {
            const key = keyOf(i);
            if (key === null) continue;
            if (!paths.has(key)) paths.set(key, new Path2D());
            paths.get(key).addPath(this.atlas.regions[i].path);
        }
        const keys = [...paths.keys()];
        keys.forEach((key, id) => {
            small.fillStyle = `rgb(${code(id)})`;
            small.fill(paths.get(key), 'evenodd');
        });
        return { cells: readCells(small, w, h, keys.length), keys, w, h };
    }

    // `spacing` is the room between letters, in parts of the size
    write(lines, x, y, size, style = '', ink = INK, spacing = 0) {
        const { ctx } = this;
        ctx.font = `${style} ${size}px ${FAMILIES}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        if (SPACED) ctx.letterSpacing = `${spacing * size}px`;
        // The space after the last letter would push the name off center
        const shift = SPACED ? spacing * size / 2 : 0;
        lines.forEach((line, i) => {
            const at = y + (i - (lines.length - 1) / 2) * size * 1.1;
            ctx.strokeStyle = HALO;
            ctx.lineWidth = Math.max(2.5, size * .2);
            ctx.strokeText(line, x + shift, at);
            ctx.fillStyle = ink;
            ctx.fillText(line, x + shift, at);
        });
        if (SPACED) ctx.letterSpacing = '0px';
    }

    // Text in the shape that suits it: one line, or two when it is long
    measure(text, style, spacing = 0) {
        // On a narrow map a name may also break after a dash
        const { ctx } = this, words = text.split(this.w < 500 ? / |(?<=–)/ : ' ');
        ctx.font = `${style} 20px ${FAMILIES}`;
        if (SPACED) ctx.letterSpacing = `${spacing * 20}px`;
        let lines = [text];
        if (text.length > 11 && words.length > 1) {
            const width = split => Math.max(words.slice(0, split).join(' ').length, words.slice(split).join(' ').length);
            const split = words.map((_, i) => i).slice(1).sort((a, b) => width(a) - width(b))[0];
            lines = [words.slice(0, split).join(' '), words.slice(split).join(' ')];
        }
        const width = Math.max(...lines.map(l => ctx.measureText(l).width)) / 20 + .3;
        if (SPACED) ctx.letterSpacing = '0px';
        return { lines, width, height: lines.length * 1.1 + .1 };
    }

    label(state, view) {
        const { atlas, year } = this, taken = new Taken(), { ctx } = this;
        const mark = (x, y, size, m, pad = 2) => taken.add(x - m.width * size / 2 - pad, y - m.height * size / 2 - pad,
            x + m.width * size / 2 + pad, y + m.height * size / 2 + pad);

        // Keep clear of the buttons over the map
        for (const [x0, y0, x1, y1] of this.buttons) taken.add(x0, y0, x1, y1);
        // A ring around the chosen spot. A name beside it moves out a little
        const [sx, sy] = this.spot ? this.toScreen(this.spot) : [-99, -99];
        const gap = (x, y, usual) => Math.hypot(x - sx, y - sy) < 4 ? 15 : usual;
        for (const [width, style] of [[5, HALO], [2.2, RED]]) {
            ctx.beginPath();
            ctx.arc(sx, sy, 11, 0, 7);
            ctx.lineWidth = width;
            ctx.strokeStyle = style;
            ctx.stroke();
        }
        const within = ([x, y], edge) => x > -edge && y > -edge && x < this.w + edge && y < this.h + edge;
        // Where the family lived this year: their faces over the town. The family's other places get rings,
        // a little smaller when zoomed out
        const size = Math.min(1, Math.max(.8, .55 + this.scale * .8)), R = Math.round(Math.min(24, Math.max(16, 15 + this.scale * 8)));
        const groups = new Map();
        for (const { person, place } of this.family?.residents(year) ?? []) {
            if (!groups.has(place.id)) groups.set(place.id, { place, people: [] });
            groups.get(place.id).people.push(person);
        }
        const homes = [...groups.values()].filter(g => g.place.inside).map(({ place, people }) => {
            const own = this.places.find(p => p.id === place.borders) ?? { name: place.name, at: place.spot }, [x, y] = this.toScreen(own.at);
            return { ...own, region: own.region ?? this.region(own.at), people, home: true, r: R, x, y };
        }).filter(({ x, y }) => within([x, y], 60));
        const rings = this.places.filter(p => !homes.some(m => m.id === p.id)).map(place => {
            const r = 8 * size, [x, y] = this.toScreen(place.at);
            return { ...place, r, x, y, head: y };
        }).filter(({ x, y }) => within([x, y], 40));
        for (const { x, y, r } of rings) {
            marker(ctx, x, y, r);
            taken.add(x - r, y - r, x + r, y + r);
        }
        for (const m of homes) {
            Object.assign(m, group(ctx, m.x, m.y, m.people, R, this.family.faces));
            taken.add(m.x - m.half - 2, m.head - R - 3, m.x + m.half + 2, m.head + R + 3);
            taken.add(m.x - 5, m.head, m.x + 5, m.y + 3);
        }
        // Family members far from the map stand at its west edge, toward America
        const away = [...groups.values()].filter(g => !g.place.inside);
        this.away = null;
        if (away.length) {
            const people = away.flatMap(g => g.people), r = R, half = (people.length - 1) * r * .81 + r + 1.5;
            const x = 22 + half, y = Math.max(80, this.h * .5);
            group(ctx, x, y, people, r, this.family.faces, false);
            ctx.beginPath();
            ctx.moveTo(6, y);
            ctx.lineTo(15, y - 7);
            ctx.lineTo(15, y + 7);
            ctx.closePath();
            ctx.fillStyle = DARK;
            ctx.fill();
            // Every American home of theirs was in Dakota, but say America if that ever changes
            const title = away.every(g => /Dakota$/.test(g.place.today ?? '')) ? 'In Dakota' : 'In America', where = away.map(g => g.place.name).join(' and ');
            ctx.font = `12px ${FAMILIES}`;
            const wide = Math.max(half, ctx.measureText(where).width / 2 + 2, 45), tx = Math.max(x, wide + 8);
            this.write([title], tx, y + r + 11, 14, 'bold', DARK);
            this.write([where], tx, y + r + 27, 12, '', INK);
            this.away = [Math.min(x - half, tx - wide) - 4, y - r - 4, Math.max(x + half, tx + wide) + 4, y + r + 34];
            taken.add(...this.away);
        }
        this.markers = [...homes, ...rings];
        // A family place stands in for a town under its marker, as Brandenburg does for Berlin
        const towns = this.cities.map(city => ({ rank: city.rank, name: inYear(city.names, year), spot: this.toScreen(city.at) }))
            .filter(({ name, rank, spot }) => name && rank <= this.rank && within(spot, 0)
                && !this.markers.some(m => Math.hypot(m.x - spot[0], m.y - spot[1]) < m.r + 2));
        // Country names keep clear of the main towns if the map is wide enough
        const kept = towns.filter(({ rank }) => rank === 1 && this.w > 700);
        for (const { spot: [x, y] } of kept) taken.add(x - 4, y - 4, x + 4, y + 4);
        // Countries
        const nameOf = i => {
            const unit = atlas.units[state[i][0]];
            if (!unit) return null;
            return (SHORT[unit.own] ?? atlas.name(unit, year).replace(/ \(.*\)$/, '')) || null;
        };
        const main = new Map();
        for (const i of view) { const n = nameOf(i); if (n) main.set(n, Boolean(COLORS[atlas.units[state[i][0]].own]) || main.get(n)); }
        // The six main countries in spaced capitals, the rest smaller
        const named = this.names(view, nameOf, name => main.get(name)
            ? { max: 22, min: 9.5, style: '', caps: true, spacing: .14, ink: BROWN }
            : { max: 14, min: 9.5, style: '', ink: '#4a3c2e' }, taken, mark);
        for (const m of this.markers) {
            const land = m.home ? nameOf(m.region) : null;
            this.nameMarker(m, gap(m.x, m.y, m.home ? 6 : m.r + 4), named.includes(land) ? null : land, taken);
        }
        // Towns, unless there is no room for the name
        for (const town of towns) {
            const { name, spot: [x, y] } = town;
            if (!kept.includes(town) && !taken.free(x - 3, y - 3, x + 3, y + 3) || !this.beside(name, x, y, gap(x, y, 6), 12, '', taken)) continue;
            ctx.beginPath();
            ctx.arc(x, y, 2.5, 0, 7);
            ctx.fillStyle = PAPER;
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = DARK;
            ctx.stroke();
            taken.add(x - 4, y - 4, x + 4, y + 4);
        }
        // Provinces
        this.names(view, i => {
            const t = atlas.territories[state[i][1]];
            return t ? t.replace(/ \(.*\)$/, '') : null;
        }, () => ({ max: 12.5, min: 9.5, style: 'italic', ink: QUIET }), taken, mark);
    }

    // Write the names of areas where they fit, and return those names
    names(view, keyOf, looks, taken, mark) {
        const { cells, keys, w, h } = this.cells(view, keyOf), wanted = new Map();
        // leave the space already used for other names free
        for (const [x0, y0, x1, y1] of taken.boxes)
            for (let y = Math.max(0, Math.floor(y0 / CELL)); y <= Math.min(h - 1, Math.floor(y1 / CELL)); y++)
                for (let x = Math.max(0, Math.floor(x0 / CELL)); x <= Math.min(w - 1, Math.floor(x1 / CELL)); x++) cells[y * w + x] = USED;
        keys.forEach((key, id) => {
            const look = looks(key);
            wanted.set(id, { ...this.measure(look.caps ? key.toUpperCase() : key, look.style, look.spacing), ...look });
        });
        const found = findRoom(cells, w, h, wanted);
        for (const [id, { x, y, size }] of found) {
            const m = wanted.get(id);
            this.write(m.lines, x, y, size, m.style, m.ink, m.spacing);
            mark(x, y, size, m);
        }
        return [...found.keys()].map(id => keys[id]);
    }

    // Write a name next to its point. Returns false if there is no room
    beside(text, x, y, gap, size, style, taken) {
        const { ctx } = this;
        ctx.font = `${style} ${size}px ${FAMILIES}`;
        const w = ctx.measureText(text).width, h = size * .62;
        const spots = [[x + gap + w / 2, y], [x - gap - w / 2, y], [x, y - gap - h], [x, y + gap + h], [x + gap, y - gap - h], [x - gap, y - gap - h], [x + gap, y + gap + h], [x - gap, y + gap + h]];
        const at = spots.find(([cx, cy]) => cx - w / 2 > 0 && cx + w / 2 < this.w && taken.free(cx - w / 2 - 1, cy - h, cx + w / 2 + 1, cy + h));
        if (!at) return false;
        this.write([text], at[0], at[1], size, style);
        taken.add(at[0] - w / 2 - 2, at[1] - h, at[0] + w / 2 + 2, at[1] + h);
        return true;
    }

    // Write the name of a family place in the clearest spot around its marker. If the country they lived in
    // had no room for its own name, that goes underneath
    nameMarker({ name, x, y, r, head, home }, gap, land, taken) {
        const { ctx } = this, size = home ? 16 : 13, width = (text, px) => {
            ctx.font = `bold ${px}px ${FAMILIES}`;
            return ctx.measureText(text).width;
        };
        const w = Math.max(width(name, size), land ? width(land, 12) : 0) / 2, h = size * .62 + (land ? 7 : 0);
        // Beside the town, but clear of the pin's head
        const foot = home ? Math.max(y, head + r + h + .5) : y, out = r + 5 + w, above = head - r - 2 - h, below = y + gap - 2 + h;
        const spots = [[x + gap + w, foot], [x - gap - w, foot],
            ...home ? [[x + out, head], [x - out, head], [x, below], [x, above]] : [[x, above], [x, below]],
            [x + gap, above], [x - gap, above], [x + gap, below], [x - gap, below]];
        const covered = ([cx, cy]) => taken.covered(cx - w - 1, cy - h, cx + w + 1, cy + h);
        const seen = spots.filter(([cx]) => cx - w > 0 && cx + w < this.w);
        // Where the family lived is always named. Another place goes unnamed if every spot is taken
        const free = seen.find(s => !covered(s));
        if (!free && !home) return;
        const [cx, cy] = free ?? seen.sort((a, b) => covered(a) - covered(b))[0] ?? spots[0];
        this.write([name], cx, land ? cy - 7 : cy, size, 'bold', home ? RED : INK);
        if (land) this.write([land], cx, cy + size * .6, 12, 'bold', BROWN);
        taken.add(cx - w - 2, cy - h, cx + w + 2, cy + h);
    }

    // The family place whose marker is at a point on the screen, or { away: true } for the family in America
    markerAt([px, py]) {
        if (this.away && px >= this.away[0] && px <= this.away[2] && py >= this.away[1] && py <= this.away[3]) return { away: true };
        return this.markers?.find(({ x, y, head, r, half, home }) => home
            ? Math.abs(px - x) < half + 2 && py > head - r - 3 && py < Math.max(head + r + 3, y + 2)
            : Math.hypot(px - x, py - head) < r + 3);
    }

    controls() {
        const { canvas } = this, down = new Map();
        let moved = 0, spread = 0;
        const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        canvas.addEventListener('pointerdown', e => {
            if (e.button) return;
            canvas.setPointerCapture(e.pointerId);
            if (!down.size) moved = 0;
            down.set(e.pointerId, at(e));
            spread = 0;
            this.onhover?.(null);
        });
        canvas.addEventListener('pointermove', e => {
            const p = at(e), old = down.get(e.pointerId);
            if (!old) { if (e.pointerType === 'mouse') this.onhover?.(p); return; }
            down.set(e.pointerId, p);
            if (down.size === 1) {
                moved += Math.hypot(p[0] - old[0], p[1] - old[1]);
                if (moved > 5) { canvas.classList.add('dragging'); this.move(p[0] - old[0], p[1] - old[1]); }
            } else {
                moved = 99;
                const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
                if (spread) this.zoom(d / spread, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
                this.move((p[0] - old[0]) / 2, (p[1] - old[1]) / 2);
                spread = d;
            }
        });
        const up = e => {
            if (!down.delete(e.pointerId)) return;
            spread = 0;
            if (down.size) return;
            canvas.classList.remove('dragging');
            if (e.type === 'pointerup' && moved <= 5) this.onpick?.(at(e), e.pointerType);
        };
        canvas.addEventListener('pointerup', up);
        canvas.addEventListener('pointercancel', up);
        canvas.addEventListener('pointerleave', () => this.onhover?.(null));
        canvas.addEventListener('wheel', e => {
            e.preventDefault();
            this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : e.ctrlKey ? .01 : .0022)), ...at(e));
        }, { passive: false });
        canvas.addEventListener('keydown', e => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
            if (step) this.move(...step);
            else if (e.key === '+' || e.key === '=') this.zoom(1.3);
            else if (e.key === '-') this.zoom(1 / 1.3);
            else return;
            e.preventDefault();
        });
    }
}
