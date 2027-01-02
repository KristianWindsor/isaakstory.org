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

Use WebP files under 100 KB. Keep the five screenshots at 960 × 720 and take them again if the page they show changes noticeably. They all have [moving pictures](#moving-pictures) that start from the still, so take those with [the script](#take-the-screenshots-again), which makes both.

| File | Source |
|---|---|
| `eureka.webp` | [The store comparison](http://localhost:8000/eureka/#1893/photo/hardware), without the slider’s handle. By the script |
| `globe.webp` | [The globe](http://localhost:8000/globe/#journey/europe) in a 480 × 360 window, just after the *Mosel* leaves Southampton, without anything over the map. By the script |
| `dakota.webp` | [The 1880 map](http://localhost:8000/dakota/) in Compare, with the side panel closed, cropped to 4:3 around the divider, without the other controls. By the script |
| `family-tree.webp` | [The family tree](http://localhost:8000/family-tree/) in a 600 × 450 window, without its header and footer. By the script |
| `encyclopedia.webp` | A transparent 480 × 320 drawing of an open book. The wheat on the right page comes from [the site icon](../website/favicon.svg) via `home.css`. |
| `borders.webp` | [Europe in 2026](http://localhost:8000/borders/#2026), seen from above without the controls, town names or family pins. By the script |
| `novel.webp` | Pabianice Castle from chapter three, `website/img/photos/1814-pabianice-castle.jpg` |

## Moving pictures

Hover anywhere in an entry, including its text, picture or the space between, or tab to its link. [previews.js](../website/home/previews.js) keeps the picture moving as you cross the row. Move over the picture of Eureka or the county map to control its divider. Hold still for a moment to resume playback. The header responds to the painting.

On phones and tablets, scrolling chooses one picture at a time. Of those at least 60% in view, the one nearest a line 30% down the screen plays after 0.4 seconds. A finger can still scroll or open a link. Moving a mouse switches back to pointer control.

The script loads after the page, its pictures and the pages it [fetches ahead](loading.md). It fetches the previews within a quarter screen of the viewport, one at a time, starting with the active one. Scrolling through all seven can add about 3.1 MB. A click on a link stops the downloads. Reduced motion and data saving skip them. Leaving the entry brings back the still.

### How the scenes work

- **The header.** The *Mosel* pitches on the waves. `crossing-ship.webp` is the ship cut out of the painting. `crossing-sea.webp` fills in what she hid, painted in with the LaMa inpainting model and with the sun redrawn round. A canvas adds the gulls, bow spray, smoke strokes and moving highlights on the breakers. If the painting changes, check the cutouts, the sky that covers the three printed gulls and the paths in `voyage`. They use the large painting’s 2100 × 700 coordinates.
- **Eureka.** The divider sweeps from the old photograph to the model. The camera rises from the photographer’s tripod and circles back to it. The retake script moves the camera only while filming. Check the view from the highest point if the store’s camera changes.
- **The journey.** The globe plays its own crossing from just beyond Southampton, past the iceberg and into New York Harbor. The film holds on the New York pin before dissolving back to the start.
- **The county map.** A line traces Gottlieb’s farm on the 1880 map and stays over the same fields in the aerial view. Its corners in `compare` are in the 960 × 720 image. Check them against both halves after a retake.
- **The family tree.** The camera moves around the trunk and up toward the crown before returning to the opening view. The preview shows the five names from Karl to Allegra. Each name stays on one side of its fork. If the tree’s framing changes, check the camera and label positions in `treeCamera` against the view in `scene.js`.
- **The encyclopedia.** One leaf turns over the spine and settles on the left.
- **The border map.** The view stays fixed on Europe as the borders change. The three numbers in `data-years` give the latest year, the earliest year and the frames per second. The film holds on 2026 for half a second, then shows a year per frame back to 1700. Keep the counter in step with the capture script.

Both comparisons use `data-left` and `data-right` for the full pictures, `data-divider` for the divider on a transparent background and `data-split` for its position in percent. The four films are silent H.264 MP4s. The pictures and comparison layers work without video playback.

### Take the screenshots again

With [the site running](#editing-the-homepage) on port 8000, in this worktree:

```sh
deno run --allow-all scripts/homepage-pictures.mjs                  # all five
deno run --allow-all scripts/homepage-pictures.mjs tree borders     # or some of eureka, globe, dakota, tree and borders
```

It takes a few minutes, with headless Chrome on the graphics card, ImageMagick, cwebp and ffmpeg. It writes each still and its preview files in place and says where the dividers stand, which must agree with `data-split`. Look at the result before committing it, and keep the films under about 1 MB.
