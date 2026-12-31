# Editing the border map

Run `php -S localhost:8000 -t website website/index.php` and open [the map](http://localhost:8000/borders/). The [research dossier](../research/dossiers/topics/changing-borders-1700-2000.md#how-the-map-was-made) gives the sources, the lines that were corrected and the known gaps.

The map is a globe. Europe, Turkey and Russia west of the Volga come from [map.json](../website/borders/data/map.json), which was researched and corrected by hand. The rest of the world comes from [world.json](../website/borders/data/world.json), which a script builds from a dataset of the world's states. See [The rest of the world](#the-rest-of-the-world).

The map runs from 1700 to 2026, set by `FIRST` and `LAST` in [atlas.js](../website/borders/js/atlas.js) and [edit-borders.py](../scripts/edit-borders.py). A year on the slider means the situation on **31 December**, but 2026 shows 28 December, the latest day in the data. Visitors can bookmark a year and a place, such as [Kulm in 1856](http://localhost:8000/borders/#1856/kulm). Keep the `id` of a place or city stable. If an [encyclopedia article](history.md) names that `id` under `borders`, the panel links to it.

## Change the text

Everything readable is in [story.json](../website/borders/data/story.json). A list such as `[[1701, "Kingdom of Prussia"], [1871, "German Empire"]]` gives a value and the first year it applies.

- `names` holds the label of each state on the map, by its code.
- `countries` holds the titles and rulers in the panel.
- `events` holds the timeline. Its text and the `note` of a place can [link to articles](history.md#links-from-the-rest-of-the-site). An event with a `mark` also gets a label under the slider. If the labels don’t all fit, `order` in [main.js](../website/borders/js/main.js) decides which ones stay.
- `places` holds the family’s places, which get rings on the map. `from` and `to` are the years the family lived there, and a link from an article opens the map in the `from` year.

The faces show where each member of the family lived in the chosen year. They come from the globe's [journey.json](../website/globe/data/journey.json) and [places.geojson](../website/globe/data/places.geojson), so a change to someone's homes there shows on both maps. A globe place stands over the border map's place of the same ID in its `borders` field, and otherwise at its own coordinates.
- `cities` holds the towns. A lower `rank` appears earlier when zooming in.

## Change the look

The page uses the paper, ink and controls of [the globe](globe.md), and [borders.css](../website/borders/borders.css) starts with the same colors. [globe.js](../website/borders/js/globe.js) draws the globe with the migration globe's `View`, which turns and zooms it, and `Ground`, which draws the sea, hills, lakes and rivers. It leaves out the globe's own land, coasts and close waterways and paints the land itself, so a change to those two files of the globe shows on both pages.

The map's colors are at the top of [map.js](../website/borders/js/map.js). Each of the seven main countries has a muted tint, like an old hand-colored atlas, and a deeper shade for the band inside its borders and for stripes. The tints differ in lightness as well as hue, so that readers with any common kind of color blindness can tell neighbors apart. Check a new color against its neighbors before using it. Land that no state held is the globe's plain paper.

The names, towns and family are drawn on a second canvas over the globe by `Labels` in map.js. To find room for the names, the globe draws a small picture of the land in which each piece has the color of its name.

## Change a border

Describe the change in a file and run the script on it. This needs [uv](https://docs.astral.sh/uv/).

```sh
uv run scripts/edit-borders.py change.json
```

The top of [edit-borders.py](../scripts/edit-borders.py) explains the file and has an example. A change can give one outline as `area`, or several with holes as `areas`. The script edits `map.json` in place, keeps neighboring outlines joined and prints how much land each change covers. Before saving, it compares the outline of each history of rulers and provinces with the one it had, and saves nothing if land has moved.

[build-borders-since-2000.py](../scripts/build-borders-since-2000.py) builds the changes since 2000 from downloaded data, with the front lines in Ukraine from VIINA. Its top explains how to redo a single year, such as 2026 once VIINA has 31 December. It also renumbers the outlines, so the diff is large even for a small change. Commit such an edit on its own and say in the message what moved.

Add the evidence to the dossier. If the change concerns a town, add the town to the list in [check-borders.php](../scripts/check-borders.php).

These tools edit map.json only. Run build-borders-world.py again after a change to the outer edge of map.json, which is rare, so that world.json starts where map.json stops.

## The rest of the world

[build-borders-world.py](../scripts/build-borders-world.py) builds world.json from release 0.2.2 of [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), the Seshat Global History Databank's dataset of the world's states, under CC BY 4.0, and from the states and territories of the United States in OpenHistoricalMap. It takes about five minutes after a download of about 260 MB.

```sh
uv run scripts/build-borders-world.py FOLDER --download
```

The land is the globe's, from `base.json`, without its lakes, which the globe draws on top, and without the land map.json covers. Thin slivers that lie between map.json's outlines and the land it leaves out, along the edge where the two meet, come to world.json too. Cliopatria draws the land each state controlled rather than the borders of treaties, in frames a few years apart, with coarse outlines and some slips. The script

- drops a part of a state that lies far from the rest of it and that none of the state's other frames has, and a short frame drawn in the wrong place, like the Dutch East Indies over Persia,
- gives land that a coarse outline leaves out, within about 20 km, to the state beside it, and land that no outline ever covers, as around Lake Ontario, the history of the neighbor it shares the most border with,
- gives a stretch of land without a state that states and the sea enclose to the state beside it, if it is smaller than 25,000 km², and an island under 10,000 km² that no outline covers to the state of the nearest land within 2.5°,
- closes gaps without a state of up to 8 years between two spans of the same country, perhaps under another name, and of up to 3 years between any two,
- shows a hold of up to 8 years by a country that existed before and after it, when the land then returns to the country that held it before, as an occupation with stripes, like the American occupation of Japan,
- names colonies after their empire where Cliopatria's regional name doesn't fit, so that Iraq in the 1920s isn't "British Africa",
- and joins pieces under 3,000 km² whose history differs from a neighbor's by 20 years or less to that neighbor.

The United States follows the treaties instead, from 1783. Within the outlines of its states and territories, which OpenHistoricalMap took from the Newberry Library's [Atlas of Historical County Boundaries](https://digital.newberry.org/ahcb/), the land is American and the state or territory is its province, with dashed lines between them. A thin gap under 2,000 km² between two outlines takes the state beside it. The land the Confederacy held has its stripes to 1864, and in the states that seceded so has the land that Cliopatria gives to no state. Disputed land, such as the Oregon Country that Britain shared, follows Cliopatria.

A state that continues one of map.json, such as Russia or the Ottoman Empire, takes its code from `SAME`, so that no line is drawn where the two files meet and the color carries on. The other possessions of an empire take its code from `EMPIRES`, with a note. Labels use the title of the state's Wikipedia article when that is its formal name cut short, so Republic of Peru becomes Peru. The script lists the states along the edge of map.json in each period. Each should continue a state of map.json or border it there. Cliopatria ends in 2024, and its borders are kept to 2026.

## How map.json works

The file was built from OpenHistoricalMap and Natural Earth. Coordinates are tenths of a kilometer in an equal-area projection centered on 52° N, 20° E. The projection is in [geo.js](../website/borders/js/geo.js).

- `arcs` are the lines. Each starts with a point, followed by the steps to the next points. Neighbors share one arc, so borders never gap or overlap.
- `regions` are the pieces of land. `r` lists the arcs around each piece. A negative number `i` means arc `~i`, drawn backward. `h` is its history, in groups of three: years since 1700, an index into `units` and an index into `territories`. The index −1 means none.
- `units` say who holds the land: the code of the state it belongs to, a title if the name in `story.json` doesn’t fit, the code of an occupier or overlord, and a note. Zero means none.
- `territories` are provinces and autonomous areas.
- `sides` gives the region to the left and right of each arc, or −1. `outside` holds land beyond the mapped area. `lakes` and `rivers` are drawn on top.
- `credit` is the notice for the lines in Ukraine since 2022, which come from VIINA under the Open Database License. Keep it, and the credit on the page.

## How world.json works

It has the form of map.json, with these differences. Coordinates are longitude and latitude in parts of a degree, 1/1000 as given by `unit`. `territories` holds the American states and territories. A region's history can name no state, −1, for land no state held. A side of −2 is the date line or the South Pole, which aren't coasts, and −3 is the edge of map.json: the page looks up the region of map.json across it. `credit` is the notice for Cliopatria. Keep it, and the credit on the page.

## Check it

Run `scripts/check.sh`. It confirms that outlines close, years are in order, every state has a name, and well-known towns have the right ruler in key years, in both files. Then open the page. Try the slider, the play button, the views and a few places, and look at it on a narrow touchscreen. Turn and zoom the globe to check that it still moves smoothly.
