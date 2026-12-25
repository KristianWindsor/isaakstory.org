---
name: insert-chapter
description: Insert a new chapter into the IsaakStory.org book, shifting every later chapter up one. Use whenever the user wants to add, insert, or finalize a new chapter in website/story, or renumber chapters.
---

# Insert a chapter

Inserting chapter N, working in `website/story/`:

1. **Archive drafts.** Move the new chapter's old versions and outlines to `delme/` (gitignored). `index.php` publishes every `chapter*.md` in this directory, so anything else left here must have a git-ignored name, like an outline (`chapterNN-outline*.md`) or a versioned draft (`*--vN--*.md`). That keeps it out of commits and off the live site. If the user wants a draft kept in place, confirm with `git check-ignore` that its name is ignored.
2. **Shift chapters.** `git mv` each chapter from N upward to the next number, highest first so names don't collide.
3. **Update headings.** Change line 1 of each shifted file (`## Chapter Ten` → `## Chapter Eleven`).
4. **Add the new chapter** as `chapterNN-title-slug.md`, with `## Chapter N` on line 1 and `# Title` on line 3.
5. **Update `website/redirects.php`.** For each shifted chapter, point its existing entries at the new slug and add the slug it just vacated. Keep the map flat, with every old URL pointing directly at the current one.
6. **Check.** Run `php -l website/redirects.php`. Confirm every redirect target exists and that no redirect key is a live chapter slug, since redirects are checked first and would hide the page. Then run the site with `php -S localhost:8000 -t website` and confirm the chapter order and an old URL's redirect.
7. **Stage only these files.** Other untracked work may be in the tree, so avoid `git add -A`. Don't commit unless asked.
