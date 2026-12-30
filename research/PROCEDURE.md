# Research procedure

Read [the evidence and source rules](AGENTS.md) first. Paths in commands start at the repository root.

A **dossier** is the working memory for a subject. A researcher starting with a fresh context should be able to find the strongest evidence, understand how we reached a conclusion and continue an unfinished search. Keep the opening short. The rest can run as long as the research warrants. Rough notes, tables, calculations and partial answers are welcome. Put the same care into citations and uncertainty throughout.

## 1. Decide what to deliver

| Request | Default result |
|---|---|
| “Run a research session on Gottlieb Isaak.” “Save these findings in a dossier.” | Create or update the subject's tracked dossier. |
| “Can you investigate how the family got to Hebron?” | Investigate and answer in chat with citations. |
| “Find sources on Sofiental.” | List the sources and their relevance in chat. |
| “Run a research session for Chapter 11.” | Save the historical findings in a subject dossier, creating one if needed. Keep [chapter planning](#8-chapter-work) private. |
| “Transcribe this obituary.” “Translate these pages.” | Deliver the requested [source files](#6-preserve-selected-sources). No separate dossier is needed for transcription or translation alone. |
| “When did Gottlieb die?” Brainstorming or reviewing existing work | Answer in chat. Leave files alone. |

Follow the requested scope. An explicit research assignment counts even when phrased as a question. A simple lookup stays read-only even if it takes some searching. Honor narrower instructions such as “just tell me” or “local only.” Draft or revise the novel only when asked.

During each research session, check related encyclopedia articles for corrections or worthwhile additions. Update them when the findings materially improve the article. Create a new article only when the subject [merits one](../docs/history.md#choosing-a-subject). Preserve unrelated prose.

Keep the same facts consistent across the encyclopedia, tree, maps and tours. Follow the [site’s evidence standard](../AGENTS.md#project) and [write about the subject](../docs/history.md#tell-what-happened). Put the comparison of sources and the reasoning behind each conclusion in the dossier.

## 2. Pick up existing work

1. **Find the subject.** Check the open PR list for this assignment and look for related work in the original checkout, read-only. Search dossier titles, aliases, places, dates, headings and linked subjects using historical spellings. If there are no dossiers yet, start with the sources. Avoid duplicating work already in review.
2. **Read selectively.** Start with the opening, next steps and source inventory. In a long file, scan the headings and open the sections and notes that bear on the question. Check related dossiers for leads and earlier exclusions. Avoid loading the whole collection.
3. **Reopen the evidence.** Use earlier conclusions as leads. Follow the citations for claims you will rely on or revise. Check the edition, passage and context. If you cannot reopen something, preserve the earlier attribution, flag the gap and say what you actually checked.
4. **Choose where to work.** Extend the existing subject file across sessions. Give a shared question one full treatment in the most relevant dossier and link to that section from others. Cite the underlying records wherever you repeat a finding. Avoid duplicate accounts or a new file per session.

```sh
git ls-files -- research/dossiers
gh pr list
git grep -il -e sofiental -e sophiental -e софиенталь -- research/dossiers
# For a long match, list its headings before opening sections.
git grep -n '^#' -- research/dossiers/places/sofiental-bessarabia.md
```

State the scope in a few lines. Identify the starting clue, what is known, what the user proposes, the open questions and where you plan to continue. Carry on without waiting for approval unless an ambiguity matters under the [root guide](../AGENTS.md). While waiting for an answer, continue any work within scope that doesn't depend on it.

## 3. Investigate

### Start with the people and the records

Read the anchor record in full before interpreting it. For Gottlieb Isaak (1834–1921), begin with [his autobiography](sources/dakota/gottlieb-isaak-1834-1921-autobiography.md). Separate his words from introductions, editorial brackets and translation choices. Investigate discrepancies. Read long texts in parts. For a register or anthology, locate the relevant entries or work and read them with their headings, neighboring entries and editorial notes.

Names recur. The [Kulm index](sources/bessarabia/kulm-parish-records-1824-1885.md) lists four boys named Gottlieb Isaak, two born in 1860. Compare parents, spouse, age, witnesses, companions and residence. Record which namesakes you excluded and why. Check a place against its jurisdiction, neighbors and geography under both historical and modern names.

### Search the collection independently

Search beyond what earlier dossiers cited. Check source metadata and relevant passages in all four folders of `research/sources/`, including spelling variants and the languages of the records. Keep templates and dossiers out of this search.

```sh
git ls-files -- 'research/sources/*.md'
git grep -il -e sofiental -e sophiental -e софиенталь -- research/sources
```

- Look for a saved copy before calling a source blocked. The original checkout keeps some in two folders that Git ignores and you may read. `research/bsg_pdfs_/` has Black Sea German Research’s parish lists under the filenames in their web addresses. `research/saved_pages_/` has pages saved from other sites that refuse scripts. Cite the original address.
- Read around matches. In the April 1878 [*Mosel* manifest](sources/dakota/mosel-1878-04-13-passenger-manifest.md), a surname search finds two of the eleven Isaaks because of ditto marks. The [searchable table](sources/dakota/mosel-1878-04-13-passenger-manifest-formatted.md) finds all eleven. Check readings against the transcription.
- Work through any supplied files or inventory systematically. In the original checkout, search the same folder read-only with `rg -il -t md 'sofiental|sophiental' research/sources`. Respect ignore rules. Treat uncommitted material as private leads. Mention it only in the conversation.

### Follow the wider story

A paragraph of family history may cover years of life. Investigate the event and the circumstances that make it intelligible. Choose threads that fit the assignment.

- **People and movement.** Follow relatives, neighbors, witnesses and traveling companions. Establish the first and last documented presence in each place. Check distances, routes, transport, fares, permits and season.
- **Institutions and motives.** Look into tenancy, inheritance, debts, taxes, contracts, landlords, military service, government, churches and changing laws. Test competing explanations. Before assuming an inheritance split a farm, check whether the land could be divided and how heirs were paid.
- **Everyday life.** Seek concrete details of housing, water, food, clothing, tools, soil, crops, livestock, work, wages, prices, weather, faith and customs. Distinguish what people nearby did from what this family did.

Search in English and the languages of the records, including German, Russian, Ukrainian, Polish and Romanian as appropriate. Follow footnotes, bibliographies, archive references and companion volumes. Start with familiar collections in `source_url` and go beyond them. A village history, memoir or study may lead to a register, revision list, deed, lease, court file, map, newspaper, travel account, statistical return or law.

Open the source itself. Download PDFs to temporary storage outside the repository, extract text and read scans directly when needed. Check important readings against page images. For blocked material, try a browser, another edition, a mirror or an archived copy. Respect access restrictions. Bundle requests for account access or missing pages with exact titles, links and locators. Continue with other leads.

Follow leads within the assignment while they strengthen the evidence, add meaningful detail or reveal connections. End a thread when it yields duplicates, weak analogies or diminishing returns. There is no source quota. Once review begins, pursue new leads only to verify or correct the findings under review. Record other promising leads for later.

## 4. Weigh the evidence

- For each source, establish who created it, how they knew, when, which edition or translation you read, what it adds and where its limits lie. Check the place, time, denomination and legal status it describes. Publication and event dates may differ.
- Dossiers, the novel, reconstructions, family trees, source-file commentary, snippets and catalog entries can suggest leads. Cite the underlying evidence. Describe an index as an index and check the register when possible. Count a translation, reprint or retelling as the same witness for the material it repeats.
- Check a law's edition, jurisdiction, effective dates and local enforcement. Preserve names, dates, calendars, amounts and measures as recorded. Label conversions, especially between Julian and Gregorian dates.
- For disputes, set out each account, who is speaking, the time elapsed and any dependence between sources. Explain which reading the evidence favors, what remains unresolved and which record might decide it. Never blend incompatible accounts or invent a motive, route, quotation, citation or link.

## 5. Maintain the dossier

Use the [template](templates/dossier.md) as a starting point. The [fictional example](templates/dossier-example.md) shows how a later discovery changes a conclusion. Its length and section order are illustrative. Organize the notes around the questions, periods or themes that fit this subject. A finished narrative or website layout can wait.

### Path and identity

Keep one Markdown file at `research/dossiers/<folder>/<id>.md`. Use a unique, stable internal ID in lowercase letters, digits and hyphens (`ue` for `ü`). Keep a merged ID even if a date changes. Correct the title and findings. Website addresses can be decided later.

| Type | Folder | Default ID | Example |
|---|---|---|---|
| `person` | `people/` | Name and birth year | `gottlieb-isaak-1834` |
| `place` | `places/` | Historical name and region | `kulm-bessarabia` |
| `event` | `events/` | Event and starting year if known | `crop-failure-bessarabia-1873` |
| `topic` | `topics/` | Short description | `tenant-farming-sofiental` |

For married women use both surnames, birth name first (`hanna-hetzler-isaak-1861`). For an approximate year use `c1840`. With no usable birth year, use `married-1825` or the earliest `recorded-1824`. Distinguish same-year namesakes by death year (`gottlieb-isaak-1860-1947`) or a parent (`johann-isaak-1828-son-of-christian`).

Keep YAML small. Require `id`, `type`, `title` and `aliases` (alternate names and spellings, or `[]`). Add `related_ids` for other existing dossiers, `dates` or `places` when they help discovery. Use strings or block lists of strings. Link related sections in the text.

### Make the next session easy

- **At the top**, identify the subject, last research date, best-supported findings, biggest uncertainty and most promising next action. Link to useful sections in a long dossier. Keep this current even when the rest is rough.
- **Under descriptive headings**, record the full useful findings, including supporting details, alternate readings, calculations, cultural context and consequential exclusions. Make clear what is established, ruled out, claimed by a source, inferred or unresolved. Explain the reasoning and cite the relevant passage. Labels are optional.
- **When returning**, edit the relevant passages in place. Preserve earlier evidence, citations, context and useful dead ends. If a conclusion changes, explain briefly what overturned it and update affected summaries, dates, links and next steps. Git holds prior versions. Avoid rewriting unrelated sections or accumulating contradictory session summaries.
- **For unfinished work**, record coverage and gaps, spellings and date ranges searched, searches without results, rejected sources and why, and blocked or uninspected leads. Distinguish catalog leads from inspected sources. Give the next record, link or call number, where to start and what it might resolve. A failed search alone cannot rule something out.

### Chronology when useful

For a sequence of events, capture dates, places and sources as you go. A useful table has columns for date, place, event, evidence and citation. Retain uncertainty (`by 1862-05-11`, `spring 1878`, `1885 or 1886`) and name the calendar where known. Use consistent place names. Two known stops leave the route between them open.

Judge each event separately. An obituary may **record** a death and **recollect** a journey. Mark calculated dates or uncertain identifications **inferred** and show the reasoning. Mark unresolved conflicts **disputed** and link to the competing accounts. Where a contemporary record settles a discrepancy, explain the rejected reading.

### Source inventory and citations

Account for every source consulted, including records already in the collection and those available only elsewhere. Rank the most useful first by contribution, then by reliability and fit. For substantial dossiers use an annotated table. A short investigation can use a list. Group an original with its translations, indexes and searchable copies, indicating which you used. Put unsuccessful searches and rejected or unopened leads in the search notes to avoid duplication.

For each source give its identity, contribution, limitations and a reproducible access path. Link our copy where one exists and the original when available. Identify the edition or revision, stable URL or archive and call number, access conditions, and any steps needed to reach the record. Give the access date for changing pages. A link to a search homepage alone is insufficient.

Cite claims with descriptive Markdown footnotes. Pin each passage to a page, image, entry, heading or opening words of a paragraph. Reuse a note for the same passage. Short references should stand on their own. Identify dependencies and translators. Quote briefly and exactly, including original wording where translation affects the conclusion.

```md
The passenger list places the family in New York on 13 April 1878.[^mosel]

[^mosel]: S.S. *Mosel*, New York customs list 334, nos. 235–245, NARA M237, roll 412. [Transcription](../../sources/dakota/mosel-1878-04-13-passenger-manifest.md). Free scans [n199](https://archive.org/details/passengerlistsof0412unit/page/n199/mode/1up) and [n200](https://archive.org/details/passengerlistsof0412unit/page/n200/mode/1up).
```

## 6. Preserve selected sources

Decide what merits a source file separately from what merits investigation. Consider enduring value to the family history, risk of loss and the work a future researcher would have to repeat to obtain reliable, searchable text. A freely available scan can take days to transcribe. File size and page count alone tell you little.

| Material | Usual treatment |
|---|---|
| Wikipedia or another changing reference | Cite the exact revision (Wikipedia permanent link with `oldid`), section and access date. Follow its references. |
| Searchable PDF or readily available book | Cite the edition, stable link or DOI and pages. |
| Direct ancestral letter, memoir or obituary | Favor preserving a verified text, even when a copy is easy to find. |
| Image-only book, handwriting, poor OCR or difficult translation | Consider a verified transcription or translation. Preserve the full work if its wider contents will be useful. Otherwise take a coherent extract with context. |
| Registers, censuses, manifests and similar records | Preserve valuable entries and their context. Add a searchable companion when normalization saves substantial work. |
| Newspaper | Preserve significant articles with surrounding context. Keep full pages or issues when their wider contents justify the work. |
| Restricted text or image | Record the citation and how to gain access. Keep restricted copies out of Git and PRs. |

Honor explicit requests for a full source or a particular extract where sharing is allowed. Avoid duplicate copies unless an edition contributes new evidence or wording. Follow [the source rules](AGENTS.md) for every preserved source, including those discovered during research.

- Verify the transcription against the actual pages. Describe the extent and omissions in front matter. A download or unchecked OCR is unfinished work.
- Keep the original language, English translation and any normalized table in separate, linked files. Keep interpretation in the dossier. Fix a verified transcription error in its own commit and update any affected companion. Preserve errors present in the original.
- Group related records when useful and retain individual locators. Follow the [image review process](AGENTS.md#image-selection) for illustrated sources, including batches. Judge each image on its evidence and reuse value without a fixed count. When a dossier uses an image, link to the retained copy and note its provenance and any attribution doubts.

## 7. Check and deliver

The [root review policy](../AGENTS.md#reviewing-changes) determines who reviews which changes and when. For a standalone preservation task, review the source files against [the preparation rules](AGENTS.md#preparing-a-new-source-file) and skip the dossier checks.

**For a dossier**

- Confirm the dossier can be tracked with `git check-ignore -v --no-index <path>` (no match). Check YAML, unique ID, filename, type, folder, aliases and any related IDs. Remove template instructions and placeholders.
- Check citations in both directions, source links and heading links. Record access failures. Check the summary, detailed evidence and any chronology for agreement. Verify that a fresh reader can locate the key sources and resume the next search without the conversation.
- Reopen the evidence behind the main claims, identity decisions, exclusions and disputes under review. Check the cited passages, dates, places, names and figures. Look for missed contradictory accounts, dependent sources, invented details, lost findings and private or restricted material. Report issues with exact passages and list what could not be reopened. For an independent review, give the reviewer the assignment, relevant dossier sections, diff and these checks.

**For encyclopedia articles**

Check the facts against the records, then do the [editorial review](../docs/history.md#editorial-review). Identify the exact passages and captions that need rewriting. Fix them before opening or updating the PR.

**Delivery**

Submit the verified, shareable changes together in one PR. Keep the research findings and source inventory in the dossier. Summarize discoveries, changed conclusions, unresolved issues and access needs in the review guide. For preservation alone, submit just the source changes and rank the sources added or updated in the review guide with their contributions, limits and any blocked or rejected leads. Include the image review table when applicable.

Everything pushed or posted is public, including earlier commits. Keep sensitive information and restricted material out of the entire history. Dossiers under `research/` are outside the website.

## 8. Chapter work

For an outline, prose or an editorial review, follow the [novel guide](../docs/novel.md). A chapter research assignment alone ends with the research. If the user also requests [historical corrections](../docs/novel.md#correct-a-historical-error), distinguish a direct contradiction from a detail the sources leave open. Preserve the latter in the novel.

When preparing chapter research, create or update the relevant **tracked subject dossier** using the same procedure. Preserve verified historical context, including details such as distances, prices, weather and procedures. Distinguish regional conditions from documented family experiences. Skim published chapters only for narrative context.

Keep scene choices, plot ideas and other writing notes in the private, ignored `research/chapterNN-<topic>-research-dossier.md`. Open such a file only if the user names it, asks for that chapter's preparation or invokes a skill pointing to it. This grants the corresponding exception under the [root rules](../AGENTS.md#git-ignored-files-dont-read-them). Treat any historical claims there as leads. Verify them independently before recording findings in a tracked dossier. Never cite, quote or mention private notes in public work.

For private chapter notes, follow the root rules on the original checkout and keeping ignored files. Confirm new names with `git check-ignore`. Add a dated section to existing notes and mark superseded conclusions where they appear. This append-only convention applies just to private chapter notes.
