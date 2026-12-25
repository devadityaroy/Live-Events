import { useState } from 'react'
import {
  ArrowUpRight,
  ExternalLink,
  MapPin,
  RotateCw,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react'
import {
  sources,
  sourceStatus,
  statusText,
  dateLabel,
  layers,
  fold,
  providers,
  nowOnly,
} from './data'
import { tours } from './tours'
import { List } from './Controls'

const boardLinks = {
  LinkedIn: 'https://www.linkedin.com/jobs/search/',
  Wellfound: 'https://wellfound.com/jobs',
  Naukri: 'https://www.naukri.com/jobs-in-india',
  SmartRecruiters: 'https://jobs.smartrecruiters.com/',
  Greenhouse: 'https://developers.greenhouse.io/job-board.html',
}
const credits = {
  'EUMETSAT / NASA': [
    'https://view.eumetsat.int/',
    'Meteosat GeoColour and Indian Ocean area imagery. Time is approximate when the service returns the nearest frame.',
  ],
  'NOAA · JMA · NASA GIBS': [
    'https://worldview.earthdata.nasa.gov/',
    'GOES GeoColor, Himawari infrared and NOAA-20 VIIRS area views. Clouds can obscure the surface.',
  ],
  'Natural Earth': [
    'https://www.naturalearthdata.com/',
    'Country outlines and land masks at 1:50m.',
  ],
  'OWID · Population density': [
    'https://ourworldindata.org/grapher/population-density',
    'Country estimates per km² of land area. Colors use 2026 density estimates, independent of the total population series.',
  ],
  'NOAA METAR': [
    'https://aviationweather.gov/data/api/',
    'Recent station reports, one per 1.5° cell.',
  ],
  'Esri · NASA FIRMS': [
    'https://www.arcgis.com/home/item.html?id=dece90af1a0242dcbf0ca36d30276aa3',
    'VIIRS active fire observations, using the satellite acquisition timestamp.',
  ],
  'INPE Queimadas': [
    'https://data.inpe.br/queimadas/portal/pages/secao_downloads/dados-abertos/',
    'Satellite heat observations from the three most recent 10-minute files.',
  ],
  'NIFC WFIGS': [
    'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0',
    'Current wildland fire incident candidates in the US.',
  ],

  'Transport for London': [
    'https://tfl.gov.uk/info-for/open-data-users/',
    'Powered by TfL Open Data. Contains OS data © Crown copyright and database rights.',
  ],
  DriveBC: [
    'https://www.drivebc.ca/cameras',
    'Highway cameras in British Columbia, Canada.',
  ],
  'Singapore LTA': [
    'https://data.gov.sg/datasets/d_6cdb6b405b25aaaacbaf7689bcc6fae0/view',
    'Traffic images from the Land Transport Authority under the Singapore Open Data Licence.',
  ],
  'NASA GIBS': [
    'https://nasa-gibs.github.io/gibs-api-docs/access-basics/',
    'Date-specific MODIS Terra true color imagery, requested on demand.',
  ],
  'Solar System Scope · NASA': [
    'https://www.solarsystemscope.com/textures/',
    'Resized satellite-derived textures under CC BY 4.0. Lighting and animation are illustrative.',
  ],
  'Fintraffic Digitraffic': [
    'https://www.digitraffic.fi/en/road-traffic/',
    'Weather camera images · Fintraffic / Digitraffic, CC BY 4.0.',
  ],
  GeoNet: [
    'https://www.geonet.org.nz/volcano/cameras',
    'Volcano images from GeoNet, New Zealand. Pins represent the volcanic area.',
  ],
  GeoNames: ['https://www.geonames.org/', 'City locations under CC BY 4.0.'],
  Countries: [
    'https://github.com/mledoze/countries',
    'Country names and approximate centers under ODbL.',
  ],
}
const stamp = (t) => dateLabel(t, true)
export function Sources({ data, items, cursor }) {
  return (
    <>
      <p>
        UTC times. Checks show when Orbital contacted each source. Reports can
        be older. Replay includes reports through your selected time. Camera,
        job, reference and current-only weather layers return at Now.
      </p>
      {!cursor.replay && (
        <section className="source latest">
          <h3>Latest reports</h3>
          <p>
            Matching events use the newest update. Regional feeds add local
            coverage. Older thermal feeds remain on standby.
          </p>
          {Object.keys(layers).map((id) => {
            const record = items.find(
              (d) =>
                d.layer === id && d.time && !['jobs', 'webcams'].includes(id),
            )
            if (!record) return null
            return (
              <small key={id}>
                <b style={{ color: layers[id][1] }}>{layers[id][0]}</b> ·{' '}
                {record.source}
                <br />
                {stamp(record.time)}
              </small>
            )
          })}
        </section>
      )}
      {Object.entries(sources).map(([key, [seconds, name, url, desc]]) => {
        const feed = data[key]
        const status = sourceStatus(key, feed)
        const standby =
          key === 'natural' &&
          !cursor.replay &&
          feed?.items &&
          !items.some((d) => d.feedKey === key)
        return (
          <div className="source" key={key}>
            <a href={url} target="_blank" rel="noreferrer">
              {name}
              <ExternalLink />
            </a>
            <small className={status === 'Connected' ? 'fresh' : 'stale'}>
              {standby ? 'Standby · ' : ''}
              {status} ·{' '}
              {seconds >= 86400 ? 'Daily' : 'Every ' + seconds / 60 + ' min'}
              {feed?.items
                ? ' · ' + feed.items.length.toLocaleString() + ' records'
                : ''}
            </small>
            <p>{desc}</p>
            {feed?.at && (
              <small>
                Checked {stamp(feed.at)}
                {feed.published ? (
                  <>
                    <br />
                    Published {stamp(feed.published)}
                  </>
                ) : feed.latest ? (
                  <>
                    <br />
                    Latest report {stamp(feed.latest)}
                  </>
                ) : null}
              </small>
            )}
            {feed?.parts?.map((p) => (
              <small key={p.name}>
                {p.name} · {p.ok ? p.count.toLocaleString() : 'Unavailable'}
                {p.active === true
                  ? ' · In use'
                  : p.active === false && p.ok
                    ? ' · Standby'
                    : ''}
                {p.latest && <> · {stamp(p.latest)}</>}
              </small>
            ))}
            {key === 'jobs' && (
              <>
                {!feed?.parts?.some((p) => p.name === 'Naukri') && (
                  <small>Naukri · External search only</small>
                )}
                <div className="links">
                  {Object.entries(boardLinks).map(([k, link]) => (
                    <a key={k} href={link} target="_blank" rel="noreferrer">
                      {k}
                      <ArrowUpRight />
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>
        )
      })}
      {Object.entries(credits).map(([key, [url, text]]) => (
        <div className="source" key={key}>
          <a href={url} target="_blank" rel="noreferrer">
            {key}
            <ExternalLink />
          </a>
          <p>{text}</p>
        </div>
      ))}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noreferrer"
      >
        CC BY 4.0
        <ExternalLink />
      </a>
    </>
  )
}
export function Catalog({ items, select, browse, data, cursor, goLive }) {
  const [term, set] = useState(''),
    [source, choose] = useState(''),
    [street, filter] = useState(false)
  const options = [
    ...new Set(items.map((d) => d.source).filter(Boolean)),
  ].sort()
  const results = items.filter(
    (d) =>
      (!source || d.source === source) &&
      (!street || d.address) &&
      (!term ||
        fold(
          [d.title, d.location, d.info, d.address, d.source].join(' '),
        ).includes(fold(term))),
  )
  const jobs = browse === 'jobs'
  const checks = (providers[browse] || []).map((key) =>
    sourceStatus(key, data[key]),
  )
  const status = checks.every((s) => s === 'Connected')
    ? 'Connected'
    : checks.includes('Checking')
      ? 'Checking'
      : checks.some((s) => s === 'Connected')
        ? 'Partial'
        : checks[0]
  return (
    <>
      {cursor.replay && nowOnly.includes(browse) && (
        <button className="link" onClick={goLive}>
          Return to Now for {layers[browse][0]}
        </button>
      )}
      <input
        className="filter"
        placeholder={
          jobs
            ? 'Role, company or location…'
            : 'Filter ' + layers[browse][0].toLowerCase() + '…'
        }
        aria-label="Filter records"
        value={term}
        onChange={(e) => set(e.target.value)}
      />
      <div className="filterRow">
        {(options.length > 1 || source) && (
          <select
            value={source}
            aria-label="Provider"
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All sources</option>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        )}
        {jobs && (
          <label>
            <input
              type="checkbox"
              checked={street}
              onChange={(e) => filter(e.target.checked)}
            />{' '}
            Street address
          </label>
        )}
      </div>
      {jobs && (
        <div className="links">
          <a
            href={
              'https://www.naukri.com/' +
              (term.trim()
                ? encodeURIComponent(
                    term.trim().toLowerCase().replace(/\s+/g, '-'),
                  ) + '-jobs'
                : 'jobs-in-india')
            }
            target="_blank"
            rel="noreferrer"
          >
            Search Naukri
            <ArrowUpRight />
          </a>
          <a
            href={boardLinks.LinkedIn + '?keywords=' + encodeURIComponent(term)}
            target="_blank"
            rel="noreferrer"
          >
            LinkedIn
            <ArrowUpRight />
          </a>
          <a href={boardLinks.Wellfound} target="_blank" rel="noreferrer">
            Wellfound
            <ArrowUpRight />
          </a>
        </div>
      )}
      <small>
        {results.length.toLocaleString()} records
        {results.length
          ? ' · ' +
            results.filter((d) => d.lat != null).length.toLocaleString() +
            ' mapped'
          : ''}
        {status ? ' · ' + status : ''}
      </small>
      {jobs && data.jobs?.parts?.some((p) => !p.ok) && (
        <small className="stale">
          Unavailable ·{' '}
          {data.jobs.parts
            .filter((p) => !p.ok)
            .map((p) => p.name)
            .join(', ')}
        </small>
      )}
      {!results.length && (
        <p>
          {cursor.replay
            ? 'This layer has no observations at this time. Select Now for current-only layers.'
            : term || source
              ? 'No matching records.'
              : status === 'Checking'
                ? 'Checking the source…'
                : 'No reports in this period. Check Data sources for coverage.'}
        </p>
      )}
      {results.length > 0 &&
        results[0].time &&
        !jobs &&
        browse !== 'webcams' && (
          <small className="leadSource">
            Latest · {results[0].source} · {stamp(results[0].time)}
          </small>
        )}
      <List items={results} select={select} key={term + source + street} />
    </>
  )
}
function Camera({ d, at }) {
  const [error, fail] = useState(false),
    [version, retry] = useState(0)
  const link = new URL(d.image)
  if (!d.time || version) link.searchParams.set('check', at + '-' + version)
  return (
    <section className="camera">
      {error ? (
        <p>Camera image unavailable.</p>
      ) : (
        <img src={link.href} alt={d.title} onError={() => fail(true)} />
      )}
      <div className="filterRow">
        <a href={d.image} target="_blank" rel="noreferrer">
          Open image
          <ExternalLink />
        </a>
        <button
          onClick={() => {
            fail(false)
            retry((n) => n + 1)
          }}
        >
          <RotateCw />
          Refresh
        </button>
      </div>
      <small>
        {(d.source === 'Transport for London'
          ? 'Powered by TfL Open Data'
          : d.source) +
          (d.time ? ' · Camera frame' : ' · Frame time unavailable')}
      </small>
    </section>
  )
}
export function LiveInfo({ record: d, data, cursor }) {
  const feed = data[d.feedKey]
  const state = sourceStatus(d.feedKey, feed)
  const status = statusText(d, cursor.replay)
  const address = [d.address, d.location].filter(Boolean).join(', ')
  return (
    <>
      {d.layer === 'webcams' && (
        <Camera d={d} at={feed?.at} key={d.image + feed?.at} />
      )}
      {d.address && <p>{d.address}</p>}
      {d.precision && <small>{d.precision}</small>}
      {d.address && (
        <a
          target="_blank"
          rel="noreferrer"
          href={
            'https://www.google.com/maps/search/?api=1&query=' +
            encodeURIComponent(address)
          }
        >
          <MapPin />
          Find work address
        </a>
      )}
      {status && (
        <div className="eventStatus">
          <i />
          {status}
        </div>
      )}
      {d.forecast && <small>Forecast for {stamp(d.forecast)}</small>}
      {d.expires && <small>Expires {stamp(d.expires)}</small>}
      {d.timeLabel ? (
        <small>{d.timeLabel}</small>
      ) : (
        d.time && (
          <small>
            {d.story
              ? 'Published'
              : ['regional', 'volcanoes'].includes(d.feedKey) ||
                  d.source === 'Greenhouse'
                ? 'Updated'
                : d.layer === 'jobs'
                  ? 'Posted'
                  : d.layer === 'quakes'
                    ? 'Origin'
                    : d.forecast
                      ? 'Model input'
                      : d.feedKey === 'aviation'
                        ? 'Valid from'
                        : d.source === 'GDACS'
                          ? 'Bulletin'
                          : 'Observed'}{' '}
            {stamp(d.time)}
          </small>
        )
      )}
      {d.layer === 'quakes' && (
        <>
          <small>
            {d.updated > cursor.end
              ? 'Later catalog revision'
              : 'Catalog update'}{' '}
            {stamp(d.updated)}
          </small>
          <p className="hint">
            USGS reports the earthquake origin and revisions. Shaking duration
            is unavailable. Rings highlight the epicenter.
          </p>
        </>
      )}
      {d.source === 'GDACS' && (
        <small>
          First reported {stamp(d.start)}
          <br />
          Event data through {stamp(d.through || d.time)}
        </small>
      )}
      {d.closed && <small>Closed {dateLabel(d.closed)}</small>}
      {d.track?.length > 1 && (
        <details>
          <summary>{d.track.length} observations</summary>
          {d.track
            .slice()
            .reverse()
            .map((g, i) => (
              <small key={i}>
                {stamp(g.time)} · {g.lat.toFixed(2)}°, {g.lon.toFixed(2)}°{' '}
                {g.info}
              </small>
            ))}
        </details>
      )}
      {d.feedKey && (
        <small className={state === 'Connected' ? '' : 'stale'}>
          {feed?.at
            ? state + ' · Checked ' + stamp(feed.at)
            : 'Saved reference · ' + data.reference?.date}
        </small>
      )}
      {d.layer === 'jobs' && d.lat == null && (
        <small>Remote or no verified map location.</small>
      )}
    </>
  )
}
export function TourControls({ tour, setTour, next, route, changeTour }) {
  return (
    <div className="tourControls">
      <select
        aria-label="Spectator tour"
        value={route}
        onChange={(e) => changeTour(e.target.value)}
      >
        {Object.entries(tours).map(([k, [name]]) => (
          <option key={k} value={k}>
            {name}
          </option>
        ))}
      </select>
      <button onClick={() => setTour(!tour)}>
        {tour ? <Pause /> : <Play />}
        {tour ? 'Pause' : 'Play'}
      </button>
      <button onClick={next}>
        Next
        <SkipForward />
      </button>
    </div>
  )
}
