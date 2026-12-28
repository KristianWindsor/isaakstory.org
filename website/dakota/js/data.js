// What the page knows, without any drawing. scripts/check-dakota.mjs tests this file.

export const GRADES = {
    documented: { label: 'Documented neighbor', about: 'A record ties the two families directly, such as adjoining farms or a baptism.' },
    probable: { label: 'Probable neighbor', about: 'They lived in the same place in the same years, and a relationship or a short list of tenants supports the match. One link is still inferred.' },
    village: { label: 'Shared a village only', about: 'Both families were recorded in one village. Nothing shows that they lived near each other, so the filter leaves them out.' },
    none: { label: 'No shared village found', about: 'The Bessarabian villages are known, and no record puts Gottlieb’s or August’s family in any of them.' },
    unknown: { label: 'Not traced yet', about: 'The Bessarabian home hasn’t been established.' },
};
export const APRIL = 'mosel-1878-04';
export const HOME = 'isaak-gottlieb';

export const ORIGINS = {
    russia: { label: 'Russia', places: ['Russia'] },
    german: { label: 'Central Europe', places: ['Prussia', 'Württemberg', 'Wurtemburg', 'Bavaria', 'Bararia', 'Saxony', 'Hanover', 'Hesse-Kassel', 'Mecklenburg', 'Mechlinburg', 'Braunschweig', 'Germany', 'Schwarzburg', 'Oldenburg', 'Alsace', 'Austria', 'Bohemia', 'Hungary', 'Hungaria', 'Switzerland', 'Luxembourg', 'France', 'Poland'] },
    nordic: { label: 'Scandinavia', places: ['Norway', 'Sweden', 'Denmark'] },
    british: { label: 'British Isles, Canada', places: ['England', 'Scotland', 'Wales', 'Ireland', 'Canada', 'Nova Scotia', 'New Brunswick'] },
    american: { label: 'United States', places: [] },
};
const originOf = {};
for (const [id, { places }] of Object.entries(ORIGINS)) for (const place of places) originOf[place] = id;
export const origin = born => /^\[|^at sea|^$/.test(born) ? null : originOf[born] ?? 'american';

export const isNeighbor = h => !h.shipmate && !h.isaak && !h.far && ['documented', 'probable'].includes(h.near?.grade);
export const onMosel = h => h.voyage?.id === APRIL && h.voyage.sure !== false;
export const isTraced = h => !h.shipmate && !!h.stays?.some(s => s.sure !== false);
export const matches = (h, filters) => (!filters.near || isNeighbor(h)) && (!filters.mosel || onMosel(h) && !h.isaak);

// Höhnke, Hoehnke and hohnke all find the same family
export const plain = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss').replace(/([aou])e/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();
const words = query => plain(query).split(' ').filter(Boolean);
export const finds = (h, query) => { const asked = words(query); return !!asked.length && asked.every(word => h.text.includes(' ' + word)); };
export const surname = name => name.replace(/ (senior|junior|of Tarutino)$/, '').split(' ').at(-1);

// Patents spell one man's name in several ways, but a father and son shouldn't share a label
const given = name => plain(name).split(' ')[0].replace(/^(johan|johann|johannes|john)$/, 'john').replace(/^c/, 'k');
export function samePerson(a, b) {
    const [x, y] = [given(a), given(b)];
    return x === y || x.length > 3 && y.length > 3 && (x.startsWith(y) || y.startsWith(x) || x.length === y.length && [...x].filter((ch, i) => ch !== y[i]).length === 1);
}

// Rings are whole numbers in 1/100,000 of a degree: the first point, then the steps between points
export function unpack(flat) {
    const points = [];
    for (let i = 0, x = 0, y = 0; i < flat.length; i += 2) points.push([(x += flat[i]) / 1e5, (y += flat[i + 1]) / 1e5]);
    return points;
}
export const miles = ([ax, ay], [bx, by]) => Math.hypot((ax - bx) * 69.17 * Math.cos(ay * Math.PI / 180), (ay - by) * 69.05);
export const middle = grant => [grant.label[0] / 1e5, grant.label[1] / 1e5];
export const inside = (rings, [x, y]) => rings.reduce((odd, ring) => ring.reduce((o, [ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !o : o;
}, odd), false);

// Homesteaders had to live on a claim for five years before it became theirs
const provedUp = g => g.kind === 'homestead' && g.date >= '1880-06' && g.date < '1885-07';
// Land granted so late that the family may have come to it after 1880
export const isLate = g => g.kind === 'homestead' ? g.date >= '1885-07' : g.date >= '1883';

export function arrange({ places, voyages, sources, households, shipmates }, homes, land, county) {
    const grants = Object.fromEntries(land.map(g => [g.id, g]));
    const byRecord = {};
    for (const g of land) for (const record of g.records) byRecord[record] = g.id;
    const placeOf = Object.fromEntries(places.map(p => [p.id, p]));
    const townships = Object.fromEntries(county.townships.map(t => [`${t.t}-${t.r}`, t]));

    const milltown = households.map(h => ({
        ...h, t: 99, r: 59, born: h.people[0][3], near: h.near,
        home: { ...h.home, grant: byRecord[h.home.patent], town: h.home.kind === 'village' ? 'Milltown' : undefined },
        land: [...new Map([...(h.land ?? []).map(r => [byRecord[r], 'township']), ...(h.maybeLand ?? []).map(r => [byRecord[r], 'maybe'])].reverse()).entries()].reverse(),
    }));
    const around = homes.map(h => ({
        ...h, people: h.people ?? [[h.as ?? h.name, h.age, 'Head', h.born]], others: h.also, also: undefined, land: h.land ?? [], uncounted: !h.census, dwellings: h.census?.slice(3),
        census: h.census && [[h.census[0] === 93 ? 'census' : `ed${h.census[0]}`, `p. ${h.census[1]}, dwelling ${h.census[3]}`, `https://archive.org/details/10thcensus0112unit/page/n${h.census[2]}/mode/1up`]],
        home: h.colony ? { kind: 'colony', town: h.colony } : h.town ? { kind: 'village', town: h.town, grant: h.home } : h.home ? { kind: 'land', grant: h.home } : { kind: 'unknown' },
    }));
    // The passengers found elsewhere in the county bring what is known about their voyage and villages
    const lost = [];
    for (const s of shipmates) {
        if (!s.homes) lost.push({ ...s, shipmate: true, land: [], home: { kind: 'unknown' } });
        for (const id of s.homes ?? []) {
            const h = around.find(h => h.id === id);
            Object.assign(h, { also: s.also, near: s.near, stays: s.stays, after: s.after, party: s.id, far: !s.nearAgain, voyage: { ...s.voyage, text: `${s.people}.` } });
        }
    }
    const living = [...milltown, ...around], all = [...living, ...lost];
    const claims = {}, owner = {};
    for (const h of living) {
        h.origin = origin(h.born);
        h.township = townships[`${h.t}-${h.r}`];
        for (const [id, grade] of h.land) (claims[id] ??= []).push({ h, grade });
        if (h.home.grant) owner[h.home.grant] = h;
    }
    for (const h of all) {
        const names = [h.name, h.as, ...(h.also ?? []), ...(h.others ?? []), ...(h.shipmate ? [h.people] : h.people.map(p => p[0])), ...h.land.filter(([, grade]) => ['township', 'next'].includes(grade)).flatMap(([id]) => grants[id].names)];
        h.text = ' ' + plain([...names, ...(h.stays ?? []).map(s => placeOf[s.place].name), h.township?.now, h.home.town].filter(Boolean).join(' '));
    }
    const isaaks = middle(grants[milltown.find(h => h.id === HOME).home.grant]);
    for (const h of living) if (h.home.grant && !h.isaak) h.home.miles = miles(isaaks, middle(grants[h.home.grant]));

    // Whose name a piece of land carries on the 1880 map
    const parcels = land.map(grant => {
        const mine = claims[grant.id] ?? [], h = owner[grant.id];
        const kind = grant.kind === 'allotment' ? 'reserve' : h ? 'home' : mine.some(c => c.grade === 'colony') ? 'colony' : !mine.length ? provedUp(grant) ? 'early' : 'later' : mine.length > 1 || ['shared', 'maybe'].includes(mine[0].grade) ? 'shared' : 'also';
        const name = h ? h.name : grant.names[0] + (grant.names.length > 1 ? ' and others' : '');
        return { id: grant.id, grant, kind, h: h ?? mine[0]?.h, claims: mine, name: kind === 'shared' ? `${name} ?` : name, late: kind === 'home' && isLate(grant), weak: kind === 'home' && mine.find(c => c.h === h)?.grade === 'next' };
    });
    const byId = Object.fromEntries(all.map(h => [h.id, h]));
    for (const s of shipmates) if (s.homes) byId[s.id] = byId[s.homes[0]];
    return {
        all, living, sources, grants, parcels, townships, byId, places: placeOf,
        parcel: Object.fromEntries(parcels.map(p => [p.id, p])),
        voyages: Object.fromEntries(voyages.map(v => [v.id, v])),
        colonies: Object.fromEntries([...new Set(homes.map(h => h.colony).filter(Boolean))].map(name => {
            // A colony stood somewhere on the adjoining land its members had bought
            const spots = parcels.filter(p => p.kind === 'colony' && p.h.colony === name && !isLate(p.grant)).map(p => middle(p.grant));
            return [name, [0, 1].map(i => spots.reduce((sum, spot) => sum + spot[i], 0) / spots.length)];
        })),
    };
}

// The Isaaks come first, then everyone by surname
export const byName = (a, b) => !!b.isaak - !!a.isaak || surname(a.name).localeCompare(surname(b.name)) || a.name.localeCompare(b.name);

export function totals(data) {
    const counted = data.living.filter(h => !h.uncounted), count = (list, test) => list.filter(test).length, milltown = counted.filter(h => h.t === 99 && h.r === 59);
    return {
        households: counted.length,
        russia: count(counted, h => h.origin === 'russia'),
        placed: count(counted, h => h.home.grant),
        colony: count(counted, h => h.colony),
        near: count(data.living, isNeighbor),
        documented: count(data.living, h => isNeighbor(h) && h.near.grade === 'documented'),
        mosel: count(data.living, h => onMosel(h) && !h.isaak),
        both: count(data.living, h => matches(h, { near: true, mosel: true })),
        milltown: { households: milltown.length, people: milltown.reduce((n, h) => n + h.people.length, 0), traced: count(milltown, isTraced) },
    };
}

// Today: the street addresses of a piece of land, or the nearest one, and the nearest crossroads
const compass = ([ax, ay], [bx, by]) => ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast'][Math.round(Math.atan2(by - ay, (bx - ax) * Math.cos(ay * Math.PI / 180)) / (Math.PI / 4) + 8) % 8];
const closest = (at, list) => list.reduce((best, x) => { const far = miles(at, x.at); return far < best.miles ? { ...x, miles: far, way: compass(at, x.at) } : best; }, { miles: Infinity });
export function today(grant, { addresses, onLand, corners }) {
    const at = middle(grant), here = (onLand[grant.id] ?? []).map(id => addresses[id]);
    return { here, nearest: here.length ? null : closest(at, addresses), corner: closest(at, corners) };
}
export const findAddresses = (query, addresses) => /\d/.test(query) ? addresses.filter(a => words(query).every(word => a.text.includes(' ' + word))) : [];

// The address bar holds the filters and the household or land: #near+mosel/radke
export function readHash(hash, data) {
    const parts = hash.replace(/^#/, '').replace(/%2B/gi, '+').split('/');
    const flags = parts[0].split('+'), id = parts.at(-1);
    return { filters: { near: flags.includes('near'), mosel: flags.includes('mosel') }, id: Object.hasOwn(data.byId, id) ? data.byId[id].id : Object.hasOwn(data.parcel, id) ? id : null };
}
export function writeHash(filters, id) {
    const flags = ['near', 'mosel'].filter(f => filters[f]).join('+');
    return '#' + [flags, id].filter(Boolean).join('/');
}
