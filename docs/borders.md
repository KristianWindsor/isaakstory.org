# Editing the border map

Run `php -S localhost:8000 -t website website/index.php` and open [the map](http://localhost:8000/borders/). The [research dossier](../research/dossiers/topics/changing-borders-1700-2000.md#how-the-map-was-made) gives the sources, the lines that were corrected and the known gaps.

The map runs from 1700 to 2026, set by `FIRST` and `LAST` in [atlas.js](../website/borders/js/atlas.js) and [edit-borders.py](../scripts/edit-borders.py). A year on the slider means the situation on **31 December**, but 2026 shows 28 December, the latest day in the data. Visitors can bookmark a year and a place, such as [Kulm in 1856](http://localhost:8000/borders/#1856/kulm). Keep the `id` of a place or city stable. If an [encyclopedia article](history.md) names that `id` under `borders`, the panel links to it.

## Change the text

Everything readable is in [story.json](../website/borders/data/story.json). A list such as `[[1701, "Kingdom of Prussia"], [1871, "German Empire"]]` gives a value and the first year it applies.

- `names` holds the label of each state on the map, by its code.
- `countries` holds the titles and rulers in the panel.
- `events` holds the timeline. Its text and the `note` of a place can [link to articles](history.md#links-from-the-rest-of-the-site). An event with a `mark` also gets a label under the slider. If the labels don’t all fit, `order` in [main.js](../website/borders/js/main.js) decides which ones stay.
- `places` holds the family’s places, which get rings on the map. `from` and `to` are the years the family lived there, and a link from an article opens the map in the `from` year.

The faces show where each member of the family lived in the chosen year. They come from the globe's [journey.json](../website/globe/data/journey.json) and [places.geojson](../website/globe/data/places.geojson), so a change to someone's homes there shows on both maps. A globe place stands over the border map's place of the same ID in its `borders` field, and otherwise at its own coordinates. Homes beyond the map, in America, gather at its west edge.
- `cities` holds the towns. A lower `rank` appears earlier when zooming in.

## Change the look

The page uses the paper, ink and controls of [the globe](globe.md), and [borders.css](../website/borders/borders.css) starts with the same colors. The map's colors are at the top of [map.js](../website/borders/js/map.js). Each of the six main countries has a muted tint, like an old hand-colored atlas, and a deeper shade for the band inside its borders and for stripes. The tints differ in lightness as well as hue, so that readers with any common kind of color blindness can tell neighbors apart. Check a new color against its neighbors before using it.

The hills come from the globe's `relief-world.webp` and `relief-europe.webp`. [relief.js](../website/borders/js/relief.js) reprojects them once the map is showing, and their bounds there must match `relief` in the globe's `base.json`. The relief fades when zoomed in closer than its pixels.

## Change a border

Describe the change in a file and run the script on it. This needs [uv](https://docs.astral.sh/uv/).

```sh
uv run scripts/edit-borders.py change.json
```

The top of [edit-borders.py](../scripts/edit-borders.py) explains the file and has an example. A change can give one outline as `area`, or several with holes as `areas`. The script edits `map.json` in place, keeps neighboring outlines joined and prints how much land each change covers. Before saving, it compares the outline of each history of rulers and provinces with the one it had, and saves nothing if land has moved.

[build-borders-since-2000.py](../scripts/build-borders-since-2000.py) builds the changes since 2000 from downloaded data, with the front lines in Ukraine from VIINA. Its top explains how to redo a single year, such as 2026 once VIINA has 31 December. It also renumbers the outlines, so the diff is large even for a small change. Commit such an edit on its own and say in the message what moved.

Add the evidence to the dossier. If the change concerns a town, add the town to the list in [check-borders.php](../scripts/check-borders.php).

## How map.json works

The file was built from OpenHistoricalMap and Natural Earth. Coordinates are tenths of a kilometer in an equal-area projection centered on 52° N, 20° E. The projection is in [geo.js](../website/borders/js/geo.js).

- `arcs` are the lines. Each starts with a point, followed by the steps to the next points. Neighbors share one arc, so borders never gap or overlap.
- `regions` are the pieces of land. `r` lists the arcs around each piece. A negative number `i` means arc `~i`, drawn backward. `h` is its history, in groups of three: years since 1700, an index into `units` and an index into `territories`. The index −1 means none.
- `units` say who holds the land: the code of the state it belongs to, a title if the name in `story.json` doesn’t fit, the code of an occupier or overlord, and a note. Zero means none.
- `territories` are provinces and autonomous areas.
- `sides` gives the region to the left and right of each arc, or −1. `outside` holds land beyond the mapped area. `lakes` and `rivers` are drawn on top.
- `credit` is the notice for the lines in Ukraine since 2022, which come from VIINA under the Open Database License. Keep it, and the credit on the page.

## Check it

Run `scripts/check.sh`. It confirms that outlines close, years are in order, every state has a name, and well-known towns have the right ruler in key years. Then open the page. Try the slider, the play button and a few places, and look at it on a narrow touchscreen. Drag the map around to check that it still moves smoothly.
