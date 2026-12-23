# AGENTS.md

Shared instructions for Claude Code and Codex. Each `CLAUDE.md` only imports the `AGENTS.md` beside it, so change rules here.

The guiding rule in this repo is **never lose the user's data**, and that includes the before/after diff of your changes. Subdirectory `AGENTS.md` files add more rules for their own areas.

## Project

IsaakStory.org researches the German Lutheran Isaak family’s migration from Prussia through Poland and Bessarabia to the Dakotas, focusing on the lineage from Karl Isaak (born 1796) to Allegra McBirney (born 1927). The repository contains transcribed historical sources and a historical novel based on that research.

- `research/` holds the sources, organized by the era the family lived in each place. **Before any research work, read `research/AGENTS.md` in full.** For a research session or report, also follow `.claude/skills/research/SKILL.md`.
- `website/story/chapterNN-slug.md` holds the novel's chapters. `website/index.php` publishes every `chapter*.md` there, and each filename is a public URL, so renaming a chapter needs an entry in `website/redirects.php`.
- Drafts and outlines sit beside the chapters under git-ignored names, like `chapter10-outline-v2.md` or `chapter10-the-contract--v2--notes.md`. Don't add a trailing `_` to new files' names.
- `.claude/skills/` holds the project's skills.
- To run the site locally: `php -S localhost:8000 -t website`.

## Workflow

Questions, brainstorming, planning and review requests are read-only by default: answer without changing files.

An explicit assignment (to implement something, run a research session or write a report) follows the steps below. It also authorizes you to commit, push its task branch, and open and update its pull request, so don't ask about each step. Narrower instructions such as "local only" or "no push" win.

1. Work in a clean worktree and branch made for this assignment from the current `origin/main`. The original checkout, which `git worktree list` shows first, is the user's: change nothing in it. If you were started there, create the worktree yourself.
2. Understand the assignment and the existing work it touches.
3. Implement the complete assignment.
4. Test the result. Then have a fresh subagent, one that hasn't seen your reasoning, review the full diff, including new files, against the assignment. Fix what it finds.
5. Stage only the changes that belong to the assignment.
6. Make meaningful commits.
7. Push the task branch.
8. Open a pull request against `main` and post its review comment.
9. Reply with the PR link and a concise summary.

Follow-up changes reuse the same worktree, branch and PR until the user merges it; after that, start a new one. Independent assignments each get their own.

Handle routine Git decisions yourself. Ask only when a genuine ambiguity affects the outcome, a historical identity, privacy, publication rights or the safety of existing work.

The user merges. Never push to `main`, force-push, merge a pull request, enable auto-merge, deploy, or change settings or credentials. Merging deploys the live site unless only `research/` changed.

### Starting, listing and resuming tasks

Run these from the original checkout. Give every assignment a new `<task>` name, such as `gottlieb-isaak-report`; reusing an old one can overwrite its branch.

```sh
# Start with Claude Code
git fetch origin && claude --worktree <task>

# Start with Codex
git fetch origin
git worktree add --no-track -b worktree-<task> .claude/worktrees/<task> origin/main
cd .claude/worktrees/<task> && codex

# List tasks and their PRs
git worktree list
gh pr list

# Resume, with the tool that started it
cd .claude/worktrees/<task>
claude --continue    # or: codex resume --last

# Clean up once the PR is merged (this also deletes the worktree's git-ignored files)
git worktree remove .claude/worktrees/<task>
```

Before exiting, copy out any git-ignored files the agent listed: Claude Code removes a worktree without asking if it has no commits or visible changes. If it does ask, keep the worktree until the PR is merged.

## Git

- Never discard, unstage, or rewrite existing work (`git checkout -- <path>`, `restore`, `reset`, `stash`, `clean`, `rebase`, `add -f`) without explicit permission.
- Check `git status --short` before editing and again right before staging. If it shows changes you didn't make, ask before you overwrite, stage or commit them.
- Stage files individually with `git add -- <path>`. Never use `git add .`, `git add -A` or `git commit -a`. Read `git diff --cached` before each commit.

## Commits and pull requests

- Choose one good message yourself; don't offer alternatives. The title is a concise imperative of at most 50 characters, like `Add 1880 census with August and Gottlieb Isaak`. The body is two to five bullets on the significant changes.
- Use several commits when that helps the review, such as a raw transcription first and its corrections second.
- Write the PR title and description as the final squash commit message for `main`: same rules, nothing extra.
- Commits and PR descriptions must look written by the user alone. Never add a `Co-Authored-By` line or any other mention of Claude or AI.
- Everything else the user needs goes in one PR comment headed `## Review guide`. Keep it short enough to read in a few minutes, with long tables folded into `<details>`. It covers:
  - what changed and why, and what to open first
  - important decisions or assumptions, and anything that deserves particular attention
  - the tests and checks you actually ran, and any that failed or are incomplete
  - what the user needs to decide before merging
- When the PR changes, update its description and edit that same comment. Find it by its heading, not with `gh pr comment --edit-last`: you post from the user's account, so the last comment may be the user's own. Link files by full GitHub URL, because relative links break in comments.
- Never invent test results, provenance or review findings.
- The repository is public, and so is everything you push or post, including intermediate commits. Before pushing, read every outgoing commit (`git log -p origin/main..HEAD`) for unrelated changes, credentials, private details (especially about living people) and anything that may not be published.

## Git-ignored files: don't read them

The repo is full of git-ignored clutter: old drafts, PDFs, and scratch copies. Most of these files are stale or superseded, so keep them out of your context.

- Decide whether a file is ignored by asking Git, not by its filename. Run `git check-ignore -v <path>` if unsure. Ignored paths include anything ending in `_` (e.g. `compiled_notes_/`), `delme/`, and chapter outlines and drafts like `chapter10-outline-v2.md` and `chapter10-the-contract--v2--opus55-decisions.md`.
- Leave ignored files out of searches and reading. Use searches that respect `.gitignore`, or `git ls-files` and `git grep`. Don't break this rule just because a filename looks relevant.
- Exceptions: a file the user names, a file a skill or instruction points you to, or a file you created in this session. If an ignored file still looks important, ask before reading it. This should be rare.
- **Untracked** (but not ignored) files are fine to read. Treat them as new and unconfirmed, not final.
- **A new worktree has none of the ignored files.** They stay in the original checkout. When an exception applies, read the file there; to change it, edit a copy in your worktree. Ignored files never reach a PR, and removing a worktree deletes them without warning. If you leave any in one, end your reply with their full paths and a command that copies them to the original checkout, under a new name where one is already taken.

## Deleting, renaming, overwriting

- Don't delete, rename, move, or overwrite existing files or directories unless explicitly asked, especially untracked or ignored ones, which have no backup. Tracked files are the exception: use your judgment, as long as everything affected is committed and no uncommitted work would be lost.
- When moving files, never overwrite an existing file at the destination. Use `git mv` for tracked files.
- When asked to retire files, prefer moving them into a git-ignored folder ending in `_` (e.g. `chapter10-rough-drafts_/`) over deleting them. Check that the folder really is ignored.
