#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# ///
"""Draw the globe's 1964 drive from Santa Barbara to St. John's along the roads of that year.

uv run scripts/build-drive-1964.py

The waypoints follow the fastest route that Google Maps gave on December 30, 2026, except where that road
did not exist in 1964. The research notes in research/dossiers/topics/migration-routes.md#after-dakota give
the dates and sources. The public OSRM server routes between the waypoints on OpenStreetMap. The script
rewrites the line, stations and changes of vehicle of `santabarbara-stjohns`, the return `stjohns-amherst`
and the start of `amherst-bayarea`, and leaves their words alone.
"""
import json
import math
import time
from pathlib import Path
from urllib.request import Request, urlopen

ROUTES = Path(__file__).resolve().parents[1] / 'website/globe/data/routes.geojson'

# Name, longitude, latitude. A name that is also in SHOWN becomes a station on the line.
MAINLAND = [
    ('Santa Barbara', -119.7347, 34.4427), ('Barstow', -117.0173, 34.8958), ('Las Vegas', -115.1398, 36.1699),
    # I-15 through the Virgin River Gorge opened in 1973. US-91 crossed the Beaver Dam Mountains.
    ('Littlefield', -113.932, 36.888), ('Shivwits', -113.756, 37.178), ('St. George', -113.5684, 37.0965),
    # The old SR-13 crossed the Pavant Range to Sevier.
    ('Cove Fort', -112.5865, 38.6000), ('Sevier', -112.27, 38.59), ('Salina', -111.8599, 38.9578),
    # I-70 across the San Rafael Swell opened in 1970. SR-10 ran up Salina Canyon and north to Price.
    ('Emery', -111.2502, 38.9216), ('Castle Dale', -111.0185, 39.2122), ('Price', -110.8107, 39.5994),
    ('Green River', -110.1599, 38.9950), ('Grand Junction', -108.5506, 39.0639), ('Glenwood Springs', -107.3248, 39.5505),
    # The Eisenhower Tunnel opened in 1973. US-6 crossed Loveland Pass.
    ('Vail Pass', -106.2167, 39.5312), ('Loveland Pass', -105.8786, 39.6633), ('Denver', -104.9903, 39.7392),
    ('Fort Morgan', -103.8000, 40.2503), ('Big Springs', -102.0763, 41.0625), ('North Platte', -100.7654, 41.1239),
    ('Grand Island', -98.3420, 40.9264), ('Lincoln', -96.7026, 40.8136), ('Omaha', -95.9345, 41.2565),
    ('Des Moines', -93.6250, 41.5868), ('Davenport', -90.5776, 41.5236), ('Joliet', -88.0817, 41.5250),
    ('Gary', -87.3464, 41.5934), ('Benton Harbor', -86.4542, 42.1167), ('Kalamazoo', -85.5872, 42.2917),
    ('Marshall', -84.9633, 42.2723), ('Lansing', -84.5555, 42.7325), ('Flint', -83.6875, 43.0125),
    ('Port Huron', -82.4249, 42.9709), ('Sarnia', -82.4066, 42.9745), ('London', -81.2453, 42.9849),
    # Highway 407 opened from 1997, so the way goes through Toronto on the 401.
    ('Toronto', -79.4098, 43.7447), ('Kingston', -76.4860, 44.2312), ('Cornwall', -74.7303, 45.0213),
    # Autoroute 30 around Montreal was finished in 2012, so the way goes through the city.
    ('Montreal', -73.5260, 45.4870), ('Drummondville', -72.4844, 45.8803), ('Lévis', -71.1772, 46.8033),
    ('Rivière-du-Loup', -69.5345, 47.8357), ('Edmundston', -68.3253, 47.3737), ('Grand Falls, N.B.', -67.7394, 47.0476),
    ('Woodstock', -67.58, 46.15), ('Fredericton', -66.6431, 45.9636), ('Moncton', -64.7782, 46.0878),
    ('Amherst', -64.2334, 45.8193), ('Truro', -63.2865, 45.3657), ('New Glasgow', -62.6484, 45.5869),
    ('Antigonish', -61.9905, 45.6214), ('Canso Causeway', -61.3996, 45.6457), ('Baddeck', -60.7536, 46.0997),
    ('North Sydney', -60.2471, 46.2114),
]
# Out of Sydney Harbour and across the Cabot Strait
FERRY = [[-60.12, 46.33], [-59.62, 46.95], [-59.18, 47.52]]
ISLAND = [
    ('Port aux Basques', -59.134, 47.574), ('Corner Brook', -57.9474, 48.9532), ('Deer Lake', -57.432, 49.183),
    ('Grand Falls', -55.6526, 48.9442), ('Gander', -54.6188, 48.9592), ('Clarenville', -53.9646, 48.168),
    ('Whitbourne', -53.5269, 47.4162), ('St. John’s', -52.751, 47.5589),
]
SHOWN = {'Santa Barbara', 'Barstow', 'Las Vegas', 'St. George', 'Salina', 'Price', 'Green River', 'Grand Junction',
         'Glenwood Springs', 'Loveland Pass', 'Denver', 'North Platte', 'Lincoln', 'Omaha', 'Des Moines', 'Davenport',
         'Joliet', 'Kalamazoo', 'Lansing', 'Flint', 'Port Huron', 'Sarnia', 'London', 'Toronto', 'Kingston', 'Cornwall',
         'Montreal', 'Drummondville', 'Lévis', 'Rivière-du-Loup', 'Edmundston', 'Fredericton', 'Moncton', 'Amherst',
         'Truro', 'New Glasgow', 'Antigonish', 'Canso Causeway', 'Baddeck', 'North Sydney',
         'Port aux Basques', 'Corner Brook', 'Deer Lake', 'Grand Falls', 'Gander', 'Clarenville', 'Whitbourne'}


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


def thin(raw, waypoints, tolerance):
    """Simplify between waypoints, so that each keeps its own vertex. Returns the line and their indices."""
    cut, at = [], 0
    for _, x, y in waypoints:
        at = min(range(at, len(raw)), key=lambda k: km(raw[k], (x, y)))
        cut.append(at)
    out, index = [raw[cut[0]]], {waypoints[0][0]: 0}
    for (name, _, _), a, b in zip(waypoints[1:], cut, cut[1:]):
        out += simplify(raw[a:b + 1], tolerance)[1:]
        index[name] = len(out) - 1
    return out, index


def feature(f):
    """One feature in the file's own layout"""
    j = lambda v: json.dumps(v, ensure_ascii=False)
    out = ['    {', '      "type": "Feature",', f'      "id": {j(f["id"])},', '      "properties": {']
    for k, v in f['properties'].items():
        if k in ('measured', 'via', 'sources'):
            out += [f'        {j(k)}: ['] + [f'          {j(x)},' for x in v]
            out[-1] = out[-1].rstrip(',')
            out.append('        ],')
        else:
            out.append(f'        {j(k)}: {j(v)},')
    out[-1] = out[-1].rstrip(',')
    coords = ', '.join(j(c) for c in f['geometry']['coordinates'])
    return '\n'.join(out + ['      },', f'      "geometry": {{"type": "LineString", "coordinates": [{coords}]}}', '    }'])


def main():
    mainland, main_at = thin(route(MAINLAND), MAINLAND, 1.0)
    island, island_at = thin(route(ISLAND), ISLAND, .5)
    line = [[round(x, 4), round(y, 4)] for x, y in mainland + FERRY + island]
    offset = len(mainland) + len(FERRY)
    stations = {**main_at, **{name: offset + i for name, i in island_at.items()}}
    via = sorted(({'name': n, 'at': i} for n, i in stations.items() if n in SHOWN), key=lambda v: v['at'])

    text = ROUTES.read_text()
    data = json.loads(text)
    features = {f['id']: f for f in data['features']}

    out = features['santabarbara-stjohns']
    out['properties'].update(via=via, transfers=[{'at': stations['North Sydney'], 'mode': 'carferry'},
                                                 {'at': stations['Port aux Basques'], 'mode': 'van'}])
    out['geometry']['coordinates'] = line

    amherst = stations['Amherst']
    back = line[amherst:][::-1]
    last = len(back) - 1
    back_via = sorted(({'name': v['name'], 'at': last - (v['at'] - amherst)} for v in via if v['at'] >= amherst), key=lambda v: v['at'])
    where = {v['name']: v['at'] for v in back_via}
    ret = features['stjohns-amherst']
    ret['properties'].update(via=back_via, transfers=[{'at': where['Port aux Basques'], 'mode': 'carferry'},
                                                      {'at': where['North Sydney'], 'mode': 'van'}])
    ret['geometry']['coordinates'] = back
    features['amherst-bayarea']['geometry']['coordinates'][0] = back[-1]

    # Replace each feature's own block, so the rest of the file keeps its layout
    for id in ('santabarbara-stjohns', 'stjohns-amherst', 'amherst-bayarea'):
        start = text.index(f'      "id": "{id}",') - len('    {\n      "type": "Feature",\n')
        end = text.index('\n    }', start) + len('\n    }')
        text = text[:start] + feature(features[id]) + text[end:]
    json.loads(text)
    ROUTES.write_text(text)
    print(f'{len(line)} points to St. John’s, {len(back)} back to Amherst')


if __name__ == '__main__':
    main()
