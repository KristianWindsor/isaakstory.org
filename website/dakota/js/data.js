// What the page knows about the settlement, without any drawing. scripts/check-dakota.mjs tests this file.

export const GRADES = {
    documented: { label: 'Documented neighbor', about: 'A record ties the two families directly, such as adjoining farms or a baptism.' },
    probable: { label: 'Probable neighbor', about: 'They lived in the same place in the same years, and a relationship or a short list of tenants supports the match. One link is still inferred.' },
    village: { label: 'Shared a village only', about: 'Both families were recorded in one village. Nothing shows that they lived near each other, so the filter leaves them out.' },
    none: { label: 'No shared village found', about: 'The Bessarabian villages are known, and no record puts Gottlieb’s or August’s family in any of them.' },
    unknown: { label: 'Not traced yet', about: 'The Bessarabian home hasn’t been established.' },
};
export const APRIL = 'mosel-1878-04';

export const isNeighbor = h => !h.shipmate && !h.isaak && ['documented', 'probable'].includes(h.near?.grade);
export const onMosel = h => h.voyage?.id === APRIL && h.voyage.sure !== false;
export const isTraced = h => !h.shipmate && !!h.stays?.some(s => s.sure !== false);
export const bornInRussia = h => !h.shipmate && h.people[0][3] === 'Russia' || isTraced(h);

export function matches(h, filters) {
    return (!filters.near || isNeighbor(h)) && (!filters.mosel || onMosel(h) && !h.isaak);
}

// Höhnke, Hoehnke and hohnke all find the same family
export const plain = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss').replace(/([aou])e/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();

export function finds(h, query, places) {
    const words = plain(query).split(' ').filter(Boolean);
    const people = h.shipmate ? [h.people] : h.people.map(p => p[0]);
    const text = ' ' + plain([h.name, ...(h.also ?? []), ...people, ...(h.stays ?? []).map(s => places[s.place].name)].join(' '));
    return words.every(word => text.includes(' ' + word));
}

// The Isaaks come first, then everyone by surname
const surname = h => plain(h.name.replace(/ (senior|junior)$/, '')).split(' ').at(-1);
const byName = (a, b) => !!b.isaak - !!a.isaak || surname(a).localeCompare(surname(b)) || a.name.localeCompare(b.name);

export function arrange({ places, voyages, sources, households, shipmates }, patents) {
    const all = [...households, ...shipmates.map(s => ({ ...s, shipmate: true }))].sort(byName);
    return {
        all, households, sources, patents,
        byId: Object.fromEntries(all.map(h => [h.id, h])),
        places: Object.fromEntries(places.map(p => [p.id, p])),
        voyages: Object.fromEntries(voyages.map(v => [v.id, v])),
        patentById: Object.fromEntries(patents.map(p => [p.id, p])),
    };
}

export function totals(households) {
    const count = test => households.filter(test).length;
    const traced = households.filter(isTraced);
    return {
        households: households.length,
        people: households.reduce((n, h) => n + h.people.length, 0),
        traced: traced.length,
        tracedPeople: traced.reduce((n, h) => n + h.people.length, 0),
        near: count(isNeighbor),
        documented: count(h => isNeighbor(h) && h.near.grade === 'documented'),
        mosel: count(h => onMosel(h) && !h.isaak),
        both: count(h => matches(h, { near: true, mosel: true })),
    };
}

// The address holds the filters and the household: #near+mosel/radke
export function readHash(hash, byId) {
    const parts = hash.replace(/^#/, '').replace(/%2B/gi, '+').split('/');
    const flags = parts[0].split('+');
    const filters = { near: flags.includes('near'), mosel: flags.includes('mosel') };
    const id = parts.at(-1);
    return { filters, id: Object.hasOwn(byId, id) ? id : null };
}
export function writeHash(filters, id) {
    const flags = ['near', 'mosel'].filter(f => filters[f]).join('+');
    return '#' + [flags, id].filter(Boolean).join('/');
}
