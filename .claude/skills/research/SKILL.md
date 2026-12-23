---
name: research
description: Run a research session for the IsaakStory.org collection. Start from a small piece of family history, find every historical source that can expand on it, transcribe the good ones into research/, and report a ranked table of what was added. Use whenever the user wants to research a place, event, person, custom or period for the book, expand a small family-history clue, prepare the research for a new chapter, find more sources about something, or says "research session", even if they don't name a chapter or this skill.
---

# Research session

The book has to be meticulously accurate, but the family's own records are thin. Often a single paragraph covers years of their lives. Gottlieb's autobiography, for example, gives one paragraph to the move from Kulm to Sophiental. A research session starts from a seed like that and finds everything that can expand it: what happened, what remains unknown, and what life in that place and time made possible. The goal is documents worth adding to the collection, not just an answer assembled from search results. A session may prepare a chapter or answer a focused question. It doesn't draft or revise the novel unless asked.

## 1. Understand the seed

- **Read `research/AGENTS.md` first.** Its evidence rules guide the whole session, and its preparation rules govern every file you add.
- **Read the anchor source in full,** before you interpret the event or search for explanations. For Gottlieb Isaak (1834–1921) it is `research/dakota/gottlieb-isaak-1834-1921-autobiography.md`; its folder doesn't limit its relevance. Separate the narrator's own words from later introductions, editorial brackets and translation choices. It is the starting point, not an infallible account: where its dates disagree with other evidence, investigate the discrepancy instead of quietly picking one.
- **Survey the collection.** List its documents with `git ls-files 'research/*.md'`; add `--others --exclude-standard` for untracked ones. Any uncommitted research of the user's exists only in the original checkout, so survey its `research/` folder too, read-only: `rg --files -t md <folder>` lists it and `rg -il -t md 'sophiental|sofiental' <folder>` searches it. (`-t md` skips git-ignored files; `-g '*.md'` doesn't.) Search the collection for the people and places involved, with their spelling variants: `git grep -il --untracked -e sophiental -e sofiental -- research`. Read the front matter (`title`, `place`, `period`, `scope`, `related`) of what turns up, then the relevant sections. That keeps you from re-finding what the collection has and shows you the gaps. If the user supplies files or an inventory, work through it systematically.
- **Skim the published chapters** in `website/story/` that cover the period, as narrative context only, never as historical proof.

Then state the working scope in a few lines: the seed, what the sources already establish, what the user proposes, and the main open questions. Carry on without waiting for approval. Ask only when an ambiguity would change the whole investigation, and keep working on other threads while you wait for an answer or a blocked source.

## 2. Map the questions

Start with the event itself, then the conditions needed to understand it. Choose the branches that fit the request; a narrow question shouldn't turn into a survey of everything.

- **People and chronology:** births, marriages and deaths, neighbors and witnesses, and the earliest and latest documented presence in each place.
- **Places and movement:** each place's names in German, Russian, Ukrainian, Romanian and Polish, plus today's name; its founding, parish and administrative jurisdiction, and state in those years; routes, distance, transport, permissions and season.
- **Causes and institutions:** land, inheritance, tenancy, debts, taxes, contracts, estate owners, village government, the church, and changes in the law.
- **Daily life:** housing, water, soil, crops, tools, livestock, work, wages, prices, food, clothing, weather and customs, where they shed light on the question.
- **Alternative explanations:** evidence that challenges the proposed chronology, motive, identity or practice.

Don't search only for examples that confirm the user's premise. For an inheritance question, for instance, first test whether land was divided at all, separate land from movable property and payouts to heirs, and check that the rule applied to the family's legal status and place.

## 3. Search

- **Search in English and in the languages the sources were written in.** German, Russian, Ukrainian, Polish and Romanian sources often hold the best material about German colonists, and much of it has never been translated. Use historical and modern names and spelling variants. Confirm that a similarly named place is the same settlement by its geography, jurisdiction and neighboring villages.
- **Use whatever finds the evidence fastest.** A village history (Heimatbuch), memoir or scholarly study is often the quickest way to the relevant archive, landlord, statute or date, so use them from the start. Then trace their claims back to the strongest evidence you can reach: parish registers, revision lists, leases and estate papers, court and administrative records, contemporary maps and statistics, newspapers, travel accounts and laws. Search order and evidentiary weight are different things.
- **Where to look:** start with the sites the collection already uses (the `source_url` fields in `research/` list them, and Black Sea German Research has supplied the most), then go beyond them. New evidence comes from archives, libraries, journals and books the collection hasn't used yet. Subscription sites such as Ancestry need the user's account, so ask.
- **Follow citations:** footnotes, bibliographies, cited archives and the other parts of multipart works.
- **Open the actual source.** Search snippets, catalog entries and titles are leads, not evidence of what a source contains. Never invent quotations, page numbers, archive references or links.
- **When a site blocks automated fetches,** try another route before giving up: load the page in a real browser (Chrome or Chromium run locally, or in a Docker container), or find another edition, a mirror or an archived copy. Don't hammer a site or get around logins, paywalls or CAPTCHAs. If nothing works, record the exact title, link and pages you need, and bundle these requests for the user rather than stopping.
- **PDFs and scans:** download them into the scratchpad and extract the text. If a PDF is scanned or its text comes out garbled, extract the page images and read them directly. Read as much as the question needs, including surrounding context, footnotes and bibliography, and check important passages against the page images.

Keep going while new leads still improve the evidence, and stop a thread once searches return duplicates or weak analogies. There is no source quota, and no session finds everything.

## 4. Judge each source

For every serious candidate, pin down:

- **Provenance:** who made it, when, which edition you used, who translated it, and whether it is an original record, an index, a recollection or a synthesis.
- **Fit:** the people, place, period, denomination and legal status it covers. The date it was published is not the date it describes.
- **Contribution:** the exact passage, page or entry that answers a question, and what it adds beyond the collection.
- **Limits:** uncertainty, contradictions, translation problems, hindsight, and dependence on another source.

Apply the evidence rules in `research/AGENTS.md`, and also these:

- An index is not the original register. Several websites or translations repeating one account are not independent corroboration.
- A statute's text doesn't prove it was enforced locally. Check its edition, effective dates, jurisdiction and the people it covered.
- Keep dates, calendars, currencies and measurements as recorded. Label any conversion, and don't quietly treat Julian and Gregorian dates as equal.
- Keep relevance separate from reliability. A contemporary map can matter more than a passing family mention, and a highly relevant speculation is still speculation.

## 5. Add sources to the collection

Follow `research/AGENTS.md` for transcription, translation, front matter, filenames, folders, images and verification, rather than older files or memory. Points specific to a session:

- **Lean toward adding.** Add any source that contributes concretely to this question or to the family's places, people and times; a source that may serve a later chapter earns its place if you can say how. Leave out only duplicates of what the collection already holds and material with no bearing on the family. Add another edition or translation of an existing source when its extra evidence or wording matters.
- **Transcribe the whole work** unless it is huge, such as a 300-page scanned book or a text over about 100 KB. Then consider a coherent extract of the parts that bear on the family, with enough surrounding context and its exact extent stated in the front matter. Follow any explicit request for the full text. Link extracts and full texts through `related`, and never present an extract as the whole work.
- **For a non-English source,** keep the original-language file and add an English translation beside it, as the existing `-ru`/`-en` and `-de`/`-en` pairs do.
- **Verify against the source pages,** not just another rendering of the same OCR. Never present a downloaded PDF, an OCR draft or a partial transcription as a finished addition, and say in the front matter what's missing.
- **Check the front matter last.** When a file is finished, reread its front matter against the rules in `research/AGENTS.md`. Cut summaries of the source, comparisons with other sources, and arguments; they go in the dossier and the report.
- **Submit everything together.** Put all of the session's related, verified, public-safe changes in one pull request, as the root `AGENTS.md` describes.

## 6. Write the dossier (when preparing a chapter)

If the session prepares a chapter, write the synthesis to `research/chapterNN-<topic>-research-dossier.md`, where a later writing session can find it. Dossiers are git-ignored working documents, like the chapter outlines; confirm the name with `git check-ignore`. A new worktree doesn't contain existing ones, so look in the original checkout first, and follow the root `AGENTS.md` on git-ignored files. Source files carry no synthesis beyond their brief front matter; it belongs here and in the report.

If a dossier for that chapter already exists, add a dated section to it rather than rewriting it. Open the section with the earlier conclusions it revises or overturns, and put a short marker beside each of them in the earlier text, such as `[Superseded 2026-11-15: see "Land tenure" below]`, so a later session doesn't treat both as current.

Organize the dossier by question. Cite each finding to a file and section, and mark it **established**, **ruled out**, **the source's own claim**, **inference**, or **unresolved**. Record what the sources rule out as well as what they support or leave open, so a disproven detail doesn't creep back into the chapter. Record conflicts and the evidence that could settle them. Collect the concrete details a scene can use (distances, prices, weather, procedures, sights and smells) without turning them into invented family experiences. Keep it as evidence, not chapter prose.

## 7. Report

If the session produces a pull request, put this report in its review comment, along with what the root `AGENTS.md` asks for there, and use full GitHub URLs instead of the relative links below. That comment is public: check the report first as `AGENTS.md` requires, and keep sensitive findings in the conversation. If there is no pull request, give it in the conversation.

Open with short answers to the user's questions and their limits, cited to files and sections. Then rank the sources you added by usefulness to the question:

| # | Source | What it adds | Evidence | Limits |
|---|--------|--------------|----------|--------|
| 1 | [sofiental-births-deaths-1862-1885.md](research/bessarabia/sofiental-births-deaths-1862-1885.md), BSGR, 1862–1885 | Son Daniel's birth in Sofiental, indexed 11 May 1862, puts the family there by that date: a latest date for the move, not the move itself | Direct family, index | An index, not the original register; dates not calendar-converted; some years missing |

Rank by how directly a source answers the central question, then by its reliability and fit to the place and period. Let the "What it adds" column carry the reasoning, with locators. Treat an original and its translation as one source, mark updates to existing files, and say plainly if nothing was added.

Then, where they apply:

- **Already in the collection:** the most useful existing files for this question; name uncommitted ones only in the conversation.
- **Leads not yet added:** a separately ranked table of blocked, unfinished or uninspected sources, with the link, why each looks relevant (marked provisional if judged from a title or catalog), the blocker, and the next step.
- **Considered and rejected:** notable sources and why (wrong era, place or group), so they aren't chased again.
- **Unresolved:** gaps and contradictions, the records most likely to settle them, and the limits of what this session searched.
- **Images:** the image-selection table that `research/AGENTS.md` requires.

Keep the report selective even after extensive research. Absence from the sources searched never proves something didn't happen.
