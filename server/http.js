import { setTimeout as wait } from 'node:timers/promises'
// Limit both request setup and response downloads. A cold start can otherwise
// have every job board competing with disaster and weather bulletins.
const pending = []
let active = 0
const limit = 6
export async function request(url, options = {}) {
  if (active >= limit) await new Promise((resolve) => pending.push(resolve))
  else active++
  try {
    const board =
      /greenhouse\.io|smartrecruiters\.com|linkedin\.com|wellfound\.com/.test(
        new URL(url).hostname,
      )
    const attempts = board ? 1 : 2
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(board ? 12000 : 30000),
          ...options,
        })
        if (!response.ok) {
          await response.body?.cancel()
          const error = Error(
            'HTTP ' + response.status + ' from ' + new URL(url).hostname,
          )
          error.terminal = response.status < 500
          throw error
        }
        const body = await response.arrayBuffer()
        return new Response(body, {
          headers: {
            'content-type':
              response.headers.get('content-type') ||
              'application/octet-stream',
          },
        })
      } catch (err) {
        if (err.terminal || attempt === attempts) throw err
        await wait(500)
      }
    }
  } finally {
    const next = pending.shift()
    if (next) next()
    else active--
  }
}
export const get = async (url) => (await request(url)).json()
export const read = async (url) => (await request(url)).text()
export const validPoint = (lat, lon) =>
  Number.isFinite(lat) &&
  Math.abs(lat) <= 90 &&
  Number.isFinite(lon) &&
  Math.abs(lon) <= 180
export async function combine(tasks) {
  const batches = []
  let index = 0
  async function worker() {
    while (index < tasks.length) {
      const i = index++
      try {
        batches[i] = { ok: true, value: await tasks[i][1]() }
      } catch {
        batches[i] = { ok: false, value: [] }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(tasks.length, 4) }, worker))
  const parts = batches.map((batch, i) => ({
    name: tasks[i][0],
    ok: batch.ok,
    count: batch.value.length,
  }))
  const items = batches.flatMap((batch) => batch.value)
  if (!parts.some((p) => p.ok)) throw Error('All upstream services unavailable')
  return { items, parts }
}
