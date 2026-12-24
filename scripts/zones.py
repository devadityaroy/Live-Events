"""Extract the published NWS forecast-zone reference points from a zone archive."""
import io
import json
import sys
import urllib.request
from pathlib import Path
from zipfile import ZipFile

source = "https://www.weather.gov/source/gis/Shapefiles/WSOM/z_16ap26.zip"
content = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urllib.request.urlopen(source).read()
with ZipFile(io.BytesIO(content)) as archive:
    table = archive.read(next(n for n in archive.namelist() if n.lower().endswith(".dbf")))
header = int.from_bytes(table[8:10], "little")
length = int.from_bytes(table[10:12], "little")
fields = [(table[i:i+11].rstrip(b"\0").decode(), table[i+16]) for i in range(32, header-1, 32)]
zones = {}
for i in range(header, len(table)-length+1, length):
    row, offset = {}, i+1
    for name, width in fields:
        row[name] = table[offset:offset+width].decode("latin1").strip()
        offset += width
    zones[row["STATE"]+"Z"+row["ZONE"]] = [float(row["LON"]), float(row["LAT"])]
Path("server/zones.json").write_text(json.dumps(zones, separators=(",",":")))
