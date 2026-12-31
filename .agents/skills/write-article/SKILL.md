---
name: write-article
description: "Write or revise an article in the IsaakStory.org encyclopedia: a biography, place, business, event, ship or topic in website/history/. Use whenever a task adds or changes a file there, including when research ends in a new or corrected article."
---

# Write an encyclopedia article

Read the [article guide](../../../docs/history.md) in full, from the task's worktree, before you draft or change anything. [Gottlieb Isaak](../../../website/history/gottlieb-isaak-1834.md) shows most of the format in use.

1. [Choose a subject](../../../docs/history.md#choosing-a-subject) that a reader would look up in its own right. The scope of a dossier or an assignment isn't a subject.
2. Write from the records, as [Tell what happened](../../../docs/history.md#tell-what-happened) says: who did what, with only the unresolved detail qualified and the sources in the footnotes.
3. Give each reference a link to the source itself, then our copies. Show a photograph beside the passage that discusses it. [Links, references and pictures](../../../docs/history.md#links-references-and-pictures) has the format.
4. Run `php scripts/check-articles.php`. It also lists the hedges in the articles your branch changes. Drop each one unless that detail really is unresolved.
5. Do the [editorial review](../../../docs/history.md#editorial-review) on the rendered page, separately from checking the evidence.
6. Finish as the [root workflow](../../../AGENTS.md#workflow) says. Merging publishes the article, so run `scripts/preview.sh` and start your reply with the article's link.

New findings go in a dossier first. Use the `research` skill for that, and keep the reasoning and doubts there.
