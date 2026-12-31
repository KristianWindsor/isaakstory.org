# Tasks and worktrees

Every assignment gets its own worktree under `.claude/worktrees/` and its own branch, so several agents can work at once while the original checkout stays as the user left it. The [root workflow](../AGENTS.md#workflow) says when each step happens.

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
```

## Remove a worktree

Once the PR is merged, stop its preview, check, then remove.

```sh
(cd .claude/worktrees/<task> && ../../../scripts/preview.sh --stop)
git -C .claude/worktrees/<task> status --porcelain --ignored --untracked-files=all
git worktree remove .claude/worktrees/<task>
```

Always run that check before removing a worktree: it lists staged, unstaged, untracked and ignored files. If any may be worth keeping and the original checkout has no identical copy, leave the worktree in place and tell the user. Otherwise delete `KEEP.md`, if there is one, and remove the worktree without `--force`. If Claude Code offers to remove a worktree on exit, always keep it and clean up later with the commands above.

The first command uses the original checkout's script, so it works for a branch that is older than the script. It stops only a preview that [`scripts/preview.sh`](../AGENTS.md#previewing-a-change) started. For one started by hand, use `pkill -f 'php -S localhost:<port> '`.
