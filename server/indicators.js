import { batch, download } from './wire.js'
import { validPoint } from './http.js'
import reference from '../public/reference.json' with { type: 'json' }
const countries = reference.countries
const aliases = {
  'Taiwan, China': 'TWN',
  'Iran, Islamic Rep.': 'IRN',
  'Egypt, Arab Rep.': 'EGY',
  'Russian Federation': 'RUS',
  'Venezuela, RB': 'VEN',
  'Korea, Rep.': 'KOR',
  'Korea, Dem. People’s Rep.': 'PRK',
  'Yemen, Rep.': 'YEM',
  'Congo, Dem. Rep.': 'COD',
  'Congo, Rep.': 'COG',
  'Syrian Arab Republic': 'SYR',
  'Viet Nam': 'VNM',
  'Lao PDR': 'LAO',
  'Slovak Republic': 'SVK',
  'Kyrgyz Republic': 'KGZ',
  'West Bank and Gaza': 'PSE',
  'United States of America': 'USA',
  'Democratic Republic Of The Congo': 'COD',
}
const names = new Map(countries.map((d) => [d.title.toLowerCase(), d]))
function country(name, code) {
  return (
    countries.find((d) => d.code === (code || aliases[name])) ||
    names.get(name.toLowerCase())
  )
}
const indicators = [
  ['stability', 'Political stability', 'GOV_WGI_PV.SC', ' / 100'],
  ['resilience', 'Government effectiveness', 'GOV_WGI_GE.SC', ' / 100'],
  ['gdp', 'GDP', 'NY.GDP.MKTP.CD', ' USD'],
  ['growth', 'GDP growth', 'NY.GDP.MKTP.KD.ZG', '%'],
  ['inflation', 'Consumer price inflation', 'FP.CPI.TOTL.ZG', '%'],
  ['trade', 'Trade share of GDP', 'NE.TRD.GNFS.ZS', '%'],
  ['defense', 'Military spending share of GDP', 'MS.MIL.XPND.GD.ZS', '%'],
]
export async function economics() {
  return batch(
    indicators.map(([layer, title, key, unit]) => [
      title,
      async () => {
        const [, rows] = await download(
          'https://api.worldbank.org/v2/country/all/indicator/' +
            key +
            '?format=json&per_page=500&mrnev=1',
          true,
          18000,
        )
        return rows.flatMap((d) => {
          // Some legacy territories share a WGI ISO code with a different country.
          const place = country(
            d.country.value,
            d.country.id ? d.countryiso3code : null,
          )
          if (!place || !Number.isFinite(d.value)) return []
          const value = d.value
          const label =
            value.toLocaleString('en-US', {
              maximumFractionDigits: 2,
              notation: layer === 'gdp' ? 'compact' : 'standard',
            }) + unit
          return [
            {
              layer,
              title: place.title + ' · ' + label,
              country: place.code,
              lat: place.lat,
              lon: place.lon,
              value,
              label,
              year: d.date,
              currentOnly: true,
              id: layer + '-' + place.code,
              info: title + ' · ' + d.date + ' · World Bank',
              source: 'World Bank',
              url: 'https://data.worldbank.org/indicator/' + key,
            },
          ]
        })
      },
    ]),
  )
}
export async function disruptions() {
  const until = Math.floor(Date.now() / 1000)
  const r = await download(
    'https://api.ioda.inetintel.cc.gatech.edu/v2/outages/events?entityType=country&from=' +
      (until - 86400) +
      '&until=' +
      until,
  )
  return {
    items: r.data.flatMap((d) => {
      const place = country(d.location_name)
      if (!place) return []
      const time = d.start * 1000
      return [
        {
          title: place.title + ' · ' + d.datasource.toUpperCase(),
          layer: 'disruptions',
          country: place.code,
          lat: place.lat,
          lon: place.lon,
          currentOnly: true,
          id: [d.location, d.datasource, d.start, d.duration].join('-'),
          info:
            'Connectivity signal drop · ' +
            Math.round(d.duration / 60) +
            ' minutes observed. Coverage can be regional or partial.',
          time,
          source: 'Georgia Tech IODA',
          url:
            'https://ioda.inetintel.cc.gatech.edu/country/' +
            d.location.split('/')[1],
        },
      ]
    }),
  }
}
export async function facilities() {
  const result = await download(
    'https://www.peeringdb.com/api/fac',
    true,
    40000,
  )
  return facilityRecords(result)
}
export function facilityRecords(result) {
  return {
    items: result.data
      .filter((d) => d.status === 'ok' && validPoint(d.latitude, d.longitude))
      .map((d) => ({
        id: 'facility-' + d.id,
        layer: 'centers',
        title: d.name,
        location: d.city + ', ' + d.country,
        lat: d.latitude,
        lon: d.longitude,
        currentOnly: true,
        info:
          d.net_count +
          ' networks · ' +
          d.ix_count +
          ' internet exchanges · reference facility',
        source: 'PeeringDB',
        url: 'https://www.peeringdb.com/fac/' + d.id,
      })),
  }
}
export async function radiation() {
  const start = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  const rows = await download(
    'https://api.safecast.org/measurements.json?captured_after=' +
      start +
      '&per_page=500',
  )
  return {
    items: rows
      .filter(
        (d) => validPoint(d.latitude, d.longitude) && Number.isFinite(d.value),
      )
      .map((d) => ({
        id: 'reading-' + d.id,
        layer: 'radiation',
        title: d.value + ' ' + d.unit,
        time: Date.parse(d.captured_at),
        lat: d.latitude,
        lon: d.longitude,
        info: 'Community measurement · device readings may differ. See the source for context.',
        source: 'Safecast',
        url: 'https://api.safecast.org/measurements/' + d.id + '.json',
      })),
  }
}
export async function rivers() {
  const r = await download(
    'https://api.weather.gc.ca/collections/hydrometric-realtime/items?limit=2500&f=json&sortby=-DATETIME',
    true,
    18000,
  )
  const seen = new Set()
  return {
    items: r.features.flatMap(({ properties: d, geometry: g }) => {
      const [lon, lat] = g.coordinates
      if (
        seen.has(d.STATION_NUMBER) ||
        !validPoint(lat, lon) ||
        !Number.isFinite(d.LEVEL)
      )
        return []
      seen.add(d.STATION_NUMBER)
      const time = Date.parse(d.DATETIME)
      return [
        {
          layer: 'water',
          id: 'water-' + d.STATION_NUMBER,
          title: d.STATION_NAME,
          lat,
          lon,
          time,
          currentOnly: true,
          expires: time + 86400000,
          info: 'Water level ' + d.LEVEL + ' m · local gauge datum',
          source: 'Water Survey of Canada',
          url:
            'https://wateroffice.ec.gc.ca/report/real_time_e.html?stn=' +
            d.STATION_NUMBER,
        },
      ]
    }),
  }
}
export async function roads() {
  const r = await download(
    'https://api.open511.gov.bc.ca/events?limit=500&status=ACTIVE',
    true,
    15000,
  )
  return {
    items: r.events.flatMap((d) => {
      const coords = d.geography?.coordinates
      if (!coords) return []
      const [lon, lat] = Array.isArray(coords[0]) ? coords[0] : coords
      return validPoint(lat, lon)
        ? [
            {
              layer: 'roads',
              title:
                d.headline + ' · ' + (d.roads?.[0]?.name || 'British Columbia'),
              lat,
              lon,
              time: Date.parse(d.updated),
              info: d.description,
              currentOnly: true,
              id: d.id,
              url: d.url,
              source: 'DriveBC',
            },
          ]
        : []
    }),
  }
}
export async function canada() {
  const r = await download(
    'https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=500',
    true,
    24000,
  )
  return {
    items: r.features.flatMap(({ properties: d, geometry: g, id }) => {
      const coords =
        g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0]?.[0]
      if (!Array.isArray(coords?.[0])) return []
      const [lon, lat] = [0, 1].map(
        (j) => coords.reduce((s, c) => s + c[j], 0) / coords.length,
      )
      return validPoint(lat, lon)
        ? [
            {
              id,
              layer: 'canada',
              title: d.alert_short_name_en + ' · ' + d.alert_type,
              location: d.feature_name_en,
              lat,
              lon,
              time: Date.parse(d.publication_datetime),
              expires: Date.parse(d.expiration_datetime),
              info: d.alert_text_en,
              currentOnly: true,
              source: 'Environment Canada',
              url: 'https://weather.gc.ca/?layers=alert',
            },
          ]
        : []
    }),
  }
}
export async function space() {
  return batch([
    [
      'Spaceports',
      async () => {
        const r = await download(
          'https://ll.thespacedevs.com/2.3.0/locations/?limit=100',
        )
        return r.results
          .filter((d) => d.active && validPoint(+d.latitude, +d.longitude))
          .map((d) => ({
            id: 'space-' + d.id,
            title: d.name,
            layer: 'spaceports',
            lat: +d.latitude,
            lon: +d.longitude,
            currentOnly: true,
            info: d.total_launch_count + ' catalogued launches',
            url: d.url,
            source: 'The Space Devs',
          }))
      },
    ],
    [
      'Launch calendar',
      async () => {
        const r = await download(
          'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=20',
        )
        return r.results
          .filter(
            (d) =>
              d.pad?.latitude != null &&
              validPoint(+d.pad.latitude, +d.pad.longitude) &&
              Date.parse(d.net) > Date.now(),
          )
          .map((d) => ({
            id: 'launch-' + d.id,
            title: d.name,
            layer: 'launches',
            lat: +d.pad.latitude,
            lon: +d.pad.longitude,
            location: d.pad.name,
            currentOnly: true,
            info:
              d.status.name +
              ' · earliest scheduled launch ' +
              new Date(d.net).toUTCString(),
            expires: Date.parse(d.net),
            url: 'https://spacelaunchnow.me/launch/' + d.slug,
            source: 'The Space Devs',
          }))
      },
    ],
  ])
}
export async function globalFlights() {
  const r = await download(
    'https://opensky-network.org/api/states/all',
    true,
    38000,
  )
  return {
    published: r.time * 1000,
    items: r.states.flatMap(
      ([id, call, country, t, , lon, lat, alt, ground, speed, heading]) => {
        if (ground || !t || !validPoint(lat, lon) || r.time - t > 120) return []
        return [
          {
            id: 'air-' + id,
            layer: 'globalFlights',
            title: call?.trim() || id.toUpperCase(),
            time: t * 1000,
            expires: (t + 1050) * 1000,
            currentOnly: true,
            lat,
            lon,
            heading,
            info: [
              country,
              alt != null ? Math.round(alt) + ' m' : null,
              speed != null ? Math.round(speed * 3.6) + ' km/h' : null,
              '15-minute snapshot',
            ]
              .filter(Boolean)
              .join(' · '),
            url: 'https://opensky-network.org/aircraft-profile?icao24=' + id,
            source: 'OpenSky Network',
          },
        ]
      },
    ),
  }
}
