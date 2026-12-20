"""Bake four square satellite images centred on the Kenya stations, one per
plate of the descent (9 km, 3 km, 1 km, 200 m). Source: Esri World Imagery
tiles. Run once; the site then needs no tile server.
Usage: python3 -I tools/bake_imagery.py <site dir>"""
import csv, io, math, sys, urllib.request
from PIL import Image
site = sys.argv[1]
rows = [r for r in csv.DictReader(open(f"{site}/../data/metadata.csv")) if r['site_id'] == 'ken-mky']
lat = sum(float(r['latitude']) for r in rows) / 3
lon = sum(float(r['longitude']) for r in rows) / 3
URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
def px(lat, lon, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
cache = {}
def tile(z, x, y):
    if (z, x, y) not in cache:
        req = urllib.request.Request(URL.format(z=z, x=x, y=y), headers={"User-Agent": "rootsense-site-build"})
        cache[(z, x, y)] = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read())).convert("RGB")
    return cache[(z, x, y)]
OUT = 1024
for i, (extent, z) in enumerate([(9000, 15), (3000, 16), (1000, 18), (200, 18)]):
    mpp = 156543.03392 * math.cos(math.radians(lat)) / 2 ** z
    half = extent / mpp / 2
    cx, cy = px(lat, lon, z)
    x0, y0, x1, y1 = cx - half, cy - half, cx + half, cy + half
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    mosaic = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            mosaic.paste(tile(z, tx, ty), ((tx - tx0) * 256, (ty - ty0) * 256))
    crop = mosaic.crop((round(x0 - tx0 * 256), round(y0 - ty0 * 256), round(x1 - tx0 * 256), round(y1 - ty0 * 256)))
    crop.resize((OUT, OUT), Image.LANCZOS).save(f"{site}/img/plate-{i}.jpg", quality=82, optimize=True)
    print(i, extent, "m", "z", z, round(mpp, 2), "m/px", crop.size)
k = 111320
for r in rows:
    dx = (float(r['longitude']) - lon) * k * math.cos(math.radians(lat))
    dy = -(float(r['latitude']) - lat) * k
    print(r['station_id'], round(dx), "m east", round(dy), "m south")
