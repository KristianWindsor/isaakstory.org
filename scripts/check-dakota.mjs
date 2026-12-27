// Test the 1880 map's filters, search and links against the published data.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {arrange, finds, isNeighbor, matches, onMosel, readHash, totals, writeHash} from '../website/dakota/js/data.js';

const read = name => JSON.parse(readFileSync(`website/dakota/data/${name}.json`, 'utf8'));
const data = arrange(read('settlement'), read('patents'));
const chosen = filters => data.households.filter(h => matches(h, filters)).map(h => h.id).sort();

const near = ['hass', 'henke', 'klaus', 'leischner-johann', 'leischner-martin', 'radke', 'schulz-simon', 'schulz-wilhelm'];
const mosel = ['brost', 'hass', 'leischner-johann', 'leischner-martin', 'radke', 'schulz-wilhelm'];
assert.deepEqual(chosen({near: true}), near);
assert.deepEqual(chosen({mosel: true}), mosel);
assert.deepEqual(chosen({near: true, mosel: true}), near.filter(id => mosel.includes(id)));
assert.equal(chosen({}).length, 51);

// The other sailings, the villages alone and the people elsewhere never count
assert.ok(!onMosel(data.byId['isaak-august']) && !onMosel(data.byId['schulz-simon']));
assert.ok(onMosel(data.byId['isaak-gottlieb']) && !matches(data.byId['isaak-gottlieb'], {mosel: true}));
assert.ok(!isNeighbor(data.byId.kroll) && !isNeighbor(data.byId['isaak-john']) && !isNeighbor(data.byId.koth));
assert.ok(data.all.filter(h => h.shipmate).every(onMosel));

const {households, people, traced, tracedPeople, ...counts} = totals(data.households);
assert.deepEqual([households, people, traced, tracedPeople], [51, 290, 17, 109]);
assert.deepEqual(counts, {near: 8, documented: 2, mosel: 6, both: 5});

// Spellings and unlocated households
const search = query => data.all.filter(h => finds(h, query, data.places)).map(h => h.id).sort();
for (const query of ['Höhnke', 'hoehnke', 'HOHNKE', 'henke']) assert.ok(search(query).includes('henke'), query);
assert.ok(search('weiss').includes('weiss') && search('Weiß').includes('weiss'));
assert.ok(search('Wölfle').includes('woelfle') && search('wolfle').includes('woelfle'));
assert.deepEqual(search('leischner'), ['leischner-johann', 'leischner-martin']);
assert.deepEqual(search('Bremaer'), ['bremaer']);
assert.ok(search('Alwine Tiede').includes('tiede') && search('David Isaak').includes('isaak-gottlieb'));
assert.ok(search('Isaak').length >= 3 && search('Sofiental').includes('schulz-simon'));
assert.deepEqual(search('zzz'), []);

for (const filters of [{near: false, mosel: false}, {near: true, mosel: false}, {near: true, mosel: true}])
    assert.deepEqual(readHash(writeHash(filters, 'radke'), data.byId), {filters, id: 'radke'});
assert.deepEqual(readHash('#nobody', data.byId), {filters: {near: false, mosel: false}, id: null});
assert.equal(readHash('#%E0%A4%A', data.byId).id, null);
console.log('Checked the 1880 map’s filters, search and links.');
