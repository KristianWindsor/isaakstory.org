#!/usr/bin/env bash
# Checks the site: PHP syntax, whitespace in changed files, and a smoke test of
# the public routes. Runs the same way locally and on every pull request.
#
# Usage: scripts/check.sh [base]
#   base  what to compare with to find the changed files (default: origin/main).
#         Uncommitted changes count too, except in files Git doesn't track yet.

set -u
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

base=${1:-origin/main}
failures=0
server=
tmp=$(mktemp -d) || exit 1

cleanup() {
    if [ -n "$server" ]; then
        kill "$server" 2>/dev/null
        wait "$server" 2>/dev/null
    fi
    rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 131' QUIT
trap 'exit 143' TERM

pass() { echo "  ok    $1"; }

# fail <what> [detail]...
fail() {
    echo "  FAIL  $1"
    shift
    [ $# -eq 0 ] || printf '%s\n' "$@" | sed 's/^/          /'
    failures=$((failures + 1))
}

for tool in git php curl; do
    command -v "$tool" >/dev/null || { echo "scripts/check.sh needs $tool"; exit 1; }
done


echo "PHP syntax (PHP $(php -r 'echo PHP_VERSION;'))"
while IFS= read -r -d '' file; do
    if out=$(php -l "$file" 2>&1); then pass "$file"; else fail "$file" "$out"; fi
done < <(git ls-files -z -- '*.php')


echo "Whitespace in lines changed since $base"

# whitespace <what> <core.whitespace rule> <pathspec>
whitespace() {
    local out
    if out=$(git -c "core.whitespace=$2" diff --check "$from" -- "$3" 2>&1); then pass "$1"; else fail "$1" "$out"; fi
}
if from=$(git merge-base "$base" HEAD 2>/dev/null); then
    whitespace "Markdown (trailing spaces allowed, as they can be line breaks)" -blank-at-eol '*.md'
    whitespace "other files" blank-at-eol ':(exclude)*.md'
else
    fail "can't compare with $base" "Try: git fetch origin main"
fi


# The Dockerfile's command, but on a free port that only this machine can reach
php -S 127.0.0.1:0 -t website website/index.php >"$tmp/server.log" 2>&1 &
server=$!
url=
for _ in $(seq 100); do
    # PHP logs its address once it is listening
    url=$(grep -oE 'http://127\.0\.0\.1:[1-9][0-9]*' "$tmp/server.log" | head -n 1)
    [ -z "$url" ] || break
    kill -0 "$server" 2>/dev/null || break
    sleep 0.1
done
echo "Smoke test (${url:-no server})"
if [ -z "$url" ]; then
    fail "the PHP server didn't start" "$(cat "$tmp/server.log")"
    exit 1
fi

# route <path> <status> <exact Location header, or ""> [text the page must contain]...
# An unknown path gets the home page with a 200, so a page needs text of its own.
route() {
    local path=$1 want="$2 $3" got text problems=
    shift 3
    : >"$tmp/body"
    got=$(curl -qsS --noproxy '*' --max-time 10 -o "$tmp/body" -w '%{http_code} %header{location}' "$url$path" 2>&1)
    [ "$got" = "$want" ] || problems="expected: $want"$'\n'"got:      $got"$'\n'
    for text in "$@"; do
        grep -qF -- "$text" "$tmp/body" || problems+="missing from the page: $text"$'\n'
    done
    if [ -z "$problems" ]; then pass "$path  $want"; else fail "$path" "${problems%$'\n'}"; fi
}

# Inserting a chapter renumbers this one, so take its current URL from its filename
crossing=$(basename website/story/chapter*-the-crossing.md .md)

route / 200 "" '<h1 class="site-title">IsaakStory.org</h1>' "<a href=\"/$crossing\">"
route /photo-gallery 200 "" '<title>Photo Gallery | IsaakStory.org</title>' 'const md = "# Photo Gallery\n'
route /map-gallery 200 "" '<title>Map Gallery | IsaakStory.org</title>' 'const md = "# Map Gallery\n'
route "/$crossing" 200 "" '<title>The Crossing | IsaakStory.org</title>' 'const md = "## Chapter ' '\n# The Crossing\n'
route /style.css 200 ""
cmp -s "$tmp/body" website/style.css || fail "/style.css" "the response isn't website/style.css"
route /chapter10-the-crossing 301 "/$crossing"
route /chapter06-what-the-summer-took 410 "" 'This chapter has been removed.'

# A page can break after the text above was sent, still with its original status
if out=$(grep -iE 'PHP ([a-z]+ )?(fatal error|parse error|warning|notice):' "$tmp/server.log"); then
    fail "PHP errors while serving these pages" "$out"
else
    pass "no PHP errors while serving these pages"
fi
echo "  note  Chapter and gallery text is rendered in the browser by a script from a CDN."
echo "        These checks prove that the page carries its Markdown, not that it displays."


if [ "$failures" -gt 0 ]; then
    echo
    echo "PHP server log:"
    grep -vE ' (Accepted|Closing)$' "$tmp/server.log" | sed 's/^/  /'
    echo
    echo "FAILED: $failures problem(s), marked FAIL above"
    exit 1
fi
echo
echo "All checks passed"
