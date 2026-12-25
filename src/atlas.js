// Country borders are a single reusable GPU texture. A separate ID buffer
// makes picking consistent between orthographic and flat projections.
export async function atlas() {
  const shapes = await fetch('/boundaries.json').then((r) => r.json())
  const edge = document.createElement('canvas'),
    ids = document.createElement('canvas')
  edge.width = 4096
  edge.height = 2048
  ids.width = 2048
  ids.height = 1024
  const outline = edge.getContext('2d'),
    index = ids.getContext('2d', { willReadFrequently: true })
  outline.lineWidth = 1.45
  outline.strokeStyle = '#fff'
  outline.fillStyle = '#081224'
  index.scale(0.5, 0.5)
  const codes = Object.keys(shapes)
  codes.forEach((code, i) => {
    index.fillStyle = 'rgb(' + (i + 1) + ',0,0)'
    for (const poly of shapes[code]) {
      const path = new Path2D()
      for (const ring of poly) {
        ring.forEach(([x, y], j) =>
          path[j ? 'lineTo' : 'moveTo'](
            ((x + 180) * 4096) / 360,
            ((90 - y) * 2048) / 180,
          ),
        )
        path.closePath()
      }
      index.fill(path, 'evenodd')
      outline.fill(path, 'evenodd')
      outline.stroke(path)
    }
  })
  return {
    key: 'borders',
    image: outline.getImageData(0, 0, 4096, 2048),
    country: (lat, lon) =>
      codes[
        index.getImageData(
          Math.floor(((lon + 180) * 2048) / 360),
          Math.floor(((90 - lat) * 1024) / 180),
          1,
          1,
        ).data[0] - 1
      ],
  }
}

export function geometry({ width: w, height: h }, camera, flat, focused) {
  const compact = w < 960,
    phone = w < 740
  const floor =
    h < 511
      ? 0
      : phone
        ? h <= 640
          ? 154
          : Math.min(310, h * 0.335)
        : Math.max(76, Math.min(106, h * 0.102))
  const top = phone ? 110 : 126
  const bottom = h < 511 ? h - 6 : phone ? h - floor - 62 : h - floor - 86
  const x = compact || focused ? w / 2 : w * 0.451
  const y = focused ? h / 2 : (top + bottom) / 2
  const radius = focused
    ? Math.min(h * 0.434, w * 0.448)
    : Math.min(
        (bottom - top) / 2,
        w * (phone ? 0.454 : compact ? 0.387 : 0.237),
      )
  const r =
    Math.max(
      82,
      flat
        ? Math.min(
            w * (compact ? 0.494 : 0.245),
            Math.max(140, (bottom - top) * 0.86),
          )
        : radius,
    ) * camera.zoom
  return { x, y, r, flat }
}
