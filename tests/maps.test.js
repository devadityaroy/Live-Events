import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  allRecords,
  atTime,
  resolveSelection,
  day,
  timeRange,
  layerCount,
} from '../src/data.js'
import { preferred } from '../src/selection.js'
import { chooseHeat } from '../server/heat.js'
import { aviationRecords } from '../server/extra.js'
import { nextStop, tours } from '../src/tours.js'
import { colorAt, scales } from '../shared/maps.js'
const now = Date.parse('2026-12-21T09:00Z')
test('thermal feeds switch on observation time, retain recent regional coverage and reject stale files', () => {
  const parts = ['Esri VIIRS', 'FIRMS MODIS', 'INPE'].map((name) => ({
    name,
    ok: true,
  }))
  const items = parts.map(({ name }, i) => ({
    source: name,
    id: name,
    time: now - (3 - i) * 60000,
  }))
  const choose = () =>
    chooseHeat({ items, parts }, now).items.map((r) => r.source)
  assert.deepEqual(choose(), ['FIRMS MODIS', 'INPE'])
  items[0].time = now - 30000
  assert.deepEqual(choose(), ['Esri VIIRS', 'INPE'])
  items.forEach((i) => (i.time -= day))
  assert.throws(choose)
})
test('an open report follows the freshest source and drops when a closure supersedes it', () => {
  const common = { layer: 'wildfires', sourceId: '8', time: now - 40000 }
  const gd = {
    ...common,
    current: true,
    updated: now - 20000,
    source: 'GDACS',
    id: 'gd',
    feedKey: 'alerts',
  }
  const nasa = {
    ...common,
    time: now - 10000,
    source: 'NASA EONET',
    id: 'en',
    track: [{ time: now - 10000 }],
  }
  const select = () => atTime([gd, nasa], timeRange(now, 7, 0))
  assert.equal(select().length, 1)
  assert.equal(resolveSelection(gd, select()).source, 'NASA EONET')
  gd.updated = now - 5000
  assert.equal(select()[0].source, 'GDACS')
  gd.current = false
  gd.closed = now - 5000
  assert.equal(select().length, 0)
})
test('a fresher live source replaces delayed NASA reports without changing replay', () => {
  const nasa = { source: 'NASA EONET', layer: 'wildfires', time: now - 3 * day }
  const rows = [
    nasa,
    {
      source: 'GDACS',
      layer: 'wildfires',
      time: now - 3600000,
      updated: now - 10000,
    },
  ]
  assert.equal(preferred(rows, now, false)(nasa), false)
  assert.equal(preferred(rows, now, true)(nasa), true)
  assert.equal(preferred([nasa], now, false)(nasa), true)
})
test('loading and replay counts are distinct from an empty feed', () => {
  assert.equal(layerCount('weather', {}, {}, false), '…')
  assert.equal(layerCount('air', {}, { air: {} }, false), '—')
  assert.equal(layerCount('population', {}, {}, true), 'Now')
  assert.equal(layerCount('air', { air: 216 }, {}, false), 216)
})
test('country population totals are separate from density, and zero renewable share is valid', () => {
  const items = allRecords({
    statistics: { items: [{ code: 'IND', history: { 2025: [0, 4, 1000] } }] },
  })
  assert.equal(items.find((r) => r.layer === 'environment').value, 0)
  const d = items.find((r) => r.layer === 'population')
  assert.ok(d.value > 100 && d.value < 1000)
  assert.match(d.info, /1,000/)
  for (const [key, s] of Object.entries(scales)) {
    for (const [n, t] of s.ticks.entries())
      assert.deepEqual(
        colorAt(key, t),
        s.colors[n]
          .slice(1)
          .match(/../g)
          .map((v) => parseInt(v, 16)),
      )
  }
})
test('ash advisories use the correct layer, validity interval and antimeridian', () => {
  const [p] = aviationRecords({
    features: [
      {
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [179, 4],
              [-179, 4],
              [-179, 5],
              [179, 4],
            ],
          ],
        },
        properties: {
          hazard: 'VA',
          validTimeFrom: '2026-12-21T08:00Z',
          validTimeTo: '2026-12-21T10:00Z',
        },
      },
    ],
  })
  assert.equal(p.layer, 'volcanoes')
  assert.ok(Math.abs(p.lon) > 179)
  assert.equal(atTime([p], timeRange(now, 1, 0)).length, 1)
  assert.equal(atTime([p], timeRange(p.expires, 1, 0)).length, 0)
})
test('specialty routes work independently of the initial visible layers', () => {
  const rows = ['webcams', 'wildfires', 'aurora', 'seaLakeIce'].map(
    (layer, id) => ({ id, lat: 0, layer }),
  )
  const progress = {}
  const a = nextStop(rows, null, 'poles', [], progress)
  assert.equal(a.layer, 'aurora')
  assert.equal(nextStop(rows, a, 'poles', [], progress).layer, 'seaLakeIce')
  assert.equal(Object.keys(tours).length, 8)
})
