#!/usr/bin/env bash
# Serve this worktree's site for the user to look at, and print the link that starts the reply.
#   scripts/preview.sh [/page]   start the preview unless it is running, and check that the changed pages load
#   scripts/preview.sh --status  say whether a reply still owes the user a preview. Starts nothing
#   scripts/preview.sh --linked  note that a reply has given the link
#   scripts/preview.sh --stop    stop the preview, before removing the worktree
# The port is 8000 plus the pull request's number, or a free one if that is taken or there is no PR yet.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# What was last shown, kept with this worktree's own Git files: port, server, the changes it showed, link given
state=$(git rev-parse --absolute-git-dir)/preview
port='' pid='' shown='' linked=''
if [[ -f $state ]]; then
    { read -r port; read -r pid; read -r shown; read -r linked; } <"$state" || true
fi
save() { printf '%s\n' "$port" "$pid" "$shown" "$linked" >"$state"; }

base=$(git merge-base origin/main HEAD 2>/dev/null || git rev-parse HEAD)
changed() { # every site file that differs from main, committed or not
    git diff --name-only -z ${1+"$@"} "$base" -- website
    git ls-files --others --exclude-standard -z -- website
}
# The files' contents rather than their commits, so that committing what was previewed changes nothing
fingerprint() {
    changed | while IFS= read -r -d '' file; do
        if [[ -f $file ]]; then echo "$(git hash-object -- "$file") $file"; else echo "gone $file"; fi
    done | LC_ALL=C sort | git hash-object --stdin
}
nothing=$(git hash-object --stdin </dev/null)
loads() { curl -fsS -o /dev/null --max-time 20 "http://localhost:$port${1%%#*}"; }
running() { [[ $pid == [0-9]* && -n $port ]] && kill -0 "$pid" 2>/dev/null && loads /style.css 2>/dev/null; }

case ${1:-} in
--status)
    now=$(fingerprint)
    if [[ $now == "$nothing" ]]; then
        exit 0
    elif [[ $now != "$shown" ]] || { [[ $pid != stopped ]] && ! running; }; then
        echo stale
        exit 1
    elif [[ -z $linked ]]; then
        echo "current http://localhost:$port/"
    fi
    exit 0
    ;;
--linked)
    linked=yes
    save
    exit 0
    ;;
--stop)
    if [[ $pid == [0-9]* ]] && kill "$pid" 2>/dev/null; then echo "Stopped the preview on port $port"; fi
    pid=stopped shown=$(fingerprint) linked=yes # nothing more is owed until the site changes again
    save
    exit 0
    ;;
esac

start() {
    nohup php -S "localhost:$1" -t website website/index.php >/dev/null 2>&1 &
    pid=$! port=$1
    disown
    sleep 0.3 # PHP gives up at once if something else has the port
    for _ in $(seq 50); do
        kill -0 "$pid" 2>/dev/null || return 1
        if loads /style.css 2>/dev/null; then kill -0 "$pid" 2>/dev/null && return 0; fi
        sleep 0.1
    done
    kill "$pid" 2>/dev/null
    return 1
}
if ! running; then
    number=$(gh api 'repos/{owner}/{repo}/pulls?head={owner}:{branch}&state=open' --jq '.[0].number // empty' 2>/dev/null || true)
    free=$(php -r '$s = stream_socket_server("tcp://127.0.0.1:0"); echo explode(":", stream_socket_get_name($s, false))[1];')
    if [[ -z $number ]] || ! start $((8000 + number)); then
        start "$free" || { echo "FAIL: the site doesn't start. Try: php -S localhost:$free -t website website/index.php" >&2; exit 1; }
    fi
    linked=''
fi

# A page for each changed file, the most particular first: its article or chapter, its part of the site, the homepage
pages=$(changed --diff-filter=d | while IFS= read -r -d '' file; do
    case $file in
    website/history/*.md) echo "1 /history/$(basename "$file" .md)" ;;
    website/novel/chapter*.md) echo "1 /novel/$(basename "$file" .md)" ;;
    website/*/*) part=${file#website/} && echo "2 /${part%%/*}/" ;;
    *) echo "3 /" ;;
    esac
done | sort -s -k1,1 | cut -d' ' -f2 | awk '!seen[$0]++')
urls=()
set -f # the pages are words to split, not patterns
for page in ${1:+"$1"} $pages; do
    if ! loads "$page" 2>/dev/null; then
        case $page in
        /history/?* | /novel/?* | "${1:-}")
            echo "FAIL: http://localhost:$port$page doesn't load" >&2
            [[ $page != /history/* ]] || echo "php scripts/check-articles.php says why an article isn't published" >&2
            exit 1
            ;;
        esac
        page=/ # a folder of pictures, styles or code has no page of its own
    fi
    [[ " ${urls[*]-} " == *" http://localhost:$port$page "* ]] || urls+=("http://localhost:$port$page")
done
[[ ${#urls[@]} -gt 0 ]] || urls=("http://localhost:$port/")

now=$(fingerprint)
[[ $now == "$shown" ]] || linked=''
shown=$now
save

echo "Preview: ${urls[0]}"
[[ ${#urls[@]} -lt 2 ]] || echo "Also changed: ${urls[*]:1}"
if [[ $now == "$nothing" ]]; then
    echo "Nothing under website/ differs from main, so the reply doesn't need this link."
else
    echo "Put the Preview link first in your reply. Run this again after any further change to the site."
fi
