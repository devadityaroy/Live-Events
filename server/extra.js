import { get, read, combine, validPoint } from './http.js'
import { parse } from 'csv-parse/sync'

export async function aurora() {
  const d = await get(
    'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',
  )
  const published = Date.parse(d['Observation Time']),
    forecast = Date.parse(d['Forecast Time'])
  if (!published || !forecast || !d.coordinates?.length)
    throw Error('Missing OVATION data')
  const grid = new Array(360 * 180).fill(0),
    peaks = new Map()
  for (const [x, y, v] of d.coordinates) {
    if (!Number.isFinite(v) || y >= 90 || y < -90) continue
    const lon = ((x + 180) % 360) - 180
    grid[(89 - y) * 360 + lon + 180] = v
    if (v < 1) continue
    const sector = (y >= 0 ? 'N' : 'S') + Math.floor(x / 20)
    if ((peaks.get(sector)?.value || 0) >= v) continue
    peaks.set(sector, {
      id: 'aurora' + sector,
      layer: 'aurora',
      currentOnly: true,
      lat: y,
      lon,
      value: v,
      rank: v,
      title: y > 0 ? 'Northern lights' : 'Southern lights',
      location:
        'Polar forecast · ' + Math.abs(lon) + '° ' + (lon < 0 ? 'W' : 'E'),
      source: 'NOAA SWPC',
      url: 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast',
      time: published,
      forecast,
      expires: forecast + 30 * 60000,
      info:
        v +
        '% modeled aurora probability · Visibility also depends on darkness and cloud cover.',
    })
  }
  return {
    items: [...peaks.values()].sort((a, b) => b.value - a.value),
    grid,
    published,
    forecast,
  }
}

export function aviationRecords({ features }) {
  const labels = {
    TS: 'Thunderstorms',
    TC: 'Tropical cyclone',
    VA: 'Volcanic ash',
    ICE: 'Aircraft icing',
    TURB: 'Turbulence',
    MTW: 'Mountain waves',
  }
  return features.flatMap(({ properties: p, geometry: g }) => {
    if (g?.type !== 'Polygon' || !labels[p.hazard]) return []
    const ring = g.coordinates[0].slice(0, -1)
    const sum = (fn) =>
      ring.reduce((s, [lon, lat]) => s + fn((lon * Math.PI) / 180, lat), 0)
    const lat = sum((_, y) => y) / ring.length,
      lon = (Math.atan2(sum(Math.sin), sum(Math.cos)) * 180) / Math.PI
    const time = Date.parse(p.validTimeFrom),
      expires = Date.parse(p.validTimeTo)
    if (!validPoint(lat, lon) || !time || !expires) return []
    return [
      {
        id: ['sig', p.icaoId, p.firId, p.seriesId, time, p.hazard].join('-'),
        layer: ['TS', 'TC'].includes(p.hazard)
          ? 'severeStorms'
          : p.hazard === 'VA'
            ? 'volcanoes'
            : 'aviation',
        lat,
        lon,
        currentOnly: true,
        time,
        expires,
        title: labels[p.hazard] + ' · SIGMET',
        location: p.firName || p.firId,
        info: [
          p.qualifier,
          p.top != null ? 'Top ' + p.top.toLocaleString('en-US') + ' ft' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        precision: 'Aviation advisory · Approximate area center',
        source: 'NOAA AWC',
        url: 'https://aviationweather.gov/data/isigmet/',
      },
    ]
  })
}
export async function aviation() {
  const items = aviationRecords(
    await get('https://aviationweather.gov/api/data/isigmet?format=geojson'),
  )
  return { items: [...new Map(items.map((d) => [d.id, d])).values()] }
}

const hans = 'https://volcanoes.usgs.gov/hans-public/api/volcano/'
export async function volcanoes() {
  const records = await get(hans + 'getElevatedVolcanoes')
  if (!records.length) return { items: [] }
  return combine(
    records.map((p) => [
      p.volcano_name,
      async () => {
        if (!/^\d+$/.test(p.vnum)) throw Error('Invalid volcano')
        const {
          latitude: lat,
          longitude: lon,
          region,
        } = await get(hans + 'getVolcano/' + p.vnum)
        if (!validPoint(lat, lon) || !p.sent_unixtime) return []
        return [
          {
            id: 'hans' + p.vnum,
            lat,
            lon,
            layer: 'volcanoes',
            title: p.volcano_name,
            location: region,
            info: p.alert_level + ' · Aviation color ' + p.color_code,
            source: 'USGS HANS',
            time: p.sent_unixtime * 1000,
            currentOnly: true,
            url: p.notice_url,
          },
        ]
      },
    ]),
  )
}
export async function ice() {
  const rows = parse(
    await read('https://usicecenter.gov/File/DownloadCurrent?pId=134'),
    { columns: true, bom: true, skip_empty_lines: true },
  )
  const items = rows.flatMap((r) => {
    const [m, d, y] = r['Last Update'].split('/')
    const time = Date.UTC(+y, +m - 1, +d)
    const lat = +r.Latitude,
      lon = +r.Longitude
    if (!time || !validPoint(lat, lon) || !r.Iceberg) return []
    return [
      {
        id: 'ice' + r.Iceberg,
        lat,
        lon,
        time,
        currentOnly: true,
        layer: 'seaLakeIce',
        title: 'Iceberg ' + r.Iceberg,
        location: 'Antarctica',
        info: r['Area (sqKM)'] + ' km² · Weekly position',
        timeLabel: 'Position date ' + r['Last Update'] + ' (MM/DD/YYYY)',
        source: 'USNIC',
        url: 'https://usicecenter.gov/Products/AntarcIcebergs',
      },
    ]
  })
  if (!items.length) throw Error('Iceberg positions unavailable')
  return { items, published: Math.max(...items.map((i) => i.time)) }
}
async function wfigs() {
  const root =
    'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0'
  const { features } = await get(
    root + '/query?where=IncidentTypeCategory%3D%27WF%27&outFields=*&f=geojson',
  )
  return features.flatMap(({ properties: p, geometry: g }) => {
    const [lon, lat] = g?.coordinates || []
    const time = p.ModifiedOnDateTime_dt
    if (
      !time ||
      !validPoint(lat, lon) ||
      p.FireOutDateTime ||
      p.IncidentTypeCategory !== 'WF' ||
      p.FinalFireReportApprovedByUnit ||
      p.ActiveFireCandidate !== 1
    )
      return []
    return [
      {
        id: 'wfigs' + p.IrwinID,
        lat,
        lon,
        time,
        currentOnly: true,
        layer: 'wildfires',
        title: p.IncidentName + ' Fire',
        location: [p.POOCounty, p.POOState].filter(Boolean).join(' · '),
        info: [
          p.IncidentSize != null ? p.IncidentSize + ' acres' : '',
          p.PercentContained != null ? p.PercentContained + '% contained' : '',
          'US fire incident',
        ]
          .filter(Boolean)
          .join(' · '),
        source: 'NIFC WFIGS',
        url:
          root +
          '/query?where=OBJECTID%3D' +
          p.OBJECTID +
          '&outFields=*&f=html',
      },
    ]
  })
}
async function nsw() {
  const { features } = await get(
    'https://www.rfs.nsw.gov.au/feeds/majorIncidents.json',
  )
  return features.flatMap(({ properties: p, geometry: g }) => {
    const [lon, lat] =
      (g.type === 'Point' ? g : g.geometries?.find((i) => i.type === 'Point'))
        ?.coordinates || []
    const fields = Object.fromEntries(
      p.description.split(/<br\s*\/?>/i).map((s) => s.trim().split(': ')),
    )
    const t = p.pubDate.match(/^(\d+)\/(\d+)\/(\d+) (\d+):(\d+):(\d+) (AM|PM)$/)
    if (
      !validPoint(lat, lon) ||
      !t ||
      !['Bush Fire', 'Grass Fire'].includes(fields.TYPE) ||
      fields.FIRE !== 'Yes'
    )
      return []
    const time = Date.UTC(
      +t[3],
      +t[2] - 1,
      +t[1],
      (+t[4] % 12) + (t[7] === 'PM' ? 12 : 0),
      +t[5],
      +t[6],
    )
    return [
      {
        id: p.guid,
        lat,
        lon,
        time,
        currentOnly: true,
        layer: 'wildfires',
        title: p.title,
        location: fields.LOCATION + ', NSW, Australia',
        info: [fields.TYPE, fields.STATUS, fields.SIZE]
          .filter(Boolean)
          .join(' · '),
        source: 'NSW RFS',
        url: p.link,
      },
    ]
  })
}
export const regional = () =>
  combine([
    ['NSW RFS', nsw],
    ['NIFC WFIGS', wfigs],
  ])
