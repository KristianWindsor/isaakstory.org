#!/usr/bin/env bash
# Tests scripts/preview.sh and scripts/stop-hook.php on a two-page site in a temporary repository. After a change to
# the site the hook must send an agent back until a reply carries the preview's link, and never otherwise.
set -euo pipefail
scripts=$(cd "$(dirname "$0")" && pwd)
tmp=$(cd "$(mktemp -d)" && pwd -P)
other=''
trap 'kill $other 2>/dev/null; cd "$tmp/task" 2>/dev/null && bash "$scripts/preview.sh" --stop >/dev/null 2>&1; cd /; rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }

git -c init.defaultBranch=main init -q "$tmp/repo"
cd "$tmp/repo"
mkdir -p scripts website/globe
cp "$scripts/preview.sh" "$scripts/stop-hook.php" scripts/
# Serves its files, a homepage and a globe. A page named in website/down answers with an error instead.
cat >website/index.php <<'EOF'
<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (is_file(__DIR__ . '/down') && trim(file_get_contents(__DIR__ . '/down')) === $path) {
    http_response_code(500);
} elseif (is_file(__DIR__ . $path)) {
    return false;
} else {
    echo $path === '/globe/' ? 'globe' : 'home';
}
EOF
echo 'body {}' >website/style.css
echo '<p>' >website/globe/index.html
commit() { git add -- scripts website && git -c user.name=check -c user.email=check@example.invalid commit -qm "$1"; }
commit site
git update-ref refs/remotes/origin/main HEAD
git worktree add -q -b task "$tmp/task"
cd "$tmp/task"

# What the hook answers when a turn ends with this reply, as Claude Code would ask it. No answer lets the turn end.
hook() { printf '{"cwd": "%s", "stop_hook_active": %s, "last_assistant_message": "%s"}' "${3:-$PWD}" "${2:-false}" "$1" |
    php "$tmp/repo/scripts/stop-hook.php"; }
sent_back() { [[ $(hook "$@") == '{"decision":"block","reason":"'*'scripts/preview.sh'*'"}' ]]; }
quiet() { [[ -z $(hook "$@") ]]; }
preview() { scripts/preview.sh | sed -n 's/^Preview: //p'; }

quiet 'Done.' || fail 'the hook should say nothing while the site is as on main'
echo 'p {}' >>website/style.css
sent_back 'Done.' || fail 'the hook should ask for a preview after a change to the site'
quiet 'Done.' true || fail 'the hook should not send an agent back twice in one turn'
quiet 'Done.' false "$tmp/repo" || fail 'the hook should leave a session in the original checkout alone'

link=$(preview)
[[ $link == http://localhost:*/ && $(curl -fsS "$link") == home ]] || fail "the preview should serve the homepage at its link, not at “$link”"
[[ $(preview) == "$link" ]] || fail 'a second run should leave the running preview alone'
sent_back 'Done.' || fail 'the hook should ask for the link when a reply leaves it out'
quiet "See $link" || fail 'a reply with the link should pass'
quiet 'Done.' || fail 'later replies should pass until the site changes again'
commit change
quiet 'Done.' || fail 'committing what was previewed should change nothing'

echo '<p>' >>website/globe/index.html
sent_back 'Done.' || fail 'the hook should ask again after a further change'
[[ $(preview) == "${link}globe/" ]] || fail 'the preview should open the part of the site that changed'
echo /globe/ >website/down
! scripts/preview.sh >/dev/null 2>&1 || fail 'the preview should fail when a changed page answers with an error'
echo / >website/down
! scripts/preview.sh >/dev/null 2>&1 || fail 'the preview should fail when the homepage answers with an error'
rm website/down
[[ $(preview) == "${link}globe/" ]] || fail 'the preview should pass again, on the same server, once its pages load'

scripts/preview.sh --stop >/dev/null
! curl -fsS -o /dev/null "$link" 2>/dev/null || fail 'the preview should stop'
quiet 'Done.' || fail 'a stopped preview owes nothing until the site changes'

# Long after the server has gone, another program can have its process number
sleep 60 &
other=$!
state=$(git rev-parse --absolute-git-dir)/preview
printf '%s\n' "${link//[^0-9]/}" "$other" x '' >"$state"
scripts/preview.sh --stop >/dev/null
[[ $(ps -p "$other" -o command=) == sleep* ]] || fail '--stop should leave alone a program that has taken the old server’s number'
echo 'Checked that a change to the site needs a working preview and its link before a turn can end.'
