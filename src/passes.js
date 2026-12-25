import { distance } from './data.js'

// The server supplies a 2-minute SGP4 sample grid. Use the highest sample
// above 10° per object, and expose its time as an estimate.
export function nearbyPasses(target, records, now) {
  return records
    .flatMap((d) => {
      if (d.layer !== 'satellites' || !d.paths?.[0]) return []
      let pass = null
      d.paths[0].forEach(([lon, lat, altitude], i) => {
        const time = d.time + i * 120000
        if (time < now) return
        const arc = distance(target, { lat, lon }) / 6371
        const elevation =
          (Math.atan2(Math.cos(arc) - 6371 / (6371 + altitude), Math.sin(arc)) *
            180) /
          Math.PI
        if (elevation > 10 && (!pass || elevation > pass.elevation))
          pass = { satellite: d, elevation, time }
      })
      return pass ? [pass] : []
    })
    .sort((a, b) => a.time - b.time)
}

// Approximate subsolar point using solar mean anomaly, ecliptic longitude
// and Greenwich mean sidereal time, in radians.
export function sunlight(time) {
  const days = time / 86400000 - 10957.5,
    rad = Math.PI / 180
  const anomaly = (357.529 + 0.98560028 * days) * rad
  const angle =
    (280.459 +
      0.98564736 * days +
      1.915 * Math.sin(anomaly) +
      0.02 * Math.sin(2 * anomaly)) *
    rad
  const tilt = (23.439 - 0.00000036 * days) * rad
  const asc = Math.atan2(Math.cos(tilt) * Math.sin(angle), Math.cos(angle))
  return [
    (asc - (280.46061837 + 360.98564736629 * days) * rad) % (2 * Math.PI),
    Math.asin(Math.sin(tilt) * Math.sin(angle)),
  ]
}
