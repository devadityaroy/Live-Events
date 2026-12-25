import { batch, download } from './wire.js'

export const benchmarks = [
  ['^GSPC', 'S&P 500', 'Indices'],
  ['^IXIC', 'Nasdaq', 'Indices'],
  ['GC=F', 'Gold', 'Metals'],
  ['BZ=F', 'Brent', 'Energy'],
  ['BTC-USD', 'Bitcoin', 'Crypto'],
]
const assets = [
  ['^DJI', 'Dow Jones', 'Indices'],
  ['^VIX', 'VIX', 'Indices'],
  ['^FTSE', 'FTSE 100', 'Indices'],
  ['^GDAXI', 'DAX', 'Indices'],
  ['^N225', 'Nikkei 225', 'Indices'],
  ['^NSEI', 'Nifty 50', 'Indices'],
  ['^HSI', 'Hang Seng', 'Indices'],
  ['SI=F', 'Silver', 'Metals'],
  ['HG=F', 'Copper', 'Metals'],
  ['PL=F', 'Platinum', 'Metals'],
  ['CL=F', 'WTI oil', 'Energy'],
  ['NG=F', 'Natural gas', 'Energy'],
  ['RB=F', 'Gasoline', 'Energy'],
  ['ZW=F', 'Wheat', 'Agriculture'],
  ['ZC=F', 'Corn', 'Agriculture'],
  ['ZS=F', 'Soybeans', 'Agriculture'],
  ['KC=F', 'Coffee', 'Agriculture'],
  ['ETH-USD', 'Ethereum', 'Crypto'],
  ['SOL-USD', 'Solana', 'Crypto'],
  ['EURUSD=X', 'EUR/USD', 'FX'],
  ['JPY=X', 'USD/JPY', 'FX'],
  ['INR=X', 'USD/INR', 'FX'],
  ['GBPUSD=X', 'GBP/USD', 'FX'],
  ['^TNX', 'US 10Y yield', 'Rates'],
  ['^IRX', 'US 13W bill', 'Rates'],
  ...[
    'NVDA',
    'AAPL',
    'MSFT',
    'GOOG',
    'TSLA',
    'META',
    'AMZN',
    'TSM',
    'XOM',
    'JPM',
    'LLY',
    'NFLX',
    'RELIANCE.NS',
    'TCS.NS',
  ].map((s) => [s, null, 'Stocks']),
]
export function quote({ meta, indicators, timestamp }, [symbol, name, group]) {
  const price = meta.regularMarketPrice
  const change =
    meta.regularMarketChangePercent ?? (price / meta.previousClose - 1) * 100
  const time = meta.regularMarketTime * 1000
  if (![price, change, time].every(Number.isFinite))
    throw Error('Invalid quote')
  const series = indicators.quote[0].close.flatMap((v, i) =>
    Number.isFinite(v) ? [[timestamp[i] * 1000, v]] : [],
  )
  return {
    symbol,
    name: name || meta.shortName || symbol,
    group,
    price,
    change,
    time,
    series,
    currency: meta.currency,
    url: 'https://finance.yahoo.com/quote/' + encodeURIComponent(symbol) + '/',
  }
}
function quotes(list) {
  return () =>
    batch(
      list.map((entry) => [
        entry[0],
        async () => {
          const result = await download(
            'https://query1.finance.yahoo.com/v8/finance/chart/' +
              encodeURIComponent(entry[0]) +
              '?interval=15m&range=5d',
          )
          return [quote(result.chart.result[0], entry)]
        },
      ]),
      6,
    )
}
export const markets = quotes(benchmarks),
  assetsFeed = quotes(assets)
export async function predictions() {
  const rows = await download(
    'https://gamma-api.polymarket.com/markets?closed=false&active=true&order=volume24hr&ascending=false&limit=100',
  )
  return {
    items: rows
      .filter(
        (d) =>
          d.events?.[0]?.slug &&
          d.acceptingOrders &&
          !d.closed &&
          Date.parse(d.endDate) > Date.now(),
      )
      .map((d) => ({
        title: d.question,
        id: d.id,
        volume: d.volume24hr,
        time: Date.parse(d.updatedAt),
        end: Date.parse(d.endDate),
        options: JSON.parse(d.outcomes),
        prices: JSON.parse(d.outcomePrices).map(Number),
        url:
          'https://polymarket.com/event/' +
          encodeURIComponent(d.events[0].slug),
      })),
  }
}
