// The map's colors, and what is drawn over the globe: the names of states and provinces, towns, and the family.
import { inYear } from './geo.js';
import { vector } from '/globe/js/geo.js';
import { CELL, Taken, USED, findRoom } from './labels.js';

// Muted tints of seven hues, as on an old hand-colored atlas. Neighbors differ in lightness as well as hue, so that
// color-blind readers can tell them apart. Everyone else is neutral.
export const COLORS = {
    de: '#ce8886', dd: '#b87376', pl: '#c5e1f3', cr: '#c5e1f3', ru: '#97c5b8',
    at: '#dcc795', tr: '#ad9076', ro: '#a5a2cb', us: '#c1c896',
};
// Deeper shades of the same hues, for the band inside each border and for stripes
export const EDGES = {
    de: '#9d5051', dd: '#8b4248', pl: '#78a1ba', cr: '#78a1ba', ru: '#4f8778',
    at: '#a38e58', tr: '#7b5d40', ro: '#6b6996', us: '#7d8648',
};
// Other states, land that no state held, the shore and stripes for any other country
export const NEUTRAL = '#e9dfc8', NONE = '#f6eedd', SHORE = '#4f6d70', GRAY = '#8f8576';
const INK = '#2f2820', BROWN = '#3d2f22', QUIET = '#6a5d4e', HALO = 'rgba(251, 247, 238, .78)';
const RED = '#9b2c1a', DARK = '#4a2e10', PAPER = '#fffcf5';
// Labels for groups of small states. An empty one leaves them unnamed
const SHORT = { hre: 'Holy Roman Empire', ds: 'German states', is: '', ge: 'Georgia', ci: 'North Caucasus', ad: '', sm: '', li: '' };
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

// A town's dot
function town(ctx, x, y) {
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, 7);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = DARK;
    ctx.stroke();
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

/** Everything written over the globe, on a canvas of its own the size of the globe's */
export class Labels {
    constructor(canvas, globe, story) {
        Object.assign(this, { canvas, globe, spot: null, family: null, buttons: [] });
        this.ctx = canvas.getContext('2d');
        this.cities = story.cities.map(c => ({ ...c, at: [c.lon, c.lat] })).sort((a, b) => a.rank - b.rank);
        this.places = story.places.map(p => ({ ...p, at: [p.lon, p.lat] }));
    }

    resize(w, h, dpr) {
        Object.assign(this, { w, h, dpr });
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        const { left, top } = this.canvas.getBoundingClientRect();
        this.buttons = [...this.canvas.parentElement.querySelectorAll('button')].map(b => b.getBoundingClientRect())
            .filter(b => b.width).map(b => [b.left - left - 3, b.top - top - 3, b.right - left + 3, b.bottom - top + 3]);
    }

    // Towns down to this rank are named at the current zoom, none on the whole globe
    get rank() { const k = this.globe.view.scale; return k > 1 ? 3 : k > .42 ? 2 : k > .12 ? 1 : 0; }

    toScreen(at) { return this.globe.toScreen(at); }

    /**
     * While the globe moves, the names stay where they were last placed and travel with the land: each is tied to
     * the point of the globe under it. Once the globe stands still they are placed afresh.
     */
    draw(year, moving = false) {
        const { ctx, globe, dpr } = this, units = globe.units;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (!units) return;
        const follow = moving && this.placed;
        this.recorded = follow ? null : [];
        this.anchor = null;
        const taken = new Taken();
        const mark = (x, y, size, m, pad = 2) => taken.add(x - m.width * size / 2 - pad, y - m.height * size / 2 - pad,
            x + m.width * size / 2 + pad, y + m.height * size / 2 + pad);
        // Keep clear of the buttons over the map
        for (const [x0, y0, x1, y1] of this.buttons) taken.add(x0, y0, x1, y1);
        // A ring around the chosen spot. A name beside it moves out a little
        const [sx, sy] = (this.spot && this.toScreen(this.spot)) ?? [-99, -99];
        const gap = (x, y, usual) => Math.hypot(x - sx, y - sy) < 4 ? 15 : usual;
        for (const [width, style] of [[5, HALO], [2.2, RED]]) {
            ctx.beginPath();
            ctx.arc(sx, sy, 11, 0, 7);
            ctx.lineWidth = width;
            ctx.strokeStyle = style;
            ctx.stroke();
        }
        const within = ([x, y], edge) => x > -edge && y > -edge && x < this.w + edge && y < this.h + edge;
        const scale = globe.view.scale;
        // Where the family lived this year: their faces over the town. The family's other places get rings,
        // a little smaller when zoomed out
        const size = Math.min(1, Math.max(.8, .55 + scale * .8)), R = Math.round(Math.min(24, Math.max(16, 15 + scale * 8)));
        const groups = new Map();
        for (const { person, place } of this.family?.residents(year) ?? []) {
            if (!groups.has(place.id)) groups.set(place.id, { place, people: [] });
            groups.get(place.id).people.push(person);
        }
        const homes = [...groups.values()].map(({ place, people }) => {
            const own = this.places.find(p => p.id === place.borders) ?? { name: place.name, at: place.at }, spot = this.toScreen(own.at);
            return spot && { ...own, people, home: true, r: R, x: spot[0], y: spot[1] };
        }).filter(m => m && within([m.x, m.y], 60));
        const rings = this.places.filter(p => !homes.some(m => m.id === p.id)).map(place => {
            const r = 8 * size, spot = this.toScreen(place.at);
            return spot && { ...place, r, x: spot[0], y: spot[1], head: spot[1] };
        }).filter(m => m && within([m.x, m.y], 40));
        for (const { x, y, r } of rings) {
            marker(ctx, x, y, r);
            taken.add(x - r, y - r, x + r, y + r);
        }
        for (const m of homes) {
            Object.assign(m, group(ctx, m.x, m.y, m.people, R, this.family.faces));
            taken.add(m.x - m.half - 2, m.head - R - 3, m.x + m.half + 2, m.head + R + 3);
            taken.add(m.x - 5, m.head, m.x + 5, m.y + 3);
        }
        this.markers = [...homes, ...rings];
        if (follow) {
            for (const item of this.placed) {
                const spot = globe.screenOf(item.p);
                if (!spot) continue;
                if (item.dot) town(ctx, ...spot);
                else this.write(item.lines, spot[0] + item.dx, spot[1] + item.dy, item.size, item.style, item.ink, item.spacing);
            }
            return;
        }
        // A family place stands in for a town under its marker, as Brandenburg does for Berlin
        const towns = this.cities.map(city => ({ rank: city.rank, name: inYear(city.names, year), at: city.at, spot: this.toScreen(city.at) }))
            .filter(({ name, rank, spot }) => name && rank <= this.rank && spot && within(spot, 0)
                && !this.markers.some(m => Math.hypot(m.x - spot[0], m.y - spot[1]) < m.r + 2));
        // Country names keep clear of the main towns if the map is wide enough
        const kept = towns.filter(({ rank }) => rank === 1 && this.w > 700);
        for (const { spot: [x, y] } of kept) taken.add(x - 4, y - 4, x + 4, y + 4);
        // Countries
        const nameOf = i => {
            const { unit, atlas } = units[i];
            if (!unit) return null;
            return (SHORT[unit.own] ?? atlas.name(unit, year).replace(/ \(.*\)$/, '')) || null;
        };
        const main = new Map();
        units.forEach(({ unit }, i) => { const n = nameOf(i); if (n) main.set(n, Boolean(COLORS[unit.own]) || main.get(n)); });
        // The main countries in spaced capitals, the rest smaller
        const named = this.names(nameOf, name => main.get(name)
            ? { max: 22, min: 9.5, style: '', caps: true, spacing: .14, ink: BROWN }
            : { max: 14, min: 9.5, style: '', ink: '#4a3c2e' }, taken, mark);
        for (const m of this.markers) {
            const here = m.home ? globe.at(m.at) : null, land = here?.atlas ? nameOf(globe.pieceOf(here)) : null;
            this.anchor = { p: vector(m.at), x: m.x, y: m.y };
            this.nameMarker(m, gap(m.x, m.y, m.home ? 6 : m.r + 4), named.includes(land) ? null : land, taken);
        }
        // Towns, unless there is no room for the name
        for (const place of towns) {
            const { name, spot: [x, y], at } = place;
            this.anchor = { p: vector(at), x, y };
            if (!kept.includes(place) && !taken.free(x - 3, y - 3, x + 3, y + 3) || !this.beside(name, x, y, gap(x, y, 6), 12, '', taken)) continue;
            town(ctx, x, y);
            this.recorded.push({ p: vector(at), dot: true });
            taken.add(x - 4, y - 4, x + 4, y + 4);
        }
        // Provinces, once they are big enough to read
        this.anchor = null;
        if (scale > .2) this.names(i => {
            const { territory, atlas } = units[i], t = atlas.territories[territory];
            return t ? t.replace(/ \(.*\)$/, '') : null;
        }, () => ({ max: 12.5, min: 9.5, style: 'italic', ink: QUIET }), taken, mark);
        this.placed = this.recorded;
    }

    // Write the names of areas where they fit, and return those names
    names(keyOf, looks, taken, mark) {
        const keys = [], ids = new Map();
        const perPiece = this.globe.pieces.map((_, i) => {
            const key = keyOf(i);
            if (key == null) return 0;
            if (!ids.has(key)) { ids.set(key, keys.length); keys.push(key); }
            return ids.get(key) + 1;
        });
        if (!keys.length) return [];
        const { cells: raw, w, h } = this.globe.cells(i => perPiece[i], CELL), cells = new Int16Array(w * h), wanted = new Map();
        for (let i = 0; i < cells.length; i++) cells[i] = raw[i] - 1;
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

    // `spacing` is the room between letters, in parts of the size. A name written while placing the names is kept,
    // tied to the point of the globe it belongs to: `anchor`, or else the one under it
    write(lines, x, y, size, style = '', ink = INK, spacing = 0) {
        const { ctx } = this;
        if (this.recorded) {
            const tie = this.anchor ?? { p: this.globe.view.pick(x, y), x, y };
            if (tie.p) this.recorded.push({ p: tie.p, dx: x - tie.x, dy: y - tie.y, lines, size, style, ink, spacing });
        }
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

    // The family place whose marker is at a point on the screen
    markerAt([px, py]) {
        return this.markers?.find(({ x, y, head, r, half, home }) => home
            ? Math.abs(px - x) < half + 2 && py > head - r - 3 && py < Math.max(head + r + 3, y + 2)
            : Math.hypot(px - x, py - head) < r + 3);
    }
}
