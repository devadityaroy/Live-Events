import { readFileSync } from 'node:fs'
import { get, read, request, combine, validPoint } from './http.js'
const cities = JSON.parse(
  readFileSync(new URL('../public/cities.json', import.meta.url)),
)
const names =
  'London|Paris|Berlin|Madrid|Rome|Athens|Stockholm|Helsinki|Kyiv|Istanbul|Moscow|Lisbon|Dubai|Riyadh|Tehran|Lagos|Cairo|Tunis|Casablanca|Cape Town|Addis Ababa|Dakar|Nairobi|Accra|Johannesburg|Mumbai|Delhi|Chennai|Karachi|Bangkok|Singapore|Jakarta|Tokyo|Shanghai|Beijing|Seoul|Taipei|Sydney|Melbourne|Auckland|Mexico City|Toronto|New York City|San Francisco|Los Angeles|Montreal|Vancouver|Chicago|Atlanta|Lima|Sao Paulo|Buenos Aires|Santiago|Bogota'.split(
    '|',
  )
const points = names
  .map((n) => cities.find((c) => c[0] === n || c[6] === n))
  .filter(Boolean)
const sites = [...points]
for (const city of cities) {
  if (sites.length >= 216) break
  if (
    sites.some(
      (c) => Math.abs(c[2] - city[2]) < 5 && Math.abs(c[3] - city[3]) < 5,
    )
  )
    continue
  sites.push(city)
}
async function conditions(layer, points) {
  const axis = (i) => points.map((p) => p[i].toFixed(2)).join(',')
  const air = layer === 'air'
  const url = air
    ? 'https://air-quality-api.open-meteo.com/v1/air-quality'
    : 'https://api.open-meteo.com/v1/forecast'
  const data = await get(
    url +
      '?latitude=' +
      axis(2) +
      '&longitude=' +
      axis(3) +
      '&current=' +
      (air ? 'us_aqi,pm2_5' : 'temperature_2m,wind_speed_10m,weather_code'),
  )
  if (data.length !== points.length) throw Error('Missing locations')
  const items = data.flatMap(({ current: c }, i) => {
    const [title, location, lat, lon] = points[i]
    if ((air ? c?.us_aqi : c?.temperature_2m) == null) return []
    const w = c.weather_code
    const sky =
      w === 0
        ? 'Clear'
        : w <= 3
          ? 'Clouds'
          : w <= 48
            ? 'Fog'
            : w <= 57
              ? 'Drizzle'
              : w <= 67
                ? 'Rain'
                : w <= 77
                  ? 'Snow'
                  : w <= 82
                    ? 'Showers'
                    : w <= 86
                      ? 'Snow showers'
                      : 'Thunderstorms'
    return [
      {
        id: layer + points[i][5],
        value: air ? c.us_aqi : c.temperature_2m,
        layer,
        lat,
        lon,
        title,
        location,
        currentOnly: true,
        info: air
          ? 'US AQI ' + c.us_aqi + ' · PM₂.₅ ' + c.pm2_5 + ' µg/m³'
          : sky +
            ' · ' +
            c.temperature_2m +
            ' °C · Wind ' +
            c.wind_speed_10m +
            ' km/h',
        source: air ? 'CAMS via Open-Meteo' : 'Open-Meteo',
        url: 'https://open-meteo.com/en/docs' + (air ? '/air-quality-api' : ''),
        time: Date.parse(c.time + 'Z'),
      },
    ]
  })
  if (!items.length) throw Error('No data')
  return items
}
import { gunzipSync } from 'node:zlib'
import { parse } from 'csv-parse/sync'
const hour = 3600000
const stamp = (d) => d.time
const timed = (d) => ({
  ...d,
  published: Math.max(...d.items.map(stamp)) || null,
})
export async function air() {
  const tasks = []
  for (let n = 0; n < sites.length; n += 54)
    tasks.push([
      'CAMS · ' + (1 + n / 54),
      () => conditions('air', sites.slice(n, n + 54)),
    ])
  return timed(await combine(tasks))
}
// Keep the observation coordinates. The nearby city is only a search label.
const neighborhoods = new Map()
const bucket = (lat, lon) => Math.floor(lat) + ':' + Math.floor(lon)
for (const c of cities) {
  const k = bucket(c[2], c[3])
  if (!neighborhoods.has(k)) neighborhoods.set(k, [])
  neighborhoods.get(k).push(c)
}
function stationLabel(p) {
  let km = 55,
    best
  const ratio = Math.cos((p.lat * Math.PI) / 180)
  for (let y = -1; y <= 1; y++)
    for (let x = -2; x <= 2; x++) {
      for (const city of neighborhoods.get(bucket(p.lat + y, p.lon + x)) ||
        []) {
        const distance =
          Math.hypot(p.lat - city[2], (p.lon - city[3]) * ratio) * 111.2
        if (distance < km) {
          km = distance
          best = city
        }
      }
    }
  if (best) {
    p.location = 'Near ' + best[0] + ', ' + best[1]
    p.title = best[0] + ' · ' + p.title.split(' ')[0]
  }
  return p
}
async function stations() {
  const bytes = Buffer.from(
    await (
      await request(
        'https://aviationweather.gov/data/cache/metars.cache.csv.gz',
      )
    ).arrayBuffer(),
  )
  const rows = parse(bytes[0] === 31 ? gunzipSync(bytes) : bytes, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
  })
  const cells = new Map()
  for (const r of rows) {
    const lat = +r.latitude,
      lon = +r.longitude,
      value = +r.temp_c,
      time = Date.parse(r.observation_time)
    if (
      !r.temp_c ||
      !r.latitude ||
      !r.longitude ||
      !validPoint(lat, lon) ||
      !Number.isFinite(value) ||
      value < -100 ||
      value > 65 ||
      !time ||
      Math.abs(Date.now() - time) > 2 * hour
    )
      continue
    const k = [Math.round(lat / 1.5), Math.round(lon / 1.5)].join()
    if (cells.get(k)?.time >= time) continue
    cells.set(k, {
      lat,
      lon,
      time,
      value,
      id: 'metar' + r.station_id,
      layer: 'weather',
      title: r.station_id + ' weather station',
      info:
        value +
        ' °C' +
        (r.wind_speed_kt
          ? ' · Wind ' + Math.round(r.wind_speed_kt * 1.852) + ' km/h'
          : '') +
        ' · METAR',
      currentOnly: true,
      source: 'NOAA METAR',
      url:
        'https://aviationweather.gov/data/metar/?ids=' +
        encodeURIComponent(r.station_id),
    })
  }
  if (!cells.size) throw Error('No recent stations')
  return [...cells.values()].map(stationLabel)
}
export async function weather() {
  return timed(
    await combine([
      ['Open-Meteo', () => conditions('weather', points)],
      ['NOAA METAR', stations],
    ]),
  )
}
