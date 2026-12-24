import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  allRecords,
  atTime,
  day,
  hour,
  distance,
  resolveSelection,
  timeRange,
  resultsFor,
  sourceStatus,
} from '../src/data.js'
import {
  parseQuakes,
  parseNatural,
  parseAlerts,
  parseWarnings,
} from '../server/events.js'
import { publicJobs, locate } from '../server/jobs.js'
import { sources } from '../shared/sources.js'
import { feeds } from '../server/feeds.js'
const reference = JSON.parse(
  readFileSync(new URL('../public/reference.json', import.meta.url)),
)
const cities = JSON.parse(
  readFileSync(new URL('../public/cities.json', import.meta.url)),
)
const now = Date.parse('2026-08-15T10:30Z')
const recent = timeRange(now, 7, 0)
test('every polling schedule corresponds to a server source', () => {
  assert.deepEqual(Object.keys(feeds).sort(), Object.keys(sources).sort())
})
test('UTC day cursor excludes future reports and current-only layers', () => {
  const early = { time: now - 2 * day },
    late = { time: now },
    station = { currentOnly: true },
    country = { history: {} }
  const records = [early, late, station, country]
  assert.deepEqual(atTime(records, timeRange(now, 7, -1)), [early])
  assert.deepEqual(atTime(records, recent), [late, early, station, country])
  assert.deepEqual(atTime([early], timeRange(now, 1, 0)), [])
  assert.equal(timeRange(now, 1, -4).end, now - 4 * hour)
})
test('revision replaces an open earthquake in place and deletion clears selection', () => {
  function catalog(status, mag) {
    const result = parseQuakes({
      metadata: { generated: now },
      features: [
        {
          id: 'eq',
          geometry: { coordinates: [10, 20, 3] },
          properties: {
            type: 'earthquake',
            status,
            mag,
            time: now - 5,
            updated: now,
          },
        },
      ],
    })
    return atTime(allRecords({ quakes: result }), recent)
  }
  const [point] = catalog('automatic', 3)
  const next = resolveSelection(point, catalog('reviewed', 3.4))
  assert.equal(next.title, 'M 3.4 earthquake')
  assert.equal(next.status, 'reviewed')
  assert.equal(next.closed, undefined)
  assert.equal(resolveSelection(point, catalog('deleted', 3.4)), undefined)
})
test('replay uses preceding storm position, masks future path and removes closed events', () => {
  const { items } = parseNatural({
    events: [
      {
        id: 'test',
        categories: [{ id: 'severeStorms' }],
        closed: '2026-08-15T09:00Z',
        geometry: [
          { date: '2026-08-15T01:00Z', coordinates: [1, 2] },
          { date: '2026-08-15T05:00Z', coordinates: [3, 4] },
        ],
      },
    ],
  })
  const [before] = atTime(items, timeRange(now, 1, -7))
  assert.equal(before.lat, 2)
  assert.equal(before.track.length, 1)
  assert.equal(before.closed, null)
  assert.equal(atTime(items, timeRange(now, 1, -3))[0].lat, 4)
  assert.deepEqual(atTime(items, recent), [])
})
test('severe warning expires exactly at provider deadline', () => {
  const { items } = parseWarnings({
    features: [
      {
        properties: {
          event: 'Flood Warning',
          status: 'Actual',
          expires: '2026-08-15T10:30Z',
          sent: '2026-08-15T07:30Z',
          geocode: { UGC: ['ALZ019'] },
        },
      },
    ],
  })
  assert.equal(atTime(items, { ...recent, end: now - 1 }).length, 1)
  assert.equal(atTime(items, recent).length, 0)
})
test('unavailable and delayed providers are never green', () => {
  assert.equal(
    sourceStatus('quakes', { at: now, live: true, published: now - hour }, now),
    'Delayed',
  )
  assert.equal(
    sourceStatus('jobs', { at: now, live: true, parts: [{ ok: false }] }, now),
    'Partial',
  )
  assert.equal(sourceStatus('alerts', { live: false }), 'Unavailable')
})
test('GDACS wildfire uses bulletin status and fires shared with EONET are counted once', () => {
  const alerts = parseAlerts(
    '<rss><channel><pubDate>2026-08-15T10:00Z</pubDate><item><gdacs:eventid>123</gdacs:eventid><gdacs:eventtype>WF</gdacs:eventtype><gdacs:fromdate>2026-08-15T07:30Z</gdacs:fromdate><gdacs:datemodified>2026-08-15T08:00Z</gdacs:datemodified><gdacs:iscurrent>true</gdacs:iscurrent><geo:lat>3</geo:lat><geo:long>10</geo:long></item></channel></rss>',
  )
  const list = atTime(
    allRecords({
      alerts,
      natural: {
        items: [
          {
            layer: 'wildfires',
            sourceId: '123',
            time: now - 5,
            source: 'NASA EONET',
          },
        ],
      },
    }),
    recent,
  )
  assert.equal(list.length, 1)
  assert.equal(list[0].lat, 3)
  assert.equal(list[0].source, 'GDACS')
})
test('location radius wraps across the antimeridian', () =>
  assert.ok(
    Math.abs(
      distance({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 }) - 111.2,
    ) < 0.1,
  ))
test('country comparison, accent-insensitive city search and board names', () => {
  const items = allRecords({
    reference,
    jobs: {
      items: [{ id: 'x', title: 'Designer', source: 'Example', layer: 'jobs' }],
    },
  })
  assert.ok(resultsFor('France', items, cities)[0].history['2010'][0] > 0)
  assert.equal(resultsFor('sao paulo', items, cities)[0].title, 'São Paulo')
  assert.equal(resultsFor('Example', items, cities)[0].title, 'Designer')
})
test('job parser strips tracking, rejects unavailable pages and skips remote pins', () => {
  assert.equal(locate('Remote, London'), undefined)
  assert.equal(locate('Paris', 'Canada'), undefined)
  const [role] = publicJobs(
    '<div class="base-card"><a class="base-card__full-link" href="https://in.linkedin.com/jobs/view/business-123456789?x=abc"></a><h3>Example</h3><h4>Example Co</h4><span class="job-search-card__location">Noida, India</span><time datetime="2026-06-02"></time></div>',
    'LinkedIn',
    'India',
  )
  assert.equal(role.url, 'https://in.linkedin.com/jobs/view/business-123456789')
  assert.ok(role.lat && role.precision.includes('approximate'))
  assert.throws(() => publicJobs('<body>Denied</body>', 'Wellfound', 'India'))
})
