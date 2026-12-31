import { Atlas, FIRST, LAST } from './atlas.js';
import { inYear, project } from './geo.js';
import { EDGES, Labels, color, group, marker, stripes } from './map.js';
import { Globe } from './globe.js';
import { Journey, LAST as STORY_END } from '/globe/js/journey.js';
import { articleOn, fill, readingLink } from '../../history/links.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
};
const load = async path => {
    const response = await fetch(import.meta.resolve(path));
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
};
// Where the buttons over the globe look: the middle and the width of the view in kilometers
const VIEWS = {
    center: { lon: 21, lat: 50.6, span: 1900 }, bessarabia: { lon: 29, lat: 47, span: 820 }, ukraine: { lon: 31.5, lat: 48.4, span: 1650 },
    europe: { lon: 17, lat: 50, span: 4700 }, dakota: { lon: -99, lat: 45, span: 1500 }, world: { lon: -25, lat: 38, span: 12600 },
};
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px)'); // the panel is beside the map, as in borders.css

// The family's homes come from the globe, so that both maps agree. The map works without them
const family = Promise.all([load('/globe/data/journey.json'), load('/globe/data/places.geojson')])
    .then(([journey, places]) => new Journey(journey, places, { features: [] }))
    .catch(error => { console.warn('The family’s homes are unavailable.', error); return null; });
// The globe's sea and hills. Without them the text, the years and the list of places still work
const ground = load('/globe/data/base.json').catch(error => { console.warn('The globe’s map is unavailable.', error); return null; });
const [europeData, worldData, story, journey, base] = await Promise.all([load('/borders/data/map.json'), load('/borders/data/world.json'),
    load('/borders/data/story.json'), family, ground]).catch(error => {
    $('loading').textContent = 'The map could not be loaded. Reload the page to try again.';
    throw error;
});
const europe = new Atlas(europeData, story), world = new Atlas(worldData, story), slider = $('slider');
const residents = y => journey ? journey.during(y).filter(d => d.stay).map(d => ({ ...d, place: journey.place.get(d.stay.place) })) : [];
const faces = new Map((journey?.people ?? []).filter(p => p.face)
    .map(p => [p.id, Object.assign(new Image(), { src: `/globe/img/${p.face}.webp`, onload: () => redraw() })]));
const events = story.events, eventYears = events.map(e => e.year);
// What the box on the map describes: the point under the mouse, or else the spot last tapped
let hovered = null, tapped = null, placeArticle;
let year = 1793, place = null, playing = 0, settle = 0, dirty = true;
const redraw = () => { dirty = true; };

// ---- The globe. The text, the years and the list of places work without it, if the browser has no WebGL
const stage = $('stage'), canvas = $('map');
let globe = null, labels = null;
try {
    if (!base) throw new Error('No base map');
    globe = new Globe(stage, canvas, base, [europe, world], redraw);
    labels = new Labels($('names'), globe, story);
    labels.family = { residents, faces };
    globe.view.calm = still.matches;
    canvas.addEventListener('webglcontextrestored', redraw);
} catch (error) {
    console.warn('The globe can’t be drawn.', error);
    globe = null;
    $('loading').textContent = 'This browser can’t draw the globe. The years, the events and the list of places below still work.';
}
if (globe) $('loading').remove();

function layout() {
    if (!globe) return;
    const w = stage.clientWidth, h = stage.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    globe.renderer.setPixelRatio(ratio);
    globe.renderer.setSize(w, h, false);
    globe.view.resize(w, h, { x: 0, y: 0, width: w, height: h }, ratio);
    labels.resize(w, h, ratio);
    redraw();
}
if (globe) {
    new ResizeObserver(layout).observe(stage);
    layout();
}

// The names are placed afresh once the globe has stood still for a moment. Until then they travel with it
let shown = '', settled = true, settling = 0;
function frame(time) {
    requestAnimationFrame(frame);
    if (!globe?.view.width || document.hidden) return;
    const moving = globe.view.tick(time);
    if (!moving && !dirty) return;
    dirty = false;
    globe.update(time);
    globe.render();
    const { lon, lat, span } = globe.view.now, view = [lon, lat, span, globe.view.width, globe.view.height].join();
    if (view !== shown) {
        shown = view;
        settled = false;
        clearTimeout(settling);
        settling = setTimeout(() => { settled = true; redraw(); }, 180);
    }
    labels.draw(year, !settled);
    tell();
}
requestAnimationFrame(frame);

function show(name) {
    globe?.view.fly(VIEWS[name], { instant: still.matches });
}

function setYear(next, { quiet = false } = {}) {
    year = Math.min(LAST, Math.max(FIRST, Math.round(next)));
    slider.value = year;
    slider.style.setProperty('--now', (year - FIRST) / (LAST - FIRST));
    $('year').textContent = year;
    slider.setAttribute('aria-valuetext', `${year}`);
    globe?.show(year, !quiet && !still.matches);
    redraw();
    // Not "disabled", which would drop the keyboard focus
    $('earlier').setAttribute('aria-disabled', year <= eventYears[0]);
    $('later').setAttribute('aria-disabled', year >= eventYears.at(-1));
    for (const mark of $('marks').querySelectorAll('button')) mark.classList.toggle('now', +mark.dataset.year === year);
    write();
    remember();
}

// Keep the year and the place in the address, for links and bookmarks
function remember() {
    clearTimeout(settle);
    settle = setTimeout(() => history.replaceState(null, '', `#${year}${place?.id ? `/${place.id}` : ''}`), 250);
}

function write() {
    const event = events.findLast(e => e.year <= year);
    $('when').textContent = event.year === year ? `${year}` : `Most recent event: ${event.year}`;
    if ($('title').textContent !== event.title) {
        $('title').textContent = event.title;
        fill($('text'), event.text);
    }
    $('titles').replaceChildren(...story.countries.map(country => {
        const title = inYear(country.titles, year), ruler = inYear(country.rulers, year), chip = el('span', { className: 'chip' });
        chip.style.background = color(country.id);
        chip.style.borderColor = EDGES[country.id];
        const name = el('dd', { textContent: title, className: title.startsWith('No ') ? 'gone' : '' });
        return el('div', {}, chip, el('dt', { textContent: country.name }), name, ...ruler ? [el('dd', { className: 'ruler', textContent: ruler })] : []);
    }));
    const here = residents(year);
    $('family-heading').textContent = `The Isaaks in ${year}`;
    $('residents').replaceChildren(...here.map(({ person: p, stay, place }) => {
        const age = year - p.years[0], who = `${p.short}, ${age > 0 ? `${p.years[0] === 1751 ? 'about ' : ''}${age}` : 'born this year'}`;
        const parts = [face(p), el('span', {}, el('b', { textContent: who }), el('small', { textContent: `${place.name}. ${stay.text}` }))];
        return el('li', {}, el('button', { type: 'button', onclick: () => choose(familyPlace(place)) }, ...parts));
    }));
    const followed = year >= journey?.people[0].years[0] && year <= STORY_END;
    $('family-note').replaceChildren(...!journey ? [] : here.length
        ? followed ? [el('a', { href: `/globe/#year/${year}`, textContent: `Follow them on the globe in ${year}` })] : []
        : [year < 1751 ? 'The family’s story here begins about 1751, in Brandenburg.' : `The family’s story here ends in ${STORY_END}, in Eureka, South Dakota.`]);
    for (const row of $('place').querySelectorAll('li button')) {
        const now = +row.dataset.from <= year && +row.dataset.to >= year;
        if (now) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
    }
}

// A family member's portrait in a ring of their color, as on the globe
function face(person) {
    const span = el('span', { className: 'face' });
    span.style.setProperty('--color', person.color);
    if (person.face) span.append(el('img', { src: `/globe/img/${person.face}.webp`, alt: '', width: 80, height: 80 }));
    else span.textContent = person.initials;
    return span;
}

// The place in this map's own list for a family home, or else the home itself
const familyPlace = home => choices.find(p => p.id === home.borders) ?? { name: home.name, at: home.at };

// The region at a point [longitude, latitude], in whichever map holds it
function regionAt(at) {
    const e = europe.at(project(...at));
    if (e >= 0) return { atlas: europe, region: e };
    const w = world.at([at[0], -at[1]]);
    return w >= 0 ? { atlas: world, region: w } : null;
}

function choose(next) {
    place = next;
    placeArticle = null;
    tapped = null;
    if (labels) labels.spot = place?.at ?? null;
    if (place && globe) {
        const spot = globe.toScreen(place.at), { width, height } = globe.view;
        if (!spot || spot[0] < 0 || spot[1] < 0 || spot[0] > width || spot[1] > height) globe.view.fly({ lon: place.at[0], lat: place.at[1] }, { instant: still.matches });
    }
    redraw();
    $('places').value = place?.id ?? '';
    remember();
    if (!place) return $('place').replaceChildren();
    const found = regionAt(place.at);
    if (!found) {
        $('place').replaceChildren(el('p', { textContent: 'That spot is in the sea.' }));
        return;
    }
    const rows = found.atlas.history(found.region).map(row => {
        const years = row.from === row.to ? `${row.from}` : `${row.from}–${row.to}`;
        const notes = [row.territory, row.how].filter(Boolean).join('. ');
        const button = el('button', { onclick: () => { stop(); setYear(row.from); } }, el('span', { textContent: years }),
            el('span', {}, row.name ?? 'No state on this map', ...notes ? [el('small', { textContent: notes })] : []));
        Object.assign(button.dataset, { from: row.from, to: row.to });
        return el('li', {}, button);
    });
    const more = el('p');
    const source = found.atlas === world ? [el('p', { className: 'source', textContent: 'Outside Europe the borders are approximate. See “How accurate is this?” below.' })] : [];
    $('place').replaceChildren(el('h3', { textContent: place.name ?? 'The spot you picked' }),
        ...place.note ? [fill(el('p'), place.note)] : [], more, el('ol', {}, ...rows), ...source);
    if (place.id) articleOn('borders', place.id).then(article => {
        if (!article || !more.isConnected) return;
        placeArticle = article;
        more.append(readingLink(article));
        if (tapped) tell(); // include the new link when positioning the popup
    });
    write();
}

function stop() {
    clearInterval(playing);
    playing = 0;
    $('play').classList.remove('playing');
    $('play').lastChild.textContent = 'Play';
    $('event').setAttribute('aria-live', 'polite');
}

function jump(direction) {
    stop();
    const next = direction > 0 ? eventYears.find(y => y > year) : eventYears.findLast(y => y < year);
    if (next) setYear(next);
}

// The slider's marks
for (const { year: y, mark, title } of events) {
    const at = (y - FIRST) / (LAST - FIRST);
    const node = mark
        ? el('button', { title, onclick: () => { stop(); setYear(y); } }, `${y}`, el('span', { textContent: ` ${mark}` }))
        : el('i', { title });
    node.style.setProperty('--at', at);
    if (mark) node.dataset.year = y;
    if (mark && at > .95) node.classList.add('end'); // its label reaches back from the end of the track
    $('marks').append(node);
}
// Label the marks that have room, the most important first
new ResizeObserver(() => {
    const marks = [...$('marks').querySelectorAll('button')], shown = [];
    const order = [1772, 1815, 1871, 1918, 1945, 2022, 1991, 1721, 1795, 1793, 1807, 1939, 2014, 1812];
    const rank = mark => (order.indexOf(+mark.dataset.year) + 1) || order.length + 1;
    marks.sort((a, b) => rank(a) - rank(b));
    for (const mark of marks) {
        mark.classList.remove('crowded');
        const { left, right } = mark.getBoundingClientRect();
        if (shown.some(m => left < m.right + 4 && right > m.left - 4)) mark.classList.add('crowded');
        else shown.push({ left, right });
    }
}).observe($('marks'));

// The list of events
$('events').append(...events.map(e => el('option', { value: e.year, textContent: `${e.year}  ${e.title}` })));
$('events').onchange = e => {
    stop();
    setYear(+e.target.value);
    e.target.value = '';
};

// The key
const sample = (own, by) => {
    const c = el('canvas', { width: 56, height: 36, className: 'chip' }), ctx = c.getContext('2d');
    ctx.fillStyle = color(own);
    ctx.fillRect(0, 0, 56, 36);
    if (by) { ctx.fillStyle = stripes(ctx, by, 2); ctx.fillRect(0, 0, 56, 36); }
    if (EDGES[own] && !by) c.style.borderColor = EDGES[own];
    return c;
};
const sign = () => {
    const c = el('canvas', { width: 52, height: 46, className: 'sign' }), ctx = c.getContext('2d');
    ctx.scale(2, 2);
    marker(ctx, 13, 11.5, 8);
    return c;
};
const portrait = () => {
    const c = el('canvas', { width: 52, height: 76, className: 'sign' }), ctx = c.getContext('2d');
    ctx.scale(2, 2);
    group(ctx, 13, 36, [journey.people.find(p => /^\p{L}$/u.test(p.initials ?? '')) ?? journey.people[0]], 10, null);
    return c;
};
const blank = () => {
    const c = el('canvas', { width: 56, height: 36, className: 'chip' }), ctx = c.getContext('2d');
    ctx.fillStyle = '#f6eedd';
    ctx.fillRect(0, 0, 56, 36);
    return c;
};
const key = [
    ...journey ? [[portrait(), 'Where members of the family lived that year, as on the globe']] : [],
    [sign(), 'The family’s places in other years'],
    ...[['de', 'Prussia, then Germany'], ['dd', 'East Germany'], ['pl', 'Poland'], ['ru', 'Russia and the Soviet Union'], ['at', 'Austria'],
        ['tr', 'Ottoman Empire, then Turkey'], ['ro', 'Moldavia, Wallachia and Romania'], ['us', 'United States'], ['', 'Other countries']]
        .map(([own, text]) => [sample(own), text]),
    [blank(), 'No state on this map'],
    [sample('pl', 'ru'), 'Stripes: occupied by, or dependent on, the country in the stripe color. Gray stripes stand for any other country.'],
    [sample('cz0', 'cz0'), 'Contested, with no agreed border'],
];
$('key').append(...key.map(([chip, text]) => el('li', {}, chip, el('span', { textContent: text }))));

// The list of places
const option = p => el('option', { value: p.id, textContent: p.name });
const cities = story.cities.map(city => {
    const now = city.names.at(-1)[1], others = new Set(city.names.map(n => n[1]).filter(n => n !== now));
    return { ...city, name: others.size ? `${now} (${[...others].join(', ')})` : now };
});
const choices = [...story.places, ...cities].map(p => ({ ...p, at: [p.lon, p.lat] }));
$('places').append(el('optgroup', { label: 'Isaak family places' }, ...choices.slice(0, story.places.length).map(option)),
    el('optgroup', { label: 'Cities' }, ...choices.slice(story.places.length).sort((a, b) => a.name.localeCompare(b.name)).map(option)));
$('places').onchange = e => choose(choices.find(p => p.id === e.target.value) ?? null);

const showPlace = () => $('place').parentElement.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
const point = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
if (globe) {
    // A drag turns the globe. The globe's own steering cancels the click that ends one
    canvas.addEventListener('click', e => {
        const at = point(e), mark = labels.markerAt(at), spot = globe.pick(...at);
        const near = mark ?? (spot && choices.find(p => {
            const s = globe.toScreen(p.at);
            return s && Math.hypot(s[0] - at[0], s[1] - at[1]) < 14 && (p.from || p.rank <= labels.rank);
        }));
        if (!near && !spot) return;
        choose(near ?? { at: spot.at });
        const mouse = e.pointerType === 'mouse';
        hovered = mouse ? at : null;
        if (!mouse) tapped = place.at;
        tell();
        // A finger gets its answer on the map, so on a narrow screen the page stays where it is
        if (mouse || wide.matches) showPlace();
    });
    canvas.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse' || e.buttons) { if (hovered) { hovered = null; tell(); } return; }
        hovered = point(e);
        tell();
    });
    canvas.addEventListener('pointerleave', () => { hovered = null; tell(); });
}

function tell() {
    const tip = $('tip');
    if (!globe) return;
    const at = hovered ?? (tapped && globe.toScreen(tapped));
    // The head of a pin stands over other land, but it belongs to its town
    const spot = at && (hovered && labels.markerAt(hovered)?.at || globe.pick(...at)?.at);
    const found = spot && regionAt(spot), d = found ? found.atlas.describe(found.region, year) : null;
    const lines = d ? [d.name, d.territory, d.how].filter(Boolean) : found ? ['No state on this map'] : [];
    tip.hidden = !lines.length;
    if (!lines.length) return;
    const article = !hovered && placeArticle;
    if (article) lines.unshift(article.title);
    const shown = [...lines, hovered ? 'mouse' : 'finger', article?.url].join('\n');
    if (tip.dataset.shown !== shown) {
        tip.dataset.shown = shown;
        tip.replaceChildren(...lines.map((line, i) => el(i ? 'div' : 'b', { textContent: line })));
        if (!hovered) {
            const actions = el('div', { className: 'tip-actions' }, el('button', { textContent: 'All years', onclick: showPlace }));
            if (article) actions.append(readingLink(article));
            tip.append(actions);
        }
    }
    const { width: w, height: h } = globe.view;
    const x = Math.min(at[0] + 14, w - tip.offsetWidth - 6), y = at[1] + 18 + tip.offsetHeight > h ? at[1] - tip.offsetHeight - 10 : at[1] + 18;
    tip.style.left = `${Math.max(6, x)}px`;
    tip.style.top = `${Math.max(6, y)}px`;
}

slider.oninput = () => { stop(); setYear(+slider.value, { quiet: true }); };
slider.onchange = () => { if (!still.matches) globe?.startFlash(); };
$('earlier').onclick = () => jump(-1);
$('later').onclick = () => jump(1);
$('closer').onclick = () => globe?.view.step(1 / 1.6);
$('farther').onclick = () => globe?.view.step(1.6);
for (const button of $('views').children) button.onclick = () => show(button.dataset.view);
$('play').onclick = () => {
    if (playing) return stop();
    if (year >= LAST) setYear(FIRST, { quiet: true });
    playing = setInterval(() => { if (year >= LAST) stop(); else setYear(year + 1, { quiet: true }); }, 280);
    $('play').classList.add('playing');
    $('play').lastChild.textContent = 'Pause';
    $('event').setAttribute('aria-live', 'off'); // too fast to read out
};

function follow() {
    const [, y, id] = location.hash.toLowerCase().match(/^#(\d{4})(?:\/([a-z]*))?$/) ?? [];
    stop();
    setYear(+y || 1793, { quiet: true });
    choose(choices.find(p => p.id === id) ?? null);
}
addEventListener('hashchange', follow);
globe?.view.fly(VIEWS.center, { instant: true });
follow();
// For screenshots and tests: borders.globe.view.fly({ lon, lat, span }, { instant: true })
globalThis.borders = { globe, labels, setYear, choose };
