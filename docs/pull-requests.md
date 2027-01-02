# Pull requests

The user reads the title and description before the diff, and often instead of it. Write both for someone who hasn't seen the code or the conversation. Keep only what helps them decide whether to merge.

## Title

Say which part of the project changed and what happened to it, in the words the user would say out loud.

- Name the part as the [map](../AGENTS.md#map) does: homepage, family tree, 3D Eureka, border map, globe, encyclopedia, novel, research, PR check.
- Lead with the result. How it's done belongs in the description.
- Name the change. Don't describe the design or quote the content.
- Imperative, at most 50 characters.

| Write | Not |
|---|---|
| Redesign the homepage | Open The Isaak Story with the Mosel crossing |
| Speed up the PR check by running it in parallel | Run the full check's parts in parallel |
| Speed up page loads and 3D Eureka's start | Start the 3D town faster and fetch pages ahead |

The test: in a list of forty titles, would this one alone tell the user which part changed?

## Description

Everything for the review goes in the description. Don't post a separate review comment.

Use these parts, in this order. Leave out a part that has nothing to say, and never write "None".

| Part | What goes in it | Include |
|---|---|---|
| Opening, no heading | One or two plain sentences on what the PR does. No file names, no jargon | Always |
| `**Touches:**`, one line | Which parts of the project change, and which nearby parts don't | Always |
| `## Impact` | What is different afterwards, as before → after | When something was measured, or the user's or an agent's workflow changes |
| `## Why` | The problem, and why this way of solving it | Unless the opening makes it obvious |
| `## Preview` | Something to look at or read | Whenever the PR changes what a visitor sees or reads |
| `## What changed` | What was added, changed and removed | Unless the opening already said it all |
| `## Worth a look` | What the user may want to overrule or must decide | When there is something |

**Impact.** Give measured numbers and say where they were measured: `PR check on GitHub: 3 min 30 s → 1 min 45 s`. If you measured only one side, say so. Don't estimate. For a change to the instructions, scripts or checks, say what the user or an agent does differently from now on, before and after.

**Preview.**
- A visual change: the same page before and after, side by side. Add a phone width if the layout differs there.
- A new feature, such as a sunset in 3D Eureka: one screenshot of it. Movement, such as a tour stop: a short clip.
- Articles, chapters, dossiers and sources: one bullet per file added or changed, linked to the file on the PR's branch by its full GitHub URL, with a few words on what is new in it.

**What changed.** Group by what a visitor or the user would notice, not by file. Mark what was added, changed, moved and removed.

**Worth a look.** Decisions the user might have made differently, historical inferences, risks, gotchas, anything to settle before merging, and any check that failed, was skipped or couldn't run.

### How long

Match the length to the decision, not to the work that went in.

- **A few photographs, a typo, one tour stop:** the opening, `Touches` and `Preview`. Under 80 words, no headings needed.
- **An ordinary feature or a set of articles:** a screen or two.
- **A change to how something works underneath**, such as the 3D town's renderer or the deployment: add the measurements as a table, and fold anything long into `<details>`.

### Leave out

- Checks that passed, how many reviews there were, and the widths you tested.
- A tour of the files. The diff shows them.
- How you got there: rounds of feedback, and what you tried and dropped.
- Anything you didn't verify.

When the PR changes, rewrite the description so that it describes the PR as it now stands. Don't append an "Update" section.

A PR opened before this guide may still have a `## Review guide` comment. When you next update that PR, move what still matters into the description and edit the comment down to `Moved into the description.`

## Screenshots

Refer to each picture in the body by its local path, then attach the same file. `gh` uploads it and swaps in its address:

```sh
gh pr edit <number> --body-file body.md --attach before.png --attach after.png
```

Take "after" from the task's preview. For "before", serve a throwaway copy of `origin/main` on another port and open the same page at the same width:

```sh
main=$(mktemp -d) && git worktree add --detach "$main" origin/main
php -S localhost:7999 -t "$main/website" "$main/website/index.php"
```

Stop the server and run `git worktree remove "$main"` when you have the pictures. The copy holds nothing of the user's.

- Pictures are public, like everything else in a PR.
- If `gh` rejects `--attach`, it is older than September 2026. Say so in your reply instead of leaving the pictures out silently.

## What reaches `main`

The squash commit takes the PR's title and the branch's commit messages, which follow the [rules for commits](../AGENTS.md#commits-and-pull-requests). The description stays on GitHub, so write it for the review alone. Give the branch's first commit the PR's title.

## Examples

### Small (an invented PR)

> **Add three photographs to the City Band article**
>
> Adds three photographs of the Eureka City Band to its encyclopedia article.
>
> **Touches:** one encyclopedia article and its pictures.
>
> - [Eureka City Band](https://github.com/KristianWindsor/isaakstory.org/blob/worktree-band-photos/website/history/eureka-city-band.md): three new pictures, each with its caption and source

### Ordinary, visual (#140)

> **Redesign the homepage**
>
> Gives the homepage an illustrated header and a new look for its six entries, and moves the introduction to the bottom. The site's name also changes from “The Isaak Family Story” to “The Isaak Story”.
>
> **Touches:** the homepage only. The new name also shows in the browser tab and as the installed app's name.
>
> ## Impact
>
> The homepage can download up to 430 KB more: a 282 KB header illustration and 148 KB of fonts in eight files.
>
> ## Why
>
> The old page opened with a heading and a paragraph of text. The new one follows the mockup: the crossing comes first and the introduction closes the page.
>
> ## Preview
>
> | | Before | After |
> |---|---|---|
> | Desktop | ![Old homepage](before.png) | ![New homepage](after.png) |
> | Phone | ![Old homepage on a phone](before-phone.png) | ![New homepage on a phone](after-phone.png) |
>
> ## What changed
>
> - **Added:** a header with the title above an illustration of the *Mosel* between both shores. An “About the project” section at the bottom, with the 1930 photograph of Allegra and her grandparents. A footer with a link back to the top.
> - **Changed:** the six entries sit on textured paper with their pictures alternating left and right, and stack on phones. Four new typefaces, used only here.
> - **Moved:** the signed introduction, from the top to the new section at the bottom.
>
> ## Worth a look
>
> - **The rename.** Is “The Isaak Story” the name you want? Nothing on the site says “Family” any more.
> - **“The World's Changing Borders”** differs from the mockup and may make the page longer on phones.

### Checks and workflow (#137)

> **Speed up the PR check by running it in parallel**
>
> Makes the PR check about twice as fast by running its parts at the same time instead of one after another.
>
> **Touches:** `scripts/check.sh` and its guide. Nothing on the site, and the deployment is unchanged.
>
> ## Impact
>
> | | Before | After |
> |---|---|---|
> | `PR check` on GitHub | 158–265 s (last 30 runs) | 85 s |
> | `scripts/check.sh` on an 18-processor Mac | 112 s | 22 s |
>
> The output has the same lines in the order the parts finish. A failed part is named after its output and again at the end, and the last lines name the three slowest parts.
>
> ## Why
>
> The check ran about 30 checks one after another. The slowest recent run ended 35 seconds short of the job's 5-minute limit.
>
> ## What changed
>
> - **Changed:** every check after the site starts is a part of its own. As many run at once as the computer has processors, slowest first. One failure no longer stops the rest.
> - **Changed:** the 13 JavaScript checks are listed once instead of three times.
> - **Added:** `CHECK_JOBS=1 scripts/check.sh` runs the parts one after another.
>
> ## Worth a look
>
> - **One job, not several.** Separate GitHub jobs would need an extra job to report under the required `PR check` name.
> - **The encyclopedia index has less room.** Its check fails at 2 s. It took 0.5 s on GitHub before and takes 0.7 s now, which is why no more parts run than there are processors.
> - **A new check** has to be added as a part of its own. It mustn't depend on another part or change files that another part reads.
