---
paths:
  - "website/history/*.md"
  - ".claude/worktrees/*/website/history/*.md"
---

# Encyclopedia articles

You have opened an article of the encyclopedia. Before changing one, read [the article guide](../../docs/history.md) in full from the task's worktree, unless you already have in this session. The `write-article` skill lists the steps.

- Merging the file publishes it. Keep drafts and notes outside `website/`.
- Say who did what, and let the footnote name the source.
- Qualify only the unresolved detail. A missing record alone doesn't call for “probably.”
- Link each reference to the source itself, then to our copies.
- Afterward, run `php scripts/check-articles.php` and do the editorial review on the rendered page.
