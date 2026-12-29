# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "pillow>=11", "pyshp>=2.3", "shapely>=2"]
# ///
"""Build the land and the background of the /dakota/ map from downloaded public records.

Usage: uv run scripts/build-dakota.py FOLDER

docs/dakota.md lists the downloads that FOLDER holds. This writes land.json, county.json,
addresses.json and relief.webp in website/dakota/data/. It never touches the households,
settlement.json and homes.json, which are edited by hand.
"""
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapefile
from PIL import Image
from shapely import contains_xy
from shapely.geometry import Point, box, shape
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree

SOURCE = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "website/dakota/data"
TOWNSHIPS, RANGES = range(97, 101), range(56, 62)
QUARTERS = ("NE", "NW", "SE", "SW")
KINDS = {
    "Homestead EntryOriginal": "homestead",
    "Sale-Cash Entry": "cash",
    "Timber Culture": "timber",
    "ScripWarrant Act of 1847": "warrant",
    "ScripWarrant Act of 1850": "warrant",
    "ScripWarrant Act of 1855": "warrant",
    "Scrip or Nature of Scrip": "scrip",
    "State Grant-Agri College": "scrip",
    "Indian Allotment - General": "allotment",
    "Indian Trust Patent": "allotment",
}

units = {}
for file in sorted((SOURCE / "units").glob("*.json")):
    for f in json.loads(file.read_text()):
        p = f["properties"]
        # SD050990N0590W0SN330: township 99 north, range 59 west, section 33
        t, r, s = int(p["FRSTDIVID"][4:7]), int(p["FRSTDIVID"][9:12]), int(p["FRSTDIVID"][-3:-1])
        units.setdefault((t, r, s), {})[p["SECDIVNO"].strip()] = shape(f["geometry"]).buffer(0)


def half(keys, section, side):
    """The units of a group that lie in its north, south, east or west half."""
    box = unary_union([section[k] for k in keys]).bounds
    x, y = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    def inside(k):
        c = section[k].representative_point()
        return {"N": c.y > y, "S": c.y < y, "E": c.x > x, "W": c.x < x}[side]
    return [k for k in keys if inside(k)]


def quarter(keys, section, name):
    return half(half(keys, section, name[0]) or keys, section, name[1])


def parse(text, section):
    """Survey units named by a description such as E½SW, SENW, W½E½ or a lot number."""
    text = text.split(",")[0].strip()
    if text in section:
        return [text]
    lot = re.fullmatch(r"(\d+)(?:NE|NW|SE|SW)", text)
    if lot:  # 2NE is lot 2, in the northeast quarter
        return [lot[1]] if lot[1] in section else None
    parts = re.findall(r"[NSEW]½|NE|NW|SE|SW", text)
    if "".join(parts) != text:
        return None
    keys = list(section)
    for part in reversed(parts):
        found = half(keys, section, part[0]) if part[1] == "½" else quarter(keys, section, part)
        if not found:
            return keys if len(keys) == 1 else None
        keys = found
    return keys


def describe(places):
    groups = {}
    for t, r, s, text in places:
        groups.setdefault((t, r, s), []).append(text)
    out = []
    for (t, r, s), texts in sorted(groups.items()):
        lots = sorted((x for x in texts if x.isdigit()), key=int)
        land = [re.sub(r"(NE|NW|SE|SW)(?=NE|NW|SE|SW|$)", r"\1¼", x) for x in texts if not x.isdigit()]
        if lots:
            land.append(("lot " if len(lots) == 1 else "lots ") + ", ".join(lots))
        out.append(f"T{t}N R{r}W §{s} {', '.join(land)}")
    return " · ".join(out)


def tidy(name):
    small = {"MC": "Mc", "O'": "O'"}
    words = []
    for w in name.split():
        w = w.capitalize() if len(w) > 1 else w
        w = re.sub(r"^(Mc|O')(\w)", lambda m: m[1] + m[2].upper(), w)
        words.append(w)
    return " ".join(words)


records = {}
for file in sorted((SOURCE / "blm").glob("*.json")):
    for d in json.loads(file.read_text())["paginatedResults"]["documents"]:
        records.setdefault(d["documentID"], d)

grants, skipped = {}, []
for id, d in sorted(records.items()):
    text = {k: v[0] for k, v in d["textElements"].items() if v}
    kind, date = KINDS.get(text.get("Authority")), text.get("SignatureDate", "")[:10]
    if not kind or text.get("CancelledDocument") == "Yes" or date > "1911":
        continue
    if date < "1860":
        date = ""  # the index has blank and impossible dates
    places = []
    for place in d["locations"]:
        p = dict(x.split(":", 1) for x in place.split("|") if ":" in x)
        if p.get("me") == "05" and {"tw", "ra", "se", "su"} <= p.keys():
            places.append((int(p["tw"][:3]), int(p["ra"][:3]), int(p["se"]), p["su"].split(",")[0].strip()))
    found = set()
    for t, r, s, su in places:
        section = units.get((t, r, s))
        if t not in TOWNSHIPS or r not in RANGES:
            continue
        keys = parse(su, section) if section else None
        if keys is None:
            skipped.append((id, text.get("Patentee"), t, r, s, su))
            continue
        found |= {(t, r, s, k) for k in keys}
    if not found:
        continue
    names = [tidy(n) for n in d["textElements"].get("Patentee", [])]
    key = (kind, frozenset(found))
    old = grants.get(key)
    # The bureau indexes many timber culture patents twice, under two numbering systems.
    if old and (old["number"] == text.get("DocumentNumber") or set(old["names"]) & set(names)):
        old["records"].append(id)
        if not old["date"] or (date and date < old["date"]):
            old["date"] = date
        continue
    if old:
        key = (*key, id)
    grants[key] = {"names": names, "kind": kind, "date": date, "number": text.get("DocumentNumber", ""),
                   "acres": float(text.get("TotalAcres") or 0), "land": describe(sorted(set(places))),
                   "units": found, "records": [id]}


def pack(points):
    """Whole numbers in 1/100,000 of a degree: the first point, then the steps between points."""
    p = [(round(x * 1e5), round(y * 1e5)) for x, y in points]
    p = [a for i, a in enumerate(p) if i == 0 or a != p[i - 1]]
    return [n for q in [p[0], *[(b[0] - a[0], b[1] - a[1]) for a, b in zip(p, p[1:])]] for n in q]


def rings(g, least=1e-7):
    return [pack(ring.coords[:-1]) for p in getattr(g, "geoms", [g]) if p.area > least for ring in [p.exterior, *p.interiors]]


def tidied(g):
    return g.buffer(4e-5, join_style=2).buffer(-4e-5, join_style=2).simplify(3e-5)


def whole(sections):
    """The outline of adjoining sections, across the river that the surveyors left out."""
    g = unary_union(sections).buffer(.006, join_style=2).buffer(-.006, join_style=2).simplify(2e-4)
    return max(getattr(g, "geoms", [g]), key=lambda p: p.area)


def label_box(g):
    """The box inside a tract with the most room for a name: its middle, half width and half height."""
    x0, y0, x1, y1 = g.bounds
    step = 0.0005
    nx, ny = max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step))
    xs, ys = x0 + (np.arange(nx) + .5) * (x1 - x0) / nx, y0 + (np.arange(ny) + .5) * (y1 - y0) / ny
    grid = contains_xy(g, *np.meshgrid(xs, ys))
    high, best = np.zeros(nx, int), (0, None)
    for j in range(ny):
        high = np.where(grid[j], high + 1, 0)
        for i in range(nx):
            h = high[i]
            for k in range(i, nx):
                h = min(h, high[k])
                if not h:
                    break
                w, t = (k - i + 1) * (x1 - x0) / nx * .73, h * (y1 - y0) / ny
                room = min(w, 3.2 * t) * min(t, 1.1 * w)
                if room > best[0]:
                    best = room, (i, k + 1, j + 1 - h, j + 1)
    i, k, a, b = best[1]
    left, right = x0 + i * (x1 - x0) / nx, x0 + k * (x1 - x0) / nx
    low, top = y0 + a * (y1 - y0) / ny, y0 + b * (y1 - y0) / ny
    return [round(v * 1e5) for v in ((left + right) / 2, (low + top) / 2, (right - left) / 2, (top - low) / 2)]


# The Isaaks' two tracts keep the outlines in the homestead research
ROOT = OUT.parent.parent.parent
dossier = (ROOT / "research/dossiers/topics/isaak-homesteads-milltown-township.md").read_text()
drawn = {(f["properties"]["name"], str(f["properties"]["Certificate"])): shape(f["geometry"])
         for f in json.loads(re.search(r"```geojson\n(.*?)```", dossier, re.S)[1])["features"] if f["geometry"]["type"] == "Polygon"}


order = sorted(grants.values(), key=lambda g: (g["date"] or "9999", g["land"], g["records"][0]))
used, rows, grounds = set(), [], {}
for g in order:
    # A short id that stays the same when the file is rebuilt: the first section and unit, plus the year.
    t, r, s, k = min(g["units"])
    id = base = f"{t}-{r}-{s}-{k}-{g['date'][:4] or 'undated'}".lower()
    n = 2
    while id in used:
        id, n = f"{base}-{n}", n + 1
    used.add(id)
    ground = drawn.pop((g["names"][0], g["number"]), None) or tidied(unary_union([units[u[:3]][u[3]] for u in g["units"]]))
    grounds[id] = ground
    rows.append({"id": id, "names": g["names"], "kind": g["kind"], "date": g["date"], "number": g["number"],
                 "acres": round(g["acres"], 2), "land": g["land"], "records": g["records"],
                 "label": label_box(max(getattr(ground, "geoms", [ground]), key=lambda p: p.area)), "shape": rings(ground)})
assert not drawn, f"The homestead research draws land that has no patent here: {list(drawn)}"

def lines(rows):
    return "[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n"

(OUT / "land.json").write_text(lines(rows))


# The survey, the water, today's roads and towns
def read(name):
    return json.loads((SOURCE / f"{name}.json").read_text())


sections = {k: unary_union(list(v.values())) for k, v in units.items()}
townships = defaultdict(list)
for (t, r, s), g in sections.items():
    townships[t, r].append(g)
county = whole(list(sections.values()))
reach = box(*county.bounds).buffer(.03, join_style=2)
modern = defaultdict(set)
for f in read("townships"):
    p = f["properties"]
    modern[int(p["TOWNSHIP"][:3]), int(p["RANGE"][:2])].add(p["TOWNSH_NAM"].title())


def long_parts(shapes):
    g = unary_union([s.intersection(reach) for s in shapes])
    g = linemerge(g) if g.geom_type == "MultiLineString" else g
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "LineString" and p.length > .002]


def lines_of(shapes, slack):
    return [pack(p.simplify(slack).coords) for p in long_parts(shapes)]


streams, roads = defaultdict(list), defaultdict(list)
for f in read("named"):
    streams[f["properties"]["gnis_name"]].append(shape(f["geometry"]))
for s in shapefile.Reader(SOURCE / "tiger/roads/tl_2025_46067_roads").iterShapeRecords():
    if s.record["FULLNAME"] and s.record["MTFCC"] in ("S1200", "S1400", "S1500"):
        roads[s.record["FULLNAME"]].append(shape(s.shape.__geo_interface__))
in_town = [shape(f["geometry"]).buffer(0) for f in read("cities")]
points = read("addresses")

# Only the highways and the numbered roads that run through the county
drawn_roads = [{"name": n, "main": "Hwy" in n, "lines": x} for n, g in sorted(roads.items())
               if ("Hwy" in n or re.fullmatch(r"[24]\d\d(st|nd|rd|th) (St|Ave)", n)) and (x := lines_of(g, 4e-5))]


def crossings(a, b):
    """Where two roads meet. Stretches they share, and the ends of those, are left out."""
    met = a.intersection(b)
    parts = getattr(met, "geoms", [met])
    shared = unary_union([p for p in parts if p.geom_type != "Point"]).buffer(1e-4)
    return [p for p in parts if p.geom_type == "Point" and not shared.contains(p)]


# Each crossroads: its place and the two roads, as numbers in the list
paths = [unary_union(long_parts(roads[r["name"]])) for r in drawn_roads]
corners = [[round(p.x * 1e5), round(p.y * 1e5), i, j] for i, a in enumerate(paths) for j, b in enumerate(paths[:i])
           if a.intersects(b) for p in crossings(a, b) if county.contains(p)]
towns = []
for g in in_town:
    inside = [p["attributes"]["INC_MUNIC"] for p in points if box(*g.bounds).contains(shape({"type": "Point", "coordinates": (p["geometry"]["x"], p["geometry"]["y"])}))]
    name = max({n for n in inside if n != "Unincorporated"}, key=inside.count)
    c = g.representative_point()
    towns.append({"name": name, "at": pack([(c.x, c.y)]), "shape": rings(tidied(g))})
base = {
    "county": rings(county)[:1],
    "townships": [{"t": t, "r": r, "now": " and ".join(sorted(modern[t, r])), "shape": rings(whole(g))[:1]} for (t, r), g in sorted(townships.items())],
    "sections": [[t, r, s, *rings(tidied(g))[0]] for (t, r, s), g in sorted(sections.items())],
    "rivers": rings(tidied(unary_union([shape(f["geometry"]).buffer(0) for f in read("area")]).intersection(reach)), 1e-8),
    "streams": [{"name": n, "lines": x} for n, g in sorted(streams.items()) if (x := lines_of(g, 5e-5))],
    "roads": drawn_roads,
    "corners": corners,
    "towns": sorted(towns, key=lambda t: t["name"]),
    "relief": [round(v, 6) for v in reach.bounds],
}
(OUT / "county.json").write_text("{\n" + ",\n".join(f'"{k}":' + ("[\n" + ",\n".join(json.dumps(x, separators=(",", ":")) for x in v) + "\n]") for k, v in base.items()) + "\n}\n")

# Farm addresses. In town there are too many to show, and the people behind them have no place on this map.
streets, near = [], []
for p in points:
    a, g = p["attributes"], p["geometry"]
    if a["INC_MUNIC"] != "Unincorporated" or not a["Z"] or not a["ST"] or not county.contains(shape({"type": "Point", "coordinates": (g["x"], g["y"])})):
        continue
    street = " ".join(f"{a['D'] or ''} {a['ST'] or ''}".split()).title()
    street = re.sub(r"(\d)(St|Nd|Rd|Th)\b", lambda m: m[1] + m[2].lower(), street)
    label = f"{street}, {(a['COMMUNITY'] or '').strip().title()}".rstrip(", ")
    if label not in streets:
        streets.append(label)
    near.append([round(g["x"] * 1e5), round(g["y"] * 1e5), a["Z"], streets.index(label)])
near = sorted(set(map(tuple, near)))


def plain(address):
    """An address without its town, spelled the way the parcels have it."""
    s = re.sub(r"[^A-Z0-9 ]", "", address.upper().split(",")[0])
    return " ".join(s.replace("HIGHWAY", "HWY").replace("COUNTY RD", "CO RD").split())


# The points stand where a driveway meets the road, often across from the farm or beside a neighbor.
# The county's parcels say which land an address belongs to. Without a parcel, the point has to do.
# A mile is about 0.0145 degrees of latitude.
sites = defaultdict(list)
for f in read("sites"):
    sites[plain(f["properties"]["SITE_ADDRESS"])].append(shape(f["geometry"]).buffer(0))
ids, index = list(grounds), STRtree(list(grounds.values()))
farm, on = [], defaultdict(list)
for n, (x, y, number, street) in enumerate(near):
    spot = Point(x / 1e5, y / 1e5)
    parcels = [g for g in sites[plain(f"{number} {streets[street]}")] if g.distance(spot) < .0072]
    best = 0, ""
    for i in index.query(unary_union([spot, *parcels])):
        ground = grounds[ids[i]]
        shares = [p.intersection(ground).area for p in parcels]
        if any(a > p.area / 2 or a > ground.area / 5 for a, p in zip(shares, parcels)) if parcels else ground.contains(spot):
            on[ids[i]].append(n)
            best = max(best, (sum(shares) or 1e-9, ids[i]))
    farm.append(best[1])
near = [[*p, g] if g else [*p] for p, g in zip(near, farm)]
(OUT / "addresses.json").write_text(json.dumps({"streets": streets, "points": near, "land": dict(sorted(on.items()))}, separators=(",", ":")).replace("],[", "],\n[").replace('],"', '],\n"') + "\n")

# Shaded ground: light from the northwest over the terrain tiles, stretched because the prairie is so level
ZOOM = 12
tile = lambda lon, lat: ((lon + 180) / 360 * 2**ZOOM * 256, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**ZOOM * 256)
west, south, east, north = reach.bounds
(x0, y0), (x1, y1) = tile(west, north), tile(east, south)
c0, r0, c1, r1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
mosaic = np.zeros(((r1 - r0 + 1) * 256, (c1 - c0 + 1) * 256))
for c in range(c0, c1 + 1):
    for r in range(r0, r1 + 1):
        a = np.asarray(Image.open(SOURCE / f"terrain/{ZOOM}-{c}-{r}.png").convert("RGB"), float)
        mosaic[(r - r0) * 256:(r - r0 + 1) * 256, (c - c0) * 256:(c - c0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
# One tile has a small patch of impossible heights. Bridge it from both sides.
for row in mosaic:
    good = np.convolve((row < 330) | (row > 700), np.ones(13), "same") == 0
    if not good.all():
        row[~good] = np.interp(np.flatnonzero(~good), np.flatnonzero(good), row[good])
kernel = np.array([1, 4, 6, 4, 1]) / 16
for axis in (0, 1):
    mosaic = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 2, "edge"), kernel, "valid"), axis, mosaic)
pixel = 40075016.7 * math.cos(math.radians((south + north) / 2)) / 2**ZOOM / 256
dy, dx = np.gradient(mosaic * 9 / pixel)
light = np.zeros_like(mosaic)
for azimuth, share in ((315, .6), (270, .2), (0, .2)):
    a, h = math.radians(azimuth), math.radians(42)
    light += share * np.clip((math.sin(h) + math.cos(h) * (-dx * math.sin(a) + dy * math.cos(a))) / np.sqrt(1 + dx**2 + dy**2), 0, 1)
left, top = round(x0) - c0 * 256, round(y0) - r0 * 256
light = light[top:top + round(y1 - y0), left:left + round(x1 - x0)] / math.sin(math.radians(42))
Image.fromarray(np.clip(light * 238, 0, 255).astype("uint8")).save(OUT / "relief.webp", quality=62, method=6)

print(len(records), "records,", len(rows), "grants,", len(skipped), "descriptions not placed")
for s in skipped:
    print("  not placed:", *s)
