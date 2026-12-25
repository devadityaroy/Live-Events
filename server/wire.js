// Independent pool so a slow station or job board never stalls the news rail.
export async function download(url, json = true, timeout = 8000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeout),
    headers: { 'user-agent': 'Orbital/1.0 (personal dashboard)' },
  })
  if (!res.ok) {
    await res.body?.cancel()
    throw Error(new URL(url).hostname + ' ' + res.status)
  }
  return json ? res.json() : res.text()
}
export async function batch(tasks, limit = 7) {
  const parts = [],
    items = []
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, async () => {
      while (next < tasks.length) {
        const index = next++,
          [name, task] = tasks[index]
        try {
          const rows = await task()
          parts[index] = {
            name,
            ok: true,
            count: rows.length,
            latest: Math.max(0, ...rows.map((d) => d.time || 0)),
          }
          items.push(...rows)
        } catch {
          parts[index] = { name, ok: false, count: 0 }
        }
      }
    }),
  )
  if (!parts.some((p) => p.ok)) throw Error('All providers unavailable')
  return { parts, items }
}
