#!/usr/bin/env bash
# Checks PHP syntax, navigation, every chapter and gallery page, and every redirect.
# Every pull request runs this too.
set -euo pipefail
cd "$(dirname "$0")/.."

git ls-files -z -- '*.md' | ruby scripts/check-front-matter.rb

log=$(mktemp)
php_errors() { grep -E 'PHP (Warning|Fatal error)' "$log"; }
fail() { echo "FAIL: $1"; php_errors; exit 1; }

for file in $(git ls-files '*.php'); do php -l "$file"; done

# The Dockerfile's command, on a free local port. Its workers would outlive it.
PHP_CLI_SERVER_WORKERS=4 php -d display_errors=0 -d log_errors=1 -S 127.0.0.1:0 -t website website/index.php >"$log" 2>&1 &
disown # so that Bash doesn't report the kill below
trap 'rm "$log"; pkill -P $!; kill $! 2>/dev/null' EXIT
trap 'exit 131' QUIT # the one signal that skips the EXIT trap
until url=$(grep -om1 'http://[0-9.:]*' "$log"); do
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
    [[ $got == "301 $url/$new" ]] || fail "/$old returned $got instead of 301 /$new"
}

home=$(curl -fsS "$url/") || fail "the home page isn't served"
novel=$(curl -fsS "$url/novel/") || fail "the novel index isn't served"
[[ $home != *'href="/novel'* && $home != *'href="/chapter'* ]] || fail "the home page links to the novel"
[[ $novel == *'href="/"'* ]] || fail "the novel index doesn't link home"
[[ $home == *'href="/home/home.css?v='* && $novel != *'/home/'* ]] || fail "only the home page should load home.css"
for path in $(grep -oE '/home/[a-z.-]+' <<<"$home"); do
    curl -fsS "$url$path" | cmp -s - "website$path" || fail "incorrect response for $path"
done

check_redirect novel novel/

# How files reach a browser, and what each interactive page and the homepage list in advance
php scripts/check-loading.php "$url"
scripts/shrink-photos.sh --check

[[ $home == *'href="/eureka/"'* ]] || fail "the home page doesn't link to /eureka/"
check_redirect eureka eureka/
php scripts/check-eureka.php
php scripts/check-multiplayer.php
if command -v deno >/dev/null; then
    deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/match-buildings.mjs --check
    deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/check-rides.mjs
    deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/check-multiplayer.mjs
    deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/check-shared-crashes.mjs
    deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/check-crashes.mjs
    deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/check-people.mjs
    deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/check-modern-town.mjs
    deno run --no-config --no-lock --allow-read=website/eureka/data scripts/check-photographs.mjs
    deno run --no-config --no-lock --allow-read=website/family-tree scripts/check-family-tree.mjs
    deno run --no-config --no-lock --allow-read=website/dakota scripts/check-dakota.mjs
    deno run --no-config --no-lock --allow-read=website/history scripts/check-links.mjs
    deno run --no-config --no-lock --allow-read=website,research scripts/check-globe.mjs
elif command -v node >/dev/null && [[ $(node -p 'parseInt(process.versions.node)') -ge 23 ]]; then
    node scripts/match-buildings.mjs --check
    node scripts/check-rides.mjs
    node scripts/check-multiplayer.mjs
    node scripts/check-shared-crashes.mjs
    node scripts/check-crashes.mjs
    node scripts/check-people.mjs
    node scripts/check-modern-town.mjs
    node scripts/check-photographs.mjs
    node scripts/check-family-tree.mjs
    node scripts/check-dakota.mjs
    node scripts/check-links.mjs
    node scripts/check-globe.mjs
elif command -v node >/dev/null && node --experimental-default-type=module --version >/dev/null 2>&1; then
    node --experimental-default-type=module scripts/match-buildings.mjs --check
    node --experimental-default-type=module scripts/check-rides.mjs
    node --experimental-default-type=module scripts/check-multiplayer.mjs
    node --experimental-default-type=module scripts/check-shared-crashes.mjs
    node --experimental-default-type=module scripts/check-crashes.mjs
    node --experimental-default-type=module scripts/check-people.mjs
    node --experimental-default-type=module scripts/check-modern-town.mjs
    node --experimental-default-type=module scripts/check-photographs.mjs
    node --experimental-default-type=module scripts/check-family-tree.mjs
    node --experimental-default-type=module scripts/check-dakota.mjs
    node --experimental-default-type=module scripts/check-links.mjs
    node --experimental-default-type=module scripts/check-globe.mjs
else
    echo "Skipping ride motion, multiplayer page, 2026 traffic, photograph, family tree, 1880 map, link and globe tests (requires Deno or Node with ES module support)"
fi
for file in website/eureka/{js/*.js,js/modern/*.js,data/*.json,vendor/*.js,audio/*.mp3,textures/{,2026/}*.webp}; do
    curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done
for file in research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/*.jpg \
    research/dossiers/places/img/zion-lutheran-cemetery-aerial-2022.jpg \
    research/sources/dakota/img/eureka-aerial-photograph-2025/*.jpg \
    research/sources/dakota/img/eureka-views/*.jpg \
    research/sources/dakota/img/eureka-1887-1937/{p011-edward-isaak,p011-richard-henry-isaak,p011-theodore-isaak,p012-golden-jubilee-organization}.jpg \
    research/sources/dakota/img/eureka-1887-1937/{p016-fred-schamber,p030-august-schumacher,p097-johann-harr,p129-john-keim}.jpg \
    research/sources/dakota/img/eureka-1887-1937/{p143-jacob-keim,p157-fred-netzer,p197-lutheran-ladies-aid,p208-hospital-auxiliary}.jpg \
    research/sources/dakota/img/eureka-1887-1937/p210-american-legion-auxiliary.jpg \
    research/sources/dakota/img/eureka-1887-1937/{p022-main-street-west,p034-straub-store,p071-knickerbocker-hotel,p113-bank-of-eureka,p113-roller-mill,p193-first-lutheran,p195-pioneer-zion,p199-reformed-church,p200-baptist-church,p203-congregational-church,p204-catholic-church,p245-eureka-lake}.jpg \
    research/sources/dakota/img/eureka-south-dakota-northwestern-miller-1900/{p393-farmers-unloading-wheat,p393-street-scene-in-the-fall,p425-grain-warehouses}.jpg; do
    curl -fsS "$url/eureka/archive/${file##*/}" | cmp -s - "$file" || fail "missing Eureka image $file"
done
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/eureka/archive/1898-sheet-6.jpg") == 404 ]] || fail "unknown survey sheet should return 404"

[[ $home == *'href="/borders/"'* ]] || fail "the home page doesn't link to /borders/"
check_redirect borders borders/
php scripts/check-borders.php
for file in website/borders/{borders.css,js/*.js,data/*.json}; do
    curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done

check_redirect dakota dakota/
php scripts/check-dakota.php
for file in website/dakota/{dakota.css,js/*.js,data/*.{json,webp}}; do
    curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done

[[ $home == *'href="/family-tree/"'* ]] || fail "the home page doesn't link to /family-tree/"
check_redirect family-tree family-tree/
for file in website/family-tree/{tree.css,js/*.js,data/*.json,img/*.webp}; do
    curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done

check_redirect globe globe/
for file in website/globe/{globe.css,js/*.js,data/*,img/*.webp}; do
    curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done

# The encyclopedia: this site's articles, then every feature with invented ones
[[ $home == *'href="/history/"'* ]] || fail "the home page doesn't link to the encyclopedia"
check_redirect history history/
index=$(curl -fsS "$url/history/") && previews=$(curl -fsS "$url/history/index.json") || fail "the encyclopedia isn't served"
for file in website/history/*.md; do
    slug=$(basename "$file" .md)
    curl -fsS "$url/history/$slug" >/dev/null && [[ $index == *"/history/$slug\""* && $previews == *"\"$slug\":"* ]] || fail "$slug isn't published"
done
php scripts/check-articles.php
php scripts/check-history.php
for file in website/history/{history.css,search.js,links.js,links.css}; do
    curl -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
done

# Each page must hold exactly its file's text, as HTML. The class that marks
# the drop cap is left out, and so is what lib/assets.php and index.php add to a picture.
check_page() {
    local file=$1 path=$2 html
    html=$(render <"$file")
    page=$(curl -fsS "$url$path" | sed -E 's/<p class="drop-cap">/<p>/
        s~<a href="(/img/[^"]+)"><img ([^>]*)src="/img/screen/[^"]+"([^>]*)></a>~<img \2src="\1"\3>~
        s~<img width="[0-9]+" height="[0-9]+" (loading="lazy" )?src=~<img src=~') || fail "$path isn't served"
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

# Every address the site has had, the sitemap, canonical links and unknown addresses
php scripts/check-urls.php "$url"

! php_errors >/dev/null || fail "PHP errors while serving the pages above"
echo "All checks passed"
