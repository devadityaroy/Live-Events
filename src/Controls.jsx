import { useState, useEffect, useMemo, useRef } from 'react'
import {
  Search,
  Settings,
  X,
  Plus,
  Minus,
  LocateFixed,
  Maximize,
  Minimize,
  Layers,
  Calendar,
  Play,
  Pause,
  ChevronDown,
  Info,
  Check,
  ChevronRight,
  Orbit,
  Rotate3D,
} from 'lucide-react'
import {
  layers,
  main,
  resultsFor,
  dateLabel,
  day,
  hour,
  midnight,
  feeds,
  sourceStatus,
  layerCount,
} from './data'
export function List({ items, select }) {
  const [count, set] = useState(30)
  return (
    <>
      {items.slice(0, count).map((d) => {
        const [name, color, Icon] = layers[d.layer]
        return (
          <button className="result" key={d.id} onClick={() => select(d)}>
            <Icon color={color} />
            <span>
              <strong>{d.title}</strong>
              <small>
                {[
                  d.layer === 'jobs' ? d.info + ' · ' + d.source : '',
                  ['weather', 'air', 'population', 'environment'].includes(
                    d.layer,
                  )
                    ? [d.location, d.info].filter(Boolean).join(' · ')
                    : d.location || (!d.time ? d.info : name),
                  d.time
                    ? dateLabel(d.time) +
                      ' ' +
                      new Date(d.time).toISOString().slice(11, 16)
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </span>
            <ChevronRight size={15} />
          </button>
        )
      })}
      {items.length > count && (
        <button className="link" onClick={() => set((n) => n + 30)}>
          Show more
        </button>
      )}
    </>
  )
}
function Clock() {
  const [now, set] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => set(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return <time>UTC {now.toISOString().slice(11, 19)}</time>
}
export function Header({ panel, open, select, data, items, history }) {
  const [query, set] = useState(''),
    input = useRef()
  const search = panel === 'search'
  const result = useMemo(
    () => (search ? resultsFor(query, items, data.cities || []) : []),
    [query, items, data.cities, search],
  )
  const issues = feeds.filter((k) => {
    const status = sourceStatus(k, data[k])
    if (
      k === 'natural' &&
      status === 'Delayed' &&
      !items.some((d) => d.feedKey === 'natural')
    )
      return false
    return status !== 'Connected'
  })
  const live = issues.length === 0
  const partial = feeds.some((k) => data[k]?.live)
  const delayed = issues.every((k) => sourceStatus(k, data[k]) === 'Delayed')
  const loading = feeds.some((k) => !data[k])
  useEffect(() => {
    if (search) input.current.focus()
    else {
      input.current.blur()
      set('')
    }
  }, [search])
  return (
    <header className={search ? 'searching' : ''}>
      <h1>
        <img src="/orbit.svg" alt="" />
        Orbital
      </h1>
      <div className="searchArea">
        <div className="search glass">
          <button title="Search" onClick={() => open('search')}>
            <Search />
          </button>
          <input
            ref={input}
            aria-label="Search places, events, jobs"
            placeholder="Search places, events, jobs..."
            value={query}
            onFocus={() => open('search')}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && result[0]) select(result[0])
            }}
          />
          {search ? (
            <button aria-label="Close search" onClick={() => open(null)}>
              <X />
            </button>
          ) : (
            <button className="key" onClick={() => open('search')}>
              ⌘ K
            </button>
          )}
        </div>
        {search && (
          <section className="glass searchList scroll">
            <h3>{query ? result.length + ' results' : 'Recent reports'}</h3>
            <List key={query} items={result} select={select} />
            {!!query && !result.length && (
              <p>Try a city, country, job title or event type.</p>
            )}
          </section>
        )}
      </div>
      <div className="status">
        <button
          onClick={() => open('sources')}
          title={
            issues.length
              ? issues
                  .map((k) => k + ' · ' + sourceStatus(k, data[k]))
                  .join(', ')
              : 'All feeds connected'
          }
          className={history || !live ? 'stale' : ''}
        >
          <i />
          {history
            ? 'REPLAY'
            : loading
              ? 'SYNC'
              : live
                ? 'LIVE'
                : delayed
                  ? 'DELAYED'
                  : partial
                    ? 'PARTIAL'
                    : data.jobs
                      ? 'OFFLINE'
                      : 'SYNC'}
        </button>
        <Clock />
        <button
          className="circle"
          aria-label="Settings"
          onClick={() => open('settings')}
        >
          <Settings />
        </button>
      </div>
    </header>
  )
}
export function Switch({ checked }) {
  return <span className={'toggle ' + (checked ? 'on' : '')} />
}
export function LayerRow({ id, enabled, toggle, browse, count }) {
  const [name, color, Icon] = layers[id]
  if (browse)
    return (
      <div className="layer lineRow">
        <button
          className="layerName"
          onClick={() => browse(id)}
          title={'Browse ' + name}
        >
          <Icon color={color} />
          {name}
          <small>
            {count >= 1000 ? (count / 1000).toFixed(1) + 'k' : count}
          </small>
        </button>
        <button
          className="switchBtn"
          role="switch"
          aria-label={name}
          aria-checked={enabled.includes(id)}
          onClick={() => toggle(id)}
        >
          <Switch checked={enabled.includes(id)} />
        </button>
      </div>
    )
  return (
    <button
      role="switch"
      aria-checked={enabled.includes(id)}
      className="layer"
      onClick={() => toggle(id)}
    >
      <Icon color={color} />
      {name}
      <Switch checked={enabled.includes(id)} />
    </button>
  )
}
export function LayerPanel({
  expanded,
  expand,
  open,
  counts,
  replay,
  next,
  data,
  ...props
}) {
  if (!expanded)
    return (
      <button
        className="glass collapsed"
        onClick={() => expand(true)}
        aria-label="Open data layers"
      >
        <Layers />
        <span>Data layers</span>
      </button>
    )
  return (
    <aside className="glass layers">
      <button
        className="layerTitle"
        onClick={() => expand(false)}
        aria-label="Collapse data layers"
      >
        <Layers />
        Data layers
        <Minus />
      </button>
      {main.map((k) => (
        <LayerRow
          key={k}
          id={k}
          count={layerCount(k, counts, data, replay)}
          {...props}
        />
      ))}
      <button className="more" onClick={() => open('layers')}>
        <Plus />
        More layers
      </button>
      <button className="tourButton" onClick={next}>
        <Orbit />
        Spectate events
        <Play fill="currentColor" />
      </button>
    </aside>
  )
}
export function Tools({
  zoom,
  reset,
  locate,
  fullscreen,
  toggleFull,
  spin,
  rotate,
}) {
  return (
    <div className="tools">
      <button
        className={'circle spin ' + (spin ? 'active' : '')}
        onClick={rotate}
        aria-pressed={spin}
        title={spin ? 'Stop rotation' : 'Rotate Earth'}
      >
        <Rotate3D />
      </button>
      <button className="compass circle" title="Reset globe" onClick={reset}>
        N<i />
      </button>
      <button className="circle" title="Zoom in" onClick={() => zoom(1.32)}>
        <Plus />
      </button>
      <button
        className="circle"
        title="Zoom out"
        onClick={() => zoom(1 / 1.32)}
      >
        <Minus />
      </button>
      <button className="circle" title="My location" onClick={locate}>
        <LocateFixed />
      </button>
      <button
        className="circle"
        title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        onClick={toggleFull}
      >
        {fullscreen ? <Minimize /> : <Maximize />}
      </button>
    </div>
  )
}
const maps = ['Satellite', 'Night lights', 'Daylight', 'Atlas']
export function Bottom({
  mode,
  all,
  enabled,
  setMode,
  open,
  panel,
  today,
  days,
  changeDays,
  seek,
  offset,
  play,
  playing,
}) {
  const max = days === 1 ? 24 : days - 1,
    value = max + offset,
    progress = (value / max) * 100
  const bars = useMemo(() => {
    const points = Array(72).fill(0)
    const start = days === 1 ? today - day : midnight(today) - (days - 1) * day
    const finish = days === 1 ? today : midnight(today) + day
    for (const d of all) {
      if (!d.time || d.currentOnly || !enabled.includes(d.layer)) continue
      const t = d.updated && d.source === 'GDACS' ? d.updated : d.time
      if (t < start || t >= finish) continue
      points[Math.floor((72 * (t - start)) / (finish - start))]++
    }
    const peak = Math.log1p(Math.max(1, ...points))
    return points.map((v) => Math.log1p(v) / peak)
  }, [all, enabled, days, today])
  const ticks = Array.from({ length: 7 }, (_, i) => Math.round((i * max) / 6))
  const options = [1, 7, 14, 30]
  const label = (t) =>
    t === max
      ? 'Now'
      : days === 1
        ? new Date(today + (t - max) * hour).toISOString().slice(11, 16)
        : dateLabel(midnight(today) + (t - max) * day)
  return (
    <>
      <div className="baseWrap">
        {panel === 'base' && (
          <div className="menu glass">
            {maps.map((map, i) => (
              <button
                key={map}
                onClick={() => {
                  setMode(i)
                  open(null)
                }}
              >
                {map}
                {i === mode && <Check />}
              </button>
            ))}
          </div>
        )}
        <button
          className="base glass"
          onClick={() => open(panel === 'base' ? null : 'base')}
        >
          <i className={mode === 1 ? 'night' : ''} />
          {maps[mode]}
          <ChevronDown />
        </button>
      </div>
      <div className="timeline glass">
        <button
          className="play"
          title={playing ? 'Pause' : 'Play timeline'}
          onClick={play}
        >
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <div className="scale" style={{ '--progress': progress + '%' }}>
          <div className="activityChart" aria-hidden="true">
            {bars.map((v, i) => (
              <i
                key={i}
                style={{
                  height: v * 100 + '%',
                  opacity: i / 72 > progress / 100 ? 0.19 : 0.68,
                }}
              />
            ))}
          </div>
          <div className="track" />
          <div className="line" />
          {ticks.map((t) => (
            <button
              className={
                t === max || ticks.indexOf(t) % 2 === 0
                  ? 'tick'
                  : 'tick extraTick'
              }
              key={t}
              onClick={() => seek(t - max)}
              style={{ left: 8.4 + (t / max) * 84.5 + '%' }}
            >
              {label(t)}
            </button>
          ))}
          <input
            aria-label="Timeline"
            aria-valuetext={label(value)}
            type="range"
            min="0"
            max={max}
            value={value}
            onChange={(e) => seek(+e.target.value - max)}
          />
          {offset !== 0 && (
            <span className="scrubLabel">
              {label(value)}
              {days === 1 ? ' UTC' : ''}
            </span>
          )}
        </div>
        <div className="period">
          {panel === 'period' && (
            <div className="menu glass">
              {options.map((o) => (
                <button key={o} onClick={() => changeDays(o)}>
                  {o === 1 ? '24 hours' : o + ' days'}
                  {o === days && <Check />}
                </button>
              ))}
            </div>
          )}
          <button
            className="periodBtn"
            onClick={() => open(panel === 'period' ? null : 'period')}
          >
            <Calendar />
            {days === 1 ? '24 hours' : days + ' days'}
            <ChevronDown />
          </button>
        </div>
      </div>
      <button className="sourcesBtn" onClick={() => open('sources')}>
        <Info />
        Data sources
      </button>
    </>
  )
}
