# Working on the novel

Follow the [root workflow](../AGENTS.md#workflow). Match the request to the work. A chapter number can change after an insertion, so check the title, period and family against the [published chapters](../website/novel/) before choosing a file.

| Request | Result |
| --- | --- |
| Brainstorm, plan, critique or compare | Discuss in chat. For a critique, identify passages, their effect and the most useful edits. |
| Write or save an outline | A private [outline](#outline-a-chapter). |
| Write or draft a new chapter, including “write it” after planning one | [Write the full chapter and open a PR](#write-a-new-chapter). |
| Write a scene, make a private draft or revise existing prose | A [private version and decisions file](#save-private-work) by default. For requested edits to an open chapter PR, update that PR. |
| Research a chapter or check the history | Follow the [research procedure](../research/PROCEDURE.md). Save findings in a subject dossier only for a research assignment. |
| Put a selected version in the book, insert, rename or renumber | [Finalize the chapter](#finalize-a-chapter) through the usual PR workflow. The user merges. |

## Correct a historical error

The burden of proof is on the correction. When the user asks for one, identify the exact claim and the record and passage that rule it out. Plausible scenes, dialogue and gestures need no documentary proof. If the records are silent, disagree or suggest another possibility, keep the author's words without adding hedges. Flag material doubts outside the novel.

Make the smallest correction that works. If a marriage record gives a different town, change the town and keep the prayer house, the weather and the dialogue unless the evidence rules them out too. Follow the correction into other lines only where leaving them would create a contradiction. In a PR, compare the result with `main`, undo incidental rewrites from the task and point to the evidence in the review guide. Save broader revisions for an explicit writing request.

## Write a new chapter

“Write this new chapter” authorizes the whole job, from planning through a public pull request. Honor narrower instructions first. “In chat” means no files. “Private draft only” or “no PR” means keep the work local. Stop at an outline or wait for feedback only if the user asks for that.

1. **Choose the chapter.** Use the conversation, the user's brief, any matching outline and the surrounding chapters to infer the subject and placement. Choose a title, viewpoint, span and length. For a new chapter between two others, plan an insertion that preserves both. Append a continuation at the end.
2. **[Prepare](#prepare-a-chapter) and plan.** Check the evidence. If there is no outline, sketch the scenes yourself. Settle open questions using the user's preferences, the records and your judgment. If the user requested an outline too, [save it privately](#outline-a-chapter). Continue straight to prose.
3. **[Write and revise](#draft-or-revise) the complete chapter.** Carry the story through its ending. Check it against the records, adjacent chapters and [revision guide](revising-chapters.md). Keep the decisions and working notes private.
4. **[Finalize](#finalize-a-chapter) in the same assignment.** Put the finished chapter in the tracked book, check the site and review the diff. Commit, push the task branch and open or update the PR against `main` with its review guide. Explain significant editorial choices and uncertainties safe to share there. Return the PR link. The user reviews and merges.

Make routine decisions yourself, including when several creative choices would work. Ask only if a [genuine ambiguity](../AGENTS.md#workflow) remains after checking the context and you cannot safely proceed, such as which of two real people the chapter is about.

## Prepare a chapter

For a narrow edit or critique, start with the passage and just enough surrounding text to judge it. Skip private materials and historical investigation unless the request or the proposed change needs them.

- **Find the right text.** Use the user's chosen version and feedback first. For continuity, read the current chapter if there is one, the nearest two or three earlier chapters closely, and the next one for what belongs there. Look farther back for returning people, promises, possessions and phrases. Check what was actually said, to whom and where. A scene in an earlier chapter establishes continuity, never historical proof.
- **Use the evidence.** Before research, read the [evidence rules](../research/AGENTS.md) and [procedure](../research/PROCEDURE.md) in full, separately. Look under [research/dossiers/](../research/dossiers/) by person, place, event and topic. Trace important details and quotations to the [records](../research/sources/). Read the family's own account for the period in full, including [Gottlieb's autobiography](../research/sources/dakota/gottlieb-isaak-1834-1921-autobiography.md) for his chapters. Separate recollection from contemporary records, and the writer's words from a translator's or editor's additions. Preserve the ancestor's wording where the scene depends on it.
- **Protect real people.** Check generations, namesakes, ages, relationships and who was alive and present. A local custom establishes a possibility. A name in a register gives no license to invent a relative, a death, a betrayal or a villain. Prefer an unnamed or clearly invented minor character for an invented role. Check proposed names against the collection. Keep conflicting accounts visible in the notes.
- **Fill gaps as you go.** Honor the user's decisions and any keep-out list. If a dossier is missing or incomplete, check the underlying records directly. Use supported events as the basis for scenes. Dialogue, thoughts, gestures and everyday details can be imagined where the records leave room. Record uncertainties and inventions privately. A separate research assignment is unnecessary for routine fact-checking.

### Private inputs

For preparation and writing, the chapter skills point only to the matching `website/novel/chapterNN-outline*` and [private chapter notes](../research/PROCEDURE.md#8-chapter-work) at `research/chapterNN-<topic>-research-dossier.md`. When asked to revise or insert an existing draft, use the version identified by the request and its matching decisions file. Read these in the task worktree or, if absent, read-only in the original checkout. Treat any historical claims as leads.

For an unspecified outline, prefer the latest matching numbered version and say which one you used. Include older `.md_` names in version checks. Ask which existing draft to use only if the request and context leave a material ambiguity. Leave unrelated versions and archives alone. Follow the [ignored-file rules](../AGENTS.md#git-ignored-files-dont-read-them) throughout.

## Outline a chapter

Start with what the viewpoint character wants and the moment that might change it. Use [the revision questions](revising-chapters.md) to choose what needs a scene.

For brainstorming or a standalone outline, offer a few genuinely different directions if the choice is open. Vary the viewpoint, span or central encounter. Give each a working title, opening and ending, what to show or compress and how much invention it needs. Recommend one and explain why. A request for options ends there. For an outline alone, let the user settle major choices before saving unless they delegated those decisions. When asked to write the chapter too, choose a direction and [continue through the PR](#write-a-new-chapter) unless the user asked to pause.

For a requested outline, record the following in a [new private version](#save-private-work).

- Give the title, viewpoint, opening place and date, time span, intended length and chosen direction. Record decisions already made and alternatives set aside.
- For each scene, give the setting, immediate want, obstacle, action, what changes for the character and the reader, and any continuity to carry forward. Include sensory details that matter to the action. Mark each historical detail with a file and passage, and distinguish inference, invention and unresolved claims. Quote an ancestor where the wording matters.
- Put open choices in a **Decisions before drafting** table with options, evidence and a recommendation. List **Keep out** items with reasons, including contradictions, anachronisms and rejected ideas. Flag research questions that could change the scene.

Report the direction, choices still open and any gaps. Leave prose for `write-chapter`.

## Draft or revise

1. **Choose the scope.** For a first draft, work from the plan. For a revision, compare the selected text, its decisions and the requested changes. Identify what to keep verbatim. Preserve unaffected prose in a polish. Rebuild scenes only when the brief calls for it. For a review alone, give editorial findings in chat and stop.
2. **Settle open choices.** Use any outline recommendations where the user has left the choice to you. Record the choice and reason before drafting. Flag conflicts with new evidence or a prior decision.
3. **Write and reread.** Use [the revision guide](revising-chapters.md) on the plan, then on the complete chapter. Match the neighboring chapters' voice and the requested length. Reread across each cut. Compare the final text with the input and feedback for lost lines, unintended changes and details left over from a discarded scene.
4. **Check the decisions file against the finished prose.** Identify the base and outline, decisions retained or changed and why, departures and unresolved questions. By scene, account for every invention and unverified detail, including those inherited from the outline. Include names, weather, prices, procedures and dialogue that asserts facts. Give a source and passage for new supported details. Remove stale claims from the new notes. Flag consequences for adjacent chapters without silently editing them.

Use `## Chapter Ten` on line 1 (spell out the number), `# Title` on line 3, then `Place, Region — Month Year` and `---`, with blank lines between. Use the opening place and date. Keep editorial notes and citations out of the chapter, including HTML comments.

For a chapter PR, [finalize the prose](#finalize-a-chapter) and [save the decisions privately](#save-private-work). For a private version, save both files privately. For chat-only requests, keep everything in the reply. Report the base, word count, main choices and remaining uncertainties in chat.

## Save private work

Save under `website/novel/` in the task worktree. Check filenames in both checkouts, including any left behind by the directory move. Choose one higher than the highest existing version for that chapter, even if the title changed. Number outlines separately. Use v1 for a new draft or at least v2 if a prior chapter text exists. Use a short model tag and the same version for the prose and notes.

- `chapterNN-outline-vV.md`
- `chapterNN-title-slug--vV--MODEL-first-version.md` or `chapterNN-title-slug--vV--MODEL-revision.md`
- `chapterNN-title-slug--vV--MODEL-decisions.md`

Confirm each name with `git check-ignore -v` before writing. Preserve prior files. Immediately list each new file in an untracked `KEEP.md` at the worktree root. Follow the [root instructions](../AGENTS.md#git-ignored-files-dont-read-them) for full paths and non-overwriting copy commands in the reply.

Keep these private files out of commits and PRs. Git ignores these names, but the local PHP server lists `chapter*.md` from disk and can serve files directly. Run site checks before creating private copies or in a clean copy of the tracked site. Review private outputs directly against the request and any earlier version.

## Finalize a chapter

If the worktree also contains private `chapter*.md` files, PHP will pick them up. Preview and test in a clean copy of the proposed tracked site, including the changes under review. Leave private files in place.

1. Identify the requested change and target number. Check for collisions with files and redirects before changing anything. Use the finished text for a newly written chapter or the user's selected version for an existing draft. For a rename or renumbering alone, preserve the published prose. Leave private versions and notes alone.
2. Use `website/novel/chapterNN-title-slug.md` with a zero-padded number and lowercase words separated by single hyphens. Confirm Git will track it. Only an insertion shifts later chapters up. Use `git mv` for tracked renames, highest number first when shifting up. Update each affected spelled-out heading. Check the title and order, then update links to renamed files, including the examples in the revision guide and the names under `novel` in [encyclopedia articles](history.md#optional-details). Add a new chapter to the articles on its history.
3. Update [redirects](../website/redirects.php) for each changed slug. Map both `chapterNN-old-title` and `novel/chapterNN-old-title` to the bare new slug. Retarget existing aliases directly. The [router](../website/index.php) handles unchanged slugs. Preserve intentional `null` entries (410). No key may shadow a live path, and every destination must exist.
4. Preview the index, navigation and old URLs using the [root commands](../AGENTS.md#project). Run `scripts/check.sh`. For a new chapter, use a temporary copy of the Git index for this first check. Set `GIT_INDEX_FILE` to that copy for both `git add -- <new-chapter>` and the check. Otherwise PHP sees the new chapter but the check's `git ls-files` skips it.
5. Follow the [review and delivery rules](../AGENTS.md#workflow). Review the complete diff including new files, stage the intended changes individually in the real index and repeat the check on the proposed site. Submit the chapter and necessary order, link and redirect changes through the PR.
