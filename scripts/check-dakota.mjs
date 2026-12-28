// Test the 1880 map's filters, search, places and links against the published data.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {arrange, findAddresses, finds, inside, isNeighbor, matches, middle, miles, onMosel, origin, plain, readHash, today, totals, unpack, writeHash} from '../website/dakota/js/data.js';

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
assert.ok(mosel.every(id => !data.byId[id].home.miles || data.byId[id].home.miles <= 12.1), 'The page says twelve miles');

const {milltown, placed, russia, ...counts} = totals(data);
assert.deepEqual(milltown, {households: 51, people: 290, traced: 17});
assert.deepEqual(counts, {households: 1094, near: 10, documented: 4, mosel: 21, both: 7});
assert.ok(placed > 740 && russia === 667);
for (const [place, id] of [['Russia', 'russia'], ['Württemberg', 'german'], ['Norway', 'nordic'], ['Ireland', 'british'], ['Ohio', 'american'], ['Dakota Territory', 'american'], ['at sea', null]]) assert.equal(origin(place), id);

// The Isaaks' farms carry their names, and later owners never do
const named = id => data.parcels.filter(p => p.kind === 'home' && p.h.id === id);
for (const id of ['isaak-gottlieb', 'isaak-august', 'isaak-johann', 'radke', '31-55']) assert.equal(named(id).length, 1, id);
for (const p of data.parcels) {
    assert.equal(['home', 'also', 'shared'].includes(p.kind), p.claims.length > 0 && p.grant.kind !== 'allotment', p.id);
    assert.ok(p.kind !== 'home' || p.claims.some(c => c.h === p.h && c.grade !== 'shared'), `${p.id} is a farm on doubtful evidence`);
}

// Spellings, unlocated households and present-day addresses
const search = query => data.all.filter(h => finds(h, query)).map(h => h.id).sort();
for (const query of ['Höhnke', 'hoehnke', 'HOHNKE', 'henke']) assert.ok(search(query).includes('henke'), query);
for (const query of ['Wölfle', 'wolfle', 'woelfle']) assert.ok(search(query).includes('31-102'), query);
assert.ok(search('Slenker').includes('31-121') && search('Schlenker').includes('31-121'));
assert.ok(search('Alvina Tiede').includes('31-128') && search('David Isaak').includes('isaak-gottlieb'));
assert.ok(search('Sofiental').includes('schulz-simon') && search('torke').includes('torke'));
assert.deepEqual(search('zzz'), []);
const addresses = book.points.map(([x, y, number, street], id) => ({id, at: [x / 1e5, y / 1e5], label: `${number} ${book.streets[street]}`})).map(a => ({...a, text: ' ' + plain(a.label)}));
const roads = county.roads.map(road => ({...road, points: road.lines.map(unpack)}));
assert.equal(findAddresses('41863 278th', addresses).length, 1);
assert.deepEqual(findAddresses('radke', addresses), []);
const farm = data.grants[data.byId['isaak-gottlieb'].home.grant], shape = farm.shape.map(unpack), now = today(shape, middle(farm), addresses, roads);
assert.ok(inside(shape, middle(farm)) && now.here.length === 0 && now.nearest.miles < 1);
assert.deepEqual(now.corner.streets, ['278th St', '419th Ave']);
assert.ok(Math.abs(miles([-97.8, 43.35], [-97.8, 43.36]) - .69) < .01);

for (const filters of [{near: false, mosel: false}, {near: true, mosel: false}, {near: true, mosel: true}])
    assert.deepEqual(readHash(writeHash(filters, 'radke'), data), {filters, id: 'radke'});
assert.equal(readHash('#koth', data).id, '31-55');
assert.equal(readHash(`#${farm.id}`, data).id, farm.id);
assert.deepEqual(readHash('#nobody', data), {filters: {near: false, mosel: false}, id: null});
assert.equal(readHash('#%E0%A4%A', data).id, null);
console.log('Checked the 1880 map’s filters, search, places and links.');
