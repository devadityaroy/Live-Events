import { readFileSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { sources } from '../shared/sources.js'

// Files contain only public feed records. Ignore missing, expired and malformed
// entries. A cache hit never changes the original retrieval timestamp.
const root = new URL('../.data/current/', import.meta.url)
export function readCache(name) {
  try {
    const data = JSON.parse(readFileSync(new URL(name + '.json', root), 'utf8'))
    const age = Date.now() - data.at
    if (
      data.schema === 2 &&
      age >= 0 &&
      age < sources[name][0] * 2000 &&
      Array.isArray(data.items)
    )
      return data
  } catch {}
}
export async function saveCache(name, value) {
  try {
    await mkdir(root, { recursive: true })
    const temp = new URL(name + '-' + process.pid + '.tmp', root)
    await writeFile(temp, JSON.stringify(value))
    await rename(temp, new URL(name + '.json', root))
  } catch (err) {
    console.warn('Feed cache unavailable', err.code)
  }
}
