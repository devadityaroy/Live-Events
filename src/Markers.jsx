import { useLayoutEffect, useRef } from 'react'
import { colorAt } from '../shared/maps'
import { layers } from './data'
import { radians as rad } from './renderer'

function project(point, v) {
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
  const gap = Math.max(
    view.overlay ? (view.width < 740 ? 54 : 90) : view.width < 740 ? 26 : 31,
    Math.min(58, (view.r / view.zoom) * 0.135),
  )
  const queues = groups.map((list) => {
    const points = []
    for (const p of list) {
      const pin = project(p, view)
      if (pin) {
        dots.push(pin)
        if (pin.depth > 0.27) points.push(pin)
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
        chosen.push(pin)
        more = true
        break
      }
    }
  }
  return { chosen, dots, hold }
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
    for (const { left, top, point: p, depth } of dots) {
      if (view.overlay && view.zoom < 2) continue
      ctx.fillStyle = layers[p.layer][1]
      const radius = (view.width < 740 ? 1.4 : 2) * Math.min(1, depth * 2)
      ctx.globalAlpha = selected && p.layer !== selected.layer ? 0.26 : 0.9
      ctx.beginPath()
      ctx.arc(left, top, radius, 0, 2 * Math.PI)
      ctx.fill()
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
      {chosen.map(({ point: p, left, top, depth }, i) => {
        const themed = view.overlay?.key === p.layer && Number.isFinite(p.value)
        const size = themed
          ? 10
          : view.width < 740
            ? 10
            : i < 14
              ? 17
              : i < 34
                ? 13
                : 10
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
            <span />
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
