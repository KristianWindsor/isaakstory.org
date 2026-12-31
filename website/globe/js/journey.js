// What the data says: who was where in a year, which routes belong to whom, and how a date falls on a crossing.
import { curve, lengths, mix, clamp } from './geo.js';

export const CERTAINTY = {
    known: { word: 'Known', text: 'A record names the way, the ship or the line.' },
    plausible: { word: 'Plausible', text: 'One possible way, based on roads, railways or accounts from the period.' },
    unknown: { word: 'Unknown', text: 'The dots simply join two places or regions.' },
};
export const MODES = {
    walk: 'On foot', handcart: 'Handcart', rider: 'Horseback', column: 'Wagons and handcarts',
    wagon: 'Horse wagon', oxwagon: 'Covered ox wagon', caravan: 'Wagon train',
    rail: 'Steam train', steamer: 'Steamer and barge', ferry: 'Ferry', tender: 'Harbor tender', ship: 'Mosel',
    car: 'Automobile', bus: 'Bus', streamliner: 'Passenger train', ferryboat: 'Ferryboat', van: 'Van', carferry: 'Car ferry',
};

/** Distances at which the traveler changes vehicles, measured along the same curve as the drawn line. */
function stages({ mode, transfers = [] }, at, km) {
    const changes = [{ at: 0, mode }, ...transfers];
    return changes.map(({ at: i, mode }, n) => ({
        mode, start: km[at[i]], end: km[at[changes[n + 1]?.at ?? at.length - 1]],
    }));
}
export const FIRST = 1750, LAST = 2020;
export const yearOf = date => date == null ? null : Number(String(date).slice(0, 4));

export class Journey {
    constructor({ people, stays, figures, stops }, places, routes) {
        Object.assign(this, { people, figures, stops });
        this.person = new Map(people.map(p => [p.id, p]));
        this.places = places.features.map(f => ({ id: f.id, at: f.geometry.coordinates, ...f.properties }));
        this.place = new Map(this.places.map(p => [p.id, p]));
        this.routes = routes.features.map(f => {
            const line = f.geometry.coordinates, { points, at } = curve(line), km = lengths(points);
            return { id: f.id, line, points, at, km, stages: stages(f.properties, at, km), ...f.properties };
        });
        this.route = new Map(this.routes.map(r => [r.id, r]));
        this.stays = stays;
    }

    /** Everyone alive in a year, with the place where each one lived. The last stay to begin wins in a year of moving. */
    during(year) {
        return this.people.filter(p => p.years[0] <= year && year <= p.years[1]).map(person => ({
            person, stay: this.stays.filter(s => s.person === person.id && s.from <= year && year <= s.to).at(-1),
        }));
    }

    lifeOf(id) { return this.stays.filter(s => s.person === id); }

    /** People who lived at a place, in order of arrival, one row for each stay */
    livedAt(id) { return this.stays.filter(s => s.place === id).sort((a, b) => a.from - b.from); }

    routesOf(id) { return this.routes.filter(r => r.people.includes(id)); }

    /** Include a city's outlying terminals, such as the Lloyd pier across the Hudson. */
    routesAt(id) {
        const ends = [id, ...this.place.get(id)?.terminals ?? []];
        return this.routes.filter(r => ends.includes(r.from) || ends.includes(r.to));
    }

    /** Routes taken in a year. One without a first date counts from ten years before its last. */
    routesIn(year) {
        return this.routes.filter(r => (yearOf(r.start) ?? yearOf(r.end) - 10) <= year && year <= yearOf(r.end));
    }

    childOf(id) { return this.people.find(p => p.parent === id); }

    color(route) { return this.person.get(route.people[0]).color; }
}

const DAY = 864e5, when = date => Date.parse(date + 'T12:00:00Z');

/** The date on a voyage with recorded positions, by even speed from one to the next */
export function dateAt(route, d) {
    const fixes = route.fixes ?? [{ date: route.start, at: 0 }, { date: route.end, at: route.at.length - 1 }];
    const km = fixes.map(f => route.km[route.at[f.at]]), i = Math.max(0, km.findLastIndex((k, n) => k <= d && n < km.length - 1));
    const t = clamp((d - km[i]) / (km[i + 1] - km[i]));
    return new Date(Math.floor(mix(when(fixes[i].date), when(fixes[i + 1].date), t) / DAY) * DAY + DAY / 2);
}
export const daysBetween = (a, b) => Math.round((b - when(a)) / DAY);
export const dayName = date => date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

/** 1860–1862, about 1861, before 1796 */
export function dates({ start, end }) {
    const a = yearOf(start), b = yearOf(end);
    return !a ? 'Before ' + b : a === b ? String(a) : a + '–' + b;
}
