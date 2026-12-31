# /// script
# dependencies = ["shapely>=2"]
# ///
"""Build the border map's changes for 2003 to 2026 as a change file for edit-borders.py.

    uv run scripts/build-borders-since-2000.py FOLDER --download
    uv run scripts/edit-borders.py FOLDER/changes.json

Use a working folder outside Git. --download fetches the inputs into it, about 200 MB:

    viina/   VIINA's daily control of Ukrainian places (Zhukov and Ayers, Georgetown University, ODbL)
    ohm/     OpenHistoricalMap boundary relations, through its Overpass service
    ne/      Natural Earth's disputed areas, from the natural-earth-vector repository

Without --download the script uses what the folder holds. VIINA changes daily, so a new download can move
the lines. research/dossiers/topics/changing-borders-1700-2000.md describes the sources and the choices.

The change file is meant for the map of 2000 as it was before these changes. To redo only the front lines of
some years on the current map, give them with --only, such as --only 2026.
"""
import csv
import io
import json
import math
import sys
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

import shapely
from shapely.geometry import LineString, Polygon, mapping, shape
from shapely.ops import linemerge, polygonize

FRONT_YEARS = [2022, 2023, 2024, 2025, 2026]
GROW = .03  # degrees, about 3 km: how far occupied land may reach toward the map's own borders and coasts
SIMPLIFY = .004  # degrees, about 400 m
RELATIONS = {
    'serbia-and-montenegro': 2692987, 'montenegro': 2692714, 'serbia-2006': 2692989, 'serbia-2008': 2692860,
    'kosovo': 2692863, 'georgia': 2694893, 'republic-of-crimea': 2855399, 'sevastopol': 2960494,
    'donetsk-oblast': 2958257, 'luhansk-oblast': 2696479, 'zaporizhzhia-oblast': 2958253, 'kherson-oblast': 2960359,
    'contact-line': 2696572,
}
VIINA = 'https://media.githubusercontent.com/media/zhukovyuri/VIINA/main/Data/'
# Settlements on the edge of the Ukrainian-held land in Kursk Oblast at the end of 2024, from OpenStreetMap,
# in order round it: Nikolayevo-Darino, Leonidovo, Kruglenkoye, Pogrebki, Maryevka, Kositsa, Russkoye Porechnoye,
# Martynovka, Agronom, Makhnovka and Guyevo. The last two points lie in Ukraine, past the border
KURSK = [(34.9997, 51.2432), (35.1401, 51.3182), (35.1818, 51.3356), (35.2266, 51.3779), (35.238, 51.3762),
         (35.3151, 51.3106), (35.3356, 51.3168), (35.3638, 51.2475), (35.3606, 51.1961), (35.2993, 51.1752),
         (35.2652, 51.0937), (35.25, 50.98), (34.9, 51.12)]
# The Debaltseve salient that Ukraine held at the end of 2014: Luhanske, Vuhlehirsk, Bulavyne, Nikishyne, Ridkodub,
# Chornukhyne (an approximate position) and Sanzharivka
DEBALTSEVE = [(38.2554, 48.4305), (38.2609, 48.312), (38.358, 48.3026), (38.523, 48.2441), (38.5236, 48.2687),
              (38.535, 48.326), (38.4249, 48.4361)]
AGENT = {'User-Agent': 'isaakstory-borders/1.0'}


def fetch(url, path, data=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(url, data=data, headers=AGENT)
    with urllib.request.urlopen(request, timeout=600) as response:
        path.write_bytes(response.read())
    print('Downloaded', path.name)


def download(folder):
    for year in FRONT_YEARS:
        fetch(f'{VIINA}control_latest_{year}.zip', folder / f'viina/control_{year}.zip')
    fetch('https://raw.githubusercontent.com/zhukovyuri/VIINA/main/Data/gn_UA_tess.geojson', folder / 'viina/gn_UA_tess.geojson')
    fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_disputed_areas.geojson',
          folder / 'ne/disputed.geojson')
    for rid in RELATIONS.values():
        query = urllib.parse.urlencode({'data': f'[out:json][timeout:180];rel({rid});out geom;'}).encode()
        fetch('https://overpass-api.openhistoricalmap.org/api/interpreter', folder / f'ohm/rel-{rid}.json', query)


def km(lon, lat):
    """The map's equal-area projection, in kilometers (website/borders/js/geo.js)"""
    e2 = 0.00669437999014
    e = math.sqrt(e2)
    q = lambda s: (1 - e2) * (s / (1 - e2 * s * s) - math.log((1 - e * s) / (1 + e * s)) / (2 * e))
    rq, lat0 = 6378.137 * math.sqrt(q(1) / 2), math.radians(52)
    b1, b, l = math.asin(q(math.sin(lat0)) / q(1)), math.asin(q(math.sin(math.radians(lat))) / q(1)), math.radians(lon - 20)
    d = 6378.137 * math.cos(lat0) / math.sqrt(1 - e2 * math.sin(lat0) ** 2) / (rq * math.cos(b1))
    r = rq * math.sqrt(2 / (1 + math.sin(b1) * math.sin(b) + math.cos(b1) * math.cos(b) * math.cos(l)))
    return r * d * math.cos(b) * math.sin(l), r / d * (math.cos(b1) * math.sin(b) - math.sin(b1) * math.cos(b) * math.cos(l))


def area(g):
    return shapely.transform(g, lambda c: [km(*p) for p in c], interleaved=True).area if not g.is_empty else 0


def relation(folder, name):
    """An OpenHistoricalMap boundary relation as a shape. The contact line stays a line"""
    e = json.loads((folder / f'ohm/rel-{RELATIONS[name]}.json').read_text())['elements'][0]
    ways = {'outer': [], 'inner': []}
    for m in e['members']:
        if m['type'] == 'way' and 'geometry' in m:
            ways['inner' if m['role'] == 'inner' else 'outer'].append(LineString([(p['lon'], p['lat']) for p in m['geometry']]))
    if name == 'contact-line':
        return shapely.union_all(ways['outer'])
    outer = shapely.union_all(list(polygonize(linemerge(ways['outer']))))
    inner = shapely.union_all(list(polygonize(linemerge(ways['inner'])))) if ways['inner'] else Polygon()
    return outer.difference(inner).buffer(0)


def natural_earth(folder, name):
    for f in json.loads((folder / 'ne/disputed.geojson').read_text())['features']:
        if f['properties'].get('BRK_NAME') == name:
            return shape(f['geometry']).buffer(0)
    raise KeyError(name)


def fronts(folder):
    """Russian-held and Ukrainian-held land on the last day of each year: the cells round VIINA's places, joined"""
    cells = {int(float(f['properties']['geonameid'])): shape(f['geometry']).buffer(0)
             for f in json.loads((folder / 'viina/gn_UA_tess.geojson').read_text())['features']}
    out = {}
    for year in FRONT_YEARS:
        days = {}
        with zipfile.ZipFile(folder / f'viina/control_{year}.zip') as z, z.open(z.namelist()[0]) as raw:
            for row in csv.DictReader(io.TextIOWrapper(raw, encoding='utf-8')):
                if row['date'] >= f'{year}1220':  # VIINA writes some ids as 7e+05
                    days.setdefault(row['date'], {})[int(float(row['geonameid']))] = row['status']
        day = max(days)
        status = days[day]
        russian = shapely.union_all([cells[i] for i, s in status.items() if s == 'RU' and i in cells])
        held = shapely.union_all([cells[i] for i, s in status.items() if s in ('UA', 'CONTESTED') and i in cells])
        contested = shapely.union_all([cells[i] for i, s in status.items() if s == 'CONTESTED' and i in cells])
        print(f'{year}: {day}, Russian-held {area(russian):,.0f} km², contested {area(contested):,.0f} km²')
        out[year] = russian, held
    return out


def areas(g):
    """A shape as edit-borders.py's list of shapes with rings"""
    g = g.simplify(SIMPLIFY, preserve_topology=True)
    parts = [p for p in getattr(g, 'geoms', [g]) if p.area > 1e-5]
    return [[[[round(c, 5) for c in xy] for xy in ring.coords] for ring in [p.exterior, *p.interiors]] for p in parts]


def change(g, start, end, where, ruler, territory=None):
    c = {'areas': areas(g), 'from': start, 'to': end, 'where': where, 'ruler': ruler}
    if territory:
        c['territory'] = territory
    return c


def ukraine(how):
    return {'own': 'ua', 'title': 'Ukraine', 'by': 'ru', 'how': how}


def build(folder, only=None):
    rel = lambda name: relation(folder, name)
    ne = lambda name: natural_earth(folder, name)
    out = []
    if not only:
        # Yugoslavia becomes Serbia and Montenegro in 2003, then two states in 2006. Kosovo declares independence in 2008
        union = rel('serbia-and-montenegro')
        out.append(change(union.buffer(.1), 2003, 2026, 'yu', {'own': 'yu', 'title': 'Serbia and Montenegro'}))
        out.append(change(rel('montenegro').buffer(GROW).difference(rel('serbia-2006')), 2006, 2026, 'yu', {'own': 'me', 'title': 'Montenegro'}))
        out.append(change(union.buffer(.1), 2006, 2026, 'yu', {'own': 'yu', 'title': 'Serbia'}))
        out.append(change(rel('kosovo').buffer(GROW).difference(rel('serbia-2008')), 2008, 2026, 'yu',
                          {'own': 'xk', 'title': 'Kosovo', 'how': 'Declared independence from Serbia in 2008. Serbia does not recognize it'}))
        # Abkhazia and South Ossetia, held by Russia since the war of 2008
        both = shapely.union_all([ne('Abkhazia'), ne('South Ossetia')])
        rest_of_georgia = rel('georgia').difference(both)
        for name in ['Abkhazia', 'South Ossetia']:
            out.append(change(ne(name).buffer(GROW).difference(rest_of_georgia), 2008, 2026, 'ge',
                              {'own': 'ge', 'title': 'Georgia', 'by': 'ru',
                               'how': 'Russian occupation since the war of 2008. Russia recognizes it as independent'}, name))
        # The Donbas, 2014-21. OpenHistoricalMap's contact line of 2015-22 cuts the two oblasts, and Natural Earth's
        # outlines say which side is which. On 31 December 2014 Ukraine still held the Debaltseve salient
        sides = shapely.union_all([ne("Donetsk People's Republic"), ne("Luhansk People's Republic")])
        oblasts = shapely.union_all([rel('donetsk-oblast'), rel('luhansk-oblast')])
        faces = list(polygonize(shapely.union_all([oblasts.boundary, rel('contact-line')])))
        donbas = shapely.union_all([f for f in faces if f.intersection(sides).area > .5 * f.area])
        donbas = donbas.buffer(GROW).difference(oblasts.difference(donbas))
        salient = shapely.MultiPoint(DEBALTSEVE).convex_hull.buffer(.02)
        how = 'Held by Russia and the forces it backs, as the Donetsk and Luhansk “people’s republics”'
        out.append(change(donbas.difference(salient), 2014, 2014, 'ua', ukraine(how + ' (front line approximate)')))
        out.append(change(donbas, 2015, 2021, 'ua', ukraine(how)))
    # From 2022: VIINA's Russian-held land, reaching the map's border and coast wherever no Ukrainian place lies
    claim = shapely.union_all([rel(f'{o}-oblast') for o in ('donetsk', 'luhansk', 'zaporizhzhia', 'kherson')])
    for year, (russian, held) in fronts(folder).items():
        if only and year not in only:
            continue
        grown = russian.buffer(GROW).difference(held)
        out.append(change(grown, year, year, 'ua', ukraine('Russian occupation')))
        out.append(change(grown.intersection(claim), year, year, 'ua', ukraine('Russian occupation. Russia claims to have annexed it in 2022')))
    # Crimea, annexed by Russia in 2014. Natural Earth's outline makes up for a broken Sevastopol relation
    crimea = shapely.union_all([rel('republic-of-crimea'), rel('sevastopol'), ne('Crimea')])
    out.append(change(crimea, 2014, 2026, 'ua', ukraine('Annexed by Russia in 2014. Ukraine and most other countries do not recognize this'), 'Crimea'))
    if not only or 2024 in only:
        kursk = Polygon(KURSK).buffer(.012)
        out.append(change(kursk, 2024, 2024, 'ru', {'own': 'ru', 'by': 'ua', 'how': 'Ukrainian occupation (front line approximate)'}))
    return out


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    folder = Path(args[0])
    only = [int(y) for y in args[args.index('--only') + 1:]] if '--only' in args else None
    if '--download' in args:
        download(folder)
    changes = build(folder, only)
    (folder / 'changes.json').write_text(json.dumps(changes, ensure_ascii=False))
    print(f'{len(changes)} changes in', folder / 'changes.json')
