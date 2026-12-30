// Build the visitor guide from the selected survey. A place can have a history
// even when there is no building to attach it to in this particular edition.
import { bounds, Frame, gridAngle, inside } from './kit.js';
import { comparison } from './continuity.js';
import { sheetAt } from './atlas.js';
import { cemeteryView, couple, david, family, richards, rose, walter } from './cemetery-plan.js';
import { articleOn, fill, plain, readingLink, titlesById } from '../../history/links.js';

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
const p = text => fill(node('p'), text);
const note = text => node('p', text, 'note');
const warning = text => node('p', text, 'note caution');
const section = text => node('h3', text);
const townTitles = titlesById('eureka');
export const repo = 'https://github.com/KristianWindsor/isaakstory.org/blob/main/';
const normalize = str => str.toLowerCase().replace(/[^a-z0-9½]+/g, ' ').trim();
const titleCase = str => str[0].toUpperCase() + str.slice(1);
const count = n => n.toLocaleString('en-US');
export const covered = (survey, x, z) => survey.coverage.some(poly => inside(poly, x, z));

export function dimensions(part) {
  const frame = new Frame(gridAngle(part.poly), ...part.poly[0]);
  const [x0, z0, x1, z1] = bounds(frame.poly(part.poly));
  return [Math.round(x1 - x0), Math.round(z1 - z0)];
}

function plan(b, measured) {
  const table = node('dl');
  const row = (term, value) => table.append(node('dt', term), node('dd', value));
  const main = b._main || b.parts[0];
  const [w, d] = dimensions({ poly: main.traced || main.poly }); // as this survey draws it
  if (measured) {
    const shape = { flat: 'Flat', shed: 'Slopes one way', gable: 'Gabled', gambrel: 'Gambrel', hip: 'Hipped', arch: 'Arched' }[main.roof_shape];
    const cover = { metal: 'metal', composition: 'asphalt', shingle: 'shingles' }[main.roof];
    row('Main roof', 'About ' + w + ' × ' + d + ' ft');
    if (main.height) row('Eaves', Math.round(main.height) + ' ft up');
    if (main.top) row('Roof top', Math.round(main.top) + ' ft up');
    if (b.tower) row('Tower top', Math.round(b.tower.top) + ' ft up');
    row('Roof', [shape, cover].filter(Boolean).join(', ') || 'Not known');
    row('Walls', main.wall ? { frame: 'Wood frame', iron: 'Metal' }[main.wall] || titleCase(main.wall) : /\bstucco/i.test(b.facade) ? 'Stucco' : 'Not known');
    if (b.built) row('Built', b.built);
    return table;
  }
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
  constructor({ places, sources, controls, townData, select, go, walk, map, chooseYear, close, clearSelection, churchRide }) {
    Object.assign(this, { places, sources, controls, townData, select, go, walk, map, chooseYear, close, clearSelection, churchRide });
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
    this.measured = !!survey.records; // from the air, with a list of records in place of a fire map
    this.year = survey.year;
    this.list = this.places.map(place => {
      const building = survey.buildings.find(b => b.id === place.buildings?.[this.year]);
      const present = !!building || !!place.always?.includes(this.year);
      const water = place.id === 'water' && ['steel_watertower', 'watertower', 'reservoir'].map(type => survey.features.find(f => f.type === type)).find(Boolean);
      const [x, z] = water ? water.at : place.spots?.[this.year] || place.spot;
      const top = water?.tank ? water.tower + water.tank[1] : water ? water.height || 7 : 0;
      const radius = water ? (water.across || water.tank[0]) / 2 : 0;
      const spot = building?.spot || { x, z, y: this.controls.terrain.height(x, z), top };
      if (place.id === 'cemetery') spot.view = cemeteryView(this.year);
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

  /** The building of this survey that stands for one selected in `year`, across the gap between 1921 and 2026. */
  counterpart(old, year) {
    const matches = b => (b.match_1921 || []).map(m => m[0]);
    const [id] = this.year === 1921 && year === 2026 ? matches(old) : [];
    const b = this.survey.buildings.find(b => this.year === 2026 && year === 1921 ? matches(b).includes(old.id) : b.id === id);
    return b && this.forBuilding(b);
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

  /** `ids` are keys of sources.json, or whole records from a survey that brings its own. */
  sourcesFor(ids, sheet) {
    const details = node('details'), list = node('ul');
    details.append(node('summary', 'Sources'), list);
    const map = 'map-' + this.year;
    for (const id of new Set([map, ...ids])) {
      const s = id.title ? id : this.sources[id], li = node('li');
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
    let titles = new Map();
    const search = () => {
      const query = normalize(field.value), terms = query.split(' ').filter(Boolean);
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
          place.kind === kind && matches(plain([place.title, place.pin, pin, place.where, place.today, building?.address,
            building?.use, building?.name, titles.get(place.id), titles.get(this.year + '/' + building?.id), ...place.story].join(' '))));
        if (group.length) results.append(section(kind === 'family' ? 'Isaak family' : 'Around town'));
        for (const t of group) {
          const { place, building, present } = t;
          const when = Object.keys(place.buildings || {}).filter(y => y < 2026).join(', ');
          const site = this.measured && place.today ? titleCase(place.today) : place.where;
          const detail = present ? (building?.address || site) : 'See ' + (when || place.always.join(', '));
          const connection = place.certainty && place.certainty !== 'documented'
            ? titleCase(place.certainty) + ' family connection · ' : '';
          add(t, t.pin, connection + detail);
        }
      }
      if (terms.length) {
        const title = b => titles.get(this.year + '/' + b.id);
        const label = b => (this.measured || this.year === 1921) && comparison(b, this.year, this.townData.looks)?.label1921;
        const description = b => [b.name, b.use, b.address, b.kind, label(b) || ''].join(' ');
        const records = this.survey.buildings.filter(b =>
          !this.known.has(b) && matches([description(b), title(b)].join(' ')));
        // “Bank of Eureka” is also part of “First National Bank of Eureka”. Prefer the period name.
        const exact = b => normalize(b.name || b.use) === query;
        records.sort((a, b) => exact(b) - exact(a));
        if (records.length) results.append(section(this.year + ' survey · ' + records.length + ' matches'));
        for (const b of records) {
          const sheet = sheetAt(this.survey, b.spot.x, b.spot.z);
          const address = b.address || (sheet && !this.measured ? 'Sheet ' + sheet : this.info.label);
          const related = !matches(description(b)) && title(b);
          add(this.forBuilding(b), label(b) || b.name || b.use, related ? address + ' · ' + related : address);
        }
      }
      if (!results.children.length) results.append(note('No match. Try a surname, a number, “hotel” or “' + (this.measured ? 'church' : 'Pfeffer') + '”.'));
      $('content').scrollTop = 0;
    };
    field.oninput = search;
    field.onkeydown = e => { if (e.key === 'Enter') results.querySelector('button')?.click(); };
    search();
    field.focus({ preventScroll: true });
    // A slow or missing encyclopedia mustn't delay the ordinary place search.
    townTitles.then(index => {
      titles = index;
      if (field.isConnected && field.value) search();
    });
  }

  show(target) {
    const { place, building: b, spot, present, water } = target;
    const d = this.content, { year, measured } = this;
    const sheet = measured ? null : sheetAt(this.survey, spot.x, spot.z);
    const inside = covered(this.survey, spot.x, spot.z);
    const paired = b && comparison(b, year, this.townData.looks);
    const compareYear = paired && (year === 1921 ? 2026 : year === 2026 ? 1921 : null);
    this.open('place', place?.title || (compareYear && paired.label1921) || b.name || b.use);
    if (place?.certainty) d.append(node('p', titleCase(place.certainty) + ' family connection to this site', 'byline'));
    const now = place?.today && titleCase(place.today);
    if (place?.where) d.append(note(measured && now || place.where));
    const links = node('div', '', 'place-links');
    d.append(links);
    if (compareYear) links.append(button('Compare with ' + compareYear, () => this.chooseYear(compareYear), 'inline'));
    if (measured && place?.modernWalks && !document.body.classList.contains('map-only')) {
      for (const [name, stand] of Object.entries(place.modernWalks)) {
        links.append(button(name, () => this.walk(target, stand), 'inline'));
      }
    }
    const cemetery = place?.id === 'cemetery';
    if (cemetery && !measured) links.append(button('Visit in 2026', () => this.chooseYear(2026), 'inline'));
    if (measured && (cemetery || place?.id === 'zion') && !document.body.classList.contains('map-only')) {
      const drive = this.churchRide();
      if (drive) links.append(button(cemetery ? 'Drive from the church' : 'Drive to the cemetery', drive, 'inline'));
      if (cemetery) links.append(button('Walk to the Isaak stone', () => {
        const portrait = innerWidth < innerHeight;
        this.walk(target, [family[0] + (portrait ? 16 : 10), family[1], Math.PI / 2, portrait ? -.22 : -.34]);
      }, 'inline'));
    }
    articleOn('eureka', place?.id, year + '/' + b?.id).then(article => {
      if (!article) return;
      // A house may lead to a resident. A modern business may lead to an earlier occupant.
      const named = article.kind === 'person' || (!place && !b.name && b.use !== article.title);
      links.prepend(readingLink(article, named));
    });
    const views = this.photos.filter(v => (place && v.place === place.id) || (b && v.building === b.id));
    for (const view of views) {
      const compare = button(views.length > 1 ? 'Compare: ' + view.title : view.plan ? 'Compare plan' : 'Compare photo', () => this.album.open(view), 'inline');
      if (views.length === 1) compare.prepend($('photos').querySelector('svg').cloneNode(true));
      links.append(compare);
    }
    if (sheet === 1 && year === 1921 && !b?.read_through_1939_patch && !b?.revised_inset) {
      d.append(warning('Parts of this sheet show corrections dated June 1939.'));
    }
    if (!present) {
      d.append(warning(place.absent?.[year] || (measured ? 'Gone by ' + year + '.' : inside ? 'This place is shown in other years. This survey has a different record for the site.'
        : 'Outside the detailed survey. We don’t know what stood here in ' + year + '.')));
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
        if (match && !views.includes(match)) fig.append(button('Compare this view', () => this.album.open(match), 'inline'));
        d.append(fig);
      }
      for (const text of place.story.slice(1)) d.append(p(text));
      if (cemetery && measured && !document.body.classList.contains('map-only')) {
        const markers = node('div', '', 'place-links');
        const portrait = innerWidth < innerHeight;
        for (const [name, x, z, yaw, look] of [
          ['David’s marker', david[0] + 5, david[1], Math.PI / 2, -.81],
          ['Walter’s stone', walter[0] + 8, walter[1], Math.PI / 2, -.44],
          ['Solomon and Marie', couple[0] + (portrait ? 9 : 5), couple[1], Math.PI / 2, portrait ? -.55 : -.81],
          portrait ? ['The two Richards', richards[0] + 10, richards[1], Math.PI / 2, -.39]
            : ['The two Richards', rose[0] + 10, rose[1] + 3, 1.04, -.36],
        ]) markers.append(button(name, () => this.walk(target, [x, z, yaw, look]), 'inline'));
        d.append(section('Walk among the family stones'), markers);
      }
      if (now && !(measured && cemetery)) d.append(note(measured ? 'On the old maps · ' + place.where : 'Approximate location today · ' + place.today));
    }
    if (b) {
      d.append(section(measured ? 'Measured from the air' : b.added ? 'From a photograph' : 'Sanborn map' + (sheet ? ' · Sheet ' + sheet : '')));
      if (place || b.name || b.address) d.append(p([b.address, (place || b.name) && b.use].filter(Boolean).join(' · ')));
      d.append(plan(b, measured));
      const [old] = b.match_1921 || [];
      if (old && !place) {
        d.append(p(b.same_1921 ? 'The same building is on the 1921 map.'
          : old[0] !== b.id ? 'It loosely fits an outline on the 1921 map. It could be the same building, altered.'
          : old[1] < .7 ? 'Two outlines on the 1921 map together fit its front, so it may be the same building.'
          : 'It closely fits an outline on the 1921 map, so it may be the same building.'));
        if (!compareYear) d.append(button('See it in 1921', () => this.chooseYear(1921), 'inline'));
      }
      if (b.facade) d.append(note(b.facade));
      if (b.note) d.append(note(b.note));
      if (b.moved) {
        const [east, south] = b.moved, across = Math.abs(east) > Math.abs(south);
        d.append(note(`Shown about ${Math.round(Math.hypot(east, south))} feet ${across ? (east > 0 ? 'east' : 'west') : (south > 0 ? 'south' : 'north')} of where this survey draws it, to line up with the other surveys.`));
      }
      if (b.parts.some(part => part.traced)) d.append(note(measured
        ? 'The 3D model corrects the walls from street photographs. The map keeps the outline measured from the air.'
        : this.townData.looks[b.id]?.stands?.align1921 && year === 1921 ? 'The 3D model aligns the walls with the house on this lot today. The map and dimensions keep the survey’s own outline.'
        : 'Drawn in 3D with the outline of another survey, which is within about 4 feet of this one.'));
      if (b.parts.some(part => part.height_from)) {
        const dates = [...new Set(b.parts.filter(part => part.height_from).map(part => part.height_from[0]))].filter(y => y < 2000);
        if (dates.length) d.append(note('Some heights in this model come from matching outlines in ' + dates.join(' and ') + '.'));
      }
      if (b.parts.some(part => part.height_photo)) d.append(note('Some wall heights are estimated from a period photograph.'));
      if (b.notes?.length && !place) d.append(note(b.notes.join(' · ')));
    }
    if (water) d.append(note(water.note));
    d.append(section('Reconstructed details'));
    const look = this.townData.looks[b?.id];
    const jubilee = look?.jubilee?.years.includes(year);
    const stands = look?.stands?.years.includes(year);
    const fromPhoto = look?.marketFront?.[year] || look?.restaurant?.includes(year) || look?.onPosts?.includes(year) || look?.ridgeWithCupola?.includes(year);
    if (measured) {
      const visit = b?.records?.includes('visit') && 'Street photographs from August 28, 2026 guide this model. The positions of doors and windows are approximate. Unseen details, people and vehicles are imagined.';
      d.append(note(place?.modernModel || visit || 'Paint, doors, windows and signs are imagined unless a record describes them, and so are walls not listed here. The cars and people are imagined too.'));
      if (b) d.append(note('Measurements follow the edge of the roof, a foot or two past the walls.'));
    } else d.append(note(((jubilee || stands) && (look.jubilee || look).why) || place?.model || (fromPhoto && look.why) || 'The model estimates paint, roof pitch, most doors and windows, and heights absent from the survey. The trees, the traffic and most of the people are illustrative.'));
    const alike = b && !measured && !jubilee && !stands && !fromPhoto && !b.line?.special && Object.keys(b.line?.ids || {}).filter(y => y < 2000);
    if (alike?.length > 1) d.append(note('The maps of ' + alike.slice(0, -1).join(', ') + ' and ' + alike.at(-1) + ' seem to show one building here, so the model paints it alike in each.'));
    const kept = alike && [b.line?.roof && 'roof shape', b.parts.some(part => part.height_from?.[0] > 2000) && 'height', b.line?.paint && 'color'].filter(Boolean);
    if (kept?.length) d.append(note('The model takes its ' + (kept.length > 2 ? kept[0] + ', ' + kept[1] : kept[0]) + (kept.length > 1 ? ' and ' + kept.at(-1) : '') + ' from the house of 2026, which may be the same one.'));
    if (b && !measured) d.append(note('Measurements span the main section, including projections. Map numbers were assigned by the surveyor. The outlines alone cannot establish who lived here or when a building went up.'));
    if (measured) this.sourcesFor([...this.records(b || water), ...(place?.sources || [])]);
    else this.sourcesFor([...(b?.added || []), ...(place?.sources || []), ...(jubilee ? ['jubilee'] : []), ...(fromPhoto ? ['photo-notes'] : []), ...(jubilee || fromPhoto ? look.sources || [] : []), ...(stands ? ['dossier'] : []), 'maps', 'plats'], sheet);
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

  /** What a thing measured from the air rests on, besides the aerial photograph. */
  records(thing) {
    const { records } = this.survey, photo = this.sources['map-' + this.year];
    return ['lidar', ...(thing?.records || [])].filter((key, i, all) => all.indexOf(key) === i && records[key].repo !== photo.repo).map(key => records[key]);
  }

  overview() {
    const { info, survey, measured } = this;
    this.open('overview', info.headline);
    const more = node('div', '', 'place-links');
    articleOn('eureka', 'town').then(article => { if (article) more.append(readingLink(article, true)); });
    this.content.append(p(info.text), more, note(info.people), note(measured
      ? count(survey.buildings.length) + ' buildings and ' + count(survey.trees.length) + ' trees, measured from the air.'
      : survey.buildings.filter(b => !b.added).length + ' building records traced across ' + new Set(survey.sheets.map(s => s.sheet)).size +
        ' sheets. Survey limits and building groupings vary by year.'),
      section('In the reconstruction'), p(info.weather),
      note(measured ? 'The cars, the people and most of the fronts are imagined.' : 'The exact day, weather and activity are imagined.'),
      button('Explore places', () => this.find(), 'inline'));
    this.sourcesFor(measured ? [...this.records(), ...info.sources] : info.sources);
  }

  help() {
    this.open('help', 'Exploring Eureka', 'Visitor guide');
    this.content.append(p('Choose a building or search for an ancestor, trade or street. Try the Isaak store, then change the year to see how the shop grew.'),
      button('Visit the store', () => this.select(this.list[0], true), 'inline'),
      section('Photographs'),
      p('Choose Photos, or a photographer in the street, to look through the lens. For the restaurant and Solomon’s elevator, choose Plan to see the building from above. Drag across the picture to compare it with the town, or press and hold to see what’s behind it. Walk on from the tripod, or close the picture to go back.'),
      note('The camera positions are estimates from the maps and pictures. Some views switch to a different survey. With a photograph open, ← and → move the divider, holding Space shows the town, W or ↑ walks on and Escape goes back.'),
      section('Moving around'),
      p('Drag to move. Scroll or pinch to zoom. In 3D, right-drag or use two fingers to turn and tilt. Choose Walk to step into the street. Drag to look around and tap the ground to walk.'),
      note('Arrow keys or W A S D move. Q and E turn, R and F tilt, + and − zoom. Use / to search and Escape to close. The corner brackets return to the starting view.'),
      section('Where the survey stops'),
      p('In the older years, diagonal lines mark ground outside the detailed fire maps near town. A street can continue there. The maps cannot tell us which buildings stood along it.'),
      p('The map view joins the original sheets and insets facing north. Small gaps and offsets remain. Sheet 1 of 1921 includes June 1939 corrections pasted on in 1946.'),
      section('What the records tell us'),
      p('Sanborn surveyors recorded fire risks. Their maps give outlines, storeys, materials and some heights. A circle on a roof can mean slate or tin. County plats set the street grid. Main Street is 100 feet wide, Second Street 66.'),
      p('Dark labels mark places connected with the Isaaks. Open a place to see the family connection and what stood there in the selected year.'),
      p('The town of 2026 was measured from the air. A federal laser survey of April 2022 gives the outlines, heights and roof shapes of the buildings, the trees and the ground. An aerial photograph taken on July 14, 2025 gives the pavement, its painted lines and most of the colors. Satellite pictures and the city council’s minutes show what changed up to December 2026. Street views and photographs taken in August 2026 show individual shopfronts, houses and landmarks. Business names come from the city’s website and other records.'),
      note('To share a place or building, open its panel and copy the address from your browser. The link includes the survey year.'),
      p('The older years use modern, smoothed USGS elevation data, with later earthworks filled in and a few places fitted to the photographs. Their crop patterns, trees, weather, people and traffic are imagined. Most of their paint, windows and roof shapes are estimates. In 2026 the people, the cars and most walls, paint, doors, windows and signs are imagined.'));
    this.sourcesFor(['maps', 'plats', 'deeds', 'dossier']);
  }
}
