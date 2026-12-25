import { Signals } from './Signals'
import { chokePoints } from '../shared/monitors.js'
import {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
  useEffectEvent,
} from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import './style.css'
import './dashboard.css'
import {
  useBriefing,
  Wire,
  Alerts,
  Countries,
  Channels,
  Dialog,
  useSaved,
} from './Briefing'
import { Markets, Ticker, Supply } from './Markets'
import { regions, presets } from './monitorLayers'
import { useSurface, ColorMaps } from './ColorMaps'
import { nextStop } from './tours'
import { mapKeys } from '../shared/maps'
import Globe, { home, zoomLevel } from './Globe'
import { Header, LayerPanel, Tools, Bottom, ViewBar } from './Controls'
import { Panel } from './Panels'
import {
  useData,
  main,
  layers,
  allRecords,
  atTime,
  timeRange,
  resolveSelection,
} from './data'

const getSize = () => ({ width: innerWidth, height: innerHeight })
const small = () => innerWidth < 960 || innerHeight < 580
function App() {
  const data = useData()
  const all = useMemo(() => [...allRecords(data), ...chokePoints], [data])
  const [today, setToday] = useState(Date.now)
  const [flat, project] = useSaved('flat', false)
  const [camera, setCamera] = useState(() =>
      flat ? { lat: 0, lon: 0, zoom: 1 } : home,
    ),
    frame = useRef()
  const [size, setSize] = useState(getSize)
  const [region, setRegion] = useState('Global')
  const [picked, pick] = useState(null)
  const [mode, setMode] = useSaved('mode', 4),
    [clouds, setClouds] = useState(true)
  const [enabled, setEnabled] = useSaved('layers', main),
    [expanded, expand] = useState(!small())
  const [choice, setSelected] = useState(null),
    [panel, setPanel] = useState(null)
  const [days, setDays] = useState(7),
    [offset, setOffset] = useState(0),
    [playing, setPlaying] = useState(false)
  const [fullscreen, setFull] = useState(false),
    [notice, notify] = useState('')
  const [tour, setTour] = useState(false)
  const [spin, setSpin] = useState(
    () => !flat && !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [browseLayer, setBrowseLayer] = useState(null)
  const now = Math.max(
    today,
    ...Object.values(data).map((d) => (Number.isFinite(d.at) ? d.at : 0)),
  )
  const cursor = timeRange(now, days, offset)
  const items = useMemo(
    () => atTime(all, timeRange(now, days, offset)),
    [all, now, days, offset],
  )
  const selected = useMemo(
    () => resolveSelection(choice, items),
    [choice, items],
  )
  const brief = useBriefing(items, today)
  function move(name) {
    const [lat, lon, zoom] = regions[name]
    open(null)
    setRegion(name)
    fly(
      flat && name === 'Global'
        ? { lat: 0, lon: 0, zoom: 1 }
        : { lat, lon, zoom: flat ? zoom * 1.8 : zoom },
    )
  }
  function groupToggle(ids, checked) {
    setMap(null)
    setEnabled((keys) =>
      checked
        ? keys.filter((k) => !ids.includes(k))
        : [...new Set([...keys, ...ids])],
    )
  }
  function preset(name) {
    setEnabled(presets[name])
    setMap(null)
    brief.setDesk(
      ['Overview', 'Climate'].includes(name)
        ? name === 'Overview'
          ? 'All'
          : 'Climate'
        : name,
    )
    if (cursor.replay) seek(0)
    open(null)
  }
  const [route, setRoute] = useState('world')
  const [map, setMap] = useState(null)
  const mapKey = cursor.replay
    ? null
    : selected
      ? !selected.history && mapKeys.includes(selected.layer)
        ? selected.layer
        : null
      : map
  const { texture, missing } = useSurface(mapKey, items, data)
  function changeMap(key) {
    if (key && cursor.replay) seek(0)
    if (!key && mapKey === 'aurora') fly(home)
    open(null)
    setMap(key)
    if (key === 'aurora') fly({ lat: 72, lon: -96, zoom: 1.08 })
    else if (key && (Math.abs(camera.lat) > 60 || camera.zoom > 1.35)) fly(home)
  }
  useEffect(() => {
    if (cursor.replay) return
    const expiry = all.reduce(
      (t, d) => (d.expires > now ? Math.min(t, d.expires) : t),
      Infinity,
    )
    if (!Number.isFinite(expiry)) return
    const timer = setTimeout(
      () => setToday(Date.now()),
      Math.max(1, expiry - Date.now() + 1),
    )
    return () => clearTimeout(timer)
  }, [all, now, cursor.replay])
  const counts = useMemo(
    () =>
      items.reduce((obj, d) => {
        obj[d.layer] = (obj[d.layer] || 0) + 1
        return obj
      }, {}),
    [items],
  )
  function browse(id) {
    setBrowseLayer(id)
    open('layers')
  }
  const cancel = useCallback(() => cancelAnimationFrame(frame.current), [])
  const open = useCallback((name) => {
    setPanel(name)
    setSpin(false)
    if (name !== 'layers') setBrowseLayer(null)
    setTour(false)
    if (name !== 'detail') setSelected(null)
    if (name) {
      setPlaying(false)
      if (small()) expand(false)
    }
  }, [])
  function fly(target) {
    cancel()
    const start = performance.now()
    const diff = ((target.lon - camera.lon + 900) % 360) - 180
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCamera(target)
      return
    }
    function tick(now) {
      const t = Math.min(1, (now - start) / 800)
      const f = t * t * (3 - 2 * t)
      setCamera({
        lat: camera.lat + (target.lat - camera.lat) * f,
        lon: (camera.lon + f * diff) % 360,
        zoom: camera.zoom + (target.zoom - camera.zoom) * f,
      })
      if (t < 1) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function select(point, watch = false) {
    if (point.story && !items.some((d) => d.id === point.id))
      point = { ...point, feedKey: null }
    setSelected(point)
    open('detail')
    if (watch) setTour(true)
    if (point.lat != null)
      fly({
        lat: point.lat,
        lon: point.lon,
        zoom:
          point.layer === 'aurora'
            ? 1.08
            : watch
              ? 1.6
              : Math.max(camera.zoom, 1.48),
      })
  }
  const tourIndex = useRef({})
  function next(name = route) {
    const point = nextStop(
      items,
      choice,
      name,
      map ? [map] : enabled,
      tourIndex.current,
    )
    if (point) {
      select(point, true)
      return
    }
    setTour(false)
    notify(
      cursor.replay
        ? 'No more stops in this period. Select Now for all tours.'
        : 'No more mapped stops available for this tour.',
    )
  }
  function changeTour(name) {
    setRoute(name)
    if (
      cursor.replay &&
      !['world', 'visible', 'latest', 'fire'].includes(name)
    ) {
      const point = nextStop(
        atTime(all, timeRange(now, days, 0)),
        choice,
        name,
        enabled,
        tourIndex.current,
      )
      if (point) {
        seek(0)
        select(point, true)
        return
      }
    }
    next(name)
  }
  const advance = useEffectEvent(next)
  useEffect(() => {
    if (!tour) return
    const timer = setInterval(() => advance(), 10000)
    return () => clearInterval(timer)
  }, [tour, choice?.id])
  function toggle(id) {
    if (mapKey && id !== mapKey && !mapKeys.includes(id)) {
      setMap(null)
      setEnabled((keys) => (keys.includes(id) ? keys : [...keys, id]))
      return
    }
    if (mapKeys.includes(id)) {
      if (mapKey === id) {
        setMap(null)
        setEnabled((keys) => keys.filter((k) => k !== id))
        return
      }
      if (mapKey || !enabled.includes(id)) {
        changeMap(id)
        return
      }
    }
    if (mapKey) setMap(null)

    setEnabled((keys) =>
      keys.includes(id) ? keys.filter((k) => k !== id) : [...keys, id],
    )
  }
  function seek(n) {
    setToday(Date.now())
    setOffset(n)
    setPlaying(false)
    if (panel !== 'detail') open(null)
    setTour(false)
  }
  function changeDays(n) {
    setDays(n)
    seek(0)
  }
  function play() {
    if (panel !== 'detail') open(null)
    setTour(false)
    if (!playing && offset === 0) setOffset(days === 1 ? -24 : 1 - days)
    setPlaying(!playing)
  }
  function rotate() {
    cancel()
    open(null)
    setSpin(!spin)
  }
  useEffect(() => {
    if (!spin || flat || panel) return
    let last = performance.now(),
      id
    function move(t) {
      if (t - last >= 32) {
        const deg = Math.min(100, t - last) * 0.00064
        setCamera((c) => ({ ...c, lon: (c.lon + deg / c.zoom) % 360 }))
        last = t
      }
      id = requestAnimationFrame(move)
    }
    id = requestAnimationFrame(move)
    return () => cancelAnimationFrame(id)
  }, [spin, flat, panel])
  function reset() {
    open(null)
    setRegion('Global')
    fly(flat ? { lat: 0, lon: 0, zoom: 1 } : home)
  }
  function restore() {
    open(null)
    fly(home)
    setMap(null)
    setEnabled(main)
    setMode(4)
    project(false)
    setRegion('Global')
    brief.setDesk('All')
    setClouds(true)
    changeDays(7)
    expand(!small())
  }
  function locate() {
    notify('Finding your location…')
    const fail = () => {
      notify('Location unavailable. Search for a city instead.')
      open('search')
    }
    if (!navigator.geolocation) return fail()
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        notify('')
        select({
          lat: coords.latitude,
          lon: coords.longitude,
          title: 'My location',
          id: 'me',
          layer: 'place',
        })
      },
      fail,
      { timeout: 9000 },
    )
  }
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen()
      else {
        setFull(!fullscreen)
        expand(fullscreen && !small())
      }
    } catch {
      notify('Fullscreen is unavailable in this browser.')
    }
  }
  useEffect(() => {
    const resize = () => {
      setSize(getSize())
      if (small()) expand(false)
    }
    const update = () => setFull(!!document.fullscreenElement)
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open('search')
      }
      if (e.key === 'Escape') {
        open(null)
        setPlaying(false)
        if (small()) expand(false)
      }
    }
    const id = setInterval(() => setToday(Date.now()), 15000)
    window.addEventListener('resize', resize)
    document.addEventListener('fullscreenchange', update)
    window.addEventListener('keydown', key)
    return () => {
      clearInterval(id)
      cancel()
      window.removeEventListener('keydown', key)
      window.removeEventListener('resize', resize)
      document.removeEventListener('fullscreenchange', update)
    }
  }, [cancel, open])
  useEffect(() => {
    if (!playing) return
    if (offset === 0) {
      setPlaying(false)
      return
    }
    const id = setTimeout(() => setOffset((n) => n + 1), 1200)
    return () => clearTimeout(id)
  }, [playing, offset])
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(''), 4500)
      return () => clearTimeout(id)
    }
  }, [notice])
  const titles = {
    signals: 'Signal ledger',
    supply: 'Supply chain',
    markets: 'Markets',
    countries: 'Countries',
    tv: 'Live TV',
    alerts: 'Alerts',
    predictions: 'Predictions',
  }
  const modal = titles[panel] || panel === 'news'
  const drawer = ['layers', 'detail', 'settings', 'sources'].includes(panel)
  return (
    <main
      style={{ '--accent': layers[selected?.layer]?.[1] || '#39f4bf' }}
      className={[
        fullscreen ? 'focusMode' : '',
        modal ? 'modal' : '',
        drawer ? 'drawer' : '',
        flat ? 'flat' : '',
        expanded ? 'layersOpen' : '',
      ].join(' ')}
    >
      <Globe
        instant={cursor.end}
        flat={flat}
        focused={fullscreen}
        {...{
          camera,
          setCamera,
          enabled,
          selected,
          select,
          mode,
          clouds,
          size,
          cancel,
        }}
        mapKey={mapKey}
        overlay={texture}
        records={items}
        onInteract={() => {
          setTour(false)
          setSpin(false)
        }}
        close={() => open(null)}
      />
      {((panel && panel !== 'detail') || (small() && expanded)) && (
        <div
          className="dismiss"
          onClick={() => {
            open(null)
            if (small()) expand(false)
          }}
        />
      )}
      <Header
        alerts={brief.unread}
        browse={browse}
        {...{ panel, open, select, data, items }}
        history={offset !== 0}
      />
      <ViewBar
        {...{ flat, region, move, open }}
        project={(value) => {
          project(value)
          open(null)
          setRegion('Global')
          fly(value ? { ...home, lat: 0, lon: 0 } : home)
        }}
      />
      {mapKey && !drawer && (
        <ColorMaps {...{ mapKey, texture, data, missing }} change={changeMap} />
      )}
      {!drawer && (
        <LayerPanel
          {...{ expanded, expand, open, groupToggle, browse }}
          enabled={mapKey ? [mapKey] : enabled}
        />
      )}
      <Wire
        {...{ brief, open, select, region }}
        replay={cursor.replay}
        loading={['news', 'regions', 'sectors'].some((k) => !data[k])}
        offline={['news', 'regions', 'sectors'].every(
          (k) => data[k]?.live === false,
        )}
        expanded={panel === 'news'}
      />
      <Ticker {...{ data, open, pick }} />
      {titles[panel] && (
        <Dialog title={titles[panel]} open={open} key={'dialog-' + panel}>
          {panel === 'signals' && <Signals counts={counts} browse={browse} />}
          {panel === 'alerts' && <Alerts {...{ brief, select }} />}
          {panel === 'supply' && (
            <Supply {...{ items, brief, select, browse }} />
          )}
          {panel === 'countries' && (
            <Countries items={items} stories={brief.stories} select={select} />
          )}
          {panel === 'tv' && <Channels browse={browse} />}
          {['markets', 'predictions'].includes(panel) && (
            <Markets {...{ data, picked, pick, open }} start={panel} />
          )}
        </Dialog>
      )}
      <Tools
        {...{ reset, locate, fullscreen, toggleFull, spin, rotate, flat }}
        zoom={(factor) => {
          setSpin(false)
          cancel()
          setCamera((c) => ({ ...c, zoom: zoomLevel(c.zoom * factor) }))
        }}
      />
      <Bottom
        {...{
          all,
          enabled,
          open,
          panel,
          today,
          days,
          changeDays,
          seek,
          offset,
          play,
          playing,
        }}
      />
      <Panel
        {...{ mode, setMode, brief, preset }}
        view={{
          camera,
          region,
          flat,
          mode,
          enabled,
          clouds,
          days,
          map,
          desk: brief.desk,
        }}
        apply={(d) => {
          changeDays(d.days)
          setRegion(d.region)
          project(d.flat)
          setMode(d.mode)
          setMap(d.map)
          setEnabled(d.enabled.filter((key) => layers[key]))
          setClouds(d.clouds)
          brief.setDesk(d.desk)
          fly(d.camera)
        }}
        colors={
          <ColorMaps
            {...{ mapKey, texture, data, missing }}
            change={changeMap}
          />
        }
        startTour={() => changeTour('world')}
        goLive={() => {
          setToday(Date.now())
          setOffset(0)
        }}
        next={() => next()}
        {...{ route, changeTour }}
        key={panel + (browseLayer || '')}
        {...{
          tour,
          setTour,
          browseLayer,
          choice,
          cursor,
          counts,
          panel,
          open,
          enabled: mapKey ? [mapKey] : enabled,
          toggle,
          selected,
          items,
          select,
          data,
          clouds,
        }}
        changeClouds={() => setClouds(!clouds)}
        reset={restore}
      />
      {notice && (
        <div role="status" className="notice glass">
          {notice}
        </div>
      )}
    </main>
  )
}
createRoot(document.querySelector('#root')).render(<App />)
