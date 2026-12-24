export const tours = {
  world: [
    'World highlights',
    [
      'quakes',
      'wildfires',
      'severeStorms',
      'aurora',
      'webcams',
      'volcanoes',
      'floods',
      'air',
      'aviation',
      'hotspots',
      'weather',
      'drought',
      'seaLakeIce',
      'population',
      'environment',
      'airports',
      'jobs',
    ],
  ],
  latest: [
    'Latest reports',
    [
      'quakes',
      'wildfires',
      'severeStorms',
      'aviation',
      'volcanoes',
      'floods',
      'hotspots',
    ],
  ],
  fire: ['Fire watch', ['wildfires', 'hotspots', 'volcanoes']],
  skies: ['Storms & skies', ['severeStorms', 'aviation', 'weather', 'air']],
  poles: ['Polar lights & ice', ['aurora', 'seaLakeIce']],
  people: ['People & power', ['population', 'environment', 'airports', 'jobs']],
  cameras: ['Public cameras', ['webcams']],
  visible: ['Enabled layers', []],
}
export function nextStop(items, choice, route, enabled, progress) {
  const order = route === 'visible' ? enabled : tours[route][1]
  const start = order.indexOf(choice?.layer) + 1
  const sequence =
    route === 'latest'
      ? [null]
      : [...order.slice(start), ...order.slice(0, start)]
  for (const layer of sequence) {
    let places = items.filter(
      (p) =>
        (layer ? p.layer === layer : order.includes(p.layer)) &&
        p.lat != null &&
        !p.closed,
    )
    if (route === 'latest')
      places = places.filter((p) => p.time).sort((a, b) => b.time - a.time)
    if (layer === 'weather' || layer === 'air')
      places.sort((a, b) => b.value - a.value)
    if (layer === 'aurora' || layer === 'population')
      places.sort((a, b) => (b.value || 0) - (a.value || 0))
    if (layer === 'webcams') {
      const groups = Map.groupBy(places, (d) => d.source)
      places = Array.from(groups.values())
        .flatMap((group, i) =>
          group.map((p, n) => ({ p, i: n * groups.size + i })),
        )
        .sort((a, b) => a.i - b.i)
        .map((e) => e.p)
    }
    if (!places.length) continue
    const key = route + '/' + layer
    const last = places.findIndex((p) => p.id === progress[key])
    for (let n = 1; n <= places.length; n++) {
      const point = places[(last + n) % places.length]
      if (point.id !== choice?.id) {
        progress[key] = point.id
        return point
      }
    }
  }
}
