#!/usr/bin/env bash
# Tests scripts/preview.sh and scripts/stop-hook.php on a one-page site in a temporary repository. After a change to
# the site the hook must send an agent back until a reply carries the preview's link, and never otherwise.
set -euo pipefail
scripts=$(cd "$(dirname "$0")" && pwd)
tmp=$(cd "$(mktemp -d)" && pwd -P)
trap 'cd "$tmp/task" 2>/dev/null && bash "$scripts/preview.sh" --stop >/dev/null 2>&1; cd /; rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }

git -c init.defaultBranch=main init -q "$tmp/repo"
cd "$tmp/repo"
mkdir scripts website
cp "$scripts/preview.sh" "$scripts/stop-hook.php" scripts/
printf '<?php\nif (is_file(__DIR__ . $_SERVER["REQUEST_URI"])) {\n    return false;\n}\necho "home";\n' >website/index.php
echo 'body {}' >website/style.css
commit() { git add -- scripts website && git -c user.name=check -c user.email=check@example.invalid commit -qm "$1"; }
commit site
git update-ref refs/remotes/origin/main HEAD
git worktree add -q -b task "$tmp/task"
cd "$tmp/task"

# What the hook answers to a reply, as Claude Code or Codex would ask it. No answer lets the turn end.
hook() { printf '{"cwd": "%s", "stop_hook_active": %s, "last_assistant_message": "%s", "transcript_path": "%s"}' \
    "${3:-$PWD}" "${2:-false}" "$1" "$tmp/transcript" | php "$tmp/repo/scripts/stop-hook.php"; }
sent_back() { [[ $(hook "$@") == '{"decision":"block","reason":"'*'scripts/preview.sh'*'"}' ]]; }
quiet() { [[ -z $(hook "$@") ]]; }

quiet 'Done.' || fail 'the hook should say nothing while the site is as on main'
echo 'p {}' >>website/style.css
sent_back 'Done.' || fail 'the hook should ask for a preview after a change to the site'
quiet 'Done.' true || fail 'the hook should not send an agent back twice in one turn'

link=$(scripts/preview.sh | sed -n 's/^Preview: //p')
[[ $link == http://localhost:*/ && $(curl -fsS "$link") == home ]] || fail "the preview should serve the homepage at its link, not at “$link”"
[[ $(scripts/preview.sh | sed -n 's/^Preview: //p') == "$link" ]] || fail 'a second run should leave the running preview alone'
sent_back 'Done.' || fail 'the hook should ask for the link when a reply leaves it out'
quiet "See $link" || fail 'a reply with the link should pass'
quiet 'Done.' || fail 'later replies should pass until the site changes again'
commit change
quiet 'Done.' || fail 'committing what was previewed should change nothing'

echo 'a {}' >>website/style.css
sent_back 'Done.' || fail 'the hook should ask again after a further change'
# Codex reports the original checkout as its directory, so the task is found by the commands it ran there
for _ in $(seq 20); do echo '{"arguments": "{\"command\": \"git status\", \"workdir\": \"'"$tmp/task"'\"}"}'; done >"$tmp/transcript"
sent_back 'Done.' false "$tmp/repo" || fail 'the hook should find the task in the transcript of a session that stands in the original checkout'
echo "{\"output\": \"$tmp/task  0000000 [task]\"}" >"$tmp/transcript"
quiet 'Done.' false "$tmp/repo" || fail 'a list of worktrees in the transcript should not make a task this session’s own'

scripts/preview.sh --stop >/dev/null
! curl -fsS -o /dev/null "$link" 2>/dev/null || fail 'the preview should stop'
quiet 'Done.' || fail 'a stopped preview owes nothing until the site changes'
echo 'Checked that a change to the site needs a preview and its link before a turn can end.'
