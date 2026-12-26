#!/usr/bin/env bash
# Checks PHP syntax, navigation, every chapter and gallery page, and every redirect.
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

render() {
    php -r 'require "website/lib/Parsedown.php"; $text = stream_get_contents(STDIN);
        echo mb_check_encoding($text, "UTF-8") ? (new Parsedown)->text($text) : "";'
}

# The pages below are compared with Parsedown's own output, so check that first
# against HTML written by hand
markdown=$'# One\n\n---\n\n*Two* **three** [four](/4)\\!\n\n![Five](/5.jpg)'
html=$'<h1>One</h1>\n<hr />\n<p><em>Two</em> <strong>three</strong> <a href="/4">four</a>!</p>\n<p><img src="/5.jpg" alt="Five" /></p>'
[[ $(render <<<"$markdown") == "$html" ]] || fail "Parsedown doesn't render basic Markdown correctly"

check_redirect() {
    local old=$1 new=$2 got
    got=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$url/$old")
    if [[ -z $new ]]; then
        [[ $got == "410 " ]] || fail "/$old returned $got instead of 410"
    else
        [[ $got == "301 $url/$new" ]] || fail "/$old returned $got instead of 301 /$new"
    fi
}

home=$(curl -fsS "$url/") || fail "the home page isn't served"
novel=$(curl -fsS "$url/novel/") || fail "the novel index isn't served"
[[ $home == *'href="/novel/"'* ]] || fail "the home page doesn't link to the novel index"
[[ $home == *"$(cat website/journal/entries.html)"* ]] || fail "the travel journal isn't served at /"
for file in website/journal/{*.css,*.js,*.svg,fonts/*.woff2,images/*.webp}; do
    curl -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done
for stop in pabianice mosel eureka; do
    [[ $home == *"href=\"#$stop\""* && $home == *"id=\"$stop\""* ]] || fail "missing journal jump to $stop"
done
for target in /borders/#1815/kulm /eureka/#1893/store; do
    [[ $home == *"href=\"$target\""* ]] || fail "missing journal link to $target"
done

# The journal features three readings. The chapter index belongs only on /novel/.
[[ $home != *'href="/chapter'* ]] || fail "the journal uses an old chapter URL"
readings=$(grep -oE 'href="/novel/chapter[^"]+"' <<<"$home" | cut -d '"' -f2 | sort -u)
[[ $(wc -l <<<"$readings") -eq 3 ]] || fail "expected three featured readings in the journal"
while IFS= read -r path; do
    [[ -f website$path.md ]] || fail "missing featured chapter $path"
done <<<"$readings"

[[ $novel == *'href="/"'* ]] || fail "the novel index doesn't link home"
check_redirect novel novel/

[[ $home == *'href="/eureka/"'* ]] || fail "the home page doesn't link to /eureka/"
[[ $(curl -fsS "$url/eureka/") == "$(cat website/eureka/index.html)" ]] || fail "/eureka/ isn't served"
check_redirect eureka eureka/
php scripts/check-eureka.php
if command -v deno >/dev/null; then
    deno run --no-config --no-lock scripts/check-rides.mjs
elif command -v node >/dev/null && [[ $(node -p 'parseInt(process.versions.node)') -ge 23 ]]; then
    node scripts/check-rides.mjs
elif command -v node >/dev/null && node --experimental-default-type=module --version >/dev/null 2>&1; then
    node --experimental-default-type=module scripts/check-rides.mjs
else
    echo "Skipping ride motion tests (requires Deno or Node with ES module support)"
fi
for file in website/eureka/{js/*.js,data/*.json,vendor/*.js,audio/*.mp3}; do
    curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done
for file in research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/*.jpg \
    research/sources/dakota/img/eureka-views/*.jpg \
    research/sources/dakota/img/eureka-south-dakota-northwestern-miller-1900/{p393-farmers-unloading-wheat,p393-street-scene-in-the-fall,p425-grain-warehouses}.jpg; do
    curl -fsS "$url/eureka/archive/${file##*/}" | cmp -s - "$file" || fail "missing Eureka image $file"
done
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/eureka/archive/1898-sheet-6.jpg") == 404 ]] || fail "unknown survey sheet should return 404"

[[ $home == *'href="/borders/"'* ]] || fail "the home page doesn't link to /borders/"
[[ $(curl -fsS "$url/borders/") == "$(cat website/borders/index.html)" ]] || fail "/borders/ isn't served"
check_redirect borders borders/
php scripts/check-borders.php
for file in website/borders/{borders.css,js/*.js,data/*.json}; do
    curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done

# Each page must hold exactly its file's text, as HTML. The class that
# marks the drop cap is left out.
check_page() {
    local file=$1 path=$2 html
    html=$(render <"$file")
    page=$(curl -fsS "$url$path" | sed 's/<p class="drop-cap">/<p>/') || fail "$path isn't served"
    [[ -n $html && $page == *"<div id=\"content\">$html</div>"* ]] || fail "$path doesn't show $file as HTML"
    [[ $page == *'href="/"'* ]] || fail "$path doesn't link home"
}

for file in $(git ls-files 'website/img/*.md'); do
    path=/$(basename "$file" .md)
    [[ $home == *"href=\"$path\""* ]] || fail "the home page doesn't link to $path"
    check_page "$file" "$path"
done

# Check the index and both directions of chapter navigation in chapter order.
previous=''
for file in $(git ls-files 'website/novel/chapter*.md' | sort -V); do
    name=$(basename "$file" .md)
    path=/novel/$name
    check_redirect "$name" "novel/$name"
    check_redirect "story/$name.md" "novel/$name.md"
    curl -fsS "$url$path.md" | cmp -s - "$file" || fail "$path.md doesn't serve the original Markdown"
    check_page "$file" "$path"
    [[ $novel == *"href=\"$path\""* ]] || fail "the novel index doesn't link to $path"
    [[ $page == *'href="/novel/"'* ]] || fail "$path doesn't link to the novel index"
    if [[ -n $previous ]]; then
        [[ $novel == *"href=\"$previous\""*"href=\"$path\""* ]] || fail "$previous should precede $path"
        [[ $previous_page == *"href=\"$path\""* ]] || fail "$previous doesn't link forward to $path"
        [[ $page == *"href=\"$previous\""* ]] || fail "$path doesn't link back to $previous"
    fi
    previous=$path
    previous_page=$page
done

# Each old URL must lead straight to an existing chapter, or be 410 Gone
php -r 'foreach (require "website/redirects.php" as $old => $new) echo "$old $new\n";' |
while read -r old new; do
    [[ -z $new || -f website/novel/$new.md ]] || fail "/$old redirects to $new, which doesn't exist"
    check_redirect "$old" "${new:+novel/$new}"
done

! php_errors >/dev/null || fail "PHP errors while serving the pages above"
echo "All checks passed"
