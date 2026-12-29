// Test the 1880 map's filters, search, places and links against the published data.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {showHousehold} from '../website/dakota/js/panel.js';
import {arrange, findAddresses, finds, inside, isLate, isNeighbor, matches, middle, miles, onMosel, origin, plain, readHash, samePerson, today, totals, unpack, writeHash} from '../website/dakota/js/data.js';

const read = name => JSON.parse(readFileSync(`website/dakota/data/${name}.json`, 'utf8'));
const county = read('county'), book = read('addresses');
const data = arrange(read('settlement'), read('homes'), read('land'), county);
const chosen = filters => data.living.filter(h => matches(h, filters)).map(h => h.id).sort();

const near = ['31-55', '31-57', 'hass', 'henke', 'klaus', 'leischner-johann', 'leischner-martin', 'radke', 'schulz-simon', 'schulz-wilhelm'];
const mosel = ['30-136', '30-176', '30-189', '31-102', '31-118', '31-119', '31-120', '31-121', '31-122', '31-127', '31-128', '31-52', '31-53', '31-55', '31-57',
    'brost', 'hass', 'leischner-johann', 'leischner-martin', 'radke', 'schulz-wilhelm'];
assert.deepEqual(chosen({near: true}), near);
assert.deepEqual(chosen({mosel: true}), mosel);
assert.deepEqual(chosen({near: true, mosel: true}), near.filter(id => mosel.includes(id)));

// The other sailings, the villages alone and old neighbors who settled far off never count
assert.ok(!onMosel(data.byId['isaak-august']) && !onMosel(data.byId['schulz-simon']) && !onMosel(data.byId['isaak-johann']));
assert.ok(onMosel(data.byId['isaak-gottlieb']) && !matches(data.byId['isaak-gottlieb'], {mosel: true}));
for (const id of ['kroll', 'isaak-john', 'gross', 'tiede', 'weiss', '93-198']) assert.ok(!isNeighbor(data.byId[id]), id);
for (const id of near) assert.ok(data.byId[id].t === 99 && data.byId[id].r === 59 || data.byId[id].home.miles < 6.1, `${id} settled too far off`);
assert.ok(data.all.filter(h => h.shipmate).every(onMosel));
assert.ok(mosel.filter(id => data.byId[id].t === 99 && data.byId[id].r === 59 || data.byId[id].home.miles <= 8).length > mosel.length / 2, 'The page says most lived within eight miles');

const {milltown, placed, russia, ...counts} = totals(data);
assert.deepEqual(milltown, {households: 51, people: 290, traced: 17});
assert.deepEqual(counts, {households: 1094, colony: 56, near: 10, documented: 4, mosel: 21, both: 7});
assert.ok(placed > 700 && russia === 667);
for (const [place, id] of [['Russia', 'russia'], ['Württemberg', 'german'], ['Norway', 'nordic'], ['Ireland', 'british'], ['Ohio', 'american'], ['Dakota Territory', 'american'], ['at sea', null]]) assert.equal(origin(place), id);

// The Isaaks' farms carry their names, and later owners never do
const named = id => data.parcels.filter(p => p.kind === 'home' && p.h.id === id);
for (const id of ['isaak-gottlieb', 'isaak-august', 'isaak-johann', 'radke', '31-55']) assert.equal(named(id).length, 1, id);
for (const p of data.parcels) {
    assert.equal(['home', 'also', 'shared', 'colony'].includes(p.kind), p.claims.length > 0 && p.grant.kind !== 'allotment', p.id);
    assert.ok(!p.name.includes('?'), `${p.id} looks as if its name couldn’t be read`);
    assert.ok(p.kind !== 'home' || p.claims.some(c => c.h === p.h && !['shared', 'maybe', 'colony'].includes(c.grade)), `${p.id} is a farm on doubtful evidence`);
}

// Spellings, unlocated households and present-day addresses
const search = query => data.all.filter(h => finds(h, query)).map(h => h.id).sort();
for (const query of ['Höhnke', 'hoehnke', 'HOHNKE', 'henke']) assert.ok(search(query).includes('henke'), query);
for (const query of ['Wölfle', 'wolfle', 'woelfle']) assert.ok(search(query).includes('31-102'), query);
assert.ok(search('Slenker').includes('31-121') && search('Schlenker').includes('31-121'));
assert.ok(search('Alvina Tiede').includes('31-128') && search('David Isaak').includes('isaak-gottlieb'));
assert.ok(search('Sofiental').includes('schulz-simon') && search('torke').includes('torke'));
assert.ok(search('Christina Winter').includes('schulz-wilhelm'));
assert.ok(search('Karolina Gross').includes('schulz-simon'));
assert.ok(search('Nathanael Schulz').includes('29-11'));
assert.ok(search('Lidia Schultz').includes('30-118'));
assert.equal(data.byId['30-118'].voyage.id, 'mosel-1876-04');
assert.ok(!onMosel(data.byId['30-118']));
assert.equal(data.byId['schulz-simon'].land.find(([id]) => id.startsWith('99-59-32-'))[1], 'maybe');
assert.deepEqual(search('zzz'), []);
const addresses = book.points.map(([x, y, number, street, farm], id) => ({id, farm, at: [x / 1e5, y / 1e5], label: `${number} ${book.streets[street]}`})).map(a => ({...a, text: ' ' + plain(a.label)}));
const corners = county.corners.map(([x, y, a, b]) => ({at: [x / 1e5, y / 1e5], streets: [county.roads[a].name, county.roads[b].name]}));
assert.equal(findAddresses('41863 278th', addresses).length, 1);
assert.deepEqual(search('.*'), []);

// Adjoining land shares one name if it went to one person, but not to a father and son
for (const [a, b] of [['August Radke', 'August Ratke'], ['Johann Leischner', 'Johan Leischner'], ['John Klotz', 'Johann Klotz'], ['Karl Tiede', 'Carl Tiede']]) assert.ok(samePerson(a, b), `${a} is ${b}`);
for (const [a, b] of [['John Kuhlmann', 'Henry Kuhlman'], ['Gottlieb Isaak', 'Gottfried Isaak'], ['Martin Leischner', 'Maria Leischner']]) assert.ok(!samePerson(a, b), `${a} isn’t ${b}`);
assert.deepEqual(findAddresses('radke', addresses), []);
const land = {addresses, onLand: book.land, corners}, farm = data.grants[data.byId['isaak-gottlieb'].home.grant], now = today(farm, land);
assert.ok(inside(farm.shape.map(unpack), middle(farm)));
assert.deepEqual(now.here.map(a => a.label), ['41863 278th St, Parkston']);
assert.deepEqual([...now.corner.streets].sort(), ['278th St', '419th Ave']);
for (const a of addresses) assert.ok(!a.farm || book.land[a.farm].includes(a.id), `${a.label} belongs to land that doesn't list it`);
const davids = today(data.grants['99-59-33-nenw-1888'], land);
assert.ok(davids.here.length === 0 && davids.nearest.miles < 1);

// Biographies for the heading and individual census rows. Namesakes can share a household.
function panel(id) {
    const root = {};
    showHousehold(root, data.byId[readHash('#' + id, data).id], data, land, {});
    return root.innerHTML;
}
assert.match(panel('schulz-simon'), /href="\/history\/simon-schulz-1846">Simon Schulz</);
assert.match(panel('schulz-wilhelm'), /href="\/history\/wilhelm-schulz-1834">Wilhelm Schulz</);
assert.doesNotMatch(panel('schulz-wilhelm'), /simon-schulz-1846/);
assert.match(panel('isaak-gottlieb'), /href="\/history\/david-isaak-1860">Dauphet Isaack</);
assert.match(panel('93-198'), /august-isaak-1833.*august-isaak-1870/s);
assert.match(panel('isaak-john'), /johann-isaak-1852/);
assert.match(panel('isaak-johann'), /johann-isaak-1842/);
assert.equal(data.byId['isaak-john'].home.kind, 'unknown');
for (const grant of ['98-61-8-nene-1888', '98-61-9-nenw-1892']) {
    assert.deepEqual(data.parcel[grant].claims.map(c => c.h.id), ['isaak-john']);
}
assert.equal(data.parcel['98-61-13-nene-1888'].kind, 'shared');

// Both roads of a crossroads really run through it
const runsBy = (road, at) => road.lines.some(line => unpack(line).some((b, i, all) => {
    if (!i) return false;
    const a = all[i - 1], dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return miles(at, [a[0] + u * dx, a[1] + u * dy]) < .02;
}));
for (const [x, y, a, b] of county.corners) for (const n of [a, b]) assert.ok(runsBy(county.roads[n], [x / 1e5, y / 1e5]), `${county.roads[n].name} misses the corner at ${x}, ${y}`);

// Each family is placed on the grant that best shows where it lived in June 1880
const rank = g => g.kind === 'homestead' ? g.date >= '1880-06' && g.date < '1885-07' ? 1 : g.date < '1880-06' ? 2 : g.date < '1890' ? 3 : 5 : g.date < '1883' ? 2 : g.date < '1885' ? 4 : 5;
for (const h of data.living) {
    if (h.colony) { assert.ok(!h.home.grant && data.colonies[h.colony], `${h.id} has a farm of its own in a colony`); continue; }
    if (!h.home.grant || h.t === 99 && h.r === 59 || h.uncounted) continue;
    const grade = Object.fromEntries(h.land)[h.home.grant], home = data.grants[h.home.grant];
    assert.equal(data.parcel[home.id].late, isLate(home));
    for (const [id, other] of h.land) if (other === grade && !(data.grants[id].kind === 'timber' || data.parcel[id].kind === 'home' && id !== home.id)) assert.ok(rank(data.grants[id]) >= rank(home) || !['homestead', 'cash'].includes(data.grants[id].kind), `${h.id} has better land than ${home.id}`);
}
assert.ok(Math.abs(miles([-97.8, 43.35], [-97.8, 43.36]) - .69) < .01);

for (const filters of [{near: false, mosel: false}, {near: true, mosel: false}, {near: true, mosel: true}])
    assert.deepEqual(readHash(writeHash(filters, 'radke'), data), {filters, id: 'radke'});
assert.equal(readHash('#koth', data).id, '31-55');
assert.equal(readHash(`#${farm.id}`, data).id, farm.id);
assert.deepEqual(readHash('#nobody', data), {filters: {near: false, mosel: false}, id: null});
assert.equal(readHash('#%E0%A4%A', data).id, null);
console.log('Checked the 1880 map’s filters, search, places and links.');
