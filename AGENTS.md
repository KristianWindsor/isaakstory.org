# CLAUDE.md

The guiding rule in this repo is **never lose the user's data**, and that includes the before/after diff of your changes. Subdirectory `CLAUDE.md` files add more rules for their own areas.

## Project

IsaakStory.org researches the German Lutheran Isaak family’s migration from Prussia through Poland and Bessarabia to the Dakotas, focusing on the lineage from Karl Isaak (born 1796) to Allegra McBirney (born 1927). The repository contains transcribed historical sources and a historical novel based on that research.

- `research/` holds the sources, organized by the era the family lived in each place. Its rules are in `research/CLAUDE.md`.
- `website/story/chapterNN-slug.md` holds the novel's chapters. `website/index.php` publishes every `chapter*.md` there, and each filename is a public URL, so renaming a chapter needs an entry in `website/redirects.php`.
- Drafts and outlines sit beside the chapters under git-ignored names, like `chapter10-outline-v2.md` or `chapter10-the-contract--v2--notes.md`. Don't add a trailing `_` to new files' names.
- `.claude/skills/` holds the project's skills.
- To run the site locally: `php -S localhost:8000 -t website`.

## Git

- Never run `git commit` or `git push` unless explicitly asked. Pushing to `main` deploys the live site (unless only `research/` changed).
- Never discard, unstage, or rewrite existing work (`git checkout -- <path>`, `restore`, `reset`, `stash`, `clean`, `rebase`, `add -f`) without explicit permission.
- Before editing a file, check `git status --short` for it. After editing, stage it with `git add -- <path>` **only if it was clean before your edit, or you created it**. If it already had changes (staged or unstaged), leave the index alone, so the user can still diff your changes against their version.
- Recheck the status right before staging, in case the user staged something in the meantime. Stage files individually. Never use `git add .` or `git add -A`.
- When a piece of work is wrapping up and there are staged changes, review them (`git diff --cached`) and suggest a commit message: 3 options for the title, then one body. Each title is at most 50 characters, and shorter is better: it names the change as a whole. The body is a handful of brief bullets covering only the changes that matter, usually one bullet point per file. Leave out minor changes and implementation details.
- Commits and their messages must look written by the user alone. Never add a `Co-Authored-By` line or any other mention of Claude or AI.

## Git-ignored files: don't read them

The repo is full of git-ignored clutter: old drafts, PDFs, and scratch copies. Most of these files are stale or superseded, so keep them out of your context.

- Decide whether a file is ignored by asking Git, not by its filename. Run `git check-ignore -v <path>` if unsure. Ignored paths include anything ending in `_` (e.g. `compiled_notes_/`), `delme/`, and chapter outlines and drafts like `chapter10-outline-v2.md` and `chapter10-the-contract--v2--opus55-decisions.md`.
- Leave ignored files out of searches and reading. Use searches that respect `.gitignore`, or `git ls-files` and `git grep`. Don't break this rule just because a filename looks relevant.
- Exceptions: a file the user names, a file a skill or instruction points you to, or a file you created in this session. If an ignored file still looks important, ask before reading it. This should be rare.
- **Untracked** (but not ignored) files are fine to read. Treat them as new and unconfirmed, not final.

## Deleting, renaming, overwriting

- Don't delete, rename, move, or overwrite existing files or directories unless explicitly asked, especially untracked or ignored ones, which have no backup. Tracked files are the exception: use your judgment, as long as everything affected is committed and no uncommitted work would be lost.
- When moving files, never overwrite an existing file at the destination. Use `git mv` for tracked files.
- When asked to retire files, prefer moving them into a git-ignored folder ending in `_` (e.g. `chapter10-rough-drafts_/`) over deleting them. Check that the folder really is ignored.
