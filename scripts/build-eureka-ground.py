#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "scipy", "pillow", "opencv-python-headless"]
# ///
"""Draw the ground of the 3D town of Eureka: dirt, prairie grass, yards, ballast, snow, stubble, plowed land and turf.

uv run scripts/build-eureka-ground.py [FOLDER]

Everything is computed; there is no photograph in it. Each of the eight tiles repeats on every side. The shader lays
them at 13 and 29 feet to the tile, and at 4.6 feet close to the eye, so nothing in them may stand out. FOLDER is
website/eureka/textures unless given. The colors go into ground.webp and the heights into ground-height.webp, and
phones get both at half size.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

SIZE, FINE = 512, 1024
rng = np.random.default_rng(1887)


def noise(size, steep, low=1, high=1e9, seed=0):
    """Tileable noise from 0 to 1 whose waves grow with their length. `low` and `high` limit how many fit into a tile."""
    r = np.random.default_rng(seed)
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(size) * size, np.fft.fftfreq(size) * size))
    with np.errstate(divide='ignore'):
        a = np.where((f >= low) & (f <= high), f ** -steep, 0)
    n = np.fft.ifft2(np.fft.fft2(r.normal(size=(size, size))) * a).real
    n = (n - n.mean()) / (n.std() + 1e-9)
    return np.clip(n * 0.22 + 0.5, 0, 1)


def wrap(draw, x, y, reach, size):
    """Draw something wherever it shows on a tile that repeats."""
    for dx in (-size, 0, size):
        for dy in (-size, 0, size):
            if -reach < x + dx < size + reach and -reach < y + dy < size + reach:
                draw(x + dx, y + dy)


def blades(color, height, count, long, wide, tones, base, lift, lean=0.5, clump=None, dim=0.42):
    """Lay blades of grass over a tile, the shaded ones at the bottom first. `dim` is how much light those get. Colors are 0 to 1."""
    size = color.shape[0]
    where, bend = noise(size, 1.4, 2, 40, seed=count), noise(size, 1.6, 1, 14, seed=count + 1) * 2 * np.pi * 1.6
    for i in range(count):
        t = i / count
        x, y = rng.random(2) * size
        if clump and rng.random() > np.clip((where[int(y), int(x)] - 0.5) * clump + 0.55, 0.03, 1):
            continue
        a = bend[int(y), int(x)] * lean + rng.normal(0, 1.1)
        n = long * rng.uniform(0.55, 1.25)
        curl = rng.normal(0, 0.5)
        steps = np.linspace(0, 1, 6)
        px, py = np.cumsum(np.cos(a + curl * steps) * n / 6), np.cumsum(np.sin(a + curl * steps) * n / 6)
        tone = tones[rng.integers(len(tones))] * rng.uniform(0.82, 1.18) * (dim + (1.04 - dim) * t ** 0.8)
        for k in range(5):
            w = max(1, int(round(wide * (1.15 - k * 0.2))))
            shade = tone * (0.72 + 0.09 * k)
            h = base + lift * (0.25 + 0.75 * t) * (0.35 + 0.16 * k)

            def draw(ox, oy, k=k, w=w, shade=shade, h=h):
                p, q = (int((ox + px[k]) * 16), int((oy + py[k]) * 16)), (int((ox + px[k + 1]) * 16), int((oy + py[k + 1]) * 16))
                cv2.line(color, p, q, tuple(float(v) for v in shade), w, cv2.LINE_AA, 4)
                cv2.line(height, p, q, float(h), w, cv2.LINE_AA, 4)
            wrap(draw, x, y, n + 4, size)


def stones(color, height, count, small, large, tones, lift, power=2.6, sink=0.35):
    """Set pebbles into a tile: many small ones and a few large."""
    size = color.shape[0]
    for _ in range(count):
        r = small + (large - small) * rng.random() ** power
        x, y = rng.random(2) * size
        turn, flat, tone = rng.random() * np.pi, rng.uniform(0.6, 0.95), tones[rng.integers(len(tones))] * rng.uniform(0.75, 1.2)
        n = int(r + 3)
        yy, xx = np.mgrid[-n:n + 1, -n:n + 1]
        cx, cy = int(x), int(y)
        u, v = (xx - (x - cx)) * np.cos(turn) + (yy - (y - cy)) * np.sin(turn), -(xx - (x - cx)) * np.sin(turn) + (yy - (y - cy)) * np.cos(turn)
        lump = 1 + 0.12 * np.sin(np.arctan2(v, u) * 3 + turn * 7)
        d = np.hypot(u, v / flat) / (r * lump)
        inside = np.clip((1 - d) * r + 0.5, 0, 1)
        dome = np.sqrt(np.clip(1 - d ** 2, 0, 1))
        rows, cols = (cy + yy) % size, (cx + xx) % size
        # a little dark where it meets the ground
        ring = np.clip(1.35 - d, 0, 1) * (1 - inside) * 0.35
        color[rows, cols] = color[rows, cols] * (1 - inside - ring)[..., None] + tone * (0.66 + 0.4 * dome)[..., None] * inside[..., None]
        height[rows, cols] = np.maximum(height[rows, cols], (height[rows, cols] * (1 - inside) + inside * (height[rows, cols] * sink + lift * (0.35 + 0.65 * r / large) * dome + 0.3)))


def cells(size, count, seed):
    """The nearest and second nearest of some points on a tile that repeats, as distances, and which is nearest."""
    r = np.random.default_rng(seed)
    p = r.random((count, 2)) * size
    all_ = np.concatenate([p + (dx, dy) for dx in (-size, 0, size) for dy in (-size, 0, size)])
    yy, xx = np.mgrid[0:size, 0:size]
    d, i = cKDTree(all_).query(np.stack([xx.ravel(), yy.ravel()], 1), k=2)
    return d[:, 0].reshape(size, size), d[:, 1].reshape(size, size), (i[:, 0] % count).reshape(size, size), p, r


def rgb(*v):
    return np.array(v, float) / 255


def dirt(size):
    big, mid, grain = noise(size, 1.5, 1, 24, 1), noise(size, 0.9, 8, 120, 2), noise(size, 0.15, 60, 460, 3)
    crust = noise(size, 1.1, 5, 70, 4)
    color = rgb(158, 132, 104) * (0.78 + 0.26 * big + 0.22 * (mid - 0.5) + 0.34 * (grain - 0.5))[..., None]
    color *= 1 + (big - 0.5)[..., None] * np.array([0.05, 0, -0.08])
    height = 0.34 + 0.16 * (big - 0.5) + 0.20 * (crust - 0.5) + 0.13 * (grain - 0.5)
    # clods and grit trodden into the surface
    stones(color, height, 5200, 1.0, 3.2, [rgb(150, 125, 98), rgb(172, 148, 120), rgb(128, 106, 84)], 0.10, 1.6)
    stones(color, height, 520, 2.4, 9, [rgb(150, 138, 124), rgb(128, 118, 108), rgb(176, 160, 138), rgb(140, 112, 90), rgb(112, 104, 100)], 0.34)
    blades(color, height, 170, 26, 2, [rgb(196, 172, 118), rgb(176, 150, 100)], 0.5, 0.12, 0, dim=0.9)
    return color, height


def prairie(size):
    low = noise(size, 1.3, 2, 40, 11)
    color = rgb(92, 76, 50) * (0.55 + 0.5 * low + 0.3 * (noise(size, 0.4, 30, 400, 12) - 0.5))[..., None]
    height = 0.12 + 0.14 * low
    tones = [rgb(196, 170, 108), rgb(178, 150, 92), rgb(160, 138, 86), rgb(206, 184, 130), rgb(142, 126, 78), rgb(150, 120, 80)]
    blades(color, height, 24000, 38, 2.6, tones, 0.22, 0.62, 0.75, 1.1)
    return color, height


def turf(size):
    low = noise(size, 1.3, 2, 40, 21)
    color = rgb(44, 52, 24) * (0.55 + 0.5 * low + 0.3 * (noise(size, 0.4, 30, 400, 22) - 0.5))[..., None]
    height = 0.12 + 0.14 * low
    tones = [rgb(108, 126, 58), rgb(94, 114, 50), rgb(122, 138, 68), rgb(84, 102, 46), rgb(136, 144, 80), rgb(150, 144, 88)]
    blades(color, height, 27000, 32, 2.6, tones, 0.22, 0.62, 0.7, 0.7)
    return color, height


def yard(size):
    color, height = dirt(size)
    color = np.roll(color, (size // 3, size // 5), (0, 1)) * np.array([0.97, 0.99, 0.94])
    height = np.roll(height, (size // 3, size // 5), (0, 1))
    blades(color, height, 5600, 32, 2.4, [rgb(178, 154, 98), rgb(158, 138, 84), rgb(140, 126, 76), rgb(192, 168, 112)], 0.36, 0.36, 0.7, 5, 0.72)
    return color, height


def ballast(size):
    a, b, i, p, r = cells(size, 1500, 31)
    yy, xx = np.mgrid[0:size, 0:size]
    tone, tilt = r.uniform(0.62, 1.25, 1500)[i], r.normal(0, 1, (1500, 2))[i]
    dx, dy = (xx - p[i, 0] + size / 2) % size - size / 2, (yy - p[i, 1] + size / 2) % size - size / 2
    gap = np.clip((b - a) / 7, 0, 1)
    facet = np.clip(0.62 + (dx * tilt[..., 0] + dy * tilt[..., 1]) * 0.016, 0.2, 1)
    height = gap ** 0.6 * facet
    warm = r.uniform(-1, 1, 1500)[i][..., None] * np.array([0.05, 0, -0.05])
    color = rgb(150, 144, 138) * (tone * (0.22 + 0.78 * gap ** 0.7) * (0.8 + 0.4 * noise(size, 0.3, 40, 400, 32)))[..., None] * (1 + warm)
    return color, height


def snow(size):
    drift, crust = noise(size, 1.7, 1, 14, 41), noise(size, 0.7, 20, 300, 42)
    color = rgb(236, 240, 247) * (0.93 + 0.08 * drift + 0.05 * (crust - 0.5))[..., None]
    return color, 0.4 + 0.45 * (drift - 0.5) + 0.12 * (crust - 0.5)


def rows(size, count, seed):
    """Drills or furrows from left to right, never quite straight."""
    yy, _ = np.mgrid[0:size, 0:size]
    return 0.5 + 0.5 * np.cos((yy / size * count + (noise(size, 1.8, 1, 8, seed) - 0.5) * 0.9) * 2 * np.pi)


def stubble(size):
    line, fine = rows(size, 34, 51), noise(size, 0.3, 40, 400, 52)
    color = (rgb(120, 98, 66) * (1 - line)[..., None] + rgb(186, 158, 100) * line[..., None]) * (0.7 + 0.5 * fine)[..., None]
    height = 0.2 + 0.4 * line * (0.6 + 0.8 * (fine - 0.2))
    blades(color, height, 5200, 18, 2, [rgb(206, 180, 118), rgb(186, 160, 100), rgb(160, 134, 86)], 0.35, 0.35, 0, dim=0.8)
    return color, np.clip(height, 0, 1)


def plowed(size):
    line, clod = rows(size, 22, 61), noise(size, 0.8, 12, 160, 62)
    a, b, i, _, r = cells(size, 2600, 63)
    lump = np.clip((b - a) / 9, 0, 1) * r.uniform(0.3, 1, 2600)[i]
    height = 0.16 + 0.40 * line + 0.26 * lump * (0.4 + 0.6 * line) + 0.2 * (clod - 0.5)
    color = rgb(96, 76, 58) * (0.42 + 0.34 * line + 0.30 * lump + 0.34 * (clod - 0.5))[..., None]
    return color, np.clip(height, 0, 1)


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / 'website/eureka/textures'
    color, height = np.zeros((SIZE * 2, SIZE * 4, 3)), np.zeros((SIZE * 2, SIZE * 4))
    for k, tile in enumerate((dirt, prairie, yard, ballast, snow, stubble, plowed, turf)):
        c, h = (np.ascontiguousarray(v) for v in tile(FINE))
        y, x = k // 4 * SIZE, k % 4 * SIZE
        color[y:y + SIZE, x:x + SIZE] = cv2.resize(c, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
        # a blur too slight to see keeps the steps between 256 heights from showing as terraces
        height[y:y + SIZE, x:x + SIZE] = gaussian_filter(cv2.resize(h, (SIZE, SIZE), interpolation=cv2.INTER_AREA), 0.7, mode='wrap')
    sheets = {'': Image.fromarray((np.clip(color, 0, 1) * 255).round().astype(np.uint8)), '-height': Image.fromarray((np.clip(height, 0, 1) * 255).round().astype(np.uint8)).convert('RGB')}
    for end, sheet in sheets.items():
        sheet.save(out / f'ground{end}.webp', quality=74 if end else 72, method=6)
        sheet.resize((SIZE * 2, SIZE), Image.LANCZOS).save(out / f'ground-small{end}.webp', quality=78, method=6)
        for name in (f'ground{end}.webp', f'ground-small{end}.webp'):
            print(name, (out / name).stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
