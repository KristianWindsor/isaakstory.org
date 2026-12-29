// The small map of southern Bessarabia. Selecting a family marks the villages it came from.
const NS = 'http://www.w3.org/2000/svg';
function el(name, attributes = {}, parent, text) {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent?.append(node);
    return node;
}
// Miles east and south of a point. Exact enough across one district.
const projection = (lon0, lat0) => ([lon, lat]) => [(lon - lon0) * 69.17 * Math.cos(lat0 * Math.PI / 180), (lat0 - lat) * 69.05];
const path = (points, project, close) => points.map((p, i) => (i ? 'L' : 'M') + project(p).map(n => n.toFixed(3)).join(' ')).join('') + (close ? 'Z' : '');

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
            const others = new Set(filtering ? data.living.filter(shown).flatMap(o => (o.stays ?? []).map(s => s.place)) : []);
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
