import test from 'node:test'
import assert from 'node:assert/strict'
import { parseNews, locateStory } from '../server/news.js'
import { aircraft } from '../server/traffic.js'
import { quote } from '../server/markets.js'
import { batch } from '../server/wire.js'
import { facilityRecords } from '../server/indicators.js'
import {
  allRecords,
  atTime,
  day,
  timeRange,
  sourceStatus,
  layers,
  providers,
} from '../src/data.js'
import { groups, presets } from '../src/monitorLayers.js'
import { sources } from '../shared/sources.js'

const now = Date.parse('2026-08-15T12:00:00Z')
const story = (title, time, url = 'https://example.org/article') =>
  `<item><title>${title}</title><pubDate>${time}</pubDate><link>${url}</link><media:thumbnail url="https://example.org/photo.jpg"/></item>`
test('news excludes dates outside the publication window, invalid links and missing dates', () => {
  const xml =
    '<rss><channel>' +
    [
      story('Protests in Japan', new Date(now - 3600000).toUTCString()),
      story('Undated', ''),
      story('Future', new Date(now + 1000).toUTCString()),
      story('Archive', new Date(now - 8 * day).toUTCString()),
      story('Invalid', new Date(now).toUTCString(), 'javascript:void(0)'),
    ].join('') +
    '</channel></rss>'
  const rows = parseNews(xml, 'Test', 'World', now)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].country, 'JPN')
  assert.equal(rows[0].layer, 'protests')
  assert.equal(rows[0].image, 'https://example.org/photo.jpg')
  assert.equal(rows[0].time, now - 3600000)
  assert.throws(() =>
    parseNews('<html>Unavailable</html>', 'Test', 'World', now),
  )
})
test('news keeps multiple countries, removes duplicates and honors replay', () => {
  const xml =
    '<feed><entry><title>India and France</title><published>2026-08-15T11:00Z</published><link rel="alternate" href="https://example.org/1"/></entry></feed>'
  const items = parseNews(xml, 'Example', 'World', now)
  assert.deepEqual(items[0].countries, ['IND', 'FRA'])
  assert.equal(locateStory('Talks resume').lat, undefined)
  const rows = allRecords({
    news: { items },
    regions: { items },
    markets: { items: [{ symbol: 'SPX' }] },
  })
  assert.equal(rows.length, 1)
  assert.equal(atTime(rows, timeRange(now, 1, -2)).length, 0)
  assert.equal(atTime(rows, timeRange(now, 1, 0)).length, 1)
  assert.equal(
    sourceStatus('news', { at: now, live: true, latest: now - day }, now),
    'Delayed',
  )
  assert.equal(
    sourceStatus('news', { at: now, live: false, items }, now),
    'Offline',
  )
})
test('a failed news provider does not mask a working one', async () => {
  const fail = async () => {
    throw Error('Unavailable')
  }
  const result = await batch([
    ['A', fail],
    ['B', async () => [{ time: now }]],
  ])
  assert.deepEqual(result.items, [{ time: now }])
  assert.equal(result.parts[0].ok, false)
  assert.equal(result.parts[1].latest, now)
  await assert.rejects(batch([['A', fail]]))
})
test('position fixes expire, are excluded from replay and require a recent valid position', () => {
  const track = { lat: 38, lon: 12, alt_baro: 38000, seen_pos: 1, hex: 'abc' }
  const fixes = aircraft({
    ac: [
      track,
      { ...track, seen_pos: 150 },
      { ...track, lat: 99 },
      { ...track, alt_baro: 'ground' },
    ],
    now,
  })
  assert.equal(fixes.length, 1)
  assert.equal(atTime(fixes, timeRange(now, 7, 0)).length, 1)
  assert.equal(atTime(fixes, timeRange(now + 180001, 7, 0)).length, 0)
  assert.equal(atTime(fixes, timeRange(now, 1, -1)).length, 0)
})
test('market changes use previous close and never synthesize missing bars', () => {
  const d = quote(
    {
      meta: {
        previousClose: 200,
        regularMarketPrice: 210,
        regularMarketTime: now / 1000,
      },
      timestamp: [1, 2, 3],
      indicators: { quote: [{ close: [200, null, 210] }] },
    },
    ['X', 'Example', 'Stocks'],
  )
  assert.equal(d.change.toFixed(2), '5.00')
  assert.deepEqual(d.series, [
    [1000, 200],
    [3000, 210],
  ])
  assert.equal(d.time, now)
})
test('facilities project public reference fields and drop missing coordinates', () => {
  const rows = facilityRecords({
    data: [
      {
        status: 'ok',
        id: 2,
        name: 'Hub',
        latitude: 5,
        longitude: 7,
        sales_email: 'removed',
      },
      { status: 'ok' },
    ],
  }).items
  assert.equal(rows.length, 1)
  assert.equal(rows[0].sales_email, undefined)
})
test('all monitoring layers, group switches and presets refer to registered providers', () => {
  for (const [key] of Object.entries(layers)) {
    if (key === 'place') continue
    assert.ok(providers[key], key)
    for (const id of providers[key]) assert.ok(sources[id], id)
  }
  for (const key of [
    ...Object.values(presets),
    ...groups.map((g) => g[3]),
  ].flat())
    assert.ok(layers[key], key)
})
import { nearbyPasses, sunlight } from '../src/passes.js'
test('satellite pass sampling ignores the past and points below the horizon', () => {
  const track = {
    time: now - 120000,
    layer: 'satellites',
    paths: [
      [
        [0, 0, 450],
        [178, 0, 450],
        [1, 0, 450],
      ],
    ],
  }
  const passes = nearbyPasses({ lat: 0, lon: 0 }, [track], now)
  assert.equal(passes.length, 1)
  assert.equal(passes[0].time, now + 120000)
  assert.ok(passes[0].elevation > 60)
})
test('sunlight moves along the equator near the March equinox', () => {
  const [lon, lat] = sunlight(Date.parse('2026-03-20T12:00Z'))
  assert.ok(Math.abs(lat) < 0.02)
  assert.ok(Math.cos(lon) > 0.99)
})
