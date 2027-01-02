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
| `globe.webp` | [The globe](http://localhost:8000/globe/#journey/europe) in a 600 × 450 window, just after the *Mosel* leaves Southampton, without anything over the map. By the script |
| `dakota.webp` | [The 1880 map](http://localhost:8000/dakota/) in Compare, with the side panel closed, cropped to 4:3 around the divider, without the other controls. By the script |
| `family-tree.webp` | [The family tree](http://localhost:8000/family-tree/) in a 600 × 450 window, without its header and footer. By the script |
| `encyclopedia.webp` | A transparent 480 × 320 drawing of an open book. The wheat on the right page comes from [the site icon](../website/favicon.svg) via `home.css`. |
| `borders.webp` | [The globe in 1805](http://localhost:8000/borders/#1805/pabianice), with the family at Pabianice, turned to show Europe and the Atlantic, without the buttons on the map. By the script |
| `novel.webp` | Pabianice Castle from chapter three, `website/img/photos/1814-pabianice-castle.jpg` |

## Moving pictures

While the mouse rests on a picture, it comes to life, as a video does on YouTube. The *Mosel* sails across the header, and on the journey globe she steams along her route from Southampton toward New York. The divider of the 3D town and of the 1880 map follows the pointer. The family tree turns toward the sunset and back, and the border globe runs through the years. [previews.js](../website/home/previews.js) does this.

On a phone or tablet, as in YouTube’s app, the picture in view comes to life instead: of those at least 60% on screen, the one nearest a line a third of the way down, once it has been that for 0.4 seconds. There the dividers sweep slowly to either side by themselves. A touch on the screen switches to this, and a mouse that moves switches back.

- **Loading.** The homepage loads the script once the page, its pictures and everything it [fetches ahead](loading.md) have arrived. It does so on every device, but not for a visitor who has asked for less motion or to save data. The script then fetches the files in `website/home/previews/`, about 2.3 MB, one picture at a time, with the one under the pointer or in view first. A click on a link stops it until the visitor comes back.
- **Drawing.** Until its picture comes to life, a preview takes no part in the page, so the homepage looks and draws exactly as without it. Each one starts and ends on its still picture. Only the moving layers change from frame to frame, and nothing runs once the picture is left.
- **Comparisons.** `data-left` and `data-right` are the whole picture on either side of the divider, and `data-divider` the divider alone on a transparent background. `data-split` is the divider’s place in the still, in percent of its width.
- **Films.** The journey globe, the tree and the border globe play H.264 MP4 files, which Chrome, Safari, Firefox and Edge can all show. A browser that can’t keeps the still picture. The journey globe’s film is the page’s own voyage, filmed a frame at a time, and its last half second fades into its start. The tree turns 40° in 5 seconds and back, with its branches still, so that the film loops. The border globe shows a year a frame: `data-years` gives the first and last year of the film, the year it starts with and the frames a second. The year in the corner comes from these.
- **The *Mosel*.** `crossing-ship.webp` is the ship cut out of `crossing.webp`, with her smoke and foam. `crossing-sea.webp` holds the sea and sky that she hid, painted in with the LaMa inpainting model and with the sun redrawn round. `SEA` and `SHIP` in previews.js give their places in the large painting. The small painting for phones is the same one made smaller, so the layers fit it too. She comes out from behind the bushes on the left and sails behind the hills of Dakota, which are the painting itself cut to the outlines in `SHORES`. If the painting changes, all of these have to be made again: cut the ship out by her colors, the navy ink, the gray smoke with its pale edge and the white foam, fill in what she covered with an inpainting model, and redraw the sun round.

### Take the screenshots again

With [the site running](#editing-the-homepage) on port 8000, in this worktree:

```sh
deno run --allow-all scripts/homepage-pictures.mjs                  # all five
deno run --allow-all scripts/homepage-pictures.mjs tree borders     # or some of eureka, globe, dakota, tree and borders
```

It takes a few minutes, with headless Chrome on the graphics card, ImageMagick, cwebp and ffmpeg. It writes each still and its preview files in place and says where the dividers stand, which must agree with `data-split`. Look at the result before committing it, and keep the films under about 1 MB.
