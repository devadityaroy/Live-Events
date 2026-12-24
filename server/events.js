import { load } from 'cheerio'
import { get, read, validPoint } from './http.js'
export function parseQuakes(data) {
  if (!Array.isArray(data.features) || !data.metadata?.generated)
    throw Error('Missing USGS metadata')
  return {
    published: data.metadata.generated,
    items: data.features.flatMap((f) => {
      const p = f.properties
      if (
        p.type !== 'earthquake' ||
        p.status === 'deleted' ||
        !f.geometry ||
        !Number.isFinite(p.mag)
      )
        return []
      const [lon, lat, depth] = f.geometry.coordinates
      if (!validPoint(lat, lon)) return []
      return [
        {
          id: f.id,
          lat,
          lon,
          layer: 'quakes',
          title: 'M ' + p.mag.toFixed(1) + ' earthquake',
          location: p.place,
          info: 'Depth ' + depth.toFixed(1) + ' km',
          time: p.time,
          updated: p.updated,
          url: p.url,
          source: 'USGS',
          rank: p.mag,
          status: p.status,
          depth,
        },
      ]
    }),
  }
}
export async function quakes() {
  const [month, recent] = await Promise.allSettled(
    ['2.5_month', 'all_day'].map(async (name) =>
      parseQuakes(
        await get(
          'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/' +
            name +
            '.geojson',
        ),
      ),
    ),
  )
  if (!month.value && !recent.value) throw Error('USGS unavailable')
  const until = recent.value?.published - 86400000
  const archived = (month.value?.items || []).filter(
    (i) => !recent.value || i.time < until,
  )
  const latest = recent.value?.items || []
  return {
    items: [
      ...new Map([...archived, ...latest].map((i) => [i.id, i])).values(),
    ],
    published: Math.min(
      ...[recent.value?.published, month.value?.published].filter(Boolean),
    ),
    parts: [
      { name: 'Past day', ok: !!recent.value, count: latest.length },
      { name: 'Earlier M2.5+', ok: !!month.value, count: archived.length },
    ],
  }
}

function position(g) {
  let [lon, lat] = g.coordinates
  if (g.type === 'Polygon') {
    const ring = g.coordinates[0].slice(0, -1)
    const rad = Math.PI / 180
    const sum = (fn) => ring.reduce((a, p) => a + fn(p), 0)
    lon =
      Math.atan2(
        sum((p) => Math.sin(p[0] * rad)),
        sum((p) => Math.cos(p[0] * rad)),
      ) / rad
    lat = sum((p) => p[1]) / ring.length
  }
  const time = Date.parse(g.date)
  if (!validPoint(lat, lon) || !Number.isFinite(time)) return []
  return [
    {
      lon,
      lat,
      time,
      info: [
        g.magnitudeValue != null
          ? g.magnitudeValue + ' ' + g.magnitudeUnit
          : null,
        g.type === 'Polygon' ? 'Approximate center' : null,
      ]
        .filter(Boolean)
        .join(' · '),
    },
  ]
}
export function parseNatural({ events }) {
  const items = events.flatMap((e) => {
    const track = e.geometry.flatMap(position).sort((a, b) => a.time - b.time)
    if (!track.length) return []
    const category = e.categories[0].id
    if (category === 'wildfires' && /^prescribed fire/i.test(e.title)) return []
    const sourceId = e.sources
      ?.find((s) => s.id === 'GDACS')
      ?.url?.match(/eventid=(\d+)/i)?.[1]
    const last = track.at(-1)
    // Some providers supply midnight for a closure date that includes a later observation.
    const closed = e.closed ? Math.max(Date.parse(e.closed), last.time) : null
    return [
      {
        id: e.id,
        title: e.title,
        layer: category,
        location: e.description || '',
        source: 'NASA EONET',
        url: e.link,
        ...last,
        track,
        start: track[0].time,
        closed,
        sourceId,
        reportedClosure: e.closed,
      },
    ]
  })
  return { items }
}
export const natural = async () =>
  parseNatural(
    await get('https://eonet.gsfc.nasa.gov/api/v3/events?status=all&days=30'),
  )

const kinds = {
  WF: ['wildfires', 'Wildfire'],
  FL: ['floods', 'Flood'],
  DR: ['drought', 'Drought'],
  TC: ['severeStorms', 'Tropical cyclone'],
  VO: ['volcanoes', 'Volcano'],
}
export function parseAlerts(xml) {
  const $ = load(xml, { xml: true })
  const published = Date.parse($('channel > pubDate').first().text())
  if (!published) throw Error('Invalid GDACS bulletin')
  const items = []
  $('item').each((_, node) => {
    const find = (key) =>
      $(node).children(key.replace(':', '\\:')).first().text().trim()
    const tag = (key) => find('gdacs:' + key)
    const kind = tag('eventtype')
    if (!kinds[kind]) return
    const [layer, name] = kinds[kind]
    const lat = Number($(node).find('geo\\:lat').first().text()),
      lon = Number($(node).find('geo\\:long').first().text())
    const start = Date.parse(tag('fromdate')),
      through = Date.parse(tag('todate')),
      updated = Date.parse(tag('datemodified'))
    if (!validPoint(lat, lon) || !start || !updated || !tag('eventid')) return
    const current = tag('iscurrent') === 'true'
    const id = tag('eventid')
    const severity = $(node).children('gdacs\\:severity')
    const measure =
      severity.attr('value') && severity.attr('unit')
        ? Number(severity.attr('value')).toLocaleString('en-US') +
          ' ' +
          severity.attr('unit')
        : ''
    const country = tag('country')
    items.push({
      id: 'gdacs-' + kind + id,
      sourceId: id,
      layer,
      lat,
      lon,
      title: name + (country ? ' in ' + country : ''),
      location: tag('eventname') || '',
      source: 'GDACS',
      url: find('link').replace('http://', 'https://'),
      info: [tag('alertlevel') + ' alert', measure].filter(Boolean).join(' · '),
      start,
      time: start,
      updated,
      through,
      current,
      closed: current ? null : Math.max(start, through || updated),
    })
  })
  return { published, items }
}
export async function alerts() {
  const results = await Promise.allSettled(
    ['gdacs.org', 'www.gdacs.org'].map(async (host) =>
      parseAlerts(await read('https://' + host + '/xml/rss.xml')),
    ),
  )
  const latest = results
    .map((r) => r.value)
    .filter(Boolean)
    .sort((a, b) => b.published - a.published)[0]
  if (!latest) throw Error('No GDACS bulletins')
  return latest
}

import { readFileSync } from 'node:fs'
const zones = JSON.parse(readFileSync(new URL('./zones.json', import.meta.url)))
export function parseWarnings(data) {
  const items = data.features.flatMap(({ geometry, properties: p, id }) => {
    if (p.status !== 'Actual' || p.messageType === 'Cancel') return []
    const point =
      geometry?.type === 'Polygon'
        ? position({ ...geometry, date: p.sent })[0]
        : null
    const zone = p.geocode?.UGC?.map((k) => zones[k]).find(Boolean)
    const [lon, lat] = point ? [point.lon, point.lat] : zone || []
    const time = Date.parse(p.sent)
    const expires = Math.min(
      ...[p.expires, p.ends].filter(Boolean).map(Date.parse),
    )
    if (!time || !Number.isFinite(expires)) return []
    return [
      {
        id,
        title: p.event,
        source: 'NOAA NWS',
        layer: /flood/i.test(p.event) ? 'floods' : 'severeStorms',
        location: p.areaDesc,
        info: p.severity + ' · ' + p.senderName,
        time,
        currentOnly: true,
        expires,
        lat,
        lon,
        precision: point
          ? 'Warning area · approximate center'
          : zone
            ? 'First mapped forecast zone · approximate center'
            : 'Area listed without map coordinates',
        url: id,
      },
    ]
  })
  return { items, published: Date.parse(data.updated) }
}
export async function warnings() {
  return parseWarnings(
    await get(
      'https://api.weather.gov/alerts/active?status=actual&severity=Severe,Extreme',
    ),
  )
}
