import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createGzip } from 'node:zlib'
import { pipeline } from 'node:stream'
import { extname } from 'node:path'
import { query, feeds, warmFeeds } from './feeds.js'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const fail = (code) => {
    res.writeHead(code)
    res.end()
  }
  if (!['GET', 'HEAD'].includes(req.method)) return fail(405)
  if (path.startsWith('/api/feed/')) {
    const key = path.slice(10)
    if (!Object.hasOwn(feeds, key)) return fail(404)
    try {
      const data = await query(key)
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(data))
    } catch (err) {
      console.error(err.message)
      fail(503)
    }
    return
  }
  const file = path === '/' ? '/index.html' : path
  if (
    !/^\/(assets\/)?[a-zA-Z0-9._-]+$/.test(file) ||
    !Object.hasOwn(types, extname(file))
  )
    return fail(404)
  const url = new URL('../dist' + file, import.meta.url)
  const info = await stat(url).catch(() => null)
  if (!info?.isFile()) return fail(404)
  const ext = extname(file)
  const gzip =
    ['.css', '.js', '.html', '.json'].includes(ext) &&
    /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  res.setHeader('Content-Type', types[ext])
  res.setHeader(
    'Cache-Control',
    file.startsWith('/assets/')
      ? 'public,max-age=31536000,immutable'
      : 'no-cache',
  )
  res.setHeader('Vary', 'Accept-Encoding')
  if (gzip) res.setHeader('Content-Encoding', 'gzip')
  if (req.method === 'HEAD') return res.end()
  pipeline(
    createReadStream(url),
    ...(gzip ? [createGzip()] : []),
    res,
    () => {},
  )
})
server.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || '127.0.0.1',
  () => console.log('Orbital listening on port', server.address().port),
)

warmFeeds()
