import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { layers, dateLabel } from './data'
import { mapKeys, scales } from '../shared/maps'
import { makeSurface } from './overlays'
export function useSurface(key, items, data) {
  const [shapes, setShapes] = useState(null)
  const nation = key === 'environment' || key === 'population'
  const need = !!key && key !== 'aurora'
  useEffect(() => {
    if (!need || shapes !== null) return
    const ac = new AbortController()
    fetch('/boundaries.json', { signal: ac.signal })
      .then((r) => r.json())
      .then(setShapes)
      .catch(() => {
        if (!ac.signal.aborted) setShapes(false)
      })
    return () => ac.abort()
  }, [need, shapes])
  const rows = useMemo(
    () =>
      key
        ? items.filter((r) => r.layer === key && Number.isFinite(r.value))
        : [],
    [key, items],
  )
  const [cache] = useState(() => new Map())
  const feed = nation
    ? data.statistics?.items || data.reference?.countries
    : data[key]?.items
  const texture = useMemo(() => {
    if (!key || !rows.length) return null
    const prior = cache.get(key)
    if (
      prior &&
      prior.feed === feed &&
      prior.shapes === shapes &&
      prior.length === rows.length
    )
      return prior.value
    const value = makeSurface(key, rows, shapes, data.aurora?.grid)
    if (value) cache.set(key, { feed, shapes, length: rows.length, value })
    return value
  }, [key, feed, shapes, rows, data.aurora, cache])
  return { texture, missing: nation && shapes === false }
}
export function ColorMaps({ mapKey, change, texture, data, missing }) {
  const scale = scales[mapKey]
  const issue =
    mapKey === 'aurora' && data.aurora?.forecast + 1800000 < Date.now()
      ? 'Waiting for the next forecast'
      : missing
        ? 'Boundary file unavailable'
        : data[mapKey]?.live === false
          ? 'Feed unavailable'
          : data[mapKey]?.items?.length === 0
            ? 'No readings available'
            : 'Loading map…'
  return (
    <aside className={'colorMaps glass ' + (mapKey ? 'withKey' : '')}>
      <div className="mapTop">
        <span>{scale?.title || 'Color maps'}</span>
        {scale && (
          <button title="Close color map" onClick={() => change(null)}>
            <X />
          </button>
        )}
      </div>
      <div className="mapOptions">
        {mapKeys.map((k) => {
          const Icon = layers[k][2]
          return (
            <button
              key={k}
              style={{ '--keyColor': layers[k][1] }}
              title={scales[k].title}
              aria-label={scales[k].title + ' map'}
              aria-pressed={mapKey === k}
              onClick={() => change(k === mapKey ? null : k)}
            >
              <Icon />
              <span>
                {
                  ['Temp', 'Air', 'People', 'Power', 'Aurora'][
                    mapKeys.indexOf(k)
                  ]
                }
              </span>
            </button>
          )
        })}
      </div>
      {scale && (
        <div className="legend">
          {texture ? (
            <>
              <div className="mapUnit">{scale.unit}</div>
              <div
                className="spectrum"
                style={{
                  background:
                    'linear-gradient(90deg,' + scale.colors.join(',') + ')',
                }}
              />
              <div className="legendTicks">
                {scale.ticks.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
              <div className="legendNote">
                {mapKey === 'aurora'
                  ? 'Forecast · ' + dateLabel(data.aurora.forecast, true)
                  : scale.note}
              </div>
            </>
          ) : (
            <div>{issue}</div>
          )}
        </div>
      )}
    </aside>
  )
}
