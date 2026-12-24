import { readFileSync } from 'node:fs'
import { load } from 'cheerio'
import { read, get, combine, validPoint } from './http.js'
const cities = JSON.parse(
  readFileSync(new URL('../public/cities.json', import.meta.url)),
)
const fold = (s) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
const byName = new Map()
for (const c of cities)
  for (const s of [c[0], c[6]]) {
    if (!s) continue
    const k = fold(s)
    if (!byName.has(k)) byName.set(k, [])
    byName.get(k).push(c)
  }
const aliases = {
  'new york': 'new york city',
  nyc: 'new york city',
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  gurgaon: 'gurugram',
  mysore: 'mysuru',
}
const countryNames = new Map(cities.map((c) => [fold(c[1]), c[1]]))
const region = new Intl.DisplayNames('en', { type: 'region' })
export function locate(location, country = '') {
  if (
    !location ||
    /\b(remote|worldwide|distributed|home based)\b/i.test(location)
  )
    return
  const fields = location.split(/[;,/|(•]/).map(fold)
  const key = fields[0]
    .replace(/^(greater |office based - )/, '')
    .replace(/ (metropolitan region|metropolitan area|area)$/, '')
  const matchCountry = country || countryNames.get(fields.at(-1))
  const candidates = byName.get(aliases[key] || key) || []
  const city = matchCountry
    ? candidates.find((c) => fold(c[1]) === fold(matchCountry))
    : candidates[0]
  if (!city || (!matchCountry && countryNames.has(key) && city[0] !== city[1]))
    return
  return { lat: city[2], lon: city[3], precision: 'City center · approximate' }
}
function posting(fields, country) {
  const point = fields.precision ? {} : locate(fields.location, country)
  return { layer: 'jobs', currentOnly: true, ...fields, ...point }
}
function normalizeLink(href, host) {
  try {
    const u = new URL(href, 'https://' + host)
    if (
      u.protocol !== 'https:' ||
      !(u.hostname === host || u.hostname.endsWith('.' + host))
    )
      return
    return u.origin + u.pathname
  } catch {
    return
  }
}
export function publicJobs(html, board, country) {
  const $ = load(html)
  const records = []
  if (board === 'LinkedIn') {
    $('.base-card').each((_, a) => {
      const card = $(a)
      const url = normalizeLink(
        card.find('a.base-card__full-link').attr('href'),
        'linkedin.com',
      )
      const id = url?.match(/(\d{6,})\/?$/)?.[1]
      const date = card.find('time').attr('datetime')
      const title = card.find('h3').text().trim(),
        info = card.find('h4').text().trim()
      const location = card.find('.job-search-card__location').text().trim()
      if (!id || !title || !info || !date || !Number.isFinite(Date.parse(date)))
        return
      records.push(
        posting(
          {
            id: 'li' + id,
            title,
            info,
            location,
            url,
            source: board,
            time: Date.parse(date),
            timeLabel: 'Posted ' + date,
          },
          country,
        ),
      )
    })
  } else {
    $('a[href^="/jobs/"]').each((_, a) => {
      const id = a.attribs.href.match(/^\/jobs\/(\d+)/)?.[1]
      if (!id) return
      const link = $(a),
        job = link.parent().parent()
      const info = link
        .closest('.mb-6')
        .find('a[href^="/company/"] h2')
        .first()
        .text()
        .trim()
      const age = job.find('span.lowercase').first().text().trim()
      const location =
        job
          .find('span.pl-1')
          .toArray()
          .map((s) => $(s).clone().children().remove().end().text().trim())
          .find((t) => t && !/exp$|\$|₹|£|€|equity|%/.test(t)) || ''
      const title = link.text().trim(),
        url = normalizeLink(a.attribs.href, 'wellfound.com')
      if (!title || !url || !info || !age) return
      records.push(
        posting(
          {
            id: 'wf' + id,
            title,
            info,
            location: location.replace(/^(In office|Hybrid) • /i, ''),
            url,
            source: board,
            timeLabel: 'Posted ' + age + ' at last check',
          },
          country,
        ),
      )
    })
  }
  if (!records.length) throw Error('No public postings returned by ' + board)
  return records
}
async function greenhouse(board) {
  const { jobs } = await get(
    'https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs',
  )
  return jobs
    .filter(
      (j) =>
        j.absolute_url?.startsWith('https://') &&
        (!j.application_deadline ||
          Date.parse(j.application_deadline) > Date.now()),
    )
    .map((j) =>
      posting({
        id: 'gh-' + board + j.id,
        title: j.title,
        info: j.company_name || board,
        location: j.location?.name || '',
        time: Date.parse(j.updated_at),
        source: 'Greenhouse',
        url: j.absolute_url,
      }),
    )
}
async function smart(board) {
  const { content } = await get(
    'https://api.smartrecruiters.com/v1/companies/' +
      board +
      '/postings?limit=100',
  )
  return content.map((j) => {
    const loc = j.location || {}
    const country = /^[a-z]{2}$/i.test(loc.country)
      ? region.of(loc.country.toUpperCase())
      : ''
    const location = [loc.remote ? 'Remote' : null, loc.city, country]
      .filter(Boolean)
      .join(', ')
    const lat = parseFloat(loc.latitude),
      lon = parseFloat(loc.longitude)
    const point =
      !loc.remote && validPoint(lat, lon) && (lat !== 0 || lon !== 0)
        ? { lat, lon, precision: 'Coordinates from posting' }
        : {}
    return posting(
      {
        id: 'sr' + j.id,
        title: j.name,
        info: j.company.name + ' · ' + (j.typeOfEmployment?.label || 'Job'),
        address: loc.remote ? '' : loc.address?.trim(),
        location,
        ...point,
        source: 'SmartRecruiters',
        time: Date.parse(j.releasedDate),
        url:
          'https://jobs.smartrecruiters.com/' +
          encodeURIComponent(j.company.identifier) +
          '/' +
          encodeURIComponent(j.id),
      },
      country,
    )
  })
}
async function naukri() {
  const { jobs } = await get(process.env.NAUKRI_FEED_URL)
  return jobs.flatMap((j) => {
    const url = normalizeLink(j.url, 'naukri.com')
    if (
      !url ||
      !j.title ||
      !j.company ||
      !j.id ||
      j.active === false ||
      Date.parse(j.expiresAt) <= Date.now()
    )
      return []
    const point =
      validPoint(j.lat, j.lon) && !j.remote
        ? { lat: j.lat, lon: j.lon, precision: 'Coordinates from posting' }
        : {}
    return [
      posting(
        {
          id: 'nk' + j.id,
          source: 'Naukri',
          title: j.title,
          info: j.company,
          location: j.remote ? 'Remote' : j.location,
          address: j.address,
          url,
          time: Date.parse(j.postedAt),
          ...point,
        },
        'India',
      ),
    ]
  })
}
export async function jobs() {
  const tasks = [
    ...[
      'stripe',
      'mongodb',
      'deliveroo',
      'twilio',
      'canonical',
      'gitlab',
      'cloudflare',
    ].map((b) => ['Greenhouse · ' + b, () => greenhouse(b)]),
    ...[
      'AccorHotel',
      'BoschGroup',
      'TurnerTownsend',
      'SGS',
      'Eurofins',
      'SIXT',
    ].map((b) => ['SmartRecruiters · ' + b, () => smart(b)]),
    ...['India', 'United States', 'United Kingdom'].map((country) => [
      'LinkedIn · ' + country,
      async () =>
        publicJobs(
          await read(
            'https://www.linkedin.com/jobs/search/?keywords=Engineer&location=' +
              encodeURIComponent(country) +
              (country === 'United Kingdom' ? '&f_TPR=r604800' : ''),
          ),
          'LinkedIn',
          country,
        ),
    ]),
    ...[
      ['india', 'India'],
      ['united-states', 'United States'],
    ].map(([slug, country]) => [
      'Wellfound · ' + country,
      async () =>
        publicJobs(
          await read('https://wellfound.com/role/l/software-engineer/' + slug),
          'Wellfound',
          country,
        ),
    ]),
  ]
  if (process.env.NAUKRI_FEED_URL) tasks.push(['Naukri', naukri])
  const { items, parts } = await combine(tasks)
  return { parts, items: [...new Map(items.map((i) => [i.id, i])).values()] }
}
