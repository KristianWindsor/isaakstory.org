// Names on the globe and the pins of the family's places. A name gives way when a more important one needs the room.
import { vector } from './geo.js';

const REACH = { 1: [3600, 1e9], 2: [900, 9500], 3: [380, 5200], 4: [130, 2300], 5: [50, 1000], 6: [0, 420], 7: [0, 155], 8: [0, 76] }; // widths of the view, by size

export class Labels {
    constructor(root, journey, names, onPlace) {
        this.root = root;
        this.journey = journey;
        this.controls = [];
        this.names = names.features.map(f => ({ ...f.properties, p: vector(f.geometry.coordinates), el: this.add('span', `name ${f.properties.kind} size${f.properties.size}`, f.properties.name) }));
        this.pins = journey.places.map(place => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'pin';
            el.innerHTML = '<i></i><b></b>';
            el.lastChild.textContent = place.name;
            el.title = place.name;
            el.addEventListener('click', () => onPlace(place.id));
            root.append(el);
            const visits = journey.stops.filter(s => s.place === place.id).length;
            return { place, p: vector(place.at), el, label: el.lastChild, visits };
        });
        this.stations = journey.routes.flatMap(route => (route.via ?? []).map(v => ({ route: route.id, p: vector(route.line[v.at]), name: v.name, el: this.add('span', 'station', v.name) })));
        this.faces = new Map(journey.people.map(p => {
            const el = this.add('span', 'marker', '');
            el.append(face(p));
            return [p.id, el];
        }));
        this.cities = [];
        this.sizes = new Map(); // measured once, because asking the browser for a size every frame is slow
    }

    add(tag, className, text) {
        const el = document.createElement(tag);
        el.className = className;
        el.textContent = text;
        el.ariaHidden = true;
        this.root.append(el);
        return el;
    }

    /** Towns of the border map, with the name each had in the year */
    towns(cities) {
        this.cities = cities.map(c => ({ ...c, p: vector([c.lon, c.lat]), el: this.add('span', 'station town', '') }));
    }

    update(view, { year, active, routes, clearance, homes = [], country, color, quiet, water }) {
        const { span } = view.now, { free } = view, taken = [...this.controls, ...clearance], { sizes } = this;
        const measure = el => { if (!sizes.has(el)) sizes.set(el, [el.offsetWidth, el.offsetHeight]); return sizes.get(el); };
        const write = (el, text) => { if (el.textContent !== text) { el.textContent = text; sizes.delete(el); } };
        const fits = (x, y, w, h, gap = 3) => x >= free.x + gap && x + w <= free.x + free.width - gap && y >= gap && y + h <= free.height - gap
            && !taken.some(b => x < b[2] + gap && x + w > b[0] - gap && y < b[3] + gap && y + h > b[1] - gap);
        const hide = el => { el.style.visibility = 'hidden'; };
        const put = (el, x, y) => { el.style.visibility = 'visible'; el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
        const inside = at => at && at.x > -40 && at.y > -20 && at.x < view.width + 40 && at.y < view.height + 20;

        // People stand above their pins in the year view
        for (const el of this.faces.values()) hide(el);
        const crowd = new Map();
        for (const { person, place } of homes) {
            const pin = this.pins.find(q => q.place.id === place), at = view.project(pin.p);
            if (!inside(at)) continue;
            const n = crowd.get(place) ?? 0, total = homes.filter(q => q.place === place).length, x = at.x + (n - (total - 1) / 2) * 30 - 17, y = at.y - 48;
            crowd.set(place, n + 1);
            put(this.faces.get(person), x, y);
            taken.push([x, y, x + 34, y + 34]);
        }

        // Show the main stops first. Nearby places get their own tap targets as the globe zooms in.
        const order = [...this.pins].sort((a, b) => (b.place.id === active) - (a.place.id === active) || crowd.has(b.place.id) - crowd.has(a.place.id) || b.visits - a.visits);
        const spots = [];
        for (const pin of order) {
            const at = view.project(pin.p), id = pin.place.id;
            const wanted = !quiet || id === active || routes.some(r => r.from === id || r.to === id);
            if (!wanted || !at || !fits(at.x - 5, at.y - 5, 10, 10) || spots.some(s => Math.hypot(s.at.x - at.x, s.at.y - at.y) < 36)) {
                hide(pin.el);
                continue;
            }
            spots.push({ pin, at });
            taken.push([at.x - 5, at.y - 5, at.x + 5, at.y + 5]);
        }
        for (const { pin, at } of spots) {
            const { el, label, place } = pin, on = place.id === active;
            if (el.classList.contains('active') !== on) { el.classList.toggle('active', on); sizes.delete(label); }
            if (on) el.style.setProperty('--color', color); else el.style.removeProperty('--color');
            put(el, at.x, at.y);
            label.hidden = false;
            const [w, h] = measure(label), g = on ? 13 : 9;
            const spot = [[g, -h / 2], [-g - w, -h / 2], [-w / 2, -g - h], [-w / 2, g]].find(([x, y]) => fits(at.x + x, at.y + y, w, h));
            label.hidden = !spot;
            if (!spot) continue;
            label.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)`;
            taken.push([at.x + spot[0], at.y + spot[1], at.x + spot[0] + w, at.y + spot[1] + h]);
        }

        const shown = new Set(routes.map(r => r.id)), seen = new Set(this.pins.filter(p => p.el.style.visibility === 'visible').map(p => p.place.name));
        for (const s of this.stations) {
            const at = shown.has(s.route) && span < 3400 && !seen.has(s.name) && view.project(s.p);
            if (!at || !inside(at)) { hide(s.el); continue; }
            const [w, h] = measure(s.el), x = at.x + 7, y = at.y - h / 2;
            if (!fits(x, y, w, h)) { hide(s.el); continue; }
            seen.add(s.name);
            put(s.el, at.x, at.y);
            taken.push([x - 10, y, x + w, y + h]);
        }
        for (const c of this.cities) {
            const name = c.names.findLast(([from]) => from <= year)?.[1], at = name && !seen.has(name) && span < [0, 2600, 1300, 700, 350][Math.min(4, c.rank)] && view.project(c.p);
            if (!at || !inside(at)) { hide(c.el); continue; }
            write(c.el, name);
            const [w, h] = measure(c.el), x = at.x + 7, y = at.y - h / 2;
            if (!fits(x - 6, y, w + 6, h, 6)) { hide(c.el); continue; }
            put(c.el, at.x, at.y);
            taken.push([x - 10, y, x + w, y + h]);
        }
        const shownNames = new Set();
        for (const n of this.names) {
            if ((n.region && !water.has(n.region)) || shownNames.has(n.name)) { hide(n.el); continue; }
            const [near, far] = REACH[n.size], text = n.kind === 'state' ? country(n.name, year) : n.name;
            const at = text && span >= near && span <= far && !(year < n.from) && !(year > n.to) && view.project(n.p);
            if (!at || !inside(at)) { hide(n.el); continue; }
            write(n.el, text);
            // Keep the channel visible just below its name.
            const [w, h] = measure(n.el), x = at.x - w / 2;
            const y = at.y - (n.kind === 'river' && span < 180 ? h + 2 : h / 2);
            if (!fits(x, y, w, h, 5)) { hide(n.el); continue; }
            if (n.kind === 'river' || n.kind === 'range') shownNames.add(n.name);
            put(n.el, x, y);
            taken.push([x, y, x + w, y + h]);
        }
    }
}

/** A portrait, or an initial for the two whose faces are not known */
export function face(person) {
    const el = document.createElement('span');
    el.className = 'face';
    el.style.setProperty('--color', person.color);
    if (person.face) el.append(Object.assign(new Image(), { src: `/globe/img/${person.face}.webp`, alt: '', width: 80, height: 80 }));
    else el.textContent = person.initials;
    return el;
}
