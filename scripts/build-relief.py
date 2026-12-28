#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "scipy", "pillow"]
# ///
"""Build the migration globe's closer relief sheets. See docs/globe.md.

uv run scripts/build-relief.py FOLDER [--download]
FOLDER caches AWS Terrain Tiles (512-pixel GeoTIFF, Web Mercator).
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


def mercator(lat):
    return math.degrees(math.asinh(math.tan(math.radians(lat))))


def bounds(z, west, south, east, north):
    """Half-open bounds in the source pixel grid, including whole pixels only."""
    k = 512 * 2**z / 360
    return tuple(round(x * k) for x in (180 + west, 180 - mercator(north), 180 + east, 180 - mercator(south)))


def tiles(z, *area):
    left, top, right, bottom = bounds(z, *area)
    for i in range(left // 512, (right - 1) // 512 + 1):
        for j in range(top // 512, (bottom - 1) // 512 + 1):
            yield Path('geotiff', str(z), str(i), f'{j}.tif'), i * 512 - left, j * 512 - top


def download(folder):
    def get(path):
        target = folder / path
        if target.exists():
            return
        target.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(f'https://elevation-tiles-prod.s3.amazonaws.com/{path}', timeout=60) as src:
            content = src.read()
        target.write_bytes(content)

    files = {p for sheet in SHEETS.values() for p, _, _ in tiles(*sheet)}
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(get, sorted(files)))


def mosaic(folder, sheet):
    left, top, right, bottom = bounds(*sheet)
    w, h = right - left, bottom - top
    heights = np.empty((h, w), np.float32)
    for path, x, y in tiles(*sheet):
        with Image.open(folder / path) as tile:
            a = np.asarray(tile)
            assert a.shape == (512, 512), path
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


def build(folder):
    entries = []
    for name, sheet in SHEETS.items():
        z, west, south, east, north = sheet
        hill = shade(mosaic(folder, sheet), sheet)
        out = DATA / f'relief-{name}.webp'
        hill.save(out, quality=74, method=5)
        entries.append(dict(name=name, bounds=[west, south, east, north], width=hill.width, height=hill.height))
        print(name, hill.size, out.stat().st_size, flush=True)
    (DATA / 'relief.json').write_text('[\n  ' + ',\n  '.join(map(json.dumps, entries)) + '\n]\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    if args.download:
        download(args.folder)
    build(args.folder)
