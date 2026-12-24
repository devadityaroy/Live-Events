import { get, read, combine, validPoint } from './http.js'
const hour = 3600000
const base = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/'
const inpe =
  'https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/10min/'
const arc =
  'https://services9.arcgis.com/RHVPKKiFTONKtxq3/ArcGIS/rest/services/Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity/FeatureServer/0/query?where=confidence%3D%27high%27%20AND%20hours_old%3C24&outFields=latitude,longitude,acq_time,frp,satellite&orderByFields=acq_time%20DESC&returnGeometry=false&f=json'
function make(lat, lon, time, source, sat, power) {
  if (!validPoint(lat, lon) || !time || time > Date.now() + 60000) return []
  const region = source === 'INPE'
  return [
    {
      id: 'heat' + lat + ',' + lon + '@' + time,
      lat,
      lon,
      time,
      source,
      layer: 'hotspots',
      title: 'Thermal detection',
      info: [
        sat,
        power != null ? power + ' MW radiative power' : '',
        region ? '' : 'High confidence',
        'May include industrial heat',
      ]
        .filter(Boolean)
        .join(' · '),
      url: region
        ? 'https://data.inpe.br/queimadas/portal/pages/secao_downloads/dados-abertos/'
        : source.startsWith('Esri')
          ? 'https://www.arcgis.com/home/item.html?id=dece90af1a0242dcbf0ca36d30276aa3'
          : 'https://firms.modaps.eosdis.nasa.gov/map/#d:' +
            new Date(time).toISOString().slice(0, 10) +
            ';@' +
            lon +
            ',' +
            lat +
            ',10z',
    },
  ]
}
async function firms(file, source) {
  const csv = await read(base + file)
  if (!csv.startsWith('latitude,longitude,bright'))
    throw Error('Invalid heat data')
  return csv
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .flatMap((line) => {
      const [lat, lon, , , , date, t, sat, confidence, , , power] =
        line.split(',')
      if (confidence !== 'high' && !(+confidence >= 80)) return []
      return make(
        +lat,
        +lon,
        Date.parse(date + 'T' + t.slice(0, 2) + ':' + t.slice(2) + 'Z'),
        source,
        sat,
        power,
      )
    })
}
async function esri() {
  const d = await get(arc)
  return d.features.flatMap(({ attributes: a }) =>
    make(a.latitude, a.longitude, a.acq_time, 'Esri VIIRS', a.satellite, a.frp),
  )
}
async function southAmerica() {
  const names = [
    ...new Set((await read(inpe)).match(/focos_10min_\d{8}_\d{4}\.csv/g)),
  ]
    .sort()
    .slice(-3)
  if (!names.length) throw Error('No INPE files')
  return (
    await combine(
      names.map((name) => [
        name,
        async () => {
          const csv = await read(inpe + name)
          if (!csv.startsWith('lat,lon')) throw Error('Bad INPE file')
          return csv
            .trim()
            .split(/\r?\n/)
            .slice(1)
            .flatMap((line) => {
              const [lat, lon, sat, t] = line.split(',')
              return make(
                +lat,
                +lon,
                Date.parse(t.replace(' ', 'T') + 'Z'),
                'INPE',
                sat,
              )
            })
        },
      ]),
    )
  ).items
}
// Choose global coverage by acquisition time. Keep fresh regional detections
// separately so a single recent image of Brazil never displaces the globe.
export function chooseHeat({ parts, items }, now = Date.now()) {
  const latest = new Map()
  for (const i of items)
    if (i.time <= now)
      latest.set(i.source, Math.max(i.time, latest.get(i.source) || 0))
  const lead = [...latest]
    .filter(([k]) => k !== 'INPE')
    .sort((a, b) => b[1] - a[1])[0]
  const active = new Set(
    [lead?.[0], 'INPE'].filter((k) => latest.get(k) > now - 24 * hour),
  )
  const rows = items.filter(
    (d) => active.has(d.source) && d.time > now - 24 * hour && d.time <= now,
  )
  if (!rows.length) throw Error('No thermal observations within 24 hours')
  return {
    items: [...new Map(rows.map((i) => [i.id, i])).values()],
    published: lead?.[1] || latest.get('INPE'),
    regionalOnly: !active.has(lead?.[0]),
    parts: parts.map((p) => ({
      ...p,
      latest: latest.get(p.name),
      active: active.has(p.name),
    })),
  }
}
export async function hotspots() {
  return chooseHeat(
    await combine([
      ['Esri VIIRS', esri],
      ['INPE', southAmerica],
      [
        'FIRMS MODIS',
        () => firms('modis-c6.1/csv/MODIS_C6_1_Global_24h.csv', 'FIRMS MODIS'),
      ],
      [
        'FIRMS NOAA-20',
        () =>
          firms(
            'noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
            'FIRMS NOAA-20',
          ),
      ],
    ]),
  )
}
