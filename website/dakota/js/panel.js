// Writes the list of households and the details of the selected one.
import { GRADES, bornInRussia, isNeighbor, isTraced, onMosel } from './data.js';
import { house } from './maps.js';

const safe = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const prose = text => safe(text).replace(/\*([^*]+)\*/g, '<i>$1</i>');
const link = (url, text) => `<a href="${safe(url)}">${text}</a>`;
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const day = iso => { const [y, m, d] = iso.split('-'); return `${d ? +d + ' ' : ''}${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`; };
const patentUrl = id => `https://glorecords.blm.gov/s/advanced-search?searchTerm=%2Fsearchresults%3Fdocumentid%3D${id}`;

export function icon(h) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '-12 -12 24 24');
    svg.setAttribute('aria-hidden', 'true');
    house(svg, h, h.home?.kind !== 'land');
    return svg;
}

export function listHouseholds(root, groups, selected, data) {
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    root.replaceChildren(...groups.filter(([, list]) => list.length).map(([title, list, about]) => {
        const section = document.createElement('section');
        section.innerHTML = `<h3>${safe(title)} <span>${list.length}</span></h3>${about ? `<p>${safe(about)}</p>` : ''}<ul></ul>`;
        section.querySelector('ul').append(...list.map(h => {
            const li = document.createElement('li'), button = document.createElement('button');
            const villages = [...new Set((h.stays ?? []).filter(s => s.sure !== false).map(s => data.places[s.place].name))].join(', ');
            const where = h.shipmate ? '' : h.home.kind === 'village' ? 'Milltown village' : h.home.kind === 'unknown' ? 'not placed on the map' : '';
            button.type = 'button';
            button.dataset.id = h.id;
            if (h.id === selected) button.setAttribute('aria-current', 'true');
            button.innerHTML = `<span><b>${safe(h.name)}</b><small>${safe([villages, where].filter(Boolean).join(' · ') || (h.shipmate ? 'village not found' : h.people[0][3]))}</small></span>`;
            button.prepend(icon(h));
            li.append(button);
            return li;
        }));
        return section;
    }));
    if (focused) root.querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
}

function sources(refs, data) {
    if (!refs?.length) return '';
    return `<ul class="sources">${refs.map(([key, where, url]) => {
        const s = data.sources[key];
        const more = s.links.map(([label, href]) => ` · ${link(href, safe(label))}`).join('');
        return `<li>${link(url ?? s.url, safe(s.title))}${where ? `, ${safe(where)}` : ''}${more}</li>`;
    }).join('')}</ul>`;
}

const distance = miles => miles === 0 ? 'It touches Gottlieb Isaak’s.' : `It lies ${miles === .25 ? 'a quarter of a mile' : miles === .5 ? 'half a mile' : miles >= .95 && miles < 1.05 ? 'a mile' : `${miles.toFixed(1)} miles`} from Gottlieb Isaak’s.`;

function land(ids, data) {
    return `<ul class="land">${ids.map(id => {
        const p = data.patentById[id];
        return `<li><b>${safe(p.land)}</b><br>${safe(p.kind)} granted to ${safe(p.names.join(' and '))}, ${link(patentUrl(p.id), day(p.date))}</li>`;
    }).join('')}</ul>`;
}

function dakota(h, data) {
    if (h.shipmate) return `<p>${prose(h.after.text)}</p>${sources(h.after.refs, data)}`;
    const size = count(h.people.length, 'person', 'people');
    const place = {
        village: 'The census puts this household in the town of Milltown. It doesn’t say which house.',
        land: `The census doesn’t say where on the prairie they lived. The map puts them on land this family received later.${h.home.miles === undefined ? '' : ' ' + distance(h.home.miles)}`,
        unknown: 'The census doesn’t say where in the township they lived, and no later land is known to be theirs. They aren’t placed on the map.',
    }[h.home.kind];
    return `<h4>June 1880</h4>
        <p>${size} in ${h.dwellings.length === 1 ? 'dwelling' : 'dwellings'} ${h.dwellings.join(' and ')}. ${place}</p>
        <details><summary>Who was counted</summary><table><tbody>${h.people.map(([name, age, relation, born]) => `<tr><td>${safe(name)}</td><td>${safe(age.includes('/') ? `${age.split('/')[0]} mo.` : age)}</td><td>${safe(relation || '—')}</td><td>${safe(born)}</td></tr>`).join('')}</tbody></table></details>
        ${sources(h.census, data)}
        ${h.land ? `<h4>Land granted ${h.land.some(id => data.patentById[id].date < '1880-06') ? 'before and after 1880' : 'later'}</h4>${land(h.land, data)}` : ''}
        ${h.maybeLand ? `<h4>Possibly theirs</h4>${land(h.maybeLand, data)}` : ''}
        ${h.landNote ? `<p>${prose(h.landNote)}</p>` : ''}
        ${sources(h.landRefs, data)}`;
}

function bessarabia(h, data) {
    if (!h.stays) return `<p>${h.shipmate || bornInRussia(h) ? 'No village has been found yet.' : `This household has no known tie to Bessarabia. The census gives the head’s birthplace as ${safe(h.people[0][3])}.`}</p>`;
    return `<ol class="stays">${h.stays.map(s => {
        const place = data.places[s.place];
        return `<li${s.sure === false ? ' class="unsure"' : ''}><h4>${safe(place.name)}${s.sure === false ? ' <em>uncertain</em>' : ''}</h4><p class="years">${safe(s.years)}</p><p>${prose(s.text)}</p>${sources(s.refs, data)}</li>`;
    }).join('')}</ol>`;
}

function crossing(h, data) {
    if (!h.voyage) return '';
    const ship = data.voyages[h.voyage.id], text = h.shipmate ? `${h.people}.` : h.voyage.text;
    const title = !ship ? 'Ship not found' : `<i>${safe(ship.ship)}</i>, ${day(ship.arrived)}${h.voyage.sure === false ? ' <em>uncertain</em>' : ''}`;
    const which = onMosel(h) ? 'The Isaaks’ ship.' : ship && h.voyage.sure !== false ? 'A different sailing from Gottlieb Isaak’s.' : '';
    return `<section class="crossing ${onMosel(h) ? 'april' : ''}"><h3>The crossing</h3><p class="ship">${title}</p><p>${h.id === 'isaak-gottlieb' ? '' : which} ${prose(text)}</p>${sources(h.voyage.refs, data)}</section>`;
}

export function showHousehold(root, h, data, { position, total }) {
    const tags = [];
    if (h.isaak) tags.push(['isaak', 'The Isaaks']);
    else if (h.near) tags.push([h.near.grade, h.shipmate && isNeighbor({ ...h, shipmate: false }) ? `${GRADES[h.near.grade].label} in Bessarabia` : GRADES[h.near.grade].label]);
    if (onMosel(h)) tags.push(['april', 'April 1878 Mosel']);
    root.innerHTML = `
        <div class="steps"><button type="button" data-step="-1" aria-label="Previous household">‹</button><span>${position ? `${position} of ${total}` : ''}</span><button type="button" data-step="1" aria-label="Next household">›</button></div>
        <h2 tabindex="-1">${safe(h.name)}</h2>
        <p class="tags">${tags.map(([kind, text]) => `<span class="${kind}">${safe(text).replace('Mosel', '<i>Mosel</i>')}</span>`).join('')}</p>
        ${h.note ? `<p>${prose(h.note)}</p>` : ''}
        ${h.near ? `<section class="why"><h3>Did they live near the Isaaks?</h3><p>${prose(h.near.why)}</p>${sources(h.near.refs, data)}<p class="grade"><b>${GRADES[h.near.grade].label}.</b> ${GRADES[h.near.grade].about}</p></section>` : ''}
        <div class="ends">
            <section><h3>In Dakota</h3>${dakota(h, data)}</section>
            <section><h3>In Bessarabia</h3>${bessarabia(h, data)}</section>
        </div>
        ${crossing(h, data)}`;
}


