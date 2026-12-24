"""Build the place index, airports and country time series from public downloads."""
import csv,json,io,zipfile,urllib.request,os
from datetime import datetime,timezone
from pathlib import Path
def fetch(url,name):
    dest=Path(os.getenv('DATA_CACHE','.data'))/name
    dest.parent.mkdir(exist_ok=True)
    if not dest.exists():
        urllib.request.urlretrieve(url,dest)
    return dest

def write(name,obj):
    Path('public/'+name+'.json').write_text(json.dumps(obj,separators=(',',':'),ensure_ascii=False))

countries=json.load(open(fetch('https://raw.githubusercontent.com/mledoze/countries/master/countries.json','countries.json')))
names={c['cca2']:c['name']['common'] for c in countries}
series={c['cca3']:dict(title=c['name']['common'],lat=c['latlng'][0],lon=c['latlng'][1],code=c['cca3'],history={}) for c in countries if len(c['latlng'])==2}
def num(s):
    return round(float(s),2) if s else None
for r in csv.DictReader(open(fetch('https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv','power.csv'))):
    if r['iso_code'] in series and int(r['year'])>=2000:
        series[r['iso_code']]['history'][r['year']]=[num(r[k]) for k in ['renewables_share_elec','electricity_generation','population']]
air=[]
for r in csv.DictReader(open(fetch('https://ourairports.com/data/airports.csv','air.csv'))):
    if r['type']=='large_airport' and r['scheduled_service']=='yes':
        air.append(dict(id=r['ident'],title=r['name'],lat=float(r['latitude_deg']),lon=float(r['longitude_deg']),layer='airports',location=', '.join(filter(None,[r['municipality'],names.get(r['iso_country'])])),info='Airport · '+(r['iata_code'] or r['ident']),source='OurAirports',url='https://ourairports.com/airports/'+r['ident']+'/'))
write('reference',dict(date=datetime.now(timezone.utc).date().isoformat(),countries=list(series.values()),airports=air))
cities=[]
with zipfile.ZipFile(fetch('https://download.geonames.org/export/dump/cities15000.zip','cities15000.zip')) as z:
    for line in io.TextIOWrapper(z.open('cities15000.txt')):
        f=line.split('\t')
        cities.append([f[1],names.get(f[8],f[8]),round(float(f[4]),4),round(float(f[5]),4),int(f[14]),f[0],f[2] if f[1]!=f[2] else ''])
cities.sort(key=lambda c:-c[4])
write('cities',cities)
