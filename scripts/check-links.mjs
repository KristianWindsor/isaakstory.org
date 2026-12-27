// Links from the family tree, the town and the map to the encyclopedia, with invented articles and a stand-in for the page.
import { strict as assert } from 'node:assert';

const articles = {
    'anna-muster-1850': { title: 'Anna Muster', summary: 'Anna Muster ran a store.', kind: 'person', tree: 'c1' },
    'bessarabia': { title: 'Bessarabia', summary: 'Bessarabia is a region.', kind: 'place' },
    'musterdorf': { title: 'Musterdorf, Bessarabia', summary: 'Musterdorf is a village.', kind: 'place', borders: 'musterdorf' },
    'muster-bank': { title: 'Muster Bank', summary: 'The Muster Bank stood on Main Street.', kind: 'business', eureka: ['1898/market-1', '1893/market-1'] },
    'muster-store': { title: 'Muster & Co.', summary: 'Muster & Co. was a store.', kind: 'business', eureka: ['store'] },
};
const element = () => ({ textContent: '', replaceChildren(...children) { this.children = children; this.textContent = children.map(c => c.textContent ?? c).join(''); } });
globalThis.document = { createElement: () => ({}) };
const load = (name, fetch) => {
    globalThis.fetch = fetch;
    return import(`../website/history/links.js?${name}`);
};
const settle = () => new Promise(resolve => setTimeout(resolve));

let arrive;
const { about, address, articleOn, fill, introduce, invitation, linked, plain, withPlace } = await load('online', () => new Promise(resolve => arrive = resolve));

// Finding the article about a record
assert.equal(about('tree', ['c1'], articles).url, '/history/anna-muster-1850');
assert.equal(about('eureka', [undefined, '1893/market-1'], articles).title, 'Muster Bank');
assert.equal(about('eureka', ['store', '1893/main-1'], articles).title, 'Muster & Co.');
for (const [source, ...ids] of [['tree', 'c11'], ['eureka', '1904/market-1'], ['eureka', undefined], ['borders', 'store'], ['tree']]) {
    assert.equal(about(source, ids, articles), undefined, `${source} ${ids}`);
}
assert.deepEqual(['anna-muster-1850', 'muster-bank', 'muster-store'].map(slug => invitation(articles[slug])),
    ['Read the article on Anna Muster', 'Read the history of the Muster Bank', 'Read the history of Muster & Co.']);

// Addresses: people get their article, unpublished articles get no link
for (const [href, expected] of [
    ['/history/muster-bank#building', '/history/muster-bank#building'], ['/history/muster', null], ['/history/muster#life', null],
    ['/family-tree/#person/c1', '/history/anna-muster-1850'], ['/family-tree/#person/c2', '/family-tree/#person/c2'],
    ['/family-tree/', '/family-tree/'], ['/eureka/#1893/store', '/eureka/#1893/store'], ['/history/', '/history/'],
]) assert.equal(address(href, articles), expected, href);

// Texts
const text = '[Anna](/family-tree/#person/c1) [sic] left [Otto](/history/otto) in [the store](/eureka/#1893/store).';
assert.equal(plain(text), 'Anna [sic] left Otto in the store.');
assert.deepEqual(linked(text, articles), [['Anna', '/history/anna-muster-1850'], [' [sic] left ', null], ['Otto', null], [' in ', null], ['the store', '/eureka/#1893/store'], ['.', null]]);
assert.deepEqual(linked('No links', articles), [['No links', null]]);
assert.equal(withPlace('1850 · Musterdorf, Bessarabia', articles), '1850 · [Musterdorf, Bessarabia](/history/musterdorf)');
assert.equal(withPlace('1850 · Otherdorf, Bessarabia', articles), '1850 · Otherdorf, [Bessarabia](/history/bessarabia)');
for (const other of ['Musterdorf, North Dakota', 'Anna Muster']) assert.equal(withPlace(other, articles), other);

// On the page the words come first and the links follow, unless the element shows another text by then
const [story, reused, born, invited, nobody] = [element(), element(), element(), element(), element()];
fill(story, text, { tab: true });
fill(reused, text);
fill(reused, 'The next photograph.');
fill(born, 'Musterdorf, Bessarabia', { place: true });
introduce(invited, 'tree', 'c1');
introduce(nobody, 'tree', 'c2');
await settle();
assert.deepEqual([story, reused, born, invited].map(el => el.textContent), [plain(text), 'The next photograph.', 'Musterdorf, Bessarabia', '']);
assert.ok(![story, reused, born].some(el => el.children), 'A link appeared before the list of articles');
arrive({ ok: true, json: async () => articles });
await settle();
assert.deepEqual(story.children.map(child => child.href ?? child), ['/history/anna-muster-1850', ' [sic] left ', 'Otto', ' in ', '/eureka/#1893/store', '.']);
assert.equal(story.textContent, plain(text));
assert.equal(reused.children, undefined, 'An older text’s links replaced the current text');
assert.deepEqual([born.children[0].href, born.children[0].target, story.children[0].target], ['/history/musterdorf', undefined, '_blank']);
assert.equal(invited.children[0].textContent, 'Read the article on Anna Muster');
assert.deepEqual([nobody.children, await articleOn('tree', 'c2')], [[], undefined]);

// Without the list, links within the interactive pages still work and the rest is plain text
for (const [name, fetch] of [['offline', async () => { throw new Error('offline'); }], ['missing', async () => ({ ok: false })]]) {
    const page = await load(name, fetch), el = element();
    page.fill(el, text);
    await settle();
    assert.deepEqual(el.children.map(child => child.href ?? child), ['/family-tree/#person/c1', ' [sic] left ', 'Otto', ' in ', '/eureka/#1893/store', '.'], name);
}
console.log('Checked links to the encyclopedia from the family tree, the town and the map.');
