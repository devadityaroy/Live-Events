import { batch, download } from './wire.js'
import { validPoint } from './http.js'
import { locateStory } from './news.js'
import {
  json2satrec,
  propagate,
  eciToGeodetic,
  gstime,
  degreesLong,
  degreesLat,
} from 'satellite.js'

const points = [
  ['London', 51, 0],
  ['Dubai', 25, 55],
  ['Delhi', 28, 77],
  ['Tokyo', 35, 139],
  ['Singapore', 1, 104],
  ['California', 34, -118],
  ['New York', 41, -74],
  ['São Paulo', -23, -46],
  ['Sydney', -34, 151],
  ['Nairobi', -1, 37],
  ['Cairo', 30, 31],
  ['Istanbul', 41, 29],
  ['South Africa', -26, 28],
]
export function aircraft({ ac, now }, mil = false) {
  if (!Number.isFinite(now)) throw Error('No observation time')
  return ac
    .filter(
      (d) =>
        validPoint(d.lat, d.lon) && d.alt_baro !== 'ground' && d.seen_pos < 120,
    )
    .map((d) => ({
      id: 'plane-' + d.hex,
      title:
        (d.flight?.trim() || d.r || d.hex.toUpperCase()) +
        (d.t ? ' · ' + d.t : ''),
      lat: d.lat,
      lon: d.lon,
      heading: d.track,
      time: now - d.seen_pos * 1000,
      expires: now + 180000,
      currentOnly: true,
      layer:
        d.emergency && d.emergency !== 'none'
          ? 'emergency'
          : mil || d.dbFlags & 1
            ? 'military'
            : 'flights',
      info: [
        d.r,
        Number.isFinite(d.alt_baro) ? d.alt_baro + ' ft' : null,
        d.gs ? d.gs + ' kt' : null,
        d.track != null ? 'Track ' + d.track + '°' : null,
        d.emergency !== 'none' ? d.emergency : null,
      ]
        .filter(Boolean)
        .join(' · '),
      source: 'adsb.lol',
      url: 'https://globe.adsb.lol/?icao=' + encodeURIComponent(d.hex),
    }))
}
export async function traffic() {
  const result = await batch(
    [
      ...points.map(([name, lat, lon]) => [
        name,
        async () =>
          aircraft(
            await download(
              'https://api.adsb.lol/v2/point/' + lat + '/' + lon + '/180',
              true,
              4500,
            ),
          ),
      ]),
      [
        'Military',
        async () =>
          aircraft(await download('https://api.adsb.lol/v2/mil'), true),
      ],
    ],
    4,
  )
  result.items = [...new Map(result.items.map((r) => [r.id, r])).values()]
  return result
}
export async function vessels() {
  const data = await download(
    'https://meri.digitraffic.fi/api/ais/v1/locations',
  )
  return {
    published: Date.parse(data.dataUpdatedTime),
    items: data.features.flatMap(({ geometry, properties: d }) => {
      const [lon, lat] = geometry.coordinates,
        time = d.timestampExternal
      if (
        !validPoint(lat, lon) ||
        !Number.isFinite(time) ||
        Date.now() - time > 900000
      )
        return []
      return [
        {
          id: 'ship-' + d.mmsi,
          title: 'Vessel · MMSI ' + d.mmsi,
          layer: 'ships',
          lat,
          lon,
          time,
          expires: time + 900000,
          currentOnly: true,
          info: [
            d.sog < 102.3 ? d.sog + ' kt' : null,
            d.cog < 360 ? 'Course ' + d.cog + '°' : null,
            'AIS · Finnish waters',
          ]
            .filter(Boolean)
            .join(' · '),
          source: 'Fintraffic Digitraffic · CC BY 4.0',
          url: 'https://www.digitraffic.fi/en/marine-traffic/',
        },
      ]
    }),
  }
}
export async function cables() {
  const data = await download(
    'https://www.submarinecablemap.com/api/v3/cable/cable-geo.json',
    true,
    22000,
  )
  return {
    items: data.features.flatMap(({ properties: d, geometry: g }) => {
      const [lon, lat] = d.coordinates || g.coordinates[0][0]
      return validPoint(lat, lon)
        ? [
            {
              id: 'cable-' + d.feature_id,
              layer: 'cables',
              title: d.name,
              lat,
              lon,
              paths: g.coordinates,
              currentOnly: true,
              source: 'TeleGeography',
              url:
                'https://www.submarinecablemap.com/submarine-cable/' +
                encodeURIComponent(d.id),
              info: 'Schematic cable route · reference',
            },
          ]
        : []
    }),
  }
}
export async function landings() {
  const data = await download(
    'https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json',
    true,
    22000,
  )
  return {
    items: data.features.flatMap(({ properties: d, geometry: g }) => {
      const [lon, lat] = g.coordinates
      return validPoint(lat, lon)
        ? [
            {
              id: 'landing-' + d.id,
              layer: 'landings',
              title: d.name,
              lat,
              lon,
              currentOnly: true,
              source: 'TeleGeography',
              url:
                'https://www.submarinecablemap.com/landing-point/' +
                encodeURIComponent(d.id),
              info: 'Cable landing point · reference',
            },
          ]
        : []
    }),
  }
}
export async function outbreaks() {
  const data = await download(
    'https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=50',
  )
  return {
    items: data.value
      .map((d) => ({
        id: 'who-' + d.Id,
        title: d.Title,
        layer: 'outbreaks',
        time: Date.parse(d.PublicationDate),
        ...locateStory(d.Title),
        source: 'WHO',
        url:
          'https://www.who.int/emergencies/disease-outbreak-news/item/' +
          encodeURIComponent(d.UrlName),
        currentOnly: true,
        info: 'Disease outbreak bulletin · see WHO for current guidance',
      }))
      .filter((d) => Date.now() - d.time < 90 * 86400000),
  }
}
let elements, checked
export async function satellites() {
  if (!elements || Date.now() - checked > 6 * 3600000) {
    const result = await batch(
      ['stations', 'resource', 'weather'].map((group) => [
        group,
        () =>
          download(
            'https://celestrak.org/NORAD/elements/gp.php?GROUP=' +
              group +
              '&FORMAT=json',
          ),
      ]),
    )
    elements = result.items.filter((d) => !/^DEB|DEB$/.test(d.OBJECT_NAME))
    checked = Date.now()
  }
  const now = Date.now()
  return {
    items: elements.flatMap((d) => {
      if (now - Date.parse(d.EPOCH + 'Z') > 10 * 86400000) return []
      const sat = json2satrec(d)
      const path = []
      for (let i = 0; i <= 100; i += 2) {
        const date = new Date(now + i * 60000)
        const p = propagate(sat, date)?.position
        if (!p) return []
        const g = eciToGeodetic(p, gstime(date))
        path.push([
          degreesLong(g.longitude),
          degreesLat(g.latitude),
          Math.round(g.height),
        ])
      }
      const [lon, lat, h] = path[0]
      return validPoint(lat, lon)
        ? [
            {
              id: 'sat-' + d.NORAD_CAT_ID,
              title: d.OBJECT_NAME,
              layer: 'satellites',
              lat,
              lon,
              time: now,
              expires: now + 180000,
              currentOnly: true,
              info:
                h +
                ' km altitude · estimated position and 100-minute ground track · elements from ' +
                d.EPOCH.slice(0, 10),
              paths: [path],
              source: 'CelesTrak · SGP4',
              url:
                'https://celestrak.org/satcat/table-satcat.php?CATNR=' +
                d.NORAD_CAT_ID,
            },
          ]
        : []
    }),
  }
}

export async function ports() {
  const data = await download(
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_ports.geojson',
    true,
    45000,
  )
  return {
    items: data.features.flatMap(({ properties: d, geometry: g }) => {
      const [lon, lat] = g.coordinates
      return validPoint(lat, lon)
        ? [
            {
              id: 'port-' + d.name + lon,
              layer: 'ports',
              title: d.name,
              lat,
              lon,
              currentOnly: true,
              source: 'Natural Earth',
              url: 'https://www.naturalearthdata.com/',
              info: 'Port · reference location',
            },
          ]
        : []
    }),
  }
}
