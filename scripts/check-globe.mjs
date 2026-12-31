// Checks the globe's data against itself, the pages it links to and the distances that people of the time gave.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { Scene } from '../website/eureka/vendor/three-0.188.0.min.js';
import { SLOTS, select, sheet, Tiles, mercator, levelOf, BIAS, DEEPEST } from '../website/globe/js/relief.js';
import { prepareChart } from '../website/globe/js/chart.js';
import { Tracks } from '../website/globe/js/tracks.js';
import { shared } from '../website/globe/js/lines.js';
import { project } from '../website/borders/js/geo.js';
import { distance, unproject, along, vector, lonLat } from '../website/globe/js/geo.js';
import { Journey, CERTAINTY, MODES, FIRST, LAST, dateAt, daysBetween, dayName, yearOf } from '../website/globe/js/journey.js';

const at = path => new URL('../' + path, import.meta.url), read = path => JSON.parse(readFileSync(at(path), 'utf8'));
const data = name => read('website/globe/data/' + name);
const problems = [], check = (ok, message) => { if (!ok) problems.push(message); };
const near = (a, b, km, message) => check(distance(a, b) < km, `${message}: ${distance(a, b).toFixed(1)} km apart`);

const story = data('journey.json'), places = data('places.geojson'), routes = data('routes.geojson'), labels = data('labels.geojson'), base = data('base.json');
const journey = new Journey(story, places, routes), { people, stops, figures } = journey;
const family = read('website/family-tree/data/family.json'), tree = new Map(family.people.map(p => [p.id, p]));
const map = read('website/borders/data/map.json'), europe = read('website/borders/data/story.json');

const town = read('website/eureka/data/places.json'), views = read('website/eureka/data/views.json').views;

// ---- Everything that is named exists
const articles = new Set(readdirSync(at('website/history')).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)));
// Articles that are still to come. The globe leaves such links out until they are published.
const coming = new Set(['albert-isaak-1887']);
const article = (slug, where) => check(articles.has(slug) || coming.has(slug), `${where}: no article ${slug}`);
const unique = (list, what) => check(new Set(list).size === list.length, `two ${what} share an id`);
unique(journey.places.map(p => p.id), 'places');
unique(journey.routes.map(r => r.id), 'routes');
unique(stops.map(s => s.id), 'stops');

function link(href, where) {
    const [path, hash = ''] = href.split('#');
    if (/^https:\/\/github\.com\/KristianWindsor\/isaakstory\.org\/blob\/main\//.test(href)) return check(existsSync(at(decodeURI(path.split('/blob/main/')[1]))), `${where}: ${path} isn't in the repository`);
    if (/^https?:\/\//.test(href)) return;
    if (path.startsWith('/history/') && path !== '/history/') return article(path.slice(9), where);
    if (path === '/family-tree/') return check(!hash || tree.has(hash.replace('person/', '')), `${where}: nobody on the tree is ${hash}`);
    if (path === '/borders/') return check(/^\d{4}(\/[a-z]+)?$/.test(hash) && (!hash.includes('/') || [...europe.places, ...europe.cities].some(p => p.id === hash.split('/')[1])), `${where}: the border map has no ${hash}`);
    if (path === '/eureka/' && hash) {
        const [year, id, photo] = hash.split('/'), found = id === 'photo' ? views.some(v => v.id === photo) : !id || JSON.stringify(town).includes(`"id":"${id}"`);
        return check(existsSync(at(`website/eureka/data/${year}.json`)) && found, `${where}: the 3D town has no ${hash}`);
    }
    check(existsSync(at('website' + path + (path.endsWith('/') ? 'index.html' : ''))) || existsSync(at(`website${path}.md`)) || existsSync(at(`website/img${path}.md`)), `${where}: ${href} leads nowhere`);
}
const text = (value, where) => {
    for (const [, href] of value.matchAll(/\]\(([^)\s]+)\)/g)) link(href, where);
    check(!/\s{2}|\bundefined\b/.test(value), `${where}: stray characters`);
};

check(people.map(p => p.id).join() === family.line.join(), 'the six people should be the gold line of the family tree');
people.forEach((p, i) => {
    const q = tree.get(p.id);
    // The first father goes by several names and dates on the tree
    if (i) {
        check(p.name === q.name && p.born === q.born && p.died === q.died, `${p.name}, ${p.born} – ${p.died}: the tree has ${q.name}, ${q.born} – ${q.died}`);
        check(q.parents.includes(p.parent) && p.parent === people[i - 1].id && Boolean(p.possible) === (q.link === 'possible'), `${p.id}: the tree gives another parent`);
        check(p.born.endsWith(String(p.years[0])) && p.died.endsWith(String(p.years[1])), `${p.id}: years`);
    }
    check(/^#[0-9a-f]{6}$/.test(p.color), `${p.id}: no color`);
    check(p.face ? existsSync(at(`website/globe/img/${p.face}.webp`)) : p.initials, `${p.id}: no portrait`);
    if (p.article) article(p.article, p.id);
    text(p.about, p.id);
});
for (const p of journey.places) {
    check(p.name && p.today && p.region && p.text && p.located, `${p.id}: something is missing`);
    text(p.text, p.id);
    text(p.located, p.id);
    if (p.article) article(p.article, p.id);
    if (p.borders) link(`/borders/#1850/${p.borders}`, p.id);
    if (p.town) link(p.town, p.id);
    if (p.image) check(Object.values(figures).some(f => f.img === p.image), `${p.id}: no picture ${p.image}`);
}
const pictures = new Set(readdirSync(at('website/globe/img')));
for (const [id, f] of Object.entries(figures)) {
    check(pictures.has(f.img + '.webp') && f.alt && f.caption && f.full, `picture ${id} is incomplete`);
    text(f.caption, id);
    link(f.full, id);
}
for (const f of pictures) check(Object.values(figures).some(q => q.img + '.webp' === f) || people.some(p => p.face + '.webp' === f), `${f} isn't used`);

// ---- Lives: in order, inside birth and death, and joined by the routes
for (const p of people) {
    let before = p.years[0];
    for (const s of journey.lifeOf(p.id)) {
        check(journey.place.has(s.place), `${p.id}: no place ${s.place}`);
        check(s.from >= before && s.to >= s.from && s.to <= Math.min(p.years[1], LAST), `${p.id} at ${s.place}: ${s.from}–${s.to} doesn't fit`);
        before = s.from;
    }
    const child = journey.childOf(p.id);
    if (child) check(child.years[0] - p.years[0] >= 18, `${child.id} is too old to be a child of ${p.id}`);
}
for (let y = FIRST + 1; y <= LAST; y++) {
    check(journey.during(y).some(d => d.stay), `nobody has a home in ${y}`);
}

// ---- Routes
// A route ends at a place with a pin, or where the traveler changed trains or ships. Routes that share an end meet there.
const junctions = new Map();
function ends(id, spot, route) {
    const place = journey.place.get(id), known = place?.at ?? junctions.get(id) ?? spot;
    if (!place) junctions.set(id, known);
    near(spot, known, 1, `${route} misses ${id}`);
    return { name: place?.name };
}
for (const r of journey.routes) {
    const a = ends(r.from, r.line[0], r.id), b = ends(r.to, r.line.at(-1), r.id);
    check(CERTAINTY[r.certainty], `${r.id}: certainty ${r.certainty}`);
    check(r.sources?.length && r.note, `${r.id} has no source or note`);
    check(r.people.every(id => journey.person.has(id)), `${r.id}: unknown traveler`);
    check(yearOf(r.end) && (r.start == null || String(r.start) <= String(r.end)), `${r.id}: dates`);
    // An unknown way has only the points that a record names. A plausible one shows how wide the guess is.
    if (r.certainty === 'unknown') check(!r.corridor && r.line.length <= 3 && (r.via ?? []).length <= r.line.length, `${r.id} is unknown, but shows a way`);
    for (const { mode, start, end } of r.stages) {
        check(Object.hasOwn(MODES, mode) && start < end, `${r.id}: invalid ${mode} stage ${start}–${end}`);
    }
    check((r.certainty === 'plausible') === Boolean(r.corridor), `${r.id}: only a plausible route has a corridor`);
    r.sources.forEach(s => text(s, r.id));
    text(r.note, r.id);
    const lived = r.people.flatMap(id => journey.person.get(id).years);
    check(yearOf(r.end) >= Math.min(...lived) && yearOf(r.end) <= Math.max(...lived), `${r.id}: nobody was alive`);
    for (const [i, v] of (r.via ?? []).entries()) check(r.line[v.at] && v.name && (!i || v.at > r.via[i - 1].at), `${r.id}: ${v.name} isn't in order on the line`);
    // Distances printed at the time. A smooth line on a map is somewhat shorter than the road or railway.
    for (const m of r.measured ?? []) {
        const [i, j] = [m.from, m.to].map(name => {
            const v = r.via?.find(v => v.name === name);
            return v ? v.at : name === a.name ? 0 : name === b.name ? r.line.length - 1 : null;
        });
        if (i == null || j == null) { problems.push(`${r.id}: ${m.from} or ${m.to} isn't on the line`); continue; }
        const drawn = Math.abs(r.km[r.at[j]] - r.km[r.at[i]]), share = drawn / m.km;
        check(share > .75 && share < 1.12, `${r.id}: ${m.from} to ${m.to} is ${drawn.toFixed(0)} km here and ${m.km.toFixed(0)} km in the source`);
    }
}

// The Mosel: recorded dates and one recorded position
const ocean = journey.route.get('mosel-atlantic'), ice = ocean.via.find(v => v.name.startsWith('Iceberg'));
near(ocean.line[ice.at], [-(49 + 47 / 60), 42 + 44 / 60], 1, 'the iceberg');
check(dayName(dateAt(ocean, 0)) === 'April 3' && dayName(dateAt(ocean, ocean.km.at(-1))) === 'April 13', 'the dates of the crossing');
check(dayName(dateAt(ocean, ocean.km[ocean.at[ice.at]] + 1)) === 'April 9', 'the date of the iceberg');
check(daysBetween('1878-03-31', dateAt(ocean, ocean.km.at(-1))) === 13, 'thirteen days');
function modeAt(id, name, mode) {
    const r = journey.route.get(id), point = r.via.find(v => v.name === name);
    check(point && r.stages.findLast(s => s.start <= r.km[r.at[point.at]])?.mode === mode, `${id}: expected ${mode} leaving ${name}`);
}
modeAt('hoboken-newyork', 'Hoboken', 'tender');
modeAt('newyork-chicago-south', 'Jersey City', 'rail');
check(journey.routesAt('newyork').includes(ocean), 'New York should include the Mosel at the Hoboken pier');
modeAt('sofiental-odessa', 'Akkerman', 'steamer');
modeAt('sofiental-odessa', 'Ovidiopol', 'wagon');
modeAt('milltown-stpaul', 'Yankton', 'rail');
modeAt('milltown-hetzler', 'Menno', 'rail');
modeAt('milltown-hetzler', 'Marion Junction', 'rail');
modeAt('milltown-hetzler', 'Ipswich', 'oxwagon');
for (const id of ['milltown-stpaul', 'stpaul-hebron', 'hebron-mercer']) {
    const r = journey.route.get(id);
    check(r.start === 1886 && r.end === 1886, `${id}: the move north should play in 1886`);
}
for (const id of ['hetzler-stanton', 'stanton-eureka', 'mercer-eureka']) {
    check(journey.route.get(id).stages.map(s => s.mode).join() === 'oxwagon,ferry,oxwagon', `${id}: missing Missouri crossing`);
}

// Exercise the actual models without a WebGL context, including the changes
// of vehicle and both kinds of party. Look straight down at each midpoint.
const scene = new Scene(), tracks = new Tracks(scene, journey);
shared.uPixel.value = .001;
let stages = 0;
for (const r of journey.routes) for (const { mode, start, end } of r.stages) {
    if (!Object.hasOwn(MODES, mode) || !(start < end)) continue;
    const km = (start + end) / 2;
    tracks.travel(r, km, mode);
    const { point, party } = tracks.now, eye = point.map(v => v * 1.01);
    const view = { eye, free: { width: 800, height: 600 }, scale: 1000 / 63.71, ratio: 1, project: () => ({ x: 400, y: 300 }) };
    tracks.update(view, 100, false);
    scene.updateMatrixWorld();
    check(party.length === (['column', 'caravan'].includes(mode) ? 3 : 1), `${r.id}: wrong party`);
    for (const { mover } of party) check(mover.visible && mover.matrix.determinant() > 0, `${r.id}: missing ${mode}`);
    check(tracks.smoke.some(p => p.visible) === ['ship', 'steamer', 'rail', 'tender'].includes(mode), `${r.id}: smoke on ${mode}`);
    tracks.update(view, 420, true);
    check(tracks.smoke.every(p => !p.visible), `${r.id}: smoke in reduced motion`);
    stages++;
}
tracks.travel(null);
tracks.update({ scale: 1 }, 0, false);
check(Object.values(tracks.movers).every(m => !m.visible), 'traveler still visible after arrival');

// ---- Stops: each generation hands over to the next, and each trip starts where the last person was
const played = new Set();
let person = people[0].id, year = 0;
for (const [i, s] of stops.entries()) {
    check(journey.place.has(s.place) && journey.person.has(s.person), `${s.id}: person or place`);
    check(s.title && s.when && s.next && s.text && s.why?.length === 2 && s.records?.length && s.links?.length, `${s.id} is incomplete`);
    check(s.view.length === 4, `${s.id}: view`);
    check(s.year >= year && s.year > FIRST && s.year <= LAST, `${s.id} goes back in time or leaves the years on the page`);
    year = s.year;
    const near_ = journey.place.get(s.place).at, [lon, lat, span] = s.view;
    check(distance([lon, lat], near_) < span * .62, `${s.id}: its place is outside the view`);
    if (s.handoff) {
        check(s.handoff.from === person && s.handoff.to === s.person && journey.person.get(s.person).parent === person, `${s.id}: handoff`);
        text(s.handoff.text, s.id);
    } else check(s.person === person, `${s.id}: ${s.person} appears without a handoff`);
    person = s.person;
    unique([...s.legs ?? [], ...s.also?.legs ?? []], `routes of ${s.id}`);
    if (s.also) check(s.also.title && s.also.legs?.length, `${s.id}: incomplete side trip`);
    for (const trip of [s, s.also]) {
        if (!trip?.legs) continue;
        let last;
        for (const id of trip.legs) {
            const r = journey.route.get(id);
            check(r, `${s.id}: no route ${id}`);
            if (!r) continue;
            if (last) check(r.from === last.to, `${s.id}: ${id} doesn't go on from ${last.id}`);
            played.add(id);
            last = r;
        }
        if (trip === s) check(last?.to === s.place, `${s.id}: the trip ends at ${last?.to}`);
    }
    for (const f of s.figures ?? []) check(figures[f], `${s.id}: no picture ${f}`);
    text(s.text, s.id);
    text(s.why[1], s.id);
    s.records.forEach(r => text(r, s.id));
    s.links.forEach(([words, href]) => { check(words, s.id); link(href, s.id); });
    check(s.links.some(([, href]) => !coming.has(href.slice(9))), `${s.id} has no link that works today`);
    if (i === stops.length - 1) check(s.person === people.at(-1).id && s.place === 'eureka', 'the journey should end with Allegra in Eureka');
}
for (const r of journey.routes) check(played.has(r.id), `${r.id}: no way to play this route`);
check(person === people.at(-1).id && stops.filter(s => s.handoff).length === people.length - 1, 'a generation is missing');

// ---- The border map's lines, turned back into longitude and latitude
for (const p of [[-9, 39], [2, 48], [13.4, 52.5], [19.36, 51.66], [30.35, 46.2], [30, 60]]) near(unproject(...project(...p)), p, .001, 'the projection');
const rulers = year => map.regions.map(({ h }) => { let i = 0; while (i + 3 < h.length && h[i + 3] <= year - 1700) i += 3; return map.units[h[i + 1]]?.[0]; });
const arcs = map.arcs.map(d => { const out = []; for (let k = 0, x = 0, y = 0; k < d.length; k += 2) out.push(unproject((x += d[k]) / 10, -(y += d[k + 1]) / 10)); return out; });
const frontier = (a, b, year) => { const own = rulers(year); return arcs.filter((_, i) => { const [l, r] = [map.sides[2 * i], map.sides[2 * i + 1]]; return own[l] === a && own[r] === b || own[l] === b && own[r] === a; }).flat(); };
const pyrenees = frontier('fr', 'es', 1850);
check(pyrenees.length > 20 && pyrenees.every(([x, y]) => x > -2.2 && x < 3.4 && y > 42.2 && y < 43.5), 'France and Spain should meet in the Pyrenees');

/** The state at a spot, by counting how often a ray crosses a region's edge */
function ruler([lon, lat], year) {
    const own = rulers(year), inside = new Map();
    arcs.forEach((line, i) => {
        let odd = 0;
        for (let k = 1; k < line.length; k++) {
            const [[x1, y1], [x2, y2]] = [line[k - 1], line[k]];
            if (y1 > lat !== y2 > lat && lon < x1 + (lat - y1) / (y2 - y1) * (x2 - x1)) odd ^= 1;
        }
        if (odd) for (const side of [map.sides[2 * i], map.sides[2 * i + 1]]) if (side >= 0) inside.set(side, !inside.get(side));
    });
    return own[[...inside].find(([, v]) => v)?.[0]];
}
const spots = { pabianice: [[1792, 'pl'], [1796, 'de'], [1810, 'pl'], [1850, 'pl']], kulm: [[1815, 'ru'], [1861, 'ru'], [1919, 'ro']], sofiental: [[1861, 'ru'], [1878, 'ru']] };
for (const [id, list] of Object.entries(spots)) for (const [y, state] of list) {
    const got = ruler(journey.place.get(id).at, y);
    check(got === state, `${id} belongs to ${got} in ${y}, not ${state}`);
}
for (const { properties: { kind, name, from = 1750, to = LAST }, geometry } of labels.features) if (kind === 'state') {
    check(europe.names[name], `no state ${name}`);
    for (const y of new Set([from, Math.round((from + to) / 2), to])) check(ruler(geometry.coordinates, y) === name, `the label for ${name} stands in ${ruler(geometry.coordinates, y)} in ${y}`);
}

// The reconstruction through Volhynia and Podolia stays north of Austrian Galicia.
const column = journey.route.get('pabianice-moldavia');
modeAt(column.id, 'Uściług', 'column');
check(column.certainty === 'plausible' && column.km.at(-1) > 1000, 'the column should follow the long way around the Carpathians');
for (let i = 0; i < column.points.length; i += 8) {
    const here = lonLat(column.points[i]);
    check(['pl', 'ru'].includes(ruler(here, 1814)), `1814: unexpected frontier near ${here}`);
}

// ---- Close-up map layers
const relief = data('relief.json').map(sheet), water = data('water.json').map(sheet), tiles = new Tiles(relief);
const inside = ([w, s, e, n], [x, y]) => x >= w && x <= e && y >= s && y <= n;
unique(relief.map(layer => layer.name), 'relief sheets');
unique(water.map(layer => layer.name), 'local maps');
check(!select(water, { lon: 29, lat: 46, span: 12600 }).length, 'the world view should not request local maps');
for (const p of journey.places) {
    const near = select(water, { lon: p.at[0], lat: p.at[1], span: 25 });
    check(near.length <= SLOTS && near.some(({ item, alpha }) => alpha > .9 && inside(item.bounds, p.at)), p.id + ': missing close-up map');
    check(near.every(({ item }, i) => !i || item.resolution <= near[i - 1].item.resolution), p.id + ': detail drawn behind coarse map');
}
// The relief is baked into tiles. Plan a view looking straight down, as the page samples it: by default a
// screen of 1200 × 800 pixels at twice the density, so that `span` kilometers fill 1040 of its 1200 pixels.
function plan({ lon, lat, span }, { width = 1200, height = 800, room = Infinity } = {}) {
    const points = [], km = span / Math.min(width, height * 1.3) / 2, nx = Math.ceil(width / 36), ny = Math.ceil(height / 36);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const dx = (i / nx - .5) * width * 2 * km, dy = (j / ny - .5) * height * 2 * km;
        const y = lat + dy / 111.195, x = lon + dx / (111.195 * Math.cos(lat * Math.PI / 180));
        if (Math.abs(y) > 80 || Math.abs(x - lon) > 90) continue;
        points.push({ x, y: mercator(y), size: km / (111.195 * Math.cos(y * Math.PI / 180)), weight: 1 });
    }
    return tiles.plan(points, room).tiles.map(t => ({ ...t, sources: tiles.sources(t.z, t.x, t.y) }));
}
/** The tile that a view bakes for a pixel at a point, with its sheets, or undefined */
function tileAt({ span }, [lon, lat]) {
    const x = lon, y = mercator(lat), size = span / 1040 / 2 / (111.195 * Math.cos(lat * Math.PI / 180));
    const z = Math.min(Math.min(DEEPEST, Math.floor(levelOf(size) + BIAS + .5)), tiles.deepest(x, y)), n = 2 ** z;
    if (z < 0) return undefined;
    const tx = Math.floor((x + 180) / 360 * n), ty = Math.floor((y + 180) / 360 * n), sources = tiles.sources(z, tx, ty);
    return sources ? { z, x: tx, y: ty, sources } : undefined;
}
// A sheet shows at least at half strength
const covers = (item, [lon, lat]) => {
    const [w, s, e, n] = item.box, y = mercator(lat), fx = (e - w) * item.feather / 2, fy = (n - s) * item.feather / 2;
    return inside([w + fx, s + fy, e - fx, n - fy], [lon, y]);
};
check(plan({ lon: 29, lat: 46, span: 12600 }).every(t => t.sources.every(s => s.name.startsWith('world-4'))), 'the world view should use only the world sheets');
// A view may fill 70% of the atlas: of 16 × 16 tiles, or 8 × 8 where the GPU can't make one 4,096 texels wide.
// A large screen, such as a 5K display, gets coarser tiles.
for (const view of [{ lon: -105.5, lat: 39, span: 600 }, { lon: 21, lat: 50.6, span: 1900 }, { lon: -25, lat: 38, span: 12600 }, { lon: -99, lat: 45, span: 75 }]) {
    for (const screen of [{}, { width: 2560, height: 1440 }]) for (const room of [179, 44]) {
        const planned = plan(view, { ...screen, room });
        check(planned.length && planned.length <= room, `${JSON.stringify(view)}: ${planned.length} tiles for an atlas with room for ${room}`);
    }
    check(plan(view).every(t => t.sources.length <= 12), `${JSON.stringify(view)}: a tile needs more sheets than the GPU holds`);
}
// Each part of a tile gets the coarsest sheet as fine as the tile, or else the finest there is
for (const [lon, lat, span] of [[29, 46.5, 820], [-105.5, 39, 600], [-122, 47, 900], [-99.5, 45.8, 150]]) {
    for (const t of plan({ lon, lat, span })) {
        const size = 360 / (254 * 2 ** t.z);
        for (let i = 1; i < 4; i++) for (let j = 1; j < 4; j++) {
            const at = [(t.x + i / 4) * 360 / 2 ** t.z - 180, (t.y + j / 4) * 360 / 2 ** t.z - 180];
            const shows = list => list.filter(item => inside(item.inner, at));
            const best = shows(tiles.near(...at).filter(item => item.resolution >= size / 6)).reduce((a, b) => Math.min(a, b.resolution <= size * 1.05 ? Math.max(b.resolution, size / 1.05) : b.resolution), Infinity);
            const got = Math.min(...shows(t.sources).map(item => item.resolution));
            check(!(got > best * 1.3), `tile ${t.z}/${t.x}/${t.y} shows ${got.toFixed(5)}° at ${at.map(v => v.toFixed(2))} where ${best.toFixed(5)}° would do`);
        }
    }
}
for (const p of journey.places) {
    const tile = tileAt({ lon: p.at[0], lat: p.at[1], span: 75 }, p.at);
    check(tile?.sources.some(s => covers(s, p.at) && s.resolution * 111195 * Math.cos(p.at[1] * Math.PI / 180) < 200), p.id + ': missing close-up relief');
    check(tile?.sources.every((s, i, list) => !i || s.resolution <= list[i - 1].resolution), p.id + ': detail drawn behind coarse relief');
}
for (const item of relief) {
    const [w, s, e, n] = item.inner;
    check(w < e && s < n && item.feather > 0 && item.feather < .5, item.name + ': check the feather');
}
for (const { name, width, height } of relief) {
    const file = readFileSync(at('website/globe/data/relief-' + name + '.webp'));
    // The builder writes grayscale lossy WebP with a single VP8 frame.
    check(file.toString('ascii', 8, 16) === 'WEBPVP8 ' && file.readUInt16LE(26) === width && file.readUInt16LE(28) === height, name + ': incorrect relief dimensions');
}
// Check the far shores, state corners and joins where a faded sheet could
// leave the coarse background visible even inside the nominal bounds.
const coasts = {
    california: [[-124.21, 42], [-120, 42], [-122.48, 37.81], [-119.58, 37.74], [-120, 39],
        [-118.4, 34.05], [-120.38, 34.03], [-117.13, 32.54], [-114.63, 32.73], [-114.14, 34.3]],
    'black-sea': [[27.47, 42.49], [29.06, 41.12], [32.4, 41.75], [35.13, 42], [36.31, 41.31],
        [39.73, 41], [41.73, 41.7], [39.72, 43.59], [38.31, 46.73], [34.17, 44.55], [30.73, 46.47]],
};
function fineReliefAt(view, [lon, lat]) {
    const meters = item => item.resolution * 111195 * Math.cos(lat * Math.PI / 180);
    return Boolean(tileAt(view, [lon, lat])?.sources.some(item => meters(item) < 100 && covers(item, [lon, lat])));
}
for (const [region, points] of Object.entries(coasts)) for (const [lon, lat] of points) {
    const view = { lon, lat, span: 75 };
    check(fineReliefAt(view, [lon, lat]), region + ': soft terrain near ' + [lon, lat]);
    check(select(water, view).some(({ item, alpha }) => alpha > .9 && inside(item.bounds, [lon, lat])), region + ': no waterways near ' + [lon, lat]);
}
check(fineReliefAt({ lon: -121.4, lat: 36.24, span: 100 }, [-121.85, 36.6]), 'soft seam near Monterey');
check(fineReliefAt({ lon: 40.14, lat: 44.16, span: 100 }, [39.64, 43.8]), 'soft seam near Sochi');
// One view in each of the lower 48, plus the district and the margins
// beyond the national borders. Avoid depending on state boundaries at runtime.
const states = {
    AL: [-86.8, 33.5], AZ: [-112.1, 36.1], AR: [-92.3, 34.7], CA: [-121.5, 38.5], CO: [-106.8, 39.1],
    CT: [-72.6, 41.8], DE: [-75.5, 39.1], FL: [-81.8, 24.55], GA: [-83.7, 32.8], ID: [-116.2, 43.6],
    IL: [-87.64, 41.88], IN: [-86.16, 39.77], IA: [-93.6, 41.6], KS: [-97.34, 37.69], KY: [-84.5, 38],
    LA: [-90.06, 29.95], ME: [-67.03, 44.81], MD: [-76.6, 39.3], MA: [-70.1, 41.95], MI: [-84.77, 45.79],
    MN: [-95.13, 49.36], MS: [-89.9, 32.3], MO: [-90.2, 38.7], MT: [-113.8, 48.7], NE: [-100, 41.2],
    NV: [-115.15, 36.17], NH: [-71.4, 44.2], NJ: [-74.2, 40.7], NM: [-106.7, 35.1], NY: [-73.95, 40.75],
    NC: [-75.53, 35.25], ND: [-101.8, 47], OH: [-82.98, 39.98], OK: [-97.5, 35.5], OR: [-122.1, 42.94],
    PA: [-77, 40.3], RI: [-71.41, 41.82], SC: [-79.93, 32.78], SD: [-103.5, 44], TN: [-83.5, 35.7],
    TX: [-97.5, 25.94], UT: [-111.9, 40.75], VT: [-73.2, 44.5], VA: [-77.45, 37.52], WA: [-124.65, 48.38],
    WV: [-81.6, 38.35], WI: [-89.4, 43.1], WY: [-110.36, 44.45], DC: [-77.03, 38.89],
    Canada: [-110.1, 49.45], Mexico: [-106.49, 31.55],
};
for (const [name, [lon, lat]] of Object.entries(states)) {
    check(fineReliefAt({ lon, lat, span: 75 }, [lon, lat]), name + ': no fine relief');
    for (const span of [75, 400, 1250]) {
        const charts = select(water, { lon, lat, span });
        check(charts.length <= SLOTS && charts.some(({ item, alpha }) => alpha > .7 && inside(item.bounds, [lon, lat])),
            name + ': gap in water coverage at ' + span + ' km');
        if (span !== 400) check(!charts.some(({ item }) => item.level === (span < 100 ? 'overview' : 'detail')),
            name + ': unnecessary water chart at ' + span + ' km');
    }
}
const lakeErie = select(water, { lon: -78.5, lat: 42, span: 20 });
check(lakeErie.length === 1 && lakeErie[0].item.level === 'detail', 'redundant charts near Lake Erie');
// Exercise the worker's parsing and triangulation with an actual chart.
const chart = prepareChart(readFileSync(at('website/globe/data/water-us-detail-7-3.json')));
check(chart.fill.at.length && chart.fill.at.every(Number.isFinite) && chart.fill.index.length % 3 === 0
    && chart.fill.index.every(i => i < chart.fill.at.length / 3), 'invalid water mesh');
for (const { a, b, shape, along, tint } of [chart.banks, ...chart.rivers]) {
    check(a.length === b.length && a.length * 2 === shape.length * 3 && shape.length === along.length
        && tint.length === shape.length * 2 && a.every(Number.isFinite) && b.every(Number.isFinite), 'invalid water lines');
}
for (const [lon, lat] of [[-122, 47], [-112, 33], [-91, 34], [-81, 28], [-3, 40], [14, 42], [38, 41], [47, 43]]) {
    check(tileAt({ lon, lat, span: 1400 }, [lon, lat])?.sources.some(item => item.regional !== false && !item.name.startsWith('world') && covers(item, [lon, lat])), 'missing regional relief near ' + [lon, lat]);
}
// Mountains everywhere get the world sheets: the Himalaya, Andes, Alps, East African highlands, Rockies of
// Canada, New Zealand, Kamchatka, Patagonia and the Urals
for (const [lon, lat] of [[86.9, 28], [-70, -15], [10, 46.5], [37.3, -3], [-117, 52], [170, -43.5], [159, 54], [-72, -50], [59.5, 60]]) {
    check(tileAt({ lon, lat, span: 2000 }, [lon, lat])?.sources.some(item => covers(item, [lon, lat])), 'no world relief at ' + [lon, lat]);
}
// Check polygon coverage where omitting a river area, lake or estuary
// from the source query would leave just a centerline at close range.
const crossings = {
    budjak: [[30.383, 46.22]],
    hudson: [[-73.894, 41.12], [-74.018, 40.74]],
    knife: [[-100.822, 46.811]],
    california: [[-122.3, 37.77], [-120.02, 39.08], [-117.25, 32.65]],
    'black-sea': [[29.065, 41.116], [35.14, 42.12], [41.5, 41.7], [36.72, 46.02]],
};
function wet({ water, unit }, [lon, lat]) {
    const x = lon * unit, y = lat * unit;
    return water.some(rings => {
        let odd = false;
        for (const ring of rings) {
            let a = ring[0], b = ring[1];
            for (let i = 2; i < ring.length; i += 2) {
                const c = a + ring[i], d = b + ring[i + 1];
                if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) odd = !odd;
                a = c;
                b = d;
            }
        }
        return odd;
    });
}
// Include the Canadian side of the Great Lakes and coastal inlets at both scales.
const usWater = labels.features.filter(f => !f.properties.region && /\bLake\b/.test(f.properties.name))
    .map(f => f.geometry.coordinates).concat([[-122.45, 47.69], [-76.33, 38.1]]);
for (const { name, bounds, osm, regional, level } of water) {
    const local = data('water-' + name + '.json');
    if (level) {
        check(local.credits.some(c => c.includes('HydroLAKES')), name + ': missing lake attribution');
        for (const p of usWater) if (inside(bounds, p)) check(wet(local, p), name + ': missing water at ' + p);
    }
    if (regional && osm) {
        const sea = readFileSync(at('website/globe/data/sea-' + name + '.webp'));
        check(sea.toString('ascii', 8, 16) === 'WEBPVP8L', name + ': missing shore distances');
    }
    for (const point of crossings[name] ?? []) check(wet(local, point), name + ': missing open water at ' + point);
    check(local.credits.some(c => c.includes('OpenStreetMap')) === osm, name + ': check credit');
    check(local.water.length && local.banks.length && local.rivers.length === 3 && local.rivers.some(group => group.length), name + ': incomplete water layer');
    for (const [lines, closed] of [[local.water.flat(), true], [[...local.banks, ...local.rivers.flat()], false]]) {
        for (const line of lines) {
            let x = 0, y = 0, valid = line.length % 2 === 0 && line.length >= (closed ? 8 : 4);
            for (let i = 0; i < line.length; i += 2) {
                x += line[i];
                y += line[i + 1];
                if (!inside(bounds, [x / local.unit, y / local.unit])) valid = false;
            }
            if (!valid || (closed && (x !== line[0] || y !== line[1]))) {
                problems.push(name + ': check encoded water geometry');
                break;
            }
        }
    }
}
for (const f of labels.features) if (f.properties.region) {
    const area = water.find(w => w.name === f.properties.region);
    check(area && inside(area.bounds, f.geometry.coordinates), f.properties.name + ': missing water region');
}
for (const { id, view: [lon, lat, span] } of stops) {
    const tile = tileAt({ lon, lat, span }, [lon, lat]);
    check(tile?.sources.some(item => covers(item, [lon, lat])), id + ': no relief');
    if (id === 'kulm') check(tile?.sources.some(item => item.name === 'kulm'), 'regional maps crowd out the Kulm sheet');
}

// ---- The background
check(base.land.length > 100 && base.coast.length > 100 && base.rivers.length === 3 && base.america.some(a => a.from === 1889), 'the background is incomplete');
for (const r of journey.routes) for (const t of [0, .5, 1]) {
    const { point, heading } = along(r.points, r.km, r.km.at(-1) * t);
    check(Math.abs(Math.hypot(...point) - 1) < 1e-6 && Math.abs(point.reduce((s, v, i) => s + v * heading[i], 0)) < 1e-6, `${r.id}: direction of travel`);
}
check(Math.abs(Math.hypot(...vector([-99.62, 45.77])) - 1) < 1e-12, 'vectors');

if (problems.length) {
    console.error('FAIL: ' + problems.join('\nFAIL: '));
    process.exit(1);
}
console.log(`Globe checks passed: ${people.length} people, ${stops.length} stops, ${journey.places.length} places, ${journey.routes.length} routes, ${stages} travel stages`);
