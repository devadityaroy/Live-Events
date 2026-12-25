import {
  canada,
  disruptions,
  economics,
  facilities,
  globalFlights,
  radiation,
  rivers,
  roads,
  space,
} from './indicators.js'
import { readCache, saveCache } from './cache.js'
import { warnings, alerts, quakes, natural } from './events.js'
import { webcams } from './cameras.js'
import { jobs } from './jobs.js'
import { regional, aviation, volcanoes, ice, aurora } from './extra.js'
import { hotspots } from './heat.js'
import { air, weather } from './conditions.js'
import { statistics, infrastructure } from './reference.js'
import { sources } from '../shared/sources.js'
import { news, sectors, regions } from './news.js'
import { markets, assetsFeed, predictions } from './markets.js'
import {
  traffic,
  vessels,
  cables,
  landings,
  outbreaks,
  satellites,
  ports,
} from './traffic.js'
import { power } from './power.js'
export const feeds = {
  news,
  markets,
  sectors,
  regions,
  assets: assetsFeed,
  predictions,
  traffic,
  vessels,
  satellites,
  outbreaks,
  cables,
  landings,
  ports,
  power,
  canada,
  disruptions,
  economics,
  facilities,
  globalFlights,
  radiation,
  rivers,
  roads,
  space,
  quakes,
  warnings,
  alerts,
  natural,
  webcams,
  weather,
  air,
  aviation,
  regional,
  aurora,
  ice,
  volcanoes,
  hotspots,
  jobs,
  statistics,
  infrastructure,
}
const cache = new Map()
const inFlight = new Map()
export function query(name) {
  if (!Object.hasOwn(feeds, name)) throw Error('Unknown source')
  const entry = cache.get(name) || readCache(name)
  if (entry) cache.set(name, entry)
  const ttl = sources[name][0] * 1000
  if (entry && Date.now() < entry.at + ttl) return Promise.resolve(entry)
  if (inFlight.has(name)) return inFlight.get(name)
  const result = feeds[name]()
    .then((data) => {
      if (!Array.isArray(data.items)) throw Error('Invalid response')
      if (
        name !== 'hotspots' &&
        data.published &&
        entry?.published > data.published
      )
        throw Error('Older upstream response')
      const latest = data.items.reduce(
        (t, i) => Math.max(t, i.updated || i.time || 0),
        0,
      )
      const value = { ...data, schema: 2, at: Date.now(), latest }
      cache.set(name, value)
      void saveCache(name, value)
      return value
    })
    .catch((error) => {
      // A failed fetch must never reset the last success time or signal a closure.
      if (entry && Date.now() - entry.at < ttl * 2)
        return { ...entry, offline: true }
      throw error
    })
    .finally(() => inFlight.delete(name))
  inFlight.set(name, result)
  return result
}
export function warmFeeds() {
  // Give hazards priority over daily reference downloads.
  Object.keys(feeds).forEach((key, i) =>
    setTimeout(
      () => query(key).catch((error) => console.warn(key, error.message)),
      i * 250,
    ),
  )
}
export function middleware(server) {
  server.middlewares.use('/api/feed', async (req, res) => {
    const name = req.url.slice(1)
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    if (!Object.hasOwn(feeds, name)) {
      res.statusCode = 404
      return res.end('{}')
    }
    try {
      res.end(JSON.stringify(await query(name)))
    } catch (err) {
      console.warn(name, err.message)
      res.statusCode = 503
      res.end('{}')
    }
  })
}
