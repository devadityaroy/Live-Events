import { useState, useMemo, useEffect } from 'react'
import {
  Radio,
  SlidersHorizontal,
  ChevronDown,
  ArrowRight,
  Bookmark,
  ExternalLink,
  Download,
  X,
  Plus,
  Star,
  ArrowUpRight,
} from 'lucide-react'
import { day, layers, fold, dateLabel } from './data'
import { regions } from './monitorLayers'
import { List } from './Controls'

export function useSaved(key, initial) {
  const storage = 'orbital.v2.' + key
  const [value, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storage)) ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify(value))
    } catch {}
  }, [value, storage])
  return [value, set]
}
export function downloadRecords(name, rows) {
  const href = URL.createObjectURL(
    new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = href
  a.download = 'orbital-' + name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
export function age(time, now = Date.now()) {
  const mins = Math.max(0, Math.floor((now - time) / 60000))
  return mins < 1
    ? 'Just now'
    : mins < 60
      ? mins + ' min ago'
      : mins < 1440
        ? Math.floor(mins / 60) + 'h ago'
        : Math.floor(mins / 1440) + 'd ago'
}
export function inRegion(d, r) {
  if (!r || r === 'Global' || d.region === r) return true
  if (d.lat == null) return false
  const { lat: y, lon: x } = d
  return {
    Europe: x > -25 && x < 46 && y > 35,
    Asia: x > 55 && y > -11,
    'Middle East': x > 30 && x < 65 && y > 12 && y < 43,
    Africa: x > -20 && x < 52 && y > -36 && y < 36,
    Americas: x < -30 && x > -174,
    'Latin America': x < -30 && x > -120 && y < 30,
    'United States': d.country === 'USA',
    Oceania: (x > 110 || x < -165) && y < -10,
  }[r]
}
export function matchesRule(d, r) {
  const text = fold(
    [d.title, d.location, d.source, d.desk, layers[d.layer]?.[0]].join(' '),
  )
  return r.length <= 3
    ? text.split(/[^a-z0-9]+/).includes(fold(r))
    : text.includes(fold(r))
}
const desks = [
  'All',
  'World',
  'Tech',
  'Finance',
  'Commodities',
  'Energy',
  'Good news',
  'Climate',
  'Supply chain',
  'Defense',
  'Economy',
  'Cyber',
  'Health',
  'Protests',
  'Sanctions',
  'Displacement',
  'Maritime',
  'Outages',
  'Saved',
]
export function Photo({ item }) {
  const [failed, fail] = useState(false)
  if (!item.image || failed || item.source === 'CBC') return null
  return (
    <img
      alt=""
      loading="lazy"
      src={item.image}
      referrerPolicy="no-referrer"
      onError={() => fail(true)}
    />
  )
}
export function Story({ item: d, select, today }) {
  const color = layers[d.layer][1]
  return (
    <button className="story" onClick={() => select(d)}>
      <span>
        <small title={dateLabel(d.time, true)}>
          <i style={{ background: color }} />
          {d.source}
          <b>·</b>
          {age(d.time, today)}
        </small>
        <strong>{d.title}</strong>
      </span>
      <Photo item={d} />
    </button>
  )
}
export function Saved({ item, saved, save }) {
  const exists = saved.some((d) => d.id === item.id)
  return (
    <button
      className="link"
      onClick={() =>
        save(
          exists
            ? saved.filter((d) => d.id !== item.id)
            : [item, ...saved].slice(0, 250),
        )
      }
    >
      <Bookmark fill={exists ? 'currentColor' : 'none'} />
      {exists ? 'Saved · Remove' : 'Save story'}
    </button>
  )
}
export function useBriefing(items, today) {
  const stories = useMemo(() => items.filter((d) => d.story), [items])
  const [desk, setDesk] = useState('All'),
    [saved, save] = useSaved('saved', []),
    [rules, setRules] = useSaved('alerts', []),
    [read, markRead] = useSaved('lastRead', 0)
  const alerts = useMemo(
    () => stories.filter((d) => rules.some((r) => matchesRule(d, r))),
    [stories, rules],
  )
  const unread = useMemo(
    () => alerts.filter((d) => d.time > read).length,
    [read, alerts],
  )
  return {
    desk,
    setDesk,
    stories,
    today,
    saved,
    save,
    rules,
    setRules,
    alerts,
    unread,
    markRead,
  }
}
export function Wire({
  brief,
  open,
  select,
  expanded,
  region,
  loading,
  replay,
  offline,
}) {
  const { desk, setDesk, stories, today, saved } = brief
  const [filters, show] = useState(false),
    [q, search] = useState(''),
    [source, choose] = useState(''),
    [hours, range] = useState(168),
    [count, setCount] = useState(35),
    [area, zone] = useState(region)
  useEffect(() => zone(region), [region])
  useEffect(() => show(false), [expanded])
  useEffect(() => setCount(35), [desk, q, source, hours, area])
  const list = useMemo(() => {
    const rows = desk === 'Saved' ? saved : stories
    const filtered = rows.filter(
      (d) =>
        (desk === 'Saved' ||
          ((desk === 'All' ||
            d.desk === desk ||
            d.layer === desk.toLowerCase()) &&
            (replay || today - d.time <= hours * 3600000) &&
            inRegion(d, area))) &&
        (!source || source === d.source) &&
        (!q || matchesRule(d, q)),
    )
    if (expanded || q || source || desk === 'Saved') return filtered
    // A photo edition of the wire with source diversity. The expanded feed
    // always shows every story in strict publication order.
    const seen = new Set(),
      top = []
    for (const d of filtered) {
      if (!d.image || seen.has(d.source) || (!replay && today - d.time > day))
        continue
      seen.add(d.source)
      top.push(d)
      if (top.length === 8) break
    }
    return [...top, ...filtered.filter((d) => !top.includes(d))]
  }, [desk, stories, saved, area, source, q, hours, today, replay, expanded])
  const publishers = useMemo(
    () => [...new Set(stories.map((d) => d.source))].sort(),
    [stories],
  )
  const extra = !desks.slice(0, 4).includes(desk)
  return (
    <aside className={'wire glass ' + (expanded ? 'expanded' : '')}>
      <div className="wireHead">
        <Radio />
        {desk === 'Saved'
          ? 'Saved'
          : replay
            ? 'Replay'
            : offline
              ? 'Cached news'
              : 'Live feed'}
        <button
          title="Filter news"
          aria-pressed={expanded ? !filters : filters}
          onClick={() => show(!filters)}
        >
          <SlidersHorizontal />
        </button>
        {expanded && (
          <>
            <button
              title="Export news"
              onClick={() => downloadRecords('news', list)}
            >
              <Download />
            </button>
            <button title="Close news" onClick={() => open(null)}>
              <X />
            </button>
          </>
        )}
      </div>
      <div className="wireTabs">
        {desks.slice(0, 4).map((k) => (
          <button key={k} aria-pressed={desk === k} onClick={() => setDesk(k)}>
            {k}
          </button>
        ))}
        <label className={extra ? 'active' : ''}>
          {extra ? desk : 'More'}
          <ChevronDown />
          <select
            aria-label="More news topics"
            value={extra ? desk : ''}
            onChange={(e) => setDesk(e.target.value)}
          >
            <option value="" disabled>
              More topics
            </option>
            {desks.slice(4).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      </div>
      {(expanded ? !filters : filters) && (
        <div className="wireFilters">
          <input
            placeholder="Filter headlines…"
            aria-label="Filter headlines"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Publisher"
            value={source}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All publishers</option>
            {publishers.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label="Feed region"
            value={area}
            onChange={(e) => zone(e.target.value)}
          >
            {Object.keys(regions).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {!replay && (
            <select
              aria-label="Published within"
              value={hours}
              onChange={(e) => range(+e.target.value)}
            >
              {[1, 6, 12, 24, 48, 168].map((n) => (
                <option key={n} value={n}>
                  {n === 168 ? '7 days' : 'Last ' + n + 'h'}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => {
              zone('Global')
              range(168)
              choose('')
              search('')
              setDesk('All')
            }}
          >
            Reset
          </button>
        </div>
      )}
      <div className="wireList scroll" key={desk + area + source + hours + q}>
        {list.slice(0, count).map((d) => (
          <Story key={d.id} item={d} {...{ select, today }} />
        ))}
        {!list.length && (
          <p>
            {desk === 'Saved'
              ? 'Save a story from its detail panel to read it here.'
              : loading
                ? 'Checking publishers…'
                : offline
                  ? 'News feeds unavailable. Retrying automatically.'
                  : 'No headlines match these filters.'}
          </p>
        )}
        {count < list.length && (
          <button className="link" onClick={() => setCount((n) => n + 35)}>
            Show more
          </button>
        )}
      </div>
      {!expanded && (
        <button className="allNews" onClick={() => open('news')}>
          View all news
          <ArrowRight />
        </button>
      )}
    </aside>
  )
}
export function Dialog({ title, open, children }) {
  return (
    <section className="desk glass" role="dialog" aria-label={title}>
      <div className="panelTitle">
        {title}
        <button onClick={() => open(null)} aria-label="Close panel">
          <X />
        </button>
      </div>
      <div className="scroll deskBody">{children}</div>
    </section>
  )
}
export function Alerts({ brief, select }) {
  const { rules, setRules, alerts, today, markRead } = brief
  const [term, set] = useState('')
  return (
    <>
      <p>
        Follow a country, topic or publisher. The bell counts new matching
        headlines while Orbital is open. Your watchlist stays in this browser.
      </p>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault()
          if (term.trim() && !rules.some((r) => fold(r) === fold(term))) {
            setRules([...rules, term.trim()])
            set('')
          }
        }}
      >
        <input
          aria-label="Keyword"
          required
          placeholder="e.g. Taiwan, gold, shipping"
          value={term}
          onChange={(e) => set(e.target.value)}
        />
        <button className="action">
          <Plus />
          Add alert
        </button>
      </form>
      <div className="chips">
        {rules.map((k) => (
          <button
            key={k}
            onClick={() => setRules(rules.filter((v) => v !== k))}
          >
            {k}
            <X />
          </button>
        ))}
      </div>
      <h3>{alerts.length} matching stories</h3>
      {alerts.length > 0 && (
        <button className="link" onClick={() => markRead(Date.now())}>
          {brief.unread ? 'Mark all as read' : 'All caught up'}
        </button>
      )}
      {alerts.slice(0, 100).map((d) => (
        <Story key={d.id} item={d} {...{ select, today }} />
      ))}
    </>
  )
}
export function Workspaces({ view, apply }) {
  const [saved, save] = useSaved('views', [])
  const [name, setName] = useState('')
  return (
    <>
      <h3>Saved views</h3>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault()
          const title = name.trim()
          if (!title) return
          save(
            [
              { ...view, title },
              ...saved.filter((d) => d.title !== title),
            ].slice(0, 20),
          )
          setName('')
        }}
      >
        <input
          required
          value={name}
          placeholder="View name"
          maxLength={38}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="action">
          {saved.some((d) => d.title === name.trim()) ? 'Update' : 'Save'}
        </button>
      </form>
      {saved.map((d) => (
        <div className="countryRow" key={d.title}>
          <button
            title={'Delete view ' + d.title}
            onClick={() => save(saved.filter((v) => v !== d))}
          >
            <X />
          </button>
          <button onClick={() => apply(d)}>
            <strong>{d.title}</strong>
            <ArrowUpRight />
          </button>
        </div>
      ))}
    </>
  )
}
const riskLayers = [
  'conflict',
  'protests',
  'displacement',
  'disasters',
  'outages',
  'sanctions',
  'cyber',
  'health',
]
export function Countries({ items, stories, select }) {
  const [query, set] = useState(''),
    [stars, pin] = useSaved('countries', []),
    [sort, order] = useState('Activity')
  const metrics = {
    'Political stability': 'stability',
    'Government effectiveness': 'resilience',
    GDP: 'gdp',
    Inflation: 'inflation',
    'GDP growth': 'growth',
    Trade: 'trade',
    'Military spending': 'defense',
  }
  const key = metrics[sort]
  const rows = useMemo(() => {
    const values = new Map(
      items.filter((i) => i.layer === key).map((d) => [d.country, d]),
    )
    const seen = new Set()
    return items
      .filter(
        (d) =>
          (d.history || d.layer === 'place') &&
          d.code &&
          !seen.has(d.code) &&
          seen.add(d.code),
      )
      .map((record) => {
        const news = stories.filter((d) => d.countries?.includes(record.code))
        const hits = news.filter((d) => riskLayers.includes(d.layer))
        return {
          record,
          news,
          hits,
          metric: values.get(record.code),
          star: stars.includes(record.code),
        }
      })
      .sort(
        (a, b) =>
          Number(b.star) - Number(a.star) ||
          (key
            ? (b.metric?.value ?? -Infinity) - (a.metric?.value ?? -Infinity)
            : 0) ||
          (sort === 'Activity'
            ? b.hits.length - a.hits.length
            : sort === 'Headlines'
              ? b.news.length - a.news.length
              : 0) ||
          a.record.title.localeCompare(b.record.title),
      )
  }, [items, stories, stars, sort, key])
  const max = Math.max(1, ...rows.map((r) => r.hits.length))
  return (
    <>
      {key ? (
        <p>
          World Bank · Latest available annual {sort.toLowerCase()} figures. The
          year is shown for each observation. Higher governance scores indicate
          stronger performance.
        </p>
      ) : (
        <p>
          Compare mentions across the selected period. Activity counts articles
          about conflict, protests, displacement, disasters, outages, sanctions,
          cyber or health. Coverage varies by publisher.
        </p>
      )}
      <div className="filters">
        <input
          placeholder="Find a country…"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
        <select
          aria-label="Rank by"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {['Activity', 'Headlines', 'Name', ...Object.keys(metrics)].map(
            (k) => (
              <option key={k}>{k}</option>
            ),
          )}
        </select>
      </div>
      {!rows.length && <p>Country profiles are available at Now.</p>}
      {rows
        .filter(({ record: r }) =>
          fold(r.title + ' ' + r.code).includes(fold(query)),
        )
        .map(({ record: r, star, news, hits, metric }) => (
          <div className="countryRow" key={r.code}>
            <button
              title={star ? 'Unpin ' + r.title : 'Pin ' + r.title}
              onClick={() =>
                pin(
                  star ? stars.filter((c) => c !== r.code) : [...stars, r.code],
                )
              }
            >
              <Star fill={star ? 'var(--mint)' : 'none'} />
            </button>
            <button onClick={() => select(r)}>
              <strong>{r.title}</strong>
              {key ? (
                <span>{metric ? metric.label + ' · ' + metric.year : '—'}</span>
              ) : (
                <>
                  <span>{news.length} headlines</span>
                  <span className="bar">
                    <i style={{ width: (100 * hits.length) / max + '%' }} />
                  </span>
                  {hits.length}
                </>
              )}
              <ArrowUpRight />
            </button>
          </div>
        ))}
    </>
  )
}
export function Context({ record: d, items, select }) {
  const related = useMemo(() => {
    if (!d.story && !d.history && d.layer !== 'chokes' && !d.code) return []
    return items.filter(
      (t) =>
        t.story &&
        t.id !== d.id &&
        (d.code
          ? t.countries?.includes(d.code)
          : d.layer === 'chokes'
            ? matchesRule(t, d.title.replace('Strait of ', ''))
            : d.countries?.some((c) => t.countries?.includes(c)) ||
              (t.layer === d.layer && d.layer !== 'news')),
    )
  }, [items, d])
  const metrics = d.code
    ? items.filter((r) => r.country === d.code && r.feedKey === 'economics')
    : []
  if (!related.length && !metrics.length) return null
  const sources = new Set(related.map((i) => i.source))
  return (
    <>
      {metrics.length > 0 && (
        <>
          <h3>World Bank indicators</h3>
          {metrics.map((r) => (
            <a
              key={r.id}
              className="indicator"
              href={r.url}
              target="_blank"
              rel="noreferrer"
            >
              <span>
                {layers[r.layer][0]} · {r.year}
              </span>
              <b>{r.label}</b>
            </a>
          ))}
        </>
      )}
      <h3>{d.code ? 'Country coverage' : 'Related coverage'}</h3>
      <small>
        {related.length} stories · {sources.size} publishers
      </small>
      <div className="chips">
        {[...new Set(related.map((i) => i.layer))].slice(0, 6).map((k) => (
          <span key={k}>
            {layers[k][0]} · {related.filter((i) => i.layer === k).length}
          </span>
        ))}
      </div>
      <List items={related} select={select} />
    </>
  )
}
const channels = [
  ['France 24', 'UCQfwfsi5VrQ8yKZ-UWmAEFg', 'https://www.france24.com/en/live'],
  [
    'DW News',
    'UCknLrEdhRCp1aegoMqRaCZg',
    'https://www.dw.com/en/live-tv/channel-english',
  ],
  ['Al Jazeera', 'UCRYnDibdoYQfYWVTqY8xYw', 'https://www.aljazeera.com/live'],
  ['Sky News', 'UCoMdktPbSTixAyNGwb-UYkQ', 'https://news.sky.com/watch-live'],
]
export function Channels({ browse }) {
  const [channel, tune] = useState(channels[0])
  return (
    <>
      <div className="chips">
        {channels.map((c) => (
          <button
            key={c[0]}
            aria-pressed={channel === c}
            onClick={() => tune(c)}
          >
            {c[0]}
          </button>
        ))}
      </div>
      <iframe
        key={channel[1]}
        title={channel[0]}
        src={
          'https://www.youtube-nocookie.com/embed/live_stream?channel=' +
          channel[1]
        }
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <p>Playback depends on broadcaster availability and your region.</p>
      <a
        className="recordLink"
        href={channel[2]}
        target="_blank"
        rel="noreferrer"
      >
        Watch on {channel[0]}
        <ExternalLink />
      </a>
      <button className="link" onClick={() => browse('webcams')}>
        Browse public webcams
        <ArrowRight />
      </button>
    </>
  )
}
