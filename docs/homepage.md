# Editing the homepage

Run `php -S localhost:8000 -t website website/index.php` and open [the homepage](http://localhost:8000/). The text is in [index.php](../website/index.php). The styles and images are in [website/home](../website/home/), and no other page loads them.

The header uses `crossing.webp`, a 2100 × 700 illustration of the *Mosel*. Keep the full width visible on phones so both shores stay in view. The paper texture and fonts are local to the homepage.

Each entry has a picture, a link and a sentence or two. The link’s clickable area covers the whole illustrated entry, so give each one only a single link. The link to About stays beside Kristian Windsor’s signature at the bottom, opposite the same 1930 photograph as on the About page.

## Add an entry

Every page at the top level of the site needs one, except the novel.

1. Copy a `<section class="entry">` in index.php and put it beside related pages. Write its link, text and alt text. The homepage [fetches ahead](loading.md) what these pages start with, from the first entry to the last.
2. Add its picture to `website/home/` and to the table below.

## Replace a picture

Entry pictures are 960 × 720 WebP files under 100 KB. Five are screenshots, so take them again if the page they show changes noticeably.

| File | Source |
|---|---|
| `eureka.webp` | [The store comparison](http://localhost:8000/eureka/#1893/photo/hardware), without the slider’s handle |
| `globe.webp` | [The globe](http://localhost:8000/globe/#journey/europe) in a 600 × 450 window, just after the *Mosel* leaves Southampton, without anything over the map |
| `dakota.webp` | [The 1880 map](http://localhost:8000/dakota/) in Compare, with the side panel closed, cropped to 4:3 around the divider, without the other controls |
| `family-tree.webp` | [The family tree](http://localhost:8000/family-tree/) in a 600 × 450 window, without its header and footer |
| `encyclopedia.webp` | A catalog card designed for the homepage using the [family portrait](../website/img/photos/1890-gottlieb-louise-isaak-family.jpg) and details from the [Gottlieb Isaak article](../website/history/gottlieb-isaak-1834.md) |
| `borders.webp` | [The globe in 1805](http://localhost:8000/borders/#1805), with the family at Pabianice, turned to show Europe and the Atlantic, without the buttons on the map |
| `novel.webp` | Pabianice Castle from chapter three, `website/img/photos/1814-pabianice-castle.jpg` |
