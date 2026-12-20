"""Build site/js/data.js from data/stations_hourly.csv and data/metadata.csv.
Daily means per station (a day needs 12+ hours with data, else null).
View-only figures for the site: no raw rows are shipped."""
import csv, json, math, re, sys
from collections import defaultdict
from datetime import date, timedelta
root = sys.argv[1]
hourly = defaultdict(lambda: [0.0, 0, 0.0, 0])   # (st, day) -> vwc sum, n, temp sum, n
readings = 0; hours = 0
with open(f"{root}/data/stations_hourly.csv") as f:
    for r in csv.DictReader(f):
        k = (f"{r['site_id']}|{r['station_id']}", r['hour_utc'][:10])
        if r['vwc']:
            a = hourly[k]; a[0] += float(r['vwc']); a[1] += 1; hours += 1
            readings += int(r['n_readings'] or 0)
        if r['soil_temperature']:
            a = hourly[k]; a[2] += float(r['soil_temperature']); a[3] += 1
days = sorted({d for _, d in hourly})
d0 = date.fromisoformat(days[0]); d1 = date.fromisoformat(days[-1])
n = (d1 - d0).days + 1
meta = list(csv.DictReader(open(f"{root}/data/metadata.csv")))
stations = {}
for m in meta:
    key = f"{m['site_id']}|{m['station_id']}"
    v, t = [], []
    for i in range(n):
        a = hourly.get((key, (d0 + timedelta(i)).isoformat()))
        v.append(round(a[0] / a[1], 3) if a and a[1] >= 12 else None)
        t.append(round(a[2] / a[3], 1) if a and a[3] >= 12 else None)
    stations[key] = {"vwc": v, "temp": t}
def dist(a, b):
    la = math.radians((float(a['latitude']) + float(b['latitude'])) / 2)
    dy = (float(a['latitude']) - float(b['latitude'])) * 111320
    dx = (float(a['longitude']) - float(b['longitude'])) * 111320 * math.cos(la)
    return math.hypot(dx, dy)
sites = {}
for m in meta:
    s = sites.setdefault(m['site_id'], {"id": m['site_id'], "country": m['country'], "stations": []})
    s["stations"].append({"id": m['station_id'], "lat": float(m['latitude']), "lon": float(m['longitude']),
                          "cell200": [int(m['ease2_200m_row']), int(m['ease2_200m_col'])],
                          "start": m['record_start_utc'][:10]})
for sid, s in sites.items():
    ms = [m for m in meta if m['site_id'] == sid]
    s["spread_m"] = round(max(dist(a, b) for a in ms for b in ms))
    s["lat"] = round(sum(x['lat'] for x in s['stations']) / 3, 4)
    s["lon"] = round(sum(x['lon'] for x in s['stations']) / 3, 4)
    s["cells200"] = len({tuple(x['cell200']) for x in s['stations']})
w = open(f"{root}/../02-eo-sector-mapping/site/js/world.js").read()
world = json.loads(w[w.index('{'):w.rindex('}') + 1])
out = {"start": d0.isoformat(), "days": n, "sites": list(sites.values()), "series": stations,
       "readings": readings, "hours": hours,
       "map": {"w": world["w"], "h": world["h"], "bbox": world["bbox"], "africa": world["africa"]}}
js = "/* RootSense daily means, built by tools/build_data.py. View only. */\nwindow.RS=" + json.dumps(out, separators=(",", ":")) + ";\n"
open(f"{root}/site/js/data.js", "w").write(js)
vals = [x for s in stations.values() for x in s["vwc"] if x is not None]
print(n, "days", d0, d1, "readings", readings, "hours", hours, "vwc", min(vals), max(vals), "bytes", len(js))
for s in sites.values(): print(s["id"], s["spread_m"], "m", s["cells200"], "cells200", s["lat"], s["lon"])
