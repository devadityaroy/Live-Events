import { nearbyPasses } from './passes'
import { Photo, Saved, Context, downloadRecords, Workspaces } from './Briefing'
import { maps } from './Controls'
import { presets } from './monitorLayers'
import Imagery, { AreaPhoto } from './Imagery'
import { useMemo, useState } from 'react'
import { X, ExternalLink, ChevronRight, ArrowLeft } from 'lucide-react'
import { LayerRow, List, Switch } from './Controls'
import { distance, layers, layerCount, dateLabel } from './data'
import { Sources, LiveInfo, Catalog, TourControls } from './Live'
function Compare({ record }) {
  const [metric, setMetric] = useState(record.layer === 'population' ? 2 : 0)
  const years = Object.keys(record.history).filter(
    (y) => record.history[y][metric] != null,
  )
  const [choice, set] = useState([])
  const from = years.includes(choice[0]) ? choice[0] : years[0],
    to = years.includes(choice[1]) ? choice[1] : years.at(-1)
  const unit = ['%', ' TWh', ''][metric]
  const val = (y) => record.history[y][metric]
  return (
    <div className="compare">
      <h3>Compare years</h3>
      <select
        value={metric}
        aria-label="Metric"
        onChange={(e) => {
          setMetric(+e.target.value)
          set([])
        }}
      >
        {[
          'Renewable share of electricity',
          'Electricity generation',
          'Population',
        ].map((m, i) => (
          <option key={i} value={i}>
            {m}
          </option>
        ))}
      </select>
      {years.length ? (
        <>
          {[from, to].map((y, i) => (
            <div key={i}>
              <div className="metric">
                <select
                  aria-label={i ? 'End year' : 'Start year'}
                  value={y}
                  onChange={(e) =>
                    set(i ? [from, e.target.value] : [e.target.value, to])
                  }
                >
                  {years.map((yr) => (
                    <option key={yr}>{yr}</option>
                  ))}
                </select>
                <strong>
                  {val(y).toLocaleString()}
                  {unit}
                </strong>
              </div>
              <div className="bar">
                <i
                  style={{
                    width:
                      (100 * val(y)) / Math.max(0.01, val(from), val(to)) + '%',
                  }}
                />
              </div>
            </div>
          ))}
          <small>
            Change{' '}
            {(val(to) - val(from)).toLocaleString('en-US', {
              signDisplay: 'exceptZero',
              maximumFractionDigits: 2,
            })}
            {metric === 0 ? ' percentage points' : unit}
          </small>
        </>
      ) : (
        <p>No observations available for this metric.</p>
      )}
    </div>
  )
}
function Passes({ target, items, select, now }) {
  const passes = useMemo(
    () => nearbyPasses(target, items, now),
    [target, items, now],
  )
  return (
    <details className="passes">
      <summary>Satellite passes · next 100 minutes</summary>
      <small>
        Approximate peak elevations above 10° at two-minute intervals. A pass
        does not guarantee visibility or imaging.
      </small>
      {!passes.length && <p>No qualifying passes in the available tracks.</p>}
      {passes.slice(0, 25).map(({ satellite, time, elevation }) => (
        <button
          key={satellite.id}
          className="result"
          onClick={() => select(satellite)}
        >
          <span>
            {satellite.title}
            <small>
              {dateLabel(time, true)} · {Math.round(elevation)}°
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </details>
  )
}
function Record({ record: d, items, select, data, cursor, brief }) {
  const [name, color, Icon] = layers[d.layer]
  const [radius, set] = useState(300)
  const nearby =
    d.lat == null
      ? []
      : items.filter(
          (i) =>
            i.time &&
            i.layer !== 'webcams' &&
            i.id !== d.id &&
            i.lat != null &&
            distance(i, d) <= radius,
        )
  return (
    <>
      <div className="category" style={{ color }}>
        <Icon />
        {name}
      </div>
      <h2>{d.title}</h2>
      {d.story && (
        <>
          <Photo item={d} />
          <Saved item={d} saved={brief.saved} save={brief.save} />
        </>
      )}
      {d.location && <p>{d.location}</p>}
      {d.info && <p>{d.info}</p>}
      {!d.story &&
        !d.history &&
        d.lat != null &&
        !['webcams', 'jobs', 'aurora'].includes(d.layer) && (
          <AreaPhoto record={d} cursor={cursor} />
        )}
      <LiveInfo record={d} data={data} cursor={cursor} />
      {d.lat != null && (
        <small>
          {Math.abs(d.lat).toFixed(3)}° {d.lat < 0 ? 'S' : 'N'} &nbsp;{' '}
          {Math.abs(d.lon).toFixed(3)}° {d.lon < 0 ? 'W' : 'E'}
        </small>
      )}

      {d.url?.startsWith('https://') && (
        <a className="recordLink" href={d.url} target="_blank" rel="noreferrer">
          {d.layer === 'jobs' ? 'View job · ' + d.source : d.source}
          <ExternalLink />
        </a>
      )}
      {d.lat != null && !cursor.replay && d.layer !== 'satellites' && (
        <Passes target={d} items={items} select={select} now={cursor.end} />
      )}
      {d.history && <Compare record={d} />}
      <Context record={d} items={items} select={select} />
      {d.lat != null && <Imagery point={d} />}
      {d.lat != null && (
        <>
          <div className="nearby">
            <h3>Local timeline</h3>
            <select
              aria-label="Search radius"
              value={radius}
              onChange={(e) => set(+e.target.value)}
            >
              {[50, 100, 300, 500, 1000, 2000].map((n) => (
                <option key={n} value={n}>
                  {n} km
                </option>
              ))}
            </select>
          </div>
          {nearby.length ? (
            <List items={nearby} select={select} />
          ) : (
            <p>
              No reports in this range. Try a wider radius or a longer period.
            </p>
          )}
        </>
      )}
    </>
  )
}
export function Panel({
  panel,
  brief,
  mode,
  setMode,
  colors,
  preset,
  startTour,
  view,
  apply,
  open,
  enabled,
  toggle,
  selected,
  items,
  select,
  data,
  clouds,
  changeClouds,
  reset,
  tour,
  route,
  changeTour,
  setTour,
  next,
  browseLayer,
  goLive,
  choice,
  cursor,
  counts,
}) {
  const [query, search] = useState('')
  const [browse, set] = useState(browseLayer)
  const title = {
    sources: 'Data sources',
    settings: 'Settings',
    layers: 'Data layers',
    detail: 'Details',
  }[panel]
  if (!title) return null
  const results = items.filter((d) => d.layer === browse)
  return (
    <aside className="detail glass">
      <div className="panelTitle">
        {browse && (
          <button onClick={() => set(null)} title="Back">
            <ArrowLeft />
          </button>
        )}
        {browse ? layers[browse][0] : title}
        <button aria-label="Close panel" onClick={() => open(null)}>
          <X />
        </button>
      </div>
      <div className="panelBody scroll" key={browse || selected?.id || panel}>
        {panel === 'detail' && selected && (
          <>
            <TourControls {...{ tour, setTour, next, route, changeTour }} />
            <Record
              {...{ data, cursor }}
              record={selected}
              brief={brief}
              items={items}
              select={select}
            />
          </>
        )}
        {panel === 'detail' && !selected && (
          <>
            <h2>
              {choice?.layer ? layers[choice.layer][0] : 'Record unavailable'}
            </h2>
            <p role="status">
              {cursor.replay
                ? 'No report at this time. Select Now to return to the latest data.'
                : data[choice?.feedKey]?.live === false
                  ? 'Source unavailable. Current status is unknown.'
                  : choice?.expires <= cursor.end
                    ? 'This alert has expired.'
                    : data[choice?.feedKey]?.items?.find(
                          (i) => i.id === choice.id,
                        )?.closed
                      ? 'Closed at source. This event has left the current view.'
                      : 'This record is no longer in the current feed or time range.'}
            </p>
            <TourControls {...{ tour, setTour, next, route, changeTour }} />
          </>
        )}
        {panel === 'sources' && <Sources {...{ data, items, cursor }} />}
        {panel === 'layers' &&
          (browse ? (
            <>
              {results.length > 0 && (
                <button
                  className="link"
                  onClick={() => downloadRecords(browse, results)}
                >
                  Export layer
                </button>
              )}
              <Catalog
                {...{ browse, data, cursor, select, goLive }}
                items={results}
                key={browse}
              />
            </>
          ) : (
            <>
              {colors}
              <button className="link" onClick={startTour}>
                Spectate events
              </button>
              <small>
                News pins show places mentioned in headlines. Flight trails
                illustrate direction. Browse each layer for sources and timing.
              </small>
              <input
                className="filter"
                aria-label="Find layer"
                placeholder="Find layer…"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {Object.keys(layers)
                .filter(
                  (id) =>
                    id !== 'place' &&
                    layers[id][0].toLowerCase().includes(query.toLowerCase()),
                )
                .map((id) => (
                  <div key={id} className="browseRow">
                    <LayerRow {...{ id, enabled, toggle }} />
                    <button
                      title={'Browse ' + layers[id][0]}
                      onClick={() => set(id)}
                    >
                      <small>
                        {layerCount(id, counts, data, cursor.replay)}
                      </small>
                      <ChevronRight />
                    </button>
                  </div>
                ))}
            </>
          ))}
        {panel === 'settings' && (
          <>
            <h3>Earth style</h3>
            <div className="chips">
              {maps.map((m, i) => (
                <button
                  key={m}
                  aria-pressed={mode === i}
                  onClick={() => setMode(i)}
                >
                  {m}
                </button>
              ))}
            </div>
            <Workspaces {...{ view, apply }} />
            <h3>Layer and news presets</h3>
            <div className="chips">
              {Object.keys(presets).map((k) => (
                <button key={k} onClick={() => preset(k)}>
                  {k}
                </button>
              ))}
            </div>
            {colors}
            <button className="link" onClick={startTour}>
              Spectate events
            </button>
            <button className="link" onClick={() => open('sources')}>
              Data sources
            </button>
            <button
              className="layer"
              role="switch"
              aria-checked={clouds}
              onClick={changeClouds}
            >
              Cloud cover
              <Switch checked={clouds} />
            </button>
            <p>
              Sunlight follows the UTC timeline. Cloud textures show a fixed
              composite.
            </p>
            <button className="link" onClick={reset}>
              Restore default view
            </button>
            <h3>Explore the globe</h3>
            <p>
              The globe uses illustrative lighting. Animated highlights show the
              selected location, not the extent of a hazard. Drag to rotate.
              Scroll or pinch to zoom. Select any point for its local timeline.
              At globe scale, pins are spaced apart. Zoom in or browse a layer
              to see more.
            </p>
            <p>
              Search for a country to compare annual statistics, or enter a job
              title, company or location. Press ⌘ K or Ctrl K to search.
            </p>
          </>
        )}
      </div>
    </aside>
  )
}
