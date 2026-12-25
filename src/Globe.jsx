import { sunlight } from './passes'
import { useState, useEffect, useRef, useMemo, useLayoutEffect } from 'react'
import { radians as rad, earthRenderer } from './renderer'
import { atlas, geometry } from './atlas'
import { layers } from './data'
import Markers, { projectRecords } from './Markers'
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
export const home = { lon: 22, lat: 22, zoom: 1 }
export const zoomLevel = (n) => clamp(n, 0.62, 14)
export default function Globe({
  flat,
  focused,
  camera,
  instant,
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
  const [borders, setBorders] = useState(null)
  const cameraQueue = useRef([])
  const cameraFrame = useRef(null)
  const scheduleCamera = useMemo(() => (update) => { cameraQueue.current.push(update); if (cameraFrame.current !== null) return; cameraFrame.current = requestAnimationFrame(() => { cameraFrame.current = null; const batch = cameraQueue.current.splice(0); setCamera((c) => batch.reduce((state, fn) => fn(state), c)) }) }, [setCamera])
  useEffect(() => () => { if (cameraFrame.current !== null) cancelAnimationFrame(cameraFrame.current); cameraFrame.current = null; cameraQueue.current = [] }, [])
      useEffect(() => {
    atlas()
      .then(setBorders)
      .catch(() => {})
  }, [])
  const view = {
    ...size,
    ...camera,
    sun: sunlight(instant),
    ...geometry(size, camera, flat, focused),
    overlay,
    atlas: borders,
    tint: selected ? layers[selected.layer][1] : null,
    mode,
    clouds,
  }
  const { r } = view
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
    // At world scale take a representative per cell. The full list remains
    // searchable and local zoom restores every available observation.
    const currentPlanes = new Set((map.flights || []).map((p) => p.id.slice(6)))
    if (map.globalFlights)
      map.globalFlights = map.globalFlights.filter(
        (p) => !currentPlanes.has(p.id.slice(4)),
      )
    return Object.keys(map)
      .sort((a, b) => Number(b === 'flights') - Number(a === 'flights'))
      .map((key) => {
        const list = map[key] || []
        if (key === 'quakes' || key === 'population' || key === 'environment')
          list.sort((a, b) => b.rank - a.rank)
        return list
      })
  }, [records, enabled, mapKey])
  const overview = useMemo(
    () =>
      groups.map((list) => {
        if (list.length < 120) return list
        const cells = new Set()
        return list.filter(({ lat, lon }) => {
          const hash = (Math.floor(lat / 3) + 30) * 120 + Math.floor(lon / 3)
          if (cells.has(hash)) return false
          cells.add(hash)
          return true
        })
      }),
    [groups],
  )
  const markers = useMemo(() => projectRecords(camera.zoom < 1.4 ? overview : groups, view, selected), [camera.zoom, overview, groups, selected, view.x, view.y, view.r, view.width, view.height, view.lon, view.lat, view.zoom, view.flat, view.overlay])
    useLayoutEffect(() => {
    const node = canvas.current
    renderer.current = earthRenderer(node)
    return () => renderer.current.dispose()
  }, [])
  useLayoutEffect(() => {
    renderer.current.paint(view)
  }, [
    width,
    height,
    r,
    camera,
    mode,
    clouds,
    view.tint,
    view.y,
    view.x,
    overlay,
    borders,
    flat,
    mode === 5 ? instant : 0,
  ])
  useEffect(() => {
    function wheel(e) {
      e.preventDefault()
      onInteract()
      cancel()
      scheduleCamera((c) => ({
        ...c,
        zoom: zoomLevel(c.zoom * Math.exp(-clamp(e.deltaY, -120, 120) * 0.002)),
      }))
    }
    const node = canvas.current
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [scheduleCamera, cancel])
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
    scheduleCamera((c) =>
      distance
        ? { ...c, zoom: zoomLevel(c.zoom * ratio) }
        : {
            ...c,
            lat: clamp(c.lat + (dy * (flat ? 180 : 66)) / r, -90, 90),
            lon: (c.lon - (dx * (flat ? 180 : 68)) / r) % 360,
          },
    )
  }
  function up(e) {
    pointers.current.delete(e.pointerId)
    if (e.type === 'pointercancel' || drag.current?.moved) return
    const u = (e.clientX - view.x) / r,
      v = (view.y - e.clientY) / r,
      z = flat ? 1 : Math.sqrt(1 - u * u - v * v)
    const pin = (view.zoom < 1.4 && !flat ? markers.chosen : markers.dots).find(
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
    const lat = flat ? camera.lat + v * 180 : Math.asin(v * c + z * s) / rad,
      lon =
        (((flat ? u * 180 : Math.atan2(u, z * c - v * s) / rad) +
          camera.lon +
          540) %
          360) -
        180
    if (Math.abs(lat) > 90 || Math.abs(u) > 1) return
    const code = borders?.country(lat, lon)
    const target =
      overlay?.at(lat, lon) ||
      (code &&
        records.find(
          (d) =>
            d.code === code &&
            (d.layer === 'population' || d.layer === 'place'),
        ))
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
      {!flat && camera.zoom < 1.2 && (
        <div
          className="orbits"
          style={{ left: view.x, top: view.y, width: r * 2, height: r * 2 }}
        >
          <i />
          <i />
        </div>
      )}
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
