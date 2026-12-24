import { colorAt } from '../shared/maps.js'
const rad = Math.PI / 180
function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d')
}
function countries(layer, rows, shapes) {
  const w = 2048,
    h = 1024,
    ctx = canvas(w, h),
    ids = canvas(w, h)
  ctx.strokeStyle = 'rgba(0,16,40,.65)'
  ctx.lineWidth = 1.1
  rows.forEach((r, i) => {
    if (!Number.isFinite(r.value)) return
    const rgb = colorAt(layer, r.value)
    ctx.fillStyle = 'rgb(' + rgb + ')'
    ids.fillStyle = 'rgb(' + (i + 1) + ',0,0)'
    for (const poly of shapes[r.code] || []) {
      const path = new Path2D()
      for (const ring of poly) {
        ring.forEach(([lon, lat], j) => {
          const x = ((lon + 180) / 360) * w,
            y = ((90 - lat) / 180) * h
          if (j === 0) path.moveTo(x, y)
          else path.lineTo(x, y)
        })
        path.closePath()
      }
      ctx.fill(path, 'evenodd')
      ctx.stroke(path)
      ids.fill(path, 'evenodd')
    }
  })
  const hit = ids.getImageData(0, 0, w, h).data
  return {
    image: ctx.getImageData(0, 0, w, h),
    pick: (x, y) => rows[hit[4 * (y * w + x)] - 1],
  }
}
// Distance-weighted interpolation on an equirectangular texture. Support
// fades to zero outside the sampling radius. Distances wrap at ±180°.
function samples(key, rows, grid, shapes) {
  const aurora = key === 'aurora',
    w = aurora ? 360 : 720,
    h = w / 2
  const image = new ImageData(w, h),
    sum = new Float32Array(w * h),
    weights = new Float32Array(w * h),
    peak = new Float32Array(w * h),
    near = new Uint16Array(w * h)
  if (!aurora)
    for (const [i, p] of rows.entries()) {
      if (!Number.isFinite(p.value)) continue
      const x0 = (p.lon + 180) * 2,
        y0 = (90 - p.lat) * 2
      const radius = key === 'air' ? 16 : 19
      const ratio = Math.max(0.08, Math.cos(p.lat * rad)),
        dx = Math.min(359, Math.ceil(radius / ratio))
      for (
        let y = Math.max(0, Math.floor(y0) - radius);
        y <= Math.min(h - 1, y0 + radius);
        y++
      )
        for (let x = Math.floor(x0) - dx; x <= x0 + dx; x++) {
          const d = ((x + 0.5 - x0) * ratio) ** 2 + (y + 0.5 - y0) ** 2
          if (d >= radius * radius) continue
          const j = y * w + ((x + w) % w)
          const fade = (1 - d / (radius * radius)) ** 2
          const weight = fade / (0.65 + d)
          sum[j] += weight * p.value
          weights[j] += weight
          if (fade > peak[j]) {
            peak[j] = fade
            near[j] = i + 1
          }
        }
    }
  for (let i = 0; i < w * h; i++) {
    if (aurora ? !grid[i] : !weights[i]) continue
    const v = aurora ? grid[i] : sum[i] / weights[i]
    const alpha = aurora ? Math.min(1, v / 14) : Math.min(1, peak[i] * 1.7)
    image.data.set([...colorAt(key, v), Math.round(255 * alpha)], 4 * i)
  }
  if (!aurora && shapes) {
    // Retain country coastlines at higher resolution than the interpolated field.
    const full = canvas(2048, 1024),
      small = canvas(w, h)
    small.putImageData(image, 0, 0)
    full.drawImage(small.canvas, 0, 0, 2048, 1024)
    full.globalCompositeOperation = 'destination-in'
    const coverage = new Path2D()
    for (const polys of Object.values(shapes))
      for (const poly of polys) {
        for (const ring of poly) {
          ring.forEach(([lon, lat], i) => {
            const x = ((lon + 180) * 2048) / 360,
              y = ((90 - lat) * 1024) / 180
            if (i === 0) coverage.moveTo(x, y)
            else coverage.lineTo(x, y)
          })
          coverage.closePath()
        }
      }
    full.fill(coverage)
    return {
      image: full.getImageData(0, 0, 2048, 1024),
      pick: (x, y) =>
        rows[
          near[Math.floor((y * h) / 1024) * w + Math.floor((x * w) / 2048)] - 1
        ],
    }
  }
  return { image, pick: (x, y) => rows[near[y * w + x] - 1] }
}
export function makeSurface(key, rows, shapes, grid) {
  if (!key || !rows.length || (key === 'aurora' && !grid)) return null
  const nation = key === 'population' || key === 'environment'
  if (nation && !shapes) return null
  const { image, pick } = nation
    ? countries(key, rows, shapes)
    : samples(key, rows, grid, shapes)
  const { width: w, height: h } = image
  return {
    image,
    key,
    at(lat, lon) {
      const x = Math.floor(((lon + 180) / 360) * w) % w,
        y = Math.min(h - 1, Math.floor(((90 - lat) / 180) * h))
      if (key === 'aurora' && image.data[4 * (y * w + x) + 3] > 28)
        return rows.reduce((a, b) =>
          Math.abs(b.lon - lon) + Math.abs(b.lat - lat) <
          Math.abs(a.lon - lon) + Math.abs(a.lat - lat)
            ? b
            : a,
        )
      return image.data[4 * (y * w + x) + 3] > 28 ? pick(x, y) : undefined
    },
  }
}
