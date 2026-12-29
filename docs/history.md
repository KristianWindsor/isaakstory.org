# Writing for the encyclopedia

Each Markdown file in [website/history](../website/history/) is an article. `website/history/david-isaak-1860.md` appears at `/history/david-isaak-1860`, in the index and its search, and wherever [the rest of the site](#links-from-the-rest-of-the-site) links to it. There is no list to update. Merging a file into `main` publishes it, so keep drafts and notes outside `website/`.

## Choosing a subject

What would a reader look up here without having read the novel? Even a small village or a single family can merit an article if the sources support a distinct history. Give it a title that fits the evidence. If a section elsewhere would serve the reader just as well, use it.

A dossier or chapter can connect several subjects. For example, a family's voyage may need only a paragraph in a biography and a row in the ship's history. Tell each part once and link across.

## Writing the article

```markdown
# David Isaak

David Isaak (1860–1917) ran a hardware store in [Eureka](eureka-south-dakota.md) with [Charles Mewing](charles-mewing.md).[^sketch]

![Two-story store with townspeople in front](../img/photos/1892-eureka-hardware-store.jpg)

*The store in the early 1890s. Eureka Pioneer Museum.*

## References

[^sketch]: “David Isaak,” [*Eureka 1887–1937*](https://www.odessa3.org/collections/towns/link/eureka37.txt), p. 129. · [Transcription](../../research/sources/dakota/david-isaak-1860-1917-biographical-sketch.md)
```

- **Opening:** Start with one `#` title. The first paragraph is also the preview, shown elsewhere as plain text, so it has to make sense alone. Use `##` for sections. An article with four or more gets a list of contents.
- **Voice:** Write [plain statements about the subject](#write-about-the-subject), like Wikipedia. Give family connections only the space they need to explain the subject. A typical journey doesn't establish a particular family's route. Save imagined scenes and dialogue for the novel.
- **Links:** Write paths relative to the file, so they work on GitHub too. Paths into `research/` open on GitHub. A link to an article that doesn't exist yet appears as ordinary text and starts working once that article is published. Each article lists the others that link to it.
- **References:** Use footnotes as above, or cite `[1]` from a numbered list under `## References`. The site numbers them and links both ways.
- **Sources:** Link each reference to the source itself, as close to the exact page as you can: the scan, newspaper page, record or online book. Write it as a plain citation, without explaining the research.
  - After the citation, add ` · ` and links to the copies, translations and notes that help the reader. The site shows these smaller. Label them `Transcription`, `English translation`, `Archived copy`, `Clipping`, `Summaries`, `Parish records`, `Patent register` or `Research notes`, and use the plural for several.
  - The source file's front matter usually has the address. If it has none, or the site needs a subscription, search for a free copy.
  - Give more than one link when you can, since websites disappear. Put “(subscription required)” after a link that needs one.
  - If our copy is the only one online, link the title to it.
  - A dossier is our own reasoning, not a source. Link it last, as `Research notes`, and only where the answer comes from weighing several records.
- **Pictures:** Put the files in `website/img/`. Give each one alt text and, just below it, a caption in italics with its credit.

HTML isn't supported. An HTML comment keeps the whole article off the site.

### Write about the subject

Tell the reader what happened. The footnote says who recorded it, and the dossier holds the comparison of sources, the doubts and the open leads. Follow the [site’s evidence standard](../AGENTS.md#project) in the opening, facts, captions and tree profiles too.

| Don't write | Write |
|---|---|
| He was probably the blacksmith in Bucharest whom Richard Isaak placed among Karl's brothers. | He later worked as a blacksmith in Bucharest. |
| Richard Isaak made him the fourth son of Johann Michel Isaak. | He was the fourth son of Johann Michel Isaak. |
| Flegel put his birth at about 1808, but about 1800 is more likely. | He was born about 1800. |
| Two genealogies count Christian among Karl's brothers. | Nothing. Cite them. |
| Later life: Not known | Leave the cell empty. |

- State the best-supported reading as fact, even when it is an educated guess. List those guesses in the PR's review guide.
- If the evidence is evenly split on something that matters, give both answers in one phrase: `born in either Brandenburg[^book] or Pabianice[^death]`.
- Leave out what isn't known, unless the gap is itself part of the story.
- Name a source in the text only to quote it, to tell a story in someone's own words, or when the source is the subject.

## Optional details

Add only the lines that help, between `---` lines above the title.

```yaml
---
kind: person
aliases: David Isaac; D. Isaak
tree: c207
facts:
  Trade: Farmer, then hardware merchant
---
```

| Key | Use |
|---|---|
| `kind` | Section of the index: `person`, `place`, `business`, `event`, `ship` or `topic` |
| `aliases` | Other names and spellings to search for, separated by semicolons. The page lists them |
| `dates` | Short dates shown beside the title, such as `1884–1911` |
| `facts` | Labels and values, indented by two spaces. Values can have links and citations |
| `tree` | The person's ID in the [family tree](family-tree.md). It supplies `kind`, dates, birth, death and other names, so leave those out unless the article differs |
| `eureka` | The subject's place ID in the [3D town](eureka.md), with an optional year: `store` or `1893/store`. A building without a place ID goes by its survey and number there, as in `1898/market-229; 1893/market-229`. The article's own link opens the first. Use `town` for Eureka itself |
| `borders` | The ID of the place or city on the [border map](borders.md), such as `kulm` or `1835/kulm`. It supplies `kind` too |
| `novel` | The [chapters](novel.md) that draw on the subject, by filename without the number: `the-hardware-store; the-golden-wedding` |
| `formerly` | Old slugs that should redirect here |
| `moved` | Old section anchors that should open a current section: `the-store > storekeeper` |

`tree`, `eureka`, `borders` and `novel` link both ways: from the article to that page, and from the person, building, place or chapter to the article. Each record belongs to one article, except that a chapter can have many. Mention a record from other articles with an ordinary link such as `[the store](/eureka/#1893/store)` or `[Solomon](/family-tree/#person/c220)`.

To find a building's number, open it in the town and copy it from the address.

## Links from the rest of the site

The family tree, the 3D town and the border map find articles by themselves. When a visitor opens a person, place or building, [links.js](../website/history/links.js) looks for a published article with that ID. The panel offers “Read biography” or “Read history” only when it finds one. A link from a house to a resident's biography names the resident. The map also offers the link when a visitor taps a place.

The tour opens articles in another tab so the reader keeps their place, including when reading a photograph's notes. Elsewhere the reader can use Back to return to the selected person, building or place.

Some of their texts can hold links as well:

| File | Fields |
|---|---|
| [family.json](../website/family-tree/data/family.json) | `bio`, `note` |
| [places.json](../website/eureka/data/places.json) | `story`, `years` |
| [surveys.json](../website/eureka/data/surveys.json) | `text`, `weather` |
| [tour.json](../website/eureka/data/tour.json), [views.json](../website/eureka/data/views.json) | `text` |
| [story.json](../website/borders/data/story.json) | `text` of an event, `note` of a place |

Write them as `[words](address)`, on the first mention only and where a reader would want to know more.

- **A person:** `/family-tree/#person/c220`. This opens the tree until the person has an article, then the article.
- **Anything else:** `/history/kulm-bessarabia`, with `#section` if it helps. The words stay plain text until the article is published.
- **Something to look at:** `/eureka/#1893/store`, `/eureka/#1898/photo/bank`, `/borders/#1815/kulm`.

Where someone was born or died on the tree, a place written like an article's title becomes a link by itself. The two galleries are ordinary Markdown, so link them only to published articles.

## Slugs and namesakes

The filename is permanent. Keep it when a birth year is revised, and change `dates` instead. If you must rename a file, add the old slug to `formerly`. When two articles share a title, give both `dates` or a `tree` record. Each then links to the other.

## Check an article

Search the draft for “probably”, “may have”, “according to”, “not known” and any sentence about a source. Rewrite each one as [a statement about the subject](#write-about-the-subject) or cut it. Then check names, dates and claims against the sources. Check that related articles, tree entries and map labels agree, especially about namesakes.

Run `php scripts/check-articles.php`. It reports broken links and citations, missing pictures, alt text or captions, and unknown or shared records. It checks the links in the texts and galleries above too. It also notes references that link only to our copy of a source that's online, or only to a dossier. It doesn't contact other websites. A file that isn't a complete article, for example one without a title or with an unknown key, never appears on the site. The check explains why.

To read it, run `php -S localhost:8000 -t website website/index.php` and open `localhost:8000/history/`. [Gottlieb Isaak](../website/history/gottlieb-isaak-1834.md) shows most of the format in use.

## Show previews elsewhere

`/history/index.json` holds every published article by slug. Its address is `/history/` plus the slug. Only `title` and `summary` are always present, both as plain text.

```json
{"david-isaak-1860": {"title": "David Isaak", "summary": "…", "kind": "person", "dates": "1860–1917", "tree": "c207"}}
```

`eureka` is a list, such as `["store"]` or `["1898/market-229", "1893/market-229"]`. In JavaScript, use [links.js](../website/history/links.js) to find the article about a record. In PHP, `historyPreviews()` in [history.php](../website/lib/history.php) returns the same array. The site builds it on request, so there is no `index.json` file to read or edit.
