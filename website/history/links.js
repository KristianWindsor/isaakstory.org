// Links from the family tree, the 3D town and the border map to the encyclopedia. docs/history.md explains how to write them.
// The list holds only published articles, so a link appears together with its article. Until then, or if the list can't
// load, the words stay plain.
export const published = fetch('/history/index.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/;

/** Fill an element with text in which [words](address) are links. `place` also links the name of a place that has an
 *  article. `tab` opens the links in a new tab. */
export function fill(el, text, { place = false, tab = false } = {}) {
    const shown = el.textContent = plain(text);
    if (place || LINK.test(text)) published.then(articles => {
        if (el.textContent !== shown) return; // it has moved on to another text
        el.replaceChildren(...linked(place ? withPlace(text, articles) : text, articles).map(([words, href]) => href ? anchor(words, href, tab) : words));
    });
    return el;
}

/** A panel's main reading link. Name the subject when the heading describes something else. */
export function readingLink(article, named = false) {
    const { kind, title, url } = article;
    const person = kind === 'person';
    const short = person ? 'Read biography' : 'Read history';
    const full = person ? title + '’s biography' : 'History of ' + subject(article);
    const a = anchor(named ? full : short, url);
    a.className = 'read-article';
    if (!named) a.ariaLabel = short + ' of ' + subject(article);
    return a;
}

/** In a photograph caption, keep the article alongside the other text links. */
export function introduce(el, ids, { tab = false } = {}) {
    el.replaceChildren();
    articleOn('eureka', ...ids).then(article => {
        el.replaceChildren(...article ? [anchor(invitation(article), article.url, tab)] : []);
    });
}

/** The article about a person on the tree, a place on the map, or a place or building in the town. */
export async function articleOn(source, ...ids) {
    return about(source, ids, await published);
}

/** Index once for searches across a whole survey. */
export async function titlesById(source) {
    const titles = new Map();
    for (const article of Object.values(await published)) {
        for (const id of [article[source]].flat()) if (id) titles.set(id, article.title);
    }
    return titles;
}

/** The text without its links, for searching */
export const plain = text => text.replace(new RegExp(LINK, 'g'), '$1');

// The rest is exported for scripts/check-links.mjs

/** The article whose front matter names one of the records, as listed in index.json, with its url */
export function about(source, ids, articles) {
    const [slug, article] = Object.entries(articles).find(([, a]) => a[source] && [a[source]].flat().some(id => ids.includes(id))) ?? [];
    return slug && { ...article, url: '/history/' + slug };
}

/** Where a link leads. A person on the tree has an article sooner or later, which takes over. No article, no address. */
export function address(href, articles) {
    const [, slug] = href.match(/^\/history\/([^/#]+)/) ?? [], [, person] = href.match(/^\/family-tree\/#person\/(.+)$/) ?? [];
    if (slug) return slug in articles ? href : null;
    return person && about('tree', [person], articles)?.url || href;
}

/** The text as [words, address] pairs, with no address for plain words */
export function linked(text, articles) {
    return text.split(LINK).flatMap((words, i, all) => i % 3 === 2 || !words ? [] : [[words, i % 3 ? address(all[i + 1], articles) : null]]);
}

/** Marks up a place that has an article, by its full title: “Kulm, Bessarabia”, never plain “Kulm”. The longest title
 *  wins, so an article on Bessarabia wouldn't take over this link. */
export function withPlace(text, articles) {
    const [slug, article] = Object.entries(articles).filter(([, a]) => a.kind === 'place' && text.includes(a.title))
        .sort(([, a], [, b]) => b.title.length - a.title.length)[0] ?? [];
    return slug ? text.replace(article.title, words => `[${words}](/history/${slug})`) : text;
}

function subject({ title, summary }) {
    return (summary.startsWith('The ' + title) ? 'the ' : '') + title;
}

export function invitation(article) {
    return (article.kind === 'person' ? 'Read the biography of ' : 'Read the history of ') + subject(article);
}

function anchor(words, href, tab) {
    return Object.assign(document.createElement('a'), { textContent: words, href }, tab && { target: '_blank', rel: 'noopener' });
}
