#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "shapely>=2.1", "pyshp>=3"]
# ///
"""Build the globe's local hydrography. See docs/globe.md for the source files.

uv run scripts/build-water.py FOLDER [--download-usgs]
"""
import argparse
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np
import shapefile
from shapely import box, clip_by_rect, get_parts, line_merge, unary_union
from shapely.geometry import shape

DATA = Path(__file__).resolve().parents[1] / 'website/globe/data'
UNIT = 50000
# Each window covers a stop and the ground visible on its approach.
# European watercourses are from Geofabrik; American ones are from USGS.
WINDOWS = {
    'budjak': (28.20, 45.48, 31.04, 47.02),
    'spree': (12.66, 51.97, 14.2, 53.05),
    'tatras': (19.19, 48.8, 21.13, 50.05),
    'prut': (23.34, 47.92, 25.73, 49.21),
    'lodz': (18.55, 51.12, 20.17, 52.27),
    'weser': (7.7, 52.72, 9.7, 54.16),
    'solent': (-1.96, 50.41, -.67, 51.13),
    'hudson': (-74.58, 40.2, -73.52, 41.22),
    'james': (-98.53, 42.48, -96.2, 43.91),
    'eureka': (-100.10, 45.32, -99.035, 46.18),
    'knife': (-102.75, 46.45, -100.33, 47.81),
}
OSM = {
    'spree': ['berlin', 'brandenburg'], 'prut': ['ukraine'],
    'tatras': ['malopolskie', 'slovakia'],
    'budjak': ['ukraine', 'moldova'], 'lodz': ['lodzkie'],
    'weser': ['bremen', 'niedersachsen'], 'solent': ['hampshire'],
}
COAST = {'budjak', 'weser', 'solent', 'hudson'}
USGS = {
    6: 'ftype IN (460,558) AND gnis_name IS NOT NULL',
    9: 'FTYPE=460',
    12: 'FTYPE=390 AND AREASQKM >= 0.05',
}


def layers(region):
    for layer, where in USGS.items():
        if region == 'hudson' and layer == 12:
            # Above the tidal shoreline the lower Hudson is coded as
            # Estuary, not StreamRiver. Keep the width of that reach.
            yield 'hudson-mouth', layer, 'FTYPE IN (390,493) AND AREASQKM >= 0.05'
        else:
            yield region, layer, where


def download(folder, region, bounds):
    """The National Map NHD large-scale flowlines, stream areas and lakes."""
    for source, layer, where in layers(region):
        part = 0
        while True:
            target = folder / f'{source}-{layer}-{part}.json'
            if not target.exists():
                query = urlencode(dict(
                    geometry=','.join(map(str, bounds)), geometryType='esriGeometryEnvelope',
                    where=where, inSR=4326, outSR=4326, spatialRel='esriSpatialRelIntersects',
                    outFields='gnis_name,fcode' if layer == 6 else 'GNIS_NAME,FCODE,AREASQKM',
                    geometryPrecision=5, maxAllowableOffset=.00011, orderByFields='OBJECTID',
                    resultOffset=2000 * part, resultRecordCount=2000, f='geojson'))
                url = f'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/{layer}/query?{query}'
                with urlopen(url, timeout=120) as response:
                    content = response.read()
                if 'features' not in json.loads(content):
                    raise ValueError(url)
                target.write_bytes(content)
            if len(json.loads(target.read_text())['features']) < 2000:
                break
            part += 1


def nhd(folder, region):
    for source, layer, _ in layers(region):
        part = 0
        while True:
            features = json.loads((folder / f'{source}-{layer}-{part}.json').read_text())['features']
            for f in features:
                if not f['geometry']:
                    continue
                props = f['properties']
                if layer == 6:
                    # Named artificial paths carry rivers across their mapped
                    # banks or present-day reservoirs, unlike drainage ditches.
                    name = props['gnis_name']
                    rank = (2 if name in ('James River', 'Missouri River', 'Knife River', 'Hudson River')
                            else int(name.endswith(' River')))
                elif layer == 12:
                    # Skip the conspicuous modern impoundments on the journey.
                    if props['GNIS_NAME'] in ('Lake Oahe', 'Lewis and Clark Lake', 'Lake Mitchell', 'Lake Tschida',
                                              'Audubon Lake', 'Nelson Lake', 'Lake Ilo'):
                        continue
                    rank = -1
                else:
                    rank = -1
                yield rank, shape(f['geometry'])
            if len(features) < 2000:
                break
            part += 1


def osm(folder, region, bounds):
    seen = set()
    for name in OSM[region]:
        for layer in ('waterways', 'water_a'):
            with shapefile.Reader(str(folder / name / f'gis_osm_{layer}_free_1.shp')) as src:
                for sr in src.iterShapeRecords(bbox=bounds):
                    tags = sr.record
                    key = layer, tags.osm_id
                    if key in seen:
                        continue
                    seen.add(key)
                    if tags.fclass in ('water', 'riverbank'):
                        rank = -1
                    elif tags.fclass == 'river':
                        rank = 2 if tags.name in ('Weser', 'Дністер', 'Когильник', 'Cogâlnic', 'Nistru') else 1
                    elif tags.fclass == 'stream':
                        rank = 0
                    else:
                        continue
                    yield rank, shape(sr.shape)


def ocean(land, bounds):
    """The split land polygons overlap slightly. Combine before taking the shoreline."""
    polys = []
    for p in land.iterShapes(bbox=bounds):
        clipped = clip_by_rect(shape(p), *bounds)
        if not clipped.is_empty:
            polys.append(clipped.buffer(0))
    if not polys:
        raise ValueError(f'No land at {bounds}')
    return box(*bounds) - unary_union(polys)


def encode(coords):
    """Same delta representation as the globe base, with a finer unit."""
    if len(coords) < 2:
        return []
    p = np.round(np.asarray(coords)[:, :2] * UNIT).astype(int)
    p = p[np.r_[True, np.any(np.diff(p, axis=0) != 0, axis=1)]]
    return np.vstack([p[:1], np.diff(p, axis=0)]).ravel().tolist()


def polygons(g):
    rings = [encode(r.coords) for r in [g.exterior, *g.interiors]]
    return [r for r in rings if len(r) >= 8]


def build(folder, region, bounds, land):
    area = box(*bounds)
    # Only include features that can be distinguished on the map. Keep
    # smaller streams for the final zoom levels and exclude canals and drains.
    shapes = osm(folder, region, bounds) if region in OSM else nhd(folder, region)
    lakes, channels = [], [[], [], []]
    if region in COAST:
        lakes.append(ocean(land, bounds))
    for rank, g in shapes:
        # Some NHD rings self-intersect after coordinate rounding. Repair
        # before clipping or a tiny pond can turn into the whole window.
        g = (g.buffer(0) & area) if rank < 0 else clip_by_rect(g, *bounds)
        if g.is_empty:
            continue
        if rank < 0:
            if g.area >= .000006:
                lakes.append(g)
        else:
            channels[rank].append(g)
    water = unary_union(lakes).simplify(.00016)
    assert 0 < water.area < area.area * .8, region
    edge = area.buffer(-.0002)
    banks = [path for line in get_parts(water.boundary & edge)
             if line.geom_type == 'LineString' and len(path := encode(line.coords)) >= 4]
    # Small cells keep the flat triangles near the sphere, even at low angles.
    filled = []
    for x in np.arange(bounds[0], bounds[2], .25):
        for y in np.arange(bounds[1], bounds[3], .25):
            cell = clip_by_rect(water, x, y, x+.25, y+.25)
            for poly in get_parts(cell):
                if poly.geom_type == 'Polygon' and poly.area > 1e-8:
                    rings = polygons(poly)
                    if rings:
                        filled.append(rings)
    rivers = []
    for rank, lines in enumerate(channels):
        merged = line_merge(unary_union(lines))
        # Draw centerlines only outside the larger areas of open water.
        cut = merged - water
        paths = [encode(g.simplify(.00025).coords) for g in get_parts(cut)
                 if g.geom_type == 'LineString' and g.length > (.008 if rank == 0 else .001)]
        rivers.append(paths)
    credits = []
    if region in OSM or region in COAST:
        credits.append('© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright')
    if region not in OSM:
        credits.append('National Hydrography Dataset, U.S. Geological Survey')
    out = DATA / f'water-{region}.json'
    result = dict(credits=credits, unit=UNIT, water=filled, banks=banks, rivers=rivers)
    out.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(region, out.stat().st_size, len(filled), len(banks), list(map(len, rivers)), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--download-usgs', action='store_true')
    parser.add_argument('--only', choices=WINDOWS, nargs='+')
    args = parser.parse_args()
    regions = args.only or WINDOWS
    land = shapefile.Reader(str(args.folder / 'land_polygons.shp')) if COAST.intersection(regions) else None
    for name in regions:
        if args.download_usgs and name not in OSM:
            download(args.folder, name, WINDOWS[name])
        build(args.folder, name, WINDOWS[name], land)
    entries = [dict(name=name, bounds=bounds, osm=name in OSM or name in COAST) for name, bounds in WINDOWS.items()]
    (DATA / 'water.json').write_text('[\n  ' + ',\n  '.join(map(json.dumps, entries)) + '\n]\n')
