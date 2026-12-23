#!/usr/bin/env bash
# Checks PHP syntax, every chapter and gallery page, and every redirect.
# Every pull request runs this too.
set -euo pipefail
cd "$(dirname "$0")/.."

log=$(mktemp)
php_errors() { grep -E 'PHP (Warning|Fatal error)' "$log"; }
fail() { echo "FAIL: $1"; php_errors; exit 1; }

for file in $(git ls-files '*.php'); do php -l "$file"; done

# The Dockerfile's command, on a free local port
php -S 127.0.0.1:0 -t website website/index.php >"$log" 2>&1 &
disown # so that Bash doesn't report the kill below
trap 'rm "$log"; kill $! 2>/dev/null' EXIT
trap 'exit 131' QUIT # the one signal that skips the EXIT trap
until url=$(grep -o 'http://[0-9.:]*' "$log"); do
    kill -0 $! 2>/dev/null || fail "the server didn't start: $(cat "$log")"
    sleep 0.1
done

[[ $(curl -fsS "$url/style.css") == "$(cat website/style.css)" ]] || fail "/style.css isn't served"

# Each page must carry its file's Markdown. This can't tell whether the text
# displays: a script renders it in the browser.
home=$(curl -fsS "$url/") || fail "the home page isn't served"
for file in $(git ls-files 'website/story/chapter*.md' 'website/img/*.md'); do
    path=/$(basename "$file" .md)
    json=$(php -r 'echo json_encode(file_get_contents($argv[1]));' "$file")
    page=$(curl -fsS "$url$path") || fail "$path isn't served"
    [[ $home == *"$path"* ]] || fail "the home page doesn't link to $path"
    [[ -s $file && -n $json && $page == *"$json"* ]] || fail "$path doesn't show $file"
done

# Each old URL must lead straight to an existing chapter, or be 410 Gone
php -r 'foreach (require "website/redirects.php" as $old => $new) echo "$old $new\n";' |
while read -r old new; do
    [[ -z $new || -f website/story/$new.md ]] || fail "/$old redirects to $new, which doesn't exist"
    got=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$url/$old")
    [[ $got == "${new:+301 $url/$new}" || -z $new && $got == "410 " ]] || fail "/$old returned $got"
done

! php_errors >/dev/null || fail "PHP errors while serving the pages above"
echo "All checks passed"
