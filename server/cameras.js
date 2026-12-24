import { get, combine, validPoint } from './http.js'
const camera = (fields) => ({ ...fields, layer: 'webcams', currentOnly: true })
async function singapore() {
  const data = await get('https://api.data.gov.sg/v1/transport/traffic-images')
  return data.items[0].cameras.map((c) =>
    camera({
      id: 'lta-' + c.camera_id,
      title: 'Traffic camera ' + c.camera_id,
      location: 'Singapore',
      source: 'Singapore LTA',
      url: 'https://data.gov.sg/datasets/d_6cdb6b405b25aaaacbaf7689bcc6fae0/view',
      lat: c.location.latitude,
      lon: c.location.longitude,
      image: c.image,
      time: Date.parse(c.timestamp),
    }),
  )
}
async function london() {
  const cams = await get('https://api.tfl.gov.uk/Place/Type/JamCam')
  return cams.flatMap((c) => {
    const p = Object.fromEntries(
      c.additionalProperties.map((a) => [a.key, a.value]),
    )
    if (p.available !== 'true' || !p.imageUrl) return []
    return [
      camera({
        id: c.id,
        title: c.commonName,
        location: 'London, United Kingdom',
        source: 'Transport for London',
        url: 'https://tfl.gov.uk/traffic/status/',
        lat: c.lat,
        lon: c.lon,
        image: p.imageUrl,
        video: p.videoUrl,
        info: p.view ? 'Facing ' + p.view : '',
      }),
    ]
  })
}
async function canada() {
  const cams = await get('https://www.drivebc.ca/api/webcams/')
  return cams.flatMap((c) => {
    if (
      !c.is_on ||
      !c.should_appear ||
      c.marked_stale ||
      !c.links?.imageDisplay ||
      !c.location?.coordinates
    )
      return []
    const [lon, lat] = c.location.coordinates
    return [
      camera({
        id: 'bc-' + c.id,
        title: c.name,
        location: c.region_name + ', British Columbia, Canada',
        source: 'DriveBC',
        url: 'https://www.drivebc.ca/',
        info: c.caption,
        lat,
        lon,
        image: new URL(c.links.imageDisplay, 'https://www.drivebc.ca').href,
        time: Date.parse(c.last_update_modified),
      }),
    ]
  })
}
export async function webcams() {
  const result = await combine([
    ['Singapore LTA', singapore],
    ['Transport for London', london],
    ['DriveBC', canada],
    ['Fintraffic Digitraffic', finland],
    ['GeoNet', geonet],
  ])
  result.items = result.items.filter(
    (c) => validPoint(c.lat, c.lon) && c.image?.startsWith('https://'),
  )
  return result
}

import { request, read } from './http.js'
import { load } from 'cheerio'
async function finland() {
  const res = await request(
    'https://tie.digitraffic.fi/api/weathercam/v1/stations',
    {
      headers: { 'Accept-Encoding': 'gzip', 'Digitraffic-User': 'Orbital/1.0' },
    },
  )
  const { features } = await res.json()
  return features.flatMap(({ properties: p, geometry }) => {
    const preset = p.presets.find((s) => s.inCollection)
    if (!preset || p.collectionStatus !== 'GATHERING') return []
    const [lon, lat] = geometry.coordinates
    return [
      camera({
        id: 'fin-' + preset.id,
        lat,
        lon,
        title: p.name.replaceAll('_', ' '),
        location: 'Finland',
        source: 'Fintraffic Digitraffic',
        url: 'https://www.digitraffic.fi/en/road-traffic/',
        image: 'https://weathercam.digitraffic.fi/' + preset.id + '.jpg',
      }),
    ]
  })
}
// Approximate target volcanoes, not camera installation coordinates.
const volcanoes = {
  tongariro: [-39.13, 175.642],
  ngauruhoe: [-39.156, 175.632],
  ruapehunorth: [-39.28, 175.57],
  taranaki: [-39.3, 174.06],
  raoulisland: [-29.27, -177.92],
}
async function geonet() {
  const $ = load(await read('https://www.geonet.org.nz/volcano/cameras'))
  return Object.entries(volcanoes).flatMap(([id, [lat, lon]]) => {
    const image = $('img[src$="/' + id + '.jpg"]').first()
    if (!image.attr('src')?.startsWith('https://images.geonet.org.nz/'))
      return []
    return [
      camera({
        id: 'gn-' + id,
        lat,
        lon,
        title: image.attr('alt').replace(/\.$/, '') + ' volcano camera',
        location: 'New Zealand',
        source: 'GeoNet',
        url: 'https://www.geonet.org.nz/volcano/cameras/' + id,
        image: image.attr('src'),
        precision: 'Volcano area · approximate',
      }),
    ]
  })
}
