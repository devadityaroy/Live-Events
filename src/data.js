import { marketKeys, newsKeys } from '../shared/monitors.js'
import { extraLayers, presets } from './monitorLayers.js'
import { preferred, identity } from './selection.js'
import { mapKeys } from '../shared/maps.js'
import density from './density.json' with { type: 'json' }
import { sources } from '../shared/sources.js'
export { sources }
import { useState, useEffect } from 'react'
import {
  Flame,
  Activity,
  CloudLightning,
  BriefcaseBusiness,
  Leaf,
  RadioTower,
  Wind,
  Waves,
  MountainSnow,
  Users,
  MapPin,
  Snowflake,
  Video,
  Sun,
  ThermometerSun,
  Droplets,
  Rainbow,
  Plane,
} from 'lucide-react'
export const layers = {
  ...extraLayers,
  wildfires: ['Wildfires', '#ff9417', Flame],
  quakes: ['Earthquakes', '#ffdc43', Activity],
  severeStorms: ['Severe weather', '#2ac9ff', CloudLightning],
  jobs: ['Jobs (beta)', '#ad75ff', BriefcaseBusiness],
  environment: ['Environment', '#39f4ab', Leaf],
  airports: ['Airports', '#ffb539', RadioTower],
  webcams: ['Public webcams', '#53d8ec', Video],
  weather: ['City weather', '#68bfff', Sun],
  hotspots: ['Thermal hotspots', '#ff7639', ThermometerSun],
  drought: ['Drought', '#f2c16f', Droplets],
  floods: ['Floods', '#569bff', Waves],
  volcanoes: ['Volcanoes', '#ff7350', MountainSnow],
  seaLakeIce: ['Sea ice', '#a9e2ff', Snowflake],
  air: ['Air quality', '#60ded7', Wind],
  population: ['Population', '#f986d0', Users],
  aurora: ['Aurora forecast', '#7bffc3', Rainbow],
  aviation: ['Aviation hazards', '#f6b94a', Plane],
  place: ['Location', '#ffffff', MapPin],
}
export const main = presets.Overview
export const feeds = Object.keys(sources)
export const day = 86400000
export const midnight = (time) => Math.floor(time / day) * day
export const dateLabel = (time, full = false) =>
  new Date(time).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(full
      ? {
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZoneName: 'short',
        }
      : {}),
  })
export const fold = (s) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
export function sourceStatus(key, feed, now = Date.now()) {
  if (!feed) return 'Checking'
  if (!feed.live || now - feed.at > sources[key][0] * 2200)
    return feed.items ? 'Offline' : 'Unavailable'
  if (feed.regionalOnly || feed.parts?.some((p) => !p.ok && p.active !== false))
    return 'Partial'
  const maxAge = {
    news: 3 * 3600000,
    sectors: 6 * 3600000,
    regions: 6 * 3600000,
    warnings: 6 * 60000,
    quakes: 6 * 60000,
    alerts: 3 * 3600000,
    weather: 3600000,
    air: 2 * 3600000,
    hotspots: 8 * 3600000,
    aurora: 3600000,
    ice: 10 * day,
  }
  if (
    newsKeys.includes(key) &&
    (!feed.latest || now - feed.latest > maxAge[key])
  )
    return 'Delayed'
  if (key === 'natural' && feed.latest && now - feed.latest > day * 2)
    return 'Delayed'
  if (maxAge[key] && feed.published && now - feed.published > maxAge[key])
    return 'Delayed'
  return 'Connected'
}
export function useData() {
  const [data, set] = useState({})
  useEffect(() => {
    let active = true
    const timers = new Map(),
      last = new Map(),
      running = new Set(),
      controller = new AbortController()
    async function fetchData(key) {
      if (!active || running.has(key)) return
      clearTimeout(timers.get(key))
      const remote = feeds.includes(key)
      running.add(key)
      let delay = remote ? sources[key][0] * 1000 : Infinity
      try {
        const res = await fetch(
          remote ? '/api/feed/' + key : '/' + key + '.json',
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(100000),
            ]),
            cache: remote ? 'no-store' : 'default',
          },
        )
        if (!res.ok) throw Error('Failed request')
        const raw = await res.json()
        if (remote && (!Array.isArray(raw?.items) || !Number.isFinite(raw.at)))
          throw Error('Invalid feed')
        if (active)
          set((prev) => {
            // A bundled reference can load after the current catalog. Keep both separate.
            if (remote && prev[key]?.at > raw.at) return prev
            return {
              ...prev,
              [key]: remote ? { ...raw, live: !raw.offline } : raw,
            }
          })
        if (remote)
          delay = raw.offline
            ? 30000
            : Math.max(3000, delay - (Date.now() - raw.at) + 400)
      } catch {
        delay =
          key === 'facilities' || key === 'globalFlights'
            ? delay
            : Math.min(delay, 30000)
        if (active && remote)
          set((prev) => ({
            ...prev,
            [key]:
              newsKeys.includes(key) &&
              Date.now() - prev[key]?.at < sources[key][0] * 2000
                ? { ...prev[key], offline: true, live: false }
                : { at: prev[key]?.at, live: false },
          }))
      } finally {
        last.set(key, Date.now() + delay)
        running.delete(key)
        if (active && Number.isFinite(delay))
          timers.set(
            key,
            setTimeout(() => fetchData(key), delay),
          )
      }
    }
    function refresh() {
      for (const key of [
        'reference',
        'news',
        'markets',
        'regions',
        'sectors',
        'traffic',
        'globalFlights',
        'quakes',
        'warnings',
        'cities',
        ...feeds,
      ])
        if ((last.get(key) || 0) <= Date.now()) fetchData(key)
    }
    refresh()
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      controller.abort()
      timers.forEach(clearTimeout)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return data
}
export function allRecords(data) {
  const countries = data.statistics?.items || data.reference?.countries || []
  const series = countries.flatMap((c) => {
    const row = {
      ...c,
      source: 'Our World in Data',
      url: 'https://github.com/owid/energy-data',
    }
    const metrics = ['environment', 'population'].flatMap((layer, i) => {
      const index = i ? 2 : 0
      const year = Object.keys(c.history)
        .reverse()
        .find((y) => c.history[y][index] != null)
      if (!year) return []
      const value = c.history[year][index]
      const dens = density[c.code]
      const info =
        (i
          ? 'Population ' + value.toLocaleString()
          : 'Renewable electricity ' + value.toFixed(1) + '%') +
        ' · ' +
        year
      return [
        {
          ...row,
          feedKey: 'statistics',
          layer,
          info:
            i && dens
              ? info +
                ' · ' +
                dens[0].toLocaleString() +
                ' people/km² (' +
                dens[1] +
                ')'
              : info,
          value: i ? dens?.[0] : value,
          id: layer + c.code,
          rank: c.history[year][2] || 0,
        },
      ]
    })
    return metrics.length
      ? metrics
      : [{ ...c, id: c.code, layer: 'place', history: null }]
  })

  const seen = new Set()
  return [
    ...feeds
      .filter(
        (k) => !['statistics', 'infrastructure', ...marketKeys].includes(k),
      )
      .flatMap((k) => (data[k]?.items || []).map((i) => ({ ...i, feedKey: k })))
      .filter((d) => {
        if (d.id && seen.has(d.id)) return false
        if (d.id) seen.add(d.id)
        if (!d.story) return true
        const title = fold(d.title)
        if (seen.has(title)) return false
        seen.add(title)
        return true
      })
      .map((record) =>
        Object.hasOwn(layers, record.layer)
          ? record
          : { ...record, layer: 'environment' },
      )
      .sort((a, b) => b.time - a.time),
    ...series,
    ...(data.infrastructure?.items || data.reference?.airports || []).map(
      (i) => ({ ...i, feedKey: 'infrastructure' }),
    ),
  ]
}
export function distance(a, b) {
  const rad = Math.PI / 180
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
            Math.cos(a.lat * rad) *
              Math.cos(b.lat * rad) *
              Math.sin(((a.lon - b.lon) * rad) / 2) ** 2,
        ),
      ),
    )
  )
}
export const hour = day / 24
export function timeRange(now, days, offset) {
  const short = days === 1
  const start = short ? now - day : midnight(now) - (days - 1) * day
  const end =
    offset === 0
      ? now
      : short
        ? now + offset * hour
        : midnight(now) + (offset + 1) * day - 1
  return { start, end, replay: offset !== 0 }
}
export function atTime(items, { start, end, replay }) {
  const out = []
  const include = preferred(items, end, replay)
  for (const d of items) {
    if (!include(d)) continue
    if (d.story && ((!replay && d.time < end - 7 * day) || d.time > end))
      continue
    if (!replay && d.layer === 'hotspots' && d.time < end - day) continue
    if (d.expires && d.expires <= end) continue
    if (
      d.currentOnly ||
      d.layer === 'airports' ||
      d.history ||
      d.layer === 'place'
    ) {
      if (!replay && !(d.time > end)) out.push(d)
      continue
    }
    if ((d.start ?? d.time) > end) continue
    if (d.track) {
      // Only include observations that were available at the cursor.
      const track = d.track.filter((pt) => pt.time <= end)
      const point = track.at(-1)
      if (!point || (d.closed && d.closed <= end)) continue
      out.push({ ...d, ...point, track, closed: null, reportedClosure: null })
    } else if (d.source === 'GDACS') {
      // RSS has current bulletin metadata but no version history.
      if (!replay && !d.current) continue
      if (replay && d.updated > end) continue
      if (d.closed && d.closed <= end) continue
      out.push({ ...d, time: d.updated })
    } else if (d.time >= start) out.push(d)
  }
  return out.sort((a, b) => (b.time || 0) - (a.time || 0))
}
export function statusText(d, replay = false) {
  if (d.story) return 'Published'
  if (['traffic', 'vessels', 'globalFlights', 'satellites'].includes(d.feedKey))
    return 'Position'
  if (d.layer === 'launches') return 'Scheduled'
  if (d.forecast) return 'Forecast'
  if (d.feedKey === 'regional') return 'Incident update'
  if (d.expires) return 'Active alert'
  if (d.layer === 'quakes')
    return d.status === 'reviewed'
      ? 'Reviewed'
      : d.status === 'automatic'
        ? 'Automatic report'
        : 'Reported'
  if (d.closed) return d.source === 'GDACS' ? 'Past bulletin' : 'Closed'
  if (d.source === 'GDACS') return replay ? 'Bulletin' : 'Current bulletin'
  if (d.track) return replay ? 'Reported' : 'Open at source'
  if (d.layer === 'jobs') return 'Posting'
  if (d.layer === 'webcams') return 'Public camera'
  if (d.layer === 'hotspots') return 'Observation'
  return ''
}
export function resultsFor(query, items, cities) {
  const text = fold(query)
  const words = text.split(/\s+/)
  const match = (s) => {
    const str = fold(s)
    return words.every((w) => str.includes(w))
  }
  if (!text)
    return items
      .filter((i) => i.layer === 'quakes' || i.feedKey === 'alerts')
      .slice(0, 6)
  const countries = items
    .filter(
      (i) =>
        (i.history || i.layer === 'place') &&
        (fold(i.title).startsWith(text) || fold(i.code) === text),
    )
    .filter(
      (c, i, list) => list.findIndex((item) => item.code === c.code) === i,
    )
  countries.sort(
    (a, b) => Number(fold(b.title) === text) - Number(fold(a.title) === text),
  )
  const places = []
  for (const [title, location, lat, lon, , id, alt] of cities) {
    if (
      match(title + ' ' + alt + ' ' + location) &&
      [title, alt].some((t) => fold(t).includes(words[0]))
    ) {
      places.push({
        title,
        location,
        lat,
        lon,
        id,
        layer: 'place',
        source: 'GeoNames',
        url: 'https://www.geonames.org/' + id,
      })
      if (places.length === 8) break
    }
  }
  places.sort(
    (a, b) => Number(fold(b.title) === text) - Number(fold(a.title) === text),
  )
  const records = items.filter(
    (i) =>
      !i.history &&
      i.layer !== 'place' &&
      match(
        [
          i.title,
          i.location,
          layers[i.layer]?.[0],
          i.info,
          i.source,
          i.address,
        ].join(' '),
      ),
  )
  return [...countries, ...places, ...records]
}

export function resolveSelection(choice, records) {
  if (!choice?.feedKey) return choice
  const key = identity(choice)
  return (
    records.find((d) => d.id === choice.id && d.layer === choice.layer) ||
    (key ? records.find((d) => identity(d) === key) : undefined)
  )
}
export const providers = {
  ...Object.fromEntries(Object.entries(extraLayers).map(([k, v]) => [k, v[3]])),
  quakes: ['quakes'],
  jobs: ['jobs'],
  air: ['air'],
  webcams: ['webcams'],
  floods: ['natural', 'alerts', 'warnings'],
  volcanoes: ['natural', 'alerts', 'aviation', 'volcanoes'],
  severeStorms: ['natural', 'alerts', 'warnings', 'aviation'],
  wildfires: ['natural', 'alerts', 'regional'],
  hotspots: ['hotspots'],
  environment: ['statistics'],
  population: ['statistics'],
  airports: ['infrastructure'],
  seaLakeIce: ['natural', 'ice'],
  drought: ['alerts'],
  weather: ['weather'],
  aurora: ['aurora'],
  aviation: ['aviation'],
}

export const nowOnly = [
  ...Object.keys(extraLayers).filter((k) => extraLayers[k][3] !== newsKeys),
  ...mapKeys,
  'jobs',
  'airports',
  'webcams',
  'aviation',
]
export function layerCount(id, counts, data, replay) {
  if (replay && nowOnly.includes(id)) return 'Now'
  if (counts[id]) return counts[id]
  const values = providers[id]?.map((key) => data[key]) || []
  if (values.some((d) => !d)) return '…'
  if (values.every((d) => !d.items)) return '—'
  return 0
}
