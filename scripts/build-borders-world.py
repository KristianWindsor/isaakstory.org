#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "shapely>=2.1"]
# ///
"""Builds website/borders/data/world.json: the borders of the world beyond the border map's own area, 1700 to 2026.

    uv run scripts/build-borders-world.py FOLDER [--download]

FOLDER holds cliopatria.geojson, from Cliopatria release v0.2.2 by the Seshat Global History Databank
(CC BY 4.0), https://github.com/Seshat-Global-History-Databank/cliopatria, and ohm-us-states.json, the states and
territories of the United States from OpenHistoricalMap (CC0), most of them from the Newberry Library's Atlas of
Historical County Boundaries. --download fetches both, about 260 MB.

The land comes from the globe's base.json, so the coasts match the globe's sea. map.json keeps the land it
covers: this file starts where that one stops, along the same line. Cliopatria ends in 2024, and its borders
are kept to 2026. Run the script again after a change to the outer edge of map.json, which is rare: edits
inside it don't matter here.
"""
import json
import math
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, shape

ROOT = Path(__file__).resolve().parent.parent
MAP = ROOT / 'website/borders/data/map.json'
BASE = ROOT / 'website/globe/data/base.json'
OUT = ROOT / 'website/borders/data/world.json'
RELEASE = 'v0.2.2'
SOURCE = f'https://github.com/Seshat-Global-History-Databank/cliopatria/raw/{RELEASE}/cliopatria.geojson.zip'
# The states and territories of the United States come from OpenHistoricalMap, which took most of them from the
# Newberry Library's Atlas of Historical County Boundaries. A few came without its source tag. Some are left out:
# land shared with Britain, an uncertain border, and Vermont before it joined
OHM = 'https://overpass-api.openhistoricalmap.org/api/interpreter'
STATES = 'ohm-us-states.json'
STATES_ALSO = {'Nebraska', 'Nebraska Territory', 'Kentucky', 'Maine'}
STATES_SKIP = {'Oregon Country', 'Uncertain Boundary Area', 'Vermont Republic'}
STATE_NAMES = {'Unorganized Federal Territory 2': 'Unorganized Federal Territory', "Unattached No Man's Land": "No Man's Land"}
UNIT = 1000  # 1/1000 of a degree, about 110 meters
GRID = 1 / UNIT
FIRST, LAST, DATA_LAST = 1700, 2026, 2024
DENSE = 100  # steps of map.json longer than 10 km are split, as in website/borders/js/globe.js
FRAME = (-25600, -19500, 20500, 22000)  # map.json's area in its own units: west, south, east, north
NEAR = 0.2  # degrees: slivers of coast and islands this close to a state's outline join it
SLIVER = 2  # square kilometers: smaller pieces join the neighbor they share the most border with
SLIP = 5  # years: a frame this short that touches none of the state's other frames is dropped
GAP = 8  # years: a gap without a state this short between two spans of the same one is closed
BRIEF = 3  # years: and this short between any two
OCCUPATION = 8  # years: a hold this short between two others by a country that goes on is an occupation
ENCLOSED = 25000  # square kilometers: land without a state enclosed by states and the sea joins them if it is smaller
ISLAND, ISLE = 2.5, 10000  # degrees, square kilometers: a smaller island no outline covers goes to the state of the nearest land this close
SEAM = 0.05  # degrees: slivers this close to the edge of map.json come here
STATE_GAP = 2000  # square kilometers: a smaller gap between American states joins the state beside it
CONFEDERACY = 'Confederate States of America'
REBELLION = (1861, 1864)  # the years whose end found the Confederacy holding land
SECEDED = {'South Carolina', 'Mississippi', 'Florida', 'Alabama', 'Georgia', 'Louisiana', 'Texas', 'Virginia',
           'Arkansas', 'North Carolina', 'Tennessee'}
SMALL, JITTER = 3000, 20  # square kilometers, years: smaller pieces whose history differs this little from a neighbor's join it
EDGE, BEYOND = -2, -3  # sides of an arc on the date line or the pole, and on the edge of map.json

# Cliopatria's states that continue a state of map.json keep its code, so that no line is drawn where the
# two files meet and the color carries on. The codes with names in story.json take those names.
SAME = {
    'ru': ['Tsardom of Russia', 'Russian Empire', 'Russian Republic', 'Russian State', 'Republics of the Soviet Union',
           'Union of Soviet Socialist Republics', 'Russian Federation', 'Russian America',
           # map.json draws these as Russian too, as it draws no breakaway states
           'Kalmyk Khanate', 'Chechen Republic'],
    'tr': ['Ottoman Empire', 'Republic of Turkey', 'Turkey'],
    'de': ['German Empire', 'Nazi Germany', 'Weimar Republic'],
    'ir': ['Safavid Dynasty', 'Hotak Dynasty', 'Afsharid Iran', 'Zand Dynasty', 'Qajar Dynasty', 'Pahlavi Dynasty',
           'Islamic Republic of Iran'],
    'us': ['United States of America'],
    'am': ['Armenia', 'Republic of Armenia'],
    'ge': ['Georgia', 'Democratic Republic of Georgia', 'Kingdom of Kakheti', 'Kingdom of Kartli', 'Kingdom of Kartli-Kakheti'],
    'ci': ['Caucasian Imamate'],
    'sy': ['French Mandate for Syria and Lebanon'],
}
# Names of colonies taken from a region, with a rough outline of the region and the empire's name for the colonies
# elsewhere: Cliopatria calls Iraq "British Africa" in the 1920s and Réunion "French India" and "New Caledonia"
AFRICA = Polygon([(-26, 10), (-20, 28), (-10, 37), (11, 38), (33, 32.5), (34.5, 29), (43.5, 12.5), (52, 12), (58, -20),
                  (50, -30), (20, -37), (5, -10), (-26, 10)])
LUMPED = {'British Africa': (AFRICA, 'British Empire'), 'French Africa': (AFRICA, 'French colonial empire'),
          'German Africa': (AFRICA, 'German colonial empire'), 'French Indochina': (shapely.box(92, 5, 112, 26), 'French colonial empire'),
          'Dutch East Indies': (shapely.box(90, -12, 142, 8), 'Dutch Empire'), 'French India': (shapely.box(68, 6, 92, 24), 'French colonial empire'),
          'New Caledonia': (shapely.box(160, -25, 172, -17), 'French colonial empire')}
# Possessions of those states, colored as theirs but under their own names
COLONIES = {'German Africa': 'de', 'Ottoman Tripolitania': 'tr'}
NAMED = {'ru', 'tr', 'de', 'us'}  # codes that story.json names
# Empires whose possessions take the empire's code, with the empire's name for a note
EMPIRES = {
    '(British Empire)': ('gb', 'British Empire'), '(Kingdom of England)': ('gb', 'English colonial empire'),
    '(Commonwealth of Nations)': ('gb', 'British overseas territories'),
    '(Spanish Empire)': ('es', 'Spanish Empire'), '(Portuguese Empire)': ('pt', 'Portuguese Empire'),
    '(Dutch Republic)': ('nl', 'Dutch Empire'), '(Batavian Republic)': ('nl', 'Dutch Empire'), '(Netherlands)': ('nl', 'Dutch Empire'),
    '(Kingdom of France)': ('fr', 'French colonial empire'), '(French First Republic)': ('fr', 'French colonial empire'),
    '(French Directory)': ('fr', 'French colonial empire'), '(French Consulate)': ('fr', 'French colonial empire'),
    '(First French Empire)': ('fr', 'French colonial empire'), '(Bourbon Kingdom of France)': ('fr', 'French colonial empire'),
    '(French Second Republic)': ('fr', 'French colonial empire'), '(Second French Empire)': ('fr', 'French colonial empire'),
    '(French Third Republic)': ('fr', 'French colonial empire'), '(Vichy France)': ('fr', 'French colonial empire'),
    '(French Fourth Republic)': ('fr', 'French colonial empire'),
    '(Habsburg Monarchy)': ('at', 'Habsburg Monarchy'), '(Holy Roman Empire)': ('hre', 'Holy Roman Empire'),
    '(Russian Federation)': ('ru', 'Russia'), '(Bahrain)': ('gb', 'British Empire'),
}
# The metropoles of those empires, which need no note
HOMES = {'Kingdom of Great Britain', 'United Kingdom', 'Kingdom of England', 'Kingdom of Spain', 'Kingdom of Portugal',
         'Dutch Republic', 'Batavian Republic', 'Netherlands', 'Kingdom of France', 'French First Republic',
         'French Directory', 'French Consulate', 'First French Empire', 'Bourbon Kingdom of France', 'French Second Republic',
         'Second French Empire', 'French Third Republic', 'Vichy France', 'French Fourth Republic', 'Habsburg Monarchy',
         'Russian Federation', 'British Empire', 'Portuguese Empire', 'Spanish Empire'}


def log(*args):
    print(f'[{time.strftime("%H:%M:%S")}]', *args, flush=True)


# ---- map.json's projection, from website/globe/js/geo.js (Snyder 1987, pp. 189-190)
A, E2 = 6378.137, 0.00669437999014
E = math.sqrt(E2)
q = lambda s: (1 - E2) * (s / (1 - E2 * s * s) - math.log((1 - E * s) / (1 + E * s)) / (2 * E))
QP, LAT0, LON0 = q(1), math.radians(52), 20
RQ = A * math.sqrt(QP / 2)
B1 = math.asin(q(math.sin(LAT0)) / QP)
D = A * math.cos(LAT0) / math.sqrt(1 - E2 * math.sin(LAT0) ** 2) / (RQ * math.cos(B1))


def unproject(points):
    """map.json units (0.1 km, y up) to longitude and latitude"""
    p = np.asarray(points, float) / 10
    x, y = p[:, 0], p[:, 1]
    rho = np.maximum(np.hypot(x / D, D * y), 1e-12)
    c = 2 * np.arcsin(rho / (2 * RQ))
    s, k = np.sin(c), np.cos(c)
    b = np.arcsin(k * math.sin(B1) + D * y * s * math.cos(B1) / rho)
    lat = (b + (E2 / 3 + 31 * E2 ** 2 / 180 + 517 * E2 ** 3 / 5040) * np.sin(2 * b)
           + (23 * E2 ** 2 / 360 + 251 * E2 ** 3 / 3780) * np.sin(4 * b) + 761 * E2 ** 3 / 45360 * np.sin(6 * b))
    lon = LON0 + np.degrees(np.arctan2(x * s, D * rho * math.cos(B1) * k - D * D * y * math.sin(B1) * s))
    return np.column_stack([lon, np.degrees(lat)])


def densify(points):
    """Long steps split evenly, exactly as the page does before it turns them into longitude and latitude"""
    out = [points[0]]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        n = math.ceil(math.hypot(x1 - x0, y1 - y0) / DENSE)
        for k in range(1, n):
            out.append((x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n))
        out.append((x1, y1))
    return out


def deltas(steps):
    x = y = 0
    out = []
    for dx, dy in zip(steps[::2], steps[1::2]):
        x, y = x + dx, y + dy
        out.append((x, y))
    return out


def ring_shape(rings):
    """Rings of one piece, even-odd, as in scripts/edit-borders.py"""
    out = Polygon()
    for ring in sorted((Polygon(r).buffer(0) for r in rings if len(r) > 2), key=lambda r: -r.area):
        out = out.symmetric_difference(ring)
    return out


def polygons(g):
    return [p for p in shapely.get_parts(g) if p.geom_type == 'Polygon' and not p.is_empty]


def km2(g):
    """Area in square kilometers, near enough for small pieces"""
    if g.is_empty:
        return 0
    lat = g.centroid.y
    return g.area * 111.32 ** 2 * math.cos(math.radians(lat))


def europe():
    """The land map.json covers, and the land inside its frame that it leaves to this file"""
    data = json.loads(MAP.read_text())
    arcs = [unproject(densify(deltas(a))) for a in data['arcs']]
    pieces = []
    for region in data['regions']:
        rings = [np.vstack([arcs[i] if i >= 0 else arcs[~i][::-1] for i in ring]) for ring in region['r']]
        pieces.append(ring_shape(rings))
    covered = shapely.union_all(pieces)
    x0, y0, x1, y1 = FRAME
    frame = Polygon(unproject(densify([(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)])))
    outside = shapely.union_all([Polygon(unproject(densify(deltas(o)))).buffer(0) for o in data['outside']])
    return covered, frame, outside - covered


def cells(name):
    """The globe's land or lakes from base.json, which come cut into cells"""
    base = json.loads(BASE.read_text())
    pieces = []
    for rings in base[name]:
        r = [np.asarray(deltas(ring), float) / base['unit'] for ring in rings]
        pieces.append(Polygon(r[0], r[1:]).buffer(0))
    return shapely.union_all(pieces)


def overpass(query):
    request = urllib.request.Request(OHM, data=urllib.parse.urlencode({'data': query}).encode())
    with urllib.request.urlopen(request, timeout=900) as response:
        return json.load(response)


def download(folder):
    folder.mkdir(parents=True, exist_ok=True)
    archive = folder / 'cliopatria.geojson.zip'
    log('downloading', SOURCE)
    urllib.request.urlretrieve(SOURCE, archive)
    with zipfile.ZipFile(archive) as z:
        z.extract('cliopatria.geojson', folder)
    log('downloading the states and territories of the United States from OpenHistoricalMap')
    found = overpass('[out:json][timeout:280];relation["boundary"="administrative"]["admin_level"="4"](24,-170,72,-60);out tags;')
    source = lambda e: e['tags'].get('source:name') or e['tags'].get('source') or ''
    wanted = {e['tags'].get('name') for e in found['elements'] if 'Newberry' in source(e)} | STATES_ALSO
    ids = [e['id'] for e in found['elements']
           if e['tags'].get('name') in wanted and e['tags']['name'] not in STATES_SKIP and '[' not in e['tags']['name']]
    (folder / STATES).write_text(json.dumps(overpass(f'[out:json][timeout:890];relation(id:{",".join(map(str, ids))});out geom;')))


def years_of(start, end):
    """The first and last years whose 31 December falls between two dates of OpenHistoricalMap"""
    first = int(start[:4]) if start else FIRST
    last = (int(end[:4]) if len(end) == 4 or end[5:] == '12-31' else int(end[:4]) - 1) if end else LAST
    return max(first, FIRST), min(last, LAST)


def us_states(folder, world):
    """OpenHistoricalMap's states and territories of the United States, cut to the land"""
    data = json.loads((folder / STATES).read_text())
    pieces = polygons(world)
    tree = shapely.STRtree(pieces)

    def faces_of(lines):
        if not lines:
            return Polygon()
        return shapely.union_all(polygons(shapely.polygonize(shapely.get_parts(shapely.union_all(lines)))))

    states = []
    for e in data['elements']:
        outer, inner = [], []
        for m in e.get('members', []):
            line = [(p['lon'], p['lat']) for p in m.get('geometry') or [] if p]
            if m['type'] == 'way' and len(line) >= 2:
                (inner if m.get('role') == 'inner' else outer).append(LineString(line))
        g = shapely.make_valid(shapely.simplify(shapely.difference(faces_of(outer), faces_of(inner)), .005))
        g = shapely.set_precision(g, GRID)
        near = [pieces[i] for i in tree.query(g, predicate='intersects')]
        g = shapely.union_all(polygons(shapely.set_precision(shapely.union_all([shapely.intersection(g, n) for n in near]), GRID))) if near else Polygon()
        tags = e['tags']
        a, b = years_of(tags.get('start_date', ''), tags.get('end_date', ''))
        if g.is_empty or a > b:
            continue
        name = STATE_NAMES.get(tags['name'], tags['name'])
        states.append({'name': 'Unorganized Federal Territory' if name.endswith(' UFT') else name, 'years': (a, b), 'geom': g})
    return states


def code_of(name):
    for code, names in SAME.items():
        if name in names:
            return code
    slug = ''.join(c if c.isalnum() else '-' for c in name.lower()).strip('-')
    return 'w-' + '-'.join(filter(None, slug.split('-')))


def unit_of(props):
    """The holder of the land: [code, title, overlord, note], as in map.json"""
    member, own = props['MemberOf'], code_of(props['Name'])
    # The common name, if the Wikipedia article's title is the formal one without the kind of state: Peru for
    # Republic of Peru, but not Mujahideen for Afghanistan Mujahideen
    wiki, name = (props['Wikipedia'] or '').strip(), props['Name']
    if len(wiki) > 3 and wiki != name and wiki in name and set(name.replace(wiki, ' ').split()) <= FORMAL:
        name = wiki
    if props['Name'] in COLONIES:
        return [COLONIES[props['Name']], name, 0, 0]
    if not own.startswith('w-'):
        # The same state as in map.json: story.json names it, except where map.json gives a title too
        return [own, 0 if own in NAMED else name, 0, 0]
    empire = EMPIRES.get(member.split(';')[0]) if member else None
    if empire and props['Name'] in HOMES:
        return [empire[0], name, 0, 0]
    if empire:
        code, label = empire
        return [code, name, 0, 'A British overseas territory' if label.startswith('British overseas') else f'Part of the {label}']
    return [own, name, 0, 0]


FORMAL = {'of', 'the', 'Republic', 'Kingdom', 'Empire', 'Federal', 'Federated', 'Democratic', "People's", 'Islamic', 'Socialist',
          'Commonwealth', 'Sultanate', 'Emirate', 'Principality', 'Grand', 'Duchy', 'State', 'Oriental', 'Dynasty', 'Union',
          'United', 'Arab', 'Plurinational', 'Bolivarian', 'Co-operative', 'Hashemite', 'Free'}


def core(title):
    """A state's name without its kind, to tell one country under two names: Japan for Empire of Japan"""
    words = [w for w in str(title).replace(',', ' ').split() if w not in FORMAL]
    return ' '.join(words)


COUNTRIES = {'gb': 'Britain', 'fr': 'France', 'es': 'Spain', 'pt': 'Portugal', 'nl': 'the Netherlands', 'at': 'Austria',
             'us': 'the United States', 'de': 'Germany'}
ARTICLE = ('Empire', 'Kingdom', 'Republic', 'United', 'Union', 'Islamic', 'Federal', 'Federated', 'Democratic', 'People',
           'Socialist', 'State', 'Sultanate', 'Emirate', 'Khanate', 'Commonwealth', 'Duchy', 'Grand', 'First', 'Second', 'Third')


def called(unit, year):
    """The name of an occupier, for a note: the United States, the Soviet Union, the Empire of Japan"""
    own, title = unit[0], unit[1]
    if own == 'ru':
        return 'the Soviet Union' if 1922 <= year <= 1991 else 'Russia'
    if own == 'tr':
        return 'the Ottoman Empire' if year < 1923 else 'Turkey'
    if own in COUNTRIES:
        return COUNTRIES[own]
    return f'the {title}' if title.split()[0].startswith(ARTICLE) or title.endswith(('Empire', 'Dynasty', 'Republic')) else title


def segments(lines, g):
    """Each step of each ring of a shape, once, in integer units"""
    for poly in polygons(g):
        for ring in [poly.exterior, *poly.interiors]:
            p = np.round(np.asarray(ring.coords)[:, :2] * UNIT).astype(np.int64)
            for a, b in zip(map(tuple, p[:-1].tolist()), map(tuple, p[1:].tolist())):
                if a != b:
                    lines.add((a, b) if a < b else (b, a))


def main():
    folder = Path(sys.argv[1])
    if '--download' in sys.argv:
        download(folder)
    log('reading map.json and base.json')
    covered, frame, leftover = europe()
    # The globe draws its lakes over the land, so they belong to no state
    ground = shapely.difference(cells('land'), cells('lakes'))
    world = shapely.union_all([shapely.difference(ground, frame), leftover])
    # Inside map.json's frame, thin slivers of land lie between its own outlines and the land it leaves to this file,
    # as along Turkey's border with Syria or at Ceuta. Those along the edge of map.json come here
    edge = shapely.buffer(shapely.intersection(shapely.boundary(covered), shapely.buffer(world, 3 * GRID)), SEAM)
    gaps = shapely.difference(shapely.difference(shapely.intersection(ground, frame), covered), leftover)
    slivers = polygons(shapely.intersection(gaps, edge))
    world = shapely.set_precision(shapely.union_all([world, *slivers]), GRID)
    shapely.prepare(world)
    log(f'land beyond map.json: {len(polygons(world))} pieces, {world.area:.0f} square degrees, '
        f'{len(slivers)} slivers along map.json among them')

    log('reading Cliopatria')
    features = json.loads((folder / 'cliopatria.geojson').read_text())['features']
    shapes, rows = {}, []
    for f in features:
        p = f['properties']
        if p['Type'] != 'POLITY' or p['Components'] or p['ToYear'] < FIRST or p['FromYear'] > DATA_LAST:
            continue
        key = json.dumps(f['geometry'], sort_keys=True)
        if key not in shapes:
            g = shapely.union_all(polygons(shapely.set_precision(shapely.make_valid(shape(f['geometry'])), GRID)))
            shapes[key] = g if not g.is_empty and world.intersects(g) else None
        if shapes[key] is not None:
            rows.append({'props': p, 'from': max(FIRST, p['FromYear']), 'to': p['ToYear'], 'geom': shapes[key]})
    log(f'{len(rows)} rows of states reach the land beyond map.json')

    # A part of a state that no other frame of it has anywhere near, and that lies far from the parts they confirm,
    # is a slip in the drawing. So is a short frame with nothing the others confirm, like the Dutch East Indies drawn
    # over Persia from 1895 to 1897
    by_name = defaultdict(list)
    for r in rows:
        by_name[r['props']['Name']].append(r)
    dropped, slips = 0, set()
    for rs in by_name.values():
        if len(rs) < 2:
            continue
        parts = [(i, p) for i, r in enumerate(rs) for p in polygons(r['geom'])]
        tree = shapely.STRtree([p for _, p in parts])
        confirmed = set()
        for a, b in zip(*tree.query([p for _, p in parts], predicate='dwithin', distance=.5)):
            if parts[a][0] != parts[b][0]:
                confirmed.add(a)
        for i, r in enumerate(rs):
            mine = [k for k, (f, _) in enumerate(parts) if f == i]
            sure = [parts[k][1] for k in mine if k in confirmed]
            if not sure:
                if r['to'] - r['from'] < SLIP:
                    slips.add(id(r))
                continue
            keep = [parts[k][1] for k in mine if k in confirmed or any(parts[k][1].distance(s) < 15 for s in sure)]
            if len(keep) < len(mine):
                dropped += len(mine) - len(keep)
                r['geom'] = shapely.union_all(keep)
    rows = [r for r in rows if id(r) not in slips]
    log(f'dropped {dropped} stray parts and {len(slips)} frames drawn in the wrong place')

    states = us_states(folder, world)
    log(f'{len(states)} outlines of the states and territories of the United States')

    # The years in which anything changes. The last span runs on to 2026.
    starts = sorted({FIRST} | {r['from'] for r in rows} | {r['to'] + 1 for r in rows if r['to'] < DATA_LAST}
                    | {s['years'][0] for s in states} | {s['years'][1] + 1 for s in states if s['years'][1] < LAST})
    spans = [(a, b - 1) for a, b in zip(starts, starts[1:])] + [(starts[-1], LAST)]
    n = len(spans)
    log(f'{n} spans of years')

    # Every step of every outline and of the coast, once, cut where they cross: the pieces between them each lie
    # wholly in or out of every state
    unique = {shapely.to_wkb(r['geom']): r['geom'] for r in [*rows, *states]}
    steps = set()
    for g in [*unique.values(), world]:
        segments(steps, g)
    log(f'cutting {len(steps)} steps of {len(unique)} distinct outlines')
    merged = shapely.line_merge(shapely.multilinestrings([np.array(s, float) / UNIT for s in steps]))
    # Snap rounding puts every crossing on the grid too, so the rounding in write() can't fold a thin piece
    noded = shapely.union_all(shapely.get_parts(merged), grid_size=GRID)
    faces = polygons(shapely.polygonize(shapely.get_parts(noded)))
    log(f'{len(faces)} faces')
    keep = shapely.contains_xy(world, *np.array([shapely.point_on_surface(f).coords[0] for f in faces]).T)
    faces = [f for f, k in zip(faces, keep) if k]
    areas = np.array([km2(f) for f in faces])
    log(f'{len(faces)} faces on land, {sum(f.area for f in faces):.0f} square degrees')

    # Which faces meet, and along how much border: both sides of a cut run through the same points
    sides_of = defaultdict(list)
    for fi, f in enumerate(faces):
        for ring in [f.exterior, *f.interiors]:
            c = ring.coords
            for a, b in zip(c[:-1], c[1:]):
                sides_of[(a, b) if a < b else (b, a)].append(fi)
    meet = defaultdict(float)
    for (a, b), fs in sides_of.items():
        if len(fs) == 2:
            d = math.dist(a, b)
            meet[fs[0], fs[1]] += d
            meet[fs[1], fs[0]] += d
    # The date line cuts land in two, as in Chukotka: the pieces on its two sides meet along it
    east, west = defaultdict(list), defaultdict(list)
    for (a, b), fs in sides_of.items():
        if len(fs) == 1 and a[0] == b[0] and abs(a[0]) == 180:
            (east if a[0] > 0 else west)[fs[0]].append((min(a[1], b[1]), max(a[1], b[1])))
    for i, x in east.items():
        for j, y in west.items():
            d = sum(max(0, min(x1, y1) - max(x0, y0)) for x0, x1 in x for y0, y1 in y)
            if d > 0:
                meet[i, j] += d
                meet[j, i] += d
    around = defaultdict(list)
    for (i, j), d in meet.items():
        around[i].append((d, j))
    for i in around:
        around[i].sort(reverse=True)
    del sides_of, meet

    # Who held each face in each span: a row of Cliopatria, or -1
    geoms = [r['geom'] for r in rows]
    rtree = shapely.STRtree(geoms)
    points = [shapely.point_on_surface(f) for f in faces]
    holder = np.full((len(faces), n), -1, np.int32)
    span_of = {y: k for k, (a, b) in enumerate(spans) for y in range(a, b + 1)}
    for fi, ri in zip(*rtree.query(points, predicate='intersects')):
        r = rows[ri]
        for k in range(span_of[r['from']], span_of[min(r['to'], DATA_LAST)] + 1):
            if holder[fi, k] < 0 or geoms[ri].area < geoms[holder[fi, k]].area:
                holder[fi, k] = ri
    log(f'held: {np.mean(holder >= 0):.1%} of face-spans')
    # The American state or territory of each face in each span, if any
    stree = shapely.STRtree([s['geom'] for s in states])
    state_of = np.full((len(faces), n), -1, np.int32)
    for fi, si in zip(*stree.query(points, predicate='intersects')):
        a, b = states[si]['years']
        for k in range(n):
            if a <= spans[k][0] <= b and (state_of[fi, k] < 0 or states[si]['geom'].area < states[state_of[fi, k]]['geom'].area):
                state_of[fi, k] = si

    # Slivers of coast left out by a coarse outline join the nearest state whose outline, widened by NEAR, covers them
    buffered = {}
    filled = 0
    candidates = defaultdict(list)
    for fi, ri in zip(*rtree.query(faces, predicate='dwithin', distance=NEAR)):
        candidates[fi].append(ri)
    for fi, options in candidates.items():
        empty = np.nonzero(holder[fi] < 0)[0]
        if not len(empty):
            continue
        face, near = faces[fi], []
        for ri in options:
            if ri not in buffered:
                buffered[ri] = shapely.buffer(geoms[ri], NEAR, quad_segs=4)
                shapely.prepare(buffered[ri])
            if buffered[ri].contains(face):
                near.append((face.distance(geoms[ri]), ri))
        near.sort()
        for k in empty:
            a = spans[k][0]
            for _, ri in near:
                if rows[ri]['from'] <= a <= rows[ri]['to']:
                    holder[fi, k] = ri
                    filled += 1
                    break
    log(f'filled {filled} face-spans along coasts')

    # From rows to units
    units, unit_index = [], {}

    def unit_id(u):
        key = json.dumps(u)
        if key not in unit_index:
            unit_index[key] = len(units)
            units.append(u)
        return unit_index[key]

    row_unit = np.array([unit_id(unit_of(r['props'])) for r in rows] + [-1])
    held = row_unit[holder]

    # Land that Cliopatria never covers, mostly where its coasts and lakes are coarse, as around Lake Ontario, takes
    # the history of the neighbor it shares the most border with
    never = np.all(held < 0, axis=1)
    waiting = [fi for fi in np.nonzero(never)[0] if around[fi]]
    adopted = 0
    while True:
        done = [(fi, next(ni for _, ni in around[fi] if not never[ni])) for fi in waiting if any(not never[ni] for _, ni in around[fi])]
        if not done:
            break
        for fi, ni in done:
            held[fi] = held[ni]
            adopted += 1
        for fi, _ in done:
            never[fi] = False
        waiting = [fi for fi in waiting if never[fi]]
    log(f'{adopted} pieces outside every outline took a neighbor’s history')

    # In each span, a small stretch of land without a state that states and the sea enclose, like a strip along the
    # Caspian shore, goes to the state beside it. A wide one, like the American West before its settlement, stays
    enclosed = 0
    for k in range(n):
        empty = set(np.nonzero(held[:, k] < 0)[0].tolist())
        seen = set()
        for start in list(empty):
            if start in seen or not around[start]:
                continue
            group, queue = [], [start]
            seen.add(start)
            while queue:
                fi = queue.pop()
                group.append(fi)
                for _, ni in around[fi]:
                    if ni in empty and ni not in seen:
                        seen.add(ni)
                        queue.append(ni)
            if areas[group].sum() >= ENCLOSED:
                continue
            left = set(group)
            while left:
                done = []
                for fi in left:
                    best = next((ni for _, ni in around[fi] if held[ni, k] >= 0), None)
                    if best is not None:
                        done.append((fi, held[best, k]))
                if not done:
                    break
                for fi, u in done:
                    held[fi, k] = u
                    left.discard(fi)
                    enclosed += 1
    log(f'filled {enclosed} small enclosed face-spans')

    # An island, or a group of islands, that no outline covers goes, in each span, to the state of the nearest land
    # within ISLAND degrees
    land_of, masses = {}, []
    for start in range(len(faces)):
        if start in land_of:
            continue
        mass, queue = [], [start]
        land_of[start] = len(masses)
        while queue:
            fi = queue.pop()
            mass.append(fi)
            for _, ni in around[fi]:
                if ni not in land_of:
                    land_of[ni] = len(masses)
                    queue.append(ni)
        masses.append(mass)
    ftree = shapely.STRtree(faces)
    given = 0
    for mass in masses:
        if areas[mass].sum() >= ISLE or not np.any(np.all(held[mass] < 0, axis=0)):
            continue
        shore = shapely.union_all([faces[fi] for fi in mass])
        near = sorted((shore.distance(faces[ni]), ni) for ni in ftree.query(shore, predicate='dwithin', distance=ISLAND) if ni not in mass)
        for k in np.nonzero(np.all(held[mass] < 0, axis=0))[0]:
            u = next((held[ni, k] for _, ni in near if held[ni, k] >= 0), -1)
            if u >= 0:
                held[mass, k] = u
                given += 1
    log(f'{given} island-spans went to the nearest state')
    left = int(np.sum(np.all(held < 0, axis=1)))
    log(f'{left} pieces stay without a state in every year')

    def runs(h):
        out, k = [], 0
        while k < n:
            j = k
            while j < n and h[j] == h[k]:
                j += 1
            out.append((k, j, int(h[k])))
            k = j
        return out

    def same(u, v):
        """One country, perhaps under another name or form of government"""
        if u < 0 or v < 0:
            return False
        a, b = units[u], units[v]
        if u == v or a[0] == b[0] and a[1] == b[1]:
            return True
        # Iraq and Iraqi Republic, Japan and Empire of Japan
        x, y = sorted([core(a[1] or a[0]), core(b[1] or b[0])], key=len)
        return len(x) >= 4 and y.startswith(x)

    # Short gaps without a state close up: a few years between two spans of the same country, or a year or two
    # between any two
    gaps = 0
    for fi in range(len(faces)):
        h = held[fi]
        r = runs(h)
        for i, (k, j, u) in enumerate(r):
            if u >= 0 or i == 0 or i == len(r) - 1:
                continue
            years = spans[j][0] - spans[k][0]
            if same(r[i - 1][2], r[i + 1][2]) and years <= GAP or years <= BRIEF:
                h[k:j] = r[i - 1][2]
                gaps += 1
    log(f'closed {gaps} short gaps')

    # A brief hold by a country that existed before it and goes on after it, after which the land returns to the
    # country that held it before, is an occupation, as Japan's by the United States from 1945. The land keeps the
    # state that follows, striped in the occupier's color, as in Europe. A state born in the hold, like the United
    # States in 1776 or the Confederacy in 1861, is no occupier
    present = [{units[u][0] for u in np.unique(held[:, k]) if u >= 0} for k in range(n)]
    occupations = 0
    for fi in range(len(faces)):
        h = held[fi]
        for k, j, b in runs(h)[1:-1]:
            p, after = int(h[k - 1]), int(h[j])
            if b < 0 or p < 0 or after < 0 or spans[j][0] - spans[k][0] > OCCUPATION:
                continue
            own = units[b][0]
            if own in (units[p][0], units[after][0]) or own not in present[k - 1] or own not in present[j] or not same(p, after):
                continue
            h[k:j] = unit_id([units[after][0], units[after][1], own, f'Occupied by {called(units[b], spans[k][0])}'])
            occupations += 1
    log(f'{occupations} brief holds became occupations')

    # Within its states and territories the land belongs to the United States, as the treaties made it, and the
    # state or territory is its province. The land the Confederacy held during the war has stripes. In the states
    # that seceded, land that Cliopatria gives to no state, such as western Texas, went with its state. Cliopatria
    # draws the Confederacy in 1865 too, but it had surrendered by the end of that year
    territories, territory_index = [], {}
    terr = np.full((len(faces), n), -1, np.int32)
    us = unit_id(['us', 0, 0, 0])
    rebel = next((unit[0] for unit in units if unit[1] == CONFEDERACY), None)
    assert rebel, 'Cliopatria has no Confederate States'
    held_by_rebels = unit_id(['us', 0, rebel, 'Held by the ' + CONFEDERACY])
    for fi, k in zip(*np.nonzero(state_of >= 0)):
        u, name = held[fi, k], states[state_of[fi, k]]['name']
        war = REBELLION[0] <= spans[k][0] <= REBELLION[1]
        if war and (u >= 0 and units[u][1] == CONFEDERACY or u < 0 and name in SECEDED):
            held[fi, k] = held_by_rebels
        elif u < 0 or units[u][0] != 'us':
            held[fi, k] = us
        if name not in territory_index:
            territory_index[name] = len(territories)
            territories.append(name)
        terr[fi, k] = territory_index[name]
    log(f'{len(territories)} American states and territories')
    # Thin gaps between the outlines of two states, where Cliopatria has no state or the Confederacy, take the state or
    # territory beside them when the whole gap is small and American land surrounds most of it. A gap can be several
    # pieces side by side, each touching only one state. Land that Cliopatria gives to Mexico or Britain stays
    rebels = {u for u, unit in enumerate(units) if unit[1] == CONFEDERACY}
    candidates = [fi for fi in range(len(faces)) if areas[fi] < STATE_GAP and np.any(state_of[fi] < 0)
                  and any(np.any(state_of[ni] >= 0) for _, ni in around[fi])]
    closed = 0
    for k in range(n):
        gaps = {fi for fi in candidates if terr[fi, k] < 0
                and (held[fi, k] < 0 or units[held[fi, k]][0] == 'us' or held[fi, k] in rebels)}
        seen = set()
        for start in sorted(gaps):
            if start in seen:
                continue
            group, stack = [], [start]
            seen.add(start)
            while stack:
                fi = stack.pop()
                group.append(fi)
                for _, ni in around[fi]:
                    if ni in gaps and ni not in seen:
                        seen.add(ni)
                        stack.append(ni)
            inside = set(group)
            american = sum(d for fi in group for d, ni in around[fi] if ni not in inside and terr[ni, k] >= 0)
            other = sum(d for fi in group for d, ni in around[fi] if ni not in inside and terr[ni, k] < 0)
            if sum(areas[fi] for fi in group) >= STATE_GAP or not american or american < .6 * (american + other):
                continue
            while inside:
                ready = [(fi, next(ni for _, ni in around[fi] if terr[ni, k] >= 0)) for fi in sorted(inside)
                         if any(terr[ni, k] >= 0 for _, ni in around[fi])]
                if not ready:
                    break
                for fi, ni in ready:
                    held[fi, k], terr[fi, k] = held[ni, k], terr[ni, k]
                    inside.discard(fi)
                closed += len(ready)
    log(f'{closed} face-spans in gaps between states joined the state beside them')

    # Cliopatria names some colonies after the region where most of them lay. Elsewhere they take the empire's name,
    # so that Iraq in the 1920s isn't called British Africa, nor Réunion French Indochina
    renamed = 0
    middle = [shapely.point_on_surface(f) for f in faces]
    for fi in range(len(faces)):
        for k in range(n):
            u = held[fi, k]
            if u < 0 or units[u][2] or units[u][1] not in LUMPED:
                continue
            area, empire = LUMPED[units[u][1]]
            if not area.contains(middle[fi]):
                held[fi, k] = unit_id([units[u][0], empire, 0, 0])
                renamed += 1
    log(f'{renamed} face-spans took the name of their empire instead of a region’s')

    # Small pieces whose history differs from a neighbor's for only a few years are where Cliopatria drew a border
    # a little differently from one year to another. They join that neighbor
    length = np.array([b - a + 1 for a, b in spans])
    similar = 0
    for fi in np.argsort(areas):
        if areas[fi] >= SMALL:
            break
        best = None
        for shared, ni in around[fi]:
            differ = int(length[(held[fi] != held[ni]) | (terr[fi] != terr[ni])].sum())
            if 0 < differ <= JITTER and (best is None or (differ, -shared) < best[0]):
                best = ((differ, -shared), ni)
        if best:
            held[fi], terr[fi] = held[best[1]], terr[best[1]]
            similar += 1
    log(f'{similar} small pieces took the history of a neighbor that differs by {JITTER} years or less')

    # Tiny pieces join the neighbor they share the most border with
    joined = 0
    for fi in np.argsort(areas):
        if areas[fi] >= SLIVER:
            break
        best = next(((s, ni) for s, ni in around[fi] if areas[ni] >= SLIVER), None)
        if best:
            held[fi], terr[fi] = held[best[1]], terr[best[1]]
            joined += 1
    log(f'{joined} slivers joined a neighbor')

    groups = defaultdict(list)
    for fi in range(len(faces)):
        h = []
        for k, j, _ in runs(held[fi] * 4096 + terr[fi] + 1):
            h += [spans[k][0] - FIRST, int(held[fi, k]), int(terr[fi, k])]
        groups[tuple(h)].append(faces[fi])
    log(f'{len(groups)} distinct histories')
    regions = []
    for h, parts in groups.items():
        # The pieces already meet exactly on the grid. Rounding each region again on its own could part neighbors
        g = shapely.union_all(parts)
        regions.append(([shapely.orient_polygons(p, exterior_cw=False) for p in polygons(g)], list(h)))
    total = sum(p.area for ps, _ in regions for p in ps)
    log(f'{len(regions)} regions, {total:.0f} square degrees')
    assert abs(total - world.area) < .005 * world.area, 'land went missing'
    # Units that no piece uses any more drop out
    used = sorted({h[k] for _, h in regions for k in range(1, len(h), 3) if h[k] >= 0})
    renumber = {u: i for i, u in enumerate(used)}
    regions = [(parts, [renumber.get(v, -1) if k % 3 == 1 else v for k, v in enumerate(h)]) for parts, h in regions]
    write(regions, [units[u] for u in used], territories, covered)


def write(regions, units, territories, covered):
    """Shared lines, as in map.json: each arc once, and each region as rings of arcs"""
    beyond = shapely.buffer(covered.boundary, 3 * GRID)
    shapely.prepare(beyond)
    rings = []  # (region, points as integer tuples, closed without repeating the first)
    for ri, (parts, _) in enumerate(regions):
        for ring in [r for g in parts for r in (g.exterior, *g.interiors)]:
            pts = [tuple(p) for p in np.round(np.asarray(ring.coords) * UNIT).astype(np.int64).tolist()]
            if pts[0] == pts[-1]:
                pts = pts[:-1]
            # Rounding can repeat a point, or fold a ring back on itself in a spike of no width
            changed = True
            while changed and len(pts) >= 3:
                changed = False
                for i in range(len(pts)):
                    n = len(pts)
                    if pts[i] == pts[(i + 1) % n]:
                        del pts[i]
                        changed = True
                        break
                    if pts[i - 1] == pts[(i + 1) % n]:
                        for k in sorted({i, (i + 1) % n}, reverse=True):
                            del pts[k]
                        changed = True
                        break
            if len(pts) >= 3:
                rings.append((ri, pts))

    # What lies beyond each step of a ring if no other ring runs along it: the date line or the pole, the edge
    # of map.json, or else the sea. A line changes kind at a junction, so that each arc is of one kind.
    def kinds(pts):
        a = np.asarray(pts, float) / UNIT
        b = np.roll(a, -1, axis=0)
        mid = (a + b) / 2
        out = np.where(shapely.contains_xy(beyond, mid[:, 0], mid[:, 1]), BEYOND, -1)
        edge = ((np.abs(a[:, 0]) == 180) & (a[:, 0] == b[:, 0])) | ((a[:, 1] == -90) & (b[:, 1] == -90))
        return np.where(edge, EDGE, out)

    # A point is a junction where the rings through it don't run alongside each other
    seen, junction = {}, set()
    for _, pts in rings:
        n = len(pts)
        kind = kinds(pts)
        for i, p in enumerate(pts):
            pair = frozenset((pts[i - 1], pts[(i + 1) % n]))
            if p in seen and seen[p] != pair or kind[i] != kind[i - 1]:
                junction.add(p)
            seen.setdefault(p, pair)
    arcs, index, region_rings = [], {}, defaultdict(list)
    for ri, pts in rings:
        cut = [i for i, p in enumerate(pts) if p in junction]
        if cut:
            pts = pts[cut[0]:] + pts[:cut[0]]
            cut = [i - cut[0] for i in cut]
        else:
            # A ring with no junction starts at its least point, so that both rings along it find the same arc
            first = pts.index(min(pts))
            pts = pts[first:] + pts[:first]
        refs = []
        bounds = (cut or [0]) + [len(pts)]
        for a, b in zip(bounds, bounds[1:]):
            arc = pts[a:b + 1] if b < len(pts) else pts[a:] + pts[:1]
            key, back = tuple(arc), tuple(arc[::-1])
            if key in index:
                refs.append(index[key])
            elif back in index:
                refs.append(~index[back])
            else:
                index[key] = len(arcs)
                arcs.append(arc)
                refs.append(index[key])
        region_rings[ri].append(refs)
    # A region whose rings all folded away in the rounding drops out
    kept = [ri for ri in range(len(regions)) if region_rings[ri]]
    region_rings = {new: region_rings[ri] for new, ri in enumerate(kept)}
    histories = [regions[ri][1] for ri in kept]
    if len(kept) < len(regions):
        log(f'{len(regions) - len(kept)} regions too small to keep after rounding')
    sides = [[-1, -1] for _ in arcs]
    for ri, ring_list in region_rings.items():
        for refs in ring_list:
            for ref in refs:
                if ref >= 0:
                    sides[ref][0] = ri
                else:
                    sides[~ref][1] = ri
    # Arcs with land on one side: the date line, the pole, the edge of map.json, or the coast
    counts = defaultdict(int)
    for ai, arc in enumerate(arcs):
        if -1 not in sides[ai]:
            continue
        kind = kinds(arc)[:-1]  # the last step would close the arc
        majority = max(set(kind.tolist()), key=kind.tolist().count)
        if majority == -1:
            continue
        counts[majority] += 1
        sides[ai][sides[ai].index(-1)] = majority
    log(f'arcs: {len(arcs)}, on the date line or pole: {counts[EDGE]}, along map.json: {counts[BEYOND]}')
    # The states that meet map.json, for checking that each continues one of its own or borders it
    meeting = defaultdict(float)
    for ai, arc in enumerate(arcs):
        if BEYOND not in sides[ai]:
            continue
        a = np.asarray(arc, float) / UNIT
        km = float(np.sum(np.hypot(np.diff(a[:, 0]) * np.cos(np.radians(a[:-1, 1])), np.diff(a[:, 1])))) * 111.32
        h = histories[max(sides[ai])]
        for k in range(0, len(h), 3):
            end = h[k + 3] - 1 + FIRST if k + 3 < len(h) else LAST
            name = 'none' if h[k + 1] < 0 else units[h[k + 1]][1] or units[h[k + 1]][0]
            meeting[(name, h[k] + FIRST, end)] += km
    for (name, a, b), km in sorted(meeting.items(), key=lambda x: (x[0][1], -x[1])):
        if km > 20:
            log(f'  along map.json {a}-{b}: {name} {km:.0f} km')

    def encode(arc):
        out = list(arc[0])
        for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
            out += [x1 - x0, y1 - y0]
        return out

    data = {
        'about': f'Built by scripts/build-borders-world.py from Cliopatria {RELEASE} and the globe’s land; see docs/borders.md. '
                 f'Longitude and latitude in 1/{UNIT} degree: the first point, then the step to each next one.',
        'credit': 'Cliopatria, Seshat Global History Databank (J. S. Bennett et al., “Cliopatria – A geospatial database of '
                  'world-wide political entities from 3400BCE to 2024CE”, Scientific Data 12, 247, 2025), release '
                  f'{RELEASE}, https://github.com/Seshat-Global-History-Databank/cliopatria, CC BY 4.0. Simplified, '
                  'cut to the land beyond the border map’s own area, and held at its 2024 borders to 2026. The states and '
                  'territories of the United States from OpenHistoricalMap (CC0), most of them from the Newberry Library’s '
                  'Atlas of Historical County Boundaries.',
        'unit': UNIT, 'years': [FIRST, LAST],
        'units': units, 'territories': territories,
        'regions': [{'r': region_rings[ri], 'h': h} for ri, h in enumerate(histories)],
        'arcs': [encode(a) for a in arcs],
        'sides': [s for pair in sides for s in pair],
    }
    OUT.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n')
    log(f'wrote {OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1e6:.2f} MB, {len(data["regions"])} regions, '
        f'{sum(len(a) for a in arcs)} points, {len(units)} units')


if __name__ == '__main__':
    main()
