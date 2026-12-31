# Changing the instructions

Claude Code and Codex follow the same instructions. [AGENTS.md](../AGENTS.md) is in every session from its first message, so keep it to what every task needs.

- A rule for one part of the repo goes in that part's guide, which needs a row in the [map](../AGENTS.md#map).
- A rule that a script can test goes in `scripts/check.sh`, with a message that names the fix.
- A step that a command can do goes in a script, like `scripts/preview.sh`.
- A step that keeps being skipped at the end of a long task needs a trigger there, such as a line in a script's output. Repeating it in AGENTS.md doesn't help.

## What loads when

| File | Read by | When |
|---|---|---|
| `AGENTS.md`, through the `CLAUDE.md` beside it | Both | When a session starts |
| `research/AGENTS.md` | Claude Code | When it first opens a file in `research/`. Codex loads it only if started there, so the map and the `research` skill name it too |
| A guide in `docs/` | Both | When the map, a skill or another guide sends the agent to it |
| A skill, kept in `.claude/skills/` and again in `.agents/skills/` | Both | When its description fits the request |
| `.claude/rules/*.md` | Claude Code | When it opens a file that matches the rule's `paths`. Codex has no such trigger, so a skill and its guide have to work without the reminder |
| `scripts/stop-hook.php`, named in `.claude/settings.json` | Claude Code | Whenever a turn ends |

## Keep them in step

- Each `SKILL.md` exists twice, word for word: once for Claude Code and once for Codex. Change one and copy it over the other.
- A link from one of these files to another names a file and a heading that exist. Other guides link to `AGENTS.md#project` and `AGENTS.md#workflow`, so keep those headings.
- Paths in a rule's `paths` start at the folder that holds `.claude`. A session started in the original checkout sees a task's files under `.claude/worktrees/<task>/`, so list both forms.

`php scripts/check-instructions.php` tests the map, the skills and the links. `scripts/check.sh` runs it.

## The hook

[stop-hook.php](../scripts/stop-hook.php) gets the event as JSON on stdin. If the session stands in a task's worktree, it asks `scripts/preview.sh --status` there. It prints a decision only to send the agent back: the site has changed since the last preview, or no reply has given the link yet. It never acts in the original checkout. To see what it would say, run this in the task's worktree:

```sh
echo '{"last_assistant_message": "Done."}' | php scripts/stop-hook.php
```

Codex has no copy of the hook. Its hooks report the session's working directory, which stays the original checkout here, so the hook couldn't tell which task a Codex session belongs to without guessing. There the reminder in the output of `scripts/preview.sh` has to do.
