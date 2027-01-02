# Writing for the encyclopedia

Each Markdown file in [website/history](../website/history/) is an article. `website/history/david-isaak-1860.md` appears at `/history/david-isaak-1860`, in the index and its search, and wherever [the rest of the site](#links-from-the-rest-of-the-site) links to it. There is no list to update. Merging a file into `main` publishes it, so keep drafts and notes outside `website/`.

## Choosing a subject

What would a reader look up without having read the novel or the research assignment? Start with the name of a person, place, business, ship, event or historical topic. Even a small village or a single family can merit an article if the sources support a distinct history. If a section elsewhere would serve the reader just as well, use it.

Don't invent a subject to match the scope of a dossier. One dossier can cover “the Keim brothers.” In the encyclopedia, give John Keim and Jacob Keim separate biographies when the evidence supports each one. Their partnership with Solomon Isaak belongs in the history of the business. Use its recorded name, such as Isaak & Keim Brothers. Tell each part once and link across.

## Writing the article

Start with one `#` title. In the first paragraph identify the subject and say what makes it worth looking up. That paragraph also appears on its own as a plain-text preview. Use `##` for sections. An article with four or more gets a list of contents.

### Tell what happened

Write in a neutral, encyclopedic voice. Say who did what. Let the footnote tell the reader where the information came from. Keep the citation when you cut a phrase like “an account says” or “the census lists.”

Use the [site’s evidence standard](../AGENTS.md#project) in the opening, facts, text and captions alike. Base each claim on evidence about the subject. A typical journey doesn't establish a particular family's route.

| Draft | Article |
|---|---|
| An account of Solomon’s early years puts the family in a sod house fourteen feet by twenty near Krem. | Solomon’s family lived in a sod house fourteen feet by twenty near Krem. |
| The 1910 census lists Solomon as a grain dealer. | In 1910 Solomon dealt in grain. |
| Two genealogies count Christian among Karl’s brothers. | Christian was Karl’s brother. |
| Christian was probably the Bucharest blacksmith on Richard Isaak’s family tree. | Christian later worked as a blacksmith in Bucharest. |
| John Keim played an important role in banking in Eureka. | In 1907 John Keim became vice president of the Farmers & Merchants State Bank. |

**Qualify only the unresolved detail.** When the evidence clearly favors one reading, state it plainly, even if another remains possible. Absolute certainty is unnecessary. Explain the reasoning and remaining doubts in the dossier. Flag important inferences in the PR’s description, under `Worth a look`.

- A missing record alone doesn't call for “probably.” Solomon’s parents lived in Sofiental before and after his birth. Write “Solomon was born in Sofiental.” Explain the gap in the birth index in the dossier.
- If two readings are about equally plausible and the difference matters, give both in one phrase and cite each one, as in `born in either Brandenburg[^book] or Pabianice[^death]`.
- Be as precise as the evidence allows. If a September 12 newspaper says Robb has sold his share, write “By September 12, Robb had sold his share.” The day of the sale is still unknown.
- Leave out what isn't known unless the gap itself matters to the story. Leave a table cell blank if the answer would be “Not known.”

**Put sources in the footnotes.** Name a source in the text only to quote someone, tell a story in their own words, attribute an allegation or discuss the source itself. A fact drawn from a memoir needs only a footnote. If the opening already names Christian as Karl’s brother, cite both genealogies there and cut the repeated sentence.

**Cut filler.** Replace praise and broad claims about importance with the work someone did, a decision they made or what changed as a result. Give family connections only the space they need to explain the subject. Save imagined scenes and dialogue for the novel.

### Links, references and pictures

```markdown
# David Isaak

David Isaak (1860–1917) ran a hardware store in [Eureka](eureka-south-dakota.md) with [Charles Mewing](charles-mewing.md).[^sketch]

![Two-story store with townspeople in front](../img/photos/1892-eureka-hardware-store.jpg)

*The store in the early 1890s. Eureka Pioneer Museum.*

## References

[^sketch]: “David Isaak,” [*Eureka 1887–1937*](https://www.odessa3.org/collections/towns/link/eureka37.txt), p. 129. · [Transcription](../../research/sources/dakota/david-isaak-1860-1917-biographical-sketch.md)
```

- **Links:** Write paths relative to the file, so they work on GitHub too. Paths into `research/` open on GitHub. A link to an article that doesn't exist yet appears as ordinary text and starts working once that article is published. Each article lists the others that link to it.
- **References:** Use footnotes as above, or cite `[1]` from a numbered list under `## References`. The site numbers them and links both ways.
- **Sources:** Link each reference to the source itself, as close to the exact page as you can: the scan, newspaper page, record or online book. Write it as a plain citation, without explaining the research.
  - After the citation, add ` · ` and links to the copies, translations and notes that help the reader. The site shows these smaller. Label them `Transcription`, `English translation`, `Archived copy`, `Clipping`, `Summaries`, `Parish records`, `Patent register` or `Research notes`, and use the plural for several.
  - The source file's front matter usually has the address. If it has none, or the site needs a subscription, search for a free copy.
  - Give more than one link when you can, since websites disappear. Put “(subscription required)” after a link that needs one.
  - If our copy is the only one online, link the title to it.
  - A dossier is our own reasoning, not a source. Link it last, as `Research notes`, and only where the answer comes from weighing several records.
- **Pictures.** When the text discusses a photograph, show that photograph beside the passage. A different portrait of the same person won't do. Describe what is visible in the alt text. Put the caption in italics just below the picture, with its credit and a link to the original when available.
  - Put new files in `website/img/`. If one is over 250 KB, run `scripts/shrink-photos.sh` to [make a copy for the screen](loading.md#photographs), and keep linking to the original. For a picture already served by the [Eureka archive](../website/lib/eureka-archive.php), use its relative path, such as `../../research/sources/dakota/img/eureka-views/p30-wireless-room.jpg`. This lets GitHub and the site display the same file.
  - Follow the [image selection rules](../research/AGENTS.md#image-selection). Honor decisions the user has already made. Raise genuine doubts about publication rights with the user. If the photograph can't be reproduced, link directly to it or its exact page in the passage, or cut the passing mention. Keep the source citation in the dossier.

HTML isn't supported. An HTML comment keeps the whole article off the site.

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

The [1880 Dakota map](dakota.md#link-a-biography) supplies its own links. A biography listed with a household gets a button such as “Simon Schulz in Dakota, 1880” beside the family tree button. Several biographies can open the same household.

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

Where someone was born or died on the tree, a place written like an article's title becomes a link by itself.

## Slugs and namesakes

The filename is permanent. Keep it when a birth year is revised, and change `dates` instead. If you must rename a file, add the old slug to `formerly`. When two articles share a title, give both `dates` or a `tree` record. Each then links to the other.

## Check an article

Check names, dates and claims against the sources. Check that related articles, tree entries and map labels agree, especially about namesakes.

Run `php scripts/check-articles.php`. It reports broken links and citations, missing pictures, alt text or captions, and unknown or shared records. It checks the links in the texts above too. It also notes references that link only to our copy of a source that's online, or only to a dossier. In the articles that your branch changes, it notes each hedge that the [editorial review](#editorial-review) looks for. It doesn't contact other websites. A file that isn't a complete article, for example one without a title or with an unknown key, never appears on the site. The check explains why.

To read it, run `php -S localhost:8000 -t website website/index.php` and open `localhost:8000/history/`. [Gottlieb Isaak](../website/history/gottlieb-isaak-1834.md) shows most of the format in use.

### Editorial review

Before opening or updating a PR, read each new or revised article in full on the rendered page. Do this separately from checking the evidence and running the scripts. Read straight through without following the footnotes.

1. Read the title and opening on their own. Would someone look up this subject? Does the opening explain who or what it is and why it matters?
2. Read the headings and each paragraph in order. Cut repetition and sentences that add no history.
3. Search the draft, including the opening, facts and captions, for “probably,” “may have,” “according to,” “an account” and “not known.” Drop the hedge when the evidence clearly favors one reading. Check each sentence about a source against the [rules for attribution](#tell-what-happened). Move routine attributions to footnotes.
4. For every photograph mentioned in the text, find that picture beside the passage. If a direct link takes its place, open it and check what the reader sees. Compare each picture with its alt text, caption, identifications and credit.

Fix what the pass turns up. Recheck any claim whose meaning, precision or attribution changed against the cited source.

## Show previews elsewhere

`/history/index.json` holds every published article by slug. Its address is `/history/` plus the slug. Only `title` and `summary` are always present, both as plain text.

```json
{"david-isaak-1860": {"title": "David Isaak", "summary": "…", "kind": "person", "dates": "1860–1917", "tree": "c207"}}
```

`eureka` is a list, such as `["store"]` or `["1898/market-229", "1893/market-229"]`. In JavaScript, use [links.js](../website/history/links.js) to find the article about a record. In PHP, `historyPreviews()` in [history.php](../website/lib/history.php) returns the same array. The site builds it on request, so there is no `index.json` file to read or edit.
