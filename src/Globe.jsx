import { useEffect, useRef, useMemo, useLayoutEffect } from 'react'
import { radians as rad, earthRenderer } from './renderer'
import { layers } from './data'
import Markers, { projectRecords } from './Markers'
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
export const home = { lon: 17, lat: 18, zoom: 1 }
export const zoomLevel = (n) => clamp(n, 0.62, 14)
export default function Globe({
  camera,
  setCamera,
  records,
  overlay,
  mapKey,
  enabled,
  selected,
  select,
  mode,
  clouds,
  size,
  cancel,
  close,
  onInteract,
}) {
  const canvas = useRef(),
    renderer = useRef(),
    pointers = useRef(new Map()),
    drag = useRef()
  const { width, height } = size
  const mobile = width < 740
  const r =
    Math.max(
      82,
      Math.min(
        height * 0.4,
        (height - (mobile ? 220 : 141)) / 2,
        width * (mobile ? 0.467 : 0.282),
      ),
    ) * camera.zoom
  const view = {
    ...size,
    overlay,
    ...camera,
    r,
    x: width * (mobile ? 0.5 : width / height < 1.33 ? 0.54 : 0.5),
    y: height * (mobile ? (selected ? 0.34 : 0.485) : 0.473),
    tint: selected ? layers[selected.layer][1] : null,
    mode,
    clouds,
  }
  const groups = useMemo(() => {
    const map = {}
    for (const item of records) {
      if (
        (mapKey ? item.layer !== mapKey : !enabled.includes(item.layer)) ||
        item.lat == null
      )
        continue
      ;(map[item.layer] ??= []).push(item)
    }
    return [
      'aurora',
      'aviation',
      'webcams',
      'severeStorms',
      'hotspots',
      'weather',
      'drought',
      'wildfires',
      'jobs',
      'quakes',
      'air',
      'environment',
      'floods',
      'seaLakeIce',
      'volcanoes',
      'population',
      'airports',
    ].map((key) => {
      const list = map[key] || []
      if (key === 'quakes' || key === 'population' || key === 'environment')
        list.sort((a, b) => b.rank - a.rank)
      return list
    })
  }, [records, enabled, mapKey])
  const markers = projectRecords(groups, view, selected)
  useLayoutEffect(() => {
    const node = canvas.current
    renderer.current = earthRenderer(node)
    return () => renderer.current.dispose()
  }, [])
  useLayoutEffect(() => {
    renderer.current.paint(view)
  }, [width, height, r, camera, mode, clouds, view.tint, view.y, overlay])
  useEffect(() => {
    function wheel(e) {
      e.preventDefault()
      cancel()
      setCamera((c) => ({
        ...c,
        zoom: zoomLevel(c.zoom * Math.exp(-clamp(e.deltaY, -120, 120) * 0.002)),
      }))
    }
    const node = canvas.current
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [setCamera, cancel])
  function pinch() {
    const [a, b] = pointers.current.values()
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  function down(e) {
    cancel()
    onInteract()
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      moved: pointers.current.size > 1,
    }
  }
  function move(e) {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const distance = pinch()
    const dx = e.clientX - prev.x,
      dy = e.clientY - prev.y
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) > 3)
      drag.current.moved = true
    const ratio = distance ? pinch() / distance : 1
    setCamera((c) =>
      distance
        ? { ...c, zoom: zoomLevel(c.zoom * ratio) }
        : {
            ...c,
            lat: clamp(c.lat + (dy * 66) / r, -90, 90),
            lon: (c.lon - (dx * 68) / r) % 360,
          },
    )
  }
  function up(e) {
    pointers.current.delete(e.pointerId)
    if (e.type === 'pointercancel' || drag.current?.moved) return
    const u = (e.clientX - view.x) / r,
      v = (view.y - e.clientY) / r,
      z = Math.sqrt(1 - u * u - v * v)
    const pin = markers.dots.find(
      (p) => Math.hypot(p.left - e.clientX, p.top - e.clientY) < 7,
    )
    if (pin) {
      select(pin.point)
      return
    }
    if (!Number.isFinite(z) || selected) {
      close()
      return
    }
    const c = Math.cos(camera.lat * rad),
      s = Math.sin(camera.lat * rad)
    const lat = Math.asin(v * c + z * s) / rad,
      lon =
        ((Math.atan2(u, z * c - v * s) / rad + camera.lon + 540) % 360) - 180
    const target = overlay?.at(lat, lon)
    if (target) {
      select(target)
      return
    }
    select({
      lat,
      lon,
      title: 'Selected location',
      layer: 'place',
      id: 'point',
    })
  }
  return (
    <>
      <canvas
        ref={canvas}
        aria-label="Interactive Earth. Drag to rotate, scroll to zoom, select a point to explore."
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <Markers {...{ markers, view, select, selected }} />
    </>
  )
}
