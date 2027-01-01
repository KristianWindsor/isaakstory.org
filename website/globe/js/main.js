import * as THREE from '/eureka/vendor/three-0.188.0.min.js';
import { clamp, ease, lonLat, along, mix, smooth, distance, vector } from './geo.js';
import { Journey, CERTAINTY, MODES, FIRST, LAST, dateAt, daysBetween, dayName, yearOf } from './journey.js';
import { View, WHOLE, CLOSEST, WIDEST, restTilt } from './view.js';
import { Ground } from './ground.js';
import { Tracks } from './tracks.js';
import { Labels } from './labels.js';
import { Strip } from './strip.js';
import * as pages from './panel.js';

const $ = id => document.getElementById(id);
const json = path => fetch(import.meta.resolve(path)).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); });
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const [story, places, routes, names] = await Promise.all(['journey.json', 'places.geojson', 'routes.geojson', 'labels.geojson'].map(f => json('/globe/data/' + f))).catch(error => {
    $('page').replaceChildren(pages.h('p', {}, 'The journey couldn’t be loaded.'), pages.h('button', { type: 'button', className: 'main', onclick: () => location.reload() }, 'Try again'));
    throw error;
});
const journey = new Journey(story, places, routes);
const { stops } = journey;

// The bare map has no panel. The journey starts with its introduction and remembers the last stop.
let at = { mode: 'map' }, year = 1751, traveling = null, world = null, dirty = true;
const redraw = () => { dirty = true; };

// ---- The globe. The story works without it, if the browser has no WebGL.
const canvas = $('globe'), stage = $('stage'), panel = $('panel');
const credits = $('credits'), osm = $('osm');
$('sources').onclick = () => $('map-sources').showModal();
// The story can open while the larger map is still loading.
stage.append($('loading'));
let labels = null, view = null;
const flat = error => {
    console.warn('The globe can’t be drawn.', error);
    document.body.classList.add('flat');
    $('flat').hidden = false;
    if (panel.hidden) go({ mode: 'intro' }, { quiet: true });
};
try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const scene = new THREE.Scene();
    view = new View(stage, canvas, redraw);
    canvas.addEventListener('webglcontextrestored', redraw);
    view.calm = calm.matches;
    calm.addEventListener('change', () => { view.calm = calm.matches; if (calm.matches && traveling) skip(); });
    const tracks = new Tracks(scene, journey);
    labels = new Labels($('labels'), journey, names, id => { go({ mode: 'places', id }); $('page').focus({ preventScroll: true }); });
    world = { renderer, scene, tracks, ground: null };
    json('/globe/data/base.json').then(base => {
        world.ground = new Ground(scene, base, redraw);
        world.ground.year(year);
        document.body.classList.add('ready');
        redraw();
        // The border map's own files, so both pages always agree
        return Promise.all([json('/borders/data/map.json'), json('/borders/data/story.json')]).then(([map, s]) => {
            world.ground.europe(map, s);
            labels.towns(s.cities);
            redraw();
        }).catch(error => console.error('Europe’s borders are missing.', error));
    }).catch(flat);
} catch (error) {
    flat(error);
}

function layout() {
    if (!world) return;
    const w = stage.clientWidth, h = stage.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    const box = stage.getBoundingClientRect(), free = { x: 0, y: 0, width: w, height: h };
    if (!panel.hidden) {
        const p = panel.getBoundingClientRect();
        if (p.width < w * .8) {
            free.x = p.right - box.left;
            free.width -= free.x;
        } else free.height = p.top - box.top;
    }
    if (world.w !== w || world.h !== h || world.ratio !== ratio) {
        world.renderer.setPixelRatio(ratio);
        world.renderer.setSize(w, h, false);
        Object.assign(world, { w, h, ratio });
    }
    view.resize(w, h, free, ratio);
    stage.style.setProperty('--free-left', free.x + 'px');
    stage.style.setProperty('--free-height', free.height + 'px');
    labels.controls = [$('zoom'), $('key'), credits].filter(el => !el.hidden).map(el => {
        const r = el.getBoundingClientRect();
        return [r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top];
    });
    redraw();
}

function frame(time) {
    requestAnimationFrame(frame);
    if (!world?.w || document.hidden) return;
    const moving = view.tick(time);
    if (!moving && !dirty) return;
    dirty = false;
    const { renderer, scene, tracks, ground } = world, { span } = view.now;
    if (!ground) return;
    ground.update(view, time, renderer);
    const hideCredits = !ground.detailed, hideOsm = !ground.osm;
    if (credits.hidden !== hideCredits || osm.hidden !== hideOsm) {
        credits.hidden = hideCredits;
        osm.hidden = hideOsm;
        layout();
    }
    // At closer scales the map shows the borders of the selected year.
    const hideYear = at.mode !== 'map' || span >= 8500;
    if ($('map-year').hidden !== hideYear) $('map-year').hidden = hideYear;
    tracks.update(view, time, calm.matches);
    renderer.render(scene, view.camera);
    const stop = at.mode === 'journey' && stops[at.index], who = person();
    labels.update(view, {
        year: traveling?.year ?? year, water: ground.water.visible, clearance: tracks.clearance, routes: tracks.visible.filter(r => tracks.tracks.get(r.id).shown > .5),
        color: who?.color ?? '#5b4630', quiet: at.mode === 'journey' || at.mode === 'people' && Boolean(at.id),
        active: traveling ? null : stop ? stop.place : at.mode === 'places' ? at.id : null,
        country: (code, y) => ground.name(code, y),
        homes: at.mode === 'years' ? journey.during(year).filter(d => d.stay).map(d => ({ person: d.person.id, place: d.stay.place })) : at.mode === 'journey' && !traveling ? [{ person: stop.person, place: stop.place }] : [],
    });
}

const person = () => at.mode === 'journey' ? journey.person.get(stops[at.index].person) : at.mode === 'people' ? journey.person.get(at.id) : null;

// ---- Travel. The camera flies to the start, rides along and settles at the stop.
// Give even a short river crossing time of its own. Zoom partway in at each
// transfer, keeping the camera continuous where two stages meet.
function shot(route, stage) {
    const km = stage.end - stage.start;
    const span = clamp(km * .8, 32, stage.mode === 'ship' ? 3300 : 1300);
    const tilt = clamp(restTilt(span) + 25, 46, 57);
    const duration = stage.mode === 'ship' && route.fixes ? 12500
        : stage.mode === 'ferry' || stage.mode === 'steamer' ? 1900
        : (route.stages.length > 1 ? 1850 : 3200) + 100 * Math.sqrt(km);
    return { route, ...stage, span, tilt, duration };
}

async function travel(stop) {
    const token = traveling, { trip } = token, { tracks } = world;
    const shots = trip.legs.flatMap(id => {
        const route = journey.route.get(id);
        return route.stages.map(stage => shot(route, stage));
    });
    const first = shots[0];
    const strength = shownAt(at.index);
    for (const id of [...stop.legs ?? [], ...stop.also?.legs ?? []]) strength[id] = 0;
    tracks.show(strength);
    const point = v => { const [lon, lat] = lonLat(v); return { lon, lat }; };
    say(first.route, 0, first.mode);
    const ok = () => traveling === token;
    if (!await view.fly({ ...point(first.route.points[0]), span: first.span, tilt: first.tilt }) || !ok()) return ok() && arrive(stop);
    for (const [i, stage] of shots.entries()) {
        const { route: r, start, end, mode, span, tilt, duration } = stage;
        tracks.tracks.get(r.id).shown = 1;
        const from = { ...view.now }, next = shots[i + 1] ?? stage;
        const outSpan = Math.sqrt(span * next.span), outTilt = (tilt + next.tilt) / 2;
        if (start === 0) {
            token.year = yearOf(r.end);
            world.ground.year(token.year);
            strip.mark(token.year, r.people);
            for (const li of document.querySelectorAll('.legs li')) {
                li.classList.toggle('now', li.dataset.route === r.id);
                if (li.dataset.route === r.id) li.scrollIntoView({ block: 'nearest' });
            }
        }
        const done = await view.play(duration, t => {
            const km = mix(start, end, mix(t, ease(t), .58));
            tracks.reach(r.id, km);
            tracks.travel(r, km, mode);
            const s = smooth(0, .4, t), e = smooth(.6, 1, t);
            view.set({
                ...point(tracks.now.point),
                span: Math.exp(mix(mix(Math.log(from.span), Math.log(span), s), Math.log(outSpan), e)),
                tilt: mix(mix(from.tilt, tilt, s), outTilt, e),
            });
            say(r, km, mode);
        });
        if (!done || !ok()) return ok() && arrive(stop);
    }
    arrive(stop, true);
}

/** Everything is drawn and the page opens. After a trip the camera glides on; a visitor who took hold of the globe keeps it. */
function arrive(stop, glide = false) {
    traveling = null;
    world.ground.year(year);
    strip.mark(year, [stop.handoff?.from, stop.person].filter(Boolean));
    world.tracks.travel(null);
    world.tracks.show(shownAt(stops.indexOf(stop)));
    $('chip').hidden = true;
    page();
    if (glide) view.fly(viewOf(stop));
    redraw();
}

function say(route, km, mode) {
    const chip = $('chip'), parts = [CERTAINTY[route.certainty].word, route.title];
    if (mode === 'ship') {
        const date = dateAt(route, km), sailed = '1878-03-31';
        parts.push(dayName(date) + (route.id.startsWith('mosel') ? `, day ${daysBetween(sailed, date) + 1}` : ''));
        const ice = route.via?.find(v => v.name.startsWith('Iceberg'));
        if (ice && Math.abs(km - route.km[route.at[ice.at]]) < 260) parts.push('a large iceberg at 42°44′ N, 49°47′ W');
    } else {
        parts[1] = MODES[mode];
        parts.push(...stationsNear(route, km));
    }
    const text = parts.join(' · ');
    if (chip.dataset.text !== text) {
        chip.dataset.text = text;
        chip.className = route.certainty;
        chip.replaceChildren(pages.h('b', { className: 'badge ' + route.certainty }, parts[0]), parts.slice(1).join(' · '));
    }
    chip.hidden = false;
}
const stationsNear = (route, km) => {
    const v = route.via?.findLast(v => route.km[route.at[v.at]] <= km);
    return v && route.certainty !== 'unknown' ? [v.name] : [];
};

// ---- What is drawn
function shownAt(index) {
    const s = {};
    stops.slice(0, index).forEach(p => [...p.legs ?? []].forEach(id => { s[id] = .5; }));
    const { legs = [], also } = stops[index];
    for (const id of also?.legs ?? []) s[id] = .8;
    for (const id of legs) s[id] = 1;
    return s;
}
function strengths() {
    const all = value => Object.fromEntries(journey.routes.map(r => [r.id, value(r)]));
    if (at.mode === 'journey') return shownAt(at.index);
    if (at.mode === 'people' && at.id) return all(r => r.people.includes(at.id) ? 1 : 0);
    if (at.mode === 'places' && at.id) {
        const ends = journey.routesAt(at.id), location = journey.place.get(at.id).at;
        return all(r => ends.includes(r) || (r.via && r.line.some(p => distance(p, location) < 3)) ? 1 : .22);
    }
    if (at.mode === 'years') { const now = new Set(journey.routesIn(year)); return all(r => now.has(r) ? 1 : yearOf(r.end) < year ? .35 : 0); }
    return all(r => r.alternative ? .4 : .9);
}

const viewOf = ({ view: [lon, lat, span, tilt] }) => ({ lon, lat, span, tilt });
/** A view that holds several points */
function around(points, least = 60) {
    const box = points.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [999, 99, -999, -99]);
    const c = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], wide = distance([box[0], c[1]], [box[2], c[1]]), tall = distance([c[0], box[1]], [c[0], box[3]]);
    const span = clamp(Math.max(wide * 1.35, tall * 1.75, least), least, 13000);
    return { lon: c[0], lat: c[1] + (wide > 4000 ? 6 : 0), span, tilt: restTilt(span) };
}
function target() {
    if (at.mode === 'map' && at.view) return at.view;
    if (at.mode === 'journey') return viewOf(stops[at.index]);
    if (at.mode === 'people' && at.id) return around([...journey.lifeOf(at.id).map(s => journey.place.get(s.place).at), ...journey.routesOf(at.id).flatMap(r => r.line)], 120);
    if (at.mode === 'places' && at.id) { const p = journey.place.get(at.id), span = Math.max(70, (p.area ?? 0) * 5); return { lon: p.at[0], lat: p.at[1], span, tilt: restTilt(span) }; }
    if (at.mode === 'years') { const homes = journey.during(year).filter(d => d.stay).map(d => journey.place.get(d.stay.place).at); return homes.length ? around(homes, 700) : null; }
    // Opening a list or dismissing a panel leaves the camera where the visitor put it.
    return null;
}

// ---- The panel
const actions = {
    start: () => go({ mode: 'journey', index: 0 }),
    onPerson: id => go({ mode: 'people', id }), onPlace: id => go({ mode: 'places', id }),
    open: f => enlarge(f), replay: trip => { traveling = { trip }; page(); travel(stops[at.index]); },
};
const skip = () => { view.stop(); view.fly(viewOf(stops[at.index]), { instant: calm.matches }); };
function content({ mode, id, index }) {
    return mode === 'intro' ? pages.intro(journey, actions)
        : mode === 'journey' ? traveling ? pages.under(journey, stops[index], traveling.trip) : pages.stop(journey, stops[index], actions)
        : mode === 'people' ? id ? pages.person(journey, journey.person.get(id), { ...actions, all: () => go({ mode }) }) : pages.people(journey, actions.onPerson)
        : mode === 'places' ? id ? pages.place(journey, journey.place.get(id), { ...actions, all: () => go({ mode }) }) : pages.places(journey, actions.onPlace)
        : pages.years(journey, year, actions);
}
const tabs = document.querySelectorAll('nav button');
function page() {
    const { mode, index } = at, focus = document.activeElement;
    const section = mode === 'intro' ? 'journey' : mode;
    panel.hidden = mode === 'map';
    if (!panel.hidden) {
        // Keep the heading or back link and the close button in reach while reading.
        const [heading, ...body] = content(at);
        $('bar').replaceChildren(heading, $('dismiss'));
        $('page').replaceChildren(...body);
    }
    if (mode !== 'years') $('page').scrollTop = 0;
    document.body.className = [...document.body.classList].filter(c => ['ready', 'flat'].includes(c)).concat(mode, traveling ? 'under-way' : []).join(' ');
    for (const button of tabs) button.ariaExpanded = String(button.id === 'to-' + section);
    $('steps').hidden = mode !== 'journey';
    if (mode === 'journey') {
        $('count').textContent = `${index + 1} of ${stops.length}`;
        $('back').textContent = index ? 'Back' : 'Overview';
        $('next').textContent = traveling ? 'Skip to the arrival' : stops[index].next;
    }
    // Announced to screen readers. The year slider speaks for itself.
    const said = panel.hidden || traveling || mode === 'years' ? '' : (mode === 'journey' ? `Stop ${index + 1}: ` : '') + panel.querySelector('h2').textContent;
    if ($('said').textContent !== said) $('said').textContent = said;
    // If the button that was pressed is gone, the keyboard goes on from the new page
    if (focus !== document.body && !focus?.getClientRects().length) (panel.hidden ? canvas : $('page')).focus({ preventScroll: true });
    layout();
}
let last = null, settling = 0;

function go(next, { quiet = false } = {}) {
    const before = at;
    traveling = null;
    world?.tracks.travel(null);
    $('chip').hidden = true;
    document.querySelector('dialog[open]')?.close();
    at = next.mode === 'map' && document.body.classList.contains('flat') ? { mode: 'intro' } : next;
    if (at.mode === 'intro') last = null;
    if (at.mode === 'journey') { last = at.index; year = stops[at.index].year; }
    else if (at.mode === 'years') year = clamp(Math.round(at.id ?? year), FIRST + 1, LAST);
    else if (at.mode === 'places' && at.id) { const lived = journey.livedAt(at.id)[0]; year = lived ? lived.from : 1878; }
    else if (at.mode === 'people' && at.id) { const p = journey.person.get(at.id); year = clamp(p.years[0] + 30, FIRST, LAST); }
    const stop = at.mode === 'journey' && stops[at.index];
    if (at.mode === 'map') $('map-year').textContent = year;
    // Play the trip when a visitor moves on to the next stop, not when they jump into the middle
    const trip = world?.ground && stop?.legs && !calm.matches && !quiet && before.mode === 'journey' && at.index === before.index + 1;
    if (trip) traveling = { trip: stop };
    page();
    world?.ground?.year(year);
    strip.mark(year, stop ? [stop.handoff?.from, stop.person].filter(Boolean) : at.mode === 'people' && at.id ? [at.id] : []);
    clearTimeout(settling);
    if (!quiet) {
        // The browser's Back button returns to the last page, but not through every year of the slider.
        // Safari allows only so many changes of the address, so a slide is written down once it stops.
        if (at.mode === 'years' && before.mode === 'years') settling = setTimeout(() => history.replaceState(null, '', location.pathname + hash()), 250);
        else if (hash() !== location.hash) history.pushState(null, '', location.pathname + hash());
    }
    if (!world) return;
    if (trip) { travel(stop); return; }
    world.tracks.show(strengths());
    const to = target();
    if (!to) view.stop();
    else if (at.mode === 'years' && before.mode === 'years') follow(to);
    else view.fly(to, { instant: calm.matches });
    redraw();
}
// While the year slider moves, the view changes only if someone has left it
function follow(to) {
    const homes = journey.during(year).filter(d => d.stay).map(d => journey.place.get(d.stay.place).at), { free } = view;
    const seen = homes.every(p => { const s = view.project(vector(p)); return s && s.x > free.x + 20 && s.x < free.x + free.width - 20 && s.y > 30 && s.y < free.height - 20; });
    if (!seen) view.fly(to, { instant: calm.matches });
}

// ---- Addresses: #journey/mosel, #person/c152, #place/kulm, #year/1860, #view/41.73/41.7/92
function hash() {
    const { mode, id, index } = at;
    if (mode === 'map' && at.view) return '#view/' + [at.view.lon, at.view.lat, at.view.span].join('/');
    if (mode === 'intro') return '#overview';
    return mode === 'journey' ? '#journey/' + stops[index].id : mode === 'people' ? id ? '#person/' + id : '#people' : mode === 'places' ? id ? '#place/' + id : '#places' : mode === 'years' ? '#year/' + year : '';
}
function follows() {
    const [kind, id, ...args] = location.hash.slice(1).split('/'), index = stops.findIndex(s => s.id === id);
    if (kind === 'view' && id && args.length === 2 && args.every(Boolean)) {
        const [lon, lat, span] = [id, ...args].map(Number);
        if (Math.abs(lon) <= 180 && lat >= -78 && lat <= 82 && span >= CLOSEST && span <= WIDEST)
            return { mode: 'map', view: { lon, lat, span, tilt: restTilt(span) } };
    }
    if (kind === 'overview') return { mode: 'intro' };
    if (kind === 'journey') return { mode: 'journey', index: Math.max(0, index) };
    if (kind === 'people' || kind === 'person') return { mode: 'people', id: journey.person.has(id) ? id : undefined };
    if (kind === 'places' || kind === 'place') return { mode: 'places', id: journey.place.has(id) ? id : undefined };
    if (kind === 'year' || kind === 'years') return { mode: 'years', id: Number(id) || 1860 };
    return { mode: 'map' };
}

// ---- Controls
const strip = new Strip($('strip'), journey, y => go({ mode: 'years', id: y }));
const dismiss = () => go({ mode: 'map' });
const reset = () => {
    if (at.view) dismiss();
    view?.fly(WHOLE, { instant: calm.matches });
};
for (const button of tabs) {
    button.onclick = event => {
        if (button.ariaExpanded === 'true' && !document.body.classList.contains('flat')) return dismiss();
        const mode = button.id.slice(3);
        if (mode === 'journey') go(last == null ? { mode: 'intro' } : { mode, index: last });
        else go({ mode });
        if (!event.detail) $('page').focus({ preventScroll: true });
    };
}
$('dismiss').onclick = dismiss;
$('reset').onclick = reset;
addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]') && !document.body.classList.contains('flat')) dismiss();
});
$('next').onclick = () => {
    if (traveling) skip();
    else if (at.index + 1 < stops.length) go({ mode: 'journey', index: at.index + 1 });
    else { last = null; dismiss(); reset(); }
};
$('back').onclick = () => go(at.index ? { mode: 'journey', index: at.index - 1 } : { mode: 'intro' });
$('closer').onclick = () => view?.step(1 / 1.9);
$('farther').onclick = () => view?.step(1.9);
addEventListener('popstate', () => go(follows(), { quiet: true }));
addEventListener('resize', layout);
const resize = new ResizeObserver(layout);
resize.observe(panel);
resize.observe(stage);

function enlarge(f) {
    const box = pages.h('dialog', { className: 'photo', ariaLabel: f.alt }, pages.h('button', { type: 'button', className: 'close', ariaLabel: 'Close', onclick: () => box.close() }, '×'),
        pages.h('img', { src: `/globe/img/${f.img}.webp`, alt: f.alt }), pages.h('p', {}, pages.rich(f.caption), ' ', pages.h('a', { href: f.full, target: '_blank', rel: 'noopener' }, 'Full size')));
    box.addEventListener('close', () => box.remove());
    box.addEventListener('click', e => { if (e.target === box) box.close(); });
    document.body.append(box);
    box.showModal();
}

go(follows(), { quiet: true });
// The list of articles brings more links. If it is late, it doesn't disturb someone who is already reading.
pages.published.then(() => { if (!traveling && !$('page').scrollTop && !$('page').querySelector('details[open]')) page(); });
const initial = target();
if (view && initial) {
    view.set({ ...initial, span: Math.min(initial.span * 2.2, 14000) });
    view.fly(initial, { instant: calm.matches });
}
requestAnimationFrame(frame);

// For tests in the browser. `test` holds the vehicle still at a point of a route.
window.globe = {
    view, journey, go, get at() { return at; }, get traveling() { return Boolean(traveling); },
    test(id, t) {
        const r = journey.route.get(id), km = r.km.at(-1) * t, [lon, lat] = lonLat(along(r.points, r.km, km).point);
        world.tracks.show({ [id]: 1 });
        world.tracks.reach(id, km);
        const { mode, span, tilt } = shot(r, r.stages.findLast(s => s.start <= km));
        world.tracks.travel(r, km, mode);
        view.set({ lon, lat, span, tilt });
        redraw();
    },
};
