# How the site loads quickly

[assets.php](../website/lib/assets.php) sends every file, so that a browser downloads it once and pages don't wait for one file to name the next. Nothing has to be built or updated by hand after a change. `scripts/check-loading.php`, which `scripts/check.sh` runs, tests all of this.

- **Kept files.** A page names its scripts and styles with a mark of their contents, like `/style.css?v=…`. Browsers keep such a file for good, and a change gives it a new address. Everything else, such as pictures and data, is kept too, but the browser asks each time whether it has changed. It keeps the Sanborn maps and other plates in `/eureka/archive/` for a day without asking.
- **Compression.** The server compresses each version of a text file once and keeps the result in the system's temporary folder.
- **Interactive pages.** The router puts the styles of an `index.html` into the page and lists all its scripts at the top, following their imports. An import map gives the marked address of each. Write imports and `<script>` tags as usual, without marks.
- **Data.** If a page always fetches a file at the start, add a `<link rel="preload">` for it to the `index.html`. Leave out large pictures that can wait for the scripts, because everything preloaded shares the connection.
- **The homepage** fetches what `/eureka/` starts with, about 1.5 MB, in the background once it has loaded itself. Phones get the smaller textures. It doesn't do this on a slow connection or if the visitor saves data, and Safari doesn't support it.
- **Links.** On the homepage and in the encyclopedia and novel, Chrome and Edge fetch a page as soon as the pointer rests on its link.
- **Several visitors.** The [Dockerfile](../Dockerfile) starts four workers, because each one sends a single file at a time. For the same locally, start the server with `PHP_CLI_SERVER_WORKERS=4`.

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

Phones load half-size copies of the 3D town's textures. After changing one in `website/eureka/textures/`, make its copy again:

```sh
cd website/eureka/textures
for name in walls ground; do
    cwebp -q 80 -m 6 -resize 1024 0 $name.webp -o $name-small.webp
    cwebp -q 80 -m 6 -resize 1024 0 $name-height.webp -o $name-small-height.webp
done
```
