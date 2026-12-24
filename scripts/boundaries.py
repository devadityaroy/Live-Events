"""Generate map geometry and a dated country density fallback. Optional inputs for local builds."""
import csv
import datetime
import io
import json
import sys
from pathlib import Path
from urllib.request import urlopen

def load(index, url):
    if len(sys.argv) > index:
        return Path(sys.argv[index]).read_bytes()
    return urlopen(url, timeout=60).read()

world = json.loads(load(1, "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson"))
density = load(2, "https://ourworldindata.org/grapher/population-density.csv").decode("utf-8-sig")
latest = {}
for _, code, year, value in list(csv.reader(io.StringIO(density)))[1:]:
    if len(code)==3 and 2000 <= int(year) <= datetime.date.today().year and value:
        latest[code] = [round(float(value), 2), int(year)]

shapes = {}
for feature in world['features']:
    g, p = feature['geometry'], feature['properties']
    code = p['ISO_A3_EH'] if p['ISO_A3_EH'] != '-99' else p['ADM0_A3']
    for poly in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]):
        shapes.setdefault(code, []).append([[[round(x, 2),round(y, 2)] for x,y in ring] for ring in poly])

for name, data in [('boundaries',shapes), ('density',latest)]:
    Path(('src/' if name=='density' else 'public/')+name+'.json').write_text(json.dumps(data,separators=(',',':')))
