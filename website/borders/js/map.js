// Draws one year of the atlas on a canvas and handles moving, zooming and picking.
import { inYear, project } from './geo.js';
import { CELL, Taken, USED, code, findRoom, readCells } from './labels.js';

// Six hues that stay apart for color-blind readers. Everyone else is neutral.
export const COLORS = {
    de: '#7ab0f2', dd: '#5b93dc', pl: '#ef92ab', cr: '#ef92ab', ru: '#349b78',
    at: '#cbb74d', tr: '#b06d2e', ro: '#8872bd',
};
const NEUTRAL = '#e6dfd2', OUTSIDE = '#f1ede4', SEA = '#d3e0e3', INK = '#2a211a', HALO = 'rgba(255, 252, 246, .82)';
const GRAY = '#968c7e', RED = '#8c1c13', PAPER = '#fffdf8';
// Labels for groups of small states. An empty one leaves them unnamed
const SHORT = { hre: 'Holy Roman Empire', ds: 'German states', is: '', ge: 'Georgia', ci: 'North Caucasus', ad: '', sm: '', li: '' };
// The mapped area in map kilometers: west, north, east, south
const FRAME = [-2560, -2200, 2050, 1950];
const FAMILIES = "Georgia, 'Times New Roman', serif";

export const color = own => COLORS[own] ?? NEUTRAL;

// Diagonal stripes in the color of the country in control, or a gray lattice for contested land
export function stripes(ctx, own, scale = 1) {
    const n = Math.round(10 * scale), tile = new OffscreenCanvas(n, n), c = tile.getContext('2d');
    c.strokeStyle = own === 'cz0' ? GRAY : COLORS[own] ?? GRAY;
    c.lineWidth = own === 'cz0' ? scale : 3.4 * scale;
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

// Marks a family place with a star in a circle of radius r. Where they lived that year it's a solid pin with its tip on the town
const NECK = 2.1; // from the tip to the middle of the pin's head, in radii
export function marker(ctx, x, y, r, home) {
    const head = home ? y - NECK * r : y, side = home ? Math.acos(1 / NECK) : 0, star = new Path2D();
    ctx.beginPath();
    ctx.arc(x, head, r, Math.PI / 2 + side, Math.PI * 2.5 - side);
    if (home) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = HALO;
    ctx.stroke();
    ctx.fillStyle = home ? RED : PAPER;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = RED;
    ctx.stroke();
    for (let i = 0; i < 10; i++) {
        const a = Math.PI * (i / 5 - .5), d = r * (i % 2 ? .3 : .68);
        star.lineTo(x + d * Math.cos(a), head + d * Math.sin(a));
    }
    ctx.fillStyle = home ? PAPER : RED;
    ctx.fill(star);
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
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = SEA;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.setTransform(matrix);
        ctx.fillStyle = OUTSIDE;
        ctx.fill(atlas.outside, 'evenodd');

        const fills = new Map(), over = new Map(), changed = new Path2D();
        const add = (map, key, path) => { if (!map.has(key)) map.set(key, new Path2D()); map.get(key).addPath(path); };
        const last = this.flash ? atlas.year(Math.max(1700, year - 1)) : null;
        for (const i of view) {
            const unit = atlas.units[state[i][0]], { path } = atlas.regions[i];
            if (!unit) continue;
            add(fills, color(unit.own), path);
            if (unit.own === 'cz0') add(over, 'cz0', path);
            if (unit.by) add(over, unit.by, path);
            if (last && last[i][0] !== state[i][0]) {
                const old = atlas.units[last[i][0]];
                if (old && (old.own !== unit.own || old.by !== unit.by)) changed.addPath(path);
            }
        }
        for (const [fill, path] of fills) {
            ctx.fillStyle = fill;
            ctx.fill(path, 'evenodd');
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        for (const [own, path] of over) {
            if (!this.patterns.has(own)) this.patterns.set(own, stripes(ctx, own, dpr));
            ctx.fillStyle = this.patterns.get(own);
            ctx.fill(onScreen(path), 'evenodd');
        }
        ctx.setTransform(matrix);
        if (this.flash) {
            ctx.fillStyle = `rgba(255, 255, 255, ${.7 * this.flash})`;
            ctx.fill(changed, 'evenodd');
        }
        ctx.fillStyle = SEA;
        ctx.fill(atlas.lakes, 'evenodd');
        const px = 1 / k;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(92, 132, 146, .55)';
        ctx.lineWidth = Math.min(1.6, .6 + k * .6) * px;
        ctx.stroke(atlas.rivers);

        const coast = new Path2D(), border = new Path2D(), inner = new Path2D(), status = new Path2D();
        for (const { path, left, right } of atlas.arcs) {
            if (left < 0 || right < 0) { coast.addPath(path); continue; }
            const [a, ta] = state[left], [b, tb] = state[right];
            if (a !== b) {
                const u = atlas.units[a], v = atlas.units[b];
                (u && v && u.own === v.own && u.title === v.title ? status : border).addPath(path);
            } else if (ta !== tb) inner.addPath(path);
        }
        const line = (path, style, width, dash = []) => {
            ctx.strokeStyle = style;
            ctx.lineWidth = width * px;
            ctx.setLineDash(dash.map(d => d * px));
            ctx.stroke(path);
        };
        line(coast, 'rgba(74, 96, 104, .8)', .8);
        line(inner, 'rgba(42, 33, 26, .55)', 1, [4, 3]);
        line(status, 'rgba(42, 33, 26, .75)', 1);
        line(border, INK, Math.min(2, 1.1 + k * .5));
        ctx.setLineDash([]);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.label(state, view);
        this.onpaint?.();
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

    write(lines, x, y, size, style = '', ink = INK) {
        const { ctx } = this;
        ctx.font = `${style} ${size}px ${FAMILIES}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        lines.forEach((line, i) => {
            const at = y + (i - (lines.length - 1) / 2) * size * 1.1;
            ctx.strokeStyle = HALO;
            ctx.lineWidth = Math.max(2.5, size * .22);
            ctx.strokeText(line, x, at);
            ctx.fillStyle = ink;
            ctx.fillText(line, x, at);
        });
    }

    // Text in the shape that suits it: one line, or two when it is long
    measure(text, style) {
        // On a narrow map a name may also break after a dash
        const { ctx } = this, words = text.split(this.w < 500 ? / |(?<=–)/ : ' ');
        ctx.font = `${style} 20px ${FAMILIES}`;
        let lines = [text];
        if (text.length > 11 && words.length > 1) {
            const width = split => Math.max(words.slice(0, split).join(' ').length, words.slice(split).join(' ').length);
            const split = words.map((_, i) => i).slice(1).sort((a, b) => width(a) - width(b))[0];
            lines = [words.slice(0, split).join(' '), words.slice(split).join(' ')];
        }
        return { lines, width: Math.max(...lines.map(l => ctx.measureText(l).width)) / 20 + .3, height: lines.length * 1.1 + .1 };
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
        // The family's places, a little smaller when zoomed out. The pin comes last, so that it's on top
        const size = Math.min(1, Math.max(.8, .55 + this.scale * .8));
        this.markers = this.places.map(place => {
            const home = year >= place.from && year <= place.to, r = (home ? 11 : 8) * size, [x, y] = this.toScreen(place.at);
            return { ...place, home, r, x, y, head: home ? y - NECK * r : y };
        }).filter(({ x, y }) => within([x, y], 40)).sort((a, b) => a.home - b.home);
        for (const { x, y, r, head, home } of this.markers) {
            marker(ctx, x, y, r, home);
            taken.add(x - r, head - r, x + r, head + r);
            const foot = gap(x, y, 6) - 3; // to clear the tip, or the ring around it
            taken.add(x - foot, Math.min(head, y - foot), x + foot, y + foot);
        }
        this.markers.reverse();
        const towns = this.cities.map(city => ({ rank: city.rank, name: inYear(city.names, year), spot: this.toScreen(city.at) }))
            .filter(({ name, rank, spot }) => name && rank <= this.rank && within(spot, 0));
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
        const named = this.names(view, nameOf, name => main.get(name) ? { max: 25, min: 10, style: 'bold' } : { max: 15, min: 9.5, style: '' }, taken, mark, 0);
        for (const m of this.markers) {
            const land = m.home ? nameOf(m.region) : null;
            this.nameMarker(m, gap(m.x, m.y, m.home ? 6 : m.r + 4), named.includes(land) ? null : land, taken);
        }
        // Towns, unless there is no room for the name
        for (const town of towns) {
            const { name, spot: [x, y] } = town;
            if (!kept.includes(town) && !taken.free(x - 3, y - 3, x + 3, y + 3) || !this.beside(name, x, y, gap(x, y, 6), 12, '', taken)) continue;
            ctx.beginPath();
            ctx.arc(x, y, 2.6, 0, 7);
            ctx.fillStyle = PAPER;
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = INK;
            ctx.stroke();
            taken.add(x - 4, y - 4, x + 4, y + 4);
        }
        // Provinces
        this.names(view, i => {
            const t = atlas.territories[state[i][1]];
            return t ? t.replace(/ \(.*\)$/, '') : null;
        }, () => ({ max: 13, min: 9.5, style: 'italic' }), taken, mark, 1);
    }

    // Write the names of areas where they fit, and return those names
    names(view, keyOf, looks, taken, mark, pass) {
        const { cells, keys, w, h } = this.cells(view, keyOf), wanted = new Map();
        // leave the space already used for other names free
        for (const [x0, y0, x1, y1] of taken.boxes)
            for (let y = Math.max(0, Math.floor(y0 / CELL)); y <= Math.min(h - 1, Math.floor(y1 / CELL)); y++)
                for (let x = Math.max(0, Math.floor(x0 / CELL)); x <= Math.min(w - 1, Math.floor(x1 / CELL)); x++) cells[y * w + x] = USED;
        keys.forEach((key, id) => { const look = looks(key); wanted.set(id, { ...this.measure(key, look.style), ...look }); });
        const found = findRoom(cells, w, h, wanted);
        for (const [id, { x, y, size }] of found) {
            const m = wanted.get(id);
            this.write(m.lines, x, y, size, m.style, pass ? 'rgba(42, 33, 26, .85)' : INK);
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
        const [cx, cy] = seen.find(s => !covered(s)) ?? seen.sort((a, b) => covered(a) - covered(b))[0] ?? spots[0];
        this.write([name], cx, land ? cy - 7 : cy, size, 'bold', home ? RED : INK);
        if (land) this.write([land], cx, cy + size * .6, 12, 'bold');
        taken.add(cx - w - 2, cy - h, cx + w + 2, cy + h);
    }

    // The family place whose marker is at a point on the screen
    markerAt([px, py]) {
        return this.markers?.find(({ x, head, r }) => Math.hypot(px - x, py - head) < r + 3);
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
