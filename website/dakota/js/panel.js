// Writes the list of households and the details of the selected one.
import { GRADES, byName, isLate, isNeighbor, isTraced, middle, miles, onMosel, today } from './data.js';
import { originTint } from './atlas.js';

const safe = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const prose = text => safe(text).replace(/\*([^*]+)\*/g, '<i>$1</i>');
const link = (url, text) => `<a href="${safe(url)}">${text}</a>`;
const biography = (name, article) => article ? link('/history/' + article, safe(name)) : safe(name);
export const count = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = iso => { if (!iso) return 'date unknown'; const [y, m, d] = iso.split('-'); return `${d ? +d + ' ' : ''}${months[m - 1]} ${y}`; };
const patentUrl = id => `https://glorecords.blm.gov/s/advanced-search?searchTerm=%2Fsearchresults%3Fdocumentid%3D${id}`;
const KINDS = { homestead: 'Homestead', cash: 'Cash purchase', timber: 'Timber culture claim', warrant: 'Military bounty warrant', scrip: 'Scrip', allotment: 'Allotment' };
const distance = miles => miles < .15 ? 'next to it' : miles < .375 ? 'a quarter of a mile' : miles < .625 ? 'half a mile' : miles < .95 ? 'three quarters of a mile' : miles < 1.05 ? 'a mile' : `${miles.toFixed(1)} miles`;
const area = h => `${h.township.now} Township`;

// Google's documented links, which need no key
const google = (kind, values) => `https://www.google.com/maps/${kind}/?${new URLSearchParams({ api: 1, ...values })}`;
const spot = ([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`;

export const inTown = h => h.colony ?? `${h.home.town} village`;
const where = h => h.shipmate ? 'Not identified in 1880' : h.home.town ? inTown(h) : `${area(h)}${h.home.grant ? '' : ', farm unknown'}`;
export function listHouseholds(root, groups, selected, { most = Infinity } = {}) {
    let left = most;
    root.replaceChildren(...groups.filter(([, list]) => list.length).map(([title, list, about]) => {
        const section = document.createElement('section'), shown = list.slice(0, Math.max(0, left));
        left -= shown.length;
        section.innerHTML = `<h3>${safe(title)} <span>${list.length.toLocaleString('en-US')}</span></h3>${about ? `<p>${safe(about)}</p>` : ''}<ul>${shown.map(item => item.street
            ? `<li><button type="button" data-address="${item.id}"><i class="pin"></i><span><b>${safe(item.label)}</b><small>See who had this land in 1880</small></span></button></li>`
            : `<li><button type="button" data-id="${item.id}"${item.id === selected ? ' aria-current="true"' : ''}><i style="background:${originTint(item)}"></i><span><b>${safe(item.name)}</b><small>${safe(where(item))}${item.shipmate ? '' : ` · born in ${safe(item.born)}`}</small></span>${onMosel(item) ? '<em class="april" title="On the April 1878 Mosel">⛵︎</em>' : ''}${isNeighbor(item) ? '<em class="near" title="Neighbor in both places"></em>' : ''}</button></li>`).join('')}</ul>${shown.length < list.length ? `<p>${count(list.length - shown.length, 'more')} not shown. Keep typing to narrow the list.</p>`.replace('mores', 'more') : ''}`;
        return section;
    }));
}

function sources(refs, data) {
    if (!refs?.length) return '';
    return `<ul class="sources">${refs.map(([key, at, url]) => {
        const s = data.sources[key];
        return `<li>${link(url ?? s.url, safe(s.title))}${at ? `, ${safe(at)}` : ''}${s.links.map(([label, href]) => ` · ${link(href, safe(label))}`).join('')}</li>`;
    }).join('')}</ul>`;
}

function grants(list, data) {
    return `<ul class="land">${list.map(([id, note]) => {
        const g = data.grants[id];
        return `<li><button type="button" data-id="${id}">${safe(g.land.replaceAll(/T(\d+)N R(\d+)W §(\d+)/g, 'Section $3, T. $1 N., R. $2 W.,'))}</button><br>${KINDS[g.kind]}, ${Math.round(g.acres)} acres, to ${safe(g.names.join(' and '))}, ${link(patentUrl(g.records[0]), day(g.date))}${note ? `<br><small>${note}</small>` : ''}</li>`;
    }).join('')}</ul>`;
}
const doubt = (id, grade, data) => ({
    colony: 'Members took out land in their own names, side by side.',
    next: 'The census counted this household in the next township, so the match is less certain.',
    maybe: 'Possibly theirs.',
    shared: `${count(new Set(data.parcel[id].claims.map(c => c.h.id)).size, 'household')} nearby had someone of this name, so it may be another’s.`,
})[grade] ?? '';

// The land today: its address, the nearest crossroads and the way to Google Maps
function now(parcel, land, chosen) {
    const at = middle(parcel.grant), t = today(parcel.grant, land), corner = t.corner;
    const list = t.here.slice(0, 6).map(a => `<li${a.id === chosen?.id ? ' class="chosen"' : ''}><b>${safe(a.label)}</b> ${link(google('search', { query: `${a.label}, SD` }), 'Google Maps')} · ${link(google('dir', { destination: spot(a.at) }), 'Directions')}</li>`).join('');
    return `<section class="now"><h3>The same land today</h3>
        ${t.here.length ? `<ul class="addresses">${list}</ul>${t.here.length > 6 ? `<p>and ${count(t.here.length - 6, 'more address', 'more addresses')}.</p>` : ''}` : `<p>The county lists no street address on it. The nearest is <b>${safe(t.nearest.label)}</b>, ${distance(t.nearest.miles)}${t.nearest.miles < .15 ? '' : ` ${t.nearest.way} of its middle`}.</p>`}
        <p>${corner.miles < .15 ? 'At' : `${distance(corner.miles).replace(/^./, c => c.toUpperCase())} ${{ north: 'south', south: 'north', east: 'west', west: 'east', northeast: 'southwest', southwest: 'northeast', northwest: 'southeast', southeast: 'northwest' }[corner.way]} of`} the corner of ${safe(corner.streets.join(' and '))}. ${link(`https://www.google.com/maps/@?${new URLSearchParams({ api: 1, map_action: 'map', center: spot(at), zoom: 16, basemap: 'satellite' })}`, 'See it in Google Maps')}</p>
        <p class="aside">This is private land. Please look from the road.</p></section>`;
}
const pictures = '<div class="pair"><button type="button" data-view="compare" aria-label="Compare 1880 with today on the map"><figure><canvas id="then"></canvas><figcaption>1880</figcaption></figure><figure><canvas id="now"></canvas><figcaption>Today</figcaption></figure></button></div>';

function census(h, data) {
    if (h.shipmate) return `<section><h3>In Dakota</h3><p>${prose(h.after.text)}</p>${sources(h.after.refs, data)}</section>`;
    const farms = h.land.length ? `<section><h3>Land in their name</h3>${grants(h.land.map(([id, grade]) => [id, doubt(id, grade, data)]), data)}${h.landNote ? `<p>${prose(h.landNote)}</p>` : ''}${sources(h.landRefs, data)}</section>` : '';
    if (h.uncounted) return farms;
    const others = h.others ? ` The dwelling also held ${safe(h.others.map(o => o.replace(/^(.*) (\d+)$/, '$1, $2')).join('; '))}.` : '';
    const full = h.census[0][0] === 'census' || h.after || h.people.length > 1;
    const lived = h.colony ? `This family lived in the ${h.colony}, one of three Hutterite colonies in the county. The census lists the whole colony as one dwelling. The map puts it on the adjoining land its members had bought.`
        : h.home.town ? `The census puts them in the village of ${h.home.town}. It doesn’t say which house.`
        : h.home.grant ? `The census names only the township. The map puts them on ${h.home.grant && data.grants[h.home.grant].kind === 'homestead' ? 'their homestead' : 'land they bought'}, which became theirs in ${data.grants[h.home.grant].date.slice(0, 4)}.${isLate(data.grants[h.home.grant]) && !h.isaak ? ' They may have moved there after June 1880.' : ''}${h.home.miles ? ` It lies ${distance(h.home.miles).replace('next to it', 'next')} from Gottlieb Isaak’s farm.`.replace('lies next from', 'lies next to') : ''}`
            : `The census names only the township, and no farm of theirs from that time is known.`;
    return `<section><h3>June 1880</h3>
        ${h.after ? `<p>${prose(h.after.text)}</p>` : ''}
        <p>${full ? `${count(h.people.length, 'person', 'people')} in ${h.dwellings.length === 1 ? 'dwelling' : 'dwellings'} ${h.dwellings.join(' and ')}` : `${safe(h.as ?? h.name)}, ${safe(h.age)}, headed dwelling ${h.dwellings[0]}`}, ${area(h)}.${others} ${lived}</p>
        ${full && h.people.length > 1 ? `<details><summary>Who was counted</summary><table><tbody>${h.people.map(([name, age, relation, born, article]) => `<tr><td>${biography(name, article)}</td><td>${safe(age.includes('/') ? `${age.split('/')[0]} mo.` : age)}</td><td>${safe(relation || '—')}</td><td>${safe(born)}</td></tr>`).join('')}</tbody></table></details>` : ''}
        ${sources(h.after ? [...h.after.refs, ...h.census.filter(c => !h.after.refs.some(r => r[0] === c[0]))] : h.census, data)}</section>
        ${farms}`;
}

function bessarabia(h, data) {
    if (!h.stays) return !h.near ? '' : `<section><h3>In Bessarabia</h3><p>No village has been found yet.</p></section>`;
    return `<section><h3>In Bessarabia</h3><ol class="stays">${h.stays.map(s => `<li${s.sure === false ? ' class="unsure"' : ''}><h4>${safe(data.places[s.place].name)}${s.sure === false ? ' <em>uncertain</em>' : ''}, ${safe(s.years.replace(/^About/, 'about'))}</h4><p>${prose(s.text)}</p>${sources(s.refs, data)}</li>`).join('')}</ol></section>`;
}

function crossing(h, data) {
    if (!h.voyage) return '';
    const ship = data.voyages[h.voyage.id], text = h.voyage.text ?? `${h.people}.`;
    const title = !ship ? 'Ship not found' : `<i>${safe(ship.ship)}</i>, ${day(ship.arrived)}${h.voyage.sure === false ? ' <em>uncertain</em>' : ''}`;
    const which = onMosel(h) ? h.isaak ? '' : 'The Isaaks’ ship. ' : ship && h.voyage.sure !== false ? 'A different sailing from Gottlieb Isaak’s. ' : '';
    return `<section class="crossing ${onMosel(h) ? 'april' : ''}"><h3>The crossing</h3><p><b>${title}</b></p><p>${which}${prose(text)}</p>${sources(h.voyage.refs, data)}</section>`;
}

export function showHousehold(root, h, data, land, { position, total, among, back, address }) {
    const tags = [], home = data.parcel[h.home.grant];
    if (h.isaak) tags.push(['isaak', 'The Isaaks']);
    else if (h.near) tags.push([h.near.grade, h.far || h.shipmate ? { documented: 'Documented neighbor in Bessarabia', probable: 'Probable neighbor in Bessarabia' }[h.near.grade] ?? GRADES[h.near.grade].label : GRADES[h.near.grade].label]);
    if (onMosel(h)) tags.push(['april', 'April 1878 <i>Mosel</i>']);
    root.innerHTML = `
        <div class="steps">${back ? `<button type="button" data-back>‹ ${safe(back)}</button>` : ''}<span></span>${total > 1 ? `<button type="button" data-step="-1" aria-label="Previous household">‹</button><small>${position ? `${position.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} ${safe(among)}` : ''}</small><button type="button" data-step="1" aria-label="Next household">›</button>` : ''}</div>
        <h2 tabindex="-1">${biography(h.name, h.article)}</h2>
        <p class="born">${h.shipmate ? safe(h.people) : `Born in ${safe(h.born)}${h.as && h.as !== h.name ? ` · “${safe(h.as)}” in the census` : ''}`}</p>
        ${tags.length ? `<p class="tags">${tags.map(([kind, text]) => `<span class="${kind}">${text}</span>`).join('')}</p>` : ''}
        ${h.note ? `<p>${prose(h.note)}</p>` : ''}${sources(h.noteRefs, data)}
        ${home ? pictures + now(home, land, address) : ''}
        ${h.near ? `<section class="why"><h3>Did they live near the Isaaks?</h3><p>${prose(h.near.why)}</p>${h.far && ['documented', 'probable'].includes(h.near.grade) ? `<p>In Dakota they settled farther off${h.home.miles ? `, ${distance(h.home.miles)} from Gottlieb` : ''}, so the filter leaves them out.</p>` : ''}${sources(h.near.refs, data)}<p class="aside"><b>${GRADES[h.near.grade].label}.</b> ${GRADES[h.near.grade].about}</p></section>` : ''}
        ${census(h, data)}
        ${bessarabia(h, data)}
        ${crossing(h, data)}`;
    return home;
}

// Land that went to a household besides the farm the map gives it for 1880
function also({ grant, h }, data) {
    const year = grant.date?.slice(0, 4), home = data.parcel[h.home.grant], who = grant.names.join(' and ');
    if (!home) return `${safe(who)} received this land${year ? ` in ${year}` : ''}. It doesn’t show where the household lived in 1880.`;
    const far = miles(middle(home.grant), middle(grant));
    return `This is a second piece of land. ${safe(who)} received it${year ? ` in ${year}` : ''}. The map places the household’s farm of 1880 on ${far < .8 ? 'the land beside it' : `other land, ${distance(far)} away`}.`;
}

export function showParcel(root, parcel, data, land, { back, address }) {
    const g = parcel.grant, claims = [...new Map(parcel.claims.map(c => [c.h.id, c.h])).values()].sort(byName);
    const said = {
        reserve: 'This was part of the Yankton Reservation in 1880. It was allotted to members of the Yankton tribe in the 1890s.',
        early: `${safe(g.names.join(' and '))} received this homestead in ${g.date.slice(0, 4)}. The law asked for five years on the land first, so they probably lived here around 1880, though the census search didn’t find them.`,
        later: 'Nobody counted in the 1880 census has been tied to this land.',
        shared: parcel.kind === 'shared' && `${safe(g.names.join(' and '))} received this land${g.date ? ` in ${g.date.slice(0, 4)}` : ''}. ${claims.length > 1
            ? `${count(claims.length, 'household')} counted nearby in 1880 had someone of this name, and the grant doesn’t say which one it was:`
            : `The closest match in the 1880 census is the household of ${safe(claims[0].name)}, but that isn’t certain.${claims[0].landNote ? ' ' + prose(claims[0].landNote) : ''}`}`,
        also: parcel.kind === 'also' && also(parcel, data),
        colony: `This was land of the ${claims[0]?.colony}, a Hutterite colony. The members took it out in their own names.`,
        home: '',
    }[parcel.kind];
    root.innerHTML = `
        <div class="steps">${back ? `<button type="button" data-back>‹ ${safe(back)}</button>` : ''}</div>
        <h2 tabindex="-1">${parcel.kind === 'later' || parcel.kind === 'reserve' ? 'Unnamed in 1880' : safe(parcel.name)}</h2>
        <p>${said}</p>
        ${claims.length ? `<ul class="people">${claims.map(h => `<li><button type="button" data-id="${h.id}"><i style="background:${originTint(h)}"></i>${safe(h.name)}, ${safe(where(h))}</button></li>`).join('')}</ul>` : ''}
        ${pictures}${now(parcel, land, address)}
        <section><h3>The land grant</h3>${grants([[parcel.id, '']], data).replace(/<button[^>]*>|<\/button>/g, '')}</section>`;
}
export { isTraced };
