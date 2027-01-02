#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "scipy", "pillow"]
# ///
"""Build the migration globe's closer relief sheets. See docs/globe.md.

uv run scripts/build-relief.py FOLDER [--download] [--wider | --us | --world]
FOLDER caches AWS Terrain Tiles (GeoTIFF, Web Mercator).
"""
import argparse
import json
import math
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

DATA = Path(__file__).resolve().parents[1] / 'website/globe/data'
# Source zoom, west, south, east, north. Overlap is intentional: each
# progressively finer sheet feathers into the next coarser one at the edges.
SHEETS = {
    'western-europe': (7, -4, 43, 18, 55.8),
    'eastern-europe': (7, 13, 43, 35, 55.8),
    'prairies': (7, -106, 38, -84, 50),
    'lakes': (7, -91, 37, -69, 47),
    'carpathians': (8, 19, 45, 28, 50.6),
    'alleghenies': (8, -82, 38, -73, 43.4),
    'poland': (9, 16.8, 50.3, 21.8, 53.1),
    'weser': (9, 6.4, 52.2, 10.8, 54.6),
    'bessarabia': (9, 27.6, 45.05, 31.9, 47.6),
    'dakota': (8, -104, 42, -95, 48.1),
    'long-island': (9, -75.8, 39.7, -72.3, 41.9),
    'kulm': (11, 28.59, 45.95, 29.64, 46.56),
    'akkerman': (11, 29.89, 45.84, 30.84, 46.50),
    'budjak': (10, 28.45, 45.63, 30.54, 46.59),
    'yankton': (10, -98.43, 42.48, -96.40, 43.76),
    'milltown': (11, -98.22, 43.11, -97.4, 43.63),
    'eureka': (11, -100.12, 45.43, -99.08, 46.05),
    'mcpherson': (12, -99.78, 45.66, -99.445, 45.90),
    'mercer': (10, -102.6, 46.54, -100.47, 47.83),
    'mandan': (11, -101.2, 46.58, -100.37, 47.1),
    'new-york': (11, -74.36, 40.47, -73.69, 41.02),
    'southampton': (10, -2.15, 50.32, -.57, 51.24),
    'bremerhaven': (10, 7.95, 52.75, 9.4, 53.97),
    'pabianice': (10, 18.65, 51.17, 20.12, 52.16),
    'berlin': (10, 12.56, 51.96, 14.30, 53.06),
    'sudetes': (9, 14.4, 49.8, 18.2, 51.52),
    'tatras': (10, 18.92, 48.68, 21.33, 50.26),
    'prut': (10, 23.32, 47.55, 25.85, 49.18),
    'altoona': (10, -79.58, 39.81, -77.29, 41.35),
}


# A wider regional view on either side of the route, including the whole
# contiguous US, the Mediterranean and the lands around the Black Sea.
WIDER = {
    'pacific-northwest': (7, -133, 38, -111, 55),
    'southwest': (7, -131, 26, -109, 43),
    'rockies': (7, -118, 30, -97, 49),
    'northwest-plains': (7, -118, 44, -98, 56),
    'gulf': (7, -104, 24, -81, 42),
    'atlantic': (7, -88, 24, -64, 43),
    'st-lawrence': (7, -101, 42, -78, 55),
    'new-england': (7, -86, 41, -60, 54),
    'iberia': (7, -14, 32, 9, 48),
    'north-sea': (7, -14, 46, 10, 60),
    'scandinavia': (7, 3, 50, 25, 63),
    'baltic': (7, 18, 50, 40, 63),
    'mediterranean': (7, 4, 32, 27, 48),
    'black-sea': (7, 21, 33, 46, 51),
    'caspian': (7, 37, 33, 59, 51),
    'volga': (7, 31, 45, 53, 58),
    'pacific': (8, -126.5, 35.7, -116.5, 44),
    'sierra': (8, -123, 30.5, -112, 39),
    'pontic': (8, 25.3, 37.5, 36.4, 45.4),
    'caucasus': (8, 33.5, 37.8, 45, 45.6),
    'azov': (8, 29.5, 41.3, 41.8, 49.4),
}


def grid(prefix, west, south, columns, zoom=9):
    """Overlap by a quarter sheet so the feathered edges meet at full strength."""
    dx, dy, sx, sy = {8: (10, 8, 7.5, 6), 9: (3.60, 2.94, 2.70, 2.18), 10: (2.20, 1.76, 1.65, 1.30)}[zoom]
    result = {}
    for row, cols in enumerate(columns):
        for i in cols:
            x, y = west + i * sx, south + row * sy
            result[f'{prefix}-{row}-{i}'] = (zoom, round(x, 2), round(y, 2), round(x + dx, 2), round(y + dy, 2))
    return result


# Omit sheets wholly at sea or far outside the outline of California.
WIDER.update(grid('california', -125.45, 31.55, [[1, 2, 3], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2], [0, 1]]))
WIDER.update(grid('pontus', 26.15, 39.25, [range(6), range(6), range(6), range(1, 5)]))


# Smaller sheets cover the entire state and the shore of the Black Sea.
WIDER.update(grid('california-close', -125.1, 31.95, [
    range(2, 7), range(2, 7), range(1, 7), range(1, 6),
    range(5), range(4), range(4), range(4),
], zoom=10))
WIDER.update(grid('pontus-close', 26.55, 40.15, [
    range(10), [0, 1, 3, 4, 5, 7, 8, 9], [0, 1, 3, 4, 5, 6, 7, 8],
    range(8), range(1, 8), [6, 7],
], zoom=10))
WIDER.update({
    'yosemite': (11, -120.16, 37.37, -119.04, 38.16),
    'golden-gate': (11, -122.91, 37.32, -121.77, 38.16),
    'batumi': (11, 41.12, 41.2, 42.34, 42.1),
})


# Continue the California grid east and north. These inclusive column ranges
# run from south to north, following the lower 48 with about a degree to spare
# beyond the border. Keep the original California filenames at all levels.
def rows(*bands):
    for band in bands:
        yield [col for first, last in zip(band[::2], band[1::2]) for col in range(first, last + 1)]


US = grid('us-8', -127.5, 21, rows((3, 6), (0, 6), (0, 7), (0, 8), (0, 7)), 8)
US.update(grid('us-9', -128.15, 22.83, rows(
    (10, 11, 16, 18), (9, 11, 16, 18), (8, 17), (3, 18), (2, 19), (1, 19),
    (1, 19), (0, 21), (0, 21), (0, 22), (0, 16, 18, 22), (0, 16, 21, 22), (0, 13),
), 9))
US.update(grid('us-10', -126.75, 22.85, rows(
    (25, 28), (16, 18, 25, 28), (15, 18, 26, 28), (13, 19, 21, 23, 25, 28), (12, 28),
    (8, 28), (4, 28), (3, 29), (2, 31), (2, 31), (1, 31), (1, 31), (0, 32), (0, 34),
    (0, 34), (0, 36), (0, 36), (0, 26, 30, 36), (0, 26, 33, 36), (0, 24, 34, 35), (0, 23),
), 10))
US = {name: area for name, area in US.items() if area not in WIDER.values()}


def mercator(lat):
    return math.degrees(math.asinh(math.tan(math.radians(lat))))


def latitude(y):
    return math.degrees(math.atan(math.sinh(math.radians(y))))


def land_boxes():
    """Bounding boxes of the globe's land, which base.json keeps cut into small pieces"""
    base = json.loads((DATA / 'base.json').read_text())
    boxes = []
    for rings in base['land']:
        x = y = 0
        xs, ys = [], []
        for i in range(0, len(rings[0]), 2):
            x += rings[0][i]
            y += rings[0][i + 1]
            xs.append(x / base['unit'])
            ys.append(y / base['unit'])
        boxes.append((min(xs), min(ys), max(xs), max(ys)))
    return boxes


def world(prefix, zoom, size, step, boxes, south=-57, north=80.5):
    """Sheets around the whole world from the far south of South America to the high Arctic, `size` degrees
    of longitude, and as many Mercator degrees, apart by `step`. Only sheets with land are kept."""
    result = {}
    y, top, row = mercator(south), mercator(north), 0
    while y < top - 1e-9:
        x, col = -180, 0
        s, n = round(latitude(y), 2), round(latitude(min(y + size, top)), 2)
        while x < 180 - 1e-9:
            w, e = x, min(x + size, 180)
            if any(a < e and c > w and b < n and d > s for a, b, c, d in boxes):
                result[f'{prefix}-{row}-{col}'] = (zoom, round(w, 2), s, round(e, 2), n)
            x += step
            col += 1
        y += step
        row += 1
    return result


# The rest of the world, at two scales: for the whole globe, and for a continent or a country. The sheets
# overlap by a tenth or a twelfth of their width and fade over a thirtieth, so that the hills stay sharp at the joins.
FEATHER = .03
_land = land_boxes()
WORLD = world('world-4', 4, 100, 90, _land) | world('world-6', 6, 24, 22, _land)


def bounds(z, west, south, east, north):
    """Half-open bounds in the source pixel grid, including whole pixels only."""
    k = 512 * 2**z / 360
    return tuple(round(x * k) for x in (180 + west, 180 - mercator(north), 180 + east, 180 - mercator(south)))


def tiles(z, *area):
    left, top, right, bottom = bounds(z, *area)
    for i in range(left // 512, (right - 1) // 512 + 1):
        for j in range(top // 512, (bottom - 1) // 512 + 1):
            yield Path('geotiff', str(z), str(i), f'{j}.tif'), i * 512 - left, j * 512 - top


def download(folder, sheets):
    def get(path):
        target = folder / path
        if target.exists():
            return
        target.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(f'https://elevation-tiles-prod.s3.amazonaws.com/{path}', timeout=60) as src:
            content = src.read()
        target.write_bytes(content)

    files = {p for sheet in sheets.values() for p, _, _ in tiles(*sheet)}
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(get, sorted(files)))


def mosaic(folder, sheet):
    left, top, right, bottom = bounds(*sheet)
    w, h = right - left, bottom - top
    heights = np.empty((h, w), np.float32)
    for path, x, y in tiles(*sheet):
        with Image.open(folder / path) as tile:
            # Some GeoTIFFs in Anatolia sample the same tile footprint at
            # 256 pixels. Normalize onto the mosaic grid before measuring slope.
            assert tile.size in ((512, 512), (256, 256)), path
            a = np.asarray(tile if tile.width == 512 else tile.resize((512, 512), Image.Resampling.BILINEAR))
            x0, x1 = max(0, x), min(w, x + 512)
            y0, y1 = max(0, y), min(h, y + 512)
            heights[y0:y1, x0:x1] = a[y0-y:y1-y, x0-x:x1-x]
    if heights.min() <= -32768:
        raise ValueError(f'no-data in {sheet}')
    # Downsample elevations before measuring slope. The aspect ratio keeps
    # pixels square and the cap limits the decoded texture size on phones.
    scale = min(1, 2304 / max(h, w))
    size = (round(w * scale), round(h * scale))
    return np.asarray(Image.fromarray(heights).resize(size, Image.Resampling.BILINEAR))


def shade(height, sheet):
    """Combine northwestern illumination at three scales in the existing ink palette."""
    _, west, south, east, north = sheet
    h, w = height.shape
    # Ground distance per pixel changes with latitude on a Mercator sheet.
    y = np.linspace(mercator(north), mercator(south), h, dtype=np.float32)
    meters = (111195 * (east - west) / w) / np.cosh(np.radians(y))[:, None]
    z = np.maximum(height, 0)
    light = np.zeros_like(z)
    for sigma, weight in [(1.1, .45), (3.6, .32), (12, .23)]:
        southward, eastward = np.gradient(gaussian_filter(z, sigma))
        # Dot the unit terrain normal with the northwest light direction.
        # Projected slope preserves low prairie ridges while the normal's
        # length limits contrast on steep slopes, including cross-lit ones.
        slope = (eastward + southward) / np.sqrt((.076 * meters)**2 + eastward**2 + southward**2)
        light += weight * slope * .707
    return Image.fromarray(np.clip(128 + 86 * light, 0, 255).astype('uint8'))


def render(folder, name, sheet):
    hill = shade(mosaic(folder, sheet), sheet)
    quality = 74 if name in SHEETS else (64 if sheet[0] >= 10 else 66)
    out = DATA / f'relief-{name}.webp'
    hill.save(out, quality=quality, method=5)
    print(name, hill.size, out.stat().st_size, flush=True)


def build(folder, sheets, jobs=1):
    with ThreadPoolExecutor(jobs) as pool:
        list(pool.map(lambda name: render(folder, name, sheets[name]), sheets))
    entries = []
    for name, sheet in (SHEETS | WIDER | US | WORLD).items():
        z, west, south, east, north = sheet
        out = DATA / f'relief-{name}.webp'
        with Image.open(out) as image:
            entry = dict(name=name, bounds=[west, south, east, north], width=image.width, height=image.height)
        if name in WORLD:
            entry['feather'] = FEATHER
        entries.append(entry)
    (DATA / 'relief.json').write_text('[\n  ' + ',\n  '.join(map(json.dumps, entries)) + '\n]\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--jobs', type=int, default=1, help='number of sheets to shade in parallel')
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--wider', action='store_true', help='rebuild the outer and coastal sheets')
    group.add_argument('--us', action='store_true', help='rebuild the US extension to the California grid')
    group.add_argument('--world', action='store_true', help='rebuild the sheets of the rest of the world')
    args = parser.parse_args()
    sheets = US if args.us else WIDER if args.wider else WORLD if args.world else SHEETS | WIDER | US | WORLD
    if args.download:
        download(args.folder, sheets)
    build(args.folder, sheets, args.jobs)
