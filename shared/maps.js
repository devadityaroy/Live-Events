export const scales = {
  weather: {
    title: 'Temperature',
    unit: '°C',
    note: 'Interpolated near stations and cities',
    ticks: [-30, -15, 0, 10, 20, 30, 40],
    colors: [
      '#8956ed',
      '#5178ff',
      '#24c4ff',
      '#2ee6bd',
      '#ffe567',
      '#ff852d',
      '#fa2964',
    ],
  },
  air: {
    title: 'Air quality',
    unit: 'US AQI',
    note: 'Interpolated near modeled cities',
    ticks: [0, 50, 100, 150, 200, 300],
    colors: ['#00ce99', '#95ed6d', '#ffde55', '#ff812b', '#ff365a', '#ac56ff'],
  },
  population: {
    title: 'Population density',
    unit: 'people/km²',
    note: 'Country averages · OWID 2026 estimates',
    ticks: [0, 10, 40, 100, 250, 500, 1000],
    colors: [
      '#202968',
      '#3d53b5',
      '#139da9',
      '#3bddac',
      '#f6d269',
      '#ff7656',
      '#f83d91',
    ],
  },
  environment: {
    title: 'Renewable electricity',
    unit: '%',
    note: 'National share · latest year available',
    ticks: [0, 20, 40, 60, 80, 100],
    colors: ['#422977', '#4a58b9', '#157fa7', '#0bbca4', '#7aeb83', '#e3ff6c'],
  },
  aurora: {
    title: 'Aurora forecast',
    unit: '%',
    note: 'NOAA OVATION · modeled probability',
    ticks: [0, 10, 20, 35, 60, 100],
    colors: ['#091048', '#125fa4', '#08edac', '#b6ff7a', '#fc98ef', '#ffffff'],
  },
}
export const mapKeys = Object.keys(scales)
export function colorAt(key, value) {
  const { ticks, colors } = scales[key]
  const n = Math.max(
    1,
    ticks.findIndex((t) => t >= value),
  )
  const pair = value > ticks.at(-1) ? ticks.length - 1 : n
  const t = Math.max(
    0,
    Math.min(1, (value - ticks[pair - 1]) / (ticks[pair] - ticks[pair - 1])),
  )
  return [1, 3, 5].map((i) => {
    const a = parseInt(colors[pair - 1].slice(i, i + 2), 16),
      b = parseInt(colors[pair].slice(i, i + 2), 16)
    return Math.round(a * (1 - t) + b * t)
  })
}
