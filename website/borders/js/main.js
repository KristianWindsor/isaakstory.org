import { Atlas, FIRST, LAST } from './atlas.js';
import { inYear, project } from './geo.js';
import { EDGES, FRAME, MapView, color, group, marker, stripes } from './map.js';
import { Journey, LAST as STORY_END } from '/globe/js/journey.js';
import { loadRelief } from './relief.js';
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
const VIEWS = {
    // Upright screens get the tall view, which keeps Kulm and Sofiental clear of the zoom buttons
    center: [[7, 57], [33, 45.5]], tall: [[13, 57], [32, 43.4]],
    bessarabia: [[23, 50], [34, 44.2]], ukraine: [[22.5, 52.6], [40.5, 44.3]], europe: [[-9, 62], [42, 36]],
};
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px)'); // the panel is beside the map, as in borders.css

// The family's homes come from the globe, so that both maps agree. The map works without them
const family = Promise.all([load('/globe/data/journey.json'), load('/globe/data/places.geojson')])
    .then(([journey, places]) => new Journey(journey, places, { features: [] }))
    .catch(error => { console.warn('The family’s homes are unavailable.', error); return null; });
const [data, story, journey] = await Promise.all([load('/borders/data/map.json'), load('/borders/data/story.json'), family]).catch(error => {
    $('loading').textContent = 'The map could not be loaded. Reload the page to try again.';
    throw error;
});
const atlas = new Atlas(data, story), map = new MapView($('map'), atlas, story), slider = $('slider');
// Where each family member lived in a year, and whether it is on this map
for (const place of journey?.places ?? []) {
    place.spot = project(...place.at);
    place.inside = place.spot[0] > FRAME[0] && place.spot[0] < FRAME[2] && place.spot[1] > FRAME[1] && place.spot[1] < FRAME[3];
}
const residents = y => journey ? journey.during(y).filter(d => d.stay).map(d => ({ ...d, place: journey.place.get(d.stay.place) })) : [];
const faces = new Map((journey?.people ?? []).filter(p => p.face)
    .map(p => [p.id, Object.assign(new Image(), { src: `/globe/img/${p.face}.webp`, onload: () => map.draw() })]));
map.family = { residents, faces };
const events = story.events, eventYears = events.map(e => e.year);
// What the box on the map describes: the point under the mouse, or else the spot last tapped
let hovered = null, tapped = null, placeArticle;
let year = 1793, place = null, playing = 0, settle = 0;
$('loading').remove();

function show(name) {
    const [[west, north], [east, south]] = VIEWS[name === 'center' && map.w < map.h ? 'tall' : name];
    const a = project(west, north), b = project(east, north);
    const c = project(west, south), d = project(east, south);
    map.fit([Math.min(a[0], c[0]), Math.min(a[1], b[1]), Math.max(b[0], d[0]), Math.max(c[1], d[1])]);
}

function setYear(next, { quiet = false } = {}) {
    year = Math.min(LAST, Math.max(FIRST, Math.round(next)));
    slider.value = year;
    slider.style.setProperty('--now', (year - FIRST) / (LAST - FIRST));
    $('year').textContent = year;
    slider.setAttribute('aria-valuetext', `${year}`);
    map.show(year, !quiet && !still.matches);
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
        return el('li', {}, place.inside ? el('button', { type: 'button', onclick: () => choose(familyPlace(place)) }, ...parts) : el('div', {}, ...parts));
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

// The place in this map's own list for a family home, or else its spot
const familyPlace = place => choices.find(p => p.id === place.borders) ?? { name: place.name, at: place.spot };

function choose(next) {
    place = next;
    placeArticle = null;
    tapped = null;
    map.spot = place?.at ?? null;
    const [x, y] = place ? map.toScreen(place.at) : [0, 0];
    if (x < 0 || y < 0 || x > map.w || y > map.h) map.look(...place.at); else map.draw();
    $('places').value = place?.id ?? '';
    remember();
    const region = place ? map.region(place.at) : -1;
    if (!place) return $('place').replaceChildren();
    if (region < 0) {
        $('place').replaceChildren(el('p', { textContent: 'That spot is outside the mapped land.' }));
        return;
    }
    const rows = atlas.history(region).map(row => {
        const years = row.from === row.to ? `${row.from}` : `${row.from}–${row.to}`;
        const notes = [row.territory, row.how].filter(Boolean).join('. ');
        const button = el('button', { onclick: () => { stop(); setYear(row.from); } }, el('span', { textContent: years }),
            el('span', {}, row.name, ...notes ? [el('small', { textContent: notes })] : []));
        Object.assign(button.dataset, { from: row.from, to: row.to });
        return el('li', {}, button);
    });
    const more = el('p');
    $('place').replaceChildren(el('h3', { textContent: place.name ?? 'The spot you picked' }),
        ...place.note ? [fill(el('p'), place.note)] : [], more, el('ol', {}, ...rows));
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
const key = [
    ...journey ? [[portrait(), 'Where members of the family lived that year, as on the globe']] : [],
    [sign(), 'The family’s places in other years'],
    ...[['de', 'Prussia, then Germany'], ['dd', 'East Germany'], ['pl', 'Poland'], ['ru', 'Russia and the Soviet Union'], ['at', 'Austria'],
        ['tr', 'Ottoman Empire, then Turkey'], ['ro', 'Moldavia, Wallachia and Romania'], ['', 'Other countries']]
        .map(([own, text]) => [sample(own), text]),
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
const choices = [...story.places, ...cities].map(p => ({ ...p, at: project(p.lon, p.lat) }));
$('places').append(el('optgroup', { label: 'Isaak family places' }, ...choices.slice(0, story.places.length).map(option)),
    el('optgroup', { label: 'Cities' }, ...choices.slice(story.places.length).sort((a, b) => a.name.localeCompare(b.name)).map(option)));
$('places').onchange = e => choose(choices.find(p => p.id === e.target.value) ?? null);

const showPlace = () => $('place').parentElement.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
const showFamily = () => $('family').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
map.onpick = (point, pointer) => {
    if (map.markerAt(point)?.away) return showFamily();
    const at = map.toMap(...point);
    const near = map.markerAt(point) ?? choices.find(p => { const s = map.toScreen(p.at); return Math.hypot(s[0] - point[0], s[1] - point[1]) < 14 && (p.from || p.rank <= map.rank); });
    choose(near ?? { at });
    const mouse = pointer === 'mouse';
    hovered = mouse ? point : null;
    if (!mouse) tapped = place.at;
    tell();
    // A finger gets its answer on the map, so on a narrow screen the page stays where it is
    if (mouse || wide.matches) showPlace();
};
map.onhover = point => { hovered = point; tell(); };
map.onpaint = tell;

function tell() {
    const tip = $('tip'), point = hovered ?? (tapped && map.toScreen(tapped));
    if (hovered && map.markerAt(hovered)?.away) { tip.hidden = true; return; }
    // The head of a pin stands over other land, but it belongs to its town
    const at = point && ((hovered && map.markerAt(hovered)?.at) ?? map.toMap(...point));
    const region = point && Math.min(...point, map.w - point[0], map.h - point[1]) >= 0 ? map.region(at) : -1;
    const d = region < 0 ? null : atlas.describe(region, year), lines = d ? [d.name, d.territory, d.how].filter(Boolean) : [];
    tip.hidden = !d;
    if (!d) return;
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
    const x = Math.min(point[0] + 14, map.w - tip.offsetWidth - 6), y = point[1] + 18 + tip.offsetHeight > map.h ? point[1] - tip.offsetHeight - 10 : point[1] + 18;
    tip.style.left = `${Math.max(6, x)}px`;
    tip.style.top = `${Math.max(6, y)}px`;
}

slider.oninput = () => { stop(); setYear(+slider.value, { quiet: true }); };
slider.onchange = () => { if (!still.matches) map.startFlash(); };
$('earlier').onclick = () => jump(-1);
$('later').onclick = () => jump(1);
$('closer').onclick = () => map.zoom(1.5);
$('farther').onclick = () => map.zoom(1 / 1.5);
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
show('center');
follow();
// The hills come after the first picture, as they take a moment to prepare
loadRelief(FRAME).then(relief => { map.relief = relief; map.draw(); }).catch(error => console.warn('The relief is unavailable.', error));
