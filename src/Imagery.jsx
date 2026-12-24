import { useState, useEffect } from 'react'
import {
  Images,
  ChevronDown,
  ChevronsLeftRight,
  ExternalLink,
} from 'lucide-react'

// WMS 1.1.1 uses west,south,east,north for EPSG:4326.
function scene({ lat, lon }, date) {
  const dx = 5,
    dy = Math.max(1, dx * Math.cos((lat * Math.PI) / 180))
  const x = Math.min(180 - dx, Math.max(-180 + dx, lon))
  const y = Math.min(90 - dy, Math.max(-90 + dy, lat))
  const bounds = [x - dx, y - dy, x + dx, y + dy]
    .map((n) => Number(n.toFixed(3)))
    .join(',')
  return (
    'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor&STYLES=&FORMAT=image/jpeg&WIDTH=512&HEIGHT=512&SRS=EPSG:4326&BBOX=' +
    bounds +
    '&TIME=' +
    date
  )
}
function useScene(url) {
  const [state, set] = useState({})
  useEffect(() => {
    const controller = new AbortController()
    let src
    async function load() {
      try {
        const res = await fetch(url, { signal: controller.signal })
        const blob = await res.blob()
        if (controller.signal.aborted) return
        if (!res.ok || !blob.type.startsWith('image/')) throw Error()
        if (blob.size < 2400) {
          set({ url, error: 'No coverage' })
          return
        }
        src = URL.createObjectURL(blob)
        set({ url, src })
      } catch {
        if (!controller.signal.aborted) set({ url, error: 'Image unavailable' })
      } finally {
        clearTimeout(deadline)
      }
    }
    const deadline = setTimeout(() => {
      if (!src && !controller.signal.aborted) {
        controller.abort()
        set({ url, error: 'Request timed out' })
      }
    }, 20000)
    const timer = setTimeout(load, 300)
    return () => {
      clearTimeout(deadline)
      controller.abort()
      clearTimeout(timer)
      if (src) URL.revokeObjectURL(src)
    }
  }, [url])
  return state.url === url ? state : {}
}

function Comparison({ point }) {
  const [dates, setDates] = useState(['2016-07-15', '2025-07-15'])
  const [split, setSplit] = useState(50)
  const first = useScene(scene(point, dates[0])),
    second = useScene(scene(point, dates[1]))
  const error = first.error || second.error
  return (
    <>
      <div className="dates">
        {dates.map((date, i) => (
          <input
            type="date"
            key={i}
            aria-label={i ? 'Right image date' : 'Left image date'}
            value={date}
            min="2000-03-01"
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => {
              const next = e.target.value
              if (next) setDates(dates.map((d, j) => (i === j ? next : d)))
            }}
          />
        ))}
      </div>
      <div className="scenes" style={{ '--split': split + '%' }}>
        {first.src && second.src ? (
          <>
            <img src={second.src} alt={'Terra · ' + dates[1]} />
            <img src={first.src} alt={'Terra · ' + dates[0]} />
            <span>
              <ChevronsLeftRight />
            </span>
            <input
              type="range"
              min={0}
              max={100}
              aria-label="Compare satellite images"
              value={split}
              onChange={(e) => setSplit(e.target.value)}
            />
          </>
        ) : (
          <p>
            {error
              ? error +
                ' for ' +
                (first.error ? dates[0] : dates[1]) +
                '. Try another date.'
              : 'Loading satellite imagery…'}
          </p>
        )}
      </div>
      <small>
        Drag to compare daily images. Clouds and gaps in satellite coverage can
        hide the surface.
      </small>
      <a
        href="https://worldview.earthdata.nasa.gov/"
        target="_blank"
        rel="noreferrer"
      >
        NASA GIBS · Terra MODIS <ExternalLink />
      </a>
    </>
  )
}
export default function Imagery({ point }) {
  const [show, set] = useState(false)
  return (
    <section className="imagery">
      <button aria-expanded={show} onClick={() => set(!show)}>
        <Images />
        Compare satellite images
        <ChevronDown />
      </button>
      {show && <Comparison point={point} />}
    </section>
  )
}

// Request the selected location directly, with the original timestamp in the
// caption. Never substitute a stock photograph for a particular event.
function options(d, end) {
  const dx = d.history
    ? 4.2
    : d.layer === 'severeStorms' || d.layer === 'aviation'
      ? 5
      : 1.3
  const dy = dx * Math.max(0.23, Math.cos((d.lat * Math.PI) / 180)) * 0.5
  const x = Math.max(-180 + dx, Math.min(180 - dx, d.lon)),
    y = Math.max(-90 + dy, Math.min(90 - dy, d.lat))
  const box = [x - dx, y - dy, x + dx, y + dy]
    .map((v) => v.toFixed(4))
    .join(',')
  const rows = []
  function add(layer, when, label, credit = 'NASA GIBS') {
    const service = credit.includes('EUMETSAT')
      ? 'https://view.eumetsat.int/geoserver/wms'
      : 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi'
    rows.push({
      label: label + ' · ' + when.replace('T', ' ').replace(':00Z', ' UTC'),
      credit,
      url:
        service +
        '?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=' +
        layer +
        '&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326&WIDTH=576&HEIGHT=288&BBOX=' +
        box +
        '&TIME=' +
        when,
    })
  }
  const stamp = Math.min(end, d.time || end)
  const iso = (minutes, step = 10) =>
    new Date(
      Math.floor(
        Math.min(stamp, Date.now() - minutes * 60000) / (step * 60000),
      ) *
        step *
        60000,
    )
      .toISOString()
      .slice(0, 19) + 'Z'
  if (Math.abs(y) < 66) {
    if (x < -36) {
      const geo = x < -115 ? 'GOES-West' : 'GOES-East'
      add(geo + '_ABI_GeoColor', iso(90), geo)
    } else if (x < 52) {
      add(
        'mtg_fd:rgb_geocolour',
        iso(35),
        'Meteosat · approx.',
        'EUMETSAT / NASA',
      )
    } else if (x < 96) {
      add('msg_iodc:rgb_eview', iso(45, 15), 'Meteosat · approx.', 'EUMETSAT')
    } else {
      add('Himawari_AHI_Band13_Clean_Infrared', iso(90), 'Himawari IR')
    }
  }
  for (let n = 0; n < 4; n++) {
    const date = new Date(stamp - n * 86400000).toISOString().slice(0, 10)
    add('VIIRS_NOAA20_CorrectedReflectance_TrueColor', date, 'NOAA-20')
    if (n === 1 || n === 3)
      add('MODIS_Terra_CorrectedReflectance_TrueColor', date, 'Terra')
  }
  return rows
}
export function AreaPhoto({ record, cursor }) {
  const [photo, set] = useState(null)
  const end = Math.floor(cursor.end / 600000) * 600000
  const { id, lat, lon, time, layer, history } = record
  useEffect(() => {
    const controller = new AbortController()
    let src
    async function load() {
      for (const row of options({ lat, lon, time, layer, history }, end)) {
        if (controller.signal.aborted) break
        try {
          const res = await fetch(row.url, {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(4500),
            ]),
          })
          const blob = await res.blob()
          if (!res.ok || !blob.type.startsWith('image/') || blob.size < 2400)
            continue
          const preview = await createImageBitmap(blob)
          const canvas = document.createElement('canvas')
          canvas.width = 20
          canvas.height = 10
          const ctx = canvas.getContext('2d')
          ctx.drawImage(preview, 0, 0, 20, 10)
          preview.close()
          const pixels = ctx.getImageData(0, 0, 20, 10).data
          let visible = 0
          for (let i = 0; i < pixels.length; i += 4)
            if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 25) visible++
          if (visible < 145) continue
          if (controller.signal.aborted) return
          src = URL.createObjectURL(blob)
          set({ ...row, src })
          return
        } catch {}
      }
      if (!controller.signal.aborted) set({ unavailable: true })
    }
    set(null)
    const timer = setTimeout(load, 130)
    return () => {
      clearTimeout(timer)
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [id, lat, lon, time, layer, history, end])
  if (photo?.unavailable)
    return <small>No usable recent satellite image for this area.</small>
  return (
    <figure className="areaPhoto">
      {photo ? (
        <a href={photo.url} target="_blank" rel="noreferrer">
          <img
            alt={'Satellite view of the area around ' + record.title}
            src={photo.src}
          />
          <ExternalLink />
        </a>
      ) : (
        <div>Checking satellite coverage…</div>
      )}
      {photo && (
        <figcaption>
          Area view · {photo.label} · {photo.credit}
        </figcaption>
      )}
    </figure>
  )
}
