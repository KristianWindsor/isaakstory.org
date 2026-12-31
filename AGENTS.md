# AGENTS.md

Shared instructions for Claude Code and Codex. Each `CLAUDE.md` only imports the `AGENTS.md` beside it, so change rules here.

The guiding rule in this repo is **never lose the user's data**, and that includes the before/after diff of your changes. Subdirectory `AGENTS.md` files add more rules for their own areas.

## Project

IsaakStory.org researches the German Lutheran Isaak family’s migration from Prussia through Poland and Bessarabia to the Dakotas, focusing on the lineage from Karl Isaak (born 1796) to Allegra McBirney (born 1927). The historical research is the main project. The novel draws on it.

- **Across the encyclopedia, tree, maps and tours**, state a conclusion plainly when a reliable record or several clues clearly favor it, even if another explanation remains possible. No single document has to spell it out. Qualify only the unresolved detail. For example, name a family's house even if its move-in date is unknown. Keep the reasoning, remaining doubts and guesses in the dossier.
- **A new page** isn’t finished until visitors can find it. In the same PR, link it from the homepage and make sure it’s in `/sitemap.xml`, following [Add a page](docs/addresses.md#add-a-page). If the assignment says to leave the homepage alone, tell the user in your final reply that nothing links to the page yet. Chapters and articles are listed on their own index pages instead.
- Don't add a trailing `_` to new files' names, because Git ignores them. Chapter drafts and outlines have [ignored names of their own](docs/novel.md#save-private-work).

### Map

Find what you are about to change. Read the sections of its guide that apply to the task, from the task's worktree, or the ones that its skill names. Where a row says “in full”, read all of it.

| To work on | Files | Read first |
|---|---|---|
| **Research.** An assignment extends a tracked dossier and preserves selected sources | `research/dossiers/`, `research/sources/` | [Evidence rules](research/AGENTS.md), then [procedure](research/PROCEDURE.md), in full and one at a time. Skill: `research` |
| **Encyclopedia.** Merging an article publishes it | `website/history/<slug>.md` | [Article guide](docs/history.md), in full. Skill: `write-article` |
| **Novel.** Historical fiction: research leaves its prose alone unless the user asks for [corrections](docs/novel.md#correct-a-historical-error) | `website/novel/chapterNN-slug.md` | [Novel guide](docs/novel.md), [revision guide](docs/revising-chapters.md). Skills: `outline-chapter`, `write-chapter` |
| **3D town of Eureka** and its guided tour | `website/eureka/` | [Town guide](docs/eureka.md). Skill: `edit-tour` |
| **Family tree** | `website/family-tree/` | [Tree guide](docs/family-tree.md), [family connections](docs/family-connections.md) |
| **Border map** | `website/borders/` | [Border map guide](docs/borders.md) |
| **1880 county map** | `website/dakota/` | [County map guide](docs/dakota.md) |
| **Migration globe** | `website/globe/` | [Globe guide](docs/globe.md) |
| **Homepage** and the About page | `website/index.php`, `website/home/`, `website/about/` | [Homepage guide](docs/homepage.md) |
| **Addresses** of new, renamed and removed pages | `website/redirects.php`, `scripts/old-urls.txt` | [Keeping old links working](docs/addresses.md) |
| **Photographs** and how files reach the browser | `website/img/`, `website/lib/assets.php` | [How the site loads quickly](docs/loading.md) |
| **Checks and deployment** | `scripts/`, `Dockerfile`, `.github/workflows/`, `k8s/` | [Checks and deployment](docs/deployment.md) |
| **Tasks and worktrees** | `.claude/worktrees/<task>/` | [Tasks and worktrees](docs/tasks.md) |
| **These instructions** | `AGENTS.md`, `docs/`, skills, rules and hooks | [Changing the instructions](docs/instructions.md) |

- To run the site locally: `php -S localhost:8000 -t website website/index.php`.
- To check it: `scripts/check.sh`. Every pull request runs the same command as `PR check`. A failure often names what else the change requires, such as a homepage link, a redirect or the second copy of a skill.

## Workflow

Ordinary questions, brainstorming, planning and review requests are read-only by default. Keep investigations and source searches in chat unless the user explicitly asks to run a research session or save the findings. Honor requests for a chat-only answer.

An explicit assignment (to implement something, write a new chapter, conduct research or preserve a source) follows the steps below. It also authorizes you to commit, push its task branch, and open and update its pull request, so don't ask about each step. Narrower instructions such as "local only" or "no push" win.

**One task, one pull request.** When the user asks for feedback or improvements on a task that already has an open PR, iterate on that PR, however big the change is and whichever session opened it. Never open a second PR for the same task. Open a new one only for an independent assignment, or for a follow-up after the user has merged the old PR.

1. Run `gh pr list`. If the task already has an open PR, continue from the latest commit on its branch, in that branch's worktree if it has one. Otherwise, make a clean worktree and branch for the assignment from the current `origin/main`. The original checkout, which `git worktree list` shows first, is the user's: change nothing in it. If you were started there, run `git status --short` to see the user's uncommitted work, then go to the worktree, creating it yourself if needed, and read its `AGENTS.md` in full. The copy loaded at the start of your session comes from the original checkout and is often out of date.
2. Understand the assignment and the existing work it touches. Any uncommitted work of the user's exists only in the original checkout, so look there too, read-only. If something there matters, tell the user in your reply, but keep it out of the PR unless asked.
3. Implement the complete assignment.
4. Test the result and [review the changes](#reviewing-changes) against the assignment. Run `scripts/check.sh` once on the finished change, and again only if a later fix could affect what it checks. Fix what the review finds.
   - Never wait for a background task with a fixed `sleep`. You hear when it finishes, so carry on with other work.
   - To change the tour of the 3D town, use the `edit-tour` skill. Its scripts measure every move in seconds, so film only the moves that changed.
5. Stage only the changes that belong to the assignment.
6. Make meaningful commits.
7. Push the task branch.
8. If the task already has a PR, update its description and review comment. Otherwise, open one against `main` and post its review comment.
9. If anything on the site changed, however small, run `scripts/preview.sh` to [start a local preview](#previewing-a-change).
10. Reply with the preview link first, then the PR link and a concise summary. A reply about a site change is incomplete without a preview link that the user can click, and that includes every follow-up.

Handle routine Git decisions yourself. Unless the user asks, leave unrelated PRs alone, including test merges and conflict checks. Ask only when a genuine ambiguity affects the outcome, a historical identity, privacy, publication rights or the safety of existing work.

The user merges. Never push to `main`, force-push, merge a pull request, enable auto-merge, deploy, or change settings or credentials. Merging deploys the live site if the PR changes `website/`, the `Dockerfile` or another path listed in `.github/workflows/build-and-deploy.yml`. If the image starts using a new file, add it to that list in the same PR (see `docs/deployment.md`). `scripts/check.sh` fails if the image copies a file that the list leaves out.

### Reviewing changes

**Review the full diff once per PR**, including new files. Start as soon as the assignment is complete and finish before opening the PR.

- Use one fresh subagent who hasn't seen your reasoning for historical research, a new photograph or scene, changes to the 3D town's engine or camera, new tools that rewrite files, and anything else that could lose or corrupt data. Keep testing and drafting the PR while the review runs.
- Review everything else yourself, including routine changes to the tour (its order, years, crossings and connecting text). Do the same if no subagent is available. Mention self-review in the review guide.
- **Review follow-ups yourself**, including fixes before the PR opens, responses to feedback and merges from `main`. Check only what changed since the last review. Compare conflict resolutions with both sides. Request another independent review only if a follow-up adds substantial new research or introduces a significant risk of data loss or corruption. Limit it to those changes.
- Give each new or revised encyclopedia article a separate [editorial review](docs/history.md#editorial-review) before opening or updating the PR. Do this yourself or include it in the same reviewer's assignment. Only repeat it for articles changed since that pass.

The [publication checks](#commits-and-pull-requests) still apply before every push or post.

### Worktrees

Every assignment gets its own worktree and branch, made from the original checkout with a new `<task>` name:

```sh
git fetch origin
git worktree add --no-track -b worktree-<task> .claude/worktrees/<task> origin/main
```

[Tasks and worktrees](docs/tasks.md) has the commands to continue a PR whose branch has no worktree, to list and resume tasks and to clean up after a merge. Never remove a worktree before [its check](docs/tasks.md#remove-a-worktree): removal deletes untracked and ignored files without warning. If Claude Code offers to remove a worktree on exit, always keep it.

### Previewing a change

After every change to the site, however small, run `scripts/preview.sh` in the task's worktree and put the link it prints first in your reply. It starts the preview unless one is running, on port 8000 plus the PR number, and checks that the changed pages load.

- To send the user to a particular view, pass its address: `scripts/preview.sh '/eureka/#1893/store'`.
- Keep the server running when you finish. Run the command again after every follow-up change: it checks the pages and gives that reply its link.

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
  - important decisions, assumptions and historical inferences, and anything that deserves particular attention
  - the tests and checks you actually ran, and any that failed or are incomplete
  - what the user needs to decide before merging
- When the PR changes, update its description and edit that same comment. Find it by its heading, not with `gh pr comment --edit-last`: you post from the user's account, so the last comment may be the user's own. Link files by full GitHub URL, because relative links break in comments.
- Never invent test results, provenance or review findings.
- The repository is public, and so is everything you push or post: every commit, PR description, comment, research report, screenshot and attachment. Before each push or post, check all of it (for commits, `git log -p origin/main..HEAD`) for unrelated changes, credentials, private details (especially about living people), local file paths and anything that may not be published. Keep sensitive findings, local paths and any mention of the user's uncommitted or git-ignored files in the private conversation.

## Git-ignored files: don't read them

The repo is full of git-ignored clutter: old drafts, PDFs, and scratch copies. Most of these files are stale or superseded, so keep them out of your context.

- Decide whether a file is ignored by asking Git, not by its filename. Run `git check-ignore -v <path>` if unsure. Ignored paths include anything ending in `_` (e.g. `compiled_notes_/`), `delme/`, and chapter outlines and drafts like `chapter10-outline-v2.md` and `chapter10-the-contract--v2--opus55-decisions.md`.
- Leave ignored files out of searches and reading. Use searches that respect `.gitignore`, or `git ls-files` and `git grep`. Don't break this rule just because a filename looks relevant.
- Exceptions: a file the user names, a file a skill or instruction points you to, or a file you created in this session. If an ignored file still looks important, ask before reading it. This should be rare.
- **Untracked** (but not ignored) files are fine to read. Treat them as new and unconfirmed, not final.
- **A new worktree has none of the ignored files.** They stay in the original checkout. When an exception applies, read the file there; to change it, edit a copy in your worktree. Ignored files never reach a PR, and removing a worktree deletes them without warning. As soon as you create one worth keeping, list it in an untracked `KEEP.md` in the worktree, so that Git refuses to remove the worktree and Claude Code asks first. End your reply with the files' full paths and a command that copies them to the original checkout, under a new name where one is already taken.

## Deleting, renaming, overwriting

- Don't delete, rename, move, or overwrite existing files or directories unless explicitly asked, especially untracked or ignored ones, which have no backup. Tracked files are the exception: use your judgment, as long as everything affected is committed and no uncommitted work would be lost.
- When moving files, never overwrite an existing file at the destination. Use `git mv` for tracked files.
- When asked to retire files, prefer moving them into a git-ignored folder ending in `_` (e.g. `chapter10-rough-drafts_/`) over deleting them. Check that the folder really is ignored.
