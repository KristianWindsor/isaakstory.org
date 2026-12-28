#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "scipy", "shapely>=2.1", "pillow"]
# ///
"""Builds the background map of the migration globe: website/globe/data/base.json and four textures.

    uv run scripts/build-globe.py FOLDER

Only needed to change the background. The family's places and routes are written by hand in
website/globe/data and never touched by this script. FOLDER holds the public-domain originals:

Natural Earth 1:10m as GeoJSON, https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
    ne_10m_land, ne_10m_lakes, ne_10m_lakes_europe, ne_10m_rivers_lake_centerlines, ne_10m_rivers_europe,
    ne_10m_rivers_north_america, ne_10m_admin_1_states_provinces_lines, ne_10m_admin_0_boundary_lines_land
NOAA ETOPO1 (1 arc-minute) from https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.nc
    world.nc     ?altitude[(-90):5:(90)][(-180):5:(180)]
    europe.nc    ?altitude[(41):1:(61)][(-13):1:(37)]
    america.nc   ?altitude[(37.5):1:(50.5)][(-107):1:(-69)]

Reservoirs are left out: none existed when the family travelled.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.io import netcdf_file
from scipy.spatial import cKDTree
from shapely import box, segmentize, unary_union
from shapely.geometry import shape
from shapely.ops import linemerge

SOURCE = Path(sys.argv[1])
DATA = Path(__file__).resolve().parent.parent / 'website/globe/data'
UNIT = 2500  # base.json counts in 1/2500 of a degree, about 40 meters

# Detail where the journey runs: the simplification in degrees, then the boxes it applies to
FINE = 0.0006, [(27.5, 44.8, 32, 47.6), (-74.7, 40.2, -73.2, 41.2), (7.6, 53, 9.4, 54.1), (-2, 50.4, -0.8, 51.1)]
MIDDLE = 0.008, [(-13, 41, 37, 61), (-80, 38, -58, 50)]
COARSE = 0.08


def load(name):
    for f in json.loads((SOURCE / f'{name}.geojson').read_text())['features']:
        if f['geometry']:
            yield {k.lower(): v for k, v in f['properties'].items()}, shape(f['geometry'])


def parts(g, kind):
    if g.geom_type == kind:
        return [g] if not g.is_empty else []
    return [p for sub in getattr(g, 'geoms', []) for p in parts(sub, kind)]


def encode(coords):
    """The first point, then the steps between points"""
    p = np.round(np.asarray(coords)[:, :2] * UNIT).astype(int)
    p = p[np.r_[True, np.any(np.diff(p, axis=0) != 0, axis=1)]]
    return np.vstack([p[:1], np.diff(p, axis=0)]).ravel().tolist() if len(p) > 1 else None


def zones():
    fine = unary_union([box(*b) for b in FINE[1]])
    middle = unary_union([box(*b) for b in MIDDLE[1]])
    yield FINE[0], fine
    yield MIDDLE[0], middle - fine
    yield COARSE, box(-180, -90, 180, 90) - middle - fine


def surface(polygons, smallest=0.0):
    """Polygons cut into a grid, because a triangle can't follow the curve of the globe far"""
    pieces, coast = [], []
    for tolerance, zone in zones():
        rough = [p.simplify(tolerance) for p in polygons if p.intersects(zone) and (tolerance < COARSE or p.area > smallest)]
        whole = unary_union([p if p.is_valid else p.buffer(0) for p in rough])
        for line in parts(whole.boundary & zone, 'LineString'):
            # The date line and the pole are edges of the data, not shores
            c = np.asarray(line.coords)
            if not (np.all(np.abs(c[:, 0]) > 179.9) or np.all(c[:, 1] < -89.9)):
                coast.append(line)
        x0, y0, x1, y1 = zone.bounds
        for x in np.arange(np.floor(x0 / 6) * 6, x1, 6):
            for y in np.arange(np.floor(y0 / 6) * 6, y1, 6):
                cell = box(x - .01, y - .01, x + 6.01, y + 6.01) & zone.buffer(.01) & box(-180, -90, 180, 90)
                for p in parts(whole & cell, 'Polygon'):
                    if p.area > 1e-7:
                        pieces.append(segmentize(p, 1))
    merged = parts(linemerge(coast), 'LineString')
    return ([[r for r in map(encode, [p.exterior.coords, *(i.coords for i in p.interiors)]) if r] for p in pieces],
            [a for a in (encode(line.coords) for line in merged) if a])


def sphere(lon, lat):
    lon, lat = np.radians(lon), np.radians(lat)
    return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)


def shore_distance(land, name, bounds, width, height):
    """Kilometers from the nearest shore at sea, 0 on land, as 800 * (v / 255) ** 2"""
    x0, y0, x1, y1 = bounds
    points = np.vstack([np.asarray(segmentize(p.boundary, .05).coords if p.boundary.geom_type == 'LineString'
                                   else np.vstack([segmentize(b, .05).coords for b in p.boundary.geoms]))
                        for p in land])
    points = points[(np.abs(points[:, 0]) < 179.99) & (points[:, 1] > -89.9)]
    tree = cKDTree(sphere(points[:, 0], points[:, 1]))
    lon, lat = np.meshgrid(x0 + (np.arange(width) + .5) * (x1 - x0) / width, y1 - (np.arange(height) + .5) * (y1 - y0) / height)
    chord, _ = tree.query(sphere(lon.ravel(), lat.ravel()), workers=-1)
    km = (2 * np.arcsin(chord / 2) * 6371).reshape(height, width)
    from shapely import contains_xy, prepare
    mask = np.zeros(lon.shape, bool)
    for p in land:
        a, b, c, d = p.bounds
        i = (lon[0] >= a) & (lon[0] <= c)
        j = (lat[:, 0] >= b) & (lat[:, 0] <= d)
        if i.any() and j.any():
            prepare(p)
            sub = np.ix_(j, i)
            mask[sub] |= contains_xy(p, lon[sub], lat[sub])
    km[mask] = 0
    v = np.round(255 * np.sqrt(np.minimum(km, 800) / 800)).astype(np.uint8)
    Image.fromarray(v).save(DATA / f'{name}.webp', lossless=True, quality=100, method=6)


def hillshade(source, name, step, exaggeration):
    """Light from the northwest. 128 is level ground."""
    with netcdf_file(SOURCE / source, 'r', mmap=False) as f:
        lat, lon = f.variables['latitude'][:].astype(float), f.variables['longitude'][:].astype(float)
        z = np.maximum(f.variables['altitude'][:].astype(float), 0)
    if step > 1:
        h, w = (n // step * step for n in (len(lat) - 1, len(lon) - 1))
        z = z[:h, :w].reshape(h // step, step, w // step, step).mean((1, 3))
        lat, lon = lat[:h].reshape(-1, step).mean(1), lon[:w].reshape(-1, step).mean(1)
    dy, dx = np.gradient(z, np.radians(lat) * 6371000, np.radians(lon))
    dx /= 6371000 * np.maximum(np.cos(np.radians(lat)), .05)[:, None]
    dx, dy = dx * exaggeration, dy * exaggeration
    light = (np.sin(np.radians(45)) + (dx - dy) * np.cos(np.radians(45)) * np.sqrt(.5)) / np.sqrt(1 + dx * dx + dy * dy)
    v = np.clip(128 + (light - np.sin(np.radians(45))) * 180, 0, 255).astype(np.uint8)[::-1]
    Image.fromarray(v).save(DATA / f'{name}.webp', quality=62, method=6)
    half = (lon[1] - lon[0]) / 2
    return [round(float(b), 4) for b in (lon[0] - half, lat[0] - half, lon[-1] + half, lat[-1] + half)]


land = [p for _, g in load('ne_10m_land') for p in parts(g, 'Polygon')]
journey = unary_union([box(*b) for b in MIDDLE[1]] + [box(-107, 37, -70, 50)])

lakes = []
for name in ('ne_10m_lakes', 'ne_10m_lakes_europe'):
    for info, g in load(name):
        rank = info.get('scalerank') or 0
        if info.get('featurecla') != 'Lake' or 'eservoir' in (info.get('name') or ''):
            continue
        if rank <= 2 or g.intersects(journey) and (g.area > .01 or g.intersects(box(*FINE[1][0]))):
            lakes += parts(g, 'Polygon')
lakes = parts(unary_union(lakes), 'Polygon')

water = unary_union(lakes)
rivers = {}
for name in ('ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe', 'ne_10m_rivers_north_america'):
    for info, g in load(name):
        rank = float(info.get('scalerank') or 9)
        if rank <= 4 or rank <= 10 and g.intersects(journey):
            width = 3 if rank <= 2 else 2 if rank <= 6 else 1
            rivers.setdefault(width, []).extend(parts((g if rank <= 4 else g & journey) - water, 'LineString'))

# American lines as they stood once the family arrived. North and South Dakota parted in November 1889.
america = {1878: [], 1889: []}
for info, g in load('ne_10m_admin_1_states_provinces_lines'):
    if info.get('adm0_a3') == 'USA':
        middle = g.centroid
        split = 45.8 < middle.y < 46.05 and -104.1 < middle.x < -96.5 and g.bounds[3] - g.bounds[1] < .2
        america[1889 if split else 1878] += parts(g, 'LineString')
for info, g in load('ne_10m_admin_0_boundary_lines_land'):
    if 'USA' in (info.get('adm0_a3_l'), info.get('adm0_a3_r')):
        america[1878] += parts(g, 'LineString')
assert america[1889], 'the line between the Dakotas is missing'


def thin(lines, tolerance):
    return [a for a in (encode(l.simplify(tolerance).coords) for l in parts(linemerge(lines), 'LineString')) if a]


pieces, coast = surface(land, .02)
lake_pieces, lake_shores = surface(lakes, .05)
base = {
    'about': 'Built by scripts/build-globe.py from Natural Earth 1:10m (public domain). Longitude and latitude in '
             f'1/{UNIT} degree: the first point, then the step to each next one.',
    'unit': UNIT, 'land': pieces, 'coast': coast, 'lakes': lake_pieces, 'shores': lake_shores,
    'rivers': [{'width': w, 'lines': thin(lines, .004)} for w, lines in sorted(rivers.items())],
    'america': [{'from': year, 'lines': thin(lines, .004)} for year, lines in america.items()],
    'relief': {'world': hillshade('world.nc', 'relief-world', 2, 14),
               'europe': hillshade('europe.nc', 'relief-europe', 1, 12),
               'america': hillshade('america.nc', 'relief-america', 1, 14)},
    'sea': {'world': [-180, -90, 180, 90], 'europe': [-13, 41, 37, 61]},
}
shore_distance(land, 'sea-world', base['sea']['world'], 2048, 1024)
shore_distance(land, 'sea-europe', base['sea']['europe'], 2000, 800)
(DATA / 'base.json').write_text(json.dumps(base, separators=(',', ':')) + '\n')
for f in sorted(DATA.glob('*')):
    print(f'{f.stat().st_size:9,d}  {f.name}')
print('points', {k: sum(len(r) // 2 for p in base[k] for r in (p if k in ('land', 'lakes') else [p])) for k in ('land', 'coast', 'lakes', 'shores')})
