import { query, feeds } from './feeds.js'
import { mkdir, writeFile } from 'node:fs/promises'
// Audit exports are never served by the app.
await mkdir('.data/snapshots', { recursive: true })
await Promise.all(
  Object.keys(feeds).map(async (key) => {
    try {
      const result = await query(key)
      await writeFile(
        '.data/snapshots/' + key + '.json',
        JSON.stringify(result),
      )
      console.log(
        key,
        result.items.length,
        new Date(result.at).toISOString(),
        result.parts
          ?.filter((p) => !p.ok)
          .map((p) => p.name)
          .join(', ') || '',
      )
    } catch (error) {
      console.error(key, error.message)
      process.exitCode = 1
    }
  }),
)
