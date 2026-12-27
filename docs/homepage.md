# Editing the homepage

Run `php -S localhost:8000 -t website website/index.php` and open [the homepage](http://localhost:8000/). The text is in [index.php](../website/index.php). The styles and images are in [website/home](../website/home/), and no other page loads them.

Each entry has a picture, a link and a sentence or two. The link’s clickable area covers the whole entry, so give each entry only one.

- The encyclopedia appears once `website/history/index.json` has an entry. Its picture is a list of the first five articles. An entry without a `title` shows its slug.
- The Map Gallery link goes away when `website/img/map-gallery.md` is removed.

## Replace a picture

Pictures are 960 × 720 WebP files under 100 KB. Three are screenshots, so take them again if the page they show changes noticeably.

| File | Source |
|---|---|
| `eureka.webp` | [The store comparison](http://localhost:8000/eureka/#1893/photo/hardware), without the slider’s handle |
| `family-tree.webp` | [The family tree](http://localhost:8000/family-tree/) in a 600 × 450 window, without its header and footer |
| `borders.webp` | [The map in 1815](http://localhost:8000/borders/#1815/kulm) in a 600 × 640 window, without the buttons on the map |
| `novel.webp` | Pabianice Castle from chapter three, `website/img/photos/1814-pabianice-castle.jpg` |
| `photographs.webp` | Allegra in 1930, `website/img/photos/1930-allegra-roesch-grandparents.jpg` |
