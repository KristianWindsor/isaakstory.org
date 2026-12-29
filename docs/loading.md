# How the site loads quickly

[assets.php](../website/lib/assets.php) sends every file, so that a browser downloads it once and pages don't wait for one file to name the next. Nothing has to be built or updated by hand after a change. `scripts/check-loading.php`, which `scripts/check.sh` runs, tests all of this.

- **Kept files.** A page names its scripts and styles with a mark of their contents, like `/style.css?v=…`. Browsers keep such a file for good, and a change gives it a new address. Everything else, such as pictures and data, is kept too, but the browser asks each time whether it has changed.
- **Compression.** The server compresses each version of a text file once and keeps the result in the system's temporary folder.
- **Interactive pages.** The router puts the styles of an `index.html` into the page and lists all its scripts at the top, following their imports. An import map gives the marked address of each. Write imports and `<script>` tags as usual, without marks.
- **Data.** If a page always fetches a file at the start, add a `<link rel="preload">` for it to the `index.html`. Leave out large pictures that can wait for the scripts, because everything preloaded shares the connection.
- **The homepage** fetches what `/eureka/` starts with, about 1.5 MB, in the background once it has loaded itself. Phones get the smaller textures. It doesn't do this on a slow connection or if the visitor saves data, and Safari doesn't support it.
- **Links.** In Chrome and Edge, resting the pointer on a link fetches the page.

## Photographs

Pages show the copy in `website/img/screen/` of a photograph or map over 250 KB, and a click opens the full scan. Run `scripts/shrink-photos.sh` after adding one. Keep using the scan's address in Markdown.

Phones load half-size copies of the 3D town's textures. After changing one in `website/eureka/textures/`, make its copy again:

```sh
cd website/eureka/textures
for name in walls ground; do
    cwebp -q 80 -m 6 -resize 1024 0 $name.webp -o $name-small.webp
    cwebp -q 80 -m 6 -resize 1024 0 $name-height.webp -o $name-small-height.webp
done
```
