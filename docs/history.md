# Writing for the encyclopedia

Each Markdown file in [website/history](../website/history/) is an article. `website/history/david-isaak-1860.md` appears at `/history/david-isaak-1860`, in the index and its search, and in the previews that other pages read. There is no list to update. Merging a file into `main` publishes it, so keep drafts and notes outside `website/`.

```markdown
# David Isaak

David Isaak (1860–1917) ran a hardware store in [Eureka](eureka-south-dakota.md) with [Charles Mewing](charles-mewing.md).[^sketch]

![Two-story store with townspeople in front](../img/photos/1892-eureka-hardware-store.jpg)

*The store in the early 1890s. Eureka Pioneer Museum.*

## References

[^sketch]: “David Isaak,” [*Eureka 1887–1937*](https://www.odessa3.org/collections/towns/link/eureka37.txt), p. 129. · [Transcription](../../research/sources/dakota/david-isaak-1860-1917-biographical-sketch.md)
```

- **Opening:** Start with one `#` title. The first paragraph is also the preview, shown elsewhere as plain text, so it has to make sense alone. Use `##` for sections. An article with four or more gets a list of contents.
- **Voice:** Write like Wikipedia, in plain statements that flow: “He married Louise Schulz in 1854,” not “He gave 1854 as the year he married.” State the best-supported answer as fact, even when it’s an educated guess. When good sources truly conflict, give both: “on either November 26[^a] or December 17.[^b]” The reasoning and doubts belong in the dossier.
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
| `eureka` | The subject's place ID in the [3D town](eureka.md), with an optional year: `store` or `1893/store`. Use `town` for Eureka itself |
| `borders` | The subject's place ID on the [border map](borders.md), such as `kulm` or `1835/kulm` |
| `formerly` | Old slugs that should redirect here |

`tree`, `eureka` and `borders` also add a link to that page. Each record belongs to one article. Mention it from others with an ordinary link such as `[the store](/eureka/#1893/store)`.

Link to a person on the tree with `/family-tree/#person/c207`. In return, the person’s panel on the tree and the place’s panel on the border map link to the article.

## Slugs and namesakes

The filename is permanent. Keep it when a birth year is revised, and change `dates` instead. If you must rename a file, add the old slug to `formerly`. When two articles share a title, give both `dates` or a `tree` record. Each then links to the other.

## Check an article

Run `php scripts/check-articles.php`. It reports broken links and citations, missing pictures, alt text or captions, and unknown or shared records. It also notes references that link only to our copy of a source that's online, or only to a dossier. It doesn't contact other websites. A file that isn't a complete article, for example one without a title or with an unknown key, never appears on the site. The check explains why.

To read it, run `php -S localhost:8000 -t website website/index.php` and open `localhost:8000/history/`. [Gottlieb Isaak](../website/history/gottlieb-isaak-1834.md) shows most of the format in use.

## Show previews elsewhere

`/history/index.json` holds every published article by slug. Its address is `/history/` plus the slug. Only `title` and `summary` are always present, both as plain text.

```json
{"david-isaak-1860": {"title": "David Isaak", "summary": "…", "kind": "person", "dates": "1860–1917", "tree": "c207"}}
```

A page that knows a record can look for the article with that `tree`, `eureka` or `borders` ID. In PHP, `historyPreviews()` in [history.php](../website/lib/history.php) returns the same array. The site builds it on request, so there is no `index.json` file to read or edit.
