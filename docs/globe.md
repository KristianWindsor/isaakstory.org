# Terrain and water on the migration globe

The globe serves its own map files under `website/globe/data/`. A visit never calls a tile server. The original [background builder](../scripts/build-globe.py) makes the world map from Natural Earth and NOAA ETOPO1. That map also serves as the fallback while the closer layers load.

[Relief selection](../website/globe/js/relief.js) compares the ground covered by the view with each local map. The renderer mixes up to six overlapping grayscale sheets, coarsest first, using the same paper and ink as the world map. The coordinates of the relief sheets are Web Mercator. The water vectors and labels use longitude and latitude. Detailed shorelines and channels replace the base map locally before the borders, routes and travelers are drawn. Small sheets fade away by a span of 1,900 km. Regional layers fade away by 3,000 km.

The [border map](borders.md) shows the family's homes from `journey.json` and `places.geojson`, and their faces from `website/globe/img/`. It also draws `relief-world.webp` and `relief-europe.webp`, so a rebuild that changes their bounds must change them there too. `scripts/check.sh` compares the two.

Close relief covers the contiguous United States, follows the journey in Europe and wraps around the Black Sea and Sea of Azov. It also covers Newfoundland and the way there from Nova Scotia, for Allegra McBirney’s years in St. John’s. The terrain grid continues into Mexico and Canada. Outside the US, river coverage varies. Open a particular view with `/globe/#view/LONGITUDE/LATITUDE/SPAN`, with the span in kilometers. Try `#view/-112.13/36.12/95` for the Grand Canyon, `#view/-122.49/47.62/155` for Puget Sound or `#view/41.73/41.7/92` for the eastern shore of the Black Sea.

The journey runs from 1750 to 2020, the years set by `FIRST` and `LAST` in [journey.js](../website/globe/js/journey.js). The border map uses `LAST` for the year the family’s story ends.

The US water grid has two levels. The regional maps show large lakes and major rivers. Below a 650 km span, smaller charts bring in tributaries, islands and finer shorelines. The regional charts drop out by 175 km. California has a single chart for both levels. Local journey charts such as the Hudson and the Dniester estuary take precedence over the wider maps.

The renderer requests up to six water maps at once and keeps up to two recently visited regional maps for five seconds. Panning away cancels pending water requests. An on-demand [web worker](../website/globe/js/water-worker.js) reads each chart, triangulates the water polygons and transfers the finished geometry to the renderer. If the browser blocks workers, the page can do this work itself.

Modern elevations and surface water give geographic context, including present-day shorelines, modified channels and intermittent streams. The builders filter artificial reservoirs but retain several pre-existing lakes with dams at their outlets, including Flathead Lake, Red Lake, Utah Lake and Lake George. Some smaller impoundments may still appear. Water levels, channels and the built-up edges of ports can differ from those of the selected year. The route lines use town and pier markers, so a boat may start or finish a short distance inside today’s shoreline. The route evidence and historical borders remain separate.

## Rebuild

Use a working folder outside Git. These are optional offline build steps. The input cache takes several GB including the decompressed shoreline archive. The checked-in maps were prepared on December 28, 2026. Upstream data can change.

### Elevations

```sh
uv run scripts/build-relief.py FOLDER --download
```

The script caches [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) in `FOLDER/geotiff/ZOOM/X/Y.tif`. See [source coverage](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md) and [attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). It fits 256- and 512-pixel tiles to a common grid **before** calculating northwestern illumination at three scales, then writes `relief.json` and the corresponding WebP files. It leaves the three original relief textures alone. Rerun without `--download` to use the cache. With other sheets present, use `--us` for the national extension to the California grid, `--wider` for the regional sheets, including the Maritimes, and the California and Black Sea sheets, or `--only` with the names of particular sheets, such as `--only cabot-strait newfoundland avalon maritimes`. Both builders accept `--jobs 4` for parallel processing.

### Water

1. From [OpenStreetMap Data](https://osmdata.openstreetmap.de/data/land-polygons.html) download the [split WGS 84 land polygons](https://osmdata.openstreetmap.de/download/land-polygons-split-4326.zip). Extract `land_polygons.shp`, `.shx` and `.dbf` directly into `FOLDER`.
2. For each [Geofabrik](https://download.geofabrik.de/) region below, take the free shapefile ZIP. Use only `gis_osm_water_a_free_1` and `gis_osm_waterways_free_1` with their `.shp`, `.shx` and `.dbf` files. Put them in `FOLDER/NAME/`, where NAME is the last component of the region path. The public downloads offer rolling extracts. Use the same date for adjoining regions.
3. Download the [HydroLAKES v1.0 lake polygons](https://www.hydrosheds.org/products/hydrolakes) in shapefile format. Extract `HydroLAKES_polys_v10.shp`, `.shx` and `.dbf` directly into `FOLDER`. The US extension uses the complete outlines of natural and regulated lakes, including the Canadian portions of the Great Lakes. Outlines are clipped and simplified from [Messager et al. (2016)](https://doi.org/10.1038/ncomms13603) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
4. Run the following command to cache USGS hydrography and build the local maps.

```sh
uv run scripts/build-water.py FOLDER --download-usgs
```

The European regions are [Ukraine](https://download.geofabrik.de/europe/ukraine.html), [Moldova](https://download.geofabrik.de/europe/moldova.html), [Łódzkie](https://download.geofabrik.de/europe/poland/lodzkie.html), [Małopolskie](https://download.geofabrik.de/europe/poland/malopolskie.html), [Slovakia](https://download.geofabrik.de/europe/slovakia.html), [Berlin](https://download.geofabrik.de/europe/germany/berlin.html), [Brandenburg](https://download.geofabrik.de/europe/germany/brandenburg.html), [Bremen](https://download.geofabrik.de/europe/germany/bremen.html), [Niedersachsen](https://download.geofabrik.de/europe/germany/niedersachsen.html) and [Hampshire](https://download.geofabrik.de/europe/united-kingdom/england/hampshire.html).

Newfoundland needs [Newfoundland and Labrador](https://download.geofabrik.de/north-america/canada/newfoundland-and-labrador.html) and [Nova Scotia](https://download.geofabrik.de/north-america/canada/nova-scotia.html), and their charts were built from the extracts of December 29, 2026 with `--only newfoundland avalon`. The island has tens of thousands of ponds and islets, so its regional chart keeps only those larger than about 3 km² (`LAKES` in the builder), and the chart around St. John’s shows the rest.

The Black Sea also needs [Romania](https://download.geofabrik.de/europe/romania.html), [Bulgaria](https://download.geofabrik.de/europe/bulgaria.html), [Turkey](https://download.geofabrik.de/europe/turkey.html), [Georgia](https://download.geofabrik.de/europe/georgia.html) and the Geofabrik extracts named [south-fed-district](https://download.geofabrik.de/russia/south-fed-district.html) and [crimean-fed-district](https://download.geofabrik.de/russia/crimean-fed-district.html). The names identify the download folders. The globe draws historical borders separately.

The [USGS National Hydrography Dataset service](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer) supplies layers 6, 9 and 12 along the journey. California and the national grid use layers 4, 7 and 10, selecting streams of order three and higher. The local names are `FOLDER/REGION-LAYER-PAGE.json`, starting at page zero. The Hudson uses the prefix `hudson-mouth` for layer 12 to include estuaries. Rerun without the flag to use the cache. Use a new folder if changing a region’s extent or query. To rebuild the national charts, append `--only usa`. Include `california` after `usa` to refresh that chart too. Neither of those options requires the European files. Coastal charts include a `sea-REGION.webp` shoreline distance file.

Each `water-REGION.json` contains water polygons, bank outlines and three groups of centerlines, from minor streams to major rivers. Coordinates are integers in 1/50,000 of a degree. The first pair is absolute, subsequent pairs are offsets. The matching bounds and OpenStreetMap credit flag are in `water.json`. The data derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) are provided under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep the attribution on the map and the credit in each file. The map sources dialog lists the elevation credits too.

### Drives on the roads of their year

`uv run scripts/build-drives.py` redraws the family’s drives of 1949, 1951 and 1964 along today’s roads from the public OSRM server: Albert and Eva’s from Cedar Falls and Allegra and Jack’s from Stanford to Santa Barbara, and the McBirneys’ to St. John’s with the way back through Newfoundland and Nova Scotia. Their waypoints follow the fastest route on Google Maps except where that road did not exist in the year of the drive. The [routes dossier](../research/dossiers/topics/migration-routes.md#after-dakota) gives the dates. A waypoint off the road makes a detour. The script cuts out a detour that runs out and back the same way, and names any other sharp turn at a waypoint, which means that waypoint should move onto the road. OpenStreetMap updates can move the lines slightly, so compare the result before committing it.

## Check

Run `scripts/check.sh`. The [globe check](../scripts/check-globe.mjs) checks each stop’s coverage, texture dimensions, line and polygon coordinates, label associations and the far zoom cutoff. It samples the lower 48 and DC, both national borders and the Black Sea coast. For a denser check, sample state outlines and interiors from the [Census Bureau’s 2024 cartographic boundaries](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html) at 1:500,000. The outlines are only for checking coverage. The map draws borders for the selected year. Compare the world view, Kulm (stops 3 and 4), Akkerman, Milltown and Eureka at several widths. Zoom across a local map’s edge, then replay a journey and check that the background does not hide the traveler.
