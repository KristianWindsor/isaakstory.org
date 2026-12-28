# Terrain and water on the migration globe

The globe serves its own map files under `website/globe/data/`. A visit never calls a tile server. The original [background builder](../scripts/build-globe.py) makes the world map from Natural Earth and NOAA ETOPO1. That map also serves as the fallback while the closer layers load.

[Relief selection](../website/globe/js/relief.js) compares the ground covered by the view with each local map. The renderer mixes at most four overlapping grayscale sheets, coarsest first, using the same paper and ink as the world map. The coordinates of the relief sheets are Web Mercator. The water vectors and labels use longitude and latitude. Detailed shorelines and channels replace the base map locally before the borders, routes and travelers are drawn. At a span of 1,900 km or more neither local layer is active.

The new layers cover the journey. Detail varies elsewhere. Modern elevations and surface water give geographic context, including present-day shorelines, modified channels and intermittent streams. The builders exclude features classified as reservoirs and several large impoundments classified as lakes in the source data. Water levels, channels and the built-up edges of ports can differ from those of the selected year. The route lines use town and pier markers, so a boat may start or finish a short distance inside today’s shoreline. The route evidence and historical borders remain separate.

## Rebuild

Use a working folder outside Git. These are optional offline build steps. The input cache takes several GB including the decompressed shoreline archive. The checked-in maps were prepared on December 28, 2026. Upstream data can change.

### Elevations

```sh
uv run scripts/build-relief.py FOLDER --download
```

The script caches [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) in `FOLDER/geotiff/ZOOM/X/Y.tif`. See [source coverage](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md) and [attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). It mosaics adjacent 512-pixel tiles **before** calculating northwestern illumination at three scales, then writes `relief.json` and the corresponding WebP files. It leaves the three original relief textures alone. For changes to the shading, rerun without `--download`.

### Water

1. From [OpenStreetMap Data](https://osmdata.openstreetmap.de/data/land-polygons.html) download the [split WGS 84 land polygons](https://osmdata.openstreetmap.de/download/land-polygons-split-4326.zip). Extract `land_polygons.shp`, `.shx` and `.dbf` directly into `FOLDER`.
2. For each [Geofabrik](https://download.geofabrik.de/) region below, take the free shapefile ZIP. Use only `gis_osm_water_a_free_1` and `gis_osm_waterways_free_1` with their `.shp`, `.shx` and `.dbf` files. Put them in `FOLDER/NAME/`, where NAME is the last component of the region path. The public downloads offer rolling extracts. Use the same date for adjoining regions.
3. Run the following command to cache USGS hydrography and build the local maps.

```sh
uv run scripts/build-water.py FOLDER --download-usgs
```

The European regions are [Ukraine](https://download.geofabrik.de/europe/ukraine.html), [Moldova](https://download.geofabrik.de/europe/moldova.html), [Łódzkie](https://download.geofabrik.de/europe/poland/lodzkie.html), [Małopolskie](https://download.geofabrik.de/europe/poland/malopolskie.html), [Slovakia](https://download.geofabrik.de/europe/slovakia.html), [Berlin](https://download.geofabrik.de/europe/germany/berlin.html), [Brandenburg](https://download.geofabrik.de/europe/germany/brandenburg.html), [Bremen](https://download.geofabrik.de/europe/germany/bremen.html), [Niedersachsen](https://download.geofabrik.de/europe/germany/niedersachsen.html) and [Hampshire](https://download.geofabrik.de/europe/united-kingdom/england/hampshire.html).

The [USGS National Hydrography Dataset service](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer) supplies layers 6, 9 and 12. The local names are `FOLDER/REGION-LAYER-PAGE.json`, starting at page zero. The Hudson uses the prefix `hudson-mouth` for layer 12 to include estuaries. Rerun without the flag to use the cache. Use a new folder if changing a region’s extent. To rebuild selected areas only, append e.g. `--only budjak james`.

Each `water-REGION.json` contains water polygons, bank outlines and three groups of centerlines, from minor streams to major rivers. Coordinates are integers in 1/50,000 of a degree. The first pair is absolute, subsequent pairs are offsets. The matching bounds and OpenStreetMap credit flag are in `water.json`. The data derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) are provided under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep the attribution on the map and the credit in each file. The map sources dialog lists the elevation credits too.

## Check

Run `scripts/check.sh`. The [globe check](../scripts/check-globe.mjs) checks each stop’s coverage, texture dimensions, line and polygon coordinates, label associations and the far zoom cutoff. Compare the world view, Kulm (stops 3 and 4), Akkerman, Milltown and Eureka at several widths. Zoom across a local map’s edge, then replay a journey and check that the background does not hide the traveler.
