// Draws the two maps. Positions come from the data files as longitude and latitude.
import { isNeighbor, isTraced, onMosel } from './data.js';

const NS = 'http://www.w3.org/2000/svg';
export function el(name, attributes = {}, parent, text) {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent?.append(node);
    return node;
}
// Miles east and south of a point. Exact enough across one township or one district.
const projection = (lon0, lat0) => ([lon, lat]) => [(lon - lon0) * 69.17 * Math.cos(lat0 * Math.PI / 180), (lat0 - lat) * 69.05];
const path = (points, project, close) => points.map((p, i) => (i ? 'L' : 'M') + project(p).map(n => n.toFixed(4)).join(' ')).join('') + (close ? 'Z' : '');
const HOUSE = 'M-5.5 5V-1.2L0-6L5.5-1.2V5Z';

const inside = (rings, x, y) => rings.reduce((odd, ring) => ring.reduce((o, [ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !o : o;
}, odd), false);

// The largest place inside a tract where its name fits, clear of houses and section numbers
function fitName({ rings, layouts, spots, at }, k, obstacles) {
    for (let px = 14; px >= 6.5; px -= .5) for (const { lines, upright } of layouts) {
        if (upright && px > 11) continue;
        const long = (Math.max(...lines.map(l => l.length)) * .47 * px + 5) / k / 2, high = (lines.length * 1.06 * px + 3) / k / 2;
        const [w, h] = upright ? [high, long] : [long, high];
        const fits = spots.filter(([x, y]) =>
            [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].every(([i, j]) => inside(rings, x + i * w, y + j * h)) &&
            !obstacles.some(o => Math.abs(o.at[0] - x) < w + o.w / k && Math.abs(o.at[1] - y) < h + o.h / k));
        if (!fits.length) continue;
        const away = ([x, y]) => Math.hypot(x - at[0], y - at[1]);
        return { px, lines, upright, at: fits.reduce((best, spot) => away(spot) < away(best) ? spot : best) };
    }
    return null;
}

export function dakotaMap(svg, base, data, { onSelect }) {
    const project = projection(-97.8176, 43.3853);
    const world = el('g', {}, svg), labels = el('g', { class: 'labels' }, svg), marks = el('g', {}, svg);
    const landLayer = el('g', { class: 'grants' }, world);
    const owner = {};
    for (const h of data.households) for (const id of h.land ?? []) owner[id] ??= h;

    const parcels = data.patents.map(patent => {
        const h = owner[patent.id], rings = patent.shape.map(r => r.map(project)), at = project(patent.label);
        const kind = !h ? 'later' : h.isaak ? 'isaak' : isTraced(h) ? 'traced' : 'other';
        const shape = el('path', { class: `parcel ${kind}`, d: patent.shape.map(r => path(r, project, true)).join('') }, landLayer);
        const words = (patent.names.length > 1 ? patent.names[0] + ' and others' : patent.names[0]).split(' ');
        const layouts = [[words.slice(0, -1).join(' '), words.at(-1)], [words.join(' ')], words].filter((l, i) => i < 2 || l.length === 3)
            .map(lines => ({ lines: lines.filter(Boolean), upright: false }));
        layouts.push({ lines: [words.join(' ')], upright: true });
        const xs = rings.flat().map(p => p[0]), ys = rings.flat().map(p => p[1]), spots = [at];
        for (let x = Math.min(...xs) + .0625; x < Math.max(...xs); x += .0625) for (let y = Math.min(...ys) + .0625; y < Math.max(...ys); y += .0625) spots.push([x, y]);
        const name = el('text', { class: h ? 'name' : 'name later' }, labels);
        shape.addEventListener('click', () => h && onSelect(h.id));
        el('title', {}, shape, `${patent.names.join(', ')}. ${patent.kind}, ${patent.date.slice(0, 4)}`);
        return { patent, h, shape, name, at, rings, layouts, spots, fits: {} };
    });
    const grid = el('g', { class: 'grid' }, world);
    for (const s of base.sections) el('path', { d: path(s.shape, project, true) }, grid);
    for (const line of base.river) {
        el('path', { class: 'river bank', d: path(line, project) }, world);
        el('path', { class: 'river', d: path(line, project) }, world);
    }
    const numbers = base.sections.map(s => ({ at: project(s.center), node: el('text', { class: 'number' }, labels, s.n) }));
    const school = [16, 36].map(n => ({ at: project(base.sections.find(s => s.n === n).center), node: el('text', { class: 'name later' }, labels, 'School land') }));
    const river = { at: [2.32, -1.62], node: el('text', { class: 'water' }, labels, 'James River') };
    const town = { at: project(base.village), node: el('text', { class: 'town' }, labels, 'Milltown') };

    // Village houses stand side by side, because the census doesn't say which was which
    let nth = 0;
    const houses = data.households.filter(h => h.home.kind !== 'unknown').map(h => {
        const village = h.home.kind === 'village';
        const at = project(village ? base.village : data.patentById[h.home.patent].label);
        const shift = village ? [(nth % 5 - 2) * 19, Math.floor(nth++ / 5) * 21] : [0, 0];
        const g = el('g', { class: 'house' }, marks);
        el('circle', { class: 'touch', r: 13 }, g);
        house(g, h, village);
        el('title', {}, g, h.name);
        g.addEventListener('click', () => onSelect(h.id));
        return { h, g, at, shift, village };
    });

    const BUTTONS = 56; // room under the township for the buttons
    const camera = { x: 0, y: 0, k: 100 };
    let size = [600, 600], moving = 0, moved = false, afterMove = () => {};
    const put = (node, x, y, more = '') => node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})${more}`);
    const screen = ([x, y]) => [(x - camera.x) * camera.k + size[0] / 2, (y - camera.y) * camera.k + size[1] / 2];
    const home = Object.fromEntries(houses.map(m => [m.h.id, m]));
    // Half sizes in pixels
    const obstacles = [
        ...houses.filter(m => !m.village).map(m => ({ at: m.at, w: 13, h: 13 })),
        ...numbers.map(n => ({ at: n.at, w: 9, h: 8 })),
        { at: town.at, w: 52, h: 34 },
    ];

    function draw() {
        const { k } = camera;
        world.setAttribute('transform', `translate(${size[0] / 2 - camera.x * k} ${size[1] / 2 - camera.y * k}) scale(${k})`);
        const step = Math.round(Math.log(k) / Math.log(1.12)), rounded = 1.12 ** step;
        for (const p of parcels) {
            if (!(step in p.fits)) p.fits[step] = fitName(p, rounded, obstacles);
            const fit = p.fits[step];
            p.name.style.display = fit ? '' : 'none';
            if (!fit) continue;
            if (p.fit !== fit) {
                p.name.replaceChildren();
                fit.lines.forEach((line, i) => el('tspan', { x: 0, dy: i ? '1.05em' : 0 }, p.name, line));
                p.name.style.fontSize = fit.px + 'px';
                p.fit = fit;
            }
            const [x, y] = screen(fit.at), drop = fit.px * (.34 - (fit.lines.length - 1) * .525);
            put(p.name, fit.upright ? x + drop : x, fit.upright ? y : y + drop, fit.upright ? ' rotate(-90)' : '');
        }
        for (const n of [...numbers, ...school, river, town]) put(n.node, ...screen(n.at));
        for (const s of school) s.node.setAttribute('dy', '1.6em');
        town.node.setAttribute('dy', '-16');
        for (const m of houses) { const [x, y] = screen(m.at); put(m.g, x + m.shift[0], y + m.shift[1]); }
        afterMove();
    }
    function limit() {
        const least = Math.min(size[0], size[1] - BUTTONS) / 6.3;
        camera.k = Math.max(least, Math.min(least * 7, camera.k));
        const spare = i => Math.max(0, 3.1 - size[i] / camera.k / 2 + .15);
        camera.x = Math.max(-spare(0), Math.min(spare(0), camera.x));
        camera.y = Math.max(-spare(1), Math.min(spare(1) + BUTTONS / camera.k, camera.y));
    }
    function fly(to, instant) {
        cancelAnimationFrame(moving);
        const from = { ...camera };
        Object.assign(camera, to); limit();
        const goal = { ...camera };
        if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) return draw();
        const start = performance.now();
        Object.assign(camera, from);
        const step = now => {
            const t = Math.min(1, (now - start) / 550), e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
            for (const key of ['x', 'y']) camera[key] = from[key] + (goal[key] - from[key]) * e;
            camera.k = from.k * (goal.k / from.k) ** e;
            draw();
            if (t < 1) moving = requestAnimationFrame(step);
        };
        moving = requestAnimationFrame(step);
    }
    function frame(points, margin = 1) {
        const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
        const w = Math.max(...xs) - Math.min(...xs) + 2 * margin, h = Math.max(...ys) - Math.min(...ys) + 2 * margin;
        const k = Math.min(size[0] / w, (size[1] - BUTTONS) / h);
        return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 + BUTTONS / 2 / k, k };
    }
    const zoomAt = (factor, [px, py] = [size[0] / 2, size[1] / 2]) => {
        moved = true;
        cancelAnimationFrame(moving);
        const x = (px - size[0] / 2) / camera.k + camera.x, y = (py - size[1] / 2) / camera.k + camera.y;
        camera.k *= factor; limit();
        camera.x = x - (px - size[0] / 2) / camera.k; camera.y = y - (py - size[1] / 2) / camera.k;
        limit(); draw();
    };

    // One finger scrolls the page and moves the map sideways. Two fingers move and zoom it.
    const fingers = new Map();
    let dragged = 0;
    const place = e => { const box = svg.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
    svg.addEventListener('pointerdown', e => { if (e.button) return; fingers.set(e.pointerId, place(e)); if (fingers.size === 1) dragged = 0; });
    addEventListener('pointermove', e => {
        const before = fingers.get(e.pointerId);
        if (!before) return;
        if (!e.buttons) return lift(e); // The release happened outside the window
        const now = place(e), other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
        cancelAnimationFrame(moving);
        dragged += Math.hypot(now[0] - before[0], now[1] - before[1]);
        if (dragged > 6) { moved = true; svg.classList.add('dragging'); }
        const share = other ? 2 : 1;
        camera.x -= (now[0] - before[0]) / camera.k / share; camera.y -= (now[1] - before[1]) / camera.k / share;
        fingers.set(e.pointerId, now);
        if (other) zoomAt(Math.hypot(now[0] - other[0], now[1] - other[1]) / Math.hypot(before[0] - other[0], before[1] - other[1]), [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2]);
        limit(); draw();
    });
    const lift = e => { fingers.delete(e.pointerId); if (!fingers.size) svg.classList.remove('dragging'); };
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, lift);
    svg.addEventListener('click', e => { if (dragged > 6) e.stopPropagation(); }, true);
    // Where the page itself scrolls past the map, the wheel zooms only with Ctrl or Command
    svg.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey && !matchMedia('(min-width: 1100px)').matches) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), place(e)); }, { passive: false });

    return {
        zoom: zoomAt,
        onMove(callback) { afterMove = callback; },
        resize() { const box = svg.getBoundingClientRect(); size = [box.width, box.height]; svg.setAttribute('viewBox', `0 0 ${size.join(' ')}`); limit(); draw(); },
        moved: () => moved,
        whole() { moved = true; fly(frame([[0, 0]], 3.15)); },
        // Show the household together with Gottlieb Isaak's land
        show(id, instant) {
            moved = false;
            const tract = home['isaak-gottlieb'].at, mark = home[id];
            const maybe = (data.byId[id]?.maybeLand ?? []).map(p => project(data.patentById[p].label));
            fly(frame([tract, ...(mark ? [mark.at] : maybe)], 1.45), instant);
        },
        point(id) {
            const mark = home[id];
            if (!mark) return null;
            const [x, y] = screen(mark.at);
            return [x + mark.shift[0], y + mark.shift[1]];
        },
        update(selected, shown) {
            const h = data.byId[selected];
            for (const p of parcels) {
                p.shape.classList.toggle('selected', !!h?.land?.includes(p.patent.id));
                p.shape.classList.toggle('maybe', !!h?.maybeLand?.includes(p.patent.id));
                for (const node of [p.shape, p.name]) node.classList.toggle('faded', !!p.h && !shown(p.h) && p.h.id !== selected);
            }
            for (const m of houses) {
                m.g.classList.toggle('faded', !shown(m.h) && m.h.id !== selected);
                m.g.classList.toggle('selected', m.h.id === selected);
                if (m.h.id === selected) marks.append(m.g);
            }
        },
    };
}

// The house says how the family is known in Bessarabia. The ring says how it crossed.
export function house(parent, h, solid) {
    const crossing = onMosel(h) ? 'april' : h.voyage?.id && h.voyage.sure !== false ? 'other-ship' : 'no-ship';
    el('circle', { class: `ring ${crossing}`, r: 10.5 }, parent);
    const kind = h.isaak ? 'isaak' : isNeighbor(h) ? h.near.grade : isTraced(h) ? 'traced' : 'plain';
    el('path', { class: `home ${kind}`, d: HOUSE }, parent);
    if (!solid && !h.shipmate) el('path', { class: 'inferred', d: 'M-5.5 7.3H5.5' }, parent);
}

export function bessarabiaMap(svg, base, data, { onPlace }) {
    const [west, south, east, north] = base.box, project = projection((west + east) / 2, (south + north) / 2);
    const [x0, y0] = project([west, north]), [x1, y1] = project([east, south]);
    svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    el('rect', { class: 'sea', x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, svg);
    for (const ring of base.land) el('path', { class: 'land', d: path(ring, project, true) }, svg);
    for (const line of base.rivers) el('path', { class: 'stream', d: path(line, project) }, svg);
    for (const ring of base.water) el('path', { class: 'lake', d: path(ring, project, true) }, svg);
    el('text', { class: 'water', x: project([30.42, 45.75])[0], y: project([30.42, 45.75])[1] }, svg, 'Black Sea');
    const route = el('g', {}, svg);
    // Labels point away from their neighbors
    const side = { kulm: 'right', leipzig: 'left', josephsdorf: 'right', 'alt-posttal': 'below', plotzk: 'right', dennewitz: 'left', teplitz: 'right', sofiental: 'right', 'neu-posttal': 'left', mannsburg: 'left', akkerman: 'right' };
    const villages = Object.values(data.places).map(place => {
        const [x, y] = project(place.at), g = el('g', { class: `village${place.town ? ' town' : ''}${place.approx ? ' approx' : ''}`, transform: `translate(${x} ${y})` }, svg);
        el('circle', { class: 'halo', r: 3.4 }, g);
        el('circle', { class: 'dot', r: 1.5 }, g);
        const [tx, ty, anchor] = { left: [-4, 1.5, 'end'], right: [4, 1.5, 'start'], below: [0, 6.4, 'middle'] }[side[place.id]];
        el('text', { x: tx, y: ty, 'text-anchor': anchor }, g, place.name);
        el('title', {}, g, place.note);
        return { place, g, at: [x, y] };
    });
    // Villages can lie closer together than a fingertip, so a tap finds the nearest
    svg.addEventListener('click', e => {
        const label = e.target.closest('.village')?.querySelector('text') === e.target && villages.find(v => v.g === e.target.closest('.village'));
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
        const far = v => Math.hypot(v.at[0] - p.x, v.at[1] - p.y);
        const near = label || villages.reduce((a, b) => far(b) < far(a) ? b : a);
        if (!near.place.town && (label || far(near) < 6)) onPlace(near.place);
    });
    const at = Object.fromEntries(villages.map(v => [v.place.id, v.at]));
    return {
        // The last village the family is known to have lived in, in the page's pixels
        point(h) {
            const last = h?.stays?.findLast(s => s.sure !== false) ?? h?.stays?.at(-1);
            if (!last) return null;
            const box = svg.getBoundingClientRect(), k = Math.max(box.width / (x1 - x0), box.height / (y1 - y0));
            const [x, y] = at[last.place];
            return [box.width / 2 + x * k, box.height / 2 + y * k];
        },
        update(h, shown, filtering) {
            const stays = h?.stays ?? [];
            const others = new Set(filtering ? data.households.filter(shown).flatMap(o => (o.stays ?? []).map(s => s.place)) : []);
            for (const v of villages) {
                const mine = stays.filter(s => s.place === v.place.id);
                v.g.classList.toggle('mine', mine.some(s => s.sure !== false));
                v.g.classList.toggle('maybe', mine.length > 0 && mine.every(s => s.sure === false));
                v.g.classList.toggle('others', others.has(v.place.id));
            }
            route.replaceChildren();
            const sure = stays.filter(s => s.sure !== false);
            sure.slice(1).forEach((s, i) => {
                const [ax, ay] = at[sure[i].place], [bx, by] = at[s.place];
                el('path', { class: 'route', d: `M${ax} ${ay}Q${(ax + bx) / 2 + (by - ay) * .15} ${(ay + by) / 2 - Math.abs(bx - ax) * .15 - 1} ${bx} ${by}` }, route);
            });
        },
    };
}
