# /// script
# dependencies = ["shapely>=2"]
# ///
"""Change who holds an area on the border map.

    uv run scripts/edit-borders.py change.json

The file holds a list of changes. This one gives a corner of Volhynia to Poland for 1793 and 1794:

    [{"area": [[26.0, 50.2], [26.5, 50.2], [26.5, 49.8], [26.0, 49.8]],
      "from": 1793, "to": 1794, "where": "ru",
      "ruler": {"own": "pl"}, "territory": "Kingdom of Poland (the Crown)"}]

area       corners as [longitude, latitude]. Draw past the old border: "where" stops at it.
areas      instead of area, for land in several parts or with holes: a list of shapes, each a list of
           rings of corners. The first ring of a shape is its outline and the others are holes in it.
from, to   first and last year. A year stands for the situation on 31 December.
where      optional: change only land that this state holds in the first year.
ruler      optional: own (the state's code), title (if its name in story.json doesn't fit),
           by (the code of an occupier or overlord) and how (a note for visitors).
territory  optional: the province. A new ruler without one clears the old province.
"""
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import shapely
from shapely.geometry import Polygon

FILE = Path(__file__).parent.parent / 'website/borders/data/map.json'
FIRST, LAST = 1700, 2026  # as in website/borders/js/atlas.js
YEARS = LAST - FIRST + 1
CRUMB = 300  # Scraps under 3 square kilometers stay with their neighbor. Units are 0.1 km.


def project(lon, lat):
    """The projection in website/borders/js/geo.js, in tenths of a kilometer with y pointing up."""
    e2 = 0.00669437999014
    e = math.sqrt(e2)
    q = lambda s: (1 - e2) * (s / (1 - e2 * s * s) - math.log((1 - e * s) / (1 + e * s)) / (2 * e))
    rq, lat0 = 6378.137 * math.sqrt(q(1) / 2), math.radians(52)
    b1, b, l = math.asin(q(math.sin(lat0)) / q(1)), math.asin(q(math.sin(math.radians(lat))) / q(1)), math.radians(lon - 20)
    d = 6378.137 * math.cos(lat0) / math.sqrt(1 - e2 * math.sin(lat0) ** 2) / (rq * math.cos(b1))
    r = rq * math.sqrt(2 / (1 + math.sin(b1) * math.sin(b) + math.cos(b1) * math.cos(b) * math.cos(l)))
    return 10 * r * d * math.cos(b) * math.sin(l), 10 * r / d * (math.cos(b1) * math.sin(b) - math.sin(b1) * math.cos(b) * math.cos(l))


def read(data):
    """Regions as [shape, [(unit, territory) for each year]]."""
    arcs = []
    for steps in data['arcs']:
        x = y = 0
        arc = []
        for dx, dy in zip(steps[::2], steps[1::2]):
            x, y = x + dx, y + dy
            arc.append((x, y))
        arcs.append(arc)
    pieces = []
    for region in data['regions']:
        rings = [Polygon([p for i in ring for p in (arcs[i] if i >= 0 else arcs[~i][::-1])]).buffer(0) for ring in region['r']]
        shape = Polygon()
        for ring in sorted(rings, key=lambda r: -r.area):
            shape = shape.symmetric_difference(ring)
        h = region['h']
        rulers = [None] * YEARS
        for start, unit, territory in zip(h[::3], h[1::3], h[2::3]):
            rulers[start:] = [(unit, territory)] * (YEARS - start)
        pieces.append([shape, rulers])
    return pieces


def polygons(shape):
    """Only the areas of a shape. Cutting can leave stray lines and points, which have no outline to keep."""
    return shapely.union_all([p for p in shapely.get_parts(shape) if p.geom_type in ('Polygon', 'MultiPolygon')])


def number(items, item):
    """The item's place in the list, adding it if it's new."""
    if item not in items:
        items.append(item)
    return items.index(item)


def change(data, pieces, edit):
    """Apply one change and return the size of the land it covers, in square kilometers."""
    if unknown := edit.keys() - {'area', 'areas', 'from', 'to', 'where', 'ruler', 'territory'}:
        sys.exit(f"Unknown setting: {', '.join(sorted(unknown))}. Nothing was saved.")
    if not FIRST <= edit['from'] <= edit['to'] <= LAST:
        sys.exit(f"Years must run from {FIRST} to {LAST}, not {edit['from']} to {edit['to']}. Nothing was saved.")
    covered = 0
    corners = lambda ring: [project(*corner) for corner in ring]
    shapes = [[edit['area']]] if 'area' in edit else edit['areas']
    area = shapely.union_all([Polygon(corners(rings[0]), [corners(r) for r in rings[1:]]).buffer(0) for rings in shapes])
    years = range(edit['from'] - FIRST, edit['to'] - FIRST + 1)
    ruler, territory = edit.get('ruler'), edit.get('territory')
    if ruler:
        unit = number(data['units'], [ruler['own'], ruler.get('title', 0), ruler.get('by', 0), ruler.get('how', 0)])
    province = number(data['territories'], territory) if territory else -1
    for shape, rulers in list(pieces):
        held = rulers[years[0]][0]
        if not shape.intersects(area) or 'where' in edit and (held < 0 or data['units'][held][0] != edit['where']):
            continue
        inside = shapely.union_all([p for p in shapely.get_parts(shape.intersection(area)) if p.area > CRUMB])
        outside = shape.difference(inside)
        inside = shapely.union_all([inside, *(p for p in shapely.get_parts(outside) if p.area <= CRUMB and p.intersects(inside))])
        new = rulers.copy()
        for y in years:
            new[y] = (unit if ruler else rulers[y][0], province if ruler or territory else rulers[y][1])
        pieces.remove([shape, rulers])
        pieces += [[polygons(shape.difference(inside)), rulers], [polygons(inside), new]]
        covered += inside.area / 100
    return covered


def histories(data, pieces):
    """The land under each history of rulers and provinces. Keyed by their names, as writing renumbers them."""
    units, territories, groups = [json.dumps(u) for u in data['units']], data['territories'], defaultdict(list)
    for shape, rulers in pieces:
        groups[tuple((units[u] if u >= 0 else None, territories[t] if t >= 0 else None) for u, t in rulers)].append(shape)
    return {key: shapely.union_all(shapes) for key, shapes in groups.items()}


def moved(before, after):
    """The areas, in square kilometers, whose history of rulers and provinces changed between two sets of histories.
    Rounding to the grid moves an outline by at most 0.7 units, so anything beyond that went astray."""
    out = []
    for key in before.keys() | after.keys():
        a, b = before.get(key, Polygon()), after.get(key, Polygon())
        lost = a.symmetric_difference(b).area / 100
        if lost > 1 + .07 * (a.length + b.length) / 20:
            out.append(lost)
    return sorted(out, reverse=True)


def write(data, pieces):
    """Cut the pieces into shared arcs again."""
    groups = defaultdict(list)
    for shape, rulers in pieces:
        # On the grid first, so that every outline still closes once its corners are rounded
        shape = polygons(shapely.set_precision(shape, 1))
        if not shape.is_empty:
            groups[tuple(rulers)].append(shape)
    lines = shapely.union_all([shape.boundary for shapes in groups.values() for shape in shapes], grid_size=1)
    faces = shapely.polygonize([lines]).geoms
    # Each face goes to the one group that covers most of it. Rounding can leave a sliver under two groups
    tree, owner = shapely.STRtree(faces), {}
    for n, shapes in enumerate(groups.values()):
        union = shapely.union_all(shapes)
        for i in tree.query(union, 'intersects'):
            covered = faces[i].intersection(union).area
            if covered > owner.get(i, (0, -1))[0]:
                owner[i] = (covered, n)
    # The region on the left and right of each step (a, b) of the outlines
    steps = defaultdict(lambda: [-1, -1])
    for i, (_, n) in owner.items():
        face = shapely.geometry.polygon.orient(faces[i])
        for ring in [face.exterior, *face.interiors]:
            points = [(round(x), round(y)) for x, y in ring.coords]
            for a, b in zip(points, points[1:]):
                steps[min(a, b), max(a, b)][a > b] = n
    near = defaultdict(dict)
    for (a, b), (left, right) in steps.items():
        if left != right:
            near[a][b], near[b][a] = (left, right), (right, left)
    # Arcs run between the points where the regions on either side change
    ends = {p for p, n in near.items() if len(n) != 2 or [*n.values()][0] != [*n.values()][1][::-1]}
    arcs, sides, done = [], [], set()
    for start in [*ends, *(p for p in near if p not in ends)]:
        for step, side in near[start].items():
            if (start, step) in done:
                continue
            arc = [start, step]
            while arc[-1] not in ends and arc[-1] != start:
                arc.append(next(p for p in near[arc[-1]] if p != arc[-2]))
            done.update(zip(arc, arc[1:]), zip(arc[1:], arc))
            arcs.append(arc)
            sides.append(side)
    units, territories, regions = [], [], []
    for n, rulers in enumerate(groups):
        leaving = defaultdict(list)
        for i, (left, right) in enumerate(sides):
            if left == n:
                leaving[arcs[i][0]].append(i)
            if right == n:
                leaving[arcs[i][-1]].append(~i)
        rings = []
        for start in leaving:
            while leaving[start]:
                ring, at = [], start
                while not ring or at != start:
                    ring.append(leaving[at].pop())
                    at = arcs[ring[-1]][-1] if ring[-1] >= 0 else arcs[~ring[-1]][0]
                rings.append(ring)
        history = []
        for y, (unit, territory) in enumerate(rulers):
            if y == 0 or rulers[y - 1] != (unit, territory):
                history += [y, number(units, data['units'][unit]) if unit >= 0 else -1,
                            number(territories, data['territories'][territory]) if territory >= 0 else -1]
        regions.append({'r': rings, 'h': history})
    coded = [[v for a, b in zip([(0, 0), *arc], arc) for v in (b[0] - a[0], b[1] - a[1])] for arc in arcs]
    data.update(units=units, territories=territories, regions=regions, arcs=coded, sides=[n for side in sides for n in side])


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    data = json.loads(FILE.read_text())
    pieces = read(data)
    for n, edit in enumerate(json.loads(Path(sys.argv[1]).read_text()), 1):
        size = change(data, pieces, edit)
        if not size:
            sys.exit(f'Change {n} covers no land. Nothing was saved.')
        print(f'Change {n}: {size:,.0f} square kilometers')
    before = histories(data, pieces)
    write(data, pieces)
    if lost := moved(before, histories(data, read(data))):
        for size in lost[:5]:
            print(f'{size:,.0f} km² would change hands')
        sys.exit('The new outlines lose land. Nothing was saved.')
    FILE.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n')
    print(f"{len(data['regions'])} regions, {len(data['arcs'])} arcs. Now run scripts/check.sh and look at the map.")
