import { groups, regions } from './monitorLayers'
import {
  House,
  ChartNoAxesCombined,
  Flag,
  Tv,
  Bell,
  Earth,
  Map,
  ChevronUp,
  RotateCw,
  PanelRightOpen,
} from 'lucide-react'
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
  Play,
  Pause,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { layers, resultsFor, dateLabel, day, hour, midnight } from './data'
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
                  d.story ? d.source : '',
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
export function Header({
  panel,
  open,
  select,
  data,
  items,
  history,
  alerts,
  browse,
}) {
  const [query, set] = useState(''),
    input = useRef()
  const search = panel === 'search'
  const result = useMemo(
    () => (search ? resultsFor(query, items, data.cities || []) : []),
    [query, items, data.cities, search],
  )
  const connected = ['news', 'regions', 'sectors'].some(
    (k) =>
      data[k]?.live &&
      Date.now() - data[k].at < 420000 &&
      Date.now() - data[k].latest < 10800000,
  )
  const commands = Object.keys(layers).filter(
    (k) =>
      k !== 'place' &&
      query &&
      layers[k][0].toLowerCase().includes(query.toLowerCase()),
  )
  const pages = [
    [null, 'Overview', House],
    ['signals', 'Signals', Earth],
    ['markets', 'Markets', ChartNoAxesCombined],
    ['countries', 'Countries', Flag],
    ['tv', 'Live TV', Tv],
  ]
  const links = [
    ...pages.slice(1),
    ['news', 'Live feed'],
    ['alerts', 'Alerts'],
    ['sources', 'Data sources'],
    ['settings', 'Settings'],
    ['layers', 'All layers'],
    ['predictions', 'Predictions'],
    ['supply', 'Supply chain'],
  ].filter(
    ([, name]) => query && name.toLowerCase().includes(query.toLowerCase()),
  )
  const tickers = [
    ...(data.markets?.items || []),
    ...(data.assets?.items || []),
  ].filter(
    (d) =>
      query &&
      (d.name + ' ' + d.symbol).toLowerCase().includes(query.toLowerCase()),
  )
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
      <nav>
        {pages.map(([key, label, Icon]) => (
          <button
            key={label}
            title={label}
            aria-label={label}
            aria-current={
              panel === key ||
              (!key && !['signals', 'markets', 'countries', 'tv'].includes(panel))
                ? 'page'
                : undefined
            }
            onClick={() => open(key)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="searchArea">
        <div className="search glass">
          <button title="Search" onClick={() => open('search')}>
            <Search />
          </button>
          <input
            ref={input}
            aria-label="Search places, events, news, markets and layers"
            placeholder="Search…"
            value={query}
            onFocus={() => open('search')}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (
                  links.length &&
                  links[0][1].toLowerCase() === query.toLowerCase()
                )
                  open(links[0][0])
                else if (result[0]) select(result[0])
                else if (links.length) open(links[0][0])
                else if (commands.length) browse(commands[0])
                else if (tickers.length) open('markets')
              }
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
            {links.map(([k, label]) => (
              <button className="result" key={k} onClick={() => open(k)}>
                {label}
                <ChevronRight />
              </button>
            ))}
            {commands.map((k) => (
              <button className="result" key={k} onClick={() => browse(k)}>
                Layer · {layers[k][0]}
                <ChevronRight />
              </button>
            ))}
            {tickers.map((t) => (
              <a
                className="result"
                key={t.symbol}
                target="_blank"
                rel="noreferrer"
                href={t.url}
              >
                {t.name} · {t.price} {t.currency}
              </a>
            ))}
            <h3>{query ? result.length + ' results' : 'Recent reports'}</h3>
            <List key={query} items={result} select={select} />
            {!!query &&
              !result.length &&
              !links.length &&
              !commands.length &&
              !tickers.length && (
                <p>Try a city, country, job title or event type.</p>
              )}
          </section>
        )}
      </div>
      <div className="status">
        <button
          onClick={() => open('sources')}
          title="Data sources and freshness"
          className={history || !connected ? 'stale' : ''}
        >
          <i />
          {history
            ? 'REPLAY'
            : connected
              ? 'LIVE'
              : !data.news
                ? 'SYNC'
                : 'DELAYED'}
        </button>
        <Clock />
        <button title="Alerts" className="bell" onClick={() => open('alerts')}>
          <Bell />
          {alerts > 0 && <b>{alerts}</b>}
        </button>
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
export function LayerRow({ id, enabled, toggle }) {
  const [name, color, Icon] = layers[id]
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
  enabled,
  groupToggle,
  browse,
}) {
  if (!expanded)
    return (
      <button
        className="glass collapsed"
        onClick={() => expand(true)}
        aria-label="Open data layers"
      >
        <Layers />
        <span>Map layers</span>
      </button>
    )
  return (
    <aside className="glass layers scroll">
      <button
        className="layerTitle"
        onClick={() => expand(false)}
        aria-label="Collapse data layers"
      >
        <Layers />
        Map layers
        <ChevronUp />
      </button>
      {groups.map(([name, color, Icon, ids]) => {
        const checked = ids.some((id) => enabled.includes(id))
        return (
          <div className="layer lineRow" key={name}>
            <button
              className="layerName"
              onClick={() => browse(ids[0])}
              title={'Browse ' + layers[ids[0]][0]}
            >
              <Icon color={color} />
              {name}
            </button>
            <button
              className="switchBtn"
              role="switch"
              aria-label={name}
              aria-checked={checked}
              onClick={() => groupToggle(ids, checked)}
            >
              <Switch checked={checked} />
            </button>
          </div>
        )
      })}
      <button className="more" onClick={() => open('layers')}>
        <Plus />
        All layers
      </button>
    </aside>
  )
}
export function ViewBar({ flat, project, region, move, open }) {
  return (
    <div className="viewBar">
      <div className="glass">
        <button aria-pressed={!flat} onClick={() => project(false)}>
          <Earth />
          Globe
        </button>
        <button aria-pressed={flat} onClick={() => project(true)}>
          <Map />
          Map
        </button>
      </div>
      <label className="glass">
        <select
          aria-label="Region"
          value={region}
          onChange={(e) => move(e.target.value)}
        >
          {Object.keys(regions).map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <ChevronDown />
      </label>
      <button
        className="mobileNews glass"
        title="Live feed"
        onClick={() => open('news')}
      >
        <PanelRightOpen />
      </button>
    </div>
  )
}
export function Tools({
  zoom,
  flat,
  reset,
  locate,
  fullscreen,
  toggleFull,
  spin,
  rotate,
}) {
  return (
    <div className="tools glass">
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
      {flat ? (
        <button className="circle" title="Reset map" onClick={reset}>
          <RotateCw />
        </button>
      ) : (
        <button
          className={'circle spin ' + (spin ? 'active' : '')}
          aria-pressed={spin}
          title={spin ? 'Stop rotation' : 'Rotate Earth'}
          onClick={rotate}
        >
          <RotateCw />
        </button>
      )}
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
export const maps = [
  'Satellite',
  'Night lights',
  'Daylight',
  'Atlas',
  'Orbital',
  'Sunlight',
]
export function Bottom({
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

  const options = [1, 7, 14, 30]
  const label = (t) =>
    t === max
      ? 'Now'
      : days === 1
        ? new Date(today + (t - max) * hour).toISOString().slice(11, 16)
        : dateLabel(midnight(today) + (t - max) * day)
  return (
    <>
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
                  opacity: i / 72 > progress / 100 ? 0.19 : 0.98,
                }}
              />
            ))}
          </div>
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
        <button
          className="nowBtn"
          title="Return to Now"
          onClick={() => seek(0)}
        >
          Now
        </button>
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
            {days === 1 ? '24 hours' : days + ' days'}
            <ChevronDown />
          </button>
        </div>
      </div>
    </>
  )
}
