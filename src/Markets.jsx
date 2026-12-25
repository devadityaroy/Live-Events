import { useState, useMemo, useId } from 'react'
import {
  ArrowUpRight,
  Star,
  Download,
  ExternalLink,
  ChevronDown,
} from 'lucide-react'
import { useSaved, downloadRecords, Story } from './Briefing'
import { fold, dateLabel } from './data'
const symbols = ['^GSPC', '^IXIC', 'GC=F', 'BZ=F', 'BTC-USD']
const price = (n) =>
  n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: n < 10 ? 4 : 2,
  })
const move = (n) => (n > 0 ? '+' : '') + n.toFixed(2) + '%'
function Spark({ values, large }) {
  const id = useId()
  const path = useMemo(() => {
    const data = values.map((d) => d[1]),
      low = Math.min(...data),
      high = Math.max(...data)
    return data
      .map(
        (p, i) =>
          (i ? 'L' : 'M') +
          ((i * 112) / (data.length - 1 || 1)).toFixed(1) +
          ' ' +
          (34 - ((p - low) / (high - low || 1)) * 31).toFixed(1),
      )
      .join(' ')
  }, [values])
  if (!path) return null
  return (
    <svg
      className={'spark ' + (large ? 'big' : '')}
      viewBox="0 0 112 38"
      preserveAspectRatio="none"
      aria-label="Price history"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".32" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + ' L112 38 H0 Z'} fill={'url(#' + id + ')'} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={large ? 2 : 1.5}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  )
}
export function Ticker({ data, open, pick }) {
  const feed = data.markets
  return (
    <footer className="ticker">
      <button onClick={() => open('markets')}>
        Markets <ArrowUpRight />
      </button>
      {symbols.map((symbol, i) => {
        const d = feed?.items?.find((t) => t.symbol === symbol)
        return (
          <button
            key={symbol}
            title={
              d
                ? dateLabel(d.time, true) + (feed.offline ? ' · Cached' : '')
                : 'Market coverage'
            }
            className={d?.change < 0 ? 'down' : 'up'}
            onClick={() => {
              pick(symbol)
              open('markets')
            }}
          >
            <span>
              {d?.name || ['S&P 500', 'Nasdaq', 'Gold', 'Brent', 'Bitcoin'][i]}
              <strong>{d ? price(d.price) : feed ? '—' : '…'}</strong>
              {d && <b>{move(d.change)}</b>}
            </span>
            {d && <Spark values={d.series} />}
          </button>
        )
      })}
    </footer>
  )
}
export function Markets({ data, picked, pick, start, open }) {
  const [group, filter] = useState(
      start === 'predictions' ? 'Predictions' : 'All',
    ),
    [watch, setWatch] = useSaved('watch', []),
    [q, search] = useState(''),
    [span, setSpan] = useState(5)
  const quotes = useMemo(
    () =>
      [...(data.markets?.items || []), ...(data.assets?.items || [])].sort(
        (a, b) =>
          symbols.indexOf(b.symbol) >= 0 && symbols.indexOf(a.symbol) < 0
            ? 1
            : symbols.indexOf(a.symbol) >= 0 && symbols.indexOf(b.symbol) < 0
              ? -1
              : a.name.localeCompare(b.name),
      ),
    [data.markets, data.assets],
  )
  const pred = group === 'Predictions'
  const list = pred
    ? (data.predictions?.items || []).filter(
        (d) => d.end > Date.now() && fold(d.title).includes(fold(q)),
      )
    : quotes.filter(
        (d) =>
          (group === 'All' ||
            group === d.group ||
            (group === 'Watchlist' && watch.includes(d.symbol))) &&
          fold(d.symbol + ' ' + d.name).includes(fold(q)),
      )
  return (
    <>
      <div className="chips">
        {[
          'All',
          'Watchlist',
          'Indices',
          'Stocks',
          'Metals',
          'Energy',
          'Agriculture',
          'FX',
          'Rates',
          'Crypto',
          'Predictions',
        ].map((k) => (
          <button
            key={k}
            aria-pressed={group === k}
            onClick={() => {
              filter(k)
              search('')
            }}
          >
            {k}
          </button>
        ))}
        <button onClick={() => open('supply')}>Supply chain</button>
      </div>
      <div className="filters">
        <input
          aria-label="Filter markets"
          placeholder={
            pred ? 'Search predictions…' : 'Search symbols or assets…'
          }
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <button
          title="Export markets"
          onClick={() => downloadRecords('markets', list)}
        >
          <Download />
        </button>
      </div>
      <small>
        {pred
          ? 'Polymarket · Open contracts by 24h volume. Prices reflect trader positions.'
          : 'Yahoo Finance · Change vs. previous close. Quotes can be delayed. Select a row for price history.'}
      </small>
      {!list.length && (
        <p>
          {group === 'Watchlist'
            ? 'Star any instrument to add it here.'
            : !data[pred ? 'predictions' : 'assets']
              ? 'Checking markets…'
              : 'No matching quotes available.'}
        </p>
      )}
      {pred
        ? list.map((d) => (
            <a
              className="bet"
              key={d.id}
              href={d.url}
              rel="noreferrer"
              target="_blank"
            >
              <span>
                {d.title}
                <small>
                  $
                  {d.volume.toLocaleString('en-US', {
                    maximumFractionDigits: 0,
                  })}{' '}
                  volume · {dateLabel(d.time, true)}
                </small>
              </span>
              <strong>
                {d.options[0]} {(100 * d.prices[0]).toFixed(1)}%
              </strong>
              <ArrowUpRight />
            </a>
          ))
        : list.map((d) => {
            const active = d.symbol === picked,
              star = watch.includes(d.symbol)
            const values = d.series.filter(
              ([t]) => t >= d.time - span * 86400000,
            )
            return (
              <div
                key={d.symbol}
                className={'quote ' + (d.change < 0 ? 'down' : 'up')}
              >
                <div>
                  <button
                    title={star ? 'Remove from watchlist' : 'Add to watchlist'}
                    onClick={() =>
                      setWatch(
                        star
                          ? watch.filter((k) => k !== d.symbol)
                          : [...watch, d.symbol],
                      )
                    }
                  >
                    <Star fill={star ? 'var(--mint)' : 'none'} />
                  </button>
                  <button
                    aria-expanded={active}
                    onClick={() => pick(active ? null : d.symbol)}
                  >
                    <span>
                      {d.name}
                      <small>
                        {d.symbol} · {d.currency}
                      </small>
                    </span>
                    <Spark values={d.series} />
                    <strong>{price(d.price)}</strong>
                    <b>{move(d.change)}</b>
                    <ChevronDown />
                  </button>
                </div>
                {active && (
                  <section>
                    <div className="chips">
                      {[1, 3, 5].map((n) => (
                        <button
                          key={n}
                          aria-pressed={span === n}
                          onClick={() => setSpan(n)}
                        >
                          {n}D
                        </button>
                      ))}
                    </div>
                    <Spark values={values} large />
                    <small>
                      {values.length > 0 &&
                        'Low ' +
                          price(Math.min(...values.map((v) => v[1]))) +
                          ' · High ' +
                          price(Math.max(...values.map((v) => v[1]))) +
                          ' · '}
                      {dateLabel(d.time, true)}
                    </small>
                    <a
                      className="link"
                      href={d.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Yahoo Finance
                      <ExternalLink />
                    </a>
                  </section>
                )}
              </div>
            )
          })}
    </>
  )
}

export function Supply({ items, brief, select, browse }) {
  const passages = items.filter((d) => d.layer === 'chokes')
  const [passage, set] = useState('')
  const rows = brief.stories.filter((s) =>
    passage
      ? s.title
          .toLowerCase()
          .includes(
            passage
              .toLowerCase()
              .replace('strait of ', '')
              .replace(' strait', '')
              .replace(' canal', ''),
          )
      : s.desk === 'Supply chain' ||
        [
          'maritime',
          'minerals',
          'pipelines',
          'reserves',
          'industry',
          'fuel',
        ].includes(s.layer),
  )
  return (
    <>
      <div className="chips">
        {[
          ['ports', 'Ports'],
          ['ships', 'Vessels'],
          ['cables', 'Cables'],
          ['centers', 'Data centers'],
          ['globalFlights', 'Flights'],
          ['disruptions', 'Internet disruptions'],
          ['minerals', 'Minerals'],
        ].map(([layer, title]) => (
          <button key={layer} onClick={() => browse(layer)}>
            {title}
            <ArrowUpRight />
          </button>
        ))}
      </div>
      <h3>Maritime passages</h3>
      <div className="filters">
        <select
          aria-label="Maritime passage"
          value={passage}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">All supply chain news</option>
          {passages.map((d) => (
            <option key={d.id}>{d.title}</option>
          ))}
        </select>
        {passage && (
          <button
            onClick={() => select(passages.find((d) => d.title === passage))}
          >
            Locate on map
          </button>
        )}
      </div>
      <p>
        Reports by headline mention. Vessel positions cover Finnish waters only.
      </p>
      {!rows.length && <p>No matching headlines for this period.</p>}
      {rows.slice(0, 75).map((d) => (
        <Story key={d.id} item={d} select={select} today={brief.today} />
      ))}
    </>
  )
}
