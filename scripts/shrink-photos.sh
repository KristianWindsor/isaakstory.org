#!/usr/bin/env bash
# Make a copy for the screen of every photograph and map over 250 KB that doesn't have one yet, twice as wide as
# the text of a page. The scans stay as they are. To replace a copy, delete it first. Requires a recent cwebp (brew install webp).
set -euo pipefail
cd "$(dirname "$0")/../website/img"

book=../../research/sources/dakota/img/eureka-1887-1937
find photos maps "$book/p012-golden-jubilee-organization.jpg" "$book/p197-lutheran-ladies-aid.jpg" \
    -type f \( -name '*.jpg' -o -name '*.png' \) -size +250000c | sort | while read -r scan; do
    copy=screen/$(basename "${scan%.*}").webp
    [[ -e $copy ]] && continue
    if [[ ${1:-} == --check ]]; then
        echo "website/img/$scan needs a copy for the screen: run scripts/shrink-photos.sh" >&2
        exit 1
    fi
    mkdir -p screen
    cwebp -quiet -q 82 -m 6 -resize 1216 0 -resize_mode down_only "$scan" -o "$copy"
    echo "$scan: $(($(wc -c <"$scan") / 1024)) KB, on screen $(($(wc -c <"$copy") / 1024)) KB"
done
