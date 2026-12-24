import { parse } from 'csv-parse/sync'
import { readFileSync } from 'node:fs'
import { read, validPoint } from './http.js'
const base = JSON.parse(
  readFileSync(new URL('../public/reference.json', import.meta.url)),
)
const rows = (text) =>
  parse(text, { columns: true, skip_empty_lines: true, bom: true })
export async function infrastructure() {
  const table = rows(await read('https://ourairports.com/data/airports.csv'))
  const names = new Intl.DisplayNames('en', { type: 'region' })
  const items = table
    .filter(
      (r) =>
        r.type === 'large_airport' &&
        r.scheduled_service === 'yes' &&
        validPoint(+r.latitude_deg, +r.longitude_deg),
    )
    .map((r) => ({
      id: r.ident,
      title: r.name,
      lat: +r.latitude_deg,
      lon: +r.longitude_deg,
      layer: 'airports',
      location: [
        r.municipality,
        /^[A-Z]{2}$/.test(r.iso_country) ? names.of(r.iso_country) : '',
      ]
        .filter(Boolean)
        .join(', '),
      info: 'Airport · ' + (r.iata_code || r.ident),
      source: 'OurAirports',
      url: 'https://ourairports.com/airports/' + r.ident + '/',
    }))
  if (!items.length) throw Error('Missing airport data')
  return { items }
}
export async function statistics() {
  const rows = await read(
    'https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv',
  )
  const countries = new Map(
    base.countries.map((c) => [c.code, { ...c, history: {} }]),
  )
  const [header, ...lines] = rows.trim().split(/\r?\n/)
  const columns = header.split(',')
  const indices = [
    'iso_code',
    'year',
    'renewables_share_elec',
    'electricity_generation',
    'population',
  ].map((k) => columns.indexOf(k))
  if (indices.includes(-1)) throw Error('Missing OWID metrics')
  for (const line of lines) {
    const fields = line.includes('"') ? parse(line)[0] : line.split(',')
    const [code, year, ...metrics] = indices.map((i) => fields[i])
    if (year >= 2000 && countries.has(code))
      countries.get(code).history[year] = metrics.map((m) =>
        m && Number.isFinite(+m) ? Math.round(+m * 100) / 100 : null,
      )
  }
  const items = [...countries.values()]
  if (!items.some((c) => Object.keys(c.history).length))
    throw Error('Empty statistics')
  return { items }
}
