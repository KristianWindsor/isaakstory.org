import { APRIL, GRADES, arrange, bornInRussia, finds, isNeighbor, isTraced, matches, onMosel, readHash, totals, writeHash } from './data.js';
import { bessarabiaMap, dakotaMap, el } from './maps.js';
import { icon, listHouseholds, showHousehold } from './panel.js';

const $ = id => document.getElementById(id);
const load = name => fetch(`/dakota/data/${name}.json`).then(r => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); });
const [settlement, patents, base] = await Promise.all(['settlement', 'patents', 'base'].map(load)).catch(error => {
    $('status').textContent = 'The map didn’t load. Try reloading the page.';
    throw error;
});
const data = arrange(settlement, patents);
const state = { filters: { near: false, mosel: false }, id: 'isaak-gottlieb', query: '' };
const wide = matchMedia('(min-width: 1100px)');

const dakota = dakotaMap($('dakota'), base.dakota, data, { onSelect: id => select(id) });
const bessarabia = bessarabiaMap($('bessarabia'), base.bessarabia, data, {
    onPlace(place) { $('search').value = state.query = place.name; render(); },
});

const filtering = () => state.filters.near || state.filters.mosel;
const shown = h => !filtering() || matches(h, state.filters) || h.isaak && (!state.filters.mosel || onMosel(h));
const found = h => !state.query || finds(h, state.query, data.places);

function groups() {
    const list = data.all.filter(found), here = list.filter(h => !h.shipmate), shipmates = list.filter(h => h.shipmate);
    if (!filtering()) return [
        ['From Bessarabia', here.filter(isTraced)],
        ['Born in Russia, village not found', here.filter(h => bornInRussia(h) && !isTraced(h))],
        ['Other households', here.filter(h => !bornInRussia(h))],
        ['Isaak shipmates not found here', shipmates, 'They landed with Gottlieb Isaak on 13 April 1878. Most aren’t in the 1880 census of this township.'],
    ];
    const hits = here.filter(h => matches(h, state.filters)), rest = here.filter(h => !h.isaak && !matches(h, state.filters));
    const result = state.filters.near
        ? [['Documented neighbors', hits.filter(h => h.near.grade === 'documented')], ['Probable neighbors', hits.filter(h => h.near.grade === 'probable')]]
        : [['Living in the township in 1880', hits]];
    if (state.filters.near && !state.filters.mosel) result.push(
        ['Not counted: shared a village only', rest.filter(h => h.near?.grade === 'village')],
        ['Not counted: not traced yet', rest.filter(h => h.near?.grade === 'unknown')]);
    if (state.filters.mosel && !state.filters.near) result.push(['Not found in the township', shipmates, 'The rest of the April party, as the passenger list groups them.']);
    return result;
}

function describe(lists) {
    const n = data.households.filter(h => found(h) && matches(h, state.filters)).length;
    const homes = `${n} ${n === 1 ? 'household' : 'households'}`;
    if (!lists.some(([, list]) => list.length)) return state.query ? `Nobody matches “${state.query}”${filtering() ? ' with these filters' : ''}.` : 'Nobody matches.';
    if (state.filters.near && state.filters.mosel) return `${homes} lived near the Isaaks in both places and sailed with them.`;
    if (state.filters.near) return `${homes} lived near the Isaaks in both places.`;
    if (state.filters.mosel) return `${homes} in the township had sailed with the Isaaks.`;
    return state.query ? `${lists.reduce((sum, [, list]) => sum + list.length, 0)} found.` : `All ${homes} in the township.`;
}

function render() {
    const h = data.byId[state.id], lists = groups(), order = lists.flatMap(([, list]) => list);
    for (const name of ['near', 'mosel']) $(name).setAttribute('aria-pressed', state.filters[name]);
    $('status').textContent = describe(lists);
    $('clear').hidden = !filtering() && !state.query;
    listHouseholds($('list'), lists, state.id, data);
    const position = order.indexOf(h) + 1;
    showHousehold($('household'), h, data, { position, total: order.length });
    $('caption').querySelector('b').textContent = h.name;
    $('caption').querySelector('span').textContent = h.shipmate ? 'Not found in the township' : h.home.kind === 'unknown' ? 'Not placed on the map' : h.home.kind === 'village' ? 'Milltown village' : 'Placed on land granted later';
    document.body.classList.toggle('narrowed', filtering() || !!state.query);
    dakota.update(state.id, x => shown(x) && (!state.query || found(x)));
    bessarabia.update(h, shown, filtering());
    thread();
    state.order = order;
    const hash = state.id === 'isaak-gottlieb' && !filtering() ? '' : writeHash(state.filters, state.id);
    if (hash !== location.hash) history.replaceState(null, '', hash || location.pathname);
}

// Scrolls the list alone, so the page stays where it is on a phone
function showInList() {
    const list = $('list'), item = list.querySelector('[aria-current]');
    if (!item) return;
    const box = list.getBoundingClientRect(), row = item.getBoundingClientRect(), heading = 40;
    if (row.top < box.top + heading) list.scrollTop -= box.top + heading - row.top;
    else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
}

function select(id, { scroll = false, focus = false } = {}) {
    state.id = id;
    render();
    dakota.show(id);
    $('household').scrollTop = 0;
    showInList();
    if (scroll && !wide.matches) $('plates').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (focus) $('household').querySelector(`[data-step="${focus}"]`).focus();
}

// The line between a family's last village and its place in Dakota
function thread() {
    const svg = $('thread'), box = svg.getBoundingClientRect(), h = data.byId[state.id];
    const place = (map, point) => { const b = $(map).getBoundingClientRect(); return point && [Math.max(8, Math.min(b.width - 8, point[0])) + b.left - box.left, Math.max(8, Math.min(b.height - 8, point[1])) + b.top - box.top]; };
    const from = place('bessarabia', bessarabia.point(h)), to = place('dakota', dakota.point(h.id));
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    if (!from || !to) return;
    const kind = onMosel(h) ? 'april' : h.voyage?.id && h.voyage.sure !== false ? 'other-ship' : 'no-ship';
    const beside = Math.abs(from[0] - to[0]) > Math.abs(from[1] - to[1]);
    const bend = beside ? `C${(from[0] + to[0]) / 2} ${from[1]} ${(from[0] + to[0]) / 2} ${to[1]}` : `C${from[0]} ${(from[1] + to[1]) / 2} ${to[0]} ${(from[1] + to[1]) / 2}`;
    el('path', { class: `under`, d: `M${from.join(' ')}${bend} ${to.join(' ')}` }, svg);
    el('path', { class: kind, d: `M${from.join(' ')}${bend} ${to.join(' ')}` }, svg);
}

function key() {
    const sample = (h, text) => { const li = document.createElement('li'); const span = document.createElement('span'); span.innerHTML = text; li.append(icon({ people: [['', '', '', 'Russia']], home: { kind: 'village' }, ...h }), span); return li; };
    const stays = [{}];
    $('key').append(
        sample({ isaak: true, stays }, 'The Isaaks'),
        sample({ near: { grade: 'documented' }, stays }, GRADES.documented.label),
        sample({ near: { grade: 'probable' }, stays }, GRADES.probable.label),
        sample({ near: { grade: 'none' }, stays }, 'From Bessarabia, not a known neighbor'),
        sample({ people: [['', '', '', 'Ohio']] }, 'Any other household'),
        sample({ people: [['', '', '', 'Ohio']], voyage: { id: APRIL } }, 'On the April 1878 <i>Mosel</i>'),
        sample({ people: [['', '', '', 'Ohio']], voyage: { id: 'other' } }, 'On a different sailing'),
        sample({ people: [['', '', '', 'Ohio']], home: { kind: 'land' } }, 'Placed on land granted later'),
    );
}

function introduce() {
    const t = totals(data.households), words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], say = n => words[n] ?? n;
    $('summary').textContent = `In June 1880, ${t.traced} of the township’s ${t.households} households were families traced to villages in Bessarabia. Besides the Isaaks, ${say(t.near)} had lived near them there, ${say(t.mosel)} had crossed on the same ship, and ${say(t.both)} had done both.`;
    for (const name of ['near', 'mosel']) $(name).querySelector('b').textContent = t[name];
}

for (const name of ['near', 'mosel']) $(name).addEventListener('click', () => { state.filters[name] = !state.filters[name]; render(); });
$('search').addEventListener('input', e => { state.query = e.target.value.trim(); render(); });
$('find').addEventListener('submit', e => { e.preventDefault(); if (state.order.length) select(state.order[0].id, { scroll: true }); });
$('clear').addEventListener('click', () => { state.filters = { near: false, mosel: false }; $('search').value = state.query = ''; render(); $('search').focus({ preventScroll: true }); });
$('list').addEventListener('click', e => { const button = e.target.closest('button'); if (button) select(button.dataset.id, { scroll: true }); });
$('household').addEventListener('click', e => {
    const step = +e.target.closest('[data-step]')?.dataset.step;
    if (!step || !state.order.length) return;
    const at = state.order.findIndex(h => h.id === state.id);
    const next = at < 0 ? (step > 0 ? 0 : state.order.length - 1) : (at + step + state.order.length) % state.order.length;
    select(state.order[next].id, { focus: step });
});
$('closer').addEventListener('click', () => dakota.zoom(1.5));
$('farther').addEventListener('click', () => dakota.zoom(1 / 1.5));
$('whole').addEventListener('click', () => dakota.whole());
$('isaaks').addEventListener('click', () => select('isaak-gottlieb'));
$('more').addEventListener('click', () => { $('household').scrollIntoView(); $('household').querySelector('h2').focus({ preventScroll: true }); });
$('grants').addEventListener('change', e => document.body.classList.toggle('no-grants', !e.target.checked));

function open() {
    const { filters, id } = readHash(location.hash, data.byId);
    state.filters = filters;
    state.id = id ?? 'isaak-gottlieb';
    render();
    showInList();
    dakota.show(state.id, true);
}
addEventListener('hashchange', open);
key();
introduce();
dakota.resize();
dakota.onMove(thread);
open();
new ResizeObserver(() => { dakota.resize(); dakota.show(state.id, true); }).observe($('dakota'));
new ResizeObserver(thread).observe($('plates'));
document.body.classList.add('ready');
