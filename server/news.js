import { load } from 'cheerio'
import { createHash } from 'node:crypto'
import reference from '../public/reference.json' with { type: 'json' }
import cities from '../public/cities.json' with { type: 'json' }
import { batch, download } from './wire.js'

const world = [
  ['BBC', 'World', 'feeds.bbci.co.uk/news/world/rss.xml'],
  ['The Guardian', 'World', 'www.theguardian.com/world/rss'],
  ['France 24', 'World', 'www.france24.com/en/rss'],
  ['NY Times', 'World', 'rss.nytimes.com/services/xml/rss/nyt/World.xml'],
  ['Al Jazeera', 'World', 'www.aljazeera.com/xml/rss/all.xml'],
  ['DW', 'World', 'rss.dw.com/rdf/rss-en-world'],
  ['Euronews', 'World', 'www.euronews.com/rss?level=theme&name=news'],
]
const desks = [
  ['The Verge', 'Tech', 'www.theverge.com/rss/index.xml'],
  ['Ars Technica', 'Tech', 'feeds.arstechnica.com/arstechnica/index'],
  ['Hacker News', 'Cyber', 'feeds.feedburner.com/TheHackersNews'],
  ['BleepingComputer', 'Cyber', 'www.bleepingcomputer.com/feed/'],
  ['BBC Business', 'Finance', 'feeds.bbci.co.uk/news/business/rss.xml'],
  ['CNBC', 'Finance', 'www.cnbc.com/id/100003114/device/rss/rss.html'],
  ['Guardian Business', 'Finance', 'www.theguardian.com/business/rss'],
  ['Guardian Climate', 'Climate', 'www.theguardian.com/environment/rss'],
  ['OilPrice', 'Energy', 'oilprice.com/rss/main'],
  ['Investing.com', 'Commodities', 'www.investing.com/rss/commodities.rss'],
  ['Supply Chain Dive', 'Supply chain', 'www.supplychaindive.com/feeds/news/'],
  [
    'Maritime Executive',
    'Supply chain',
    'www.maritime-executive.com/articles.rss',
  ],
  ['Good News Network', 'Good news', 'www.goodnewsnetwork.org/feed/'],
  [
    'Defense News',
    'Defense',
    'www.defensenews.com/arc/outboundfeeds/rss/?outputType=xml',
  ],
  ['UN News', 'World', 'news.un.org/feed/subscribe/en/news/all/rss.xml'],
  ['Federal Reserve', 'Economy', 'www.federalreserve.gov/feeds/press_all.xml'],
  ['ECB', 'Economy', 'www.ecb.europa.eu/rss/press.html'],
  ['EIA', 'Energy', 'www.eia.gov/rss/todayinenergy.xml'],
  [
    'Google News · Minerals',
    'Commodities',
    'news.google.com/rss/search?q=critical+minerals+OR+lithium+when:2d&hl=en-US&gl=US&ceid=US:en',
  ],
  [
    'Google News · Energy assets',
    'Energy',
    'news.google.com/rss/search?q=pipeline+OR+%22gas+storage%22+OR+%22oil+reserves%22+when:2d&hl=en-US&gl=US&ceid=US:en',
  ],
  [
    'Google News · Defense',
    'Defense',
    'news.google.com/rss/search?q=%22military+base%22+OR+%22air+base%22+when:2d&hl=en-US&gl=US&ceid=US:en',
  ],
]
const regional = [
  ['Africanews', 'Africa', 'www.africanews.com/feed/rss'],
  ['ABC Australia', 'Oceania', 'www.abc.net.au/news/feed/51120/rss.xml'],
  ['SCMP', 'Asia', 'www.scmp.com/rss/91/feed'],
  [
    'CNA',
    'Asia',
    'www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml',
  ],
  [
    'Guardian Middle East',
    'Middle East',
    'www.theguardian.com/world/middleeast/rss',
  ],
  ['NPR', 'United States', 'www.npr.org/rss/rss.php?id=1001'],
  ['CBC', 'Americas', 'www.cbc.ca/webfeed/rss/rss-world'],
  ...[
    'africa',
    'asia',
    'europe',
    'latin_america',
    'middle_east',
    'us_and_canada',
  ].map((path, i) => {
    const area = [
      'Africa',
      'Asia',
      'Europe',
      'Latin America',
      'Middle East',
      'Americas',
    ][i]
    return [
      'BBC ' + area,
      area,
      'feeds.bbci.co.uk/news/world/' + path + '/rss.xml',
    ]
  }),
  ...[
    'Protests',
    'Sanctions',
    'Displacement',
    'Outages',
    'Maritime',
    'Health',
  ].map((desk, i) => [
    'Google News · ' + desk,
    desk,
    'news.google.com/rss/search?q=' +
      [
        'protests+demonstrations',
        'economic+sanctions',
        'refugees+displacement',
        'internet+outage',
        'shipping+strait',
        'disease+outbreak',
      ][i] +
      '+when:1d&hl=en-US&gl=US&ceid=US:en',
  ]),
]
const countries = new Map(reference.countries.map((d) => [d.title, d]))
const places = new Map()
for (const [name, country, lat, lon, pop] of cities) {
  if (
    pop < 600000 ||
    name.length < 4 ||
    places.has(name) ||
    [
      'Nice',
      'Mobile',
      'Reading',
      'Victoria',
      'Phoenix',
      'Portland',
      'London Bridge',
      'Surprise',
      'Santa Cruz',
      'Columbus',
      'Charlotte',
      'Austin',
    ].includes(name)
  )
    continue
  places.set(name, {
    lat,
    lon,
    location: name + ', ' + country,
    country: countries.get(country)?.code,
  })
}
for (const [name, d] of countries)
  places.set(name, { lat: d.lat, lon: d.lon, location: name, country: d.code })
for (const [alias, name] of Object.entries({
  'U.S.': 'United States',
  US: 'United States',
  USA: 'United States',
  UK: 'United Kingdom',
  Britain: 'United Kingdom',
  Turkey: 'Türkiye',
  British: 'United Kingdom',
  French: 'France',
  German: 'Germany',
  Israeli: 'Israel',
  Palestinian: 'Palestine',
  Gaza: 'Palestine',
  Iranian: 'Iran',
  Ukrainian: 'Ukraine',
  Russian: 'Russia',
  Chinese: 'China',
  Indian: 'India',
  Kremlin: 'Russia',
  Beijing: 'China',
  Taiwanese: 'Taiwan',
  DRC: 'DR Congo',
  American: 'United States',
}))
  if (!places.has(alias)) places.set(alias, places.get(name))
const placePattern = new RegExp(
  '\\b(' +
    [...places.keys()]
      .sort((a, b) => b.length - a.length)
      .map((s) => s.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'))
      .join('|') +
    ')\\b',
  'g',
)
export function locateStory(title) {
  const matches = (title.match(placePattern) || []).map((key) =>
    places.get(key),
  )
  const place = matches[0]
  return place
    ? {
        ...place,
        countries: [...new Set(matches.map((p) => p.country).filter(Boolean))],
        precision:
          'Approximate map location based on a place mentioned in the headline.',
      }
    : {}
}
const topics = {
  protests:
    /\b(protests?|protesters?|unrest|demonstrators?|riots?|rallies|demonstrations?)\b/i,
  sanctions: /\b(sanctions?|embargo|blacklist)/i,
  displacement: /\b(refugees?|displaced|displacement|asylum)/i,
  cyber: /\b(cyber|hackers?|malware|breach|ransomware|phishing)/i,
  pipelines: /\b(pipeline|gas transmission)/i,
  reserves:
    /\b(oil reserves?|storage facility|storage facilities|oil terminal|fuel depot|gas storage)/i,
  bases:
    /\b(military base|army base|airbase|naval base|air base|military installation)/i,
  minerals:
    /\b(critical minerals?|rare earth|cobalt|lithium|copper mine|nickel mine)/i,
  outages: /\b(blackouts?|outages?|internet shutdown)/i,
  conflict:
    /\b(war|wars|truce|clashes|cease-?fire|bombing|conflict|missiles?|rockets?|air ?strikes?|drones?|militants?|killed|military|troops?|attacks?|terrorism|insurgents?)\b/i,
  health: /\b(outbreak|epidemic|flu|cholera|ebola|measles|pandemic)\b/i,
  maritime: /\b(tanker|shipping|maritime|strait|cargo ship|vessel)/i,
  fuel: /\b(fuel|gasoline|diesel|petrol) (crisis|shortage|ration|scarcity)/i,
  navigation: /\b(GPS|GNSS) (interference|spoofing|jamming)/i,
  industry:
    /\b(factory|manufacturing|industrial production|steel mill|industrial activity)/i,
  airnews: /\b(flights?|airline|aircraft|aviation|airports?)\b/i,
  disasters:
    /\b(floods?|earthquake|wildfires?|typhoon|hurricane|tsunami|landslide|drought|cyclone|eruption)\b/i,
}
const regionNames = [
  'Asia',
  'Middle East',
  'United States',
  'Americas',
  'Latin America',
  'Europe',
  'Oceania',
  'Africa',
]
export function parseNews(xml, source, desk, now = Date.now()) {
  const $ = load(xml, { xml: true })
  if (!$('rss, feed, rdf\\:RDF').length) throw Error('Invalid syndication feed')
  const rows = []
  $('item, entry').each((_, el) => {
    const node = $(el)
    const val = (selector) => node.find(selector).first().text().trim()
    let title = val('title').replace(/\s+/g, ' ')
    const url =
      val('link') ||
      node.find('link[rel="alternate"],link[href]').first().attr('href')
    const time = Date.parse(
      val('pubDate, published, dc\\:date') || val('updated'),
    )
    if (
      !title ||
      !/^https:\/\//i.test(url) ||
      !Number.isFinite(time) ||
      time > now ||
      now - time > 7 * 86400000
    )
      return
    let publisher = source
    if (source.startsWith('Google News') && val('source')) {
      publisher = val('source')
      if (title.endsWith(' - ' + publisher))
        title = title.slice(0, -publisher.length - 3)
    }
    const image =
      source === 'CBC'
        ? undefined
        : node
            .find('media\\:thumbnail,media\\:content,enclosure')
            .toArray()
            .reverse()
            .map((i) => $(i).attr('url'))
            .find(
              (u) => /^https:\/\//.test(u) && !/\.(mp4|mp3|m3u8)/i.test(u),
            ) ||
          val('description,content').match(
            /<img[^>]+src=["'](https:\/\/[^"']+)/i,
          )?.[1]
    const layer =
      Object.keys(topics).find((k) => topics[k].test(title)) ||
      {
        Protests: 'protests',
        Cyber: 'cyber',
        Displacement: 'displacement',
        Outages: 'outages',
        Health: 'health',
        Maritime: 'maritime',
        Sanctions: 'sanctions',
      }[desk] ||
      'news'
    const region = regionNames.includes(desk) ? desk : null
    rows.push({
      id: 'news-' + createHash('sha256').update(url).digest('hex').slice(0, 20),
      title,
      source: publisher,
      url,
      time,
      image,
      story: true,
      layer,
      desk: region ? 'World' : desk,
      region,
      ...locateStory(title),
    })
  })
  return rows.sort((a, b) => b.time - a.time).slice(0, 55)
}
function readDesk(list) {
  return () =>
    batch(
      list.map(([name, desk, domain]) => [
        name,
        async () =>
          parseNews(await download('https://' + domain, false), name, desk),
      ]),
    )
}
export const news = readDesk(world),
  sectors = readDesk(desks),
  regions = readDesk(regional)
