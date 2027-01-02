# Editing the homepage

Run `php -S localhost:8000 -t website website/index.php` and open [the homepage](http://localhost:8000/). The text is in [index.php](../website/index.php). The styles and images are in [website/home](../website/home/), and no other page loads them.

The *Mosel* header has two sizes. At 760 CSS pixels wide or less the browser uses `crossing-small.webp` (960 × 320). Larger screens use `crossing.webp` (2100 × 700). Keep both shores in the same positions in both files.

The title fonts contain just the letters in “The” (Fraunces italic) and “Isaak Story” (Fraunces bold). The small heading above it uses “A FAMILY HISTORY” (DM Sans bold). The drop cap uses only “M” (Cormorant Garamond). If the wording changes, make the affected subset again from the full font with `pyftsubset`, for example

```sh
pyftsubset /path/to/fraunces-bold.woff2 --text='Isaak Story' --flavor=woff2 --no-recalc-timestamp --output-file=website/home/fonts/fraunces-bold.woff2
```

Keep font and decoration URLs in the homepage head in `index.php` so `assetUrl()` marks them for caching. The two title preloads must use the same URLs as their font faces.

The aged paper runs from the title to the footer. `home.css` flips every other copy of `paper.webp` vertically to hide the seams. The `paper-white` filter removes the cream tint at the edges of the *Mosel* painting so the paper shows through.

Each entry has a picture, a link and a sentence or two. The link’s clickable area covers the whole illustrated entry, so give each one only a single link. The link to About stays beside Kristian Windsor’s signature at the bottom, opposite the same 1930 photograph as on the About page.

## Add an entry

Every page at the top level of the site needs one, except the novel.

1. Copy a `<section class="entry">` in index.php and put it beside related pages. Write its link, text and alt text. The homepage [fetches ahead](loading.md) what these pages start with, from the first entry to the last.
2. Add its picture to `website/home/` and to the table below.

## Replace a picture

Use WebP files under 100 KB. Keep the five screenshots at 960 × 720 and take them again if the page they show changes noticeably.

| File | Source |
|---|---|
| `eureka.webp` | [The store comparison](http://localhost:8000/eureka/#1893/photo/hardware), without the slider’s handle |
| `globe.webp` | [The globe](http://localhost:8000/globe/#journey/europe) in a 600 × 450 window, just after the *Mosel* leaves Southampton, without anything over the map |
| `dakota.webp` | [The 1880 map](http://localhost:8000/dakota/) in Compare, with the side panel closed, cropped to 4:3 around the divider, without the other controls |
| `family-tree.webp` | [The family tree](http://localhost:8000/family-tree/) in a 600 × 450 window, without its header and footer |
| `encyclopedia.webp` | A transparent 480 × 320 drawing of an open book. The wheat on the right page comes from [the site icon](../website/favicon.svg) via `home.css`. |
| `borders.webp` | [The globe in 1805](http://localhost:8000/borders/#1805), with the family at Pabianice, turned to show Europe and the Atlantic, without the buttons on the map |
| `novel.webp` | Pabianice Castle from chapter three, `website/img/photos/1814-pabianice-castle.jpg` |
