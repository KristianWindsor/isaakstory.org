# How the site loads quickly

[assets.php](../website/lib/assets.php) sends every file, so that a browser downloads it once and pages don't wait for one file to name the next. Nothing has to be built or updated by hand after a change. `scripts/check-loading.php`, which `scripts/check.sh` runs, tests all of this apart from the homepage's script.

- **Kept files.** A page names its scripts and styles with a mark of their contents, like `/style.css?v=…`, and an interactive page does the same for its data and pictures. Browsers keep such a file for good, and a change gives it a new address. Everything else, such as the photographs, is kept too, but the browser asks each time whether it has changed. It keeps the Sanborn maps and other plates in `/eureka/archive/` for a day without asking.
- **Compression.** The server compresses each version of a text file once and keeps the result in the system's temporary folder.
- **Interrupted pictures.** A click often cuts off a download. The server sends pictures and sounds with an exact mark and in parts if asked, so that Chrome asks only for what's missing.
- **Interactive pages.** The router puts the styles of an `index.html` into the page and lists all its scripts at the top, following their imports. An import map gives the marked address of each. Write imports and `<script>` tags as usual, without marks.
- **Data and pictures.** If an interactive page always fetches a file at the start, add a `<link rel="preload">` for it to the `index.html`. Everything preloaded shares the connection, so list large pictures, and whatever else can wait for the scripts, as `<link rel="prefetch">` in the `<template>` below instead. The page itself ignores that list, but the homepage fetches what's on it ahead of a visit. With `media="not all"` the homepage skips a file too, and the list only gives it its permanent address. Write both kinds of address without marks. The scripts have to look up the marked one, as in `fetch(import.meta.resolve('/globe/data/water.json'))`. Otherwise the browser downloads the file twice.
- **The homepage** fetches what the pages behind its entries start with, once it has loaded itself and the pictures that the visitor can soon scroll to. It goes through them in order, but a page whose entry the mouse touches goes first. That's about 4.6 MB on a computer and 3.8 MB on a phone, which gets smaller textures. It does this on slow connections too, where it helps most, but not if the visitor has asked the browser to save data. A click on a link stops the downloads for all other pages, and they go on when the visitor comes back.
- **Links.** On the homepage and in the encyclopedia and novel, Chrome and Edge fetch a page as soon as the pointer rests on its link.
- **Several visitors.** The [Dockerfile](../Dockerfile) starts four workers, because each one sends a single file at a time. For the same locally, start the server with `PHP_CLI_SERVER_WORKERS=4`.

## The 3D town

- **Starting.** The pictures of the walls and the ground take the longest to arrive and unpack. `skins` in [materials.js](../website/eureka/js/materials.js) does that in a worker while the page builds the town. Meanwhile the graphics card prepares its programs with the stand-ins of `rehearse` in [main.js](../website/eureka/js/main.js). A new material for the town, its people or its wagons needs a stand-in too, or the first picture waits for it. A shader over a whole picture, such as the sky's, uses `Wash` in [wash.js](../website/eureka/js/wash.js) and is prepared as soon as it exists.
- **Finding places for people** means trying thousands of spots. Whatever checks a spot, like `inTraffic` in [life.js](../website/eureka/js/life.js) and `spots` in [players.js](../website/eureka/js/players.js), should look only at what stands nearby.
- **Drawing.** Three.js skips whatever is out of sight, but it can't tell where people and wagons have moved to. `muster` in life.js tells it every frame, for the meshes in `life.parties`. A new mesh of them belongs on that list, or it vanishes when they leave the place where they started. The ground is drawn after the town, because it takes the most work and buildings hide much of it. [What else happens in a frame](eureka.md#light-sky-and-ground) is in the town's guide.

## Site icons

[favicon.svg](../website/favicon.svg) is the original drawing. It changes color on dark tabs. The home screen icons use the rust version on cream, with extra room around the wheat in the maskable icon so a round crop keeps the tips.

After editing the SVG, make the other sizes with Inkscape and ImageMagick from the repository root.

```sh
(
set -eu
cd website
build=$(mktemp -d)
inkscape favicon.svg -w 2048 -o "$build/wheat.png"
magick "$build/wheat.png" -strip -depth 8 -define icon:auto-resize=48,32,16 favicon.ico
magick "$build/wheat.png" -resize 96x96 -strip -depth 8 PNG32:favicon-96x96.png
tile() {
    magick "$build/wheat.png" -resize "$1x$1" -background '#fcefd6' -gravity center \
        -extent "$2x$2" -alpha remove -alpha off -strip -depth 8 "PNG24:$3"
}
tile 144 180 apple-touch-icon.png
tile 154 192 icons/icon-192.png
tile 410 512 icons/icon-512.png
tile 300 512 icons/maskable-512.png
rm "$build/wheat.png"
rmdir "$build"
)
```

## Photographs

Articles and chapters show the copy in `website/img/screen/` of a photograph or map over 250 KB, and a click opens the full scan. The 3D town compares the full scans themselves. Run `scripts/shrink-photos.sh` after adding a picture. After replacing one, delete its old copy first, because nothing notices that it's out of date. Keep using the scan's address in Markdown.

Phones load half-size copies of the 3D town's textures. `scripts/build-eureka-ground.py` makes those of the ground. After changing the walls in `website/eureka/textures/`, make their copies again:

```sh
cd website/eureka/textures
cwebp -q 80 -m 6 -resize 1024 0 walls.webp -o walls-small.webp
cwebp -q 80 -m 6 -resize 1024 0 walls-height.webp -o walls-small-height.webp
```
