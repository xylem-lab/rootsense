"""Bake one satellite view per site for the photo grid, 400 m across,
centred on the site's three stations, and print where each station falls
(as % of the image) for the markers in index.html.
Source: Esri World Imagery tiles, as in bake_imagery.py.
Usage: python3 tools/bake_sites.py <site dir>"""
import csv, io, math, sys, urllib.request
from PIL import Image
site = sys.argv[1]
URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
EXTENT, Z, OUT = 400, 18, 900
def px(lat, lon, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
def tile(z, x, y):
    req = urllib.request.Request(URL.format(z=z, x=x, y=y), headers={"User-Agent": "rootsense-site-build"})
    return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read())).convert("RGB")
meta = list(csv.DictReader(open(f"{site}/../data/metadata.csv")))
for sid, name in [("ken-mky", "ken"), ("tzn-sugeco", "tzn"), ("uga-kmj", "uga")]:
    rows = [r for r in meta if r["site_id"] == sid]
    lat = sum(float(r["latitude"]) for r in rows) / len(rows)
    lon = sum(float(r["longitude"]) for r in rows) / len(rows)
    mpp = 156543.03392 * math.cos(math.radians(lat)) / 2 ** Z
    half = EXTENT / mpp / 2
    cx, cy = px(lat, lon, Z)
    x0, y0, x1, y1 = cx - half, cy - half, cx + half, cy + half
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    mosaic = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            mosaic.paste(tile(Z, tx, ty), ((tx - tx0) * 256, (ty - ty0) * 256))
    crop = mosaic.crop((round(x0 - tx0 * 256), round(y0 - ty0 * 256), round(x1 - tx0 * 256), round(y1 - ty0 * 256)))
    crop.resize((OUT, OUT), Image.LANCZOS).save(f"{site}/img/site-{name}.jpg", quality=80, optimize=True)
    marks = []
    for r in rows:
        sx, sy = px(float(r["latitude"]), float(r["longitude"]), Z)
        marks.append((r["station_id"], round((sx - x0) / (x1 - x0) * 100, 1), round((sy - y0) / (y1 - y0) * 100, 1)))
    print(name, marks)
