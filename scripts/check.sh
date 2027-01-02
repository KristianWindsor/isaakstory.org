#!/usr/bin/env bash
# Checks PHP syntax, navigation, every chapter, and every redirect.
# Every pull request runs this too. Once the site is up, the parts at the end run side by side,
# as many at a time as the computer has processors. CHECK_JOBS=1 runs them one after another.
set -euo pipefail
cd "$(dirname "$0")/.."

for file in $(git ls-files '*.php'); do php -l "$file"; done

# The server's log and the output of each part below
tmp=$(mktemp -d)
log=$tmp/server.log
php_errors() { grep -E 'PHP (Warning|Fatal error)' "$log"; }
fail() { echo "FAIL: $1"; php_errors; exit 1; }

# A process and everything it started, children first
descendants() {
    local child
    for child in $(pgrep -P "$1"); do descendants "$child"; done
    echo "$1"
}
server='' pids=()
stop_all() {
    set +eu
    kill $(for pid in $server ${pids[*]}; do descendants "$pid"; done) 2>/dev/null
    rm -f "$tmp"/*.log
    rmdir "$tmp"
}
trap stop_all EXIT
trap 'exit 131' QUIT # the one signal that skips the EXIT trap

# The Dockerfile's command, on a free local port. Its workers would outlive it.
PHP_CLI_SERVER_WORKERS=4 php -d display_errors=0 -d log_errors=1 -S 127.0.0.1:0 -t website website/index.php >"$log" 2>&1 &
server=$!
disown # so that Bash doesn't report the kill below
until url=$(grep -om1 'http://[0-9.:]*' "$log"); do
    kill -0 $server 2>/dev/null || fail "the server didn't start: $(cat "$log")"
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
for path in $(grep -oE '/home/[a-z0-9./-]+' <<<"$home"); do
    curl -fsS "$url$path" | cmp -s - "website$path" || fail "incorrect response for $path"
done

check_redirect novel novel/

# What a change elsewhere has to keep in step: the agents' instructions, and the list of files that deploy the site
in_step() {
    git ls-files -z -- '*.md' | ruby scripts/check-front-matter.rb
    php scripts/check-instructions.php
    php scripts/check-deploy.php
    scripts/check-preview.sh
}

# How files reach a browser, and what each interactive page lists in advance
loading() {
    php scripts/check-loading.php "$url"
    scripts/shrink-photos.sh --check
}

# JavaScript checks run under Deno with the permissions before --, or under Node, which needs none
if command -v deno >/dev/null; then
    runtime=deno
elif command -v node >/dev/null && [[ $(node -p 'parseInt(process.versions.node)') -ge 23 ]]; then
    runtime=node
elif command -v node >/dev/null && node --experimental-default-type=module --version >/dev/null 2>&1; then
    runtime=old-node
else
    runtime=''
    echo "Skipping ride motion, multiplayer page, 2026 traffic, tour, photograph, family tree, 1880 map, link and globe tests (requires Deno or Node with ES module support)"
fi
js() {
    local allow=()
    while [[ $1 != -- ]]; do allow+=("$1"); shift; done
    shift
    case $runtime in
        deno) deno run --no-config --no-lock "${allow[@]}" "$@" ;;
        node) node "$@" ;;
        old-node) node --experimental-default-type=module "$@" ;;
    esac
}
# What the checks of the town may do under Deno
full=(--allow-read --allow-write --allow-env)

town() {
    [[ $home == *'href="/eureka/"'* ]] || fail "the home page doesn't link to /eureka/"
    check_redirect eureka eureka/
    php scripts/check-eureka.php
    for file in website/eureka/{js/*.js,js/modern/*.js,data/*.json,vendor/*.js,audio/*.mp3,textures/{,2026/}*.webp}; do
        curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
    done
    for file in research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/*.jpg \
        research/dossiers/places/img/zion-lutheran-cemetery-aerial-2022.jpg \
        research/sources/dakota/img/eureka-aerial-photograph-2025/*.jpg \
        research/sources/dakota/img/eureka-views/*.jpg \
        research/sources/dakota/img/eureka-1887-1937/{p011-edward-isaak,p011-richard-henry-isaak,p012-golden-jubilee-organization,p097-johann-harr,p129-john-keim,p143-jacob-keim,p197-lutheran-ladies-aid,p211-girl-scouts}.jpg \
        research/sources/dakota/img/eureka-1887-1937/{p022-main-street-west,p033-pioneer-fire-department,p034-straub-store,p071-knickerbocker-hotel,p113-bank-of-eureka,p113-roller-mill,p170-creamery,p182-pioneer-school,p193-first-lutheran,p195-pioneer-zion,p199-reformed-church,p200-baptist-church,p203-congregational-church,p204-catholic-church,p241-lutheran-college,p245-eureka-lake}.jpg \
        research/sources/dakota/img/eureka-south-dakota-northwestern-miller-1900/{p393-farmers-unloading-wheat,p393-street-scene-in-the-fall,p425-grain-warehouses}.jpg; do
        curl -fsS "$url/eureka/archive/${file##*/}" | cmp -s - "$file" || fail "missing Eureka image $file"
    done
    [[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/eureka/archive/1898-sheet-6.jpg") == 404 ]] || fail "unknown survey sheet should return 404"
}

borders() {
    [[ $home == *'href="/borders/"'* ]] || fail "the home page doesn't link to /borders/"
    check_redirect borders borders/
    php scripts/check-borders.php
    for file in website/borders/{borders.css,js/*.js,data/*.json}; do
        curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
    done
}

county_map() {
    check_redirect dakota dakota/
    php scripts/check-dakota.php
    for file in website/dakota/{dakota.css,js/*.js,data/*.{json,webp}}; do
        curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
    done
}

family_tree() {
    [[ $home == *'href="/family-tree/"'* ]] || fail "the home page doesn't link to /family-tree/"
    check_redirect family-tree family-tree/
    for file in website/family-tree/{tree.css,js/*.js,data/*.json,img/*.webp}; do
        curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
    done
}

globe() {
    check_redirect globe globe/
    for file in website/globe/{globe.css,js/*.js,data/*,img/*.webp}; do
        curl --compressed -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
    done
}

# The encyclopedia: this site's articles. check-history.php tries every feature with invented ones.
encyclopedia() {
    [[ $home == *'href="/history/"'* ]] || fail "the home page doesn't link to the encyclopedia"
    check_redirect history history/
    index=$(curl -fsS "$url/history/") && previews=$(curl -fsS "$url/history/index.json") || fail "the encyclopedia isn't served"
    for file in website/history/*.md; do
        slug=$(basename "$file" .md)
        curl -fsS "$url/history/$slug" >/dev/null && [[ $index == *"/history/$slug\""* && $previews == *"\"$slug\":"* ]] || fail "$slug isn't published"
    done
    php scripts/check-articles.php
    for file in website/history/{history.css,search.js,links.js,links.css}; do
        curl -fsS "$url/${file#website/}" | cmp -s - "$file" || fail "incorrect response for $file"
    done
}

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

# Check the index and both directions of chapter navigation in chapter order.
chapters() {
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
}

# Starts a part once fewer than $slots are running. Its output waits in a file until it ends.
slots=${CHECK_JOBS:-$(getconf _NPROCESSORS_ONLN)}
[[ $slots =~ ^[1-9][0-9]*$ ]] || fail "CHECK_JOBS should be how many parts may run at a time, such as 1"
names=() starts=() failed=() times=''
run() {
    local i=${#names[@]} name=$*
    [[ $1 != js ]] || name=${name##* -- }
    finish_while "$slots"
    "$@" >"$tmp/$i.log" 2>&1 &
    pids[i]=$!
    names[i]=$name
    starts[i]=$SECONDS
}
# Prints the output of each part that has ended, until fewer than $1 are running
finish_while() {
    local i status
    while :; do
        for i in ${!pids[@]}; do
            if kill -0 "${pids[i]}" 2>/dev/null; then continue; fi
            if wait "${pids[i]}"; then status=0; else status=$?; fi
            cat "$tmp/$i.log"
            if ((status)); then
                echo "FAIL: ${names[i]} (exit status $status)"
                failed+=("${names[i]}")
            fi
            times+="$((SECONDS - starts[i])) s ${names[i]}"$'\n'
            unset "pids[i]"
        done
        if ((${#pids[@]} < $1)); then return; fi
        sleep 0.1
    done
}
js_part() { if [[ -n $runtime ]]; then run js "$@"; fi; }

# The slowest first, so that the last to start end soon after
js_part --allow-read=website/family-tree,website/history -- scripts/check-family-tree.mjs
js_part "${full[@]}" -- scripts/check-modern-town.mjs
js_part "${full[@]}" -- scripts/check-people.mjs
run encyclopedia
run php scripts/check-multiplayer.php
js_part "${full[@]}" -- scripts/check-crashes.mjs
# Every address the site has had, the sitemap, canonical links and unknown addresses
run php scripts/check-urls.php "$url"
js_part "${full[@]}" -- scripts/match-buildings.mjs --check
js_part "${full[@]}" -- scripts/check-shared-crashes.mjs
run php scripts/check-history.php
run in_step
js_part --allow-read=website,research -- scripts/check-globe.mjs
run borders
run town
js_part "${full[@]}" -- scripts/tour.mjs check
run loading
run county_map
run family_tree
run globe
run chapters
js_part "${full[@]}" -- scripts/check-rides.mjs
js_part "${full[@]}" -- scripts/check-multiplayer.mjs
js_part --allow-read=website/eureka/data -- scripts/check-photographs.mjs
js_part --allow-read=website/dakota -- scripts/check-dakota.mjs
js_part --allow-read=website/history -- scripts/check-links.mjs
finish_while 1

list() { paste -sd, - | sed 's/,/, /g'; }
echo "Slowest: $(sort -rn <<<"$times" | head -3 | list)"
((${#failed[@]} == 0)) || fail "${#failed[@]} of ${#names[@]} parts failed: $(printf '%s\n' "${failed[@]}" | list)"
! php_errors >/dev/null || fail "PHP errors while serving the pages above"
echo "All checks passed in $SECONDS s"
