import { parse } from 'csv-parse/sync'
import { download } from './wire.js'
import { validPoint } from './http.js'
export async function power() {
  const csv = await download(
    'https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv',
    false,
    60000,
  )
  const items = parse(csv, { columns: true, skip_empty_lines: true }).flatMap(
    (d) => {
      const lat = Number(d.latitude),
        lon = Number(d.longitude),
        capacity = Number(d.capacity_mw)
      if (
        !d.latitude ||
        !d.longitude ||
        !validPoint(lat, lon) ||
        !capacity ||
        (capacity < 500 && d.primary_fuel !== 'Nuclear')
      )
        return []
      const layer =
        {
          Gas: 'gas',
          Oil: 'oil',
          Nuclear: 'nuclear',
          Coal: 'coal',
          Hydro: 'hydro',
          Wind: 'wind',
          Solar: 'solar',
        }[d.primary_fuel] || 'power'
      return [
        {
          lat,
          lon,
          layer,
          id: 'plant-' + d.gppd_idnr,
          title: d.name,
          location: d.country_long,
          rank: capacity,
          currentOnly: true,
          info:
            d.primary_fuel +
            ' · ' +
            capacity +
            ' MW · historical reference, operating status unknown',
          source: 'WRI Global Power Plant Database',
          url: 'https://github.com/wri/global-power-plant-database',
        },
      ]
    },
  )
  if (!items.length) throw Error('Missing power plant catalog')
  return { items: items.sort((a, b) => b.rank - a.rank) }
}
