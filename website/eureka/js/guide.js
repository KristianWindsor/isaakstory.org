// Build the visitor guide from the selected survey. A place can have a history
// even when there is no building to attach it to in this particular edition.
import { bounds, Frame, gridAngle, inside } from './kit.js';
import { sheetAt } from './atlas.js';

export const $ = id => document.getElementById(id);
export function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
export function button(text, action, style) {
  const b = node('button', text, style);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}
export function link(text, href) {
  const a = node('a', text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}
const p = text => node('p', text);
const note = text => node('p', text, 'note');
const warning = text => node('p', text, 'note caution');
const section = text => node('h3', text);
export const repo = 'https://github.com/KristianWindsor/isaakstory.org/blob/main/';
const normalize = str => str.toLowerCase().replace(/[^a-z0-9½]+/g, ' ').trim();
const titleCase = str => str[0].toUpperCase() + str.slice(1);
export const covered = (survey, x, z) => survey.coverage.some(poly => inside(poly, x, z));

export function dimensions(part) {
  const frame = new Frame(gridAngle(part.poly), ...part.poly[0]);
  const [x0, z0, x1, z1] = bounds(frame.poly(part.poly));
  return [Math.round(x1 - x0), Math.round(z1 - z0)];
}

function plan(b) {
  const table = node('dl');
  const row = (term, value) => table.append(node('dt', term), node('dd', value));
  const main = b._main || b.parts[0];
  const [w, d] = dimensions(main);
  row('Main section', 'About ' + w + ' × ' + d + ' ft');
  if (main.storeys && !b.tower) row('Storeys', String(main.storeys).replace('.5', '½'));
  if (main.height && !b.note) row('Marked height', main.height + ' ft');
  if (b.tower && !b.note) row('Tower top', b.tower.top + ' ft');
  const wall = { iron: 'Iron or iron cladding', frame: 'Wood frame', tile: 'Tile' };
  const roof = { metal: 'Slate or tin', composition: 'Composition' };
  row('Walls', main.wall ? wall[main.wall] || titleCase(main.wall) : wall.frame);
  row('Roof', roof[main.roof] || 'Shingles');
  return table;
}

export class Guide {
  constructor({ places, sources, controls, townData, select, go, walk, map, chooseYear, close, clearSelection }) {
    Object.assign(this, { places, sources, controls, townData, select, go, walk, map, chooseYear, close, clearSelection });
    this.content = $('details');
    $('back').onclick = () => this.find();
    $('close').onclick = close;
    for (const id of ['find', 'help', 'overview']) {
      $(id).onclick = () => this.page === id ? close() : this[id]();
    }
    $('coverage').onclick = () => this.help();
    addEventListener('keydown', e => {
      if ($('album').open) return;
      if (e.key === 'Escape' && this.page) close();
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && e.target.tagName !== 'INPUT') {
        e.preventDefault();
        this.find();
      }
    });
  }

  update(survey, info) {
    this.survey = survey;
    this.info = info;
    this.year = survey.year;
    this.list = this.places.map(place => {
      const building = survey.buildings.find(b => b.id === place.buildings?.[this.year]);
      const present = !!building || !!place.always?.includes(this.year);
      const water = place.id === 'water' && survey.features.find(f => ['watertower', 'reservoir'].includes(f.type));
      const [x, z] = water ? water.at : place.spots?.[this.year] || place.spot;
      const top = water?.tank ? water.tower + water.tank[1] : water ? 7 : 0;
      const radius = water ? (water.across || water.tank[0]) / 2 : 0;
      const spot = building?.spot || { x, z, y: this.controls.terrain.height(x, z), top };
      return { place, building, present, spot, water, radius, pin: place.pins?.[this.year] || place.pin };
    });
    this.known = new Map(this.list.filter(t => t.building).map(t => [t.building, t]));
    $('label').textContent = info.label;
    $('headline').textContent = info.headline;
    const map = this.sources['map-' + this.year];
    $('map-note').href = map.url || repo + map.repo;
  }

  forBuilding(building) {
    return this.known.get(building) || { building, spot: building.spot, present: true };
  }

  open(page, title, label = this.info.label) {
    const panel = $('panel');
    if (!this.page) this.previous = document.activeElement;
    this.page = page;
    panel.hidden = !page;
    panel.dataset.page = page || '';
    for (const id of ['find', 'help', 'overview']) {
      $(id).setAttribute('aria-expanded', page === id);
    }
    this.content.replaceChildren();
    $('actions').replaceChildren();
    $('actions').hidden = true;
    $('back').hidden = page !== 'place';
    $('heading').textContent = title || '';
    $('kicker').textContent = label;
    $('hint').hidden = true;
    if (page !== 'place') this.clearSelection();
    if (page) {
      $('heading').focus({ preventScroll: true });
      $('content').scrollTop = 0;
    } else {
      const el = this.previous;
      (el?.isConnected && el !== document.body && !el.hidden ? el : $('view')).focus({ preventScroll: true });
    }
  }

  sourcesFor(ids, sheet) {
    const details = node('details'), list = node('ul');
    details.append(node('summary', 'Sources'), list);
    const map = 'map-' + this.year;
    for (const id of new Set([map, ...ids])) {
      const s = this.sources[id], li = node('li');
      const suffix = id === map && sheet ? ', sheet ' + sheet : '';
      const url = s.repo ? repo + s.repo : s.url + (suffix ? '?sp=' + sheet : '');
      li.append(link(s.title + suffix, url));
      if (s.note) li.append(' · ' + s.note);
      list.append(li);
    }
    this.content.append(details);
  }

  find() {
    this.open('find', 'Find a place');
    const field = node('input'), bar = node('div'), results = node('div');
    field.id = 'query';
    field.type = 'search';
    field.placeholder = 'Name, trade or street';
    field.setAttribute('aria-label', 'Search all places and this survey’s buildings');
    bar.id = 'searchbar';
    bar.append(field);
    this.content.append(bar, results);
    const search = () => {
      const terms = normalize(field.value).split(' ').filter(Boolean);
      const matches = text => {
        const normalized = normalize(text);
        return terms.every(word => normalized.includes(word));
      };
      results.replaceChildren();
      const add = (t, name, description) => {
        const row = button(name, () => this.select(t, true), 'row');
        row.append(node('small', description));
        results.append(row);
      };
      for (const kind of ['family', 'town']) {
        const group = this.list.filter(({ place, pin, building }) =>
          place.kind === kind && matches([place.title, place.pin, pin, place.where, place.today, building?.address,
            building?.use, ...place.story].join(' ')));
        if (group.length) results.append(section(kind === 'family' ? 'Isaak family' : 'Around town'));
        for (const t of group) {
          const { place, building, present } = t;
          const when = Object.keys(place.buildings || {}).join(', ');
          const detail = present ? (building?.address || place.where) : 'See ' + (when || place.always.join(', '));
          add(t, t.pin, (place.certainty ? titleCase(place.certainty) + ' · ' : '') + detail);
        }
      }
      if (terms.length) {
        const records = this.survey.buildings.filter(b =>
          !this.known.has(b) && matches([b.use, b.address, b.kind].join(' ')));
        if (records.length) results.append(section(this.year + ' survey · ' + records.length + ' matches'));
        for (const b of records) {
          const sheet = sheetAt(this.survey, b.spot.x, b.spot.z);
          add(this.forBuilding(b), b.use, b.address || (sheet ? 'Sheet ' + sheet : this.info.label));
        }
      }
      if (!results.children.length) results.append(note('No match. Try a surname, a number, “hotel” or “Pfeffer”.'));
      $('content').scrollTop = 0;
    };
    field.oninput = search;
    field.onkeydown = e => { if (e.key === 'Enter') results.querySelector('button')?.click(); };
    search();
    field.focus({ preventScroll: true });
  }

  show(target) {
    const { place, building: b, spot, present, water } = target;
    const d = this.content, year = this.year;
    const sheet = sheetAt(this.survey, spot.x, spot.z);
    const inside = covered(this.survey, spot.x, spot.z);
    this.open('place', place?.title || b.use);
    if (place?.certainty) d.append(node('p', titleCase(place.certainty) + ' family connection to this site', 'byline'));
    if (place?.where) d.append(note(place.where));
    const views = this.photos.filter(v => (place && v.place === place.id) || (b && v.building === b.id));
    for (const view of views) d.append(button(views.length > 1 ? 'Compare: ' + view.title : 'Compare with a photograph', () => this.album.open(view), 'inline'));
    if (sheet === 1 && year === 1921 && !b?.read_through_1939_patch && !b?.revised_inset) {
      d.append(warning('Parts of this sheet show corrections dated June 1939.'));
    }
    if (!present) {
      d.append(warning(inside ? 'This place is shown in other years. This survey has a different record for the site.'
        : 'Outside the detailed survey. We don’t know what stood here in ' + year + '.'));
      const years = Object.keys(place.buildings || {}).map(Number);
      const next = (years.length ? years : place.always).slice().sort((a, b) => Math.abs(a - year) - Math.abs(b - year))[0];
      d.append(button('Visit in ' + next, () => this.chooseYear(next), 'inline'));
    }
    if (b?.read_through_1939_patch || b?.revised_inset) {
      d.append(warning(b.revised_inset
        ? 'This inset carries a later revision. The 1921 outline and use are less certain.'
        : 'A 1939 correction covers this part of sheet 1. The earlier drawing shows faintly through the paper. Treat this reading as tentative.'));
    }
    if (place?.years?.[year]) d.append(p(place.years[year]));
    if (place) {
      d.append(p(place.story[0]));
      for (const photo of place.photos || []) {
        if (photo.years && !photo.years.includes(year)) continue;
        const fig = node('figure'), a = link('', photo.src), img = node('img');
        img.alt = photo.alt;
        img.loading = 'lazy';
        img.src = photo.src;
        a.append(img);
        fig.append(a, node('figcaption', photo.caption + ' · ' + photo.credit));
        const match = this.photos.find(v => v.src === photo.src);
        if (match && match !== view) fig.append(button('Compare this view', () => this.album.open(match), 'inline'));
        d.append(fig);
      }
      for (const text of place.story.slice(1)) d.append(p(text));
      if (place.today) d.append(note('Approximate location today · ' + place.today));
    }
    if (b) {
      d.append(section('Sanborn map' + (sheet ? ' · Sheet ' + sheet : '')));
      if (place || b.address) d.append(p([b.address, place && b.use].filter(Boolean).join(' · ')));
      d.append(plan(b));
      if (b.note) d.append(note(b.note));
      if (b.moved) {
        const [east, south] = b.moved, across = Math.abs(east) > Math.abs(south);
        d.append(note(`Shown about ${Math.round(Math.hypot(east, south))} feet ${across ? (east > 0 ? 'east' : 'west') : (south > 0 ? 'south' : 'north')} of where this survey draws it, to line up with the other surveys.`));
      }
      if (b.parts.some(part => part.height_from)) {
        const dates = [...new Set(b.parts.filter(part => part.height_from).map(part => part.height_from[0]))];
        d.append(note('Some heights in this model come from matching outlines in ' + dates.join(' and ') + '.'));
      }
      if (b.parts.some(part => part.height_photo)) d.append(note('Some wall heights are estimated from a period photograph.'));
      if (b.notes?.length && !place) d.append(note(b.notes.join(' · ')));
    }
    if (water) d.append(note(water.note));
    d.append(section('Reconstructed details'));
    const look = this.townData.looks[b?.id];
    const jubilee = look?.jubilee?.years.includes(year);
    const fromPhoto = look?.marketFront?.[year] || look?.onPosts?.includes(year);
    d.append(note((jubilee && look.jubilee.why) || place?.model || (fromPhoto && look.why) || 'The model estimates paint, roof pitch, most doors and windows, and heights absent from the survey. The trees, the traffic and most of the people are illustrative.'));
    if (b) d.append(note('Measurements span the main section, including projections. Map numbers were assigned by the surveyor. The outlines alone cannot establish who lived here or when a building went up.'));
    this.sourcesFor([...(place?.sources || []), ...(jubilee ? ['jubilee'] : []), ...(fromPhoto ? ['photo-notes'] : []), 'maps', 'plats'], sheet);
    const actions = $('actions');
    actions.hidden = false;
    actions.append(button(this.controls.map ? 'See in 3D' : 'See on map', () => this.map(!this.controls.map)),
      button('Walk here', () => this.walk(target), 'primary'));
    if (place) {
      const next = this.list.slice(this.list.indexOf(target) + 1).concat(this.list).find(t => t.present);
      const btn = button('Next →', () => this.select(next, true));
      btn.title = next.pin;
      actions.append(btn);
    } else actions.append(button('Focus', () => this.go(target)));
  }

  overview() {
    const info = this.info;
    this.open('overview', info.headline);
    this.content.append(p(info.text), note(info.people), note(this.survey.buildings.length + ' building records traced across ' +
      new Set(this.survey.sheets.map(s => s.sheet)).size + ' sheets. Survey limits and building groupings vary by year.'),
      section('In the reconstruction'), p(info.weather), note('The exact day, weather and activity are imagined.'),
      button('Explore places', () => this.find(), 'inline'));
    this.sourcesFor(info.sources);
  }

  help() {
    this.open('help', 'Exploring Eureka', 'Visitor guide');
    this.content.append(p('Choose a building or search for an ancestor, trade or street. Try the Isaak store, then change the year to see how the shop grew.'),
      button('Visit the store', () => this.select(this.list[0], true), 'inline'),
      section('Photographs'),
      p('Choose Photos, or a photographer in the street, to look through the lens. Drag across the picture to compare it with the town, or press and hold to see what’s behind it. Walk on from the tripod, or close the picture to go back.'),
      note('The camera positions are estimates from the maps and pictures. Some views switch to a different survey. With a photograph open, ← and → move the divider, holding Space shows the town, W or ↑ walks on and Escape goes back.'),
      section('Moving around'),
      p('Drag to move. Scroll or pinch to zoom. In 3D, right-drag or use two fingers to turn and tilt. Choose Walk to step into the street. Drag to look around and tap the ground to walk.'),
      note('Arrow keys or W A S D move. Q and E turn, R and F tilt, + and − zoom. Use / to search and Escape to close. The corner brackets return to the starting view.'),
      section('Where the survey stops'),
      p('Diagonal lines mark ground outside the detailed fire maps near town. A street can continue there. The maps cannot tell us which buildings stood along it.'),
      p('The map view joins the original sheets and insets facing north. Small gaps and offsets remain. Sheet 1 of 1921 includes June 1939 corrections pasted on in 1946.'),
      section('What the records tell us'),
      p('Sanborn surveyors recorded fire risks. Their maps give outlines, storeys, materials and some heights. A circle on a roof can mean slate or tin. County plats set the street grid. Main Street is 100 feet wide, Second Street 66.'),
      p('Dark labels mark family connections. Deeds can establish ownership. Identifying a home also takes census and family evidence. A question mark means the connection is uncertain.'),
      note('To share a named place, open its panel and copy the address from your browser. The link includes the survey year.'),
      p('The model uses modern, smoothed terrain from USGS elevation data via Terrain Tiles. Crop patterns, trees, weather, people and traffic are imagined. Most paint, windows and roof shapes are estimates.'));
    this.sourcesFor(['maps', 'plats', 'deeds', 'dossier']);
  }
}
