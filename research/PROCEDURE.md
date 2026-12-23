# Research procedure

How research is done for IsaakStory.org, by any agent or person. Read [`AGENTS.md`](AGENTS.md) in this folder first: its evidence rules apply to everything here. Paths and commands start from the repository root.

The usual result is a **report**: one cited Markdown article about one person, place, event or topic, written in plain English for the family's descendants and ready to become its public page.

## 1. Decide what is being asked

| Assignment | Sounds like | Result |
|---|---|---|
| **Report** | "Write a research report on Gottlieb Isaak (1834–1921)", "Research Hebron" | One article in `research/dossiers/`, new or updated |
| **Focused investigation** | "Find out how the family got to Hebron" | A cited answer in the conversation. Files change only if the user asks you to document it: then update the subject's article, or start a short one if it has none |
| **Preservation task** | "Transcribe this obituary", "Add this book to the collection" | Source files that meet the detailed standards in `research/AGENTS.md` ([section 8](#8-preservation-tasks)) |
| **Casual question** | "When did Gottlieb die?" | A short answer from the sources. No files change |

A request to research a subject is a report unless it says otherwise. Sections 2 to 7 describe one. A focused investigation uses sections 2 to 4, scaled to its question. Preparing a chapter also involves private notes ([section 9](#9-chapter-dossiers)). None of this drafts or revises the novel unless the user asks.

## 2. Plan around what could change the account

- **Look for existing work.** `git ls-files research/dossiers` lists the articles, and `gh pr list` shows any still in review. If the subject has an article, update it instead of starting a second.
- **Pin down the subject** and its permanent ID ([section 6](#6-write-the-article)).
- **List the questions whose answers could change the account,** and put your effort there. For a person they are usually which records are really theirs, where they were and when, why they moved, and where the accounts differ. Angles worth considering:
  - **People:** births, marriages, deaths, neighbors, witnesses, and the first and last documented presence in each place.
  - **Places and movement:** founding, parish, jurisdiction, distance, transport, permissions and season.
  - **Causes:** land, inheritance, debts, taxes, contracts, estate owners, village government, the church and changes in the law.
  - **Daily life:** housing, soil, crops, livestock, work, prices, food, weather and customs, where they bear on the subject.
- **State the scope** in a few lines, then carry on without waiting for approval. Ask only when an ambiguity would change the whole investigation, and work on other threads while you wait.

## 3. Research

### Settle identity first

Names repeat in this family, and so do place names. The [Kulm index](bessarabia/kulm-parish-records-1824-1885.md) lists four boys named Gottlieb Isaak, two of them born in 1860. Kulm itself is a village in Bessarabia, a town in North Dakota and a settlement in Hutchinson County. A name alone never identifies anyone: test every record against the parents, spouse, age, companions and place you already know, and keep a list of the namesakes and what separates them. For a place, learn its names in German, Russian, Ukrainian, Romanian and Polish as well as today's name, and confirm it by its geography, jurisdiction and neighboring villages.

### Read the key records in full

Read the sources closest to the subject from start to finish before you interpret anything. For Gottlieb Isaak (1834–1921), begin with [his autobiography](dakota/gottlieb-isaak-1834-1921-autobiography.md). Separate the narrator's own words from later introductions, editorial brackets and translation choices. Such an account is a starting point, not an infallible one. Where it disagrees with other evidence, investigate the difference instead of quietly picking a side.

### Search the collection

Search in every language the sources use, with spelling variants, and leave the articles out:

```sh
git ls-files 'research/*.md'
git grep -il -e sofiental -e sophiental -e софиенталь -- research/{poland,bessarabia,dakota,full-texts}
```

- Read the front matter of what turns up, then the relevant sections in context. If the user supplied files or a list, work through all of it.
- A surname search misses rows with ditto marks. In the 1878 *Mosel* manifest it finds 2 of the family's 11, so read around each hit or search the `-formatted.md` companion.
- The user's uncommitted research exists only in the original checkout. Search its `research/` folder too, read-only: `rg -il -t md 'sofiental|sophiental' <folder>`. (`-t md` skips git-ignored files; `-g '*.md'` doesn't.) Treat what you find there as private leads and mention it only in your reply.

### Build the chronology as you go

Give each dated fact its place, source and exact locator when you find it. Gaps and collisions show you what to look for next.

### Go beyond the collection

- **Look for original records:** parish registers, revision lists, leases and estate papers, land entries, court and administrative records, censuses, contemporary maps, newspapers and laws. Subscription sites such as Ancestry need the user's account, so ask.
- **Use whatever gets you there fastest.** A village history (*Heimatbuch*), memoir or scholarly study often names the archive, landlord, statute or date you need. Follow its footnotes and trace its claims to the strongest evidence you can reach.
- **Search in the languages the sources were written in,** with historical and modern names. Much of the best material on German colonists is in German, Russian, Ukrainian, Polish or Romanian and has never been translated. Start with the sites the collection already uses (the `source_url` fields), then try archives, libraries and journals it doesn't.
- **Open the actual source.** Search snippets, catalog entries and titles are leads, not evidence of what a source says.
- **Read scans yourself.** Download PDFs into the scratchpad. If the text comes out garbled, read the page images, and check important passages against them either way.
- **When a site blocks automated fetches,** as Black Sea German Research does, try a real browser, another edition, a mirror or an archived copy before giving up. Don't hammer the site or get around logins, paywalls or CAPTCHAs. If nothing works, ask the user for the file: bundle these requests, with exact titles, links and pages, and carry on meanwhile.

### Test other explanations

Don't search only for what confirms the premise. For an inheritance question, for instance, first test whether land was divided at all, separate land from movable property and payouts to heirs, and check that the rule applied to the family's legal status and place.

### Know when to stop

Stop when new evidence no longer changes the answer, or when the budget the user agreed runs out. There is no quota of sources, searches or words. Write down what would save the next researcher time: searches that should have found something and didn't, and leads you couldn't open, each with the next record, page or call number to try.

## 4. Weigh the evidence

For every source that matters, establish:

- **Provenance:** who made it, when, and how they knew; which edition you used; who translated it; and whether it's an original record, an index, a recollection or a synthesis.
- **Fit:** the people, place, period, denomination and legal status it covers. The date it was published is not the date it describes.
- **Contribution:** the exact passage, page or entry that answers a question.
- **Limits:** uncertainty, contradictions, translation problems, hindsight, and dependence on another source.

Then apply these rules along with those in `research/AGENTS.md`:

- **Copies aren't extra witnesses.** An index, translation, reprint, web copy or retelling adds no support beyond the source it came from. Three websites repeating one memoir are one account.
- **Never use as evidence:** the novel, AI reconstructions, another article in `research/dossiers/`, or a chapter dossier. The `relevance` and `note` fields in our source files are finding aids, and online family trees are leads. Follow each to its sources and cite those.
- An index is not the original register. It can misread or leave things out.
- A statute's text doesn't prove it was enforced locally. Check its edition, effective dates, jurisdiction and the people it covered.
- Keep names, dates, calendars, currencies and measurements as recorded. Label any conversion, and don't quietly treat Julian and Gregorian dates as equal.
- Relevance is not reliability. A highly relevant speculation is still speculation.
- Finding nothing doesn't prove that nothing happened.
- Never invent quotations, page numbers, archive references or links.

## 5. Cite first, preserve rarely

**A reliable citation is usually enough.** It names the record, its page, entry or image number, a stable URL, and how to get in: free, free account, subscription or on site.

**Preserve a verified extract or a whole work only if** it's exceptionally useful, hard to find again or explicitly requested, and may be shared. It then becomes a source file in its regional folder, made to the standards in `research/AGENTS.md`. Keep the original text, any translation and any normalized table in separate files, and keep interpretation in the article. Raw OCR is never a finished source.

If you find an error in an existing source file, correct it under those same standards, in a commit of its own.

## 6. Write the article

Copy [`templates/article.md`](templates/article.md) into place. [An invented example](templates/article-example.md) shows the finished form.

### ID and path

The file is `research/dossiers/<folder>/<id>.md`, for example `research/dossiers/people/gottlieb-isaak-1834.md`. The ID will be the page's address, so it never changes once merged, even if a date is corrected. Use lowercase letters, digits and hyphens.

| `type` | Folder | ID | Example |
|---|---|---|---|
| `person` | `people/` | name and birth year | `gottlieb-isaak-1834` |
| `place` | `places/` | the name the family used, and the region | `kulm-bessarabia` |
| `event` | `events/` | what happened, and the year | `crop-failure-bessarabia-1873` |
| `topic` | `topics/` | a plain description | `tenant-farming-sofiental` |

Put `c` before an approximate year (`c1840`). If a namesake shares the birth year, add the death year: the memoirist is `gottlieb-isaak-1860-1947`, because another Gottlieb Isaak was born and died in Kulm in 1860.

### Front matter

`id`, `type`, `title` and `aliases` are required. `aliases` lists the other names and spellings the sources use, or `[]`. Add `related_ids` (articles that exist), `dates` or `places` when they help. Values are strings or block lists of strings. Don't copy facts from the body into other fields, because a fact kept in two places drifts apart.

### Sections

Keep this order, and drop any section with nothing to say:

1. **The opening answer,** without a heading. In a paragraph or two that stand on their own: who or what this is, what is best established, and the biggest uncertainty. Name any namesake a reader could confuse with the subject.
2. **The story:** `## Life` for a person, `## History` for a place, `## What happened` for an event, `## What we know` for a topic. Use subheadings for periods or themes.
3. **`## Chronology`**
4. **`## Others with this name`:** the namesakes, and what separates them.
5. **`## Where the sources disagree`**
6. **`## Open questions`:** what nobody knows yet, each with the record most likely to answer it and where that is.
7. **`## Research notes`:** the date of the latest research, the useful searches that found nothing, and the leads that couldn't be opened. Keep it brief.
8. **`## Sources`,** always last, because GitHub prints the numbered notes at the end of the page.

An update revises the whole article into one current account. Git keeps the history, so don't append dated sections.

### Citations

Cite with Markdown footnotes that have descriptive labels, so that adding a source never renumbers the others. Give each record or passage its own footnote, so that every number leads to one exact place. Make each note complete in itself: GitHub orders notes by first citation, so "ibid." or "the same" can land under the wrong source.

```md
They landed in New York on 13 April 1878.[^mosel]

[^mosel]: S.S. *Mosel* passenger list, 13 April 1878, nos. 235–245 (NARA M237, roll 412). [Our transcription](../../dakota/mosel-1878-04-13-passenger-manifest.md); page images [n199](https://archive.org/details/passengerlistsof0412unit/page/n199/mode/1up) and [n200](https://archive.org/details/passengerlistsof0412unit/page/n200/mode/1up), free.
```

Point to a page, entry or heading in our own files, never a line number. Where there are no pages, quote the first words of the paragraph. If a source derives from another, say so in its note.

### Say what kind of evidence it is

Use ordinary words, so that a reader never has to guess:

- **An original record:** "The passenger list shows…"
- **A recollection:** "Writing in 1914 about the 1880s, he remembered…"
- **Context:** "Tenants in the district usually…, but no source says that he did."
- **Interpretation:** "This suggests…, because…"
- **Uncertainty:** "The sources disagree", or "No record of it has been found."

Quote exactly and briefly. For a translation, say whose it is, and add the original words when the meaning turns on them.

### Chronology

One table with these five columns, in date order, plain enough to read and regular enough to map:

| Date | Place | Event | Evidence | Source |
|---|---|---|---|---|
| 1878-04-13 | New York | Lands from the S.S. *Mosel* | recorded | footnote |

- **Date:** `1878-04-13`, `1878-04`, `1878`, `spring 1878` or `c. 1878`. With one limit known: `by 1862-05-11`, `before 1870`, `after 1860`. Once within a span: `between 1860 and 1862`. Lasting throughout: `1886–1892`. Where sources differ: `1885 or 1886`. Add `(Julian)` to a date in the old Russian calendar, and give any conversion in the text.
- **Place:** one per row, with its region, spelled the same way every time (`Kulm, Bessarabia`). Give today's name where the story first mentions it.
- **Evidence:** one of four words.
  - **recorded:** written down at or near the time, as in a register, census, deed or news report, or an index to one.
  - **recollected:** remembered later, as in a memoir or a family history.
  - **inferred:** no source says it outright, or the record doesn't show which namesake it means. The article explains the reasoning.
  - **disputed:** credible sources differ. Link the word to the disagreement.
- **Judge the row, not the document.** An obituary records a death and recollects a life.
- **One row per event,** even a disputed one, and only events that a source ties to the subject. Regional background belongs in the story.
- **A row is a stop, not a route.** Two stops don't show how anyone traveled between them. Add a stop on the way only if a source names it, and leave the rest open.

### Disagreements

Give each disputed question its own `###` heading. Set out every account with its source, who is speaking, how long after the event, and whether it's independent of the others. Then say which is more likely and why, or that it can't be settled yet, and name the record that would settle it. Never blend accounts into a version that no source tells.

## 7. Check, review and deliver

**Check it yourself:**

- The article is at its path and trackable: `git check-ignore -v <path>` prints nothing.
- The front matter parses, `id` matches the filename, `type` matches the folder, and every `related_ids` entry exists.
- Every footnote has both a citation and a note. GitHub silently drops a note that nothing cites.
- Every link opens, including links to headings, or its note says why it can't.
- No comment or `{{placeholder}}` is left over from the template.

**Then have it reviewed,** as the root `AGENTS.md` describes. Give the reviewer the assignment, the article and the diff, but not your reasoning, along with this brief:

> 1. Reopen the critical sources themselves: those behind the opening answer, every identity decision and every disagreement. The article's own quotations don't count.
> 2. Check that each cited passage says what the article claims: names, dates, places, figures and who is speaking.
> 3. Look for identity errors. Could this record belong to a namesake, or this place be another of the same name?
> 4. Look for plausible inventions: motives, routes, feelings, weather or links between facts that no source states, or that the article states more firmly than its source.
> 5. Search for accounts that contradict the article and that it misses or smooths over.
> 6. Check that sources treated as independent really are.
> 7. Look for anything private, restricted or quoted at length.
>
> Report each problem with the passage, what the source says and where. List what you couldn't reopen.

Fix what the review finds, and never claim a check that wasn't made.

**Deliver it** in one pull request through the workflow in the root `AGENTS.md`. In its review comment, give the answer in a few lines, the identity decisions, the disagreements and how you read them, what couldn't be reopened, and any records that need the user's account or a visit.

**Everything pushed or posted is public and stays public,** including earlier commits on the branch, logs and review comments. Leave out details about living people and anything from the user's uncommitted or git-ignored files. Cite, but don't copy, text or images that a license, a subscription or the family restricts.

## 8. Preservation tasks

`research/AGENTS.md` sets the standards for transcription, translation, front matter, images and verification. In addition:

- **How much:** transcribe the whole work unless the user says otherwise or it's huge, such as a 300-page scanned book or a text over about 100 KB. Then take a coherent extract of the parts that bear on the family, with enough surrounding context, and state its exact extent. Never present an extract as the whole work.
- **What to add,** when the user asks for sources on a subject: each one that contributes something concrete about the family's places, people or times. Leave out duplicates, unless another edition or translation adds evidence.
- **Batches:** put a set of similar records, such as land patents, in one file, with a table row for each and an image or two of those that matter most.
- **Languages:** keep the original-language file and put an English translation beside it, like the existing `-de`/`-en` and `-ru`/`-en` pairs.
- **Verification:** check against the source pages, not another rendering of the same OCR, and say in the front matter what's missing. Reread the front matter last.

In the review comment, list the sources added, ranked by usefulness:

| # | Source | What it adds | Evidence | Limits |
|---|--------|--------------|----------|--------|
| 1 | `sofiental-births-deaths-1862-1885.md`, 1862–1885 | Son Daniel's birth in Sofiental, indexed 11 May 1862, puts the family there by that date: a latest date for the move, not the move itself | Direct family, index | Not the original register; dates not calendar-converted; some years missing |

Treat an original and its translation as one source. Add leads that are still blocked or unread, notable sources you rejected and why, and the image table that `research/AGENTS.md` requires.

## 9. Chapter dossiers

Chapter dossiers (`research/chapterNN-<topic>-research-dossier.md`) are private working notes for the novel. Git ignores them, so they exist only in the original checkout. They are not the public articles in `research/dossiers/`.

- **Read one only when the user names it or asks you to prepare that chapter.** This section is your permission then, under the root `AGENTS.md` rules on git-ignored files. Its findings are leads: check them at their sources, and never cite, quote or mention the dossier in public work.
- **When preparing a chapter,** put lasting findings about a person, place, event or topic in its article, and keep in the dossier only what serves the chapter, such as scene details and options. Skim the published chapters for context, never as evidence.
- **Update a dossier by adding a dated section.** Open it with the earlier conclusions it overturns, and mark each of those in place, such as `[Superseded 2026-11-15: see "Land tenure" below]`. Organize by question, cite each finding to a file and section, and mark it **established**, **ruled out**, **the source's own claim**, **inference** or **unresolved**. Recording what's ruled out keeps a disproven detail from creeping back into the chapter.
- Confirm a new dossier's name with `git check-ignore`. It won't reach the pull request, so follow the root `AGENTS.md` on keeping ignored files.
