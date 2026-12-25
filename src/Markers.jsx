import { useLayoutEffect, useRef } from 'react'
import { Plane, MapPin } from 'lucide-react'
import { colorAt } from '../shared/maps'
import { layers } from './data'
import { radians as rad } from './renderer'

function project(point, v) {
  if (v.flat) {
    const left = v.x + ((((point.lon - v.lon + 900) % 360) - 180) / 180) * v.r
    const top = v.y - ((point.lat - v.lat) / 180) * v.r
    if (left >= 0 && left < v.width && top >= 0 && top < v.height)
      return { left, top, point, depth: 1 }
    return
  }
  const la = point.lat * rad,
    lo = (point.lon - v.lon) * rad,
    tilt = v.lat * rad
  const y = Math.sin(la),
    z = Math.cos(la) * Math.cos(lo)
  const depth = y * Math.sin(tilt) + z * Math.cos(tilt)
  const left = v.x + v.r * Math.cos(la) * Math.sin(lo)
  const top = v.y - v.r * (y * Math.cos(tilt) - z * Math.sin(tilt))
  if (depth < 0.12 || left < 0 || top < 0 || left > v.width || top > v.height)
    return
  return { left, top, point, depth }
}
export function projectRecords(groups, view, selected) {
  const hold = selected?.lat != null && project(selected, view)
  const chosen = hold ? [hold] : [],
    dots = []
  const gap = view.overlay
    ? 70
    : Math.max(36, (view.r / view.zoom) * (view.flat ? 0.132 : 0.29))
  const queues = groups.map((list) => {
    const points = []
    for (const p of list) {
      const pin = project(p, view)
      if (pin) {
        dots.push(pin)
        if (pin.depth > 0.32) points.push(pin)
      }
    }
    return { points, index: 0 }
  })
  // Alternate categories so a dense city or a large quake swarm cannot crowd out a whole layer.
  let more = true
  while (more) {
    more = false
    for (const q of queues) {
      while (q.index < q.points.length) {
        const pin = q.points[q.index++]
        if (
          chosen.some(
            (m) => (m.left - pin.left) ** 2 + (m.top - pin.top) ** 2 < gap ** 2,
          )
        )
          continue
        if (
          chosen.length > Math.min(90, (view.flat ? 34 : 14) * view.zoom ** 1.6)
        )
          return { chosen, dots, hold }
        if (
          ['globalFlights', 'flights', 'military', 'emergency'].includes(
            pin.point.layer,
          )
        ) {
          const { point } = pin
          const a = (point.heading || 0) * rad
          const ahead = project(
            {
              lat: point.lat + Math.cos(a),
              lon:
                point.lon +
                Math.sin(a) / Math.max(0.1, Math.cos(point.lat * rad)),
            },
            view,
          )
          pin.angle = ahead
            ? Math.atan2(ahead.left - pin.left, pin.top - ahead.top)
            : a
        }
        chosen.push(pin)
        more = true
        break
      }
    }
  }
  return { chosen, dots, hold }
}
const labels = [
  ['EUROPE', 51, 16],
  ['AFRICA', 7, 16],
  ['ASIA', 49, 88],
  ['ATLANTIC OCEAN', 10, -28],
  ['INDIAN OCEAN', -9, 78],
  ['MIDDLE EAST', 28, 47],
  ['NORTH AMERICA', 44, -105],
  ['SOUTH AMERICA', -14, -55],
  ['PACIFIC OCEAN', 10, -154],
  ['OCEANIA', -21, 142],
  ['ANTARCTICA', -82, 14],
]
function drawLabels(ctx, v, pins) {
  if (v.zoom > 2.8 || v.overlay || v.width < 550) return
  const size = Math.max(9, Math.min(13, v.r * 0.037))
  ctx.font = '600 ' + size + 'px "Inter Variable",sans-serif'
  ctx.letterSpacing = '0.23em'
  ctx.textAlign = 'center'
  ctx.shadowColor = '#000'
  ctx.shadowBlur = 4
  ctx.fillStyle = '#fff'
  for (const [name, lat, lon] of labels) {
    const p = project({ lat, lon }, v)
    if (!p || p.depth < 0.44) continue
    const parts = name.split(' '),
      w = Math.max(...parts.map((t) => ctx.measureText(t).width)) / 2
    const dy = [0, -28, 28, -48, 48].find(
      (d) =>
        !pins.some(
          (t) =>
            Math.abs(t.left - p.left) < w + 14 &&
            Math.abs(t.top - p.top - d) < (parts.length > 1 ? 25 : 18),
        ),
    )
    if (dy === undefined) continue
    ctx.globalAlpha = 0.9
    parts.forEach((t, i) =>
      ctx.fillText(t, p.left, p.top + dy + i * (size + 5)),
    )
  }
  ctx.shadowBlur = 0
}
function paths(ctx, view, dots, selected) {
  for (const { point: p } of dots) {
    if (!p.paths || (p.layer === 'satellites' && selected?.id !== p.id))
      continue
    ctx.globalAlpha =
      selected?.id === p.id ? 1 : selected?.paths?.length ? 0.12 : 0.48
    ctx.strokeStyle = layers[p.layer][1]
    ctx.lineWidth = selected?.id === p.id ? 2 : 1
    ctx.beginPath()
    for (const path of p.paths) {
      let last
      for (const [lon, lat] of path) {
        const dot = project({ lat, lon }, view)
        if (dot) {
          if (!last || Math.abs(last.left - dot.left) > view.r * 0.5)
            ctx.moveTo(dot.left, dot.top)
          else ctx.lineTo(dot.left, dot.top)
        }
        last = dot
      }
    }
    ctx.stroke()
  }
}
function Focus({ pin }) {
  const { point: p, left, top } = pin
  const [name, color, Icon] = layers[p.layer]
  const type =
    {
      wildfires: 'fire',
      hotspots: 'fire',
      volcanoes: 'fire',
      quakes: 'wave',
      severeStorms: 'storm',
      weather: 'storm',
      air: 'storm',
      aurora: 'storm',
      aviation: 'scan',
      webcams: 'scan',
      airports: 'scan',
      jobs: 'scan',
    }[p.layer] || 'wave'
  return (
    <div
      key={p.id}
      style={{ left, top, '--c': color }}
      className={'focus ' + type}
      aria-hidden="true"
    >
      <div className="field" />
      {Array.from({ length: type === 'fire' ? 16 : 3 }, (_, i) => (
        <i
          key={i}
          style={{ '--i': i, '--drift': Math.sin(i * 17) * 44 + 'px' }}
        />
      ))}
      <div className="callout">
        <Icon />
        {p.layer === 'quakes' ? 'M ' + p.rank.toFixed(1) : name}
      </div>
    </div>
  )
}
export default function Markers({ markers, view, select, selected }) {
  const canvas = useRef()
  const { chosen, dots, hold } = markers
  useLayoutEffect(() => {
    const node = canvas.current
    const s = Math.min(devicePixelRatio, 2)
    const width = Math.round(view.width * s),
      height = Math.round(view.height * s)
    if (node.width !== width || node.height !== height) {
      node.width = width
      node.height = height
    }
    const ctx = node.getContext('2d')
    ctx.setTransform(s, 0, 0, s, 0, 0)
    ctx.clearRect(0, 0, view.width, view.height)
    ctx.setLineDash([])
    paths(ctx, view, dots, selected)
    drawLabels(ctx, view, chosen)
    for (const { left: x, top: y, angle } of chosen) {
      if (angle == null) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      const len = Math.min(view.r * 0.76, 265)
      const color = ctx.createLinearGradient(0, 0, 0, len)
      color.addColorStop(0, '#caebff')
      color.addColorStop(1, '#75cdff00')
      ctx.strokeStyle = color
      ctx.globalAlpha = 0.95
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.quadraticCurveTo(0, len * 0.73, len * 0.42, len)
      ctx.stroke()
      ctx.restore()
    }
    if (selected?.track?.length > 1) {
      ctx.strokeStyle = layers[selected.layer][1]
      ctx.lineWidth = 2
      ctx.setLineDash([5, 4])
      ctx.globalAlpha = 0.9
      ctx.beginPath()
      let first = true
      for (const pt of selected.track) {
        const pos = project(pt, view)
        if (!pos) {
          first = true
          continue
        }
        if (first) ctx.moveTo(pos.left, pos.top)
        else ctx.lineTo(pos.left, pos.top)
        first = false
      }
      ctx.stroke()
    }
  }, [dots, view, selected])
  return (
    <>
      <canvas className="density" ref={canvas} aria-hidden="true" />
      {hold && <Focus pin={hold} />}
      {chosen.map(({ point: p, left, top, depth, angle }, i) => {
        const themed = view.overlay?.key === p.layer && Number.isFinite(p.value)
        const size = themed ? 10 : view.zoom > 1.5 ? 10 : 13
        const Icon = layers[p.layer]?.[2] || MapPin

        return (
          <button
            key={p.id}
            data-layer={p.layer}
            className={
              'pin ' +
              (selected?.id === p.id ? 'selected' : selected ? 'dim' : '') +
              (i < 12 ? ' signal' : '')
            }
            style={{
              left,
              top,
              '--color': themed
                ? 'rgb(' + colorAt(p.layer, p.value) + ')'
                : layers[p.layer][1],
              '--s': size + 'px',
              '--delay': -i * 0.37 + 's',
              '--depth': Math.min(depth * 2, 1),
            }}
            aria-label={p.title + ' ' + (p.location || '')}
            onClick={() => select(p)}
          >
            {angle != null ? (
              <Plane
                className="aircraft"
                fill="currentColor"
                style={{
                  transform: 'rotate(' + (angle - Math.PI / 4) + 'rad)',
                }}
              />
            ) : (
              <Icon className="marker-icon" aria-hidden="true" />
            )}
            <em>
              {p.title}
              {themed ? ' · ' + p.info : p.location ? ' · ' + p.location : ''}
            </em>
          </button>
        )
      })}
    </>
  )
}
