# AGENTS.md

Shared instructions for Claude Code and Codex. Each `CLAUDE.md` only imports the `AGENTS.md` beside it, so change rules here.

The guiding rule in this repo is **never lose the user's data**, and that includes the before/after diff of your changes. Subdirectory `AGENTS.md` files add more rules for their own areas.

## Project

IsaakStory.org researches the German Lutheran Isaak family’s migration from Prussia through Poland and Bessarabia to the Dakotas, focusing on the lineage from Karl Isaak (born 1796) to Allegra McBirney (born 1927). The historical research is the main project. The novel draws on it.

- **Before research work**, including source preparation, read [the evidence rules](research/AGENTS.md) and [the procedure](research/PROCEDURE.md) in full. Open them separately to avoid truncated output.
- **Research assignments** create or extend a tracked working dossier in `research/dossiers/`, even for a single question or a chapter. Start with related dossiers, verify findings against the sources and leave enough detail to resume. Preserve selected sources separately in `research/sources/`. The website doesn't publish dossiers, but everything pushed to GitHub is public.
- For [novel work](docs/novel.md), use `outline-chapter` to plan and `write-chapter` to draft, revise, review or finalize a chapter. Use the [revision guide](docs/revising-chapters.md) when planning or editing scenes. Chapter research follows the research procedure above.
- The novel is historical fiction. Leave the prose alone during research unless the user asks for corrections. For [historical corrections](docs/novel.md#correct-a-historical-error), change only what direct evidence contradicts. Preserve plausible inventions and the author's wording.
- “Write this new chapter” means [write the whole chapter and open a PR](docs/novel.md#write-a-new-chapter). Make the editorial choices and proceed without waiting for approval unless the user asks for it. For insertion, replacement, renaming or renumbering alone, go straight to [Finalize a chapter](docs/novel.md#finalize-a-chapter).
- `website/novel/chapterNN-slug.md` holds the novel's chapters. `website/index.php` lists every `chapter*.md` there, even ignored files when serving locally. Published chapters appear at `/novel/<slug>` using the filename without `.md`. If the words after a chapter's number change, [redirect the old ones](docs/addresses.md).
- **Across the encyclopedia, tree, maps and tours**, state a conclusion plainly when a reliable record or several clues clearly favor it, even if another explanation remains possible. No single document has to spell it out. Qualify only the unresolved detail. For example, name a family's house even if its move-in date is unknown. Keep the reasoning, remaining doubts and guesses in the dossier.
- **Before writing or revising an encyclopedia article**, read [the article guide](docs/history.md). Choose a subject readers would look up in its own right. Tell what happened in the text and cite the original sources in the notes, with our copies second. Merging `website/history/<slug>.md` publishes it, so add only finished, reviewed articles.
- Drafts and outlines sit beside the chapters under git-ignored names, like `chapter10-outline-v2.md` or `chapter10-the-contract--v2--notes.md`. Don't add a trailing `_` to new files' names.
- Keep each shared `SKILL.md` identical in `.claude/skills/` (Claude Code) and `.agents/skills/` (Codex). Both sets point to the same [research](research/PROCEDURE.md), [novel](docs/novel.md) and [tour](docs/eureka.md#change-the-tour) instructions.
- **A new page** isn’t finished until visitors can find it. In the same PR, link it from the homepage and make sure it’s in `/sitemap.xml`, following [Add a page](docs/addresses.md#add-a-page). If the assignment says to leave the homepage alone, tell the user in your final reply that nothing links to the page yet. Chapters and articles are listed on their own index pages instead.
- To run the site locally: `php -S localhost:8000 -t website website/index.php`.
- To check it: `scripts/check.sh`. Every pull request runs the same command as `PR check`.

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
9. If anything on the site changed, however small, [start a local preview](#previewing-a-change).
10. Reply with the preview link first, then the PR link and a concise summary. A reply about a site change is incomplete without a preview link that the user can click, and that includes every follow-up.

Handle routine Git decisions yourself. Unless the user asks, leave unrelated PRs alone, including test merges and conflict checks. Ask only when a genuine ambiguity affects the outcome, a historical identity, privacy, publication rights or the safety of existing work.

The user merges. Never push to `main`, force-push, merge a pull request, enable auto-merge, deploy, or change settings or credentials. Merging deploys the live site if the PR changes `website/`, the `Dockerfile` or another path listed in `.github/workflows/build-and-deploy.yml`. If the image starts using a new file, add it to that list in the same PR (see `docs/deployment.md`).

### Reviewing changes

**Review the full diff once per PR**, including new files. Start as soon as the assignment is complete and finish before opening the PR.

- Use one fresh subagent who hasn't seen your reasoning for historical research, a new photograph or scene, changes to the 3D town's engine or camera, new tools that rewrite files, and anything else that could lose or corrupt data. Keep testing and drafting the PR while the review runs.
- Review everything else yourself, including routine changes to the tour (its order, years, crossings and connecting text). Do the same if no subagent is available. Mention self-review in the review guide.
- **Review follow-ups yourself**, including fixes before the PR opens, responses to feedback and merges from `main`. Check only what changed since the last review. Compare conflict resolutions with both sides. Request another independent review only if a follow-up adds substantial new research or introduces a significant risk of data loss or corruption. Limit it to those changes.
- Give each new or revised encyclopedia article a separate [editorial review](docs/history.md#editorial-review) before opening or updating the PR. Do this yourself or include it in the same reviewer's assignment. Only repeat it for articles changed since that pass.

The [publication checks](#commits-and-pull-requests) still apply before every push or post.

### Starting, listing and resuming tasks

Start `claude` or `codex` in the original checkout as usual and give it the assignment. No flags are needed: the agent creates the worktree. Run these commands there too, with a new `<task>` name for every assignment.

```sh
# Create a worktree (agents do this themselves)
git fetch origin
git worktree add --no-track -b worktree-<task> .claude/worktrees/<task> origin/main

# Continue an open PR whose branch has no worktree yet
git worktree add .claude/worktrees/<task> <branch>

# List tasks and their PRs
git worktree list
gh pr list

# Resume a session
claude --resume    # Ctrl+W shows sessions from every worktree
codex resume       # add --all if the session isn't listed

# Once the PR is merged: stop its preview, check, then remove
pkill -f 'php -S localhost:<port> '
git -C .claude/worktrees/<task> status --porcelain --ignored --untracked-files=all
git worktree remove .claude/worktrees/<task>
```

Always run that check before removing a worktree: it lists staged, unstaged, untracked and ignored files. If any may be worth keeping and the original checkout has no identical copy, leave the worktree in place and tell the user. Otherwise delete `KEEP.md`, if there is one, and remove the worktree without `--force`. If Claude Code offers to remove a worktree on exit, always keep it and clean up later with the commands above.

### Previewing a change

After every change to the site, however small, leave it running from the task's worktree so that the user can look at it right away. The port is 8000 plus the PR number, so #34 is at `http://localhost:8034/`.

```sh
lsof -iTCP:<port> -sTCP:LISTEN    # prints nothing if the port is free
nohup php -S localhost:<port> -t website website/index.php >/dev/null 2>&1 &
```

- Confirm that the changed pages load, then give the full URL of the page to look at first.
- Keep the server running when you finish. It serves the worktree's current files, so follow-up changes need only a reload. Start it again if it has stopped.
- If something else is using the port, leave it alone and pick another free one.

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
