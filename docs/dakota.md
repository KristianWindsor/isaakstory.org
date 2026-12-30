# Editing the 1880 county map

Run `php -S localhost:8000 -t website website/index.php` and open [the map](http://localhost:8000/dakota/). The [research dossier](../research/dossiers/topics/milltown-settlement-1880.md) explains the matches and what is still open.

The address keeps the filters and the selection, as in [both filters with August Radke](http://localhost:8000/dakota/#near+mosel/radke). Keep each `id` stable.

## Change a household

People are edited by hand in two files. Record the evidence in the dossier first.

[settlement.json](../website/dakota/data/settlement.json) has everything researched in depth.

- `households` are the 51 households of Milltown Township in June 1880. `people` copies the census: name, age, relationship and birthplace.
- `near` says whether the family lived near the Isaaks in Bessarabia, and why. The filter counts `documented` and `probable`. It leaves out `village` (a shared village and nothing more), `none` and `unknown`.
- `stays` lists the family’s villages in order. Add `"sure": false` to an uncertain one.
- `voyage` names one of the `voyages`, and `"sure": false` marks a doubtful one. The *Mosel* filter counts `mosel-1878-04` alone. Leave out `id` when the ship isn’t known.
- `home` says how the map places the household. `village` means the census lists it in Milltown. `land` puts it on a later grant, and `unknown` keeps it off the map but in the list.
- `land` lists patents that went to the family, and `maybeLand` those that may have.
- `shipmates` are the April party members outside the township. `homes` links them to households in `homes.json`, and `nearAgain` says that these lived near Gottlieb in Dakota too.
- `sources` holds the links. A reference is a source, a place in it and, if there is one, a link straight to the page.

[homes.json](../website/dakota/data/homes.json) has the rest of the county, one household per line.

- `id` is the enumeration district and dwelling, as in `31-121`. `census` adds the page and the leaf of the scan. In district 93 the leaf is the page plus 735. Two blank forms were filmed, so add 736 from page 24 and 737 from page 35.
- `name` is the spelling to show, usually the one on the land patent. `as` is the census spelling where it differs.
- `people` lists the household where it was read in full. `also` has other grown men in the dwelling.
- `home` is the grant where the household probably lived. `land` lists every grant that may be theirs. The grade is `township` for a match in the same township, `next` for one in a neighboring township, `shared` for a name that several households had, `maybe` for a doubtful match such as a different middle initial, and `colony` for a colony member’s grant beside the others’. Land with nothing better than `shared` or `maybe` gets a pale, slanted name, and its card says why.
- `colony` names the Hutterite colony the family lived in. It replaces `home`. The map puts the colony at the average position of its `colony` grants.
- `note` and `noteRefs` add a sentence and its sources.

## Link a biography

Use the biography’s filename without `.md`. Put `"article": "simon-schulz-1846"` on the household for the person in its heading. For someone else in the household, append the slug to that person’s census row, for example `["Dauphet Isaack", "20", "Son", "Russia", "david-isaak-1860"]`. Keep the census spelling.

Both `settlement.json` and `homes.json` work this way. The name on the map panel links to the biography. The [encyclopedia](history.md#links-from-the-rest-of-the-site) adds a button back to the household. A biography belongs to just one household. Check the family and ages before linking namesakes.

## Rebuild the land

[build-dakota.py](../scripts/build-dakota.py) writes `land.json`, `county.json`, `addresses.json` and `relief.webp`. It never touches the two files above. A grant’s `id` is made from its place and year, so check the households again after a rebuild with new downloads.

- `county.json` has the townships, towns, waters and roads. Each of its `corners` is a real crossroads: longitude, latitude and the two roads by their place in `roads`.
- `addresses.json` has a longitude, latitude, house number, street and grant for each of its `points`. `land` lists the addresses of each grant. An address belongs to a grant if more than half of its parcel lies there, or if the parcel covers more than a fifth of the grant.

```sh
uv run scripts/build-dakota.py FOLDER
```

Keep FOLDER outside Git. The checked-in files were made from these downloads of December 27–28, 2026. JSON from a map service is GeoJSON in longitude and latitude (`f=geojson&outSR=4326`).

| In FOLDER | Download |
|---|---|
| `blm/*.json` | The answers of the [land patent search](https://glorecords.blm.gov/s/advanced-search) for South Dakota, 5th PM, each township from 97 to 100 North and 56 to 61 West, saved from the browser’s network panel |
| `units/*.json` | Survey units from layer 3 of the [BLM survey service](https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer), one list of features per township |
| `townships.json`, `cities.json` | Civil townships and towns from [Hutchinson County’s map service](https://gis.districtiii.org/server/rest/services/HUTCHINSON_COUNTY_WEB_LAYERS2/MapServer) |
| `addresses.json` | Address points, layer 16 of the same service, in its own JSON format |
| `sites.json` | Parcels, layer 14 of the same service. Request the field `SITE_ADDRESS` alone, never the owners |
| `area.json`, `named.json` | River areas (layer 9) and named streams (layer 6) from the [National Hydrography Dataset](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer) |
| `tiger/roads/` | [Roads of Hutchinson County](https://www2.census.gov/geo/tiger/TIGER2025/ROADS/tl_2025_46067_roads.zip), unpacked |
| `terrain/12-X-Y.png` | [Terrain tiles](https://registry.opendata.aws/terrain-tiles/) in Terrarium format at zoom 12 |

`addresses.json` in the website folder holds house numbers and roads only. Never add names of present-day residents or owners. Addresses inside the towns are left out.

[bessarabia.json](../website/dakota/data/bessarabia.json) has the coast and rivers for the small map, from Natural Earth.

## How it’s drawn

[atlas.js](../website/dakota/js/atlas.js) draws the land on sheets larger than the window. While the map moves, the sheets slide and stretch, and a fresh one is drawn a little per frame. Call `change()` after anything that alters the land or its names, and `redraw()` for the rest. Land that adjoins and went to one person carries the name once. Each piece still opens its own card.

## Today’s photographs

The Today and Compare views load aerial photographs from the [U.S. Geological Survey](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) while someone looks at them. It is free and needs no key. If it can’t be reached, the page says so, keeps the roads, addresses and names, and tries again. Google’s own map would need a paid key, so each farm links to Google Maps instead.

## Check it

Run `scripts/check.sh`. If a match changes on purpose, update the expected households in [check-dakota.mjs](../scripts/check-dakota.mjs). Then try both filters, a search, the three views and a few households on a wide screen and a phone.
