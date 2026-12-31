import { HOME, ORIGINS, arrange, byName, findAddresses, finds, isNeighbor, isTraced, matches, onMosel, plain, readHash, totals, unpack, writeHash } from './data.js';
import { TINTS, atlas } from './atlas.js';
import { bessarabiaMap } from './inset.js';
import { count, inTown, listHouseholds, showHousehold, showParcel } from './panel.js';

const $ = id => document.getElementById(id);
const load = name => fetch(import.meta.resolve(`/dakota/data/${name}.json`)).then(r => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); });
const picture = new Image();
picture.src = import.meta.resolve('/dakota/data/relief.webp');
const [settlement, homes, grants, county, book, bess] = await Promise.all([...['settlement', 'homes', 'land', 'county', 'addresses', 'bessarabia'].map(load), picture.decode()]).catch(error => {
    $('status').textContent = 'The map didn’t load. Try reloading the page.';
    throw error;
});
for (const road of county.roads) road.points = road.lines.map(unpack);
const data = arrange(settlement, homes, grants, county);
const middleOf = name => unpack(county.towns.find(t => t.name === name).at)[0];
data.towns = { Milltown: [-97.810895, 43.424753], Menno: middleOf('Menno'), Freeman: middleOf('Freeman'), ...data.colonies };
const addresses = book.points.map(([x, y, number, street, farm], id) => {
    const label = `${number} ${book.streets[street]}`;
    return { id, farm, at: [x / 1e5, y / 1e5], number: String(number), label, text: ' ' + plain(label), street: true };
});
const t = totals(data), land = {
    addresses, onLand: book.land,
    corners: county.corners.map(([x, y, a, b]) => ({ at: [x / 1e5, y / 1e5], streets: [county.roads[a].name, county.roads[b].name] })),
};
const wide = matchMedia('(min-width: 860px)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const state = { filters: { near: false, mosel: false }, origin: null, id: HOME, address: null, query: '', listing: false, all: false, order: [], view: 'then' };

const credit = $('credit').textContent;
const map = atlas($('atlas'), { data, county, addresses, relief: picture }, {
    onSelect(found) {
        const opened = found && !found.town && panel(true);
        if (found?.parcel) { const p = found.parcel; select(p.kind === 'home' ? p.h.id : p.id, { stay: true }); }
        else if (found?.address) openAddress(found.address.id, { stay: true });
        else if (found?.town) { clear(); $('search').value = state.query = found.town; state.listing = true; open(true); render(); }
        if (opened) map.uncover();
    },
    onHover(found, at) {
        const p = found?.parcel, said = found?.address ? found.address.label : p && !['later', 'reserve'].includes(p.kind) ? p.name : null;
        $('atlas').classList.toggle('pointing', !!found);
        $('tip').hidden = !said || map.view.zoom > 13.6 && !found.address;
        if (said) { $('tip').textContent = said; $('tip').style.transform = `translate(${at[0] + 14}px, ${at[1] + 14}px)`; }
    },
    onMove: thread,
    onPhotos(broken) { $('credit').textContent = broken ? 'The aerial photographs didn’t load. The rest of the map still works.' : credit; $('credit').classList.toggle('broken', broken); },
});
const plate = $('inset');
const inset = bessarabiaMap($('bessarabia'), bess, data, { onPlace(place) { clear(); $('search').value = state.query = place.name; state.listing = true; open(true); render(); } });

const filtering = () => state.filters.near || state.filters.mosel;
const narrowed = () => filtering() || !!state.query || !!state.origin;
const fits = h => (!filtering() || matches(h, state.filters)) && (!state.query || finds(h, state.query)) && (!state.origin || h.origin === state.origin);
const township = h => `${h.township.now}`;

function groups() {
    const list = data.all.filter(fits).sort(byName), here = list.filter(h => !h.shipmate), lost = list.filter(h => h.shipmate);
    if (filtering()) {
        const inMilltown = h => h.t === 99 && h.r === 59;
        return [
            ...(state.filters.near ? [['Documented neighbors', here.filter(h => h.near.grade === 'documented')], ['Probable neighbors', here.filter(h => h.near.grade === 'probable')]]
                : [['In Milltown Township', here.filter(inMilltown)], ['Elsewhere in the county', here.filter(h => !inMilltown(h))]]),
            ...(state.filters.mosel && !state.filters.near ? [['Not identified in 1880', lost, 'They landed with Gottlieb Isaak on 13 April 1878. The county’s census has no clear match.']] : []),
        ];
    }
    if (state.query) {
        const last = plain(state.query).split(' ').at(-1), named = h => plain(`${h.name} ${h.as ?? ''} ${(h.also ?? []).join(' ')}`).split(' ').some(word => word.startsWith(last));
        return [['Households', here.filter(named)], ['Also mentioned', here.filter(h => !named(h))], ['Not identified in 1880', lost], ['Street addresses today', findAddresses(state.query, addresses)]];
    }
    if (state.origin) return [[`Born in ${ORIGINS[state.origin].label.replace('United', 'the United')}`, here]];
    const names = [...new Set(here.map(township))].sort((a, b) => a.localeCompare(b));
    return [['Traced to Bessarabia', here.filter(isTraced)], ...names.map(name => [`${name} Township`, here.filter(h => township(h) === name)])];
}

function describe(lists) {
    const total = lists.reduce((n, [, list]) => n + list.length, 0);
    if (filtering()) {
        const hits = data.living.filter(fits), near = hits.filter(isNeighbor), sure = near.filter(h => h.near.grade === 'documented').length;
        const homes = count(hits.length, 'household');
        if (!hits.length) return total ? 'No household counted in 1880 fits.' : 'Nobody matches both the search and the filters.';
        if (state.filters.near) return `${homes} near the Isaaks in both places, ${[sure && `${sure} documented`, near.length - sure && `${near.length - sure} probable`].filter(Boolean).join(' and ')}${state.filters.mosel ? '. All sailed with them' : ''}.`;
        return `${homes} in the county had sailed with the Isaaks.`;
    }
    if (state.query) return total ? `${total.toLocaleString('en-US')} found.` : `Nothing matches “${state.query}”.`;
    return `${count(t.households, 'household')} in 1880`;
}

function render() {
    const lists = groups(), found = lists.flatMap(([, list]) => list).filter(item => !item.street), h = data.byId[state.id], parcel = data.parcel[state.id];
    state.order = narrowed() ? found : data.living.filter(x => h && x.t === h.t && x.r === h.r).sort(byName);
    for (const name of ['near', 'mosel']) $(name).setAttribute('aria-pressed', state.filters[name]);
    for (const button of $('origins').querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.origin === state.origin);
    $('status').textContent = describe(lists);
    $('clear').hidden = !narrowed();
    $('browse').hidden = state.listing || narrowed() && !found.length;
    $('browse').textContent = narrowed() ? 'Show the list' : 'All households';
    $('list').hidden = !state.listing; $('household').hidden = state.listing;
    if (state.listing) listHouseholds($('list'), lists, state.id, { most: state.query ? 150 : Infinity });
    map.light(narrowed() ? new Set(data.living.filter(fits)) : null);

    $('map').append(plate);
    const address = addresses[state.address], options = { position: state.order.indexOf(h) + 1, total: state.order.length, among: narrowed() || !h || h.shipmate ? '' : `in ${township(h)}`, back: narrowed() ? 'List' : null, address };
    const shown = h ? showHousehold($('household'), h, data, land, options) : (showParcel($('household'), parcel, data, land, options), parcel);
    map.select({ h, parcel: h ? null : parcel, address });
    map.forget();
    if (shown && !state.listing) map.pair($('then'), $('now'), shown);
    $('grip').querySelector('b').textContent = state.listing ? $('status').textContent : h?.name ?? (['later', 'reserve'].includes(parcel.kind) ? 'Unnamed in 1880' : parcel.name);
    $('grip').querySelector('small').textContent = state.listing ? '' : h?.shipmate ? 'Not identified in 1880' : h?.home.town ? inTown(h) : h ? `${township(h)} Township, born in ${h.born}` : 'Land grant';

    const traced = !!h?.stays?.length || filtering();
    state.traced = traced;
    if (traced) inset.update(state.listing ? null : h, fits, filtering());
    place();
    const hash = state.id === HOME && !filtering() ? '' : writeHash(state.filters, state.id);
    if (hash !== location.hash) history.replaceState(null, '', hash || location.pathname);
}

// On a phone the Bessarabian map moves into the sheet
function place() {
    const heading = wide.matches ? null : [...$('household').querySelectorAll('h3')].find(x => x.textContent === 'In Bessarabia');
    if (heading) heading.after(plate); else if (plate.parentNode !== $('map')) $('map').append(plate);
    plate.hidden = !state.traced || !wide.matches && !heading;
    thread();
}

function select(id, { stay = false, focus = null, always = false } = {}) {
    state.id = id; state.address = null; state.listing = false;
    render();
    $('chosen').textContent = `${data.byId[id]?.name ?? data.parcel[id].name} selected.`;
    $('sheet').scrollTop = wide.matches ? 0 : $('household').offsetTop - 6;
    if (!stay) map.show({ always });
    if (focus) $('household').querySelector(focus)?.focus({ preventScroll: true });
}
function openAddress(id, { stay = false } = {}) {
    const address = addresses[id], parcel = data.parcel[address.farm] ?? map.under(address.at);
    if (!parcel) return;
    select(['home', 'also'].includes(parcel.kind) ? parcel.h.id : parcel.id, { stay: true });
    // The address may stand on another piece of the family's land than the farm
    if (data.byId[state.id] && data.byId[state.id].home.grant !== parcel.id) state.id = parcel.id;
    state.address = id;
    render();
    if (!stay) { look(state.view === 'then' ? 'compare' : state.view); map.show({ always: true }); }
}
function clear() {
    state.filters = { near: false, mosel: false }; state.origin = null; state.listing = false;
    $('search').value = state.query = '';
}

// 1880, today, or both with a curtain between them
function look(view, { slide = true } = {}) {
    state.view = view;
    for (const button of $('view').children) button.setAttribute('aria-pressed', button.dataset.view === view);
    drawCurtain({ then: 1, compare: .5, now: 0 }[view], { slide });
    $('curtain').hidden = view !== 'compare'; $('credit').hidden = view === 'then'; $('legend').hidden = view === 'now';
    $('map').classList.toggle('modern', view === 'now');
}
function drawCurtain(at, options) {
    map.curtain(at, options);
    $('curtain').style.left = `${at * 100}%`;
    $('curtain').setAttribute('aria-valuenow', Math.round(at * 100));
    $('curtain').setAttribute('aria-valuetext', `${Math.round(at * 100)}% of the map shows 1880`);
}

// The line from a family's last village to its land. Where it starts only changes with the window or the family.
let threadStart = null, threaded = '';
function thread(cam) {
    if (!map) return;
    if (!cam) threadStart = null;
    if (cam) $('atlas').dataset.view = [cam.x, cam.y, map.view.zoom].map(n => n.toFixed(2)).join(' ');
    const here = map.view.zoom > 12.4 && map.township;
    const said = here ? `${here.now} Township · T. ${here.t} N., R. ${here.r} W.` : '';
    if ($('place').hidden !== !here) $('place').hidden = !here;
    if (here && $('place').textContent !== said) $('place').textContent = said;
    const svg = $('thread'), h = data.byId[state.id];
    if (!threadStart) {
        const box = svg.getBoundingClientRect(), small = $('bessarabia').getBoundingClientRect(), from = !plate.hidden && wide.matches && !state.listing && inset.point(h);
        threadStart = { box, a: from && [from[0] + small.left - box.left, from[1] + small.top - box.top] };
    }
    const { box, a } = threadStart, to = a && map.open === 1 && map.point(h);
    if (!to) { if (threaded) { svg.replaceChildren(); threaded = ''; } return; }
    const b = [Math.max(6, Math.min(box.width - 6, to[0])), Math.max(6, Math.min(box.height - 6, to[1]))];
    const d = `M${a.join(' ')}Q${(a[0] + b[0]) / 2} ${Math.min(a[1], b[1]) - 60} ${b.map(n => n.toFixed(1)).join(' ')}`, line = svg.firstChild ?? svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    if (d + h.id === threaded) return;
    threaded = d + h.id;
    line.setAttribute('d', d); line.setAttribute('class', onMosel(h) ? 'april' : 'other');
}

// On a phone the sheet opens at the selected household. The search is above it.
function open(on, top = state.listing) {
    if (on) panel(true);
    document.body.classList.toggle('open', on); $('grip').setAttribute('aria-expanded', on);
    if (on && !wide.matches) $('sheet').scrollTop = top ? 0 : $('household').offsetTop - 6;
}
function resize(shift = 0) {
    const box = $('map').getBoundingClientRect();
    map.resize(box.width, box.height, wide.matches ? 0 : 84, shift);
    place();
}
// On a wide screen the panel can be closed to leave the window to the map
function panel(on) {
    if (document.body.classList.contains('closed') !== on) return false;
    const middle = () => { const box = $('map').getBoundingClientRect(); return box.left + box.width / 2; }, before = middle();
    document.body.classList.toggle('closed', !on);
    resize(middle() - before);
    return true;
}

for (const name of ['near', 'mosel']) $(name).addEventListener('click', () => {
    state.filters[name] = !state.filters[name]; state.listing = filtering();
    render(); $('sheet').scrollTop = 0;
    $('legend').open = wide.matches && !filtering();
    if (filtering()) map.fit([...data.living.filter(fits), data.byId[HOME]]); else map.show({ always: true });
});
let typing;
$('search').addEventListener('input', e => {
    state.query = e.target.value.trim(); state.listing = !!state.query || filtering(); render();
    clearTimeout(typing);
    if (state.query) typing = setTimeout(() => { if (state.listing && state.query) map.fit(data.living.filter(fits)); }, 450);
});
$('find').addEventListener('submit', e => { e.preventDefault(); $('list').querySelector('button')?.click(); $('search').blur(); });
$('clear').addEventListener('click', () => { clear(); $('legend').open = wide.matches; render(); map.show(); });
$('browse').addEventListener('click', () => { state.listing = true; render(); $('list').querySelector('button')?.focus({ preventScroll: true }); });
$('sheet').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const { id, address, step, back, view } = button.dataset;
    if (address) openAddress(+address);
    else if (id) select(id, { focus: 'h2' });
    else if (step) { const at = state.order.indexOf(data.byId[state.id]), n = state.order.length; select(state.order[at < 0 ? step > 0 ? 0 : n - 1 : (at + +step + n) % n].id, { focus: `[data-step="${step}"]` }); }
    else if (back !== undefined) { state.listing = true; render(); $('list').querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }); }
    else if (view) { look(view); open(false); map.show({ always: true }); }
});
$('view').addEventListener('click', e => { const view = e.target.closest('button')?.dataset.view; if (view) look(view); });
$('closer').addEventListener('click', () => map.zoom(1.8));
$('farther').addEventListener('click', () => map.zoom(1 / 1.8));
$('county').addEventListener('click', () => map.county());
$('isaaks').addEventListener('click', () => { clear(); select(HOME, { always: true }); });
$('shut').addEventListener('click', () => { panel(false); $('reveal').focus({ preventScroll: true }); });
$('reveal').addEventListener('click', () => { panel(true); render(); $('shut').focus({ preventScroll: true }); });
$('later').addEventListener('change', e => map.later(e.target.checked));
$('more').addEventListener('click', () => $('about').showModal());
$('about').addEventListener('click', e => { if (e.target === $('about')) $('about').close(); });
$('origins').addEventListener('click', e => {
    const origin = e.target.closest('button')?.dataset.origin;
    if (origin) { state.origin = state.origin === origin ? null : origin; render(); if (state.origin) map.county(); }
});
$('origins').innerHTML = Object.entries(ORIGINS).map(([id, { label }]) => `<li><button type="button" data-origin="${id}" aria-pressed="false"><i style="background:${TINTS[id]}"></i>${label} <small>${data.living.filter(h => h.origin === id && !h.uncounted).length}</small></button></li>`).join('') + `<li><i style="background:${TINTS.isaak}"></i>The Isaaks</li>`;

const curtain = $('curtain');
curtain.addEventListener('pointerdown', e => { curtain.setPointerCapture(e.pointerId); e.preventDefault(); curtain.focus({ preventScroll: true }); });
curtain.addEventListener('pointermove', e => { if (curtain.hasPointerCapture(e.pointerId)) { const box = $('map').getBoundingClientRect(); drawCurtain(Math.max(.04, Math.min(.96, (e.clientX - box.left) / box.width))); } });
curtain.addEventListener('keydown', e => { const by = { ArrowLeft: -.04, ArrowRight: .04, Home: -1, End: 1 }[e.key]; if (by) { e.preventDefault(); drawCurtain(Math.max(.04, Math.min(.96, map.open + by))); } });

$('grip').addEventListener('click', () => open(!document.body.classList.contains('open')));
$('seek').addEventListener('click', () => { open(true, true); $('search').focus({ preventScroll: true }); });
let pull = null;
$('grip').addEventListener('pointerdown', e => { pull = e.clientY; $('grip').setPointerCapture(e.pointerId); });
$('grip').addEventListener('pointerup', e => { if (pull !== null && Math.abs(e.clientY - pull) > 24) { open(e.clientY < pull); e.preventDefault(); $('grip').addEventListener('click', stop => stop.stopImmediatePropagation(), { once: true, capture: true }); } pull = null; });

function start(first) {
    const { filters, id } = readHash(location.hash, data);
    clear();
    state.filters = filters; state.id = id ?? HOME; state.address = null;
    render();
    if (first) map.county({ fast: true });
    map.show({ always: true, slow: first ? 1.25 : 1, fast: first && calm.matches });
}
addEventListener('hashchange', () => start(false));
$('summary').textContent = `The Isaaks landed in 1878. Two years later, ${count(t.mosel, 'other household')} from their ship lived in the same county, most of them within eight miles. ${count(t.near, 'household')} nearby were documented or probable neighbors from Bessarabia.`;
for (const name of ['near', 'mosel']) $(name).querySelector('b').textContent = t[name];
$('legend').open = wide.matches;
new ResizeObserver(() => resize()).observe($('map'));
wide.addEventListener('change', render);
resize();
start(true);
document.body.classList.add('ready');
