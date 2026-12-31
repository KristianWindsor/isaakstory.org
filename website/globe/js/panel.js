// The pages beside the globe. Each returns a list of elements.
import { address, linked } from '/history/links.js';
import { CERTAINTY, MODES, dates } from './journey.js';
import { face } from './labels.js';

/** The encyclopedia's published articles. A link to any other article is left out, or left as plain words. */
export const published = fetch('/history/index.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
let articles = {};
published.then(list => { articles = list; });

export function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k in el) el[k] = v; else el.setAttribute(k, v);
    el.append(...children.flat().filter(c => c != null && c !== false));
    return el;
}
const italic = text => text.split(/\*([^*]+)\*/).map((s, i) => i % 2 ? h('em', {}, s) : s).filter(Boolean);
const anchor = (words, href) => h('a', /^https?:/.test(href) ? { href, target: '_blank', rel: 'noopener' } : { href }, ...italic(words));

/** Text with [links](address) and *italics*. Italics may stand around or inside a link. */
export function rich(text) {
    const tidy = text.replace(/\*\[([^\]*]+)\]\(([^)\s]+)\)\*/g, '[*$1*]($2)');
    return linked(tidy, articles).flatMap(([words, href]) => href ? anchor(words, href) : italic(words));
}

function links(list) {
    const open = list.filter(([, href]) => !href.startsWith('/history/') || address(href, articles));
    return open.length ? h('ul', { className: 'links' }, open.map(([words, href]) => h('li', {}, anchor(words, href)))) : null;
}

const badge = certainty => h('span', { className: 'badge ' + certainty }, CERTAINTY[certainty].word);

function way(routes, open) {
    if (!routes.length) return null;
    return h('details', { className: 'way', open }, h('summary', {}, routes.length > 1 ? 'How we know the ways' : 'How we know the way'), routes.map(r => h('section', {},
        h('h4', {}, badge(r.certainty), r.title, h('small', {}, dates(r))),
        h('p', {}, rich(r.note)),
        ...(r.measured ?? []).map(m => h('p', { className: 'measure' }, `${m.from} to ${m.to}: ${m.text} in a source of the time.`)),
        h('ul', { className: 'sources' }, r.sources.map(s => h('li', {}, rich(s)))))));
}

function figure(f, onOpen) {
    return h('figure', { className: f.img.startsWith('sofia') ? 'small' : '' },
        h('button', { type: 'button', onclick: () => onOpen(f), title: 'Enlarge' }, h('img', { src: `/globe/img/${f.img}.webp`, alt: f.alt, decoding: 'async' })),
        h('figcaption', {}, rich(f.caption)));
}

function chart({ title, unit, rows, note }) {
    const top = Math.max(...rows.map(r => r[1]));
    return h('figure', { className: 'chart' }, h('h3', {}, title),
        h('table', {}, h('tbody', {}, rows.map(([year, n]) => h('tr', {}, h('th', { scope: 'row' }, String(year)), h('td', {}, h('i', { style: `width:${n / top * 100}%` }), h('span', {}, `${n} ${unit}`)))))),
        h('figcaption', {}, note));
}

/** Parent and child, side by side */
function handoff(journey, { from, to, text }) {
    const a = journey.person.get(from), b = journey.person.get(to);
    return h('div', { className: 'handoff', style: `--from:${a.color};--to:${b.color}` },
        h('div', {}, face(a), h('b', {}, a.short)), h('i', { ariaHidden: true }), h('div', {}, face(b), h('b', {}, b.short)),
        h('p', {}, h('strong', {}, b.possible ? 'Possibly father to son. ' : `Next generation. `), text));
}

export function intro(journey, { start }) {
    return [
        h('h2', {}, 'The journey'),
        h('p', { className: 'lede' }, 'Over more than two hundred years, one family of German farmers went from Prussia and Poland to the shore of the Black Sea, from there to the American prairie and on to California.'),
        h('button', { type: 'button', className: 'main', onclick: start }, 'Start the journey'),
        h('ol', { className: 'line' }, journey.people.map(p => h('li', {}, face(p), h('span', {}, p.short)))),
        h('p', {}, 'The journey follows six generations in nineteen stops, from Andreas or Johann Michel Isaak to Allegra McBirney, who grew up above a store in Eureka, South Dakota, and made her home in California.'),
        h('h3', {}, 'How to read the routes'),
        h('dl', { className: 'legend' }, Object.entries(CERTAINTY).flatMap(([k, c]) => [h('dt', { className: k }, c.word), h('dd', {}, c.text)])),
        h('p', { className: 'measure' }, 'The travelers illustrate the journey. Where the route is uncertain, the people and vehicles show how others traveled at the time. Open “How we know the way” at a stop to see the evidence.'),
    ];
}

export function stop(journey, s, { open, replay }) {
    const routes = [...s.legs ?? [], ...s.also?.legs ?? []].map(id => journey.route.get(id));
    return [
        h('p', { className: 'when' }, `${s.when} · ${journey.place.get(s.place).name}`),
        h('h2', {}, s.title),
        routes.length > 0 && replay && h('div', { className: 'trips' },
            s.legs && h('button', { type: 'button', className: 'replay', onclick: () => replay(s) }, 'Replay the trip'),
            s.also && h('button', { type: 'button', onclick: () => replay(s.also) }, s.also.title)),
        s.handoff && handoff(journey, s.handoff),
        s.figures?.length && figure(journey.figures[s.figures[0]], open),
        h('p', {}, rich(s.text)),
        h('div', { className: 'why' }, h('h3', {}, s.why[0]), h('p', {}, rich(s.why[1]))),
        s.chart && chart(s.chart),
        ...(s.figures ?? []).slice(1).map(k => figure(journey.figures[k], open)),
        links(s.links),
        way(routes, false),
        h('details', { className: 'records' }, h('summary', {}, 'Records'), h('ul', { className: 'sources' }, s.records.map(r => h('li', {}, rich(r))))),
    ].filter(Boolean);
}

/** What the panel says while the traveler is under way */
export function under(journey, stop, trip) {
    return [
        h('p', { className: 'when' }, trip.when ?? stop.when),
        h('h2', {}, trip.title),
        h('ol', { className: 'legs' }, trip.legs.map(id => {
            const r = journey.route.get(id);
            return h('li', { 'data-route': id }, badge(r.certainty), h('span', {}, r.title,
                h('small', {}, r.stages.map(s => MODES[s.mode]).join(' → '))));
        })),
    ];
}

export function people(journey, onPerson) {
    return [
        h('h2', {}, 'Six generations'),
        h('p', {}, 'Choose someone to see every place where they lived and the way between.'),
        h('ol', { className: 'list people' }, journey.people.map(p => h('li', {}, h('button', { type: 'button', onclick: () => onPerson(p.id) }, face(p), h('span', {}, h('b', {}, p.name), h('small', {}, `${p.born} – ${p.died}`)))))),
    ];
}

export function person(journey, p, { onPerson, onPlace, all }) {
    const parent = journey.person.get(p.parent), child = journey.childOf(p.id), read = articles[p.article];
    const kin = (q, words) => q && h('button', { type: 'button', className: 'kin', style: `--color:${q.color}`, onclick: () => onPerson(q.id) }, face(q), h('span', {}, h('small', {}, words), q.short));
    return [
        h('button', { type: 'button', className: 'plain up', onclick: all }, 'All six'),
        h('div', { className: 'head' }, face(p), h('div', {}, h('h2', {}, p.name), h('p', { className: 'when' }, `${p.born} – ${p.died}`))),
        h('p', {}, rich(p.about)),
        h('div', { className: 'kinfolk' }, kin(parent, p.possible ? 'Possible father' : 'Father'), kin(child, child?.id === 'c211' ? 'Daughter' : p.id === 'c46' ? 'Possible son' : 'Son')),
        h('h3', {}, 'Homes'),
        h('ol', { className: 'stays', style: `--color:${p.color}` }, journey.lifeOf(p.id).map(s => h('li', {}, h('button', { type: 'button', onclick: () => onPlace(s.place) }, h('b', {}, journey.place.get(s.place).name), h('small', {}, span(s))), h('p', {}, s.text)))),
        links([...read ? [['Biography of ' + read.title, '/history/' + p.article]] : [], ['On the family tree', '/family-tree/#person/' + p.id]]),
        way(journey.routesOf(p.id), false),
    ].filter(Boolean);
}
const span = ({ from, to, about }) => (about ? 'about ' : '') + (from === to ? from : from + '–' + to);

export function places(journey, onPlace) {
    const regions = [...new Set(journey.places.map(p => p.region))];
    return [
        h('h2', {}, 'Places'),
        h('p', {}, 'Choose a place here or on the globe.'),
        ...regions.flatMap(r => [h('h3', {}, r), h('ul', { className: 'list' }, journey.places.filter(p => p.region === r).map(p => h('li', {}, h('button', { type: 'button', onclick: () => onPlace(p.id) }, h('span', {}, h('b', {}, p.name), h('small', {}, p.today))))))]),
    ];
}

export function place(journey, p, { onPerson, all, open }) {
    const f = Object.values(journey.figures).find(q => q.img === p.image), lived = journey.livedAt(p.id), read = articles[p.article];
    const year = lived[0]?.from ?? 1878;
    return [
        h('button', { type: 'button', className: 'plain up', onclick: all }, 'All places'),
        h('h2', {}, p.name),
        h('p', { className: 'when' }, 'Today: ' + p.today),
        f && figure(f, open),
        h('p', {}, rich(p.text)),
        lived.length > 0 && h('h3', {}, 'The family here'),
        lived.length > 0 && h('ul', { className: 'list people' }, lived.map(s => { const q = journey.person.get(s.person); return h('li', {}, h('button', { type: 'button', onclick: () => onPerson(q.id) }, face(q), h('span', {}, h('b', {}, q.short), h('small', {}, span(s))))); })),
        links([...p.town ? [['Walk through the town in 3D', p.town]] : [], ...read ? [[/^(The|Isaak)/.test(read.title) ? read.title : 'Read: ' + read.title, '/history/' + p.article]] : [], ...p.borders ? [[`Who ruled it in ${year}`, `/borders/#${year}/${p.borders}`]] : []]),
        h('details', { className: 'records' }, h('summary', {}, 'What the pin marks'), h('p', {}, rich(p.located)), h('p', { className: 'measure' }, `${Math.abs(p.at[1])}° ${p.at[1] < 0 ? 'S' : 'N'}, ${Math.abs(p.at[0])}° ${p.at[0] < 0 ? 'W' : 'E'}`)),
        way(journey.routesAt(p.id), false),
    ].filter(Boolean);
}

export function years(journey, year, { onPerson, onPlace }) {
    const alive = journey.during(year), moving = journey.routesIn(year);
    return [
        h('h2', {}, String(year)),
        h('p', {}, 'Drag along the six lives below to change the year.'),
        h('ul', { className: 'list people' }, alive.map(({ person: p, stay }) => h('li', {}, h('button', { type: 'button', onclick: () => stay ? onPlace(stay.place) : onPerson(p.id) }, face(p),
            h('span', {}, h('b', {}, p.short + (year - p.years[0] > 0 ? `, ${p.years[0] === 1751 ? 'about ' : ''}${year - p.years[0]}` : ', born this year')), h('small', {}, stay ? journey.place.get(stay.place).name + '. ' + stay.text : 'Not followed here')))))),
        moving.length > 0 && h('h3', {}, 'On the way'),
        moving.length > 0 && h('ul', { className: 'legs' }, moving.filter(r => !r.alternative).map(r => h('li', {}, badge(r.certainty), r.title))),
        links([[`Europe’s borders in ${year}`, `/borders/#${year}` + (year < 1815 ? '/pabianice' : year < 1862 ? '/kulm' : year < 1879 ? '/sofiental' : '')]]),
    ].filter(Boolean);
}
