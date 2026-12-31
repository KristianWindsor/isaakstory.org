#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# ///
"""Draw the globe's drives of 1949, 1951 and 1964 along the roads of their years.

uv run scripts/build-drives.py

Each drive follows the fastest route that Google Maps gave on December 30, 2026, except where that road did not exist
in the year of the drive. There the waypoints force the older road. The research notes in
research/dossiers/topics/migration-routes.md#after-dakota give the dates and sources. The public OSRM server routes
between the waypoints on OpenStreetMap. The script rewrites the line and stations of `cedarfalls-santabarbara` and
`stanford-santabarbara`, the line, stations and changes of vehicle of `santabarbara-stjohns` and the return
`stjohns-amherst`, and the start of `amherst-bayarea`. It leaves their words alone.
"""
import json
import math
import time
from pathlib import Path
from urllib.request import Request, urlopen

ROUTES = Path(__file__).resolve().parents[1] / 'website/globe/data/routes.geojson'

# Waypoints are name, longitude, latitude, listed from west to east except in the drives of 1949 and 1951.
# Foothill Boulevard, US-66, through San Bernardino. I-15 from Foothill Boulevard up to Devore came later.
FOOTHILL = [('Pasadena', -118.1503, 34.1458), ('Claremont', -117.7192, 34.1067), ('Rialto', -117.3704, 34.1066),
            ('San Bernardino', -117.3046, 34.1076)]
# US-66 left the line of I-15 between Victorville and Barstow. By 1964 I-15 had replaced most or all of it.
OLD_66 = [('Oro Grande', -117.3359, 34.5978), ('Helendale', -117.3265, 34.7320), ('Hodge', -117.1803, 34.8303)]
WEST = [
    ('Barstow', -117.0173, 34.8958), ('Las Vegas', -115.1398, 36.1699),
    # I-15 through the Virgin River Gorge opened in 1973. US-91 crossed the Beaver Dam Mountains.
    ('Beaver Dam Mountains', -113.9188, 36.9922), ('Shivwits', -113.756, 37.178), ('St. George', -113.5684, 37.0965),
    # The old SR-13 crossed the Pavant Range to Sevier.
    ('Cove Fort', -112.5865, 38.6000), ('Sevier', -112.27, 38.59), ('Salina', -111.8599, 38.9578),
    # I-70 across the San Rafael Swell opened in 1970. SR-10 ran up Salina Canyon and north to Price.
    ('Emery', -111.2502, 38.9216), ('Castle Dale', -111.0185, 39.2122), ('Price', -110.8107, 39.5994),
    ('Green River', -110.1599, 38.9950), ('Grand Junction', -108.5506, 39.0639), ('Glenwood Springs', -107.3248, 39.5505),
    # The Eisenhower Tunnel opened in 1973. US-6 crossed Loveland Pass.
    ('Vail Pass', -106.2167, 39.5312), ('Loveland Pass', -105.8786, 39.6633), ('Denver', -104.9903, 39.7392),
]
EAST_1964 = [
    ('Fort Morgan', -103.8000, 40.2503), ('Big Springs', -102.0763, 41.0625), ('North Platte', -100.7654, 41.1239),
    ('Grand Island', -98.3420, 40.9264), ('Lincoln', -96.7026, 40.8136), ('Omaha', -95.9345, 41.2565),
    ('Des Moines', -93.6250, 41.5868), ('Davenport', -90.5776, 41.5236), ('Joliet', -88.0815, 41.5105),
    ('Gary', -87.3464, 41.5934), ('Benton Harbor', -86.4542, 42.1167), ('Kalamazoo', -85.5872, 42.2917),
    ('Marshall', -84.9633, 42.2723), ('Lansing', -84.5555, 42.7325), ('Flint', -83.6875, 43.0125),
    ('Port Huron', -82.4376, 42.9997), ('Sarnia', -82.3980, 42.9877), ('London', -81.2453, 42.9849),
    # Highway 407 opened from 1997, so the way goes through Toronto on the 401.
    ('Toronto', -79.4098, 43.7447), ('Kingston', -76.4860, 44.2312), ('Cornwall', -74.7402, 45.0522),
    # Autoroute 30 around Montreal was finished in 2012, so the way goes through the city.
    ('Montreal', -73.5260, 45.4870), ('Drummondville', -72.4844, 45.8803), ('Lévis', -71.1772, 46.8033),
    ('Rivière-du-Loup', -69.5382, 47.8121), ('Edmundston', -68.3253, 47.3737), ('Grand Falls, N.B.', -67.7394, 47.0476),
    ('Woodstock', -67.58, 46.15), ('Fredericton', -66.6431, 45.9636), ('Moncton', -64.7782, 46.0878),
    ('Amherst', -64.2334, 45.8193), ('Truro', -63.2865, 45.3657), ('New Glasgow', -62.6484, 45.5869),
    ('Antigonish', -61.9905, 45.6214), ('Canso Causeway', -61.3996, 45.6457), ('Baddeck', -60.7536, 46.0997),
    ('North Sydney', -60.2471, 46.2114),
]
DRIVE_1964 = [('Santa Barbara', -119.7347, 34.4427)] + FOOTHILL + WEST + EAST_1964
# Out of Sydney Harbour and across the Cabot Strait
FERRY = [[-60.12, 46.33], [-59.62, 46.95], [-59.18, 47.52]]
ISLAND = [
    ('Port aux Basques', -59.134, 47.574), ('Corner Brook', -57.9474, 48.9532), ('Deer Lake', -57.432, 49.183),
    ('Grand Falls', -55.6526, 48.9442), ('Gander', -54.6188, 48.9592), ('Clarenville', -53.9646, 48.168),
    ('Whitbourne', -53.5269, 47.4162), ('St. John’s', -52.751, 47.5589),
]

DRIVE_1949 = [
    ('Cedar Falls', -92.4456, 42.5366),
    # Iowa 57 follows the old US-20 to Parkersburg. Iowa 14 has run south from there since 1932.
    ('Parkersburg', -92.7869, 42.5775), ('Grundy Center', -92.7685, 42.3617), ('Iowa 14', -92.9048, 42.2700),
    ('Marshalltown', -92.9080, 42.0494),
    # The diagonal road to Des Moines, then US-6 across Iowa
    ('Des Moines', -93.6205, 41.6268), ('Adel', -94.0175, 41.6144), ('Redfield', -94.1938, 41.5897),
    ('Dexter', -94.2280, 41.5181), ('Stuart', -94.3186, 41.5033), ('Casey', -94.5197, 41.5050),
    ('Adair', -94.6433, 41.5003), ('Anita', -94.7647, 41.4453), ('Atlantic', -95.0136, 41.4036),
    ('Oakland', -95.3967, 41.3094), ('Council Bluffs', -95.8608, 41.2619), ('Omaha', -95.9345, 41.2565),
    # US-6 to Lincoln, beside I-80. I-80 replaced US-34 to Grand Island and US-30 along the Platte.
    ('Lincoln', -96.7026, 40.8136), ('Seward', -97.0989, 40.9069), ('York', -97.5928, 40.8681),
    ('Aurora', -98.0040, 40.8672), ('Grand Island', -98.3420, 40.9264), ('Wood River', -98.6002, 40.8204),
    ('Shelton', -98.7312, 40.7813), ('Gibbon', -98.8455, 40.7498), ('Kearney', -99.0830, 40.7004),
    ('Elm Creek', -99.3732, 40.7174), ('Overton', -99.5376, 40.7386), ('Lexington', -99.7416, 40.7766),
    ('Cozad', -99.9874, 40.8580), ('Gothenburg', -100.1626, 40.9268), ('Brady', -100.3683, 41.0225),
    ('Maxwell', -100.5243, 41.0789), ('North Platte', -100.7598, 41.1461), ('Hershey', -100.9982, 41.1627),
    ('Sutherland', -101.1262, 41.1570), ('Paxton', -101.3563, 41.1241), ('Ogallala', -101.7202, 41.1246),
    ('Brule', -101.8881, 41.0922), ('Big Springs', -102.0765, 41.0911),
    # US-138 to Sterling, then US-6, which took the road from Wiggins to Denver when it became transcontinental in 1936.
    # The points between the towns keep the line north of the South Platte, off I-76. Where OSRM cannot follow US-138,
    # it takes the county roads beside it.
    ('Julesburg', -102.2625, 40.9864), ('US-138 a', -102.3203, 40.9743), ('Ovid', -102.3891, 40.9608),
    ('Sedgwick', -102.5254, 40.9333), ('US-138 b', -102.6135, 40.9101),
    ('US-138 c', -102.7156, 40.8813), ('Crook', -102.8016, 40.8578), ('US-138 d', -102.8937, 40.8264),
    ('US-138 e', -102.9730, 40.7963), ('Iliff', -103.0633, 40.7576), ('US-138 f', -103.1496, 40.6991),
    ('Sterling', -103.2067, 40.6262), ('Merino', -103.3527, 40.4836), ('US-6 a', -103.3819, 40.4288),
    ('US-6 b', -103.4271, 40.3775), ('US-6 c', -103.5040, 40.3419), ('US-6 d', -103.5578, 40.2975),
    ('Brush', -103.6238, 40.2589), ('Fort Morgan', -103.8000, 40.2503), ('Brighton', -104.8205, 39.9853),
] + WEST[::-1] + OLD_66[::-1] + FOOTHILL[::-1] + [('Ventura', -119.2930, 34.2770), ('Santa Barbara', -119.7347, 34.4427)]

DRIVE_1951 = [
    ('Stanford', -122.1747, 37.4243),
    # El Camino Real, The Alameda and Monterey Road carried US-101. I-280 and Highway 85 came later.
    ('Palo Alto', -122.1446, 37.4265), ('Mountain View', -122.0838, 37.3854), ('Sunnyvale', -122.0364, 37.3687),
    ('Santa Clara', -121.9440, 37.3519), ('The Alameda', -121.9134, 37.3326), ('San Jose', -121.8906, 37.3366),
    ('Monterey Road', -121.8409, 37.2834), ('Coyote', -121.7414, 37.2183), ('Morgan Hill', -121.6541, 37.1306),
    ('San Martin', -121.6100, 37.0850), ('Gilroy', -121.5682, 37.0058), ('Salinas', -121.6555, 36.6777),
    ('King City', -121.1261, 36.2128), ('Paso Robles', -120.6910, 35.6266), ('San Luis Obispo', -120.6596, 35.2828),
    ('Santa Maria', -120.4357, 34.9530), ('Los Olivos', -120.1149, 34.6678),
    # The Old San Marcos Pass Road, now Stagecoach Road, through Cold Spring Canyon below the bridge of 1964
    ('Stagecoach Road', -119.8590, 34.5396), ('Cold Spring Tavern', -119.8403, 34.5213), ('San Marcos Pass', -119.8270, 34.5130),
    ('Santa Barbara', -119.7347, 34.4427),
]

# Waypoints whose names become stations on the line
SHOWN = {
    'cedarfalls-santabarbara': {
        'Cedar Falls', 'Marshalltown', 'Des Moines', 'Atlantic', 'Omaha', 'Lincoln', 'York', 'Grand Island', 'Kearney',
        'North Platte', 'Ogallala', 'Julesburg', 'Sterling', 'Fort Morgan', 'Denver', 'Loveland Pass', 'Glenwood Springs',
        'Grand Junction', 'Green River', 'Price', 'Salina', 'St. George', 'Las Vegas', 'Barstow', 'Helendale',
        'San Bernardino', 'Pasadena', 'Ventura'},
    'stanford-santabarbara': {
        'Stanford', 'Palo Alto', 'Mountain View', 'Santa Clara', 'San Jose', 'Morgan Hill', 'Gilroy', 'Salinas',
        'King City', 'Paso Robles', 'San Luis Obispo', 'Santa Maria', 'Los Olivos', 'San Marcos Pass'},
    'santabarbara-stjohns': {
        'Santa Barbara', 'Pasadena', 'San Bernardino', 'Barstow', 'Las Vegas', 'St. George', 'Salina', 'Price',
        'Green River', 'Grand Junction', 'Glenwood Springs', 'Loveland Pass', 'Denver', 'North Platte', 'Lincoln',
        'Omaha', 'Des Moines', 'Davenport', 'Joliet', 'Kalamazoo', 'Lansing', 'Flint', 'Port Huron', 'Sarnia', 'London',
        'Toronto', 'Kingston', 'Cornwall', 'Montreal', 'Drummondville', 'Lévis', 'Rivière-du-Loup', 'Edmundston',
        'Fredericton', 'Moncton', 'Amherst', 'Truro', 'New Glasgow', 'Antigonish', 'Canso Causeway', 'Baddeck',
        'North Sydney', 'Port aux Basques', 'Corner Brook', 'Deer Lake', 'Grand Falls', 'Gander', 'Clarenville',
        'Whitbourne'},
}


def route(points):
    """The road between waypoints, from the public OSRM server, in requests of a few legs"""
    line = []
    for i in range(0, len(points) - 1, 8):
        chunk = points[i:i + 9]
        coords = ';'.join(f'{x},{y}' for _, x, y in chunk)
        url = f'https://router.project-osrm.org/route/v1/driving/{coords}?overview=full&geometries=geojson'
        with urlopen(Request(url, headers={'User-Agent': 'isaakstory-globe-builder/1.0'}), timeout=120) as r:
            data = json.load(r)
        assert data['code'] == 'Ok', data.get('message')
        part = data['routes'][0]['geometry']['coordinates']
        line += part if not line else part[1:]
        time.sleep(1.5)
    return line


def km(p, q):
    return math.hypot((p[0] - q[0]) * math.cos(math.radians(q[1])), p[1] - q[1]) * 111.2


def simplify(points, tolerance):
    """Douglas-Peucker, with the tolerance in kilometers"""
    keep, stack = {0, len(points) - 1}, [(0, len(points) - 1)]
    lat = sum(p[1] for p in points) / len(points)
    kx = 111.2 * math.cos(math.radians(lat))
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = [(points[k][0] * kx, points[k][1] * 111.2) for k in (a, b)]
        dx, dy = bx - ax, by - ay
        far, worst = 0, None
        for i in range(a + 1, b):
            px, py = points[i][0] * kx, points[i][1] * 111.2
            t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / ((dx * dx + dy * dy) or 1e-12)))
            d = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if d > far:
                far, worst = d, i
        if worst is not None and far > tolerance:
            keep.add(worst)
            stack += [(a, worst), (worst, b)]
    return [points[i] for i in sorted(keep)]


def despur(raw, cut, reach=15):
    """Cut out each detour to a waypoint off the road, where the line runs out to it and back the same way.
    Returns the line and the waypoints' new indices."""
    raw, cut = list(raw), list(cut)
    for w in range(len(cut) - 2, 0, -1):
        c = cut[w]
        back, d = [c], 0
        while back[-1] > cut[w - 1] and d < reach:
            d += km(raw[back[-1] - 1], raw[back[-1]])
            back.append(back[-1] - 1)
        ahead, d = [c], 0
        while ahead[-1] < cut[w + 1] and d < reach:
            d += km(raw[ahead[-1]], raw[ahead[-1] + 1])
            ahead.append(ahead[-1] + 1)
        cell = .00025
        wide = cell / math.cos(math.radians(raw[c][1]))
        grid = {}
        for j in ahead[1:]:
            grid.setdefault((round(raw[j][0] / wide), round(raw[j][1] / cell)), []).append(j)
        best = None
        for i in back[1:]:
            gx, gy = round(raw[i][0] / wide), round(raw[i][1] / cell)
            near = [j for dx in (-1, 0, 1) for dy in (-1, 0, 1) for j in grid.get((gx + dx, gy + dy), [])
                    if km(raw[i], raw[j]) < .025]
            if near and (best is None or max(near) - i > best[1] - best[0]):
                best = (i, max(near))
        if best and max(km(raw[best[0]], raw[k]) for k in range(*best)) > .15:
            i, j = best
            del raw[i + 1:j + 1]
            cut[w] = i
            for k in range(w + 1, len(cut)):
                cut[k] -= j - i
    return raw, cut


def thin(raw, waypoints, tolerance):
    """Simplify between waypoints, so that each keeps its own vertex. Returns the line, their indices and the
    length of the road in kilometers."""
    cut, at = [], 0
    for _, x, y in waypoints:
        at = min(range(at, len(raw)), key=lambda k: km(raw[k], (x, y)))
        cut.append(at)
    raw, cut = despur(raw, cut)
    out, index = [raw[cut[0]]], {waypoints[0][0]: 0}
    for (name, _, _), a, b in zip(waypoints[1:], cut, cut[1:]):
        out += simplify(raw[a:b + 1], tolerance)[1:]
        index[name] = len(out) - 1
    return out, index, length(raw[cut[0]:cut[-1] + 1])


def drive(waypoints, tolerance):
    line, index, road = thin(route(waypoints), waypoints, tolerance)
    return [[round(x, 4), round(y, 4)] for x, y in line], index, road


def stations(index, shown):
    return sorted(({'name': n, 'at': i} for n, i in index.items() if n in shown), key=lambda v: v['at'])


def warn_turns(id, line, index):
    """Report waypoints where the line turns sharply, as a waypoint off the road would make it"""
    for name, i in index.items():
        a = next((p for p in line[i - 1::-1] if km(p, line[i]) > 1.5), None) if i else None
        c = next((p for p in line[i + 1:] if km(p, line[i]) > 1.5), None)
        if a is None or c is None:
            continue
        b = line[i]
        u = ((b[0] - a[0]) * math.cos(math.radians(b[1])), b[1] - a[1])
        v = ((c[0] - b[0]) * math.cos(math.radians(b[1])), c[1] - b[1])
        if (u[0] * v[0] + u[1] * v[1]) / (math.hypot(*u) * math.hypot(*v)) < -.5:
            print(f'  {id}: the line turns sharply at {name}, {b}')


def length(line):
    return sum(km(p, q) for p, q in zip(line, line[1:]))


def feature(f):
    """One feature in the file's own layout"""
    j = lambda v: json.dumps(v, ensure_ascii=False)
    out = ['    {', '      "type": "Feature",', f'      "id": {j(f["id"])},', '      "properties": {']
    for k, v in f['properties'].items():
        if k in ('measured', 'via', 'sources') and v:
            out += [f'        {j(k)}: ['] + [f'          {j(x)},' for x in v]
            out[-1] = out[-1].rstrip(',')
            out.append('        ],')
        else:
            out.append(f'        {j(k)}: {j(v)},')
    out[-1] = out[-1].rstrip(',')
    coords = ', '.join(j(c) for c in f['geometry']['coordinates'])
    return '\n'.join(out + ['      },', f'      "geometry": {{"type": "LineString", "coordinates": [{coords}]}}', '    }'])


def main():
    text = ROUTES.read_text()
    features = {f['id']: f for f in json.loads(text)['features']}

    for id, waypoints, tolerance in (('cedarfalls-santabarbara', DRIVE_1949, 1.0), ('stanford-santabarbara', DRIVE_1951, .5)):
        line, index, road = drive(waypoints, tolerance)
        features[id]['properties']['via'] = stations(index, SHOWN[id])
        features[id]['geometry']['coordinates'] = line
        warn_turns(id, line, index)
        print(f'{id}: {len(line)} points, {road:.0f} km or {road / 1.609344:.0f} miles of road')

    mainland, main_at, road = drive(DRIVE_1964, 1.0)
    island, island_at, _ = drive(ISLAND, .5)
    line = mainland + FERRY + island
    offset = len(mainland) + len(FERRY)
    index = {**main_at, **{name: offset + i for name, i in island_at.items()}}
    via = stations(index, SHOWN['santabarbara-stjohns'])
    out = features['santabarbara-stjohns']
    out['properties'].update(via=via, transfers=[{'at': index['North Sydney'], 'mode': 'carferry'},
                                                 {'at': index['Port aux Basques'], 'mode': 'van'}])
    out['geometry']['coordinates'] = line
    warn_turns('santabarbara-stjohns', line, index)
    print(f'santabarbara-stjohns: {len(line)} points, {road:.0f} km or {road / 1.609344:.0f} miles of road to North Sydney')

    amherst = index['Amherst']
    back = line[amherst:][::-1]
    last = len(back) - 1
    back_via = sorted(({'name': v['name'], 'at': last - (v['at'] - amherst)} for v in via if v['at'] >= amherst),
                      key=lambda v: v['at'])
    where = {v['name']: v['at'] for v in back_via}
    ret = features['stjohns-amherst']
    ret['properties'].update(via=back_via, transfers=[{'at': where['Port aux Basques'], 'mode': 'carferry'},
                                                      {'at': where['North Sydney'], 'mode': 'van'}])
    ret['geometry']['coordinates'] = back
    features['amherst-bayarea']['geometry']['coordinates'][0] = back[-1]

    # Replace each feature's own block, so the rest of the file keeps its layout
    for id in ('cedarfalls-santabarbara', 'stanford-santabarbara', 'santabarbara-stjohns', 'stjohns-amherst',
               'amherst-bayarea'):
        start = text.index(f'      "id": "{id}",') - len('    {\n      "type": "Feature",\n')
        end = text.index('\n    }', start) + len('\n    }')
        text = text[:start] + feature(features[id]) + text[end:]
    json.loads(text)
    ROUTES.write_text(text)


if __name__ == '__main__':
    main()
