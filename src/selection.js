// Compare timestamps inside a coverage group. A newer regional heat detection
// cannot replace a global catalog, and a newer notice can also be a closure.
const hour = 3600000
export function identity(row) {
  if (row.layer === 'seaLakeIce') return row.title
  if ((row.source === 'NASA EONET' || row.source === 'GDACS') && row.sourceId)
    return row.layer + ':' + row.sourceId
}
export function preferred(records, end, replay) {
  const winner = new Map(),
    latest = new Map()
  for (const row of records) {
    if (!row.layer || row.expires <= end || (replay && row.currentOnly))
      continue
    let t = row.source === 'GDACS' ? row.updated : row.time
    if (row.track) {
      t = row.track.findLast((p) => p.time <= end)?.time
      if (row.closed <= end && row.closed) t = Math.max(t || 0, row.closed)
    }
    if (!t || t > end) continue
    if (
      !row.closed &&
      row.source !== 'NASA EONET' &&
      t > (latest.get(row.layer) || 0)
    )
      latest.set(row.layer, t)
    const key = identity(row)
    if (!key || (row.source === 'NASA EONET' && !row.track)) continue
    const prior = winner.get(key)
    if (!prior || prior.t < t || (prior.t === t && row.source !== 'NASA EONET'))
      winner.set(key, { row, t })
  }
  return (row) => {
    const key = identity(row)
    const match = key && winner.get(key)
    if (match && match.row !== row) return false
    if (row.source !== 'NASA EONET' || replay) return true
    const ageLimit = row.layer === 'seaLakeIce' ? 8 * 24 * hour : 48 * hour
    return row.time >= end - ageLimit || !(latest.get(row.layer) > row.time)
  }
}
